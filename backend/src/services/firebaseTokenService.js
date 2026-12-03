/**
 * Verify Firebase Auth ID tokens without requiring a Firebase Admin service
 * account. Google publishes the public certificates used to sign Firebase ID
 * tokens at a well-known URL; we cache them according to Cache-Control.
 *
 * Only verification is done here. The Firebase JS SDK handles SMS delivery,
 * reCAPTCHA and the actual phone challenge in the browser.
 */

const jwt = require('jsonwebtoken');

const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cache = { certs: null, expiresAt: 0 };

async function getCertificates() {
  if (cache.certs && Date.now() < cache.expiresAt) {
    return cache.certs;
  }

  const res = await fetch(CERT_URL);
  if (!res.ok) {
    throw new Error(`Could not fetch Firebase certificates (HTTP ${res.status}).`);
  }

  const certs = await res.json();
  const cacheControl = res.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSeconds = match ? Number(match[1]) : 3600;

  cache = { certs, expiresAt: Date.now() + Math.max(60, maxAgeSeconds) * 1000 };
  return certs;
}

/**
 * @returns {object} verified Firebase ID token claims
 */
async function verifyFirebaseIdToken(idToken, projectId) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Firebase ID token.');
  }
  if (!projectId) {
    throw new Error('FIREBASE_PROJECT_ID is not configured.');
  }

  const decoded = jwt.decode(idToken, { complete: true });
  if (!decoded || decoded.header.alg !== 'RS256' || !decoded.header.kid) {
    throw new Error('Malformed Firebase ID token.');
  }

  const certs = await getCertificates();
  const certificate = certs[decoded.header.kid];
  if (!certificate) {
    throw new Error('Firebase signing key not found (key may have rotated).');
  }

  return jwt.verify(idToken, certificate, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  });
}

module.exports = {
  verifyFirebaseIdToken,
};
