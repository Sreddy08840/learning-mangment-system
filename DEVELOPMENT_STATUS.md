# AVGOVA SOLUTIONS PRIVATE LIMITED – LMS Development Status

**Institution:** AVGOVA SOLUTIONS PRIVATE LIMITED  
**Platform:** AVGOVA LMS (*Learn. Build. Grow.*)  
**Last Updated:** 2026-12-03

## Phase Tracker

| Phase | Scope | Status | Notes |
| --- | --- | --- | --- |
| Phase 1 | Monorepo, shared schemas, Prisma schema, migration SQL, seed, env template | Completed | `pnpm` workspace (`apps/web`, `apps/api`, `packages/shared`), 25 Prisma models, SQL migration in `prisma/migrations/20261203000000_init/migration.sql`, `prisma/seed.ts` |
| Phase 2 | Backend core, Auth (JWT rotation, RBAC), User profiles | Completed | `bcryptjs`, JWT access + rotating refresh tokens with reuse revocation, role & mentor-approval middleware |
| Phase 3 | Admin dashboard APIs & Mentor approval workflow | Completed | Overview analytics, mentor approve/reject/suspend/activate/assign categories, student management, course lifecycle, audit logs, settings |
| Phase 4 | Mentor dashboard APIs & Course builder | Completed | Course CRUD, module & lesson builder, resource attachments, draft deletion, approval submission |
| Phase 5 | File uploads (S3/R2), Mux video streaming, Course publishing | Completed | Presigned S3/R2 upload service, Mux direct upload & signed playback URL service, admin course approval |
| Phase 6 | Student dashboard APIs, Course discovery & Free enrollment | Completed | Catalog filtering, lesson access gating, free enrollment, Video Learning Player & lesson progress tracking |
| Phase 7 | Razorpay integration, signature verification & webhooks | Completed | Server-side order creation, HMAC SHA-256 signature verification, webhook idempotency (`webhookEventId`), refunds |
| Phase 8 | Live classes (Zoom/Meet), Assignments, Quizzes | Completed | Live class scheduling & reminders, assignment submission & grading, MCQ quiz builder, timed UI & server scoring |
| Phase 9 | Real-time Mentor-Student chat (Socket.IO + REST) | Completed | Participant-authorized conversations, Socket.IO room events (`message:new`, `message:read`), unread counts |
| Phase 10 | Certificates (PDF + verification), Notifications (Resend + In-app), Analytics | Completed | PDFKit branded certificates, completion + quiz-pass gating, public `/verify-certificate` lookup, Resend email templates |
| Phase 11 | Frontend Public Site, Dashboards, Tests, Build & Docs | Completed | All 34 Next.js routes built, Vitest integration (5 suites) & unit (2 suites) passing, docs in `docs/` & `README.md` |

## Pending Environment / Infrastructure Actions (User Setup)

1. Configure `DATABASE_URL` in `.env` pointing to your PostgreSQL instance, then run:
   - `pnpm prisma:migrate:deploy`
   - `pnpm prisma:seed`
2. Populate third-party credentials in `.env` / `apps/web/.env.local` as needed for live services:
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`
   - `STORAGE_PROVIDER`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` (AWS S3 or Cloudflare R2)
   - `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`
   - `RESEND_API_KEY`, `EMAIL_FROM`
