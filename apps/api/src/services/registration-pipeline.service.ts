import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import {
  AccountStatus,
  CourseStatus,
  CourseType,
  DeliveryStatus,
  DocumentGenStatus,
  EnrollmentStatus,
  InvoiceStatus,
  LmsAccountStatus,
  NotificationType,
  OtpPurpose,
  RegistrationStatus,
  Role,
} from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { recordAuditLog } from "./audit.service";
import {
  buildInvoiceFileName,
  buildOfferLetterFileName,
  generateInvoicePdfBuffer,
  generateOfferLetterPdfBuffer,
  resolveLocalDocumentPath,
  saveDocumentLocally,
} from "./document.service";
import { uploadPdfToGoogleDrive } from "./google-drive.service";
import {
  readSheetFormRows,
  syncRegistrationToGoogleSheet,
} from "./google-sheets.service";
import {
  buildMobileNotificationMessage,
  sendMobileNotification,
} from "./mobile-notification.service";
import {
  notifyUser,
  sendActivationOtpEmail,
  sendInvoiceEmail,
  sendLmsAccountActivationEmail,
  sendOfferLetterEmail,
  sendRegistrationConfirmationEmail,
} from "./notification.service";
import {
  mapGoogleFormSubmission,
  NormalizedRegistrationInput,
} from "./registration-mapper";

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

async function generateUniqueCode(
  prefix: string,
  existsFn: (code: string) => Promise<boolean>,
): Promise<string> {
  const year = new Date().getFullYear();
  for (let i = 0; i < 12; i++) {
    const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
    const candidate = `${prefix}-${year}-${suffix}`;
    if (!(await existsFn(candidate))) {
      return candidate;
    }
  }
  return `${prefix}-${year}-${Date.now().toString().slice(-6)}`;
}

export async function generateStudentCode(): Promise<string> {
  return generateUniqueCode("AVX-STU", async (code) => {
    const [u, r] = await Promise.all([
      prisma.user.findUnique({ where: { studentCode: code }, select: { id: true } }),
      prisma.studentRegistration.findUnique({ where: { studentCode: code }, select: { id: true } }),
    ]);
    return Boolean(u || r);
  });
}

export async function generateOfferLetterNumber(): Promise<string> {
  return generateUniqueCode("AVX-OFR", async (code) => {
    const r = await prisma.studentRegistration.findUnique({
      where: { offerLetterNumber: code },
      select: { id: true },
    });
    return Boolean(r);
  });
}

export async function generateInvoiceNumber(): Promise<string> {
  return generateUniqueCode("AVX-INV", async (code) => {
    const [r, inv] = await Promise.all([
      prisma.studentRegistration.findUnique({ where: { invoiceNumber: code }, select: { id: true } }),
      prisma.invoice.findUnique({ where: { invoiceNumber: code }, select: { id: true } }),
    ]);
    return Boolean(r || inv);
  });
}

async function getPlatformAutomationSettings() {
  return prisma.platformSetting.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
}

export async function resolveCourseForDomain(
  domainSelected: string,
  explicitCourseId?: string | null,
) {
  if (explicitCourseId) {
    const direct = await prisma.course.findUnique({
      where: { id: explicitCourseId },
      include: { category: true },
    });
    if (direct) return { course: direct, mapping: null };
  }

  const normalizedKey = domainSelected.trim().toLowerCase().replace(/\s+/g, " ");
  const mapping = await prisma.domainCourseMapping.findUnique({
    where: { domainKey: normalizedKey },
    include: { course: { include: { category: true } } },
  });
  if (mapping?.isActive && mapping.course) {
    return { course: mapping.course, mapping };
  }

  // Fallback fuzzy match against published courses
  const courses = await prisma.course.findMany({
    where: { status: CourseStatus.PUBLISHED },
    include: { category: true },
  });

  const exactTitle = courses.find(
    (c) => c.title.trim().toLowerCase() === normalizedKey,
  );
  if (exactTitle) return { course: exactTitle, mapping };

  const tokens = normalizedKey
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && t !== "and");

  const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  let bestCourse = null;
  let bestScore = 0;
  for (const c of courses) {
    const titleText = c.title || "";
    const categoryText = c.category?.name || "";
    const subtitleText = c.subtitle || "";
    let score = 0;
    for (const tok of tokens) {
      const wordRe = new RegExp(`\\b${escapeRegex(tok)}\\b`, "i");
      if (wordRe.test(titleText)) score += 3;
      else if (wordRe.test(categoryText)) score += 2;
      else if (wordRe.test(subtitleText)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCourse = c;
    }
  }

  return { course: bestScore > 0 ? bestCourse : null, mapping };
}

async function logDelivery(params: {
  registrationId: string;
  channel: string;
  recipient?: string | null;
  status: DeliveryStatus;
  provider?: string;
  externalId?: string;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}) {
  return prisma.automationDeliveryLog.create({
    data: {
      registrationId: params.registrationId,
      channel: params.channel,
      recipient: params.recipient || null,
      status: params.status,
      provider: params.provider || null,
      externalId: params.externalId || null,
      errorMessage: params.errorMessage || null,
      metadata: (params.metadata as any) || undefined,
    },
  });
}

async function ensureStudentAccountAndToken(registrationId: string): Promise<{
  userId: string;
  isNewAccount: boolean;
  activationUrl?: string;
  emailOtp?: string;
  lmsAccountStatus: LmsAccountStatus;
}> {
  const reg = await prisma.studentRegistration.findUnique({
    where: { id: registrationId },
  });
  if (!reg) throw new Error("Registration not found");

  const existingUser = await prisma.user.findUnique({
    where: { email: reg.email.toLowerCase() },
    include: { studentProfile: true },
  });

  if (existingUser) {
    // Link existing account without duplicating or overwriting password
    const assignedCode = existingUser.studentCode || reg.studentCode;
    await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        ...(existingUser.studentCode ? {} : { studentCode: assignedCode }),
        ...(existingUser.phone ? {} : reg.mobileNumber ? { phone: reg.mobileNumber } : {}),
      },
    });

    await prisma.studentProfile.upsert({
      where: { userId: existingUser.id },
      create: {
        userId: existingUser.id,
        education: reg.qualification || null,
        rollNumber: reg.rollNumber || null,
        collegeName: reg.collegeName || null,
        collegeType: reg.collegeType || null,
        qualification: reg.qualification || null,
        whatsappNumber: reg.whatsappNumber || null,
        address: reg.address || null,
        notificationConsent: reg.notificationConsent,
      },
      update: {
        ...(reg.rollNumber ? { rollNumber: reg.rollNumber } : {}),
        ...(reg.collegeName ? { collegeName: reg.collegeName } : {}),
        ...(reg.collegeType ? { collegeType: reg.collegeType } : {}),
        ...(reg.qualification ? { qualification: reg.qualification, education: reg.qualification } : {}),
        ...(reg.whatsappNumber ? { whatsappNumber: reg.whatsappNumber } : {}),
        ...(reg.address ? { address: reg.address } : {}),
        ...(reg.notificationConsent ? { notificationConsent: true } : {}),
      },
    });

    const nextStatus =
      existingUser.status === AccountStatus.ACTIVE
        ? LmsAccountStatus.LINKED_EXISTING
        : LmsAccountStatus.PENDING_ACTIVATION;

    let activationUrl: string | undefined;
    let emailOtp: string | undefined;
    if (existingUser.status !== AccountStatus.ACTIVE) {
      const issued = await issueActivationTokenAndOtp(existingUser.id, reg.id, existingUser.email);
      activationUrl = issued.activationUrl;
      emailOtp = issued.emailOtp;
    }

    await prisma.studentRegistration.update({
      where: { id: reg.id },
      data: {
        userId: existingUser.id,
        lmsAccountStatus: nextStatus,
      },
    });

    return {
      userId: existingUser.id,
      isNewAccount: false,
      activationUrl,
      emailOtp,
      lmsAccountStatus: nextStatus,
    };
  }

  // New student account: never use mobile number as password!
  // Store an unguessable random hash until the student activates and sets their own password.
  const unguessableSecret = crypto.randomBytes(32).toString("hex");
  const passwordHash = await bcrypt.hash(unguessableSecret, 12);

  const createdUser = await prisma.user.create({
    data: {
      email: reg.email.toLowerCase(),
      passwordHash,
      fullName: reg.fullName,
      studentCode: reg.studentCode,
      phone: reg.mobileNumber || null,
      role: Role.STUDENT,
      status: AccountStatus.PENDING,
      studentProfile: {
        create: {
          education: reg.qualification || null,
          rollNumber: reg.rollNumber || null,
          collegeName: reg.collegeName || null,
          collegeType: reg.collegeType || null,
          qualification: reg.qualification || null,
          whatsappNumber: reg.whatsappNumber || null,
          address: reg.address || null,
          notificationConsent: reg.notificationConsent,
        },
      },
    },
  });

  const issued = await issueActivationTokenAndOtp(createdUser.id, reg.id, createdUser.email);

  await prisma.studentRegistration.update({
    where: { id: reg.id },
    data: {
      userId: createdUser.id,
      lmsAccountStatus: LmsAccountStatus.PENDING_ACTIVATION,
    },
  });

  return {
    userId: createdUser.id,
    isNewAccount: true,
    activationUrl: issued.activationUrl,
    emailOtp: issued.emailOtp,
    lmsAccountStatus: LmsAccountStatus.PENDING_ACTIVATION,
  };
}

export async function issueActivationTokenAndOtp(
  userId: string,
  registrationId: string | null,
  email: string,
) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.accountActivationToken.create({
    data: {
      userId,
      registrationId,
      tokenHash,
      expiresAt,
    },
  });

  const emailOtp = generateSixDigitOtp();
  await prisma.otpVerification.updateMany({
    where: { userId, purpose: OtpPurpose.EMAIL_ACTIVATION, verifiedAt: null },
    data: { expiresAt: new Date(0) },
  });
  await prisma.otpVerification.create({
    data: {
      userId,
      purpose: OtpPurpose.EMAIL_ACTIVATION,
      target: email.toLowerCase(),
      codeHash: sha256(emailOtp),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  const activationUrl = `${env.webUrl.replace(/\/$/, "")}/activate-account?token=${rawToken}`;
  return { rawToken, activationUrl, emailOtp };
}

export async function sendOtpForActivation(params: {
  rawToken: string;
  channel: "EMAIL" | "MOBILE";
}) {
  const tokenRecord = await prisma.accountActivationToken.findUnique({
    where: { tokenHash: sha256(params.rawToken) },
    include: {
      user: true,
      registration: true,
    },
  });

  if (!tokenRecord || tokenRecord.usedAt || tokenRecord.expiresAt < new Date()) {
    throw new Error("Invalid or expired activation token");
  }

  const otpCode = generateSixDigitOtp();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  if (params.channel === "EMAIL") {
    await prisma.otpVerification.updateMany({
      where: {
        userId: tokenRecord.userId,
        purpose: OtpPurpose.EMAIL_ACTIVATION,
        verifiedAt: null,
      },
      data: { expiresAt: new Date(0) },
    });
    await prisma.otpVerification.create({
      data: {
        userId: tokenRecord.userId,
        purpose: OtpPurpose.EMAIL_ACTIVATION,
        target: tokenRecord.user.email,
        codeHash: sha256(otpCode),
        expiresAt,
      },
    });
    const emailRes = await sendActivationOtpEmail({
      to: tokenRecord.user.email,
      studentName: tokenRecord.user.fullName,
      otpCode,
    });
    return { sent: emailRes.sent, channel: "EMAIL", reason: emailRes.reason };
  }

  const phone =
    tokenRecord.registration?.mobileNumber ||
    tokenRecord.registration?.whatsappNumber ||
    tokenRecord.user.phone;
  if (!phone) {
    throw new Error("No mobile number registered for this account");
  }

  await prisma.otpVerification.updateMany({
    where: {
      userId: tokenRecord.userId,
      purpose: OtpPurpose.MOBILE_ACTIVATION,
      verifiedAt: null,
    },
    data: { expiresAt: new Date(0) },
  });
  await prisma.otpVerification.create({
    data: {
      userId: tokenRecord.userId,
      purpose: OtpPurpose.MOBILE_ACTIVATION,
      target: phone,
      codeHash: sha256(otpCode),
      expiresAt,
    },
  });

  const msg = buildMobileNotificationMessage({
    event: "MOBILE_OTP",
    studentName: tokenRecord.user.fullName,
    studentCode: tokenRecord.user.studentCode || tokenRecord.registration?.studentCode || "",
    courseName: tokenRecord.registration?.courseName || "AVGOVA LMS",
    otpCode,
  });

  const mobileRes = await sendMobileNotification({
    phone,
    whatsappPhone: tokenRecord.registration?.whatsappNumber,
    consentGranted: true, // Explicit user-triggered OTP request
    message: msg,
  });

  return {
    sent: mobileRes.sent,
    channel: "MOBILE",
    provider: mobileRes.provider,
    reason: mobileRes.reason,
  };
}

export async function evaluateAndApplyEnrollmentRule(registrationId: string): Promise<{
  enrolled: boolean;
  enrollmentStatus: string;
  enrollmentId?: string;
  reason?: string;
}> {
  const reg = await prisma.studentRegistration.findUnique({
    where: { id: registrationId },
    include: { course: true, invoice: true },
  });
  if (!reg) throw new Error("Registration not found");

  if (reg.registrationStatus !== RegistrationStatus.APPROVED) {
    await prisma.studentRegistration.update({
      where: { id: reg.id },
      data: { enrollmentStatus: "PENDING" },
    });
    return {
      enrolled: false,
      enrollmentStatus: "PENDING",
      reason: "Registration is pending administrator approval.",
    };
  }

  if (!reg.userId || !reg.courseId || !reg.course) {
    return {
      enrolled: false,
      enrollmentStatus: reg.enrollmentStatus,
      reason: "Registration is not yet linked to a student account and published LMS course.",
    };
  }

  const settings = await getPlatformAutomationSettings();
  const isFree = reg.course.courseType === CourseType.FREE || Number(reg.invoice?.totalAmount ?? 0) === 0;
  const isPaid = reg.invoice?.status === InvoiceStatus.PAID;

  const allowedByFreeRule = isFree && settings.autoEnrollFreeCourses;
  const allowedByPaidRule = !isFree && (!settings.requirePaymentForPaidCourses || isPaid);

  if (!allowedByFreeRule && !allowedByPaidRule) {
    await prisma.studentRegistration.update({
      where: { id: reg.id },
      data: { enrollmentStatus: "PENDING" },
    });
    return {
      enrolled: false,
      enrollmentStatus: "PENDING",
      reason: "Paid course enrollment requires verified invoice payment.",
    };
  }

  const existing = await prisma.enrollment.findUnique({
    where: {
      studentId_courseId: { studentId: reg.userId, courseId: reg.courseId },
    },
  });

  const enrollment = existing
    ? await prisma.enrollment.update({
        where: { id: existing.id },
        data: { status: EnrollmentStatus.ACTIVE },
      })
    : await prisma.enrollment.create({
        data: {
          studentId: reg.userId,
          courseId: reg.courseId,
          status: EnrollmentStatus.ACTIVE,
        },
      });

  await prisma.studentRegistration.update({
    where: { id: reg.id },
    data: {
      enrollmentId: enrollment.id,
      enrollmentStatus: "ACTIVE",
    },
  });

  await notifyUser({
    userId: reg.userId,
    type: NotificationType.ENROLLMENT,
    title: `Enrolled in ${reg.course.title}`,
    body: `Your enrollment for "${reg.course.title}" (${reg.studentCode}) is now active.`,
    linkUrl: `/student/courses/${reg.courseId}`,
    sendEmail: false,
  });

  if (reg.notificationConsent && (reg.mobileNumber || reg.whatsappNumber)) {
    const smsRes = await sendMobileNotification({
      phone: reg.mobileNumber,
      whatsappPhone: reg.whatsappNumber,
      consentGranted: reg.notificationConsent,
      message: buildMobileNotificationMessage({
        event: "ENROLLMENT_CONFIRMED",
        studentName: reg.fullName,
        studentCode: reg.studentCode,
        courseName: reg.course.title,
      }),
    });
    await logDelivery({
      registrationId: reg.id,
      channel: "SMS_ENROLLMENT",
      recipient: reg.mobileNumber || reg.whatsappNumber,
      status: smsRes.sent ? DeliveryStatus.SENT : smsRes.skipped ? DeliveryStatus.SKIPPED : DeliveryStatus.FAILED,
      provider: smsRes.provider,
      externalId: smsRes.externalId,
      errorMessage: smsRes.reason,
    });
  }

  return { enrolled: true, enrollmentStatus: "ACTIVE", enrollmentId: enrollment.id };
}

export async function generateAndStoreDocuments(registrationId: string): Promise<{
  offerBuffer: Buffer;
  offerFileName: string;
  invoiceBuffer: Buffer;
  invoiceFileName: string;
}> {
  const reg = await prisma.studentRegistration.findUnique({
    where: { id: registrationId },
    include: { invoice: true },
  });
  if (!reg) throw new Error("Registration not found");

  const settings = await getPlatformAutomationSettings();
  const offerLetterNumber = reg.offerLetterNumber || (await generateOfferLetterNumber());
  const invoiceNumber = reg.invoiceNumber || reg.invoice?.invoiceNumber || (await generateInvoiceNumber());

  const invoice = reg.invoice
    ? reg.invoice
    : await prisma.invoice.create({
        data: {
          invoiceNumber,
          registrationId: reg.id,
          studentId: reg.userId,
          courseId: reg.courseId,
          courseName: reg.courseName,
          courseFee: 0,
          discountAmount: 0,
          taxPercent: settings.defaultTaxPercent,
          taxAmount: 0,
          totalAmount: 0,
          paidAmount: 0,
          currency: "INR",
          status: InvoiceStatus.PENDING,
          dueDate: new Date(Date.now() + settings.defaultInvoiceDueDays * 24 * 60 * 60 * 1000),
        },
      });

  const offerFileName = buildOfferLetterFileName(reg.studentCode, reg.fullName);
  const invoiceFileName = buildInvoiceFileName(reg.studentCode, invoiceNumber);

  const offerBuffer = await generateOfferLetterPdfBuffer({
    offerLetterNumber,
    studentCode: reg.studentCode,
    studentName: reg.fullName,
    email: reg.email,
    mobileNumber: reg.mobileNumber,
    collegeName: reg.collegeName,
    collegeType: reg.collegeType,
    rollNumber: reg.rollNumber,
    courseName: reg.courseName,
    courseDuration: reg.courseDuration,
    startDate: reg.startDate,
    issueDate: new Date(),
  });

  const invoiceBuffer = await generateInvoicePdfBuffer({
    invoiceNumber,
    invoiceDate: invoice.issuedAt,
    dueDate: invoice.dueDate,
    studentCode: reg.studentCode,
    studentName: reg.fullName,
    email: reg.email,
    mobileNumber: reg.mobileNumber,
    collegeName: reg.collegeName,
    address: reg.address,
    courseName: invoice.courseName,
    courseDuration: reg.courseDuration,
    courseFee: Number(invoice.courseFee),
    discountAmount: Number(invoice.discountAmount),
    taxPercent: Number(invoice.taxPercent),
    taxAmount: Number(invoice.taxAmount),
    totalAmount: Number(invoice.totalAmount),
    paidAmount: Number(invoice.paidAmount),
    currency: invoice.currency,
    status: invoice.status,
  });

  const offerLocalPath = saveDocumentLocally(reg.id, offerFileName, offerBuffer);
  const invoiceLocalPath = saveDocumentLocally(reg.id, invoiceFileName, invoiceBuffer);

  const targetFolderId = settings.googleDriveFolderId || env.googleDriveFolderId;

  const [offerDriveRes, invoiceDriveRes] = await Promise.all([
    uploadPdfToGoogleDrive({
      fileName: offerFileName,
      pdfBuffer: offerBuffer,
      folderId: targetFolderId,
      existingFileId: reg.offerLetterDriveFileId,
    }),
    uploadPdfToGoogleDrive({
      fileName: invoiceFileName,
      pdfBuffer: invoiceBuffer,
      folderId: targetFolderId,
      existingFileId: reg.invoiceDriveFileId,
    }),
  ]);

  await Promise.all([
    logDelivery({
      registrationId: reg.id,
      channel: "GOOGLE_DRIVE_OFFER_LETTER",
      recipient: targetFolderId,
      status: offerDriveRes.uploaded ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
      provider: "GOOGLE_DRIVE",
      externalId: offerDriveRes.fileId,
      errorMessage: offerDriveRes.reason,
      metadata: { fileName: offerFileName, webViewLink: offerDriveRes.webViewLink },
    }),
    logDelivery({
      registrationId: reg.id,
      channel: "GOOGLE_DRIVE_INVOICE",
      recipient: targetFolderId,
      status: invoiceDriveRes.uploaded ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
      provider: "GOOGLE_DRIVE",
      externalId: invoiceDriveRes.fileId,
      errorMessage: invoiceDriveRes.reason,
      metadata: { fileName: invoiceFileName, webViewLink: invoiceDriveRes.webViewLink },
    }),
  ]);

  await prisma.studentRegistration.update({
    where: { id: reg.id },
    data: {
      offerLetterNumber,
      offerLetterLocalPath: offerLocalPath,
      offerLetterDriveFileId: offerDriveRes.fileId || reg.offerLetterDriveFileId,
      offerLetterDriveUrl: offerDriveRes.webViewLink || reg.offerLetterDriveUrl,
      offerLetterStatus: offerDriveRes.uploaded
        ? DocumentGenStatus.UPLOADED
        : DocumentGenStatus.GENERATED,
      invoiceNumber,
      invoiceLocalPath: invoiceLocalPath,
      invoiceDriveFileId: invoiceDriveRes.fileId || reg.invoiceDriveFileId,
      invoiceDriveUrl: invoiceDriveRes.webViewLink || reg.invoiceDriveUrl,
      invoiceDocStatus: invoiceDriveRes.uploaded
        ? DocumentGenStatus.UPLOADED
        : DocumentGenStatus.GENERATED,
    },
  });

  return { offerBuffer, offerFileName, invoiceBuffer, invoiceFileName };
}

export async function dispatchRegistrationEmails(params: {
  registrationId: string;
  offerBuffer?: Buffer;
  offerFileName?: string;
  invoiceBuffer?: Buffer;
  invoiceFileName?: string;
  activationUrl?: string;
  emailOtp?: string;
}) {
  const reg = await prisma.studentRegistration.findUnique({
    where: { id: params.registrationId },
    include: { invoice: true },
  });
  if (!reg) throw new Error("Registration not found");

  let offerBuf = params.offerBuffer;
  let offerName = params.offerFileName || buildOfferLetterFileName(reg.studentCode, reg.fullName);
  let invBuf = params.invoiceBuffer;
  let invName =
    params.invoiceFileName ||
    buildInvoiceFileName(reg.studentCode, reg.invoiceNumber || "INV");

  if (!offerBuf || !invBuf) {
    const resolvedOffer = resolveLocalDocumentPath(reg.offerLetterLocalPath);
    const resolvedInv = resolveLocalDocumentPath(reg.invoiceLocalPath);
    if (resolvedOffer && resolvedInv) {
      const fs = await import("node:fs");
      offerBuf = fs.readFileSync(resolvedOffer);
      invBuf = fs.readFileSync(resolvedInv);
    } else {
      const generated = await generateAndStoreDocuments(reg.id);
      offerBuf = generated.offerBuffer;
      offerName = generated.offerFileName;
      invBuf = generated.invoiceBuffer;
      invName = generated.invoiceFileName;
    }
  }

  let activationUrl = params.activationUrl;
  let emailOtp = params.emailOtp;
  if (!activationUrl && reg.userId && reg.lmsAccountStatus !== LmsAccountStatus.ACTIVE && reg.lmsAccountStatus !== LmsAccountStatus.LINKED_EXISTING) {
    const issued = await issueActivationTokenAndOtp(reg.userId, reg.id, reg.email);
    activationUrl = issued.activationUrl;
    emailOtp = issued.emailOtp;
  }

  const pause = (ms: number) =>
    env.isTest ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms));

  const email1 = await sendRegistrationConfirmationEmail({
    to: reg.email,
    studentName: reg.fullName,
    studentCode: reg.studentCode,
    courseName: reg.courseName,
    courseDuration: reg.courseDuration,
  });

  await pause(1200);

  const email2 = await sendOfferLetterEmail({
    to: reg.email,
    studentName: reg.fullName,
    studentCode: reg.studentCode,
    offerLetterNumber: reg.offerLetterNumber || "AVX-OFR",
    courseName: reg.courseName,
    domainSelected: reg.domainSelected,
    collegeName: reg.collegeName,
    courseDuration: reg.courseDuration,
    startDate: reg.startDate,
    courseId: reg.courseId,
    pdfBuffer: offerBuf,
    fileName: offerName,
  });

  await pause(1200);

  const invTotal = Number(reg.invoice?.totalAmount ?? 0);
  const invPaid = Number(reg.invoice?.paidAmount ?? 0);
  const invCurrency = reg.invoice?.currency || "INR";
  const invoiceMailParams = {
    to: reg.email,
    studentName: reg.fullName,
    studentCode: reg.studentCode,
    invoiceNumber: reg.invoiceNumber || reg.invoice?.invoiceNumber || "AVX-INV",
    courseName: reg.courseName,
    totalAmountFormatted: `${invCurrency} ${invTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
    paidAmountFormatted: `${invCurrency} ${invPaid.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
    invoiceStatus: reg.invoice?.status || reg.invoiceStatus,
    dueDateFormatted: (reg.invoice?.dueDate || new Date()).toLocaleDateString("en-IN"),
    pdfBuffer: invBuf,
    fileName: invName,
  };
  let email3 = await sendInvoiceEmail(invoiceMailParams);
  if (!email3.sent) {
    await pause(4000);
    email3 = await sendInvoiceEmail(invoiceMailParams);
  }

  await pause(1200);

  const email4 = await sendLmsAccountActivationEmail({
    to: reg.email,
    studentName: reg.fullName,
    studentCode: reg.studentCode,
    courseName: reg.courseName,
    activationUrl: activationUrl || `${env.webUrl}/student/login`,
    emailOtp,
  });

  const emailResults = [
    { channel: "EMAIL_REGISTRATION", res: email1 },
    { channel: "EMAIL_OFFER_LETTER", res: email2 },
    { channel: "EMAIL_INVOICE", res: email3 },
    { channel: "EMAIL_ACTIVATION", res: email4 },
  ];

  await Promise.all(
    emailResults.map(({ channel, res }) =>
      logDelivery({
        registrationId: reg.id,
        channel,
        recipient: reg.email,
        status: res.sent ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
        provider: res.provider,
        externalId: res.id,
        errorMessage: res.reason,
      }),
    ),
  );

  const anySent = emailResults.some((e) => e.res.sent);
  const allSent = emailResults.every((e) => e.res.sent);
  const aggregateStatus = allSent
    ? DeliveryStatus.SENT
    : anySent
      ? DeliveryStatus.SENT
      : DeliveryStatus.FAILED;

  await prisma.studentRegistration.update({
    where: { id: reg.id },
    data: { emailDeliveryStatus: aggregateStatus },
  });

  return emailResults;
}

export async function dispatchRegistrationMobileNotifications(
  registrationId: string,
  activationUrl?: string,
) {
  const reg = await prisma.studentRegistration.findUnique({
    where: { id: registrationId },
  });
  if (!reg) throw new Error("Registration not found");

  const events: Array<{
    event: "REGISTRATION_CONFIRMATION" | "OFFER_LETTER_GENERATED" | "INVOICE_GENERATED" | "ACCOUNT_ACTIVATION";
    channel: string;
  }> = [
    { event: "REGISTRATION_CONFIRMATION", channel: "MOBILE_REGISTRATION" },
    { event: "OFFER_LETTER_GENERATED", channel: "MOBILE_OFFER_LETTER" },
    { event: "INVOICE_GENERATED", channel: "MOBILE_INVOICE" },
    { event: "ACCOUNT_ACTIVATION", channel: "MOBILE_ACTIVATION" },
  ];

  const results = [];
  for (const item of events) {
    const message = buildMobileNotificationMessage({
      event: item.event,
      studentName: reg.fullName,
      studentCode: reg.studentCode,
      courseName: reg.courseName,
      invoiceNumber: reg.invoiceNumber,
      activationUrl,
    });
    const res = await sendMobileNotification({
      phone: reg.mobileNumber,
      whatsappPhone: reg.whatsappNumber,
      consentGranted: reg.notificationConsent,
      message,
    });
    const status = res.sent
      ? DeliveryStatus.SENT
      : res.skipped
        ? DeliveryStatus.SKIPPED
        : DeliveryStatus.FAILED;
    await logDelivery({
      registrationId: reg.id,
      channel: item.channel,
      recipient: reg.mobileNumber || reg.whatsappNumber,
      status,
      provider: res.provider,
      externalId: res.externalId,
      errorMessage: res.reason,
    });
    results.push({ channel: item.channel, ...res });
  }

  const anySent = results.some((r) => r.sent);
  const allSkipped = results.every((r) => r.skipped);
  const smsDeliveryStatus = anySent
    ? DeliveryStatus.SENT
    : allSkipped
      ? DeliveryStatus.SKIPPED
      : DeliveryStatus.FAILED;

  await prisma.studentRegistration.update({
    where: { id: reg.id },
    data: { smsDeliveryStatus },
  });

  return results;
}

export async function syncRegistrationSheetStatus(registrationId: string) {
  const reg = await prisma.studentRegistration.findUnique({
    where: { id: registrationId },
    include: { invoice: true },
  });
  if (!reg) throw new Error("Registration not found");

  const settings = await getPlatformAutomationSettings();
  const syncRes = await syncRegistrationToGoogleSheet(
    {
      email: reg.email,
      fullName: reg.fullName,
      mobileNumber: reg.mobileNumber,
      domainSelected: reg.domainSelected,
      courseDuration: reg.courseDuration,
      sheetRowNumber: reg.sheetRowNumber,
      studentCode: reg.studentCode,
      registrationStatus: reg.registrationStatus,
      lmsAccountStatus: reg.lmsAccountStatus,
      offerLetterStatus: reg.offerLetterStatus,
      offerLetterDriveUrl: reg.offerLetterDriveUrl,
      invoiceNumber: reg.invoiceNumber,
      invoiceStatus: reg.invoiceStatus,
      paidAmount: reg.invoice ? Number(reg.invoice.paidAmount) : 0,
      invoiceDriveUrl: reg.invoiceDriveUrl,
      emailDeliveryStatus: reg.emailDeliveryStatus,
      smsDeliveryStatus: reg.smsDeliveryStatus,
      enrollmentStatus: reg.enrollmentStatus,
      registrationDate: reg.registrationDate,
    },
    settings.googleSheetId,
  );

  await logDelivery({
    registrationId: reg.id,
    channel: "GOOGLE_SHEET_SYNC",
    recipient: settings.googleSheetId || env.googleSpreadsheetId,
    status: syncRes.synced ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
    provider: "GOOGLE_SHEETS",
    errorMessage: syncRes.reason,
    metadata: syncRes.rowNumber ? { rowNumber: syncRes.rowNumber } : undefined,
  });

  await prisma.studentRegistration.update({
    where: { id: reg.id },
    data: {
      sheetSyncStatus: syncRes.synced ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
      ...(syncRes.rowNumber && !reg.sheetRowNumber ? { sheetRowNumber: syncRes.rowNumber } : {}),
    },
  });

  return syncRes;
}

export async function processNewRegistrationPipeline(
  input: NormalizedRegistrationInput,
  options?: {
    source?: string;
    explicitCourseId?: string | null;
    autoApproveOverride?: boolean;
    actorId?: string;
  },
) {
  // 1. Idempotency check
  const existing = await prisma.studentRegistration.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { invoice: true },
  });
  if (existing) {
    return { registration: existing, duplicate: true };
  }

  const settings = await getPlatformAutomationSettings();
  const { course, mapping } = await resolveCourseForDomain(
    input.domainSelected,
    options?.explicitCourseId,
  );

  const studentCode = await generateStudentCode();
  const offerLetterNumber = await generateOfferLetterNumber();
  const invoiceNumber = await generateInvoiceNumber();

  const hasSubmittedPaidAmount =
    typeof input.paidAmount === "number" && Number.isFinite(input.paidAmount) && input.paidAmount > 0;

  // A submitted Paid Amount is the fee the student already paid. Do not add tax
  // on top of it, and do not leave a pending balance.
  const courseFee = hasSubmittedPaidAmount
    ? input.paidAmount!
    : mapping?.defaultFee !== null && mapping?.defaultFee !== undefined
      ? Number(mapping.defaultFee)
      : course
        ? Number(course.price)
        : 0;

  const taxPercent = hasSubmittedPaidAmount
    ? 0
    : mapping?.taxPercent !== null && mapping?.taxPercent !== undefined
      ? Number(mapping.taxPercent)
      : Number(settings.defaultTaxPercent || 0);

  const taxAmount = Number(((courseFee * taxPercent) / 100).toFixed(2));
  const totalAmount = Number((courseFee + taxAmount).toFixed(2));

  const markPaidFromForm = hasSubmittedPaidAmount;
  const initialInvoiceStatus = markPaidFromForm ? InvoiceStatus.PAID : InvoiceStatus.PENDING;
  const initialPaidAmount = markPaidFromForm ? totalAmount : 0;

  const autoApprove =
    options?.autoApproveOverride !== undefined
      ? options.autoApproveOverride
      : settings.autoApproveFormRegistrations;

  // 2. Save StudentRegistration & initial Invoice
  const registration = await prisma.studentRegistration.create({
    data: {
      idempotencyKey: input.idempotencyKey,
      source: options?.source || "GOOGLE_FORM",
      googleResponseId: input.googleResponseId || null,
      sheetRowNumber: input.sheetRowNumber || null,
      studentCode,
      courseId: course?.id || null,
      fullName: input.fullName,
      email: input.email,
      mobileNumber: input.mobileNumber || null,
      whatsappNumber: input.whatsappNumber || null,
      rollNumber: input.rollNumber || null,
      collegeName: input.collegeName || null,
      collegeType: input.collegeType || null,
      qualification: input.qualification || null,
      address: input.address || null,
      domainSelected: input.domainSelected,
      courseName: course?.title || input.courseName || input.domainSelected,
      courseDuration: input.courseDuration,
      startDate: input.startDate || null,
      registrationDate: input.registrationDate,
      paymentDetails:
        input.paymentDetails ||
        (hasSubmittedPaidAmount ? `Form Paid Amount: INR ${input.paidAmount}` : null),
      notificationConsent: input.notificationConsent,
      rawPayload: input.rawPayload as any,
      registrationStatus: autoApprove ? RegistrationStatus.APPROVED : RegistrationStatus.PENDING,
      approvedAt: autoApprove ? new Date() : null,
      approvedById: autoApprove ? options?.actorId || null : null,
      offerLetterNumber,
      invoiceNumber,
      invoiceStatus: initialInvoiceStatus,
      invoice: {
        create: {
          invoiceNumber,
          courseId: course?.id || null,
          courseName: course?.title || input.courseName || input.domainSelected,
          courseFee,
          discountAmount: 0,
          taxPercent,
          taxAmount,
          totalAmount,
          paidAmount: initialPaidAmount,
          currency: course?.currency || "INR",
          status: initialInvoiceStatus,
          dueDate: new Date(Date.now() + settings.defaultInvoiceDueDays * 24 * 60 * 60 * 1000),
          ...(markPaidFromForm
            ? {
                paidAt: new Date(),
                paymentMethod: "GOOGLE_FORM_PAID_AMOUNT",
              }
            : {}),
          notes: input.paymentDetails
            ? `Submitted payment details: ${input.paymentDetails}`
            : hasSubmittedPaidAmount
              ? `Paid amount received from registration form: ${course?.currency || "INR"} ${input.paidAmount}`
              : null,
        },
      },
    },
    include: { invoice: true },
  });

  // 3. Provision or link LMS student account (safe from failures so registration is always retained)
  let activationUrl: string | undefined;
  let emailOtp: string | undefined;
  try {
    const acct = await ensureStudentAccountAndToken(registration.id);
    activationUrl = acct.activationUrl;
    emailOtp = acct.emailOtp;

    await prisma.invoice.update({
      where: { registrationId: registration.id },
      data: { studentId: acct.userId },
    });
  } catch (err) {
    await prisma.studentRegistration.update({
      where: { id: registration.id },
      data: {
        lmsAccountStatus: LmsAccountStatus.FAILED,
        lastError: err instanceof Error ? err.message : "Account provisioning failed",
      },
    });
  }

  // 4. Evaluate course enrollment rules
  try {
    await evaluateAndApplyEnrollmentRule(registration.id);
  } catch (err) {
    await prisma.studentRegistration.update({
      where: { id: registration.id },
      data: { lastError: err instanceof Error ? err.message : "Enrollment rule evaluation failed" },
    });
  }

  // 5. Generate Offer Letter & Invoice PDFs + upload to Google Drive
  let docs: Awaited<ReturnType<typeof generateAndStoreDocuments>> | undefined;
  try {
    docs = await generateAndStoreDocuments(registration.id);
  } catch (err) {
    await prisma.studentRegistration.update({
      where: { id: registration.id },
      data: {
        offerLetterStatus: DocumentGenStatus.FAILED,
        invoiceDocStatus: DocumentGenStatus.FAILED,
        lastError: err instanceof Error ? err.message : "Document generation failed",
      },
    });
  }

  // 6. Send Email notifications (1-4)
  try {
    await dispatchRegistrationEmails({
      registrationId: registration.id,
      offerBuffer: docs?.offerBuffer,
      offerFileName: docs?.offerFileName,
      invoiceBuffer: docs?.invoiceBuffer,
      invoiceFileName: docs?.invoiceFileName,
      activationUrl,
      emailOtp,
    });
  } catch (err) {
    await prisma.studentRegistration.update({
      where: { id: registration.id },
      data: {
        emailDeliveryStatus: DeliveryStatus.FAILED,
        lastError: err instanceof Error ? err.message : "Email dispatch failed",
      },
    });
  }

  // 7. Send Mobile notifications (consent & provider gated)
  try {
    await dispatchRegistrationMobileNotifications(registration.id, activationUrl);
  } catch (err) {
    await prisma.studentRegistration.update({
      where: { id: registration.id },
      data: {
        smsDeliveryStatus: DeliveryStatus.FAILED,
        lastError: err instanceof Error ? err.message : "Mobile notification failed",
      },
    });
  }

  // 8. Sync final statuses back to Google Sheets
  try {
    await syncRegistrationSheetStatus(registration.id);
  } catch (err) {
    await prisma.studentRegistration.update({
      where: { id: registration.id },
      data: {
        sheetSyncStatus: DeliveryStatus.FAILED,
        lastError: err instanceof Error ? err.message : "Google Sheet sync failed",
      },
    });
  }

  const finalRecord = await prisma.studentRegistration.findUnique({
    where: { id: registration.id },
    include: {
      invoice: true,
      course: { select: { id: true, title: true, courseType: true, price: true } },
      user: { select: { id: true, email: true, status: true, studentCode: true } },
      deliveryLogs: { orderBy: { createdAt: "desc" } },
    },
  });

  return { registration: finalRecord, duplicate: false };
}

export async function approveStudentRegistration(registrationId: string, adminId: string) {
  const reg = await prisma.studentRegistration.findUnique({ where: { id: registrationId } });
  if (!reg) throw new Error("Registration not found");

  await prisma.studentRegistration.update({
    where: { id: reg.id },
    data: {
      registrationStatus: RegistrationStatus.APPROVED,
      approvedAt: new Date(),
      approvedById: adminId,
      rejectedAt: null,
      rejectionReason: null,
    },
  });

  await evaluateAndApplyEnrollmentRule(reg.id);
  await syncRegistrationSheetStatus(reg.id).catch(() => undefined);

  await recordAuditLog({
    actorId: adminId,
    action: "REGISTRATION_APPROVED",
    targetType: "StudentRegistration",
    targetId: reg.id,
    metadata: { studentCode: reg.studentCode, email: reg.email },
  });

  return prisma.studentRegistration.findUnique({
    where: { id: reg.id },
    include: { invoice: true, course: true, user: { select: { id: true, email: true, status: true } } },
  });
}

export async function rejectStudentRegistration(
  registrationId: string,
  adminId: string,
  reason: string,
) {
  const reg = await prisma.studentRegistration.findUnique({ where: { id: registrationId } });
  if (!reg) throw new Error("Registration not found");

  await prisma.studentRegistration.update({
    where: { id: reg.id },
    data: {
      registrationStatus: RegistrationStatus.REJECTED,
      rejectedAt: new Date(),
      rejectionReason: reason,
      enrollmentStatus: "CANCELLED",
    },
  });

  if (reg.enrollmentId) {
    await prisma.enrollment.update({
      where: { id: reg.enrollmentId },
      data: { status: EnrollmentStatus.CANCELLED },
    }).catch(() => undefined);
  }

  await syncRegistrationSheetStatus(reg.id).catch(() => undefined);

  await recordAuditLog({
    actorId: adminId,
    action: "REGISTRATION_REJECTED",
    targetType: "StudentRegistration",
    targetId: reg.id,
    metadata: { studentCode: reg.studentCode, reason },
  });

  return prisma.studentRegistration.findUnique({
    where: { id: reg.id },
    include: { invoice: true, course: true, user: { select: { id: true, email: true, status: true } } },
  });
}

let sheetPullInFlight = false;

export async function pullNewRegistrationsFromGoogleSheet(actorId?: string): Promise<{
  ok: boolean;
  reason?: string;
  processedCount: number;
  duplicateCount: number;
  skippedCount: number;
  errors: string[];
}> {
  if (sheetPullInFlight) {
    return {
      ok: true,
      processedCount: 0,
      duplicateCount: 0,
      skippedCount: 0,
      errors: [],
      reason: "Sync already in progress",
    };
  }

  sheetPullInFlight = true;
  try {
    const settings = await getPlatformAutomationSettings();
    const sheetData = await readSheetFormRows(settings.googleSheetId);
    if (!sheetData.ok) {
      return {
        ok: false,
        reason: sheetData.reason,
        processedCount: 0,
        duplicateCount: 0,
        skippedCount: 0,
        errors: sheetData.reason ? [sheetData.reason] : [],
      };
    }

    let processedCount = 0;
    let duplicateCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (const row of sheetData.rows) {
      if (row.existingStudentId) {
        skippedCount++;
        continue;
      }

      const mapped = mapGoogleFormSubmission({
        sheetRowNumber: row.rowNumber,
        fields: row.fields,
      });

      if (mapped.errors.length > 0 || !mapped.data) {
        errors.push(`Row ${row.rowNumber}: ${mapped.errors.join("; ")}`);
        continue;
      }

      const res = await processNewRegistrationPipeline(mapped.data, {
        source: "GOOGLE_SHEET_SYNC",
        actorId,
      });

      if (res.duplicate) {
        duplicateCount++;
      } else {
        processedCount++;
      }
    }

    return {
      ok: true,
      processedCount,
      duplicateCount,
      skippedCount,
      errors,
    };
  } finally {
    sheetPullInFlight = false;
  }
}
