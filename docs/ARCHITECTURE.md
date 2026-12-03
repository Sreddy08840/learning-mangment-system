# Avigenx LMS — System Architecture

## 1. High-Level Topology

- **Client (`apps/web`)**: Next.js App Router SPA/SSR hybrid communicating with `@avigenx/api` via `fetch` (`credentials: "include"` + Bearer access token with automatic refresh-token retry) and `socket.io-client`.
- **API (`apps/api`)**: Stateless Express REST API secured with `helmet`, strict `cors`, `express-rate-limit`, Zod request validation, JWT access tokens (15m), rotating refresh tokens (7d) with reuse-detection family revocation, and Prisma ORM.
- **Database (`PostgreSQL`)**: Normalized relational schema storing monetary values in `Decimal(10, 2)`, enforcing unique enrollment (`[studentId, courseId]`), unique certificate (`[studentId, courseId]`, `certificateCode`), and webhook idempotency (`webhookEventId`).

## 2. Security Controls

1. **Authentication & Session Rotation**:
   - Passwords hashed with `bcryptjs` (cost 12).
   - Refresh tokens stored as SHA-256 hashes in `RefreshToken` grouped by `familyId`. Replay of a previously rotated token revokes the entire token family immediately.
2. **Authorization & Ownership**:
   - `requireRole(...)` enforces `ADMIN`, `MENTOR`, `STUDENT` boundaries.
   - `requireApprovedMentor` blocks unapproved/pending/suspended mentors from creating courses, live classes, assignments, or quizzes.
   - Course owners, assignment owners, and conversation participants are verified server-side on every request.
3. **Payment Integrity**:
   - Paid course enrollment is never activated from frontend callbacks alone.
   - `/api/payments/verify` verifies `HMAC-SHA256(razorpayOrderId + "|" + razorpayPaymentId, RAZORPAY_KEY_SECRET)` using `crypto.timingSafeEqual`.
   - `/api/payments/webhook` verifies `x-razorpay-signature` against raw request buffer and deduplicates via `webhookEventId`.
4. **Content Gating**:
   - Public `/api/courses/:id` strips `videoUrl`, `muxPlaybackId`, and `resources` on non-preview lessons unless the caller is enrolled, the course mentor, or an admin.
