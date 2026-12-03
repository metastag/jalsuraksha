/**
 * SMS delivery service for phone OTP login.
 *
 * MVP/demo: SMS_MOCK=true (the default) logs the OTP to the server console and
 * never contacts an external provider. OTP_DEBUG also shows it in the UI.
 *
 * Production: set SMS_MOCK=false, OTP_DEBUG=false, and configure either a
 * generic HTTP provider (SMS_API_URL + SMS_API_KEY) or an Indian provider such
 * as MSG91. The OTP generation/verification logic is provider-agnostic.
 *
 * SMS_API_URL supports the placeholders {{phone}}, {{otp}} and {{message}}.
 * {{phone}} is always substituted with digits only + country code (e.g.
 * 919876543210), which is the format Indian providers such as MSG91 expect.
 *
 * Example (MSG91 OTP API):
 *   SMS_API_URL=https://control.msg91.com/api/v5/otp?template_id=YOUR_TEMPLATE&mobile={{phone}}&otp={{otp}}
 *   SMS_API_KEY=your_msg91_authkey
 * The key is sent as the `authkey` header (MSG91 style).
 */

async function sendSms(phone, message, otp) {
  const mock = process.env.SMS_MOCK !== 'false';

  if (mock) {
    console.log(`[SMS MOCK] To ${phone}: ${message}`);
    return { delivered: false, mock: true };
  }

  const apiUrl = process.env.SMS_API_URL;
  const apiKey = process.env.SMS_API_KEY;

  if (!apiUrl || !apiKey) {
    // Never silently pretend an SMS was delivered in production.
    console.error('[SMS] SMS_MOCK=false but SMS_API_URL / SMS_API_KEY are not configured.');
    throw new Error('SMS provider is not configured.');
  }

  // Indian gateways expect "919876543210", not "+91-9876543210".
  const providerPhone = String(phone).replace(/\D/g, '');

  const url = apiUrl
    .replace(/\{\{phone\}\}/g, providerPhone)
    .replace(/\{\{otp\}\}/g, encodeURIComponent(otp || ''))
    .replace(/\{\{message\}\}/g, encodeURIComponent(message));

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      authkey: apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      mobile: providerPhone,
      message,
      ...(otp ? { otp } : {}),
    }),
  });

  let body = null;
  try {
    body = await res.json();
  } catch (_) {
    // Some gateways return plain text; HTTP status is still authoritative.
  }

  if (!res.ok) {
    console.error('[SMS] Provider HTTP error:', res.status);
    throw new Error('SMS provider rejected the request.');
  }

  // MSG91 returns HTTP 200 even for failures, e.g. { "type": "error", ... }.
  if (body && (body.type === 'error' || body.status === 'error')) {
    console.error('[SMS] Provider reported an error:', body.message || body.reason || 'unknown');
    throw new Error('SMS provider reported a delivery error.');
  }

  // Provider response is not logged in production (may contain sensitive data).
  return { delivered: true, mock: false };
}

async function sendOtpSms(phone, otp) {
  const message = `Your JalSuraksha login OTP is ${otp}. It is valid for 5 minutes. Do not share it with anyone.`;
  return sendSms(phone, message, otp);
}

module.exports = {
  sendSms,
  sendOtpSms,
};
