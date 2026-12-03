import { Router } from "express";
import { EnrollmentStatus, NotificationType, Role } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { authenticate, requireRole } from "../../middleware/auth";
import { buildSecurePlaybackUrl } from "../../services/mux.service";
import { notifyUser } from "../../services/notification.service";
import { ForbiddenError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.use(authenticate);

router.get("/courses/:courseId", async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: String(req.params.courseId) },
      include: {
        mentor: { select: { id: true, fullName: true, avatarUrl: true } },
        category: { select: { id: true, name: true } },
        modules: {
          orderBy: { orderIndex: "asc" },
          include: {
            lessons: {
              orderBy: { orderIndex: "asc" },
              include: { resources: true },
            },
          },
        },
      },
    });

    if (!course) throw new NotFoundError("Course not found");

    const isOwnerOrAdmin =
      req.user!.role === Role.ADMIN ||
      (req.user!.role === Role.MENTOR && course.mentorId === req.user!.id);

    const enrollment = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: { studentId: req.user!.id, courseId: course.id },
      },
    });

    const isEnrolled = Boolean(enrollment && enrollment.status !== EnrollmentStatus.CANCELLED);
    if (!isEnrolled && !isOwnerOrAdmin) {
      throw new ForbiddenError("You must be enrolled in this course to access the learning player");
    }

    const progressRecords = await prisma.lessonProgress.findMany({
      where: {
        studentId: req.user!.id,
        lesson: { module: { courseId: course.id } },
      },
    });
    const completedSet = new Set(
      progressRecords.filter((p) => p.isCompleted).map((p) => p.lessonId),
    );

    const modulesWithPlayback = course.modules.map((mod) => ({
      ...mod,
      lessons: mod.lessons.map((lesson) => ({
        ...lesson,
        playbackUrl: buildSecurePlaybackUrl({
          playbackId: lesson.muxPlaybackId,
          fallbackVideoUrl: lesson.videoUrl,
        }),
        isCompleted: completedSet.has(lesson.id),
      })),
    }));

    return sendSuccess(res, {
      course: {
        ...course,
        modules: modulesWithPlayback,
      },
      enrollment,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/lessons/:lessonId", async (req, res, next) => {
  try {
    const lesson = await prisma.lesson.findUnique({
      where: { id: String(req.params.lessonId) },
      include: {
        resources: true,
        module: {
          include: {
            course: { select: { id: true, mentorId: true, status: true, title: true } },
          },
        },
      },
    });

    if (!lesson) throw new NotFoundError("Lesson not found");

    const course = lesson.module.course;
    const isOwnerOrAdmin =
      req.user!.role === Role.ADMIN || req.user!.id === course.mentorId;

    if (!isOwnerOrAdmin && !lesson.isPreview) {
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId: req.user!.id, courseId: course.id },
        },
      });
      if (!enrollment || enrollment.status === EnrollmentStatus.CANCELLED) {
        throw new ForbiddenError("Enrollment required to access this lesson");
      }
    }

    return sendSuccess(res, {
      ...lesson,
      playbackUrl: buildSecurePlaybackUrl({
        playbackId: lesson.muxPlaybackId,
        fallbackVideoUrl: lesson.videoUrl,
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/lessons/:lessonId/complete",
  requireRole(Role.STUDENT),
  async (req, res, next) => {
    try {
      const lesson = await prisma.lesson.findUnique({
        where: { id: String(req.params.lessonId) },
        include: {
          module: {
            include: {
              course: { select: { id: true, title: true } },
            },
          },
        },
      });
      if (!lesson) throw new NotFoundError("Lesson not found");

      const courseId = lesson.module.courseId;
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId: req.user!.id, courseId },
        },
      });
      if (!enrollment || enrollment.status === EnrollmentStatus.CANCELLED) {
        throw new ForbiddenError("You must be enrolled in this course to track lesson progress");
      }

      await prisma.lessonProgress.upsert({
        where: {
          studentId_lessonId: { studentId: req.user!.id, lessonId: lesson.id },
        },
        update: {
          isCompleted: true,
          completedAt: new Date(),
        },
        create: {
          studentId: req.user!.id,
          lessonId: lesson.id,
          isCompleted: true,
          completedAt: new Date(),
        },
      });

      const [totalLessons, completedLessons] = await Promise.all([
        prisma.lesson.count({ where: { module: { courseId } } }),
        prisma.lessonProgress.count({
          where: {
            studentId: req.user!.id,
            isCompleted: true,
            lesson: { module: { courseId } },
          },
        }),
      ]);

      const progressPercent =
        totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 100;
      const isNowCompleted = progressPercent === 100;

      const updatedEnrollment = await prisma.enrollment.update({
        where: { id: enrollment.id },
        data: {
          progressPercent,
          ...(isNowCompleted
            ? { status: EnrollmentStatus.COMPLETED, completedAt: enrollment.completedAt || new Date() }
            : {}),
        },
      });

      if (isNowCompleted && enrollment.status !== EnrollmentStatus.COMPLETED) {
        await notifyUser({
          userId: req.user!.id,
          type: NotificationType.COURSE_COMPLETION,
          title: "Course Completed!",
          body: `You completed all lessons in "${lesson.module.course.title}". You can now generate your certificate.`,
          linkUrl: "/student/certificates",
          sendEmail: true,
          emailSubject: `Course Completed: ${lesson.module.course.title}`,
          ctaLabel: "Claim Certificate",
        });
      }

      return sendSuccess(res, {
        progressPercent,
        completedLessons,
        totalLessons,
        enrollment: updatedEnrollment,
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
