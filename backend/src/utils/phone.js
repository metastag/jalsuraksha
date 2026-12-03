/**
 * India-only phone helpers. Canonical storage format: +91XXXXXXXXXX
 */

function normalizeIndianPhone(input) {
  if (input === null || input === undefined) return null;
  let digits = String(input).replace(/\D/g, '');

  // Accept 91XXXXXXXXXX (12), 0XXXXXXXXXX (11), or XXXXXXXXXX (10)
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.length !== 10) return null;
  // Indian mobile numbers start with 6, 7, 8 or 9
  if (!/^[6-9]\d{9}$/.test(digits)) return null;

  return `+91${digits}`;
}

function maskPhone(phone) {
  if (!phone || phone.length < 6) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

module.exports = {
  normalizeIndianPhone,
  maskPhone,
};
