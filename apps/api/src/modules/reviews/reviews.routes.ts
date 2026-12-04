import { Router } from "express";
import { ReviewStatus, Role } from "@prisma/client";
import { reviewSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, optionalAuthenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { recordAuditLog } from "../../services/audit.service";
import { BadRequestError, ConflictError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.get("/", optionalAuthenticate, async (req, res, next) => {
  try {
    const featuredOnly = req.query.featured === "true";
    const limit = Math.min(Math.max(Number(req.query.limit) || 6, 1), 20);
    const reviews = await prisma.review.findMany({
      where: {
        status: ReviewStatus.APPROVED,
        ...(featuredOnly ? { isFeatured: true } : {}),
      },
      take: limit,
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        reviewerName: true,
        reviewerRole: true,
        rating: true,
        comment: true,
        isFeatured: true,
        createdAt: true,
        course: { select: { id: true, title: true } },
      },
    });
    return sendSuccess(res, reviews);
  } catch (err) {
    next(err);
  }
});

router.post("/", authenticate, requireRole(Role.STUDENT), validateBody(reviewSchema), async (req, res, next) => {
  try {
    if (req.body.courseId) {
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: {
            studentId: req.user!.id,
            courseId: req.body.courseId,
          },
        },
      });
      if (!enrollment) {
        throw new BadRequestError("You can only review courses you are enrolled in");
      }
    }

    const existing = await prisma.review.findFirst({
      where: req.body.courseId
        ? { userId: req.user!.id, courseId: req.body.courseId }
        : { userId: req.user!.id, courseId: null },
    });
    if (existing) {
      throw new ConflictError("You have already submitted a review");
    }

    const review = await prisma.review.create({
      data: {
        userId: req.user!.id,
        courseId: req.body.courseId || null,
        reviewerName: req.user!.fullName,
        reviewerEmail: req.user!.email,
        reviewerRole: req.body.reviewerRole || "Learner",
        rating: req.body.rating,
        comment: req.body.comment,
        status: ReviewStatus.PENDING,
      },
    });
    return sendSuccess(res, review, "Your review was submitted for admin approval", 201);
  } catch (err) {
    next(err);
  }
});

router.get("/mine", authenticate, requireRole(Role.STUDENT), async (req, res, next) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: "desc" },
      include: { course: { select: { id: true, title: true } } },
    });
    return sendSuccess(res, reviews);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/status", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const status = req.body.status as ReviewStatus;
    if (!Object.values(ReviewStatus).includes(status)) {
      throw new BadRequestError("Invalid review status");
    }
    const existing = await prisma.review.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new NotFoundError("Review not found");
    const review = await prisma.review.update({
      where: { id: existing.id },
      data: { status },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      action: "REVIEW_STATUS_CHANGED",
      targetType: "Review",
      targetId: review.id,
      metadata: { status },
      ipAddress: req.ip,
    });
    return sendSuccess(res, review, `Review ${status.toLowerCase()} successfully`);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/feature", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const existing = await prisma.review.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new NotFoundError("Review not found");
    const review = await prisma.review.update({
      where: { id: existing.id },
      data: { isFeatured: Boolean(req.body.isFeatured) },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      action: "REVIEW_FEATURE_CHANGED",
      targetType: "Review",
      targetId: review.id,
      metadata: { isFeatured: review.isFeatured },
      ipAddress: req.ip,
    });
    return sendSuccess(res, review);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const existing = await prisma.review.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new NotFoundError("Review not found");
    await prisma.review.delete({ where: { id: existing.id } });
    await recordAuditLog({
      actorId: req.user!.id,
      action: "REVIEW_DELETED",
      targetType: "Review",
      targetId: existing.id,
      ipAddress: req.ip,
    });
    return sendSuccess(res, null, "Review deleted");
  } catch (err) {
    next(err);
  }
});

router.use(authenticate, requireRole(Role.ADMIN));

router.get("/admin/all", async (_req, res, next) => {
  try {
    const reviews = await prisma.review.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        course: { select: { id: true, title: true } },
        user: { select: { id: true, fullName: true, email: true } },
      },
    });
    return sendSuccess(res, reviews);
  } catch (err) {
    next(err);
  }
});

export default router;
