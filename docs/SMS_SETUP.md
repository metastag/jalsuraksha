# Phone OTP providers

The app ships with a **demo OTP mode** (no provider needed — the code is shown in the login modal).
Two production paths are supported. Firebase Phone Auth is the recommended one.

---

## Option A — Firebase Phone Auth (recommended)

Firebase sends the SMS and runs the reCAPTCHA check in the browser. Our backend verifies the
resulting Firebase ID token, maps the verified phone number to a role in our own database, and
issues the app's JWT. No Firebase service-account key is needed.

### Steps

1. Go to <https://console.firebase.google.com/> and create a project (Google account required).
2. Click **Add app → Web** and copy the config values: `apiKey`, `authDomain`, `projectId`, `appId`.
   These four values are public by design.
3. In **Build → Authentication → Sign-in method**, enable **Phone**.
4. In **Authentication → Settings → Authorized domains**, add `localhost` (and your deployed domain).
5. Since August 2024, real SMS delivery requires the project to be linked to a **Cloud billing
   account / Blaze plan**. On Blaze the first ~10 SMS per day are free; you only pay above that.
   Without it, `sendVerificationCode` returns `BILLING_NOT_ENABLED`.
6. **For free testing without billing**, use a test number:
   **Authentication → Phone → Phone numbers for testing** — add e.g. `+919876543210` with code
   `123456`. Test numbers bypass SMS and work on the Spark plan. Use a fictional number that is not
   a real Firebase user. Add a seeded demo number such as `+919810452101` if you want to test the
   officer role without any charge.
7. Give the four config values to the developer, or set them in `docker-compose.yml` /
   `backend/.env`:

   ```env
   FIREBASE_PROJECT_ID=your-project-id
   FIREBASE_API_KEY=your-web-api-key
   FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   FIREBASE_APP_ID=1:123456789:web:abcdef
   ```

8. Restart: `docker compose up --build -d`. The login modal automatically switches from demo OTP to
   **Firebase Phone Auth** when these are present (check `GET /api/auth/config`).

### Demo roles stay intact

The seeded phone numbers keep their roles after Firebase verification:

| Role | Phone |
| :--- | :--- |
| Citizen | `+919810452101` |
| Field Tester | `+919818230416` |
| NGO Partner | `+919811000316` |
| PHED Officer | `+919910403000` |
| Admin | `+919811000315` |

Any new verified number is registered as a citizen. Add a seeded officer number as a Firebase test
number if you want to demo the officer dashboard without spending SMS credits.

### Notes

- The Firebase Web SDK is dynamically imported only when Firebase mode is active.
- ID tokens are verified against Google's published certificates with a cached JWKS; no service
  account JSON is stored in this repository.
- Authorized domain must include `localhost`, otherwise reCAPTCHA blocks the login modal.

---

## Option B — Generic SMS gateway / MSG91 (alternative)

If you prefer to keep the app's own OTP generator and only rent SMS delivery, set:

```env
SMS_MOCK=false
OTP_DEBUG=false
SMS_API_URL=https://control.msg91.com/api/v5/otp?template_id=YOUR_TEMPLATE&mobile={{phone}}&otp={{otp}}
SMS_API_KEY=YOUR_AUTH_KEY
```

`{{phone}}` is substituted as digits with country code (`919876543210`). The adapter checks both
HTTP status and the provider's JSON `type` field (MSG91 can return HTTP 200 with `type: error`).
MSG91 signup requires your own email/mobile verification and an approved OTP template for India.
