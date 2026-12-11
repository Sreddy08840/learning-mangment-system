# AVGOVA SOLUTIONS PRIVATE LIMITED — Learning Management System (AVGOVA LMS)

**Tagline:** *Learn. Build. Grow.*

A full-stack, organization-based Learning Management System built for **AVGOVA SOLUTIONS PRIVATE LIMITED** using a `pnpm` monorepo with Next.js App Router, Express.js, PostgreSQL, Prisma ORM, JWT token rotation, Razorpay payments, Socket.IO real-time chat, Mux video streaming, AWS S3 / Cloudflare R2 presigned uploads, and Resend email notifications.

---

## Monorepo Architecture

```text
avigenx-lms/
├── apps/
│   ├── web/                 # Next.js 15 App Router frontend (Tailwind CSS, Lucide, Dark/Light mode)
│   └── api/                 # Express.js TypeScript REST API + Socket.IO + PDFKit
├── packages/
│   └── shared/              # Shared Zod validation schemas, TypeScript types & brand constants
├── prisma/
│   ├── schema.prisma        # Normalized PostgreSQL schema (25 models)
│   ├── migrations/          # SQL migration history
│   └── seed.ts              # Idempotent seed script (Admin, Mentors, Students, Courses, Quiz, Certificate)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── AUTOMATED_ENROLLMENT_SYSTEM.md
│   └── DEPLOYMENT.md
├── scripts/
│   └── google-apps-script/Code.gs
├── .env.example
├── DEVELOPMENT_STATUS.md
└── package.json
```

---

## Core Capabilities

- **Public Portal (`/`)**: Hero showcase, curated categories, popular courses, mentor directory, mentor profiles, course details with free/paid checkout, certificate verification (`/verify-certificate`), About, and Contact inquiry form.
- **Role-Based Portals**:
  - **Admin (`/admin`)**: Executive overview & enrollment analytics, mentor application approval/suspension, student management, course approval/publishing/archiving, category management, Razorpay transaction & refund management, live class monitoring, audit logs, and platform settings.
  - **Mentor (`/mentor`)**: Approval-gated dashboard, multi-module/lesson Course Builder, video/resource attachment, Zoom/Google Meet live class scheduling + reminders, assignment creation & grading, MCQ quiz builder & results, enrolled student tracking, real-time chat, and faculty profile.
  - **Student (`/student`)**: Learning overview, course discovery, free & Razorpay-verified paid enrollment, interactive Video Learning Player with lesson completion & downloadable resources, live classes, assignment submission & feedback, quiz runner with instant diagnostics, PDF certificate generation & download, real-time mentor chat, and payment history.

---

## Local Development Setup

### 1. Prerequisites
- Node.js `>= 20`
- pnpm `>= 9`
- PostgreSQL `>= 15`

### 2. Environment Configuration
Copy `.env.example` to `.env` in the repository root and set your PostgreSQL `DATABASE_URL` and secrets:

```bash
cp .env.example .env
```

Also create `apps/web/.env.local` if customizing frontend endpoints:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_your_key
```

### 3. Install, Generate Prisma Client, Migrate & Seed

```bash
pnpm install
pnpm --filter @avigenx/shared build
pnpm prisma:generate
pnpm prisma:migrate:deploy
pnpm prisma:seed
```

### 4. Run Development Servers

```bash
pnpm dev
```

This launches all 4 services against the **same shared backend**:
- **Public Home & Student Portal:** `http://localhost:3000` (Student Login: `http://localhost:3000/student/login`)
- **Mentor Faculty Portal:** `http://localhost:3001` (Mentor Login: `http://localhost:3001/mentor/login`)
- **Admin Governance Portal:** `http://localhost:3002` (Admin Login: `http://localhost:3002/admin/login`)
- **Shared REST API & Socket.IO Backend:** `http://localhost:4000/api/health`

### Seeded Demo Accounts (Password: `AVGOVA@123`)
- **Admin:** `admin@avgovasolutions.com`
- **Approved Mentor:** `priya.nair@avgovasolutions.com`
- **Student:** `ananya.verma@student.avgovasolutions.com`

---

## Verification Commands

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
