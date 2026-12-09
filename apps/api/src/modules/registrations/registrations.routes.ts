import crypto from "node:crypto";
import fs from "node:fs";
import { Router } from "express";
import {
  DeliveryStatus,
  EnrollmentStatus,
  InvoiceStatus,
  RegistrationStatus,
  Role,
} from "@prisma/client";
import {
  adminCreateRegistrationSchema,
  domainCourseMappingSchema,
  googleFormWebhookSchema,
  rejectRegistrationSchema,
  updateInvoiceStatusSchema,
  updateRegistrationEnrollmentSchema,
} from "@avigenx/shared";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { recordAuditLog } from "../../services/audit.service";
import {
  buildInvoiceFileName,
  buildOfferLetterFileName,
  resolveLocalDocumentPath,
} from "../../services/document.service";
import { isGoogleConfigured } from "../../services/google-auth.service";
import { isMobileNotificationConfigured } from "../../services/mobile-notification.service";
import { isEmailProviderConfigured } from "../../services/notification.service";
import { mapGoogleFormSubmission } from "../../services/registration-mapper";
import {
  approveStudentRegistration,
  dispatchRegistrationEmails,
  dispatchRegistrationMobileNotifications,
  evaluateAndApplyEnrollmentRule,
  generateAndStoreDocuments,
  issueActivationTokenAndOtp,
  processNewRegistrationPipeline,
  pullNewRegistrationsFromGoogleSheet,
  rejectStudentRegistration,
  syncRegistrationSheetStatus,
} from "../../services/registration-pipeline.service";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../utils/errors";
import { parsePagination, sendPaginated, sendSuccess } from "../../utils/response";

const router = Router();

function verifyWebhookSignature(req: any): void {
  const secret = env.googleFormWebhookSecret;
  if (!secret || secret.includes("replace_with")) {
    if (env.isProduction) {
      throw new UnauthorizedError("GOOGLE_FORM_WEBHOOK_SECRET is not configured");
    }
    return;
  }

  const bearer = req.headers.authorization;
  if (bearer && bearer === `Bearer ${secret}`) {
    return;
  }

  const signature = req.headers["x-avigenx-signature"] as string | undefined;
  if (!signature) {
    throw new UnauthorizedError("Missing webhook signature");
  }

  const rawBody: Buffer = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

  const sigBuf = Buffer.from(signature.trim().toLowerCase(), "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new UnauthorizedError("Invalid webhook signature");
  }
}

// ============================================================================
// GOOGLE FORM / APPS SCRIPT WEBHOOK (IDEMPOTENT)
// ============================================================================

router.post(
  "/webhook/google-form",
  validateBody(googleFormWebhookSchema),
  async (req, res, next) => {
    try {
      verifyWebhookSignature(req);

      const mapped = mapGoogleFormSubmission(req.body as Record<string, unknown>);
      if (mapped.errors.length > 0 || !mapped.data) {
        throw new BadRequestError("Invalid registration submission", {
          submission: mapped.errors,
        });
      }

      const result = await processNewRegistrationPipeline(mapped.data, {
        source: "GOOGLE_FORM",
      });

      return sendSuccess(
        res,
        {
          duplicate: result.duplicate,
          registrationId: result.registration?.id,
          studentCode: result.registration?.studentCode,
          offerLetterNumber: result.registration?.offerLetterNumber,
          invoiceNumber: result.registration?.invoiceNumber,
          registrationStatus: result.registration?.registrationStatus,
          lmsAccountStatus: result.registration?.lmsAccountStatus,
          enrollmentStatus: result.registration?.enrollmentStatus,
          emailDeliveryStatus: result.registration?.emailDeliveryStatus,
          smsDeliveryStatus: result.registration?.smsDeliveryStatus,
          sheetSyncStatus: result.registration?.sheetSyncStatus,
        },
        result.duplicate
          ? "Duplicate submission safely ignored (idempotent)"
          : "Student registration processed successfully",
        result.duplicate ? 200 : 201,
      );
    } catch (err) {
      next(err);
    }
  },
);

// ============================================================================
// STUDENT SELF-SERVICE REGISTRATION & DOCUMENT DOWNLOADS
// ============================================================================

router.get("/my", authenticate, requireRole(Role.STUDENT), async (req, res, next) => {
  try {
    const registrations = await prisma.studentRegistration.findMany({
      where: {
        OR: [{ userId: req.user!.id }, { email: req.user!.email }],
      },
      orderBy: { createdAt: "desc" },
      include: {
        invoice: true,
        course: { select: { id: true, title: true, slug: true, courseType: true, price: true } },
      },
    });
    return sendSuccess(res, registrations);
  } catch (err) {
    next(err);
  }
});

router.get(
  "/my/:id/offer-letter",
  authenticate,
  requireRole(Role.STUDENT),
  async (req, res, next) => {
    try {
      const reg = await prisma.studentRegistration.findUnique({
        where: { id: String(req.params.id) },
      });
      if (!reg || (reg.userId !== req.user!.id && reg.email !== req.user!.email)) {
        throw new ForbiddenError("You do not have access to this offer letter");
      }
      let filePath = resolveLocalDocumentPath(reg.offerLetterLocalPath);
      if (!filePath) {
        const docs = await generateAndStoreDocuments(reg.id);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${docs.offerFileName}"`);
        return res.send(docs.offerBuffer);
      }
      const fileName = buildOfferLetterFileName(reg.studentCode, reg.fullName);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
      return res.send(fs.readFileSync(filePath));
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/my/:id/invoice",
  authenticate,
  requireRole(Role.STUDENT),
  async (req, res, next) => {
    try {
      const reg = await prisma.studentRegistration.findUnique({
        where: { id: String(req.params.id) },
      });
      if (!reg || (reg.userId !== req.user!.id && reg.email !== req.user!.email)) {
        throw new ForbiddenError("You do not have access to this invoice");
      }
      let filePath = resolveLocalDocumentPath(reg.invoiceLocalPath);
      if (!filePath) {
        const docs = await generateAndStoreDocuments(reg.id);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${docs.invoiceFileName}"`);
        return res.send(docs.invoiceBuffer);
      }
      const fileName = buildInvoiceFileName(reg.studentCode, reg.invoiceNumber || "INV");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
      return res.send(fs.readFileSync(filePath));
    } catch (err) {
      next(err);
    }
  },
);

// ============================================================================
// ADMIN REGISTRATION MANAGEMENT
// ============================================================================

const adminRouter = Router();
adminRouter.use(authenticate, requireRole(Role.ADMIN));

adminRouter.get("/stats", async (_req, res, next) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalRegistrations,
      todaysRegistrations,
      approvedStudents,
      pendingRegistrations,
      rejectedRegistrations,
      activeLmsAccounts,
      pendingPayments,
      completedPayments,
    ] = await Promise.all([
      prisma.studentRegistration.count(),
      prisma.studentRegistration.count({ where: { createdAt: { gte: startOfToday } } }),
      prisma.studentRegistration.count({ where: { registrationStatus: RegistrationStatus.APPROVED } }),
      prisma.studentRegistration.count({ where: { registrationStatus: RegistrationStatus.PENDING } }),
      prisma.studentRegistration.count({ where: { registrationStatus: RegistrationStatus.REJECTED } }),
      prisma.studentRegistration.count({
        where: { lmsAccountStatus: { in: ["ACTIVE", "LINKED_EXISTING"] } },
      }),
      prisma.invoice.count({
        where: { status: { in: [InvoiceStatus.PENDING, InvoiceStatus.PARTIALLY_PAID] } },
      }),
      prisma.invoice.count({ where: { status: InvoiceStatus.PAID } }),
    ]);

    return sendSuccess(res, {
      stats: {
        totalRegistrations,
        todaysRegistrations,
        approvedStudents,
        pendingRegistrations,
        rejectedRegistrations,
        activeLmsAccounts,
        pendingPayments,
        completedPayments,
      },
      integrations: {
        google: isGoogleConfigured(),
        email: isEmailProviderConfigured(),
        mobile: isMobileNotificationConfigured(),
        spreadsheetId: env.googleSpreadsheetId,
        driveFolderId: env.googleDriveFolderId,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/", async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20);
    const search = (req.query.search as string | undefined)?.trim();
    const status = req.query.status as RegistrationStatus | undefined;
    const courseFilter = (req.query.course as string | undefined)?.trim();

    const where: Record<string, unknown> = {
      ...(status ? { registrationStatus: status } : {}),
      ...(courseFilter
        ? {
            OR: [
              { courseId: courseFilter },
              { domainSelected: { contains: courseFilter, mode: "insensitive" } },
              { courseName: { contains: courseFilter, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { mobileNumber: { contains: search, mode: "insensitive" } },
              { studentCode: { contains: search, mode: "insensitive" } },
              { invoiceNumber: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.studentRegistration.findMany({
        where: where as any,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          course: { select: { id: true, title: true, courseType: true, price: true } },
          invoice: true,
          user: { select: { id: true, email: true, status: true, studentCode: true } },
        },
      }),
      prisma.studentRegistration.count({ where: where as any }),
    ]);

    return sendPaginated(res, items, { page, limit, total });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/", validateBody(adminCreateRegistrationSchema), async (req, res, next) => {
  try {
    const b = req.body;
    const mapped = mapGoogleFormSubmission({
      idempotencyKey: `admin:${b.email}:${b.domainSelected.toLowerCase()}:${Date.now()}`,
      fullName: b.fullName,
      email: b.email,
      mobileNumber: b.mobileNumber,
      whatsappNumber: b.whatsappNumber,
      rollNumber: b.rollNumber,
      collegeName: b.collegeName,
      collegeType: b.collegeType,
      qualification: b.qualification,
      address: b.address,
      domain: b.domainSelected,
      courseDuration: b.courseDuration,
      startDate: b.startDate,
      paymentDetails: b.paymentDetails,
      notificationConsent: b.notificationConsent,
    });

    if (mapped.errors.length > 0 || !mapped.data) {
      throw new BadRequestError("Invalid registration details", { form: mapped.errors });
    }

    const result = await processNewRegistrationPipeline(mapped.data, {
      source: "ADMIN_MANUAL",
      explicitCourseId: b.courseId || null,
      autoApproveOverride: b.autoApprove,
      actorId: req.user!.id,
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: "REGISTRATION_CREATED_BY_ADMIN",
      targetType: "StudentRegistration",
      targetId: result.registration?.id || "",
      metadata: { email: b.email, domainSelected: b.domainSelected },
      ipAddress: req.ip,
    });

    return sendSuccess(res, result.registration, "Registration created and processed", 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/domain-mappings", async (_req, res, next) => {
  try {
    const mappings = await prisma.domainCourseMapping.findMany({
      orderBy: { domainLabel: "asc" },
      include: {
        course: { select: { id: true, title: true, courseType: true, price: true, status: true } },
      },
    });
    return sendSuccess(res, mappings);
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  "/domain-mappings",
  validateBody(domainCourseMappingSchema),
  async (req, res, next) => {
    try {
      const domainKey = req.body.domainLabel.trim().toLowerCase().replace(/\s+/g, " ");
      const mapping = await prisma.domainCourseMapping.upsert({
        where: { domainKey },
        create: {
          domainKey,
          domainLabel: req.body.domainLabel.trim(),
          courseId: req.body.courseId || null,
          defaultDurationMonths: req.body.defaultDurationMonths ?? null,
          defaultFee: req.body.defaultFee ?? null,
          taxPercent: req.body.taxPercent ?? null,
          isActive: req.body.isActive,
        },
        update: {
          domainLabel: req.body.domainLabel.trim(),
          courseId: req.body.courseId || null,
          defaultDurationMonths: req.body.defaultDurationMonths ?? null,
          defaultFee: req.body.defaultFee ?? null,
          taxPercent: req.body.taxPercent ?? null,
          isActive: req.body.isActive,
        },
        include: { course: { select: { id: true, title: true, courseType: true, price: true } } },
      });
      return sendSuccess(res, mapping, "Domain mapping saved");
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.delete("/domain-mappings/:mappingId", async (req, res, next) => {
  try {
    await prisma.domainCourseMapping.delete({ where: { id: String(req.params.mappingId) } });
    return sendSuccess(res, { deleted: true }, "Domain mapping removed");
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/:id", async (req, res, next) => {
  try {
    const reg = await prisma.studentRegistration.findUnique({
      where: { id: String(req.params.id) },
      include: {
        course: { select: { id: true, title: true, courseType: true, price: true, currency: true } },
        invoice: true,
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            studentCode: true,
            status: true,
            emailVerifiedAt: true,
            phoneVerifiedAt: true,
            studentProfile: true,
          },
        },
        deliveryLogs: { orderBy: { createdAt: "desc" }, take: 40 },
      },
    });
    if (!reg) throw new NotFoundError("Registration not found");
    return sendSuccess(res, reg);
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/:id/approve", async (req, res, next) => {
  try {
    const updated = await approveStudentRegistration(String(req.params.id), req.user!.id);
    return sendSuccess(res, updated, "Registration approved");
  } catch (err: any) {
    if (err instanceof Error && err.message === "Registration not found") {
      return next(new NotFoundError(err.message));
    }
    next(err);
  }
});

adminRouter.post("/:id/reject", validateBody(rejectRegistrationSchema), async (req, res, next) => {
  try {
    const updated = await rejectStudentRegistration(
      String(req.params.id),
      req.user!.id,
      req.body.reason,
    );
    return sendSuccess(res, updated, "Registration rejected");
  } catch (err: any) {
    if (err instanceof Error && err.message === "Registration not found") {
      return next(new NotFoundError(err.message));
    }
    next(err);
  }
});

adminRouter.post("/:id/generate-documents", async (req, res, next) => {
  try {
    const regId = String(req.params.id);
    const reg = await prisma.studentRegistration.findUnique({ where: { id: regId } });
    if (!reg) throw new NotFoundError("Registration not found");

    await generateAndStoreDocuments(regId);
    await syncRegistrationSheetStatus(regId).catch(() => undefined);

    await recordAuditLog({
      actorId: req.user!.id,
      action: "REGISTRATION_DOCUMENTS_GENERATED",
      targetType: "StudentRegistration",
      targetId: regId,
      ipAddress: req.ip,
    });

    const refreshed = await prisma.studentRegistration.findUnique({
      where: { id: regId },
      include: { invoice: true, deliveryLogs: { orderBy: { createdAt: "desc" }, take: 20 } },
    });
    return sendSuccess(res, refreshed, "Offer Letter & Invoice PDFs generated");
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/:id/offer-letter", async (req, res, next) => {
  try {
    const reg = await prisma.studentRegistration.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!reg) throw new NotFoundError("Registration not found");

    const filePath = resolveLocalDocumentPath(reg.offerLetterLocalPath);
    if (!filePath) {
      const docs = await generateAndStoreDocuments(reg.id);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${docs.offerFileName}"`);
      return res.send(docs.offerBuffer);
    }

    const fileName = buildOfferLetterFileName(reg.studentCode, reg.fullName);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(fs.readFileSync(filePath));
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/:id/invoice", async (req, res, next) => {
  try {
    const reg = await prisma.studentRegistration.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!reg) throw new NotFoundError("Registration not found");

    const filePath = resolveLocalDocumentPath(reg.invoiceLocalPath);
    if (!filePath) {
      const docs = await generateAndStoreDocuments(reg.id);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${docs.invoiceFileName}"`);
      return res.send(docs.invoiceBuffer);
    }

    const fileName = buildInvoiceFileName(reg.studentCode, reg.invoiceNumber || "INV");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    return res.send(fs.readFileSync(filePath));
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/:id/invoice", validateBody(updateInvoiceStatusSchema), async (req, res, next) => {
  try {
    const regId = String(req.params.id);
    const reg = await prisma.studentRegistration.findUnique({
      where: { id: regId },
      include: { invoice: true },
    });
    if (!reg || !reg.invoice) throw new NotFoundError("Registration invoice not found");

    const courseFee = Number(reg.invoice.courseFee);
    const discountAmount =
      req.body.discountAmount !== undefined
        ? Number(req.body.discountAmount)
        : Number(reg.invoice.discountAmount);
    const taxPercent =
      req.body.taxPercent !== undefined
        ? Number(req.body.taxPercent)
        : Number(reg.invoice.taxPercent);
    const taxable = Math.max(0, courseFee - discountAmount);
    const taxAmount = Number(((taxable * taxPercent) / 100).toFixed(2));
    const totalAmount = Number((taxable + taxAmount).toFixed(2));

    const nextStatus = req.body.status as InvoiceStatus;
    const paidAmount =
      req.body.paidAmount !== undefined
        ? Number(req.body.paidAmount)
        : nextStatus === InvoiceStatus.PAID
          ? totalAmount
          : Number(reg.invoice.paidAmount);

    const updatedInvoice = await prisma.invoice.update({
      where: { id: reg.invoice.id },
      data: {
        discountAmount,
        taxPercent,
        taxAmount,
        totalAmount,
        paidAmount,
        status: nextStatus,
        paidAt: nextStatus === InvoiceStatus.PAID ? new Date() : reg.invoice.paidAt,
        paymentMethod: req.body.paymentMethod ?? reg.invoice.paymentMethod,
        paymentReference: req.body.paymentReference ?? reg.invoice.paymentReference,
        notes: req.body.notes ?? reg.invoice.notes,
      },
    });

    await prisma.studentRegistration.update({
      where: { id: regId },
      data: { invoiceStatus: nextStatus },
    });

    // Regenerate Invoice PDF with updated payment status
    await generateAndStoreDocuments(regId).catch(() => undefined);

    if (nextStatus === InvoiceStatus.PAID && req.body.enrollStudentIfPaid !== false) {
      await evaluateAndApplyEnrollmentRule(regId).catch(() => undefined);
    }

    await syncRegistrationSheetStatus(regId).catch(() => undefined);

    await recordAuditLog({
      actorId: req.user!.id,
      action: "REGISTRATION_INVOICE_UPDATED",
      targetType: "Invoice",
      targetId: updatedInvoice.id,
      metadata: { status: nextStatus, paidAmount, totalAmount },
      ipAddress: req.ip,
    });

    const refreshed = await prisma.studentRegistration.findUnique({
      where: { id: regId },
      include: { invoice: true, course: true },
    });
    return sendSuccess(res, refreshed, "Invoice status updated");
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  "/:id/enrollment",
  validateBody(updateRegistrationEnrollmentSchema),
  async (req, res, next) => {
    try {
      const regId = String(req.params.id);
      const reg = await prisma.studentRegistration.findUnique({
        where: { id: regId },
      });
      if (!reg) throw new NotFoundError("Registration not found");

      const targetCourseId = req.body.courseId || reg.courseId;
      const nextStatus = req.body.enrollmentStatus as string;

      let enrollmentId = reg.enrollmentId;
      if (targetCourseId && reg.userId && nextStatus !== "PENDING") {
        const mappedStatus =
          nextStatus === "ACTIVE"
            ? EnrollmentStatus.ACTIVE
            : nextStatus === "COMPLETED"
              ? EnrollmentStatus.COMPLETED
              : EnrollmentStatus.CANCELLED;

        const enrollment = await prisma.enrollment.upsert({
          where: {
            studentId_courseId: { studentId: reg.userId, courseId: targetCourseId },
          },
          create: {
            studentId: reg.userId,
            courseId: targetCourseId,
            status: mappedStatus,
          },
          update: {
            status: mappedStatus,
          },
        });
        enrollmentId = enrollment.id;
      }

      const course = targetCourseId
        ? await prisma.course.findUnique({ where: { id: targetCourseId }, select: { title: true } })
        : null;

      const updated = await prisma.studentRegistration.update({
        where: { id: regId },
        data: {
          ...(targetCourseId ? { courseId: targetCourseId } : {}),
          ...(course ? { courseName: course.title } : {}),
          enrollmentId,
          enrollmentStatus: nextStatus,
        },
        include: { invoice: true, course: true },
      });

      await syncRegistrationSheetStatus(regId).catch(() => undefined);

      await recordAuditLog({
        actorId: req.user!.id,
        action: "REGISTRATION_ENROLLMENT_UPDATED",
        targetType: "StudentRegistration",
        targetId: regId,
        metadata: { enrollmentStatus: nextStatus, courseId: targetCourseId },
        ipAddress: req.ip,
      });

      return sendSuccess(res, updated, "Enrollment status updated");
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post("/:id/resend-emails", async (req, res, next) => {
  try {
    const regId = String(req.params.id);
    const reg = await prisma.studentRegistration.findUnique({ where: { id: regId } });
    if (!reg) throw new NotFoundError("Registration not found");

    const results = await dispatchRegistrationEmails({ registrationId: regId });
    await syncRegistrationSheetStatus(regId).catch(() => undefined);

    const anySent = results.some((r) => r.res.sent);
    return sendSuccess(
      res,
      {
        results: results.map((r) => ({ channel: r.channel, ...r.res })),
        emailDeliveryStatus: anySent ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
      },
      anySent
        ? "Emails dispatched"
        : "Email provider is not configured or failed; check delivery logs",
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/:id/resend-mobile", async (req, res, next) => {
  try {
    const regId = String(req.params.id);
    const reg = await prisma.studentRegistration.findUnique({ where: { id: regId } });
    if (!reg) throw new NotFoundError("Registration not found");

    const results = await dispatchRegistrationMobileNotifications(regId);
    await syncRegistrationSheetStatus(regId).catch(() => undefined);

    return sendSuccess(
      res,
      { results },
      "Mobile notification dispatch processed",
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/pull-sheet", async (req, res, next) => {
  try {
    const result = await pullNewRegistrationsFromGoogleSheet(req.user!.id);
    if (!result.ok) {
      return sendSuccess(
        res,
        result,
        result.reason || "Could not pull from Google Sheet",
      );
    }
    return sendSuccess(
      res,
      result,
      `Pulled ${result.processedCount} new registration(s) from Google Sheet`,
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/:id/sync-sheet", async (req, res, next) => {
  try {
    const regId = String(req.params.id);
    const result = await syncRegistrationSheetStatus(regId);
    return sendSuccess(
      res,
      result,
      result.synced
        ? "Synchronized with Google Sheet"
        : result.reason || "Google Sheet sync failed",
    );
  } catch (err: any) {
    if (err instanceof Error && err.message === "Registration not found") {
      return next(new NotFoundError(err.message));
    }
    next(err);
  }
});

adminRouter.post("/:id/activation-link", async (req, res, next) => {
  try {
    const regId = String(req.params.id);
    const reg = await prisma.studentRegistration.findUnique({
      where: { id: regId },
      include: { user: true },
    });
    if (!reg || !reg.userId || !reg.user) {
      throw new NotFoundError("Registration or linked student user not found");
    }

    const issued = await issueActivationTokenAndOtp(reg.userId, reg.id, reg.email);

    await recordAuditLog({
      actorId: req.user!.id,
      action: "ADMIN_GENERATED_ACTIVATION_LINK",
      targetType: "StudentRegistration",
      targetId: regId,
      metadata: { studentCode: reg.studentCode },
      ipAddress: req.ip,
    });

    return sendSuccess(
      res,
      {
        studentCode: reg.studentCode,
        email: reg.email,
        activationUrl: issued.activationUrl,
        emailOtp: issued.emailOtp,
      },
      "Fresh activation link & OTP generated",
    );
  } catch (err) {
    next(err);
  }
});

router.use("/admin", adminRouter);

export default router;
