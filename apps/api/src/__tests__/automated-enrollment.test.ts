import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../config/prisma", async () => {
  const { createInMemoryPrisma } = await import("./mockPrisma");
  return {
    prisma: createInMemoryPrisma(),
  };
});

const sentEmails: Array<{
  to: string;
  subject: string;
  ctaUrl?: string;
  emailOtp?: string;
  invoiceStatus?: string;
  paidAmountFormatted?: string;
  attachments?: Array<{ filename: string; content: Buffer }>;
}> = [];

const sentSmsMessages: Array<{
  phone?: string | null;
  whatsappPhone?: string | null;
  consentGranted: boolean;
  message: string;
}> = [];

const driveUploads: Array<{ fileName: string; folderId?: string | null; size: number }> = [];
const sheetSyncCalls: Array<{ studentCode: string; registrationStatus: string; invoiceStatus: string }> = [];

vi.mock("../services/notification.service", async () => {
  const actual = await vi.importActual<typeof import("../services/notification.service")>(
    "../services/notification.service",
  );
  return {
    ...actual,
    isEmailProviderConfigured: () => ({ configured: true, provider: "RESEND" as const }),
    sendEmailNotification: vi.fn(async (params: any) => {
      sentEmails.push({
        to: params.to,
        subject: params.subject,
        ctaUrl: params.ctaUrl,
        attachments: params.attachments,
      });
      return { sent: true, id: `email_test_${sentEmails.length}`, provider: "RESEND" };
    }),
    sendRegistrationConfirmationEmail: vi.fn(async (params: any) => {
      sentEmails.push({
        to: params.to,
        subject: "Your Registration is Successful – AVGOVA",
      });
      return { sent: true, id: `email_test_${sentEmails.length}`, provider: "RESEND" };
    }),
    sendOfferLetterEmail: vi.fn(async (params: any) => {
      sentEmails.push({
        to: params.to,
        subject: "Your Offer Letter – AVGOVA",
        attachments: [{ filename: params.fileName, content: params.pdfBuffer }],
      });
      return { sent: true, id: `email_test_${sentEmails.length}`, provider: "RESEND" };
    }),
    sendInvoiceEmail: vi.fn(async (params: any) => {
      sentEmails.push({
        to: params.to,
        subject: "Your Course Invoice – AVGOVA",
        invoiceStatus: params.invoiceStatus,
        paidAmountFormatted: params.paidAmountFormatted,
        attachments: [{ filename: params.fileName, content: params.pdfBuffer }],
      });
      return { sent: true, id: `email_test_${sentEmails.length}`, provider: "RESEND" };
    }),
    sendLmsAccountActivationEmail: vi.fn(async (params: any) => {
      sentEmails.push({
        to: params.to,
        subject: "Your LMS Account is Ready – AVGOVA",
        ctaUrl: params.activationUrl,
        emailOtp: params.emailOtp,
      });
      return { sent: true, id: `email_test_${sentEmails.length}`, provider: "RESEND" };
    }),
    sendActivationOtpEmail: vi.fn(async (params: any) => {
      sentEmails.push({
        to: params.to,
        subject: "Your AVGOVA LMS Verification OTP",
        emailOtp: params.otpCode,
      });
      return { sent: true, id: `email_test_${sentEmails.length}`, provider: "RESEND" };
    }),
  };
});

vi.mock("../services/mobile-notification.service", async () => {
  const actual = await vi.importActual<typeof import("../services/mobile-notification.service")>(
    "../services/mobile-notification.service",
  );
  return {
    ...actual,
    isMobileNotificationConfigured: () => ({ configured: true, provider: "FAST2SMS" }),
    sendMobileNotification: vi.fn(async (params: any) => {
      sentSmsMessages.push(params);
      if (!params.consentGranted) {
        return { sent: false, skipped: true, provider: "FAST2SMS", reason: "No consent" };
      }
      return { sent: true, provider: "FAST2SMS", externalId: `sms_${sentSmsMessages.length}` };
    }),
  };
});

vi.mock("../services/google-drive.service", () => ({
  uploadPdfToGoogleDrive: vi.fn(async (params: any) => {
    driveUploads.push({
      fileName: params.fileName,
      folderId: params.folderId,
      size: params.pdfBuffer.length,
    });
    const fakeId = `drive_file_${driveUploads.length}`;
    return {
      uploaded: true,
      fileId: fakeId,
      webViewLink: `https://drive.google.com/file/d/${fakeId}/view`,
    };
  }),
}));

vi.mock("../services/google-sheets.service", async () => {
  const actual = await vi.importActual<typeof import("../services/google-sheets.service")>(
    "../services/google-sheets.service",
  );
  return {
    ...actual,
    syncRegistrationToGoogleSheet: vi.fn(async (data: any) => {
      sheetSyncCalls.push({
        studentCode: data.studentCode,
        registrationStatus: data.registrationStatus,
        invoiceStatus: data.invoiceStatus,
      });
      return { synced: true, rowNumber: 2 };
    }),
  };
});

import { prisma as mockPrisma } from "../config/prisma";
import { env } from "../config/env";
import { createApp } from "../app";
import { mapGoogleFormSubmission } from "../services/registration-mapper";

const app = createApp();

function signWebhookBody(body: Record<string, unknown>): Record<string, string> {
  if (!env.googleFormWebhookSecret || env.googleFormWebhookSecret.includes("replace_with")) {
    return {};
  }
  const sig = crypto
    .createHmac("sha256", env.googleFormWebhookSecret)
    .update(JSON.stringify(body))
    .digest("hex");
  return { "x-avigenx-signature": sig };
}

describe("AVGOVA SOLUTIONS PRIVATE LIMITED — Automated Enrollment, Documents, Activation & Admin Suite", () => {
  let adminToken = "";
  let paidCourseId = "";
  let freeCourseId = "";
  let registrationId = "";
  let studentCode = "";
  let activationToken = "";
  let capturedOtp = "";
  let studentJwt = "";

  beforeAll(async () => {
    const adminHash = await bcrypt.hash("Admin@1234", 10);
    const admin = await mockPrisma.user.create({
      data: {
        email: "admin.enrollment@avgovasolutions.com",
        passwordHash: adminHash,
        fullName: "AVGOVA Enrollment Admin",
        role: "ADMIN",
        status: "ACTIVE",
      },
    });

    const mentor = await mockPrisma.user.create({
      data: {
        email: "mentor.enrollment@avgovasolutions.com",
        passwordHash: adminHash,
        fullName: "Dr. Priya Nair",
        role: "MENTOR",
        status: "ACTIVE",
      },
    });

    const cat = await mockPrisma.courseCategory.create({
      data: { name: "AI & Engineering", slug: "ai-engineering", isActive: true },
    });

    const paidCourse = await mockPrisma.course.create({
      data: {
        mentorId: mentor.id,
        categoryId: cat.id,
        title: "Generative AI Engineering Bootcamp",
        slug: "generative-ai-engineering-bootcamp",
        description: "Comprehensive hands-on Generative AI engineering and RAG bootcamp.",
        courseType: "PAID",
        price: 4999,
        currency: "INR",
        status: "PUBLISHED",
      },
    });
    paidCourseId = paidCourse.id;

    const freeCourse = await mockPrisma.course.create({
      data: {
        mentorId: mentor.id,
        categoryId: cat.id,
        title: "Full-Stack Development Foundations",
        slug: "full-stack-development-foundations",
        description: "Foundational free program in full-stack TypeScript engineering.",
        courseType: "FREE",
        price: 0,
        currency: "INR",
        status: "PUBLISHED",
      },
    });
    freeCourseId = freeCourse.id;

    const loginRes = await request(app).post("/api/auth/login").send({
      email: admin.email,
      password: "Admin@1234",
    });
    adminToken = loginRes.body.data.accessToken;
  });

  beforeEach(() => {
    sentEmails.length = 0;
    sentSmsMessages.length = 0;
    driveUploads.length = 0;
    sheetSyncCalls.length = 0;
  });

  it("dynamically maps live Google Form headers including quirks and optional fields", () => {
    const mapped = mapGoogleFormSubmission({
      responseId: "resp_mapper_1",
      namedValues: {
        "Full name ": ["Test Candidate One"],
        Email: ["candidate.one@example.test"],
        "Roll No.": ["21CS045"],
        "College Name": ["Sample Institute of Technology"],
        "Collage type": ["non automous"],
        Domain: ["Generative Al"],
        "Start Date (x/x/x in this formate)*": ["15/01/2027"],
        'Duration (Only put Numbers. eg : Put "2" , not  2 months )*': ["2"],
        "Mobile Number": ["9876543210"],
        "Notification Consent": ["Yes"],
        "Paid amount": ["₹2,500"],
      },
    });

    expect(mapped.errors).toEqual([]);
    expect(mapped.data?.fullName).toBe("Test Candidate One");
    expect(mapped.data?.email).toBe("candidate.one@example.test");
    expect(mapped.data?.collegeType).toBe("Non-Autonomous");
    expect(mapped.data?.domainSelected).toBe("Generative AI");
    expect(mapped.data?.courseDuration).toBe("2 Months");
    expect(mapped.data?.mobileNumber).toBe("9876543210");
    expect(mapped.data?.notificationConsent).toBe(true);
    expect(mapped.data?.paidAmount).toBe(2500);
    expect(mapped.data?.startDate).toBeInstanceOf(Date);
  });

  it("uses the form paid amount as a fully paid invoice and emails that amount", async () => {
    const payload = {
      responseId: "gform_paid_amount_001",
      sheetRowNumber: 8,
      submittedAt: "2026-12-08T10:00:00.000Z",
      namedValues: {
        "Full name ": ["Aman Rao"],
        Email: ["aman.rao.paid@example.test"],
        Domain: ["Generative Al"],
        "Paid amount": ["₹2,500"],
        "Duration (Only put Numbers. eg : Put \"2\" , not  2 months )*": ["2"],
        "Mobile Number": ["9876500011"],
        "Notification Consent": ["Yes"],
      },
    };

    const before = sentEmails.length;
    const res = await request(app)
      .post("/api/registrations/webhook/google-form")
      .set(signWebhookBody(payload))
      .send(payload);

    expect(res.status).toBe(201);
    const detailRes = await request(app)
      .get(`/api/registrations/admin/${res.body.data.registrationId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.invoice.status).toBe("PAID");
    expect(Number(detailRes.body.data.invoice.paidAmount)).toBe(2500);
    expect(Number(detailRes.body.data.invoice.totalAmount)).toBe(2500);
    expect(Number(detailRes.body.data.invoice.taxAmount)).toBe(0);
    expect(detailRes.body.data.invoiceStatus).toBe("PAID");

    const invoiceMail = sentEmails.slice(before).find((mail) => mail.subject.includes("Invoice"));
    expect(invoiceMail?.invoiceStatus).toBe("PAID");
    expect(invoiceMail?.paidAmountFormatted).toContain("2,500.00");
    expect(invoiceMail?.attachments?.[0]?.filename).toContain("Invoice_");
    expect(sentEmails.slice(before)).toHaveLength(4);
  });

  it("rejects invalid form submissions cleanly", async () => {
    const invalidBody = {
      responseId: "resp_invalid_1",
      namedValues: {
        "Full name ": ["A"],
        Email: ["not-an-email"],
        Domain: [""],
      },
    };
    const res = await request(app)
      .post("/api/registrations/webhook/google-form")
      .set(signWebhookBody(invalidBody))
      .send(invalidBody);
    expect(res.status).toBe(400);

    if (env.googleFormWebhookSecret && !env.googleFormWebhookSecret.includes("replace_with")) {
      const badSigRes = await request(app)
        .post("/api/registrations/webhook/google-form")
        .set("x-avigenx-signature", "invalid_hmac_signature")
        .send(invalidBody);
      expect(badSigRes.status).toBe(401);
    }
  });

  it("processes Google Form submission end-to-end, generates PDFs, sends 4 emails & SMS, syncs Drive/Sheet, and enforces idempotency", async () => {
    const payload = {
      responseId: "gform_resp_riya_001",
      sheetRowNumber: 2,
      submittedAt: "2026-12-07T10:00:00.000Z",
      namedValues: {
        "Full name ": ["Riya Kulkarni"],
        Email: ["riya.kulkarni@example.test"],
        "Roll No.": ["22EC108"],
        "College Name": ["AVGOVA Demo Engineering College"],
        "Collage type": ["autonomous"],
        Domain: ["Generative Al"],
        "Start Date (x/x/x in this formate)*": ["10/01/2027"],
        'Duration (Only put Numbers. eg : Put "2" , not  2 months )*': ["3"],
        "Mobile Number": ["+919800011223"],
        Qualification: ["B.Tech ECE"],
        Address: ["Bengaluru, India"],
        "Notification Consent": ["Yes"],
      },
    };

    const res = await request(app)
      .post("/api/registrations/webhook/google-form")
      .set(signWebhookBody(payload))
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.data.duplicate).toBe(false);
    expect(res.body.data.studentCode).toMatch(/^AVX-STU-\d{4}-/);
    expect(res.body.data.offerLetterNumber).toMatch(/^AVX-OFR-\d{4}-/);
    expect(res.body.data.invoiceNumber).toMatch(/^AVX-INV-\d{4}-/);
    expect(res.body.data.registrationStatus).toBe("PENDING");
    expect(res.body.data.lmsAccountStatus).toBe("PENDING_ACTIVATION");
    expect(res.body.data.enrollmentStatus).toBe("PENDING");
    expect(res.body.data.emailDeliveryStatus).toBe("SENT");
    expect(res.body.data.smsDeliveryStatus).toBe("SENT");
    expect(res.body.data.sheetSyncStatus).toBe("SENT");

    registrationId = res.body.data.registrationId;
    studentCode = res.body.data.studentCode;

    // Verify invoice was created as PENDING (never auto-marked PAID!)
    const detailRes = await request(app)
      .get(`/api/registrations/admin/${registrationId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.invoice.status).toBe("PENDING");
    expect(Number(detailRes.body.data.invoice.totalAmount)).toBe(4999);
    expect(detailRes.body.data.course.id).toBe(paidCourseId);

    // Verify 2 PDFs uploaded to target Google Drive folder
    expect(driveUploads.length).toBe(2);
    expect(driveUploads[0].fileName).toContain(`Offer_Letter_${studentCode}_Riya_Kulkarni.pdf`);
    expect(driveUploads[1].fileName).toContain(`Invoice_${studentCode}_`);
    expect(driveUploads[0].size).toBeGreaterThan(1000);
    expect(driveUploads[1].size).toBeGreaterThan(1000);

    // Verify 4 emails sent with exact subjects & PDF attachments
    expect(sentEmails.length).toBe(4);
    expect(sentEmails[0].subject).toBe("Your Registration is Successful – AVGOVA");
    expect(sentEmails[1].subject).toBe("Your Offer Letter – AVGOVA");
    expect(sentEmails[1].attachments?.[0]?.filename).toContain("Offer_Letter_");
    expect(sentEmails[2].subject).toBe("Your Course Invoice – AVGOVA");
    expect(sentEmails[2].attachments?.[0]?.filename).toContain("Invoice_");
    expect(sentEmails[3].subject).toBe("Your LMS Account is Ready – AVGOVA");
    expect(sentEmails[3].ctaUrl).toContain("/activate-account?token=");

    const tokenMatch = sentEmails[3].ctaUrl?.match(/token=([a-f0-9]+)/i);
    expect(tokenMatch?.[1]).toBeTruthy();
    activationToken = tokenMatch![1];

    // Verify SMS notifications dispatched with consent
    expect(sentSmsMessages.length).toBe(4);
    expect(sheetSyncCalls.length).toBeGreaterThanOrEqual(1);

    // Duplicate submission check (idempotency)
    const dupRes = await request(app)
      .post("/api/registrations/webhook/google-form")
      .set(signWebhookBody(payload))
      .send(payload);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.duplicate).toBe(true);
    expect(dupRes.body.data.registrationId).toBe(registrationId);
    expect(sentEmails.length).toBe(4); // No duplicate emails sent
  });

  it("allows student to inspect activation token, verify OTP, set strong password, and log in", async () => {
    const infoRes = await request(app).get(`/api/auth/activation/${activationToken}`);
    expect(infoRes.status).toBe(200);
    expect(infoRes.body.data.studentCode).toBe(studentCode);
    expect(infoRes.body.data.requireEmailOtp).toBe(true);

    // Issue a fresh OTP via /otp/send and capture it from the mocked email
    const beforeCount = sentEmails.length;
    const otpSendRes = await request(app).post("/api/auth/otp/send").send({
      token: activationToken,
      channel: "EMAIL",
    });
    expect(otpSendRes.status).toBe(200);
    expect(sentEmails.length).toBe(beforeCount + 1);

    // Test invalid OTP rejection
    const badActivate = await request(app).post("/api/auth/activate").send({
      token: activationToken,
      password: "RiyaStrong@2027",
      emailOtp: "000000",
    });
    expect(badActivate.status).toBe(400);

    // Retrieve real OTP captured from mocked sendActivationOtpEmail
    const lastEmail = sentEmails.at(-1);
    expect(lastEmail?.emailOtp).toMatch(/^\d{6}$/);
    capturedOtp = lastEmail!.emailOtp!;

    const activateRes = await request(app).post("/api/auth/activate").send({
      token: activationToken,
      password: "RiyaStrong@2027",
      emailOtp: capturedOtp,
    });
    expect(activateRes.status).toBe(200);
    expect(activateRes.body.data.user.status).toBe("ACTIVE");
    expect(activateRes.body.data.accessToken).toBeTruthy();
    studentJwt = activateRes.body.data.accessToken;

    // Activation token cannot be reused
    const reuseRes = await request(app).post("/api/auth/activate").send({
      token: activationToken,
      password: "RiyaStrong@2027",
      emailOtp: capturedOtp,
    });
    expect(reuseRes.status).toBe(400);

    // Student can log in with the new password
    const loginRes = await request(app).post("/api/auth/login").send({
      email: "riya.kulkarni@example.test",
      password: "RiyaStrong@2027",
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.email).toBe("riya.kulkarni@example.test");
  });

  it("prevents duplicate student accounts when the same email registers for a second course", async () => {
    const usersBefore = await mockPrisma.user.count({
      where: { email: "riya.kulkarni@example.test" },
    });
    expect(usersBefore).toBe(1);

    const secondPayload = {
      responseId: "gform_resp_riya_002",
      namedValues: {
        "Full name ": ["Riya Kulkarni"],
        Email: ["riya.kulkarni@example.test"],
        Domain: ["Full-Stack Development"],
        'Duration (Only put Numbers. eg : Put "2" , not  2 months )*': ["2"],
      },
    };
    const res2 = await request(app)
      .post("/api/registrations/webhook/google-form")
      .set(signWebhookBody(secondPayload))
      .send(secondPayload);
    expect(res2.status).toBe(201);
    expect(res2.body.data.lmsAccountStatus).toBe("LINKED_EXISTING");

    const usersAfter = await mockPrisma.user.count({
      where: { email: "riya.kulkarni@example.test" },
    });
    expect(usersAfter).toBe(1);

    // Existing password still works!
    const loginRes = await request(app).post("/api/auth/login").send({
      email: "riya.kulkarni@example.test",
      password: "RiyaStrong@2027",
    });
    expect(loginRes.status).toBe(200);
  });

  it("enforces payment verification before paid course enrollment and allows admin dashboard management & PDF downloads", async () => {
    // 1. Approve paid course registration -> enrollment stays PENDING until invoice is PAID
    const approveRes = await request(app)
      .post(`/api/registrations/admin/${registrationId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.registrationStatus).toBe("APPROVED");
    expect(approveRes.body.data.enrollmentStatus).toBe("PENDING");

    // 2. Mark invoice PAID -> enrollment becomes ACTIVE automatically!
    const payRes = await request(app)
      .patch(`/api/registrations/admin/${registrationId}/invoice`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        status: "PAID",
        paymentMethod: "UPI",
        paymentReference: "UTR99887766",
        enrollStudentIfPaid: true,
      });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.invoiceStatus).toBe("PAID");
    expect(payRes.body.data.enrollmentStatus).toBe("ACTIVE");

    // 3. Admin stats & search
    const statsRes = await request(app)
      .get("/api/registrations/admin/stats")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.stats.totalRegistrations).toBe(3);
    expect(statsRes.body.data.stats.approvedStudents).toBe(1);
    expect(statsRes.body.data.stats.pendingRegistrations).toBe(2);
    expect(statsRes.body.data.stats.completedPayments).toBe(2);
    expect(statsRes.body.data.stats.pendingPayments).toBe(1);

    const searchRes = await request(app)
      .get(`/api/registrations/admin?search=${encodeURIComponent(studentCode)}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.length).toBe(1);

    // 4. Download Offer Letter & Invoice PDFs as Admin and as Student
    const adminOfferPdf = await request(app)
      .get(`/api/registrations/admin/${registrationId}/offer-letter`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminOfferPdf.status).toBe(200);
    expect(adminOfferPdf.headers["content-type"]).toContain("application/pdf");
    expect(adminOfferPdf.body.slice(0, 4).toString()).toBe("%PDF");

    const studentInvoicePdf = await request(app)
      .get(`/api/registrations/my/${registrationId}/invoice`)
      .set("Authorization", `Bearer ${studentJwt}`);
    expect(studentInvoicePdf.status).toBe(200);
    expect(studentInvoicePdf.headers["content-type"]).toContain("application/pdf");
    expect(studentInvoicePdf.body.slice(0, 4).toString()).toBe("%PDF");

    // 5. Verify free course mapping + auto-enrollment when approved
    const listAll = await request(app)
      .get("/api/registrations/admin")
      .set("Authorization", `Bearer ${adminToken}`);
    const secondReg = listAll.body.data.find((r: any) => r.course?.id === freeCourseId);
    expect(secondReg.course.id).toBe(freeCourseId);

    const approveFree = await request(app)
      .post(`/api/registrations/admin/${secondReg.id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(approveFree.status).toBe(200);
    expect(approveFree.body.data.enrollmentStatus).toBe("ACTIVE");
  });
});
