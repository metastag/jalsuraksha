# JalSuraksha — Community Water Contamination Reporting & Risk-Mapping Portal

**Group G315** | **Abhibhav Sharma (E23CSEU0416)** & **Shivam Upmanyu (E23CSEU0403)**  
**Milestone-2: System Design, Working MVP/Prototype & Initial Validation**

---

## Option A: Run with Docker Compose (Recommended — Zero Local Setup)

Requires only **Docker Desktop** (no local Node.js or PostgreSQL installation needed).

```bash
# 1. Build and start the PostgreSQL 18 container + Full-Stack App container
docker compose up --build
```

Then open **http://localhost:5000** in your browser.

- On first startup, the app automatically creates the PostgreSQL schema and seeds the 16 Greater Noida water sources, BIS IS 10500 reports, and PHED alerts.
- Subsequent restarts (`docker compose up`) preserve any new reports and uploaded images in Docker volumes (`postgres_data` and `uploads_data`).
- To completely reset the database back to initial seed data:
  ```bash
  docker compose down -v
  docker compose up --build
  ```

---

## Option B: Run Locally Without Docker (Local Node.js + Local PostgreSQL 18)

1. Copy `backend/.env.example` to `backend/.env` and set your local PostgreSQL credentials.
2. Run:
   ```powershell
   npm --prefix backend install
   npm --prefix frontend install
   npm run build
   npm start
   ```
3. Open **http://localhost:5000** (or run `npm run dev:backend` and `npm run dev:frontend` for hot-reload on **http://localhost:5173**).

---

## Authentication: Phone + OTP (India only, +91)

Login is **phone-first**: enter a 10-digit Indian mobile number, receive a 6-digit OTP, and verify.
New numbers are automatically registered as **citizen** accounts. Only `authority` and `admin`
accounts can open the PHED officer dashboard.

In demo mode (`OTP_DEBUG=true`, the default for Docker Compose) the OTP is also shown in the login
modal and printed in the server logs, so the app can be evaluated **without any external tool or
paid SMS provider**. Accounts are created only *after* a correct OTP is verified.

For production, set `OTP_DEBUG=false`, `SMS_MOCK=false`, and configure `SMS_API_URL` / `SMS_API_KEY`
in the environment (see `backend/.env.example`). The adapter in
`backend/src/services/smsService.js` works with Indian providers such as MSG91 and refuses to start
sending OTPs if no provider is configured — it never silently falls back to logging a real OTP.

## Pre-Seeded Demo Accounts (login with phone OTP)

| Role | Name | Phone (+91) |
| :--- | :--- | :--- |
| **Citizen** | Ramesh Kumar | `98104 52101` |
| **Community Field Tester** | Abhibhav Sharma | `98182 30416` |
| **NGO Field Partner** | Jal Biradari NGO | `98110 00316` |
| **PHED Authority Officer** | Er. Shivam Upmanyu | `99104 03000` |
| **Platform Admin** | G315 Platform Admin | `98110 00315` |

Click **Login with Phone OTP** in the navbar, pick a demo account (or type its number), then use
the OTP shown in the modal.

## Key Features

- **Live risk map** with green / amber / red markers for 16 Greater Noida water sources.
- **Citizen, field-tester and NGO reporting** with mandatory photo evidence.
- **Geotagged evidence**: EXIF GPS is preferred; browser GPS is the fallback; otherwise the source
  coordinates are used and clearly labelled as a fallback.
- **BIS IS 10500 risk engine** with per-report and aggregate source scoring + confidence levels.
- **Officer-only dashboard** (RBAC enforced in the API, not just hidden in the UI) with alert center,
  report verification, treatment workflow, and a **Test Files & Evidence** tab where officers can
  view geotags and download every uploaded file (or a CSV index) to their local machine.
- **Automated PHED alerts** (in-app now; mock email transport, real SMTP-ready).

