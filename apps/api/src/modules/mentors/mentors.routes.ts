import { Router } from "express";
import {
  AccountStatus,
  CourseStatus,
  MentorApprovalStatus,
  Role,
  SubmissionStatus,
} from "@prisma/client";
import { prisma } from "../../config/prisma";
import { authenticate, requireApprovedMentor, requireRole } from "../../middleware/auth";
import { NotFoundError } from "../../utils/errors";
import { parsePagination, sendPaginated, sendSuccess } from "../../utils/response";

const router = Router();

// ============================================================================
// PUBLIC MENTOR DIRECTORY & PROFILE
// ============================================================================

router.get("/", async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 12);
    const search = (req.query.search as string | undefined)?.trim();

    const where = {
      role: Role.MENTOR,
      status: AccountStatus.ACTIVE,
      mentorProfile: { approvalStatus: MentorApprovalStatus.APPROVED },
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" as const } },
              { mentorProfile: { headline: { contains: search, mode: "insensitive" as const } } },
              { mentorProfile: { bio: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const [mentors, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "asc" },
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
              linkedinUrl: true,
              githubUrl: true,
              websiteUrl: true,
            },
          },
          _count: {
            select: {
              coursesCreated: { where: { status: CourseStatus.PUBLISHED } },
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return sendPaginated(res, mentors, { page, limit, total });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// MENTOR DASHBOARD ENDPOINTS
// ============================================================================

router.get(
  "/dashboard/overview",
  authenticate,
  requireRole(Role.MENTOR),
  async (req, res, next) => {
    try {
      const mentorId = req.user!.id;
      const [
        totalCourses,
        publishedCourses,
        totalEnrollments,
        upcomingLiveClasses,
        pendingSubmissions,
        recentEnrollments,
      ] = await Promise.all([
        prisma.course.count({ where: { mentorId } }),
        prisma.course.count({ where: { mentorId, status: CourseStatus.PUBLISHED } }),
        prisma.enrollment.count({ where: { course: { mentorId } } }),
        prisma.liveClass.findMany({
          where: { mentorId, scheduledAt: { gte: new Date() }, status: "SCHEDULED" },
          orderBy: { scheduledAt: "asc" },
          take: 5,
          include: { course: { select: { id: true, title: true } } },
        }),
        prisma.submission.count({
          where: {
            assignment: { mentorId },
            status: SubmissionStatus.SUBMITTED,
          },
        }),
        prisma.enrollment.findMany({
          where: { course: { mentorId } },
          orderBy: { enrolledAt: "desc" },
          take: 8,
          include: {
            student: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
            course: { select: { id: true, title: true } },
          },
        }),
      ]);

      return sendSuccess(res, {
        approvalStatus: req.user!.mentorApprovalStatus,
        metrics: {
          totalCourses,
          publishedCourses,
          totalEnrollments,
          upcomingLiveClassesCount: upcomingLiveClasses.length,
          pendingAssignments: pendingSubmissions,
        },
        upcomingLiveClasses,
        recentActivity: recentEnrollments,
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/dashboard/courses",
  authenticate,
  requireRole(Role.MENTOR),
  async (req, res, next) => {
    try {
      const courses = await prisma.course.findMany({
        where: { mentorId: req.user!.id },
        orderBy: { updatedAt: "desc" },
        include: {
          category: { select: { id: true, name: true } },
          _count: {
            select: { modules: true, enrollments: true, assignments: true, quizzes: true },
          },
        },
      });
      return sendSuccess(res, courses);
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/dashboard/students",
  authenticate,
  requireApprovedMentor,
  async (req, res, next) => {
    try {
      const courseId = req.query.courseId as string | undefined;
      const enrollments = await prisma.enrollment.findMany({
        where: {
          course: { mentorId: req.user!.id },
          ...(courseId ? { courseId } : {}),
        },
        orderBy: { enrolledAt: "desc" },
        include: {
          student: {
            select: {
              id: true,
              fullName: true,
              email: true,
              avatarUrl: true,
              quizAttempts: {
                where: { quiz: { mentorId: req.user!.id } },
                select: {
                  id: true,
                  scorePercentage: true,
                  passed: true,
                  submittedAt: true,
                  quiz: { select: { id: true, title: true } },
                },
              },
              submissions: {
                where: { assignment: { mentorId: req.user!.id } },
                select: {
                  id: true,
                  status: true,
                  marksAwarded: true,
                  submittedAt: true,
                  assignment: { select: { id: true, title: true, maxMarks: true } },
                },
              },
            },
          },
          course: { select: { id: true, title: true } },
        },
      });
      return sendSuccess(res, enrollments);
    } catch (err) {
      next(err);
    }
  },
);

router.get("/:id", async (req, res, next) => {
  try {
    const mentor = await prisma.user.findFirst({
      where: {
        id: String(req.params.id),
        role: Role.MENTOR,
        status: AccountStatus.ACTIVE,
        mentorProfile: { approvalStatus: MentorApprovalStatus.APPROVED },
      },
      select: {
        id: true,
        fullName: true,
        avatarUrl: true,
        createdAt: true,
        mentorProfile: {
          select: {
            headline: true,
            bio: true,
            expertise: true,
            experienceYears: true,
            linkedinUrl: true,
            githubUrl: true,
            websiteUrl: true,
          },
        },
        coursesCreated: {
          where: { status: CourseStatus.PUBLISHED },
          orderBy: { publishedAt: "desc" },
          include: {
            category: { select: { id: true, name: true, slug: true } },
            _count: { select: { enrollments: true, modules: true } },
          },
        },
      },
    });
    if (!mentor) throw new NotFoundError("Mentor profile not found");
    return sendSuccess(res, mentor);
  } catch (err) {
    next(err);
  }
});

export default router;
