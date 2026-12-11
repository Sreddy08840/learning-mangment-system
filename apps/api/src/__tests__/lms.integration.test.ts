import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../config/prisma", async () => {
  const { createInMemoryPrisma } = await import("./mockPrisma");
  return {
    prisma: createInMemoryPrisma(),
  };
});

import { prisma as mockPrisma } from "../config/prisma";

vi.mock("../services/razorpay.service", async () => {
  const actual = await vi.importActual<typeof import("../services/razorpay.service")>(
    "../services/razorpay.service",
  );
  return {
    ...actual,
    isRazorpayConfigured: () => true,
    createRazorpayOrder: vi.fn(async ({ amountInInr, currency }) => ({
      id: `order_test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      amount: Math.round(amountInInr * 100),
      currency,
    })),
    verifyRazorpayPaymentSignature: ({
      orderId,
      paymentId,
      signature,
    }: {
      orderId: string;
      paymentId: string;
      signature: string;
    }) => {
      const expected = crypto
        .createHmac("sha256", "test_razorpay_secret")
        .update(`${orderId}|${paymentId}`)
        .digest("hex");
      return signature === expected;
    },
    verifyRazorpayWebhookSignature: (rawBody: string | Buffer, signature: string) => {
      const expected = crypto
        .createHmac("sha256", "test_webhook_secret")
        .update(rawBody)
        .digest("hex");
      return signature === expected;
    },
  };
});

import { createApp } from "../app";

const app = createApp();

describe("AVGOVA LMS — Full Integration Suite", () => {
  let adminToken = "";
  let mentorToken = "";
  let mentorId = "";
  let student1Token = "";
  let student1Refresh = "";
  let student1Id = "";
  let student2Token = "";
  let categoryId = "";
  let freeCourseId = "";
  let paidCourseId = "";
  let moduleId = "";
  let previewLessonId = "";
  let lockedLessonId = "";
  let assignmentId = "";
  let quizId = "";
  let quizQuestionId = "";
  let certificateCode = "";
  let conversationId = "";

  beforeAll(async () => {
    const adminHash = await bcrypt.hash("Admin@1234", 10);
    const admin = await mockPrisma.user.create({
      data: {
        email: "admin@avgovasolutions.com",
        passwordHash: adminHash,
        fullName: "AVGOVA Admin",
        role: "ADMIN",
        status: "ACTIVE",
      },
    });
    expect(admin.id).toBeTruthy();
  });

  // --------------------------------------------------------------------------
  // 1. AUTHENTICATION & REFRESH ROTATION
  // --------------------------------------------------------------------------
  it("registers student and mentor accounts, logs in, rotates refresh token, and blocks reuse", async () => {
    const stu1 = await request(app).post("/api/auth/register").send({
      fullName: "Ananya Verma",
      email: "ananya@student.avgovasolutions.com",
      password: "Password1",
      role: "STUDENT",
    });
    expect(stu1.status).toBe(201);
    expect(stu1.body.data.user.role).toBe("STUDENT");
    student1Token = stu1.body.data.accessToken;
    student1Refresh = stu1.body.data.refreshToken;
    student1Id = stu1.body.data.user.id;

    const stu2 = await request(app).post("/api/auth/register").send({
      fullName: "Kabir Singh",
      email: "kabir@student.avgovasolutions.com",
      password: "Password1",
      role: "STUDENT",
    });
    expect(stu2.status).toBe(201);
    student2Token = stu2.body.data.accessToken;

    const men = await request(app).post("/api/auth/register").send({
      fullName: "Dr. Priya Nair",
      email: "priya@avgovasolutions.com",
      password: "Password1",
      role: "MENTOR",
      headline: "Cloud Architect",
      experienceYears: 10,
      expertise: ["TypeScript", "PostgreSQL"],
    });
    expect(men.status).toBe(201);
    expect(men.body.data.user.status).toBe("PENDING");
    mentorToken = men.body.data.accessToken;
    mentorId = men.body.data.user.id;

    // Invalid password rejected
    const badLogin = await request(app).post("/api/auth/login").send({
      email: "ananya@student.avgovasolutions.com",
      password: "WrongPassword1",
    });
    expect(badLogin.status).toBe(401);

    // Admin login
    const adminLogin = await request(app).post("/api/auth/login").send({
      email: "admin@avgovasolutions.com",
      password: "Admin@1234",
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken;

    // Refresh token rotation
    const rotated = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: student1Refresh });
    expect(rotated.status).toBe(200);
    expect(rotated.body.data.accessToken).toBeTruthy();

    // Replay of old refresh token triggers reuse detection (401)
    const replay = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: student1Refresh });
    expect(replay.status).toBe(401);

    student1Token = rotated.body.data.accessToken;
  });

  // --------------------------------------------------------------------------
  // 2. RBAC & MENTOR APPROVAL
  // --------------------------------------------------------------------------
  it("enforces role boundaries and blocks unapproved mentors until approved by admin", async () => {
    // Student cannot access admin routes
    const stuAdmin = await request(app)
      .get("/api/admin/mentors")
      .set("Authorization", `Bearer ${student1Token}`);
    expect(stuAdmin.status).toBe(403);

    // Admin creates category
    const catRes = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Full-Stack Engineering", description: "Web & APIs" });
    expect(catRes.status).toBe(201);
    categoryId = catRes.body.data.id;

    // Pending mentor cannot create course
    const blockedCourse = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({
        title: "Unauthorized Course",
        description: "Pending mentor should not be allowed to create courses.",
        categoryId,
        courseType: "FREE",
        price: 0,
      });
    expect(blockedCourse.status).toBe(403);

    // Admin approves mentor
    const approveRes = await request(app)
      .patch(`/api/admin/mentors/${mentorId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ notes: "Verified credentials" });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.mentorProfile.approvalStatus).toBe("APPROVED");
  });

  // --------------------------------------------------------------------------
  // 3. COURSE CREATION, MODULES, LESSONS & PUBLISHING
  // --------------------------------------------------------------------------
  it("allows approved mentor to build courses, keeps drafts private, and publishes via admin approval", async () => {
    const freeRes = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({
        title: "TypeScript Clean Architecture",
        subtitle: "Free foundational course",
        description: "Master TypeScript strict mode, Zod schemas, and modular architecture.",
        categoryId,
        courseType: "FREE",
        price: 0,
        skillLevel: "BEGINNER",
      });
    expect(freeRes.status).toBe(201);
    freeCourseId = freeRes.body.data.id;

    // Draft course must NOT appear in public catalog or be accessible to students
    const publicList = await request(app).get("/api/courses");
    expect(publicList.body.data.length).toBe(0);

    const studentDraftGet = await request(app)
      .get(`/api/courses/${freeCourseId}`)
      .set("Authorization", `Bearer ${student1Token}`);
    expect(studentDraftGet.status).toBe(404);

    // Add module + preview lesson + locked lesson
    const modRes = await request(app)
      .post(`/api/courses/${freeCourseId}/modules`)
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({ title: "Module 1: Essentials" });
    expect(modRes.status).toBe(201);
    moduleId = modRes.body.data.id;

    const previewRes = await request(app)
      .post("/api/lessons")
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({
        moduleId,
        title: "Lesson 1: Intro (Preview)",
        videoUrl: "https://cdn.avgova.test/preview.mp4",
        durationSeconds: 300,
        isPreview: true,
      });
    expect(previewRes.status).toBe(201);
    previewLessonId = previewRes.body.data.id;

    const lockedRes = await request(app)
      .post("/api/lessons")
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({
        moduleId,
        title: "Lesson 2: Advanced Patterns",
        videoUrl: "https://cdn.avgova.test/secret-lesson2.mp4",
        durationSeconds: 600,
        isPreview: false,
      });
    expect(lockedRes.status).toBe(201);
    lockedLessonId = lockedRes.body.data.id;

    // Submit & Admin approve/publish
    const submitRes = await request(app)
      .post(`/api/courses/${freeCourseId}/submit`)
      .set("Authorization", `Bearer ${mentorToken}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe("PENDING_APPROVAL");

    const pubRes = await request(app)
      .patch(`/api/admin/courses/${freeCourseId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.status).toBe("PUBLISHED");

    // Create & publish a paid course as well
    const paidRes = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({
        title: "Enterprise Next.js & PostgreSQL",
        description: "Production architecture bootcamp with Razorpay and Socket.IO.",
        categoryId,
        courseType: "PAID",
        price: 4999,
        skillLevel: "INTERMEDIATE",
      });
    paidCourseId = paidRes.body.data.id;
    await request(app)
      .post(`/api/courses/${paidCourseId}/modules`)
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({ title: "Module 1" })
      .then((m) =>
        request(app)
          .post("/api/lessons")
          .set("Authorization", `Bearer ${mentorToken}`)
          .send({ moduleId: m.body.data.id, title: "Paid Intro", isPreview: false }),
      );
    await request(app)
      .post(`/api/courses/${paidCourseId}/submit`)
      .set("Authorization", `Bearer ${mentorToken}`);
    await request(app)
      .patch(`/api/admin/courses/${paidCourseId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
  });

  // --------------------------------------------------------------------------
  // 4. LESSON ACCESS GATING, FREE ENROLLMENT, PAID ENROLLMENT & WEBHOOKS
  // --------------------------------------------------------------------------
  it("gates non-preview lessons, handles free enrollment, and verifies Razorpay signatures", async () => {
    // Unenrolled student sees preview URL but NOT locked lesson URL
    const details = await request(app)
      .get(`/api/courses/${freeCourseId}`)
      .set("Authorization", `Bearer ${student1Token}`);
    const lessons = details.body.data.modules[0].lessons;
    expect(lessons[0].videoUrl).toBe("https://cdn.avgova.test/preview.mp4");
    expect(lessons[1].videoUrl).toBeNull();
    expect(lessons[1].locked).toBe(true);

    // Unenrolled student blocked from learning player & non-preview lesson
    const blockedPlayer = await request(app)
      .get(`/api/learning/courses/${freeCourseId}`)
      .set("Authorization", `Bearer ${student1Token}`);
    expect(blockedPlayer.status).toBe(403);

    const previewAccess = await request(app)
      .get(`/api/learning/lessons/${previewLessonId}`)
      .set("Authorization", `Bearer ${student1Token}`);
    expect(previewAccess.status).toBe(200);

    // Cannot enroll in paid course via free endpoint
    const paidViaFree = await request(app)
      .post("/api/enrollments")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ courseId: paidCourseId });
    expect(paidViaFree.status).toBe(400);

    // Free enrollment succeeds & prevents duplicates
    const freeEnroll = await request(app)
      .post("/api/enrollments")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ courseId: freeCourseId });
    expect(freeEnroll.status).toBe(201);

    const dupEnroll = await request(app)
      .post("/api/enrollments")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ courseId: freeCourseId });
    expect(dupEnroll.status).toBe(409);

    // Paid course order + invalid signature rejection + valid signature verification + idempotency
    const orderRes = await request(app)
      .post("/api/payments/create-order")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ courseId: paidCourseId });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.orderId;

    const badVerify = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({
        razorpayOrderId: orderId,
        razorpayPaymentId: "pay_test_123",
        razorpaySignature: "tampered_signature",
      });
    expect(badVerify.status).toBe(400);

    const validSignature = crypto
      .createHmac("sha256", "test_razorpay_secret")
      .update(`${orderId}|pay_test_123`)
      .digest("hex");

    const goodVerify = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({
        razorpayOrderId: orderId,
        razorpayPaymentId: "pay_test_123",
        razorpaySignature: validSignature,
      });
    expect(goodVerify.status).toBe(200);
    expect(goodVerify.body.data.enrollment.courseId).toBe(paidCourseId);

    // Idempotent re-verify
    const reVerify = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({
        razorpayOrderId: orderId,
        razorpayPaymentId: "pay_test_123",
        razorpaySignature: validSignature,
      });
    expect(reVerify.status).toBe(200);
    expect(reVerify.body.data.alreadyProcessed).toBe(true);

    // Webhook HMAC verification + idempotency
    const webhookPayload = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_test_123", order_id: orderId } } },
    });
    const webhookSig = crypto
      .createHmac("sha256", "test_webhook_secret")
      .update(webhookPayload)
      .digest("hex");
    const wh1 = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", webhookSig)
      .set("x-razorpay-event-id", "evt_unique_001")
      .send(webhookPayload);
    expect(wh1.status).toBe(200);
  });

  // --------------------------------------------------------------------------
  // 5. ASSIGNMENTS, QUIZZES, CHAT & CERTIFICATES
  // --------------------------------------------------------------------------
  it("handles assignments, quiz scoring, chat permissions, and PDF certificate generation", async () => {
    // Mentor creates assignment
    const assignRes = await request(app)
      .post("/api/assignments")
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({
        courseId: freeCourseId,
        title: "Build Zod Validator",
        instructions: "Implement strict request schema validation with unit tests.",
        maxMarks: 100,
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      });
    expect(assignRes.status).toBe(201);
    assignmentId = assignRes.body.data.id;

    // Student 1 submits; Student 2 (unenrolled) cannot submit or see Student 1's submission
    const stu2BlockedSub = await request(app)
      .post("/api/submissions")
      .set("Authorization", `Bearer ${student2Token}`)
      .send({ assignmentId, contentText: "Unenrolled attempt" });
    expect(stu2BlockedSub.status).toBe(403);

    const stu1Sub = await request(app)
      .post("/api/submissions")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ assignmentId, contentText: "https://github.com/ananya/zod-lab" });
    expect(stu1Sub.status).toBe(201);

    const stu2ReadSubs = await request(app)
      .get(`/api/assignments/${assignmentId}/submissions`)
      .set("Authorization", `Bearer ${student2Token}`);
    expect(stu2ReadSubs.body.data.length).toBe(0);

    // Mentor grades Student 1
    const gradeRes = await request(app)
      .patch(`/api/submissions/${stu1Sub.body.data.id}/grade`)
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({ marksAwarded: 95, feedback: "Clean schema design!" });
    expect(gradeRes.status).toBe(200);
    expect(gradeRes.body.data.marksAwarded).toBe(95);

    // Quiz creation & scoring
    const quizRes = await request(app)
      .post("/api/quizzes")
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({
        courseId: freeCourseId,
        title: "TypeScript Quiz",
        passingPercentage: 60,
        questions: [
          {
            prompt: "Which keyword narrows a discriminated union?",
            options: [
              { id: "a", text: "switch" },
              { id: "b", text: "goto" },
            ],
            correctOptionId: "a",
            points: 1,
          },
        ],
      });
    expect(quizRes.status).toBe(201);
    quizId = quizRes.body.data.id;
    quizQuestionId = quizRes.body.data.questions[0].id;

    // Student fetches quiz — answers must be stripped
    const stuQuizView = await request(app)
      .get(`/api/quizzes/${quizId}`)
      .set("Authorization", `Bearer ${student1Token}`);
    expect(stuQuizView.status).toBe(200);
    expect(stuQuizView.body.data.questions[0].correctOptionId).toBeUndefined();

    // Certificate blocked before 100% progress & quiz pass
    const certEarly = await request(app)
      .post("/api/certificates/generate")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ courseId: freeCourseId });
    expect(certEarly.status).toBe(400);

    // Complete both lessons -> progress 100%
    await request(app)
      .post(`/api/learning/lessons/${previewLessonId}/complete`)
      .set("Authorization", `Bearer ${student1Token}`);
    const complete2 = await request(app)
      .post(`/api/learning/lessons/${lockedLessonId}/complete`)
      .set("Authorization", `Bearer ${student1Token}`);
    expect(complete2.body.data.progressPercent).toBe(100);

    // Still blocked until quiz is passed
    const certBeforeQuiz = await request(app)
      .post("/api/certificates/generate")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ courseId: freeCourseId });
    expect(certBeforeQuiz.status).toBe(400);

    // Student passes quiz
    const attemptRes = await request(app)
      .post(`/api/quizzes/${quizId}/attempts`)
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ answers: { [quizQuestionId]: "a" } });
    expect(attemptRes.status).toBe(201);
    expect(attemptRes.body.data.passed).toBe(true);
    expect(attemptRes.body.data.scorePercentage).toBe(100);

    // Generate Certificate + PDF download + Public verification
    const certRes = await request(app)
      .post("/api/certificates/generate")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ courseId: freeCourseId });
    expect(certRes.status).toBe(201);
    certificateCode = certRes.body.data.certificateCode;

    const verifyCert = await request(app).get(`/api/certificates/verify/${certificateCode}`);
    expect(verifyCert.status).toBe(200);
    expect(verifyCert.body.data.valid).toBe(true);

    const pdfRes = await request(app)
      .get(`/api/certificates/${certRes.body.data.id}/download`)
      .set("Authorization", `Bearer ${student1Token}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");

    // Chat authorization: Student 2 (unenrolled) blocked; Student 1 allowed
    const chatBlocked = await request(app)
      .post("/api/conversations")
      .set("Authorization", `Bearer ${student2Token}`)
      .send({ mentorId, courseId: freeCourseId });
    expect(chatBlocked.status).toBe(403);

    const chatAllowed = await request(app)
      .post("/api/conversations")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ mentorId, courseId: freeCourseId });
    expect(chatAllowed.status).toBe(201);
    conversationId = chatAllowed.body.data.id;

    const msgRes = await request(app)
      .post("/api/messages")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ conversationId, content: "Thank you for the course, Dr. Nair!" });
    expect(msgRes.status).toBe(201);

    // Student 2 cannot read Student 1's conversation messages
    const snoopMsgs = await request(app)
      .get(`/api/conversations/${conversationId}/messages`)
      .set("Authorization", `Bearer ${student2Token}`);
    expect(snoopMsgs.status).toBe(403);
  });

  // --------------------------------------------------------------------------
  // 6. ADMIN PROVISIONING OF STUDENT & MENTOR CREDENTIALS
  // --------------------------------------------------------------------------
  it("allows admin to create student & mentor credentials and reset user passwords", async () => {
    // Non-admin cannot create credentials
    const nonAdminRes = await request(app)
      .post("/api/admin/students")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({
        fullName: "Blocked User",
        email: "blocked@avgovasolutions.com",
        password: "Password1",
      });
    expect(nonAdminRes.status).toBe(403);

    // Admin creates student credentials with direct course assignment
    const createStu = await request(app)
      .post("/api/admin/students")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "Provisioned Student",
        email: "provisioned.student@avgovasolutions.com",
        password: "StuPass123",
        education: "B.Tech CS",
        courseIds: [freeCourseId],
      });
    expect(createStu.status).toBe(201);
    expect(createStu.body.data.assignedCoursesCount).toBe(1);
    const createdStudentId = createStu.body.data.id;

    // Provisioned student can immediately sign in and access assigned course
    const stuLogin = await request(app).post("/api/auth/login").send({
      email: "provisioned.student@avgovasolutions.com",
      password: "StuPass123",
    });
    expect(stuLogin.status).toBe(200);
    expect(stuLogin.body.data.user.role).toBe("STUDENT");

    const assignedLearning = await request(app)
      .get(`/api/learning/courses/${freeCourseId}`)
      .set("Authorization", `Bearer ${stuLogin.body.data.accessToken}`);
    expect(assignedLearning.status).toBe(200);

    // Admin assigns paid course directly to existing student
    const assignPaid = await request(app)
      .post(`/api/admin/students/${createdStudentId}/assign-courses`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ courseIds: [paidCourseId] });
    expect(assignPaid.status).toBe(200);
    expect(assignPaid.body.data.assignedCount).toBe(1);

    const paidLearning = await request(app)
      .get(`/api/learning/courses/${paidCourseId}`)
      .set("Authorization", `Bearer ${stuLogin.body.data.accessToken}`);
    expect(paidLearning.status).toBe(200);

    // Admin creates auto-approved mentor credentials
    const createMen = await request(app)
      .post("/api/admin/mentors")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "Provisioned Mentor",
        email: "provisioned.mentor@avgovasolutions.com",
        password: "MenPass123",
        headline: "DevOps Architect",
        expertise: ["Docker", "Kubernetes"],
        experienceYears: 8,
        autoApprove: true,
      });
    expect(createMen.status).toBe(201);
    expect(createMen.body.data.mentorProfile.approvalStatus).toBe("APPROVED");

    // Duplicate email rejected
    const dupMen = await request(app)
      .post("/api/admin/mentors")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        fullName: "Duplicate Mentor",
        email: "provisioned.mentor@avgovasolutions.com",
        password: "MenPass123",
      });
    expect(dupMen.status).toBe(409);

    // Provisioned mentor can sign in and immediately create a course
    const menLogin = await request(app).post("/api/auth/login").send({
      email: "provisioned.mentor@avgovasolutions.com",
      password: "MenPass123",
    });
    expect(menLogin.status).toBe(200);

    const menCourse = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${menLogin.body.data.accessToken}`)
      .send({
        title: "Docker & Kubernetes Production",
        description: "Container orchestration workshop by an admin-provisioned mentor.",
        categoryId,
        courseType: "FREE",
        price: 0,
      });
    expect(menCourse.status).toBe(201);

    // Admin resets student password -> old fails, new succeeds
    const resetRes = await request(app)
      .patch(`/api/admin/users/${createdStudentId}/reset-password`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ newPassword: "NewStuPass99" });
    expect(resetRes.status).toBe(200);

    const oldPassLogin = await request(app).post("/api/auth/login").send({
      email: "provisioned.student@avgovasolutions.com",
      password: "StuPass123",
    });
    expect(oldPassLogin.status).toBe(401);

    const newPassLogin = await request(app).post("/api/auth/login").send({
      email: "provisioned.student@avgovasolutions.com",
      password: "NewStuPass99",
    });
    expect(newPassLogin.status).toBe(200);
  });

  // --------------------------------------------------------------------------
  // 7. RECORDED VIDEO & PDF STUDY MATERIAL UPLOADS
  // --------------------------------------------------------------------------
  it("allows approved mentor to upload recorded videos and PDF study materials with validation", async () => {
    // Student cannot upload to course videos or resources
    const studentVideoUpload = await request(app)
      .post("/api/uploads/direct")
      .set("Authorization", `Bearer ${student1Token}`)
      .set("x-folder", "videos")
      .set("x-file-name", "hack.mp4")
      .set("Content-Type", "video/mp4")
      .send(Buffer.from("fake-mp4-bytes"));
    expect(studentVideoUpload.status).toBe(403);

    // Unsupported executable file rejected
    const badMimeUpload = await request(app)
      .post("/api/uploads/direct")
      .set("Authorization", `Bearer ${mentorToken}`)
      .set("x-folder", "resources")
      .set("x-file-name", "payload.exe")
      .set("Content-Type", "application/x-msdownload")
      .send(Buffer.from("MZ"));
    expect(badMimeUpload.status).toBe(400);

    // Approved mentor uploads recorded class video (.mp4)
    const videoBytes = Buffer.from("0123456789abcdef-recorded-class-video");
    const videoUpload = await request(app)
      .post("/api/uploads/direct")
      .set("Authorization", `Bearer ${mentorToken}`)
      .set("x-folder", "videos")
      .set("x-file-name", "lecture-1.mp4")
      .set("Content-Type", "video/mp4")
      .send(videoBytes);
    expect(videoUpload.status).toBe(201);
    expect(videoUpload.body.data.fileUrl).toContain("/api/uploads/files/videos/");

    // HTTP 206 Range streaming works on uploaded video
    const videoPath = new URL(videoUpload.body.data.fileUrl).pathname;
    const rangeRes = await request(app).get(videoPath).set("Range", "bytes=0-3");
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers["accept-ranges"]).toBe("bytes");

    // Approved mentor uploads PDF study material and attaches to lesson
    const pdfUpload = await request(app)
      .post("/api/uploads/direct")
      .set("Authorization", `Bearer ${mentorToken}`)
      .set("x-folder", "resources")
      .set("x-file-name", "study-notes.pdf")
      .set("Content-Type", "application/pdf")
      .send(Buffer.from("%PDF-1.4\n%AVGOVA Study Material\n"));
    expect(pdfUpload.status).toBe(201);
    expect(pdfUpload.body.data.fileUrl).toContain("/api/uploads/files/resources/");

    const attachRes = await request(app)
      .post(`/api/lessons/${previewLessonId}/resources`)
      .set("Authorization", `Bearer ${mentorToken}`)
      .send({
        title: "Module 1 Study Notes",
        resourceType: "PDF",
        fileUrl: pdfUpload.body.data.fileUrl,
        fileKey: pdfUpload.body.data.key,
        fileSize: pdfUpload.body.data.fileSize,
      });
    expect(attachRes.status).toBe(201);
  });
});
