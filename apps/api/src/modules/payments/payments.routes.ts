import { Router } from "express";
import {
  CourseStatus,
  CourseType,
  EnrollmentStatus,
  InvoiceStatus,
  NotificationType,
  PaymentStatus,
  Role,
} from "@prisma/client";
import { createPaymentOrderSchema, verifyPaymentSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { env } from "../../config/env";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { notifyUser } from "../../services/notification.service";
import {
  generateAndStoreDocuments,
  syncRegistrationSheetStatus,
} from "../../services/registration-pipeline.service";
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../../services/razorpay.service";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

async function activatePaidEnrollment(params: {
  paymentId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  webhookEventId?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: params.paymentId },
      include: { course: { select: { id: true, title: true } } },
    });
    if (!payment) throw new NotFoundError("Payment record not found");

    // Idempotent return if already paid
    if (payment.status === PaymentStatus.PAID && payment.enrollmentId) {
      const existingEnrollment = await tx.enrollment.findUnique({
        where: { id: payment.enrollmentId },
      });
      return { payment, enrollment: existingEnrollment, alreadyProcessed: true };
    }

    const existingEnrollment = await tx.enrollment.findUnique({
      where: {
        studentId_courseId: { studentId: payment.studentId, courseId: payment.courseId },
      },
    });

    const enrollment = existingEnrollment
      ? await tx.enrollment.update({
          where: { id: existingEnrollment.id },
          data: { status: EnrollmentStatus.ACTIVE },
        })
      : await tx.enrollment.create({
          data: {
            studentId: payment.studentId,
            courseId: payment.courseId,
            status: EnrollmentStatus.ACTIVE,
          },
        });

    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.PAID,
        razorpayPaymentId: params.razorpayPaymentId,
        razorpaySignature: params.razorpaySignature || payment.razorpaySignature,
        webhookEventId: params.webhookEventId || payment.webhookEventId,
        enrollmentId: enrollment.id,
        paidAt: new Date(),
      },
    });

    // Also reconcile any pending StudentRegistration / Invoice for this student + course
    let reconciledRegistrationId: string | null = null;
    const pendingReg = await tx.studentRegistration.findFirst({
      where: {
        userId: payment.studentId,
        courseId: payment.courseId,
        invoiceStatus: { in: [InvoiceStatus.PENDING, InvoiceStatus.PARTIALLY_PAID] },
      },
      include: { invoice: true },
    });
    if (pendingReg) {
      reconciledRegistrationId = pendingReg.id;
      await tx.studentRegistration.update({
        where: { id: pendingReg.id },
        data: {
          invoiceStatus: InvoiceStatus.PAID,
          enrollmentId: enrollment.id,
          enrollmentStatus: "ACTIVE",
        },
      });
      if (pendingReg.invoice) {
        await tx.invoice.update({
          where: { id: pendingReg.invoice.id },
          data: {
            status: InvoiceStatus.PAID,
            paidAmount: pendingReg.invoice.totalAmount,
            paidAt: new Date(),
            paymentMethod: "RAZORPAY",
            paymentReference: params.razorpayPaymentId,
          },
        });
      }
    }

    return {
      payment: updatedPayment,
      enrollment,
      courseTitle: payment.course.title,
      reconciledRegistrationId,
      alreadyProcessed: false,
    };
  });
}

router.post(
  "/create-order",
  authenticate,
  requireRole(Role.STUDENT),
  validateBody(createPaymentOrderSchema),
  async (req, res, next) => {
    try {
      const course = await prisma.course.findUnique({
        where: { id: req.body.courseId },
        select: {
          id: true,
          title: true,
          status: true,
          courseType: true,
          price: true,
          currency: true,
        },
      });

      if (!course || course.status !== CourseStatus.PUBLISHED) {
        throw new NotFoundError("Published course not found");
      }
      if (course.courseType !== CourseType.PAID || Number(course.price) <= 0) {
        throw new BadRequestError("Use free enrollment endpoint for free courses");
      }

      const existingEnrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId: req.user!.id, courseId: course.id },
        },
      });
      if (existingEnrollment && existingEnrollment.status !== EnrollmentStatus.CANCELLED) {
        throw new ConflictError("You are already enrolled in this course");
      }

      const pendingReg = await prisma.studentRegistration.findFirst({
        where: {
          userId: req.user!.id,
          courseId: course.id,
          invoiceStatus: { in: [InvoiceStatus.PENDING, InvoiceStatus.PARTIALLY_PAID] },
        },
        include: { invoice: true },
      });

      const payableAmount = pendingReg?.invoice
        ? Math.max(0, Number(pendingReg.invoice.totalAmount) - Number(pendingReg.invoice.paidAmount))
        : Number(course.price);

      if (payableAmount <= 0) {
        throw new BadRequestError("No remaining payable balance for this course");
      }

      const receipt = `avx_${course.id.slice(0, 8)}_${Date.now()}`;
      const order = await createRazorpayOrder({
        amountInInr: payableAmount,
        currency: course.currency || "INR",
        receipt,
        notes: {
          courseId: course.id,
          studentId: req.user!.id,
          institution: "AVGOVA SOLUTIONS PRIVATE LIMITED",
        },
      });

      const payment = await prisma.payment.create({
        data: {
          studentId: req.user!.id,
          courseId: course.id,
          amount: payableAmount,
          currency: course.currency || "INR",
          status: PaymentStatus.CREATED,
          razorpayOrderId: order.id,
        },
      });

      return sendSuccess(
        res,
        {
          paymentId: payment.id,
          orderId: order.id,
          amount: order.amount,
          currency: order.currency,
          razorpayKeyId: env.razorpayKeyId,
          courseTitle: course.title,
        },
        "Razorpay order created",
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/verify",
  authenticate,
  requireRole(Role.STUDENT),
  validateBody(verifyPaymentSchema),
  async (req, res, next) => {
    try {
      const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

      const payment = await prisma.payment.findUnique({
        where: { razorpayOrderId },
      });
      if (!payment) {
        throw new NotFoundError("Payment order not found");
      }
      if (payment.studentId !== req.user!.id) {
        throw new ForbiddenError("You are not authorized to verify this payment");
      }

      const isValid = verifyRazorpayPaymentSignature({
        orderId: razorpayOrderId,
        paymentId: razorpayPaymentId,
        signature: razorpaySignature,
      });

      if (!isValid) {
        await prisma.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.FAILED, failureReason: "Invalid Razorpay signature" },
        });
        throw new BadRequestError("Payment signature verification failed");
      }

      const result = await activatePaidEnrollment({
        paymentId: payment.id,
        razorpayPaymentId,
        razorpaySignature,
      });

      if (!result.alreadyProcessed) {
        if (result.reconciledRegistrationId) {
          await generateAndStoreDocuments(result.reconciledRegistrationId).catch(() => undefined);
          await syncRegistrationSheetStatus(result.reconciledRegistrationId).catch(() => undefined);
        }
        await notifyUser({
          userId: req.user!.id,
          type: NotificationType.PAYMENT,
          title: "Payment Confirmed & Enrolled",
          body: `Your payment of ${payment.currency} ${payment.amount} for "${result.courseTitle}" is verified.`,
          linkUrl: `/student/courses/${payment.courseId}`,
          sendEmail: true,
          emailSubject: `Payment Receipt & Enrollment: ${result.courseTitle}`,
          ctaLabel: "Access Course",
        });
      }

      return sendSuccess(
        res,
        {
          payment: result.payment,
          enrollment: result.enrollment,
          alreadyProcessed: result.alreadyProcessed,
        },
        "Payment verified and enrollment activated",
      );
    } catch (err) {
      next(err);
    }
  },
);

router.post("/webhook", async (req, res, next) => {
  try {
    const signature = req.headers["x-razorpay-signature"] as string | undefined;
    if (!signature) {
      throw new UnauthorizedError("Missing Razorpay webhook signature");
    }

    const rawBody = (req as any).rawBody || JSON.stringify(req.body);
    const valid = verifyRazorpayWebhookSignature(rawBody, signature);
    if (!valid) {
      throw new UnauthorizedError("Invalid Razorpay webhook signature");
    }

    const eventId =
      (req.headers["x-razorpay-event-id"] as string | undefined) ||
      `${req.body?.event}_${req.body?.payload?.payment?.entity?.id || Date.now()}`;

    // Webhook idempotency check
    const existingEvent = await prisma.payment.findUnique({
      where: { webhookEventId: eventId },
    });
    if (existingEvent) {
      return sendSuccess(res, { idempotent: true }, "Webhook already processed");
    }

    const event = req.body?.event as string;
    const paymentEntity = req.body?.payload?.payment?.entity;

    if ((event === "payment.captured" || event === "order.paid") && paymentEntity?.order_id) {
      const payment = await prisma.payment.findUnique({
        where: { razorpayOrderId: paymentEntity.order_id },
      });
      if (payment) {
        const result = await activatePaidEnrollment({
          paymentId: payment.id,
          razorpayPaymentId: paymentEntity.id,
          webhookEventId: eventId,
        });

        if (!result.alreadyProcessed) {
          if (result.reconciledRegistrationId) {
            await generateAndStoreDocuments(result.reconciledRegistrationId).catch(() => undefined);
            await syncRegistrationSheetStatus(result.reconciledRegistrationId).catch(() => undefined);
          }
          await notifyUser({
            userId: payment.studentId,
            type: NotificationType.PAYMENT,
            title: "Payment Confirmed",
            body: `Your enrollment for "${result.courseTitle}" has been activated.`,
            linkUrl: `/student/courses/${payment.courseId}`,
            sendEmail: true,
          });
        }
      }
    } else if (event === "payment.failed" && paymentEntity?.order_id) {
      await prisma.payment.updateMany({
        where: { razorpayOrderId: paymentEntity.order_id, status: { not: PaymentStatus.PAID } },
        data: {
          status: PaymentStatus.FAILED,
          failureReason: paymentEntity.error_description || "Payment failed at gateway",
          webhookEventId: eventId,
        },
      });
    }

    return sendSuccess(res, { received: true });
  } catch (err) {
    next(err);
  }
});

router.get("/my-history", authenticate, requireRole(Role.STUDENT), async (req, res, next) => {
  try {
    const payments = await prisma.payment.findMany({
      where: { studentId: req.user!.id },
      orderBy: { createdAt: "desc" },
      include: {
        course: { select: { id: true, title: true, slug: true, thumbnailUrl: true } },
      },
    });
    return sendSuccess(res, {
      payments,
      razorpayConfigured: isRazorpayConfigured(),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
