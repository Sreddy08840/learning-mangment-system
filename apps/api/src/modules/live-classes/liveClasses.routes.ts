import { Router } from "express";
import { EnrollmentStatus, NotificationType, Role } from "@prisma/client";
import { liveClassSchema, updateLiveClassSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, requireApprovedMentor } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { notifyUser } from "../../services/notification.service";
import { ForbiddenError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.use(authenticate);

router.post("/", requireApprovedMentor, validateBody(liveClassSchema), async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({ where: { id: req.body.courseId } });
    if (!course) throw new NotFoundError("Course not found");
    if (course.mentorId !== req.user!.id) {
      throw new ForbiddenError("You can only schedule live classes for your own courses");
    }

    const liveClass = await prisma.liveClass.create({
      data: {
        courseId: course.id,
        mentorId: req.user!.id,
        title: req.body.title,
        description: req.body.description || null,
        provider: req.body.provider,
        meetingUrl: req.body.meetingUrl,
        meetingId: req.body.meetingId || null,
        scheduledAt: new Date(req.body.scheduledAt),
        durationMinutes: req.body.durationMinutes,
        recordingUrl: req.body.recordingUrl || null,
      },
      include: { course: { select: { id: true, title: true } } },
    });

    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: course.id, status: { not: EnrollmentStatus.CANCELLED } },
      select: { studentId: true },
    });

    await Promise.all(
      enrollments.map((e) =>
        notifyUser({
          userId: e.studentId,
          type: NotificationType.LIVE_CLASS,
          title: `Live Class Scheduled: ${liveClass.title}`,
          body: `Scheduled for ${liveClass.scheduledAt.toUTCString()} in "${course.title}".`,
          linkUrl: "/student/live-classes",
          sendEmail: true,
        }),
      ),
    );

    return sendSuccess(res, liveClass, "Live class scheduled", 201);
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const courseId = req.query.courseId as string | undefined;

    if (req.user!.role === Role.ADMIN) {
      const classes = await prisma.liveClass.findMany({
        where: courseId ? { courseId } : {},
        orderBy: { scheduledAt: "asc" },
        include: {
          course: { select: { id: true, title: true } },
          mentor: { select: { id: true, fullName: true } },
        },
      });
      return sendSuccess(res, classes);
    }

    if (req.user!.role === Role.MENTOR) {
      const classes = await prisma.liveClass.findMany({
        where: { mentorId: req.user!.id, ...(courseId ? { courseId } : {}) },
        orderBy: { scheduledAt: "asc" },
        include: {
          course: {
            select: {
              id: true,
              title: true,
              _count: { select: { enrollments: true } },
            },
          },
        },
      });
      return sendSuccess(res, classes);
    }

    // Student sees live classes for enrolled courses only
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: req.user!.id, status: { not: EnrollmentStatus.CANCELLED } },
      select: { courseId: true },
    });
    const enrolledCourseIds = enrollments.map((e) => e.courseId);

    const classes = await prisma.liveClass.findMany({
      where: {
        courseId: courseId
          ? enrolledCourseIds.includes(courseId)
            ? courseId
            : "__none__"
          : { in: enrolledCourseIds },
      },
      orderBy: { scheduledAt: "asc" },
      include: {
        course: { select: { id: true, title: true } },
        mentor: { select: { id: true, fullName: true } },
      },
    });
    return sendSuccess(res, classes);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", requireApprovedMentor, validateBody(updateLiveClassSchema), async (req, res, next) => {
  try {
    const existing = await prisma.liveClass.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new NotFoundError("Live class not found");
    if (existing.mentorId !== req.user!.id) throw new ForbiddenError("Not live class owner");

    const updated = await prisma.liveClass.update({
      where: { id: existing.id },
      data: {
        ...(req.body.title !== undefined ? { title: req.body.title } : {}),
        ...(req.body.description !== undefined ? { description: req.body.description || null } : {}),
        ...(req.body.provider !== undefined ? { provider: req.body.provider } : {}),
        ...(req.body.meetingUrl !== undefined ? { meetingUrl: req.body.meetingUrl } : {}),
        ...(req.body.meetingId !== undefined ? { meetingId: req.body.meetingId || null } : {}),
        ...(req.body.scheduledAt !== undefined ? { scheduledAt: new Date(req.body.scheduledAt) } : {}),
        ...(req.body.durationMinutes !== undefined ? { durationMinutes: req.body.durationMinutes } : {}),
        ...(req.body.recordingUrl !== undefined ? { recordingUrl: req.body.recordingUrl || null } : {}),
        ...(req.body.status !== undefined ? { status: req.body.status } : {}),
      },
    });
    return sendSuccess(res, updated, "Live class updated");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/remind", requireApprovedMentor, async (req, res, next) => {
  try {
    const liveClass = await prisma.liveClass.findUnique({
      where: { id: String(req.params.id) },
      include: { course: { select: { id: true, title: true } } },
    });
    if (!liveClass) throw new NotFoundError("Live class not found");
    if (liveClass.mentorId !== req.user!.id) throw new ForbiddenError("Not live class owner");

    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: liveClass.courseId, status: { not: EnrollmentStatus.CANCELLED } },
      select: { studentId: true },
    });

    await Promise.all(
      enrollments.map((e) =>
        notifyUser({
          userId: e.studentId,
          type: NotificationType.LIVE_CLASS,
          title: `Reminder: ${liveClass.title}`,
          body: `Your live class for "${liveClass.course.title}" starts on ${liveClass.scheduledAt.toUTCString()}.`,
          linkUrl: "/student/live-classes",
          sendEmail: true,
          emailSubject: `Reminder: ${liveClass.title} | Avigenx LMS`,
          ctaLabel: "View Live Class",
        }),
      ),
    );

    await prisma.liveClass.update({
      where: { id: liveClass.id },
      data: { reminderSentAt: new Date() },
    });

    return sendSuccess(res, { notifiedStudents: enrollments.length }, "Reminders dispatched");
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireApprovedMentor, async (req, res, next) => {
  try {
    const existing = await prisma.liveClass.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new NotFoundError("Live class not found");
    if (existing.mentorId !== req.user!.id) throw new ForbiddenError("Not live class owner");

    await prisma.liveClass.delete({ where: { id: existing.id } });
    return sendSuccess(res, { deleted: true }, "Live class removed");
  } catch (err) {
    next(err);
  }
});

export default router;
