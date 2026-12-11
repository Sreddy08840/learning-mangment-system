# AVGOVA SOLUTIONS PRIVATE LIMITED – Production Readiness Audit & Live Integration Report

**Audit Date:** 2026-12-07  
**Repository:** `e:\porjects\llms`  
**Scope:** Automated Student Enrollment, Offer Letter & Invoice PDF Generation, LMS Account Activation, Notifications, Google Forms/Sheets/Drive Integration, Payment-Gated Enrollment, and Admin/Student Dashboards.

> **Verification Policy:** Mocked test suite results and live integration runs against real PostgreSQL / Express / Next.js / external APIs are reported separately below. No mocked API call is reported as a live external integration pass.

---

## 1. Executive Summary

- **Core LMS & Local Database Pipeline:** **READY** — PostgreSQL (`avigenx_lms`), Prisma schema/migrations, HMAC-SHA256 webhook verification, dynamic Google Form field mapping, idempotency protection, PDFKit Offer Letter & Invoice generation, payment-gated enrollment, Admin/Student REST APIs, and Next.js production portals all passed live local verification.
- **External SaaS / Cloud Integrations:** **GOOGLE OAUTH2 READY (SHARING PENDING); EMAIL/RAZORPAY/SMS NOT CONFIGURED** — Google Service Account (`avigenx-lms-integration@ed-tech-516307.iam.gserviceaccount.com`) is configured in `.env` and successfully acquires live Google OAuth2 access tokens, with Google Sheets API & Google Drive API returning `403 PERMISSION_DENIED` / `404 notFound` until the Spreadsheet and Drive folder are shared with the service account email as **Editor**. Resend/SMTP Email, Razorpay Test/Live Keys, and SMS/WhatsApp provider credentials remain unconfigured in `.env`.
- **Issues Found & Fixed During Audit:**
  1. **Node 22 Windows Happy Eyeballs Timeout (`apps/api/src/config/env.ts`):** `fetch()` to `oauth2.googleapis.com` timed out (`AggregateError [ETIMEDOUT]`) on dual-stack IPv4/IPv6 Windows networking. Fixed by setting `dns.setDefaultResultOrder("ipv4first")` and `net.setDefaultAutoSelectFamily(false)`. Verified live that Google OAuth2 token exchange now succeeds immediately (`1024`-char access token).
  2. **Domain Course Word-Boundary Bug (`apps/api/src/services/registration-pipeline.service.ts`):** `resolveCourseForDomain` originally used substring `.includes("ai")`, which matched `"maintainable"` inside the free course `"TypeScript & Clean Architecture Foundations"` when `"Generative Al"` was submitted. Fixed using word-boundary regex (`\b...\b`) and weighted field scoring (`title > category > subtitle`). Verified live that `"Generative Al"` now matches `"Applied AI Engineering & Production RAG Systems"` (`PAID`, `5999 INR`).
  3. **Webhook Signature Case Normalization (`apps/api/src/modules/registrations/registrations.routes.ts`):** Normalized incoming `x-avigenx-signature` hex string with `.trim().toLowerCase()` before `crypto.timingSafeEqual`.
  4. **Razorpay Pending Invoice Reconciliation (`apps/api/src/modules/payments/payments.routes.ts`):** Updated `POST /api/payments/create-order` to bill the remaining balance of any matching pending `Invoice` for `(studentId, courseId)`, and updated `/verify` and `/webhook` to regenerate the `PAID` Invoice PDF and trigger Google Sheet sync.

---

## 2. Passed Checks

### A. Live Local Server & PostgreSQL Verification (No Mocks)
- **PostgreSQL Database (`avigenx_lms`):** Connected; 3 Prisma migrations deployed and up to date; 10 existing users and 4 published courses verified.
- **API Health (`GET /api/health`):** Returned `200 OK` on `http://localhost:4000/api/health`.
- **HMAC-SHA256 Webhook Security (`POST /api/registrations/webhook/google-form`):**
  - Unsigned request rejected with `401 Unauthorized`.
  - Invalid `x-avigenx-signature` rejected with `401 Unauthorized`.
  - Valid HMAC-SHA256 signed request accepted with `201 Created`.
- **Safe Test Registration (Dummy Student):**
  - **Student:** `Aarav Test Audit` (`audit.dummy.student@example.test`)
  - **Registration ID:** `cmxd82wkf0001fcswfsl2za8f` (`1` record created)
  - **Student ID:** `AVX-STU-2026-B1FC` (`1` unique code generated)
  - **Matched Course:** `Applied AI Engineering & Production RAG Systems` (`PAID`, `5999 INR`)
  - **Offer Letter PDF:** `AVX-OFR-2026-6BFF` generated on disk (`4,958` bytes, valid `%PDF` header) and downloaded via `GET /api/registrations/admin/:id/offer-letter` (`200 OK`, `Offer_Letter_AVX-STU-2026-B1FC_Aarav_Test_Audit.pdf`).
  - **Invoice PDF:** `AVX-INV-2026-53BF` generated on disk (`4,497` bytes, valid `%PDF` header) and downloaded via `GET /api/registrations/admin/:id/invoice` (`200 OK`, `Invoice_AVX-STU-2026-B1FC_AVX-INV-2026-53BF.pdf`).
  - **Initial Invoice Status:** `PENDING` (`5999` INR) — never auto-marked `PAID` on form submission.
  - **Duplicate Submission Idempotency:** Re-submitting the identical signed payload returned `200 OK` with `duplicate: true`; database retained exactly `1` registration, `1` user, and `1` invoice.
- **Payment-Gated Enrollment Verification:**
  - Approving the registration (`POST /api/registrations/admin/:id/approve`) transitioned `registrationStatus` to `APPROVED` while keeping `enrollmentStatus` as `PENDING` because the course is `PAID` and the invoice was `PENDING`.
  - Updating invoice to `PARTIALLY_PAID` (`1000` INR) kept `enrollmentStatus` as `PENDING`.
  - Updating invoice to `PAID` (`5999` INR) automatically transitioned `enrollmentStatus` to `ACTIVE`.
- **Admin Dashboard APIs:**
  - Admin sign-in (`admin@avgovasolutions.com`) succeeded (`200 OK`).
  - `GET /api/registrations/admin/stats` returned live counts (`totalRegistrations: 1`, `todaysRegistrations: 1`, `approvedStudents: 0 -> 1`, `pendingPayments: 1 -> 0`, `completedPayments: 0 -> 1`) and accurate connector readiness flags.
- **Activation Invalid-Token Guard:** `GET /api/auth/activation/invalid_token_check_123456` returned `404 Not Found`.
- **Next.js Portal SSR Routes:**
  - `http://localhost:3002/admin/login` -> `200 OK`
  - `http://localhost:3002/admin/registrations` -> `200 OK`
  - `http://localhost:3000/student/login` -> `200 OK`
  - `http://localhost:3000/student/profile` -> `200 OK`
  - `http://localhost:3000/activate-account?token=invalid_test_token` -> `200 OK`

### B. Automated Vitest Test Suites (Mocked External Transports & In-Memory Prisma)
- `apps/api`: `13 passed` across 2 suites (`automated-enrollment.test.ts`: 6 tests covering field mapping, HMAC rejection, end-to-end mocked pipeline, OTP activation, duplicate-email linking, payment-gated enrollment, and PDF downloads; `lms.integration.test.ts`: 7 tests).
- `apps/web`: `2 passed` (`lib/utils.test.ts`).

---

## 3. Failed / Blocked Checks

| Check | Result | Observed Cause |
| --- | --- | --- |
| **Google OAuth2 Service Account Token** | **PASSED** | `avigenx-lms-integration@ed-tech-516307.iam.gserviceaccount.com` signed RS256 JWT and acquired a live Google OAuth2 token (`1024` chars). |
| **Google Drive PDF Upload (Live)** | **FAILED (404)** | Drive API returned `404 File not found: 1aKTdb5SjV76qWxME0ISo-PuXUlry1BA-` because the Drive folder has not been shared with `avigenx-lms-integration@ed-tech-516307.iam.gserviceaccount.com` yet. |
| **Google Sheets Sync (Live)** | **FAILED (403)** | Sheets API returned `403 PERMISSION_DENIED: The caller does not have permission` because Spreadsheet `1DCjBA_CLASZtzE52lQ4GQd6hCkNHReIluWeOeRCZ6Nw` has not been shared with `avigenx-lms-integration@ed-tech-516307.iam.gserviceaccount.com` yet. |
| **Email Delivery & PDF Attachments (Live)** | **FAILED** | Logged `FAILED` on `EMAIL_REGISTRATION`, `EMAIL_OFFER_LETTER`, `EMAIL_INVOICE`, `EMAIL_ACTIVATION`: Neither `RESEND_API_KEY` (placeholder) nor `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` is configured. |
| **Student Account Activation via Live Email OTP** | **BLOCKED** | Because live email delivery failed, a newly registered student cannot receive the Email OTP / activation URL in an inbox without configuring Resend or SMTP. (Endpoint logic & bcrypt password hashing are verified in `automated-enrollment.test.ts` with mocked email transport.) |
| **SMS / WhatsApp Notifications (Live)** | **SKIPPED** | Logged `SKIPPED`: `MOBILE_NOTIFICATION_PROVIDER` is `NONE` and no Fast2SMS / MSG91 / WhatsApp Cloud API keys are configured. |
| **Razorpay Test Mode Order Creation (Live)** | **FAILED (503)** | `POST /api/payments/create-order` returned `503 SERVICE_UNAVAILABLE`: `RAZORPAY_KEY_ID` (`rzp_test_replace_me`) and `RAZORPAY_KEY_SECRET` are placeholders. |
| **Interactive Chrome Browser Inspection** | **BLOCKED** | Browser automation could not attach because Chrome remote debugging (`DevToolsActivePort`) was not active on this machine. Portal routes were verified via HTTP `200` SSR checks instead. |

---

## 4. Missing & Placeholder Environment Variables (`.env` vs `.env.example`)

Audited without exposing secret values:

- **Placeholders (Must Replace Before Production):**
  - `JWT_ACCESS_SECRET`
  - `JWT_REFRESH_SECRET`
  - `GOOGLE_FORM_WEBHOOK_SECRET`
  - `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` (for S3/R2 asset uploads)
  - `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET` (for video streaming)
  - `RESEND_API_KEY` (unless using SMTP fallback)
- **Missing (Not Set):**
  - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` (only needed if not using Resend)
  - `FAST2SMS_API_KEY` / `MSG91_AUTH_KEY` / `WHATSAPP_PHONE_NUMBER_ID` + `WHATSAPP_ACCESS_TOKEN` (optional; required only if enabling SMS/WhatsApp notifications)
  - `AVIGENX_GSTIN` (optional; printed on invoices when set)
- **Configured (Verified Live):**
  - `GOOGLE_SERVICE_ACCOUNT_EMAIL` (`avigenx-lms-integration@ed-tech-516307.iam.gserviceaccount.com`) + `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`

---

## 5. External Integration Status Summary

- **Google API Connection Status:** **OAuth2 Authenticated; Resource Sharing Needed.**
  - Service account `avigenx-lms-integration@ed-tech-516307.iam.gserviceaccount.com` is configured in `.env` and acquires live OAuth2 tokens.
  - Target Spreadsheet ID (`1DCjBA_CLASZtzE52lQ4GQd6hCkNHReIluWeOeRCZ6Nw`, `gid=1197309852`) and Drive Folder ID (`1aKTdb5SjV76qWxME0ISo-PuXUlry1BA-`) are configured.
  - **Action Required:** Share both the Spreadsheet (`1DCjBA_CLASZtzE52lQ4GQd6hCkNHReIluWeOeRCZ6Nw`) and the Drive Folder (`1aKTdb5SjV76qWxME0ISo-PuXUlry1BA-`) with `avigenx-lms-integration@ed-tech-516307.iam.gserviceaccount.com` as **Editor**, then click **Sync Sheet** / **Regenerate Docs & Drive** in `/admin/registrations`. Attach `scripts/google-apps-script/Code.gs` if testing live Google Form submissions.
- **Email Delivery Status:** **Not Connected.**
  - Resend (`RESEND_API_KEY`) is placeholder and SMTP (`SMTP_HOST`) is unset.
- **SMS / WhatsApp Delivery Status:** **Disabled (`NONE`).**
  - Consent gating and Fast2SMS/MSG91/WhatsApp Cloud adapters are implemented, awaiting provider selection and API key.

---

## 6. Deployment Requirements

1. **Database:** PostgreSQL >= 15 with `pnpm prisma:migrate:deploy` and `pnpm prisma:generate`.
2. **Domain & HTTPS:** Deploy API (`apps/api`, port `4000` or reverse-proxied `/api`) and Web (`apps/web`) over HTTPS so Google Apps Script (`UrlFetchApp`) can reach `https://<domain>/api/registrations/webhook/google-form`.
3. **Secrets Management:** Generate 64-byte random hex strings for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `GOOGLE_FORM_WEBHOOK_SECRET`.
4. **Course Catalog & Domain Mapping:** In **Admin -> Registrations -> Domain-Course Mappings**, map all Google Form `Domain` options (e.g., `Android Development`, `DevOps & Cloud`, `Cyber Security`, `Data Science`, `Data Analytics`, `VLSI Design`, `Full-Stack Development`, `Generative AI`) to published LMS courses, fees, and tax percentages.
5. **Google Form Enhancements (Recommended):** Add optional questions for `Mobile Number`, `WhatsApp Number`, `Qualification`, `Address`, and `Notification Consent` to the live Google Form (`1FAIpQLSezF79oejXP3dhqYHDQsch4iOjUENY4h_cnArCYTlnReIm9fg`) if you want those collected at submission time.
6. **Persistent Document Storage:** Mount persistent volume on `apps/api/uploads` (or configure S3/R2 + Google Drive) so locally cached PDFs survive container restarts.

---

## 7. Remaining Production Blockers

1. **Share the Google Spreadsheet and Drive Folder with `avigenx-lms-integration@ed-tech-516307.iam.gserviceaccount.com` as Editor** (fixes the `403 PERMISSION_DENIED` on Sheets and `404 notFound` on Drive).
2. **Deploy Google Apps Script (`scripts/google-apps-script/Code.gs`) on the live Google Spreadsheet** with `WEBHOOK_URL` and `WEBHOOK_SECRET` + `On form submit` installable trigger (blocks automatic triggers from real form submissions).
3. **Configure Email Provider (`RESEND_API_KEY` or `SMTP_*`)** with verified sender domain (blocks live Email 1–4 delivery and student Email OTP activation).
4. **Replace Placeholder Security Secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GOOGLE_FORM_WEBHOOK_SECRET`)** before setting `NODE_ENV=production`.
5. **Configure Razorpay Test/Live Keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`)** to enable online paid-course checkout.
6. **(Optional) Configure SMS/WhatsApp Provider** if mobile notifications are required at launch.

---

*Note: One safe dummy test registration (`Aarav Test Audit`, `audit.dummy.student@example.test`, Student ID `AVX-STU-2026-B1FC`) remains in the local PostgreSQL database so you can inspect it directly in the Admin Portal (`/admin/registrations`).*
