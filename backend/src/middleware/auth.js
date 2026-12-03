const jwt = require('jsonwebtoken');
const db = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'g315_water_portal_capstone_secret_2026';

function bannedResponse(res) {
  return res.status(403).json({
    code: 'ACCOUNT_BANNED',
    error:
      'This account is banned because it reached 3 confirmed false reports. Contact the PHED administrator to appeal.',
  });
}

async function loadBanState(userId) {
  const result = await db.query(
    'SELECT is_banned, false_report_count FROM users WHERE id = $1',
    [userId]
  );
  return result.rows[0] || null;
}

/**
 * Optional authentication: attaches req.user if a valid Bearer token is present,
 * otherwise proceeds for anonymous/minimal sign-up citizen reporting (FR1).
 * Banned contributors are blocked from authenticated write actions.
 */
async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.split(' ')[1];
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    // Invalid token -> anonymous for optional routes; report submission will still require other validation.
    req.user = null;
    next();
    return;
  }

  try {
    const state = await loadBanState(payload.id);
    if (!state) {
      return res.status(401).json({ error: 'Account not found. Please log in again.' });
    }
    if (state.is_banned) {
      return bannedResponse(res);
    }
    req.user = payload;
    req.falseReportCount = state.false_report_count;
  } catch (err) {
    return res.status(500).json({ error: 'Failed to verify account status.' });
  }

  next();
}

/**
 * Strict authentication: requires a valid JWT token and a non-banned account.
 */
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const state = await loadBanState(payload.id);
    if (!state) {
      return res.status(401).json({ error: 'Account not found. Please log in again.' });
    }
    if (state.is_banned) {
      return bannedResponse(res);
    }
    req.user = payload;
    req.falseReportCount = state.false_report_count;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

/**
 * Role-based access control middleware (FR1, FR6, FR10).
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')} (your role: ${req.user.role})`,
      });
    }
    next();
  };
}

module.exports = {
  JWT_SECRET,
  optionalAuth,
  requireAuth,
  requireRole,
};
