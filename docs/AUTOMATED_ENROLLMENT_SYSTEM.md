# AVGOVA SOLUTIONS PRIVATE LIMITED – Automated Student Enrollment & Document Generation System

This document describes the integrated Automated Student Registration, Offer Letter & Invoice PDF Generation, LMS Account Provisioning, Notification Delivery, Google Sheets Synchronization, and Google Drive Archival system built into **AVGOVA LMS**.

---

## 1. Existing Google Resources Used

- **Google Form (Student Registration):**  
  `https://docs.google.com/forms/d/e/1FAIpQLSezF79oejXP3dhqYHDQsch4iOjUENY4h_cnArCYTlnReIm9fg/viewform`
- **Google Spreadsheet (Form Responses):**  
  `https://docs.google.com/spreadsheets/d/1DCjBA_CLASZtzE52lQ4GQd6hCkNHReIluWeOeRCZ6Nw/edit?gid=1197309852`
- **Google Drive Folder (Generated PDFs):**  
  `https://drive.google.com/drive/u/0/folders/1aKTdb5SjV76qWxME0ISo-PuXUlry1BA-`

### Inspected Live Google Form Questions & Dynamic Mapping
The backend field mapper (`apps/api/src/services/registration-mapper.ts`) dynamically normalizes the live form's exact headers:

| Live Google Form Question | Mapped LMS Field | Normalization Notes |
| --- | --- | --- |
| `Full name ` | `fullName` | Trimmed |
| `Email` | `email` | Lowercased & validated |
| `Roll No.` | `rollNumber` | Saved on registration & `StudentProfile` |
| `College Name` | `collegeName` | Saved on registration & `StudentProfile` |
| `Collage type` | `collegeType` | Normalizes `"autonomous"` / `"non automous"` |
| `Domain` | `domainSelected` | Normalizes typos like `"Generative Al"` -> `"Generative AI"`, `"Al & Machine Learning"` -> `"AI & Machine Learning"` |
| `Start Date (x/x/x in this formate)*` | `startDate` | Flexible `DD/MM/YYYY`, `MM/DD/YYYY`, and `YYYY-MM-DD` parser |
| `Duration (Only put Numbers. eg : Put "2" , not  2 months )*` | `courseDuration` | Converts `"2"` -> `"2 Months"` |

Optional fields automatically mapped if added to the Google Form or Spreadsheet:
- `Mobile Number` / `Phone` -> `mobileNumber`
- `WhatsApp Number` -> `whatsappNumber`
- `Qualification` / `Degree` -> `qualification`
- `Address` -> `address`
- `Payment Details` -> `paymentDetails` (stored as reference only; never marks an invoice PAID)
- `Notification Consent` / `SMS Consent` -> `notificationConsent`

---

## 2. Database Schema & Migrations

Extended `prisma/schema.prisma` (migration `prisma/migrations/20261207000000_automated_enrollment_system/migration.sql`):
- `User`: added `studentCode` (`AVX-STU-YYYY-XXXX`), `emailVerifiedAt`, `phoneVerifiedAt`.
- `StudentProfile`: added `rollNumber`, `collegeName`, `collegeType`, `qualification`, `whatsappNumber`, `address`, `notificationConsent`.
- `PlatformSetting`: added `autoApproveFormRegistrations`, `autoEnrollFreeCourses`, `requirePaymentForPaidCourses`, `defaultTaxPercent`, `defaultInvoiceDueDays`, `googleSheetId`, `googleDriveFolderId`.
- New tables:
  - `DomainCourseMapping`
  - `StudentRegistration` (with `idempotencyKey`, `googleResponseId`, workflow statuses, Drive links, local file paths)
  - `Invoice` (`PENDING`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`)
  - `AccountActivationToken` (SHA-256 hashed single-use tokens)
  - `OtpVerification` (SHA-256 hashed 6-digit Email/Mobile OTPs with attempt limits)
  - `AutomationDeliveryLog` (audit trail for Emails 1–4, SMS/WhatsApp, Google Drive, and Google Sheets)

Apply migrations on any environment:
```bash
pnpm prisma:migrate:deploy
pnpm prisma:generate
```

---

## 3. Google Cloud Service Account Setup (Required for Sheets & Drive)

Because Google Spreadsheets and Drive folders are private, configure a Google Cloud Service Account:

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create a project.
2. Enable **Google Sheets API** and **Google Drive API**.
3. Go to **IAM & Admin -> Service Accounts -> Create Service Account**.
4. Create a JSON key for the service account and copy either:
   - The full JSON content / file path into `GOOGLE_SERVICE_ACCOUNT_JSON`, **or**
   - `client_email` into `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `private_key` into `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`.
5. **Share both Google resources with the Service Account `client_email` as Editor:**
   - Open the Form Responses Spreadsheet (`1DCjBA_CLASZtzE52lQ4GQd6hCkNHReIluWeOeRCZ6Nw`) -> **Share** -> add the service account email -> **Editor**.
   - Open the Documents Drive Folder (`1aKTdb5SjV76qWxME0ISo-PuXUlry1BA-`) -> **Share** -> add the service account email -> **Editor**.
   - *(Note: If the Drive folder is in a Shared Drive, add the service account as Content Manager; the backend already sends `supportsAllDrives=true`.)*

---

## 4. Google Apps Script Setup (Form Submission Trigger)

1. Open the Form Responses Google Spreadsheet (`1DCjBA_CLASZtzE52lQ4GQd6hCkNHReIluWeOeRCZ6Nw`).
2. Click **Extensions -> Apps Script**.
3. Replace `Code.gs` with the contents of `scripts/google-apps-script/Code.gs`.
4. Open **Project Settings -> Script Properties** and add:
   - `WEBHOOK_URL`: `https://<your-api-domain>/api/registrations/webhook/google-form`
   - `WEBHOOK_SECRET`: exact value of `GOOGLE_FORM_WEBHOOK_SECRET` from `.env`
5. Open **Triggers -> Add Trigger**:
   - Function: `onFormSubmit`
   - Event source: `From spreadsheet`
   - Event type: `On form submit`
6. *(Optional)* Run `backfillExistingRegistrations()` once from the Apps Script editor to import any prior rows safely (duplicate submissions are ignored by `idempotencyKey`).

---

## 5. Email & Mobile Notification Configuration

### Email (Primary: Resend, Fallback: SMTP)
- **Resend:** Set `RESEND_API_KEY` and `EMAIL_FROM` in `.env`.
- **SMTP Fallback:** Leave `RESEND_API_KEY` unset/placeholder and configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and `SMTP_PASS`.
- All 4 emails are sent with PDF attachments where applicable:
  1. `Your Registration is Successful – AVGOVA SOLUTIONS PRIVATE LIMITED`
  2. `Your Offer Letter – AVGOVA SOLUTIONS PRIVATE LIMITED` (attaches `Offer_Letter_<STUDENT_ID>_<STUDENT_NAME>.pdf`)
  3. `Your Course Invoice – AVGOVA SOLUTIONS PRIVATE LIMITED` (attaches `Invoice_<STUDENT_ID>_<INVOICE_NUMBER>.pdf`)
  4. `Your LMS Account is Ready – AVGOVA SOLUTIONS PRIVATE LIMITED` (includes Student ID, LMS login URL, activation link `/activate-account?token=...`, and Email OTP)

### Mobile SMS / WhatsApp
Set `MOBILE_NOTIFICATION_PROVIDER` to one of:
- `FAST2SMS` (`FAST2SMS_API_KEY`)
- `MSG91` (`MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, `MSG91_TEMPLATE_ID`)
- `WHATSAPP_CLOUD` (`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`)
- `NONE` (disabled)

Notifications are sent only when the student has granted notification consent (`notificationConsent === true`).

---

## 6. Security & Payment Verification Rules

- **Never** stores mobile numbers as passwords; newly provisioned accounts receive an unguessable 32-byte random secret until the student activates via `/activate-account` (verifying Email OTP and setting their own strong password).
- **Duplicate accounts prevented:** Existing `User` records matched by normalized email are linked rather than duplicated, preserving existing passwords.
- **Invoices never auto-marked PAID:** Form submissions always create invoices in `PENDING` status. Payments are marked `PAID` only after Razorpay signature/webhook verification (`/api/payments/verify` or `/api/payments/webhook`) or explicit Admin verification (`PATCH /api/registrations/admin/:id/invoice`).
- **Idempotency:** Duplicate Google Form webhook deliveries with the same `idempotencyKey` / `responseId` return `200` (`duplicate: true`) without creating duplicate accounts, offer letters, or invoices.

---

## 7. Admin Portal Usage

1. Sign in to the Admin Portal (`http://localhost:3002/admin/login`).
2. Open **Registrations** (`/admin/registrations`) to:
   - View the 8 live KPI statistics cards and connector health status.
   - Configure **Domain-Course Mappings** (link Google Form `Domain` options to LMS courses, fees, and tax percentages).
   - Search by name, email, phone, or Student ID, and filter by course or status.
   - Inspect registration details, delivery logs, approve/reject registrations, update invoice payment statuses, update enrollments, download Offer Letter & Invoice PDFs, regenerate documents, resend emails/SMS, and manually trigger Google Sheet sync.
3. Configure automation flags (auto-approval, free course auto-enroll, paid course payment gating, default tax %, invoice due days) under **Governance & Settings** (`/admin/operations`).
