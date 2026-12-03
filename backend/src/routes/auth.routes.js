const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { JWT_SECRET, requireAuth } = require('../middleware/auth');
const { normalizeIndianPhone, maskPhone } = require('../utils/phone');
const { sendOtpSms } = require('../services/smsService');
const { verifyFirebaseIdToken } = require('../services/firebaseTokenService');

const router = express.Router();

const OTP_TTL_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RATE_WINDOW_MINUTES = 10;
const OTP_RATE_MAX_REQUESTS = 5;

function isOtpDebugEnabled() {
  return process.env.OTP_DEBUG !== 'false' && process.env.NODE_ENV !== 'production';
}

// Firebase config values are public (they are embedded in the browser SDK).
// Serving them at runtime avoids rebuilding the frontend when they change.
function firebaseConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_API_KEY;
  const appId = process.env.FIREBASE_APP_ID;
  if (!projectId || !apiKey || !appId) return null;
  return {
    apiKey,
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    projectId,
    appId,
  };
}

function publicUser(record) {
  const role = record.role || 'citizen';
  const isContributor = !['authority', 'admin'].includes(role);
  // PHED officers are never warned/banned by the false-report mechanism.
  const falseReportCount = isContributor ? Number(record.false_report_count) || 0 : 0;
  const isBanned = isContributor && Boolean(record.is_banned);
  const warningCount = isContributor ? Number(record.warning_count) || falseReportCount : 0;
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    phone: record.phone,
    role,
    jurisdiction: record.jurisdiction,
    false_report_count: falseReportCount,
    warning_count: warningCount,
    is_banned: isBanned,
    banned_at: isBanned ? record.banned_at || null : null,
    ban_reason: isBanned ? record.ban_reason || null : null,
    warning_level: !isContributor
      ? 'none'
      : isBanned
      ? 'banned'
      : falseReportCount >= 2
      ? 'final_warning'
      : falseReportCount === 1
      ? 'warning'
      : 'none',
  };
}

function issueToken(user) {
  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      jurisdiction: user.jurisdiction,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/request-otp  { phone: "9876543210" | "+919876543210" }
router.post('/request-otp', async (req, res) => {
  try {
    const phone = normalizeIndianPhone(req.body.phone);
    if (!phone) {
      return res.status(400).json({
        error: 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8 or 9).',
      });
    }

    // Simple per-phone rate limit to prevent OTP spam.
    const recent = await db.query(
      `SELECT COUNT(*)::int AS cnt FROM phone_otps
       WHERE phone = $1 AND created_at > CURRENT_TIMESTAMP - ($2 || ' minutes')::interval`,
      [phone, OTP_RATE_WINDOW_MINUTES]
    );
    if (recent.rows[0].cnt >= OTP_RATE_MAX_REQUESTS) {
      return res.status(429).json({
        error: `Too many OTP requests. Please wait ${OTP_RATE_WINDOW_MINUTES} minutes and try again.`,
      });
    }

    // Do NOT create an account before the OTP is verified: an unverified
    // request must never be able to pollute the user table.
    const existingUser = await db.query('SELECT id FROM users WHERE phone = $1', [phone]);
    const isNewUser = existingUser.rowCount === 0;

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = await bcrypt.hash(otp, 10);

    // Invalidate any previous unused OTP for this phone.
    await db.query('UPDATE phone_otps SET consumed = TRUE WHERE phone = $1 AND consumed = FALSE', [phone]);

    await db.query(
      `INSERT INTO phone_otps (phone, otp_hash, expires_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP + ($3 || ' minutes')::interval)`,
      [phone, otpHash, OTP_TTL_MINUTES]
    );

    try {
      await sendOtpSms(phone, otp);
    } catch (smsErr) {
      // Do not leave an undelivered but still-valid OTP usable.
      await db.query('UPDATE phone_otps SET consumed = TRUE WHERE phone = $1 AND consumed = FALSE', [phone]);
      throw smsErr;
    }

    const payload = {
      message: `OTP sent to ${maskPhone(phone)}. Valid for ${OTP_TTL_MINUTES} minutes.`,
      phone,
      is_new_user: isNewUser,
      expires_in_seconds: OTP_TTL_MINUTES * 60,
    };

    // Demo/development only: surface the OTP so the app can be evaluated
    // without a paid SMS provider. Never enabled in production.
    if (isOtpDebugEnabled()) {
      payload.dev_otp = otp;
    }

    res.json(payload);
  } catch (err) {
    console.error('[Auth Request OTP Error]', err);
    res.status(500).json({ error: 'Failed to send OTP. Please try again.' });
  }
});

// POST /api/auth/verify-otp  { phone: "9876543210", otp: "123456" }
router.post('/verify-otp', async (req, res) => {
  try {
    const phone = normalizeIndianPhone(req.body.phone);
    const otp = String(req.body.otp || '').trim();

    if (!phone) {
      return res.status(400).json({ error: 'Invalid Indian mobile number.' });
    }
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Enter the 6-digit OTP.' });
    }

    const otpRes = await db.query(
      `SELECT * FROM phone_otps
       WHERE phone = $1 AND consumed = FALSE
       ORDER BY created_at DESC
       LIMIT 1`,
      [phone]
    );

    if (otpRes.rowCount === 0) {
      return res.status(400).json({ error: 'No active OTP found. Please request a new one.' });
    }

    const record = otpRes.rows[0];

    if (new Date(record.expires_at).getTime() < Date.now()) {
      await db.query('UPDATE phone_otps SET consumed = TRUE WHERE id = $1', [record.id]);
      return res.status(400).json({ error: 'OTP expired. Please request a new one.' });
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      await db.query('UPDATE phone_otps SET consumed = TRUE WHERE id = $1', [record.id]);
      return res.status(429).json({ error: 'Too many incorrect attempts. Please request a new OTP.' });
    }

    const valid = await bcrypt.compare(otp, record.otp_hash);
    if (!valid) {
      await db.query('UPDATE phone_otps SET attempts = attempts + 1 WHERE id = $1', [record.id]);
      return res.status(401).json({ error: 'Incorrect OTP. Please try again.' });
    }

    await db.query('UPDATE phone_otps SET consumed = TRUE WHERE id = $1', [record.id]);

    // Phone-first onboarding: a verified unknown number becomes a citizen.
    // No row is created until the OTP has been checked successfully.
    await db.query(
      `INSERT INTO users (name, email, password_hash, phone, role, jurisdiction)
       VALUES ($1, NULL, NULL, $2, 'citizen', 'Gautam Buddha Nagar (Greater Noida)')
       ON CONFLICT (phone) DO NOTHING`,
      [`Citizen ${phone.slice(-4)}`, phone]
    );

    const userRes = await db.query('SELECT * FROM users WHERE phone = $1', [phone]);
    if (userRes.rowCount === 0) {
      return res.status(404).json({ error: 'Account not found. Please request a new OTP.' });
    }

    if (userRes.rows[0].is_banned) {
      return res.status(403).json({
        code: 'ACCOUNT_BANNED',
        error:
          'This account is banned because it reached 3 confirmed false reports. Contact the PHED administrator to appeal.',
      });
    }

    const user = publicUser(userRes.rows[0]);
    const token = issueToken(user);

    res.json({ user, token });
  } catch (err) {
    console.error('[Auth Verify OTP Error]', err);
    res.status(500).json({ error: 'Failed to verify OTP.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, name, email, phone, role, jurisdiction, created_at, false_report_count, warning_count, is_banned, banned_at, ban_reason FROM users WHERE id = $1',
      [req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const user = publicUser(result.rows[0]);
    user.created_at = result.rows[0].created_at;
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user profile.' });
  }
});

// GET /api/auth/demo-accounts -> demo phone numbers for evaluation only
router.get('/demo-accounts', async (req, res) => {
  if (!isOtpDebugEnabled()) {
    return res.status(404).json({ error: 'Not available.' });
  }
  try {
    const result = await db.query(
      'SELECT id, name, phone, role, jurisdiction FROM users ORDER BY id ASC'
    );
    res.json({ accounts: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list demo accounts.' });
  }
});

// GET /api/auth/config -> tells the UI whether to use Firebase Phone Auth or demo OTP
router.get('/config', (req, res) => {
  const config = firebaseConfig();
  res.json({ mode: config ? 'firebase' : 'demo', firebase: config });
});

// POST /api/auth/firebase-verify { idToken }
// Verifies a Firebase ID token, then maps the verified phone number to our
// role-based user record and issues the same JWT used by the demo OTP flow.
router.post('/firebase-verify', async (req, res) => {
  try {
    const config = firebaseConfig();
    if (!config) {
      return res.status(400).json({ error: 'Firebase Phone Auth is not configured.' });
    }

    const claims = await verifyFirebaseIdToken(req.body.idToken, config.projectId);
    const phone = normalizeIndianPhone(claims.phone_number);
    if (!phone) {
      return res.status(400).json({ error: 'Only Indian (+91) mobile numbers are supported.' });
    }

    // Firebase has already proven ownership of the phone number.
    await db.query(
      `INSERT INTO users (name, email, password_hash, phone, role, jurisdiction)
       VALUES ($1, NULL, NULL, $2, 'citizen', 'Gautam Buddha Nagar (Greater Noida)')
       ON CONFLICT (phone) DO NOTHING`,
      [`Citizen ${phone.slice(-4)}`, phone]
    );

    const userRes = await db.query('SELECT * FROM users WHERE phone = $1', [phone]);
    if (userRes.rowCount === 0) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    if (userRes.rows[0].is_banned) {
      return res.status(403).json({
        code: 'ACCOUNT_BANNED',
        error:
          'This account is banned because it reached 3 confirmed false reports. Contact the PHED administrator to appeal.',
      });
    }

    const user = publicUser(userRes.rows[0]);
    const token = issueToken(user);
    res.json({ user, token, provider: 'firebase' });
  } catch (err) {
    console.error('[Firebase Verify Error]', err.message);
    res.status(401).json({ error: 'Invalid or expired Firebase session. Please try again.' });
  }
});

module.exports = router;
