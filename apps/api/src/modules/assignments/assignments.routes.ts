import { Router } from "express";
import { EnrollmentStatus, NotificationType, Role } from "@prisma/client";
import { assignmentSchema, gradeSubmissionSchema, submissionSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, requireApprovedMentor, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { notifyUser } from "../../services/notification.service";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();
export const submissionsRouter = Router();

router.use(authenticate);
submissionsRouter.use(authenticate);

router.post("/", requireApprovedMentor, validateBody(assignmentSchema), async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({ where: { id: req.body.courseId } });
    if (!course) throw new NotFoundError("Course not found");
    if (course.mentorId !== req.user!.id) {
      throw new ForbiddenError("You can only create assignments for your own courses");
    }

    const assignment = await prisma.assignment.create({
      data: {
        courseId: course.id,
        mentorId: req.user!.id,
        title: req.body.title,
        instructions: req.body.instructions,
        referenceFileUrl: req.body.referenceFileUrl || null,
        maxMarks: req.body.maxMarks,
        dueDate: new Date(req.body.dueDate),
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
          type: NotificationType.ASSIGNMENT,
          title: `New Assignment: ${assignment.title}`,
          body: `Due on ${assignment.dueDate.toISOString().slice(0, 10)} in "${course.title}".`,
          linkUrl: "/student/assignments",
        }),
      ),
    );

    return sendSuccess(res, assignment, "Assignment created", 201);
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const courseId = req.query.courseId as string | undefined;

    if (req.user!.role === Role.MENTOR) {
      const assignments = await prisma.assignment.findMany({
        where: { mentorId: req.user!.id, ...(courseId ? { courseId } : {}) },
        orderBy: { dueDate: "asc" },
        include: {
          course: { select: { id: true, title: true } },
          _count: { select: { submissions: true } },
        },
      });
      return sendSuccess(res, assignments);
    }

    if (req.user!.role === Role.ADMIN) {
      const assignments = await prisma.assignment.findMany({
        where: courseId ? { courseId } : {},
        orderBy: { dueDate: "asc" },
        include: {
          course: { select: { id: true, title: true } },
          mentor: { select: { id: true, fullName: true } },
          _count: { select: { submissions: true } },
        },
      });
      return sendSuccess(res, assignments);
    }

    // Student
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: req.user!.id, status: { not: EnrollmentStatus.CANCELLED } },
      select: { courseId: true },
    });
    const enrolledIds = enrollments.map((e) => e.courseId);

    const assignments = await prisma.assignment.findMany({
      where: {
        courseId: courseId
          ? enrolledIds.includes(courseId)
            ? courseId
            : "__none__"
          : { in: enrolledIds },
      },
      orderBy: { dueDate: "asc" },
      include: {
        course: { select: { id: true, title: true } },
        submissions: {
          where: { studentId: req.user!.id },
        },
      },
    });
    return sendSuccess(res, assignments);
  } catch (err) {
    next(err);
  }
});

router.get("/:id/submissions", async (req, res, next) => {
  try {
    const assignment = await prisma.assignment.findUnique({ where: { id: String(req.params.id) } });
    if (!assignment) throw new NotFoundError("Assignment not found");

    if (req.user!.role === Role.STUDENT) {
      // Student can ONLY inspect their own submission, never another student's
      const own = await prisma.submission.findUnique({
        where: {
          assignmentId_studentId: { assignmentId: assignment.id, studentId: req.user!.id },
        },
      });
      return sendSuccess(res, own ? [own] : []);
    }

    if (req.user!.role === Role.MENTOR && assignment.mentorId !== req.user!.id) {
      throw new ForbiddenError("You can only view submissions for your own assignments");
    }

    const submissions = await prisma.submission.findMany({
      where: { assignmentId: assignment.id },
      orderBy: { submittedAt: "desc" },
      include: {
        student: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
      },
    });
    return sendSuccess(res, submissions);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireApprovedMentor, async (req, res, next) => {
  try {
    const assignment = await prisma.assignment.findUnique({ where: { id: String(req.params.id) } });
    if (!assignment) throw new NotFoundError("Assignment not found");
    if (assignment.mentorId !== req.user!.id) throw new ForbiddenError("Not assignment owner");

    await prisma.assignment.delete({ where: { id: assignment.id } });
    return sendSuccess(res, { deleted: true }, "Assignment deleted");
  } catch (err) {
    next(err);
  }
});

// Submissions endpoints (mounted at /api/submissions)
submissionsRouter.post(
  "/",
  requireRole(Role.STUDENT),
  validateBody(submissionSchema),
  async (req, res, next) => {
    try {
      const assignment = await prisma.assignment.findUnique({
        where: { id: req.body.assignmentId },
        include: { course: { select: { id: true, title: true } } },
      });
      if (!assignment) throw new NotFoundError("Assignment not found");

      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId: req.user!.id, courseId: assignment.courseId },
        },
      });
      if (!enrollment || enrollment.status === EnrollmentStatus.CANCELLED) {
        throw new ForbiddenError("You must be enrolled in this course to submit assignments");
      }

      if (!req.body.contentText && !req.body.fileUrl) {
        throw new BadRequestError("Provide either submission text or a file upload URL");
      }

      const submission = await prisma.submission.upsert({
        where: {
          assignmentId_studentId: { assignmentId: assignment.id, studentId: req.user!.id },
        },
        update: {
          contentText: req.body.contentText || null,
          fileUrl: req.body.fileUrl || null,
          fileName: req.body.fileName || null,
          status: "SUBMITTED",
          submittedAt: new Date(),
        },
        create: {
          assignmentId: assignment.id,
          studentId: req.user!.id,
          contentText: req.body.contentText || null,
          fileUrl: req.body.fileUrl || null,
          fileName: req.body.fileName || null,
        },
      });

      await notifyUser({
        userId: assignment.mentorId,
        type: NotificationType.ASSIGNMENT,
        title: `Assignment Submitted: ${assignment.title}`,
        body: `${req.user!.fullName} submitted an assignment for "${assignment.course.title}".`,
        linkUrl: "/mentor/assignments",
      });

      return sendSuccess(res, submission, "Assignment submitted", 201);
    } catch (err) {
      next(err);
    }
  },
);

submissionsRouter.patch(
  "/:id/grade",
  requireApprovedMentor,
  validateBody(gradeSubmissionSchema),
  async (req, res, next) => {
    try {
      const submission = await prisma.submission.findUnique({
        where: { id: String(req.params.id) },
        include: { assignment: { include: { course: { select: { title: true } } } } },
      });
      if (!submission) throw new NotFoundError("Submission not found");
      if (submission.assignment.mentorId !== req.user!.id) {
        throw new ForbiddenError("You can only evaluate submissions for your own assignments");
      }
      if (req.body.marksAwarded > submission.assignment.maxMarks) {
        throw new BadRequestError(`Marks cannot exceed maximum marks (${submission.assignment.maxMarks})`);
      }

      const graded = await prisma.submission.update({
        where: { id: submission.id },
        data: {
          marksAwarded: req.body.marksAwarded,
          feedback: req.body.feedback || null,
          status: req.body.status,
          gradedById: req.user!.id,
          gradedAt: new Date(),
        },
      });

      await notifyUser({
        userId: submission.studentId,
        type: NotificationType.ASSIGNMENT,
        title: `Assignment Evaluated: ${submission.assignment.title}`,
        body: `Score: ${req.body.marksAwarded}/${submission.assignment.maxMarks}.${req.body.feedback ? ` Feedback: ${req.body.feedback}` : ""}`,
        linkUrl: "/student/assignments",
        sendEmail: true,
      });

      return sendSuccess(res, graded, "Submission evaluated");
    } catch (err) {
      next(err);
    }
  },
);

export default router;
