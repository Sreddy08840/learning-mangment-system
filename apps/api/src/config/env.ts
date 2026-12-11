import dns from "node:dns";
import net from "node:net";
import dotenv from "dotenv";
import path from "node:path";

// Prevent Node 22 Happy Eyeballs IPv6 timeout on Windows dual-stack networks
dns.setDefaultResultOrder("ipv4first");
if (typeof net.setDefaultAutoSelectFamily === "function") {
  net.setDefaultAutoSelectFamily(false);
}

dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
dotenv.config();

const isTest = process.env.NODE_ENV === "test";

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProduction: process.env.NODE_ENV === "production",
  isTest,
  port: Number(process.env.PORT || 4000),
  apiUrl: process.env.API_URL || "http://localhost:4000",
  webUrl: process.env.WEB_URL || "http://localhost:3000",
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:3000")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),

  databaseUrl: process.env.DATABASE_URL || "",

  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET ||
    (process.env.NODE_ENV === "production"
      ? (() => {
          throw new Error("JWT_ACCESS_SECRET must be set in production");
        })()
      : "dev-only-avigenx-access-secret-change-in-production"),
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ||
    (process.env.NODE_ENV === "production"
      ? (() => {
          throw new Error("JWT_REFRESH_SECRET must be set in production");
        })()
      : "dev-only-avigenx-refresh-secret-change-in-production"),
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",

  razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",

  storageProvider: (process.env.STORAGE_PROVIDER || "s3") as "s3" | "r2",
  storageBucket: process.env.STORAGE_BUCKET || "",
  storageRegion: process.env.STORAGE_REGION || "ap-south-1",
  storageEndpoint: process.env.STORAGE_ENDPOINT || "",
  storageAccessKeyId: process.env.STORAGE_ACCESS_KEY_ID || "",
  storageSecretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY || "",
  storagePublicBaseUrl: process.env.STORAGE_PUBLIC_BASE_URL || "",

  muxTokenId: process.env.MUX_TOKEN_ID || "",
  muxTokenSecret: process.env.MUX_TOKEN_SECRET || "",
  muxSigningKeyId: process.env.MUX_SIGNING_KEY_ID || "",
  muxSigningPrivateKey: process.env.MUX_SIGNING_PRIVATE_KEY || "",

  resendApiKey: process.env.RESEND_API_KEY || "",
  emailFrom: process.env.EMAIL_FROM || "AVGOVA LMS <notifications@avgovasolutions.com>",

  // Optional SMTP fallback when Resend is not configured
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",

  // Google Forms / Sheets / Drive Automation
  googleFormWebhookSecret: process.env.GOOGLE_FORM_WEBHOOK_SECRET || "",
  googleServiceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "",
  googleServiceAccountPrivateKey: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "").replace(
    /\\n/g,
    "\n",
  ),
  googleServiceAccountJson: process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "",
  googleSpreadsheetId:
    process.env.GOOGLE_SPREADSHEET_ID || "1DCjBA_CLASZtzE52lQ4GQd6hCkNHReIluWeOeRCZ6Nw",
  googleSpreadsheetTabName: process.env.GOOGLE_SPREADSHEET_TAB_NAME || "Form Responses 1",
  googleSpreadsheetGid: process.env.GOOGLE_SPREADSHEET_GID || "1197309852",
  googleDriveFolderId:
    process.env.GOOGLE_DRIVE_FOLDER_ID || "1aKTdb5SjV76qWxME0ISo-PuXUlry1BA-",
  googleDriveAppsScriptUrl: process.env.GOOGLE_DRIVE_APPS_SCRIPT_URL || "",

  // Mobile Notifications (Fast2SMS / MSG91 / WhatsApp Business Cloud API)
  mobileNotificationProvider: (process.env.MOBILE_NOTIFICATION_PROVIDER || "NONE") as
    | "NONE"
    | "FAST2SMS"
    | "MSG91"
    | "WHATSAPP_CLOUD",
  fast2smsApiKey: process.env.FAST2SMS_API_KEY || "",
  msg91AuthKey: process.env.MSG91_AUTH_KEY || "",
  msg91SenderId: process.env.MSG91_SENDER_ID || "AVGOVA",
  msg91TemplateId: process.env.MSG91_TEMPLATE_ID || "",
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
  whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || "",
  requireMobileOtpOnActivation: process.env.REQUIRE_MOBILE_OTP_ON_ACTIVATION === "true",
  requireEmailOtpOnActivation: process.env.REQUIRE_EMAIL_OTP_ON_ACTIVATION !== "false",
  trustFormPaidAmount: process.env.TRUST_FORM_PAID_AMOUNT === "true",

  // Company / Document Generation Branding
  companyName:
    process.env.AVIGENX_COMPANY_NAME || "AVGOVA SOLUTIONS PRIVATE LIMITED",
  companyShortName: process.env.AVIGENX_COMPANY_SHORT_NAME || "AVGOVA SOLUTIONS",
  lmsName: process.env.AVIGENX_LMS_NAME || "AVGOVA LMS",
  companyEmail: process.env.AVIGENX_COMPANY_EMAIL || "support@avgovasolutions.com",
  companyAddress:
    process.env.AVIGENX_COMPANY_ADDRESS ||
    "3rd Floor Classic Arena Hosur Rd, AECS Layout - A Block, Singsandra, Bengaluru, Karnataka 560068",
  companyPhone: process.env.AVIGENX_COMPANY_PHONE || "+91-80-4000-1200",
  companyWebsite: process.env.AVIGENX_COMPANY_WEBSITE || "https://avgovasolutions.com",
  companyGstin: process.env.AVIGENX_GSTIN || "",
  paymentInstructions:
    process.env.AVIGENX_PAYMENT_INSTRUCTIONS ||
    "Complete payment securely via your AVGOVA LMS Student Portal (Razorpay) or NEFT/UPI using your Invoice Number as reference.",

  zoomAccountId: process.env.ZOOM_ACCOUNT_ID || "",
  zoomClientId: process.env.ZOOM_CLIENT_ID || "",
  zoomClientSecret: process.env.ZOOM_CLIENT_SECRET || "",
};
