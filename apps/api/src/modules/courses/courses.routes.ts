import { Router } from "express";
import { CourseStatus, CourseType, NotificationType, Role, SkillLevel } from "@prisma/client";
import {
  courseSchema,
  lessonResourceSchema,
  lessonSchema,
  moduleSchema,
  updateCourseSchema,
  updateLessonSchema,
} from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import {
  authenticate,
  optionalAuthenticate,
  requireApprovedMentor,
  requireRole,
} from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { notifyUser } from "../../services/notification.service";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../utils/errors";
import { parsePagination, sendPaginated, sendSuccess } from "../../utils/response";
import { uniqueSlug } from "../../utils/slug";

const router = Router();

// ============================================================================
// PUBLIC COURSE CATALOG & DETAILS
// ============================================================================

router.get("/", async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 12);
    const search = (req.query.search as string | undefined)?.trim();
    const categoryId = req.query.categoryId as string | undefined;
    const categorySlug = req.query.category as string | undefined;
    const courseType = req.query.courseType as CourseType | undefined;
    const skillLevel = req.query.skillLevel as SkillLevel | undefined;

    const where = {
      status: CourseStatus.PUBLISHED,
      ...(categoryId ? { categoryId } : {}),
      ...(categorySlug ? { category: { slug: categorySlug } } : {}),
      ...(courseType ? { courseType } : {}),
      ...(skillLevel ? { skillLevel } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" as const } },
              { subtitle: { contains: search, mode: "insensitive" as const } },
              { description: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [courses, total] = await Promise.all([
      prisma.course.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        include: {
          mentor: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              mentorProfile: { select: { headline: true } },
            },
          },
          category: { select: { id: true, name: true, slug: true } },
          _count: { select: { enrollments: true, modules: true } },
        },
      }),
      prisma.course.count({ where }),
    ]);

    return sendPaginated(res, courses, { page, limit, total });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", optionalAuthenticate, async (req, res, next) => {
  try {
    const idOrSlug = String(req.params.id);
    const course = await prisma.course.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        mentor: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            mentorProfile: {
              select: {
                headline: true,
                bio: true,
                expertise: true,
                experienceYears: true,
              },
            },
          },
        },
        category: { select: { id: true, name: true, slug: true } },
        modules: {
          orderBy: { orderIndex: "asc" },
          include: {
            lessons: {
              orderBy: { orderIndex: "asc" },
              include: { resources: true },
            },
          },
        },
        _count: { select: { enrollments: true, liveClasses: true, assignments: true, quizzes: true } },
      },
    });

    if (!course) throw new NotFoundError("Course not found");

    const isOwner = req.user?.id === course.mentorId;
    const isAdmin = req.user?.role === Role.ADMIN;

    if (course.status !== CourseStatus.PUBLISHED && !isOwner && !isAdmin) {
      throw new NotFoundError("Course not found");
    }

    let isEnrolled = false;
    if (req.user) {
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId: req.user.id, courseId: course.id },
        },
      });
      isEnrolled = Boolean(enrollment && enrollment.status !== "CANCELLED");
    }

    // Protect paid/non-preview lesson URLs & resources unless enrolled, owner, or admin
    const canAccessFullContent = isEnrolled || isOwner || isAdmin;
    const sanitizedModules = course.modules.map((mod) => ({
      ...mod,
      lessons: mod.lessons.map((lesson) => {
        const accessible = canAccessFullContent || lesson.isPreview;
        return {
          id: lesson.id,
          moduleId: lesson.moduleId,
          title: lesson.title,
          description: lesson.description,
          durationSeconds: lesson.durationSeconds,
          orderIndex: lesson.orderIndex,
          isPreview: lesson.isPreview,
          videoUrl: accessible ? lesson.videoUrl : null,
          muxPlaybackId: accessible ? lesson.muxPlaybackId : null,
          resources: accessible ? lesson.resources : [],
          locked: !accessible,
        };
      }),
    }));

    return sendSuccess(res, {
      ...course,
      modules: sanitizedModules,
      isEnrolled,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// COURSE CREATION, EDITING, SUBMISSION & DELETION
// ============================================================================

router.post(
  "/",
  authenticate,
  requireApprovedMentor,
  validateBody(courseSchema),
  async (req, res, next) => {
    try {
      const category = await prisma.courseCategory.findUnique({
        where: { id: req.body.categoryId },
      });
      if (!category) throw new BadRequestError("Selected category does not exist");

      const course = await prisma.course.create({
        data: {
          mentorId: req.user!.id,
          categoryId: req.body.categoryId,
          title: req.body.title,
          slug: uniqueSlug(req.body.title),
          subtitle: req.body.subtitle || null,
          description: req.body.description,
          thumbnailUrl: req.body.thumbnailUrl || null,
          courseType: req.body.courseType,
          price: req.body.courseType === "FREE" ? 0 : req.body.price,
          currency: req.body.currency || "INR",
          status: CourseStatus.DRAFT,
          skillLevel: req.body.skillLevel,
          language: req.body.language,
          durationMinutes: req.body.durationMinutes,
          learningObjectives: req.body.learningObjectives || [],
          prerequisites: req.body.prerequisites || [],
        },
        include: {
          category: { select: { id: true, name: true } },
        },
      });

      return sendSuccess(res, course, "Course draft created", 201);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/:id",
  authenticate,
  requireRole(Role.MENTOR, Role.ADMIN),
  validateBody(updateCourseSchema),
  async (req, res, next) => {
    try {
      const existing = await prisma.course.findUnique({ where: { id: String(req.params.id) } });
      if (!existing) throw new NotFoundError("Course not found");

      if (req.user!.role === Role.MENTOR) {
        if (existing.mentorId !== req.user!.id) {
          throw new ForbiddenError("You can only edit your own courses");
        }
        if (req.user!.mentorApprovalStatus !== "APPROVED") {
          throw new ForbiddenError("Mentor account must be approved");
        }
      }

      const nextType = req.body.courseType ?? existing.courseType;
      const nextPrice =
        nextType === CourseType.FREE ? 0 : req.body.price !== undefined ? req.body.price : Number(existing.price);

      if (nextType === CourseType.PAID && nextPrice <= 0) {
        throw new BadRequestError("Paid courses must have a price greater than 0");
      }

      const updated = await prisma.course.update({
        where: { id: existing.id },
        data: {
          ...(req.body.title !== undefined ? { title: req.body.title } : {}),
          ...(req.body.subtitle !== undefined ? { subtitle: req.body.subtitle || null } : {}),
          ...(req.body.description !== undefined ? { description: req.body.description } : {}),
          ...(req.body.thumbnailUrl !== undefined
            ? { thumbnailUrl: req.body.thumbnailUrl || null }
            : {}),
          ...(req.body.categoryId !== undefined ? { categoryId: req.body.categoryId } : {}),
          ...(req.body.courseType !== undefined ? { courseType: req.body.courseType } : {}),
          price: nextPrice,
          ...(req.body.currency !== undefined ? { currency: req.body.currency } : {}),
          ...(req.body.skillLevel !== undefined ? { skillLevel: req.body.skillLevel } : {}),
          ...(req.body.language !== undefined ? { language: req.body.language } : {}),
          ...(req.body.durationMinutes !== undefined
            ? { durationMinutes: req.body.durationMinutes }
            : {}),
          ...(req.body.learningObjectives !== undefined
            ? { learningObjectives: req.body.learningObjectives }
            : {}),
          ...(req.body.prerequisites !== undefined ? { prerequisites: req.body.prerequisites } : {}),
        },
        include: {
          category: { select: { id: true, name: true } },
          modules: {
            orderBy: { orderIndex: "asc" },
            include: { lessons: { orderBy: { orderIndex: "asc" }, include: { resources: true } } },
          },
        },
      });

      return sendSuccess(res, updated, "Course updated");
    } catch (err) {
      next(err);
    }
  },
);

router.post("/:id/submit", authenticate, requireApprovedMentor, async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: String(req.params.id) },
      include: { modules: { include: { lessons: true } } },
    });
    if (!course) throw new NotFoundError("Course not found");
    if (course.mentorId !== req.user!.id) {
      throw new ForbiddenError("You can only submit your own courses");
    }
    if (course.modules.length === 0 || course.modules.every((m) => m.lessons.length === 0)) {
      throw new BadRequestError("Add at least one module and one lesson before submitting for approval");
    }

    const settings = await prisma.platformSetting.findUnique({ where: { id: "default" } });
    const autoPublish = settings?.requireCourseApproval === false;

    const updated = await prisma.course.update({
      where: { id: course.id },
      data: {
        status: autoPublish ? CourseStatus.PUBLISHED : CourseStatus.PENDING_APPROVAL,
        rejectionReason: null,
        ...(autoPublish && !course.publishedAt ? { publishedAt: new Date() } : {}),
      },
    });

    if (!autoPublish) {
      const admins = await prisma.user.findMany({ where: { role: Role.ADMIN }, select: { id: true } });
      await Promise.all(
        admins.map((a) =>
          notifyUser({
            userId: a.id,
            type: NotificationType.COURSE_APPROVAL,
            title: "New Course Pending Approval",
            body: `Mentor ${req.user!.fullName} submitted "${course.title}" for review.`,
            linkUrl: "/admin",
          }),
        ),
      );
    }

    return sendSuccess(
      res,
      updated,
      autoPublish ? "Course published" : "Course submitted for AVGOVA SOLUTIONS PRIVATE LIMITED approval",
    );
  } catch (err) {
    next(err);
  }
});

router.delete(
  "/:id",
  authenticate,
  requireRole(Role.MENTOR, Role.ADMIN),
  async (req, res, next) => {
    try {
      const course = await prisma.course.findUnique({ where: { id: String(req.params.id) } });
      if (!course) throw new NotFoundError("Course not found");

      if (req.user!.role === Role.MENTOR) {
        if (course.mentorId !== req.user!.id) {
          throw new ForbiddenError("You can only delete your own courses");
        }
        if (course.status !== CourseStatus.DRAFT && course.status !== CourseStatus.REJECTED) {
          throw new BadRequestError("Only draft or rejected courses can be deleted by mentors");
        }
      }

      await prisma.course.delete({ where: { id: course.id } });
      return sendSuccess(res, { deleted: true }, "Course deleted");
    } catch (err) {
      next(err);
    }
  },
);

// ============================================================================
// COURSE MODULES, LESSONS & RESOURCES
// ============================================================================

router.post(
  "/:id/modules",
  authenticate,
  requireApprovedMentor,
  validateBody(moduleSchema),
  async (req, res, next) => {
    try {
      const course = await prisma.course.findUnique({ where: { id: String(req.params.id) } });
      if (!course) throw new NotFoundError("Course not found");
      if (course.mentorId !== req.user!.id) throw new ForbiddenError("Not course owner");

      const maxOrder = await prisma.courseModule.aggregate({
        where: { courseId: course.id },
        _max: { orderIndex: true },
      });
      const orderIndex =
        req.body.orderIndex !== undefined ? req.body.orderIndex : (maxOrder._max.orderIndex ?? -1) + 1;

      const mod = await prisma.courseModule.create({
        data: {
          courseId: course.id,
          title: req.body.title,
          description: req.body.description || null,
          orderIndex,
        },
        include: { lessons: true },
      });

      return sendSuccess(res, mod, "Module added", 201);
    } catch (err) {
      next(err);
    }
  },
);

export const modulesRouter = Router();

modulesRouter.patch(
  "/:id",
  authenticate,
  requireApprovedMentor,
  validateBody(moduleSchema.partial()),
  async (req, res, next) => {
    try {
      const mod = await prisma.courseModule.findUnique({
        where: { id: String(req.params.id) },
        include: { course: { select: { mentorId: true } } },
      });
      if (!mod) throw new NotFoundError("Module not found");
      if (mod.course.mentorId !== req.user!.id) throw new ForbiddenError("Not course owner");

      const updated = await prisma.courseModule.update({
        where: { id: mod.id },
        data: {
          ...(req.body.title !== undefined ? { title: req.body.title } : {}),
          ...(req.body.description !== undefined ? { description: req.body.description || null } : {}),
          ...(req.body.orderIndex !== undefined ? { orderIndex: req.body.orderIndex } : {}),
        },
      });
      return sendSuccess(res, updated, "Module updated");
    } catch (err) {
      next(err);
    }
  },
);

modulesRouter.delete("/:id", authenticate, requireApprovedMentor, async (req, res, next) => {
  try {
    const mod = await prisma.courseModule.findUnique({
      where: { id: String(req.params.id) },
      include: { course: { select: { mentorId: true } } },
    });
    if (!mod) throw new NotFoundError("Module not found");
    if (mod.course.mentorId !== req.user!.id) throw new ForbiddenError("Not course owner");

    await prisma.courseModule.delete({ where: { id: mod.id } });
    return sendSuccess(res, { deleted: true }, "Module deleted");
  } catch (err) {
    next(err);
  }
});

export const lessonsRouter = Router();

lessonsRouter.post(
  "/",
  authenticate,
  requireApprovedMentor,
  validateBody(lessonSchema),
  async (req, res, next) => {
    try {
      const mod = await prisma.courseModule.findUnique({
        where: { id: req.body.moduleId },
        include: { course: { select: { mentorId: true } } },
      });
      if (!mod) throw new NotFoundError("Module not found");
      if (mod.course.mentorId !== req.user!.id) throw new ForbiddenError("Not course owner");

      const maxOrder = await prisma.lesson.aggregate({
        where: { moduleId: mod.id },
        _max: { orderIndex: true },
      });
      const orderIndex =
        req.body.orderIndex !== undefined ? req.body.orderIndex : (maxOrder._max.orderIndex ?? -1) + 1;

      const lesson = await prisma.lesson.create({
        data: {
          moduleId: mod.id,
          title: req.body.title,
          description: req.body.description || null,
          videoUrl: req.body.videoUrl || null,
          muxAssetId: req.body.muxAssetId || null,
          muxPlaybackId: req.body.muxPlaybackId || null,
          durationSeconds: req.body.durationSeconds || 0,
          orderIndex,
          isPreview: req.body.isPreview ?? false,
        },
        include: { resources: true },
      });

      return sendSuccess(res, lesson, "Lesson created", 201);
    } catch (err) {
      next(err);
    }
  },
);

lessonsRouter.patch(
  "/:id",
  authenticate,
  requireApprovedMentor,
  validateBody(updateLessonSchema),
  async (req, res, next) => {
    try {
      const lesson = await prisma.lesson.findUnique({
        where: { id: String(req.params.id) },
        include: { module: { include: { course: { select: { mentorId: true } } } } },
      });
      if (!lesson) throw new NotFoundError("Lesson not found");
      if (lesson.module.course.mentorId !== req.user!.id) {
        throw new ForbiddenError("Not course owner");
      }

      const updated = await prisma.lesson.update({
        where: { id: lesson.id },
        data: {
          ...(req.body.title !== undefined ? { title: req.body.title } : {}),
          ...(req.body.description !== undefined ? { description: req.body.description || null } : {}),
          ...(req.body.videoUrl !== undefined ? { videoUrl: req.body.videoUrl || null } : {}),
          ...(req.body.muxAssetId !== undefined ? { muxAssetId: req.body.muxAssetId || null } : {}),
          ...(req.body.muxPlaybackId !== undefined
            ? { muxPlaybackId: req.body.muxPlaybackId || null }
            : {}),
          ...(req.body.durationSeconds !== undefined ? { durationSeconds: req.body.durationSeconds } : {}),
          ...(req.body.orderIndex !== undefined ? { orderIndex: req.body.orderIndex } : {}),
          ...(req.body.isPreview !== undefined ? { isPreview: req.body.isPreview } : {}),
        },
        include: { resources: true },
      });

      return sendSuccess(res, updated, "Lesson updated");
    } catch (err) {
      next(err);
    }
  },
);

lessonsRouter.delete("/:id", authenticate, requireApprovedMentor, async (req, res, next) => {
  try {
    const lesson = await prisma.lesson.findUnique({
      where: { id: String(req.params.id) },
      include: { module: { include: { course: { select: { mentorId: true } } } } },
    });
    if (!lesson) throw new NotFoundError("Lesson not found");
    if (lesson.module.course.mentorId !== req.user!.id) {
      throw new ForbiddenError("Not course owner");
    }

    await prisma.lesson.delete({ where: { id: lesson.id } });
    return sendSuccess(res, { deleted: true }, "Lesson deleted");
  } catch (err) {
    next(err);
  }
});

lessonsRouter.post(
  "/:id/resources",
  authenticate,
  requireApprovedMentor,
  validateBody(lessonResourceSchema),
  async (req, res, next) => {
    try {
      const lesson = await prisma.lesson.findUnique({
        where: { id: String(req.params.id) },
        include: { module: { include: { course: { select: { mentorId: true } } } } },
      });
      if (!lesson) throw new NotFoundError("Lesson not found");
      if (lesson.module.course.mentorId !== req.user!.id) {
        throw new ForbiddenError("Not course owner");
      }

      const resource = await prisma.lessonResource.create({
        data: {
          lessonId: lesson.id,
          title: req.body.title,
          resourceType: req.body.resourceType,
          fileUrl: req.body.fileUrl,
          fileKey: req.body.fileKey || null,
          fileSize: req.body.fileSize || null,
        },
      });
      return sendSuccess(res, resource, "Resource attached", 201);
    } catch (err) {
      next(err);
    }
  },
);

lessonsRouter.delete("/resources/:resourceId", authenticate, requireApprovedMentor, async (req, res, next) => {
  try {
    const resource = await prisma.lessonResource.findUnique({
      where: { id: String(req.params.resourceId) },
      include: { lesson: { include: { module: { include: { course: { select: { mentorId: true } } } } } } },
    });
    if (!resource) throw new NotFoundError("Resource not found");
    if (resource.lesson.module.course.mentorId !== req.user!.id) {
      throw new ForbiddenError("Not course owner");
    }

    await prisma.lessonResource.delete({ where: { id: resource.id } });
    return sendSuccess(res, { deleted: true }, "Resource removed");
  } catch (err) {
    next(err);
  }
});

export default router;
