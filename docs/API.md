# Avigenx LMS — REST API Reference

Base URL: `/api` (Health check: `GET /api/health`)

## Authentication & Profile
- `POST /api/auth/register` — Student registration or Mentor application (`role: "STUDENT" | "MENTOR"`)
- `POST /api/auth/login` — Issue access + rotating refresh token
- `POST /api/auth/refresh` — Rotate refresh token with reuse detection
- `POST /api/auth/logout` — Revoke refresh token and clear cookies
- `GET /api/users/me` — Current user profile
- `PATCH /api/users/me/mentor` — Update mentor profile
- `PATCH /api/users/me/student` — Update student profile

## Admin (`/api/admin/*`)
- `GET /api/admin/overview`
- `GET /api/admin/mentors`, `POST /api/admin/mentors`, `PATCH /api/admin/mentors/:id/{approve|reject|suspend|activate|assign-categories}`
- `GET /api/admin/students`, `POST /api/admin/students`, `GET /api/admin/students/:id`, `POST /api/admin/students/:id/assign-courses`, `PATCH /api/admin/students/:id/{suspend|activate}`
- `PATCH /api/admin/users/:id/reset-password`
- `GET /api/admin/courses`, `PATCH /api/admin/courses/:id/{approve|reject|publish|unpublish|archive}`
- `GET /api/admin/payments`, `POST /api/admin/payments/:id/refund`
- `GET /api/admin/live-classes`, `GET /api/admin/certificates`, `GET /api/admin/audit-logs`
- `GET /api/admin/settings`, `PATCH /api/admin/settings`

## Courses, Modules, Lessons & Uploads
- `GET /api/categories`, `POST /api/categories`, `PATCH /api/categories/:id`, `DELETE /api/categories/:id`
- `GET /api/courses`, `GET /api/courses/:id`, `POST /api/courses`, `PATCH /api/courses/:id`, `DELETE /api/courses/:id`, `POST /api/courses/:id/submit`
- `POST /api/courses/:id/modules`, `PATCH /api/modules/:id`, `DELETE /api/modules/:id`
- `POST /api/lessons`, `PATCH /api/lessons/:id`, `DELETE /api/lessons/:id`, `POST /api/lessons/:id/resources`
- `POST /api/uploads/presign`, `POST /api/uploads/direct`, `GET /api/uploads/files/:folder/:userId/:fileName`, `POST /api/uploads/mux`

## Enrollments, Payments & Learning
- `POST /api/enrollments`, `GET /api/enrollments/my-courses`, `GET /api/enrollments/dashboard-overview`
- `POST /api/payments/create-order`, `POST /api/payments/verify`, `POST /api/payments/webhook`, `GET /api/payments/my-history`
- `GET /api/learning/courses/:courseId`, `GET /api/learning/lessons/:lessonId`, `POST /api/learning/lessons/:lessonId/complete`

## Live Classes, Assignments, Quizzes, Chat & Certificates
- `POST /api/live-classes`, `GET /api/live-classes`, `PATCH /api/live-classes/:id`, `POST /api/live-classes/:id/remind`, `DELETE /api/live-classes/:id`
- `POST /api/assignments`, `GET /api/assignments`, `GET /api/assignments/:id/submissions`, `POST /api/submissions`, `PATCH /api/submissions/:id/grade`
- `POST /api/quizzes`, `GET /api/quizzes`, `GET /api/quizzes/:id`, `POST /api/quizzes/:id/attempts`, `GET /api/quizzes/:id/results`
- `GET /api/conversations`, `POST /api/conversations`, `GET /api/conversations/:id/messages`, `PATCH /api/conversations/:id/read`, `POST /api/messages`
- `POST /api/certificates/generate`, `GET /api/certificates/my-certificates`, `GET /api/certificates/:id/download`, `GET /api/certificates/verify/:certificateId`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`
- `POST /api/contact`
