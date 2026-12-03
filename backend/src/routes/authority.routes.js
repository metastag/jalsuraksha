const express = require('express');
const path = require('path');
const fs = require('fs');
const db = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { calculateSourceAggregateRisk } = require('../services/riskEngine');

const router = express.Router();

const OFFICER_ROLES = ['authority', 'admin'];
const CONTRIBUTOR_ROLES_EXCLUDED = ['authority', 'admin'];

class HttpError extends Error {
  constructor(status, body) {
    super(body.error || 'Request failed');
    this.status = status;
    this.body = body;
  }
}

// GET /api/authority/stats -> Dashboard KPI summary metrics (FR6)
router.get('/stats', requireAuth, requireRole(...OFFICER_ROLES), async (req, res) => {
  try {
    const sourceStats = await db.query(`
      SELECT
        COUNT(*)::int AS total_sources,
        COUNT(CASE WHEN risk_level = 'high' AND status != 'resolved' THEN 1 END)::int AS high_risk_sources,
        COUNT(CASE WHEN risk_level = 'medium' AND status != 'resolved' THEN 1 END)::int AS medium_risk_sources,
        COUNT(CASE WHEN risk_level = 'low' OR status = 'resolved' THEN 1 END)::int AS safe_sources,
        COUNT(CASE WHEN status = 'under_treatment' THEN 1 END)::int AS under_treatment_sources,
        COUNT(CASE WHEN status = 'resolved' THEN 1 END)::int AS resolved_sources
      FROM water_sources
    `);

    const reportStats = await db.query(`
      SELECT
        COUNT(*)::int AS total_reports,
        COUNT(CASE WHEN verification_status = 'pending' THEN 1 END)::int AS pending_reports,
        COUNT(CASE WHEN verification_status = 'verified' THEN 1 END)::int AS verified_reports
      FROM reports
    `);

    const alertStats = await db.query(`
      SELECT
        COUNT(*)::int AS total_alerts,
        COUNT(CASE WHEN status = 'unread' THEN 1 END)::int AS unread_alerts,
        COUNT(CASE WHEN severity = 'critical' AND status != 'resolved' THEN 1 END)::int AS active_critical_alerts
      FROM alerts
    `);

    res.json({
      sources: sourceStats.rows[0],
      reports: reportStats.rows[0],
      alerts: alertStats.rows[0],
    });
  } catch (err) {
    console.error('[GET /api/authority/stats Error]', err);
    res.status(500).json({ error: 'Failed to load dashboard statistics.' });
  }
});

// GET /api/authority/alerts -> List all automated alerts (FR5)
router.get('/alerts', requireAuth, requireRole(...OFFICER_ROLES), async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        a.*,
        ws.code AS source_code,
        ws.name AS source_name,
        ws.locality,
        ws.source_type,
        ws.risk_score,
        ws.risk_level,
        ws.status AS source_status
      FROM alerts a
      JOIN water_sources ws ON ws.id = a.source_id
      ORDER BY
        CASE WHEN a.status = 'unread' THEN 0 WHEN a.status = 'acknowledged' THEN 1 ELSE 2 END,
        a.created_at DESC
    `);
    res.json({ alerts: result.rows });
  } catch (err) {
    console.error('[GET /api/authority/alerts Error]', err);
    res.status(500).json({ error: 'Failed to load authority alerts.' });
  }
});

// PATCH /api/authority/alerts/:id -> Acknowledge or resolve an alert
router.patch('/alerts/:id', requireAuth, requireRole('authority', 'admin'), async (req, res) => {
  try {
    const alertId = parseInt(req.params.id, 10);
    const { status } = req.body;
    if (!['unread', 'acknowledged', 'resolved'].includes(status)) {
      return res.status(400).json({ error: 'Invalid alert status.' });
    }

    const result = await db.query(
      `UPDATE alerts
       SET status = $1,
           resolved_at = CASE WHEN $1 = 'resolved' THEN CURRENT_TIMESTAMP ELSE resolved_at END
       WHERE id = $2
       RETURNING *`,
      [status, alertId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Alert not found.' });
    }
    res.json({ alert: result.rows[0] });
  } catch (err) {
    console.error('[PATCH /api/authority/alerts/:id Error]', err);
    res.status(500).json({ error: 'Failed to update alert status.' });
  }
});

// PATCH /api/authority/reports/:id/verify -> Verify, reject, or resolve a submitted report (FR6)
// Adds a 3-strike false-report warning/ban for normal contributors only.
// PHED officers (authority/admin) are never counted or banned. Mobile OTP auth is untouched.
router.patch('/reports/:id/verify', requireAuth, requireRole('authority', 'admin'), async (req, res) => {
  const reportId = parseInt(req.params.id, 10);
  const { verification_status, authority_remark } = req.body;
  const rawFalse =
    req.body.is_false_report === true || req.body.is_false_report === 'true' || req.body.is_false_report === 1;

  if (!['pending', 'verified', 'rejected', 'resolved'].includes(verification_status)) {
    return res.status(400).json({ error: 'Invalid verification_status.' });
  }

  // Recompute the strike limit from the environment; default to 3.
  const FALSE_REPORT_BAN_THRESHOLD = Math.max(1, parseInt(process.env.FALSE_REPORT_BAN_THRESHOLD || '3', 10) || 3);

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Lock the report so concurrent officer clicks cannot double-count a strike.
    const existingRes = await client.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [reportId]);
    if (existingRes.rowCount === 0) {
      throw new HttpError(404, { error: 'Report not found.' });
    }
    const existing = existingRes.rows[0];

    const reporterRole = existing.reporter_role || 'citizen';
    const isOfficerReport = CONTRIBUTOR_ROLES_EXCLUDED.includes(reporterRole);
    const isContributor = Boolean(existing.user_id) && !isOfficerReport;

    // Only a PHED officer can mark a report false, and only a contributor report can be marked false.
    if (rawFalse && (!isContributor || verification_status !== 'rejected')) {
      throw new HttpError(400, {
        error:
          'Only a normal contributor report can be marked as false/fabricated, and it can only be marked when rejecting the report.',
      });
    }

    const markFalse = verification_status === 'rejected' && rawFalse && isContributor;
    const wasFalse = Boolean(existing.is_false_report);

    // 1. Update the report itself.
    const reportRes = await client.query(
      `UPDATE reports
       SET verification_status = $1,
           verified_by = $2,
           authority_remark = COALESCE($3, authority_remark),
           is_false_report = $4,
           false_marked_by = $5,
           false_marked_at = $6
       WHERE id = $7
       RETURNING *`,
      [
        verification_status,
        req.user.id,
        authority_remark || null,
        markFalse,
        markFalse ? req.user.id : null,
        markFalse ? new Date() : null,
        reportId,
      ]
    );
    const updatedReport = reportRes.rows[0];

    // 2. Recompute the contributor's standing from the source of truth.
    let userBanStatus = null;
    if (isContributor && existing.user_id) {
      const countRes = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM reports WHERE user_id = $1 AND is_false_report = TRUE`,
        [existing.user_id]
      );
      const falseReportCount = countRes.rows[0]?.cnt || 0;
      const isBanned = falseReportCount >= FALSE_REPORT_BAN_THRESHOLD;

      const userRes = await client.query(
        'SELECT role, is_banned FROM users WHERE id = $1',
        [existing.user_id]
      );
      const wasBanned = Boolean(userRes.rows[0]?.is_banned);
      const role = userRes.rows[0]?.role || reporterRole;
      const canBan = !CONTRIBUTOR_ROLES_EXCLUDED.includes(role);
      const finalBanned = canBan && isBanned;
      const banReason = finalBanned ? `${FALSE_REPORT_BAN_THRESHOLD} confirmed false reports` : null;

      await client.query(
        `UPDATE users
         SET false_report_count = $2,
             warning_count = $2,
             is_banned = $3,
             banned_at = CASE WHEN $3 THEN COALESCE(banned_at, CURRENT_TIMESTAMP) ELSE NULL END,
             ban_reason = CASE WHEN $3 THEN $4 ELSE NULL END
         WHERE id = $1 AND role NOT IN ('authority', 'admin')`,
        [existing.user_id, falseReportCount, finalBanned, banReason]
      );

      // Audit trail: record warnings and the ban transition.
      if (canBan && falseReportCount > 0 && (!wasFalse || wasBanned !== finalBanned)) {
        await client.query(
          `INSERT INTO user_warnings (user_id, report_id, reason, strike_count, is_ban, created_by)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            existing.user_id,
            reportId,
            markFalse
              ? 'Confirmed false/fabricated report'
              : 'Contributor standing recalculated',
            falseReportCount,
            finalBanned && !wasBanned,
            req.user.id,
          ]
        );
      }

      const warningLevel = finalBanned
        ? 'banned'
        : falseReportCount >= FALSE_REPORT_BAN_THRESHOLD - 1
        ? 'final_warning'
        : falseReportCount > 0
        ? 'warning'
        : 'none';

      userBanStatus = {
        user_id: existing.user_id,
        role,
        false_report_count: falseReportCount,
        warning_count: falseReportCount,
        is_banned: finalBanned,
        warning_level: warningLevel,
        threshold: FALSE_REPORT_BAN_THRESHOLD,
        message: finalBanned
          ? 'Account restricted: 3 confirmed false reports. Contact PHED administrator to appeal.'
          : falseReportCount > 0
          ? `Warning: ${falseReportCount} confirmed false report(s). ${FALSE_REPORT_BAN_THRESHOLD} will restrict report submission.`
          : 'No false-report warnings.',
      };
    }

    // 3. Recalculate parent water source risk inside the same transaction.
    const sourceRes = await client.query('SELECT * FROM water_sources WHERE id = $1', [updatedReport.source_id]);
    const currentSource = sourceRes.rows[0];
    const allReportsRes = await client.query(
      'SELECT * FROM reports WHERE source_id = $1 ORDER BY created_at DESC',
      [updatedReport.source_id]
    );

    const nextSourceStatus =
      verification_status === 'verified' && currentSource.status === 'reported'
        ? 'verified'
        : currentSource.status;

    const aggregateRisk = calculateSourceAggregateRisk(allReportsRes.rows, nextSourceStatus);

    const updatedSourceRes = await client.query(
      `UPDATE water_sources
       SET risk_score = $1,
           risk_level = $2,
           confidence_level = $3,
           status = $4,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $5
       RETURNING *`,
      [
        aggregateRisk.risk_score,
        aggregateRisk.risk_level,
        aggregateRisk.confidence_level,
        nextSourceStatus,
        updatedReport.source_id,
      ]
    );

    await client.query('COMMIT');

    res.json({
      report: updatedReport,
      source: updatedSourceRes.rows[0],
      user_ban_status: userBanStatus,
      warning: userBanStatus,
    });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      // ignore rollback errors
    }

    if (err instanceof HttpError) {
      return res.status(err.status).json(err.body);
    }

    console.error('[PATCH /api/authority/reports/:id/verify Error]', err);
    res.status(500).json({ error: 'Failed to update report verification.' });
  } finally {
    client.release();
  }
});

// PATCH /api/authority/users/:id/unban -> Admin-only: lift a contributor ban; keep history.
router.patch('/users/:id/unban', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    const result = await db.query(
      `UPDATE users
       SET is_banned = FALSE,
           banned_at = NULL,
           ban_reason = NULL
       WHERE id = $1
         AND role NOT IN ('authority', 'admin')
       RETURNING id, name, phone, role, false_report_count, warning_count, is_banned, banned_at, ban_reason`,
      [userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Contributor not found or cannot be unbanned.' });
    }

    res.json({ user: result.rows[0], message: 'Ban lifted. Reporting is restored.' });
  } catch (err) {
    console.error('[PATCH /api/authority/users/:id/unban Error]', err);
    res.status(500).json({ error: 'Failed to unban user.' });
  }
});

// PATCH /api/authority/sources/:id/status -> Update treatment workflow status of a water source (FR6)
router.patch('/sources/:id/status', requireAuth, requireRole('authority', 'admin'), async (req, res) => {
  try {
    const sourceId = parseInt(req.params.id, 10);
    const { status, authority_notes } = req.body;

    if (!['reported', 'verified', 'under_treatment', 'resolved'].includes(status)) {
      return res.status(400).json({ error: 'Invalid source status.' });
    }

    // If authority marks the source as 'resolved', also mark all pending/verified reports and alerts as resolved
    if (status === 'resolved') {
      await db.query(
        `UPDATE reports SET verification_status = 'resolved', authority_remark = COALESCE($1, authority_remark)
         WHERE source_id = $2 AND verification_status IN ('pending', 'verified')`,
        [authority_notes || 'Treated and resolved by PHED Authority', sourceId]
      );
      await db.query(
        `UPDATE alerts SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE source_id = $1`,
        [sourceId]
      );
    } else if (status === 'under_treatment') {
      await db.query(
        `UPDATE alerts SET status = 'acknowledged' WHERE source_id = $1 AND status = 'unread'`,
        [sourceId]
      );
    }

    const allReportsRes = await db.query(
      'SELECT * FROM reports WHERE source_id = $1 ORDER BY created_at DESC',
      [sourceId]
    );

    const aggregateRisk = calculateSourceAggregateRisk(allReportsRes.rows, status);

    const updatedSourceRes = await db.query(
      `UPDATE water_sources
       SET status = $1,
           authority_notes = COALESCE($2, authority_notes),
           risk_score = $3,
           risk_level = $4,
           confidence_level = $5,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $6
       RETURNING *`,
      [
        status,
        authority_notes || null,
        aggregateRisk.risk_score,
        aggregateRisk.risk_level,
        aggregateRisk.confidence_level,
        sourceId,
      ]
    );

    if (updatedSourceRes.rowCount === 0) {
      return res.status(404).json({ error: 'Water source not found.' });
    }

    res.json({ source: updatedSourceRes.rows[0] });
  } catch (err) {
    console.error('[PATCH /api/authority/sources/:id/status Error]', err);
    res.status(500).json({ error: 'Failed to update water source status.' });
  }
});

// GET /api/authority/files -> all uploaded water-testing evidence (citizen, tester or NGO)
router.get('/files', requireAuth, requireRole(...OFFICER_ROLES), async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        r.id,
        r.reporter_name,
        r.reporter_role,
        r.report_type,
        r.notes,
        r.photo_url,
        r.photo_latitude,
        r.photo_longitude,
        r.photo_geotag_source,
        r.photo_taken_at,
        r.calculated_report_risk,
        r.verification_status,
        r.created_at,
        ws.code AS source_code,
        ws.name AS source_name,
        ws.locality
      FROM reports r
      JOIN water_sources ws ON ws.id = r.source_id
      WHERE r.photo_url IS NOT NULL AND r.photo_url <> ''
      ORDER BY r.created_at DESC
    `);
    res.json({ files: result.rows });
  } catch (err) {
    console.error('[GET /api/authority/files Error]', err);
    res.status(500).json({ error: 'Failed to load evidence files.' });
  }
});

// GET /api/authority/files/export -> downloadable CSV index of all evidence files
router.get('/files/export', requireAuth, requireRole(...OFFICER_ROLES), async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        r.id, ws.code AS source_code, ws.name AS source_name, ws.locality,
        r.reporter_name, r.reporter_role, r.report_type, r.notes,
        r.photo_url, r.photo_latitude, r.photo_longitude, r.photo_geotag_source,
        r.photo_taken_at, r.calculated_report_risk, r.verification_status, r.created_at
      FROM reports r
      JOIN water_sources ws ON ws.id = r.source_id
      WHERE r.photo_url IS NOT NULL AND r.photo_url <> ''
      ORDER BY r.created_at DESC
    `);

    const escapeCsv = (value) => {
      if (value === null || value === undefined) return '';
      const text = String(value).replace(/"/g, '""');
      return `"${text}"`;
    };

    const headers = [
      'report_id', 'source_code', 'source_name', 'locality', 'reporter_name',
      'reporter_role', 'report_type', 'notes', 'photo_url', 'photo_latitude',
      'photo_longitude', 'geotag_source', 'photo_taken_at', 'report_risk',
      'verification_status', 'created_at',
    ];

    const lines = [headers.join(',')];
    for (const row of result.rows) {
      lines.push([
        row.id, row.source_code, row.source_name, row.locality, row.reporter_name,
        row.reporter_role, row.report_type, row.notes, row.photo_url,
        row.photo_latitude, row.photo_longitude, row.photo_geotag_source,
        row.photo_taken_at, row.calculated_report_risk, row.verification_status,
        row.created_at,
      ].map(escapeCsv).join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="jalsuraksha-evidence-index.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    console.error('[GET /api/authority/files/export Error]', err);
    res.status(500).json({ error: 'Failed to export evidence index.' });
  }
});

// GET /api/authority/files/:id/download -> force download of a single evidence file
router.get('/files/:id/download', requireAuth, requireRole(...OFFICER_ROLES), async (req, res) => {
  try {
    const reportId = parseInt(req.params.id, 10);
    if (isNaN(reportId)) {
      return res.status(400).json({ error: 'Invalid report ID.' });
    }

    const result = await db.query(
      `SELECT r.id, r.photo_url, ws.code AS source_code
       FROM reports r
       JOIN water_sources ws ON ws.id = r.source_id
       WHERE r.id = $1`,
      [reportId]
    );

    if (result.rowCount === 0 || !result.rows[0].photo_url) {
      return res.status(404).json({ error: 'Evidence file not found for this report.' });
    }

    const row = result.rows[0];
    const storedName = path.basename(row.photo_url);
    const filePath = path.join(__dirname, '../../uploads', storedName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Evidence file is missing from server storage.' });
    }

    const ext = path.extname(storedName) || '.jpg';
    const downloadName = `${row.source_code || 'source'}-report-${row.id}${ext}`;
    res.download(filePath, downloadName);
  } catch (err) {
    console.error('[GET /api/authority/files/:id/download Error]', err);
    res.status(500).json({ error: 'Failed to download evidence file.' });
  }
});

module.exports = router;
