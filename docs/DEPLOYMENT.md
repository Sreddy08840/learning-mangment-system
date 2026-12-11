# AVGOVA LMS — Deployment & Credentials Guide

## Required Environment Variables

| Variable | Purpose | Required in Production |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `JWT_ACCESS_SECRET` | 64-byte random hex for access tokens | Yes |
| `JWT_REFRESH_SECRET` | 64-byte random hex for refresh tokens | Yes |
| `CORS_ORIGINS` | Allowed frontend origin(s), comma-separated | Yes |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay order & signature verification | For paid courses |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook HMAC verification | For webhooks |
| `STORAGE_PROVIDER` / `STORAGE_BUCKET` / keys | AWS S3 or Cloudflare R2 presigned uploads | For file uploads |
| `MUX_TOKEN_ID` / `MUX_TOKEN_SECRET` | Mux direct video uploads & playback | For Mux streaming |
| `RESEND_API_KEY` / `EMAIL_FROM` | Branded AVGOVA SOLUTIONS PRIVATE LIMITED email notifications | For email delivery |

## Production Build & Launch

1. Provision PostgreSQL and run migrations:
   ```bash
   pnpm prisma:generate
   pnpm prisma:migrate:deploy
   ```
2. Build packages and apps:
   ```bash
   pnpm build
   ```
3. Start services:
   - API: `pnpm --filter @avigenx/api start`
   - Web: `pnpm --filter @avigenx/web start`
