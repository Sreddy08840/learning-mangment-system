import { Router } from "express";
import { CourseStatus, CourseType, EnrollmentStatus, NotificationType, Role } from "@prisma/client";
import { enrollmentSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { notifyUser } from "../../services/notification.service";
import { BadRequestError, ConflictError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.use(authenticate);

router.post("/", requireRole(Role.STUDENT), validateBody(enrollmentSchema), async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: req.body.courseId },
      select: { id: true, title: true, status: true, courseType: true, mentorId: true },
    });

    if (!course || course.status !== CourseStatus.PUBLISHED) {
      throw new NotFoundError("Published course not found");
    }

    if (course.courseType === CourseType.PAID) {
      throw new BadRequestError("Paid courses require Razorpay payment verification before enrollment");
    }

    const existing = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: { studentId: req.user!.id, courseId: course.id },
      },
    });
    if (existing && existing.status !== EnrollmentStatus.CANCELLED) {
      throw new ConflictError("You are already enrolled in this course");
    }

    const enrollment = existing
      ? await prisma.enrollment.update({
          where: { id: existing.id },
          data: { status: EnrollmentStatus.ACTIVE },
        })
      : await prisma.enrollment.create({
          data: {
            studentId: req.user!.id,
            courseId: course.id,
            status: EnrollmentStatus.ACTIVE,
          },
        });

    await notifyUser({
      userId: req.user!.id,
      type: NotificationType.ENROLLMENT,
      title: "Enrolled in Course",
      body: `You are now enrolled in "${course.title}". Start learning right away!`,
      linkUrl: `/student/courses/${course.id}`,
      sendEmail: true,
      emailSubject: `Enrollment Confirmed: ${course.title}`,
      ctaLabel: "Start Learning",
    });

    return sendSuccess(res, enrollment, "Enrolled successfully", 201);
  } catch (err) {
    next(err);
  }
});

router.get("/my-courses", requireRole(Role.STUDENT), async (req, res, next) => {
  try {
    const enrollments = await prisma.enrollment.findMany({
      where: {
        studentId: req.user!.id,
        status: { not: EnrollmentStatus.CANCELLED },
      },
      orderBy: { enrolledAt: "desc" },
      include: {
        course: {
          include: {
            category: { select: { id: true, name: true } },
            mentor: { select: { id: true, fullName: true, avatarUrl: true } },
            _count: { select: { modules: true } },
          },
        },
      },
    });
    return sendSuccess(res, enrollments);
  } catch (err) {
    next(err);
  }
});

router.get("/dashboard-overview", requireRole(Role.STUDENT), async (req, res, next) => {
  try {
    const studentId = req.user!.id;
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId, status: { not: EnrollmentStatus.CANCELLED } },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            slug: true,
            thumbnailUrl: true,
            mentor: { select: { fullName: true } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const enrolledCourseIds = enrollments.map((e) => e.courseId);

    const [upcomingClasses, pendingAssignments, certificatesCount, recentNotifications] =
      await Promise.all([
        prisma.liveClass.findMany({
          where: {
            courseId: { in: enrolledCourseIds },
            scheduledAt: { gte: new Date() },
            status: "SCHEDULED",
          },
          orderBy: { scheduledAt: "asc" },
          take: 5,
          include: {
            course: { select: { id: true, title: true } },
            mentor: { select: { fullName: true } },
          },
        }),
        prisma.assignment.findMany({
          where: {
            courseId: { in: enrolledCourseIds },
            submissions: { none: { studentId } },
          },
          orderBy: { dueDate: "asc" },
          take: 5,
          include: { course: { select: { id: true, title: true } } },
        }),
        prisma.certificate.count({ where: { studentId } }),
        prisma.notification.findMany({
          where: { userId: studentId },
          orderBy: { createdAt: "desc" },
          take: 6,
        }),
      ]);

    const avgProgress =
      enrollments.length > 0
        ? Math.round(
            enrollments.reduce((sum, e) => sum + e.progressPercent, 0) / enrollments.length,
          )
        : 0;

    return sendSuccess(res, {
      metrics: {
        enrolledCourses: enrollments.length,
        completedCourses: enrollments.filter((e) => e.status === EnrollmentStatus.COMPLETED).length,
        averageProgress: avgProgress,
        upcomingClasses: upcomingClasses.length,
        pendingAssignments: pendingAssignments.length,
        certificatesEarned: certificatesCount,
      },
      enrollments,
      upcomingClasses,
      pendingAssignments,
      recentNotifications,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
