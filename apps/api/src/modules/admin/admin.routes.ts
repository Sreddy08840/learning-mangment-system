import { Router } from "express";
import bcrypt from "bcryptjs";
import {
  AccountStatus,
  CourseStatus,
  EnrollmentStatus,
  MentorApprovalStatus,
  NotificationType,
  PaymentStatus,
  Role,
} from "@prisma/client";
import {
  adminAssignCoursesSchema,
  adminCreateMentorSchema,
  adminCreateStudentSchema,
  adminResetPasswordSchema,
  assignMentorCategoriesSchema,
  mentorApprovalActionSchema,
  platformSettingsSchema,
  rejectCourseSchema,
} from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { recordAuditLog } from "../../services/audit.service";
import { notifyUser } from "../../services/notification.service";
import { issueRazorpayRefund, isRazorpayConfigured } from "../../services/razorpay.service";
import { BadRequestError, ConflictError, NotFoundError } from "../../utils/errors";
import { parsePagination, sendPaginated, sendSuccess } from "../../utils/response";

const router = Router();

router.use(authenticate, requireRole(Role.ADMIN));

// ============================================================================
// OVERVIEW & ANALYTICS
// ============================================================================

router.get("/overview", async (_req, res, next) => {
  try {
    const [
      totalStudents,
      totalMentors,
      pendingMentors,
      totalCourses,
      publishedCourses,
      pendingCourses,
      totalEnrollments,
      revenueAgg,
      recentRegistrations,
      popularCourses,
    ] = await Promise.all([
      prisma.user.count({ where: { role: Role.STUDENT } }),
      prisma.user.count({ where: { role: Role.MENTOR } }),
      prisma.mentorProfile.count({ where: { approvalStatus: MentorApprovalStatus.PENDING } }),
      prisma.course.count(),
      prisma.course.count({ where: { status: CourseStatus.PUBLISHED } }),
      prisma.course.count({ where: { status: CourseStatus.PENDING_APPROVAL } }),
      prisma.enrollment.count(),
      prisma.payment.aggregate({
        where: { status: PaymentStatus.PAID },
        _sum: { amount: true },
      }),
      prisma.user.findMany({
        take: 8,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.course.findMany({
        take: 6,
        where: { status: CourseStatus.PUBLISHED },
        include: {
          category: { select: { name: true } },
          mentor: { select: { fullName: true } },
          _count: { select: { enrollments: true } },
        },
        orderBy: { enrollments: { _count: "desc" } },
      }),
    ]);

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);

    const recentEnrollments = await prisma.enrollment.findMany({
      where: { enrolledAt: { gte: sixMonthsAgo } },
      select: { enrolledAt: true },
    });

    const monthlyMap = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const label = d.toLocaleString("en-US", { month: "short", year: "2-digit" });
      monthlyMap.set(label, 0);
    }
    for (const e of recentEnrollments) {
      const label = e.enrolledAt.toLocaleString("en-US", { month: "short", year: "2-digit" });
      if (monthlyMap.has(label)) {
        monthlyMap.set(label, (monthlyMap.get(label) || 0) + 1);
      }
    }

    return sendSuccess(res, {
      metrics: {
        totalStudents,
        totalMentors,
        pendingMentors,
        totalCourses,
        publishedCourses,
        pendingCourses,
        totalEnrollments,
        totalRevenue: Number(revenueAgg._sum.amount || 0),
      },
      recentRegistrations,
      popularCourses,
      enrollmentAnalytics: Array.from(monthlyMap.entries()).map(([month, enrollments]) => ({
        month,
        enrollments,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// MENTOR MANAGEMENT
// ============================================================================

router.get("/mentors", async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20);
    const approvalStatus = req.query.approvalStatus as MentorApprovalStatus | undefined;
    const search = (req.query.search as string | undefined)?.trim();

    const where = {
      role: Role.MENTOR,
      ...(approvalStatus ? { mentorProfile: { approvalStatus } } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
              { studentCode: { contains: search, mode: "insensitive" as const } },
              { phone: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [mentors, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          avatarUrl: true,
          createdAt: true,
          mentorProfile: true,
          _count: { select: { coursesCreated: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return sendPaginated(res, mentors, { page, limit, total });
  } catch (err) {
    next(err);
  }
});

router.post("/mentors", validateBody(adminCreateMentorSchema), async (req, res, next) => {
  try {
    const existing = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (existing) {
      throw new ConflictError("An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const autoApprove = req.body.autoApprove !== false;

    const mentor = await prisma.user.create({
      data: {
        email: req.body.email,
        passwordHash,
        fullName: req.body.fullName,
        phone: req.body.phone || null,
        role: Role.MENTOR,
        status: autoApprove ? AccountStatus.ACTIVE : AccountStatus.PENDING,
        mentorProfile: {
          create: {
            headline: req.body.headline || null,
            bio: req.body.bio || null,
            expertise: req.body.expertise || [],
            experienceYears: req.body.experienceYears || 0,
            linkedinUrl: req.body.linkedinUrl || null,
            approvalStatus: autoApprove
              ? MentorApprovalStatus.APPROVED
              : MentorApprovalStatus.PENDING,
            ...(autoApprove ? { approvedAt: new Date(), approvedById: req.user!.id } : {}),
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        createdAt: true,
        mentorProfile: true,
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: "MENTOR_CREATED_BY_ADMIN",
      targetType: "User",
      targetId: mentor.id,
      metadata: { email: mentor.email, autoApprove },
      ipAddress: req.ip,
    });

    await notifyUser({
      userId: mentor.id,
      type: NotificationType.MENTOR_APPROVAL,
      title: "Mentor Account Created by AVGOVA SOLUTIONS PRIVATE LIMITED",
      body: `Your AVGOVA LMS mentor account is ready. Sign in with ${mentor.email} on the Mentor Portal.`,
      linkUrl: "/mentor/login",
      sendEmail: true,
      emailSubject: "Your AVGOVA SOLUTIONS PRIVATE LIMITED Mentor Credentials",
      ctaLabel: "Open Mentor Portal",
    });

    return sendSuccess(res, mentor, "Mentor credentials created", 201);
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/mentors/:id/approve",
  validateBody(mentorApprovalActionSchema),
  async (req, res, next) => {
    try {
      const mentorId = String(req.params.id);
      const existing = await prisma.user.findUnique({
        where: { id: mentorId },
        include: { mentorProfile: true },
      });
      if (!existing || existing.role !== Role.MENTOR) {
        throw new NotFoundError("Mentor not found");
      }

      const updated = await prisma.user.update({
        where: { id: mentorId },
        data: {
          status: AccountStatus.ACTIVE,
          mentorProfile: {
            upsert: {
              create: {
                approvalStatus: MentorApprovalStatus.APPROVED,
                approvalNotes: req.body.notes || null,
                approvedAt: new Date(),
                approvedById: req.user!.id,
              },
              update: {
                approvalStatus: MentorApprovalStatus.APPROVED,
                approvalNotes: req.body.notes || null,
                approvedAt: new Date(),
                approvedById: req.user!.id,
              },
            },
          },
        },
        select: { id: true, fullName: true, email: true, status: true, mentorProfile: true },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: "MENTOR_APPROVED",
        targetType: "User",
        targetId: mentorId,
        metadata: { notes: req.body.notes || null },
        ipAddress: req.ip,
      });

      await notifyUser({
        userId: mentorId,
        type: NotificationType.MENTOR_APPROVAL,
        title: "Mentor Application Approved",
        body: "Congratulations! Your mentor application at AVGOVA SOLUTIONS PRIVATE LIMITED has been approved. You can now build and submit courses.",
        linkUrl: "/mentor",
        sendEmail: true,
        emailSubject: "Your AVGOVA SOLUTIONS PRIVATE LIMITED Mentor Account is Approved!",
        ctaLabel: "Open Mentor Dashboard",
      });

      return sendSuccess(res, updated, "Mentor approved successfully");
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/mentors/:id/reject",
  validateBody(mentorApprovalActionSchema),
  async (req, res, next) => {
    try {
      const mentorId = String(req.params.id);
      const existing = await prisma.user.findUnique({ where: { id: mentorId } });
      if (!existing || existing.role !== Role.MENTOR) {
        throw new NotFoundError("Mentor not found");
      }

      const updated = await prisma.user.update({
        where: { id: mentorId },
        data: {
          status: AccountStatus.REJECTED,
          mentorProfile: {
            upsert: {
              create: {
                approvalStatus: MentorApprovalStatus.REJECTED,
                approvalNotes: req.body.notes || null,
              },
              update: {
                approvalStatus: MentorApprovalStatus.REJECTED,
                approvalNotes: req.body.notes || null,
              },
            },
          },
        },
        select: { id: true, fullName: true, email: true, status: true, mentorProfile: true },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: "MENTOR_REJECTED",
        targetType: "User",
        targetId: mentorId,
        metadata: { notes: req.body.notes || null },
        ipAddress: req.ip,
      });

      await notifyUser({
        userId: mentorId,
        type: NotificationType.MENTOR_APPROVAL,
        title: "Mentor Application Update",
        body: `Your mentor application was not approved at this time.${req.body.notes ? ` Notes: ${req.body.notes}` : ""}`,
        sendEmail: true,
      });

      return sendSuccess(res, updated, "Mentor application rejected");
    } catch (err) {
      next(err);
    }
  },
);

router.patch("/mentors/:id/suspend", async (req, res, next) => {
  try {
    const mentorId = String(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id: mentorId } });
    if (!existing || existing.role !== Role.MENTOR) {
      throw new NotFoundError("Mentor not found");
    }

    const updated = await prisma.user.update({
      where: { id: mentorId },
      data: {
        status: AccountStatus.SUSPENDED,
        mentorProfile: {
          update: { approvalStatus: MentorApprovalStatus.SUSPENDED },
        },
      },
      select: { id: true, fullName: true, status: true, mentorProfile: true },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: "MENTOR_SUSPENDED",
      targetType: "User",
      targetId: mentorId,
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, "Mentor suspended");
  } catch (err) {
    next(err);
  }
});

router.patch("/mentors/:id/activate", async (req, res, next) => {
  try {
    const mentorId = String(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id: mentorId } });
    if (!existing || existing.role !== Role.MENTOR) {
      throw new NotFoundError("Mentor not found");
    }

    const updated = await prisma.user.update({
      where: { id: mentorId },
      data: {
        status: AccountStatus.ACTIVE,
        mentorProfile: {
          update: { approvalStatus: MentorApprovalStatus.APPROVED },
        },
      },
      select: { id: true, fullName: true, status: true, mentorProfile: true },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      action: "MENTOR_ACTIVATED",
      targetType: "User",
      targetId: mentorId,
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, "Mentor activated");
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/mentors/:id/assign-categories",
  validateBody(assignMentorCategoriesSchema),
  async (req, res, next) => {
    try {
      const mentorId = String(req.params.id);
      const updated = await prisma.mentorProfile.update({
        where: { userId: mentorId },
        data: { assignedCategoryIds: req.body.categoryIds },
      });
      await recordAuditLog({
        actorId: req.user!.id,
        action: "MENTOR_CATEGORIES_ASSIGNED",
        targetType: "MentorProfile",
        targetId: updated.id,
        metadata: { categoryIds: req.body.categoryIds },
        ipAddress: req.ip,
      });
      return sendSuccess(res, updated, "Categories assigned to mentor");
    } catch (err) {
      next(err);
    }
  },
);

// ============================================================================
// STUDENT MANAGEMENT
// ============================================================================

router.get("/students", async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20);
    const search = (req.query.search as string | undefined)?.trim();
    const status = req.query.status as AccountStatus | undefined;

    const where = {
      role: Role.STUDENT,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
              { studentCode: { contains: search, mode: "insensitive" as const } },
              { phone: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [students, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          fullName: true,
          email: true,
          studentCode: true,
          phone: true,
          status: true,
          avatarUrl: true,
          createdAt: true,
          studentProfile: true,
          _count: { select: { enrollments: true, certificates: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return sendPaginated(res, students, { page, limit, total });
  } catch (err) {
    next(err);
  }
});

router.post("/students", validateBody(adminCreateStudentSchema), async (req, res, next) => {
  try {
    const existing = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (existing) {
      throw new ConflictError("An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(req.body.password, 12);

    const student = await prisma.user.create({
      data: {
        email: req.body.email,
        passwordHash,
        fullName: req.body.fullName,
        phone: req.body.phone || null,
        role: Role.STUDENT,
        status: AccountStatus.ACTIVE,
        studentProfile: {
          create: {
            education: req.body.education || null,
            city: req.body.city || null,
            country: req.body.country || null,
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        createdAt: true,
        studentProfile: true,
      },
    });

    const requestedCourseIds: string[] = Array.from(new Set(req.body.courseIds || []));
    let assignedCoursesCount = 0;
    if (requestedCourseIds.length > 0) {
      const validCourses = await prisma.course.findMany({
        where: { id: { in: requestedCourseIds } },
        select: { id: true, title: true },
      });
      for (const course of validCourses) {
        await prisma.enrollment.upsert({
          where: {
            studentId_courseId: { studentId: student.id, courseId: course.id },
          },
          update: { status: EnrollmentStatus.ACTIVE },
          create: {
            studentId: student.id,
            courseId: course.id,
            status: EnrollmentStatus.ACTIVE,
          },
        });
        assignedCoursesCount++;
      }
    }

    await recordAuditLog({
      actorId: req.user!.id,
      action: "STUDENT_CREATED_BY_ADMIN",
      targetType: "User",
      targetId: student.id,
      metadata: { email: student.email, assignedCoursesCount },
      ipAddress: req.ip,
    });

    await notifyUser({
      userId: student.id,
      type: NotificationType.SYSTEM,
      title: "Student Account Created by AVGOVA SOLUTIONS PRIVATE LIMITED",
      body: `Your AVGOVA LMS student account is ready${assignedCoursesCount > 0 ? ` with ${assignedCoursesCount} assigned course(s)` : ""}. Sign in with ${student.email} on the Student Portal.`,
      linkUrl: "/student/login",
      sendEmail: true,
      emailSubject: "Your AVGOVA SOLUTIONS PRIVATE LIMITED Student Credentials",
      ctaLabel: "Open Student Portal",
    });

    return sendSuccess(
      res,
      { ...student, assignedCoursesCount },
      "Student credentials created",
      201,
    );
  } catch (err) {
    next(err);
  }
});

router.post(
  "/students/:id/assign-courses",
  validateBody(adminAssignCoursesSchema),
  async (req, res, next) => {
    try {
      const studentId = String(req.params.id);
      const student = await prisma.user.findUnique({ where: { id: studentId } });
      if (!student || student.role !== Role.STUDENT) {
        throw new NotFoundError("Student not found");
      }

      const courseIds: string[] = Array.from(new Set(req.body.courseIds));
      const courses = await prisma.course.findMany({
        where: { id: { in: courseIds } },
        select: { id: true, title: true },
      });
      if (courses.length === 0) {
        throw new BadRequestError("No matching courses found to assign");
      }

      const enrollments = [];
      for (const course of courses) {
        const existing = await prisma.enrollment.findUnique({
          where: { studentId_courseId: { studentId, courseId: course.id } },
        });

        const enrollment = existing
          ? await prisma.enrollment.update({
              where: { id: existing.id },
              data: { status: EnrollmentStatus.ACTIVE },
            })
          : await prisma.enrollment.create({
              data: {
                studentId,
                courseId: course.id,
                status: EnrollmentStatus.ACTIVE,
              },
            });
        enrollments.push(enrollment);

        if (!existing || existing.status === EnrollmentStatus.CANCELLED) {
          await notifyUser({
            userId: studentId,
            type: NotificationType.ENROLLMENT,
            title: `Course Assigned: ${course.title}`,
            body: `An AVGOVA SOLUTIONS PRIVATE LIMITED administrator assigned "${course.title}" to your learning portal.`,
            linkUrl: `/student/courses/${course.id}`,
            sendEmail: true,
          });
        }
      }

      await recordAuditLog({
        actorId: req.user!.id,
        action: "STUDENT_COURSES_ASSIGNED_BY_ADMIN",
        targetType: "User",
        targetId: studentId,
        metadata: { courseIds: courses.map((c) => c.id) },
        ipAddress: req.ip,
      });

      return sendSuccess(
        res,
        { assignedCount: enrollments.length, enrollments },
        `Assigned ${enrollments.length} course(s) to ${student.fullName}`,
      );
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/users/:id/reset-password",
  validateBody(adminResetPasswordSchema),
  async (req, res, next) => {
    try {
      const userId = String(req.params.id);
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundError("User not found");
      if (user.role === Role.ADMIN) {
        throw new BadRequestError("Use account profile settings to change an admin password");
      }

      const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
      await prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      });
      await prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: "USER_PASSWORD_RESET_BY_ADMIN",
        targetType: "User",
        targetId: userId,
        ipAddress: req.ip,
      });

      return sendSuccess(res, { id: userId, reset: true }, "Password updated successfully");
    } catch (err) {
      next(err);
    }
  },
);

router.get("/students/:id", async (req, res, next) => {
  try {
    const student = await prisma.user.findUnique({
      where: { id: String(req.params.id) },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        avatarUrl: true,
        createdAt: true,
        studentProfile: true,
        enrollments: {
          include: {
            course: { select: { id: true, title: true, slug: true, courseType: true, price: true } },
          },
        },
        payments: {
          orderBy: { createdAt: "desc" },
        },
        certificates: true,
      },
    });
    if (!student) throw new NotFoundError("Student not found");
    return sendSuccess(res, student);
  } catch (err) {
    next(err);
  }
});

router.patch("/students/:id/suspend", async (req, res, next) => {
  try {
    const updated = await prisma.user.update({
      where: { id: String(req.params.id), role: Role.STUDENT },
      data: { status: AccountStatus.SUSPENDED },
      select: { id: true, fullName: true, status: true },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      action: "STUDENT_SUSPENDED",
      targetType: "User",
      targetId: String(req.params.id),
      ipAddress: req.ip,
    });
    return sendSuccess(res, updated, "Student account suspended");
  } catch (err) {
    next(err);
  }
});

router.patch("/students/:id/activate", async (req, res, next) => {
  try {
    const updated = await prisma.user.update({
      where: { id: String(req.params.id), role: Role.STUDENT },
      data: { status: AccountStatus.ACTIVE },
      select: { id: true, fullName: true, status: true },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      action: "STUDENT_ACTIVATED",
      targetType: "User",
      targetId: String(req.params.id),
      ipAddress: req.ip,
    });
    return sendSuccess(res, updated, "Student account activated");
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// COURSE APPROVAL & LIFECYCLE
// ============================================================================

router.get("/courses", async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20);
    const status = req.query.status as CourseStatus | undefined;
    const search = (req.query.search as string | undefined)?.trim();

    const where = {
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" as const } },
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
        orderBy: { updatedAt: "desc" },
        include: {
          mentor: { select: { id: true, fullName: true, email: true } },
          category: { select: { id: true, name: true } },
          _count: { select: { modules: true, enrollments: true } },
        },
      }),
      prisma.course.count({ where }),
    ]);

    return sendPaginated(res, courses, { page, limit, total });
  } catch (err) {
    next(err);
  }
});

async function transitionCourseStatus(params: {
  courseId: string;
  actorId: string;
  status: CourseStatus;
  rejectionReason?: string | null;
  action: string;
  ipAddress?: string;
}) {
  const course = await prisma.course.findUnique({ where: { id: params.courseId } });
  if (!course) throw new NotFoundError("Course not found");

  const updated = await prisma.course.update({
    where: { id: params.courseId },
    data: {
      status: params.status,
      rejectionReason: params.rejectionReason ?? null,
      ...(params.status === CourseStatus.PUBLISHED && !course.publishedAt
        ? { publishedAt: new Date() }
        : {}),
    },
  });

  await recordAuditLog({
    actorId: params.actorId,
    action: params.action,
    targetType: "Course",
    targetId: params.courseId,
    metadata: { status: params.status, rejectionReason: params.rejectionReason },
    ipAddress: params.ipAddress,
  });

  return updated;
}

router.patch("/courses/:id/approve", async (req, res, next) => {
  try {
    const course = await transitionCourseStatus({
      courseId: String(req.params.id),
      actorId: req.user!.id,
      status: CourseStatus.PUBLISHED,
      action: "COURSE_APPROVED_AND_PUBLISHED",
      ipAddress: req.ip,
    });
    await notifyUser({
      userId: course.mentorId,
      type: NotificationType.COURSE_APPROVAL,
      title: "Course Approved & Published",
      body: `Your course "${course.title}" has been approved and is now live on AVGOVA LMS.`,
      linkUrl: "/mentor/courses",
      sendEmail: true,
      emailSubject: `Course Published: ${course.title}`,
    });
    return sendSuccess(res, course, "Course approved and published");
  } catch (err) {
    next(err);
  }
});

router.patch("/courses/:id/reject", validateBody(rejectCourseSchema), async (req, res, next) => {
  try {
    const course = await transitionCourseStatus({
      courseId: String(req.params.id),
      actorId: req.user!.id,
      status: CourseStatus.REJECTED,
      rejectionReason: req.body.reason,
      action: "COURSE_REJECTED",
      ipAddress: req.ip,
    });
    await notifyUser({
      userId: course.mentorId,
      type: NotificationType.COURSE_APPROVAL,
      title: "Course Submission Needs Revision",
      body: `Your course "${course.title}" was returned with feedback: ${req.body.reason}`,
      linkUrl: "/mentor/courses",
      sendEmail: true,
    });
    return sendSuccess(res, course, "Course rejected with feedback");
  } catch (err) {
    next(err);
  }
});

router.patch("/courses/:id/publish", async (req, res, next) => {
  try {
    const course = await transitionCourseStatus({
      courseId: String(req.params.id),
      actorId: req.user!.id,
      status: CourseStatus.PUBLISHED,
      action: "COURSE_PUBLISHED",
      ipAddress: req.ip,
    });
    return sendSuccess(res, course, "Course published");
  } catch (err) {
    next(err);
  }
});

router.patch("/courses/:id/unpublish", async (req, res, next) => {
  try {
    const course = await transitionCourseStatus({
      courseId: String(req.params.id),
      actorId: req.user!.id,
      status: CourseStatus.DRAFT,
      action: "COURSE_UNPUBLISHED",
      ipAddress: req.ip,
    });
    return sendSuccess(res, course, "Course unpublished to draft");
  } catch (err) {
    next(err);
  }
});

router.patch("/courses/:id/archive", async (req, res, next) => {
  try {
    const course = await transitionCourseStatus({
      courseId: String(req.params.id),
      actorId: req.user!.id,
      status: CourseStatus.ARCHIVED,
      action: "COURSE_ARCHIVED",
      ipAddress: req.ip,
    });
    return sendSuccess(res, course, "Course archived");
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// PAYMENTS, LIVE CLASSES, CERTIFICATES, AUDIT & SETTINGS
// ============================================================================

router.get("/payments", async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 20);
    const status = req.query.status as PaymentStatus | undefined;

    const where = status ? { status } : {};
    const [payments, total, revenueAgg] = await Promise.all([
      prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          student: { select: { id: true, fullName: true, email: true } },
          course: { select: { id: true, title: true } },
        },
      }),
      prisma.payment.count({ where }),
      prisma.payment.aggregate({
        where: { status: PaymentStatus.PAID },
        _sum: { amount: true },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: payments,
      summary: { totalPaidRevenue: Number(revenueAgg._sum.amount || 0) },
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/payments/:id/refund", async (req, res, next) => {
  try {
    const payment = await prisma.payment.findUnique({ where: { id: String(req.params.id) } });
    if (!payment) throw new NotFoundError("Payment record not found");
    if (payment.status !== PaymentStatus.PAID || !payment.razorpayPaymentId) {
      throw new BadRequestError("Only completed Razorpay payments can be refunded");
    }

    if (!isRazorpayConfigured()) {
      throw new BadRequestError("Razorpay credentials are required to process live refunds");
    }

    await issueRazorpayRefund(payment.razorpayPaymentId, Number(payment.amount));

    const updated = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.REFUNDED,
        refundAmount: payment.amount,
        refundedAt: new Date(),
      },
    });

    if (payment.enrollmentId) {
      await prisma.enrollment.update({
        where: { id: payment.enrollmentId },
        data: { status: "CANCELLED" },
      });
    }

    await recordAuditLog({
      actorId: req.user!.id,
      action: "PAYMENT_REFUNDED",
      targetType: "Payment",
      targetId: payment.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, "Payment refunded");
  } catch (err) {
    next(err);
  }
});

router.get("/live-classes", async (_req, res, next) => {
  try {
    const classes = await prisma.liveClass.findMany({
      orderBy: { scheduledAt: "desc" },
      take: 50,
      include: {
        course: { select: { id: true, title: true } },
        mentor: { select: { id: true, fullName: true, email: true } },
      },
    });
    return sendSuccess(res, classes);
  } catch (err) {
    next(err);
  }
});

router.get("/certificates", async (_req, res, next) => {
  try {
    const certs = await prisma.certificate.findMany({
      orderBy: { issuedAt: "desc" },
      take: 100,
    });
    return sendSuccess(res, certs);
  } catch (err) {
    next(err);
  }
});

router.get("/audit-logs", async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        actor: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });
    return sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
});

router.get("/inquiries", async (_req, res, next) => {
  try {
    const inquiries = await prisma.contactInquiry.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return sendSuccess(res, inquiries);
  } catch (err) {
    next(err);
  }
});

router.patch("/inquiries/:id/resolve", async (req, res, next) => {
  try {
    const updated = await prisma.contactInquiry.update({
      where: { id: String(req.params.id) },
      data: { isResolved: true },
    });
    return sendSuccess(res, updated, "Inquiry marked resolved");
  } catch (err) {
    next(err);
  }
});

router.get("/settings", async (_req, res, next) => {
  try {
    const settings = await prisma.platformSetting.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    });
    return sendSuccess(res, settings);
  } catch (err) {
    next(err);
  }
});

router.patch("/settings", validateBody(platformSettingsSchema), async (req, res, next) => {
  try {
    const updated = await prisma.platformSetting.upsert({
      where: { id: "default" },
      update: req.body,
      create: { id: "default", ...req.body },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      action: "PLATFORM_SETTINGS_UPDATED",
      targetType: "PlatformSetting",
      targetId: "default",
      metadata: req.body,
      ipAddress: req.ip,
    });
    return sendSuccess(res, updated, "Platform settings updated");
  } catch (err) {
    next(err);
  }
});

export default router;
