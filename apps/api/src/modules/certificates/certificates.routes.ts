import crypto from "node:crypto";
import { Router } from "express";
import { EnrollmentStatus, NotificationType, Role } from "@prisma/client";
import { generateCertificateSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { generateCertificatePdfBuffer } from "../../services/certificate.service";
import { notifyUser } from "../../services/notification.service";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.post(
  "/generate",
  authenticate,
  requireRole(Role.STUDENT),
  validateBody(generateCertificateSchema),
  async (req, res, next) => {
    try {
      const course = await prisma.course.findUnique({
        where: { id: req.body.courseId },
        include: {
          mentor: { select: { fullName: true } },
          quizzes: { where: { isPublished: true }, select: { id: true, title: true } },
        },
      });
      if (!course) throw new NotFoundError("Course not found");

      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId: req.user!.id, courseId: course.id },
        },
      });
      if (!enrollment || enrollment.status === EnrollmentStatus.CANCELLED) {
        throw new ForbiddenError("You are not enrolled in this course");
      }

      if (enrollment.progressPercent < 100) {
        throw new BadRequestError(
          `Complete 100% of lessons before generating a certificate (current: ${enrollment.progressPercent}%)`,
        );
      }

      // Check published quizzes: student must pass every published quiz in the course
      for (const quiz of course.quizzes) {
        const passedAttempt = await prisma.quizAttempt.findFirst({
          where: { quizId: quiz.id, studentId: req.user!.id, passed: true },
        });
        if (!passedAttempt) {
          throw new BadRequestError(
            `Please pass the quiz "${quiz.title}" before claiming your certificate`,
          );
        }
      }

      const existing = await prisma.certificate.findUnique({
        where: {
          studentId_courseId: { studentId: req.user!.id, courseId: course.id },
        },
      });
      if (existing) {
        return sendSuccess(res, existing, "Certificate retrieved");
      }

      const year = new Date().getFullYear();
      const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
      const certificateCode = `AVX-${year}-${suffix}`;

      const certificate = await prisma.certificate.create({
        data: {
          certificateCode,
          studentId: req.user!.id,
          courseId: course.id,
          studentName: req.user!.fullName,
          courseTitle: course.title,
          mentorName: course.mentor.fullName,
        },
      });

      await notifyUser({
        userId: req.user!.id,
        type: NotificationType.CERTIFICATE,
        title: "Certificate Issued!",
        body: `Your AVGOVA SOLUTIONS PRIVATE LIMITED certificate (${certificateCode}) for "${course.title}" is ready to download.`,
        linkUrl: "/student/certificates",
        sendEmail: true,
        emailSubject: `Your AVGOVA SOLUTIONS PRIVATE LIMITED Certificate: ${course.title}`,
        ctaLabel: "Download Certificate",
      });

      return sendSuccess(res, certificate, "Certificate generated", 201);
    } catch (err) {
      next(err);
    }
  },
);

router.get("/my-certificates", authenticate, requireRole(Role.STUDENT), async (req, res, next) => {
  try {
    const certs = await prisma.certificate.findMany({
      where: { studentId: req.user!.id },
      orderBy: { issuedAt: "desc" },
      include: {
        course: { select: { id: true, title: true, slug: true, thumbnailUrl: true } },
      },
    });
    return sendSuccess(res, certs);
  } catch (err) {
    next(err);
  }
});

router.get("/verify/:certificateId", async (req, res, next) => {
  try {
    const cert = await prisma.certificate.findFirst({
      where: {
        OR: [
          { certificateCode: String(req.params.certificateId) },
          { id: String(req.params.certificateId) },
        ],
      },
      include: {
        course: { select: { id: true, title: true, slug: true } },
      },
    });
    if (!cert) throw new NotFoundError("No certificate found with that ID");
    return sendSuccess(res, {
      valid: true,
      institution: "AVGOVA SOLUTIONS PRIVATE LIMITED",
      certificateCode: cert.certificateCode,
      studentName: cert.studentName,
      courseTitle: cert.courseTitle,
      mentorName: cert.mentorName,
      issuedAt: cert.issuedAt,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/download", authenticate, async (req, res, next) => {
  try {
    const cert = await prisma.certificate.findFirst({
      where: { OR: [{ id: String(req.params.id) }, { certificateCode: String(req.params.id) }] },
    });
    if (!cert) throw new NotFoundError("Certificate not found");

    if (req.user!.role !== Role.ADMIN && cert.studentId !== req.user!.id) {
      throw new ForbiddenError("You can only download your own certificates");
    }

    const pdf = await generateCertificatePdfBuffer({
      certificateCode: cert.certificateCode,
      studentName: cert.studentName,
      courseTitle: cert.courseTitle,
      mentorName: cert.mentorName,
      issuedAt: cert.issuedAt,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="AVGOVA-Certificate-${cert.certificateCode}.pdf"`,
    );
    return res.send(pdf);
  } catch (err) {
    next(err);
  }
});

export default router;
