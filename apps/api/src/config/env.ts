import dotenv from "dotenv";
import path from "node:path";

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
  emailFrom: process.env.EMAIL_FROM || "Avigenx LMS <notifications@avigenxsolutions.com>",

  zoomAccountId: process.env.ZOOM_ACCOUNT_ID || "",
  zoomClientId: process.env.ZOOM_CLIENT_ID || "",
  zoomClientSecret: process.env.ZOOM_CLIENT_SECRET || "",
};
