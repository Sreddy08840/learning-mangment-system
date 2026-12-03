import { Router } from "express";
import { EnrollmentStatus, Role } from "@prisma/client";
import { quizAttemptSchema, quizSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, requireApprovedMentor, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.use(authenticate);

router.post("/", requireApprovedMentor, validateBody(quizSchema), async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({ where: { id: req.body.courseId } });
    if (!course) throw new NotFoundError("Course not found");
    if (course.mentorId !== req.user!.id) {
      throw new ForbiddenError("You can only create quizzes for your own courses");
    }

    const quiz = await prisma.quiz.create({
      data: {
        courseId: course.id,
        mentorId: req.user!.id,
        title: req.body.title,
        description: req.body.description || null,
        durationMinutes: req.body.durationMinutes,
        passingPercentage: req.body.passingPercentage,
        isPublished: req.body.isPublished,
        questions: {
          create: req.body.questions.map((q: any, idx: number) => ({
            prompt: q.prompt,
            options: q.options,
            correctOptionId: q.correctOptionId,
            explanation: q.explanation || null,
            points: q.points || 1,
            orderIndex: idx,
          })),
        },
      },
      include: {
        questions: { orderBy: { orderIndex: "asc" } },
        course: { select: { id: true, title: true } },
      },
    });

    return sendSuccess(res, quiz, "Quiz created", 201);
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const courseId = req.query.courseId as string | undefined;

    if (req.user!.role === Role.MENTOR) {
      const quizzes = await prisma.quiz.findMany({
        where: { mentorId: req.user!.id, ...(courseId ? { courseId } : {}) },
        orderBy: { createdAt: "desc" },
        include: {
          course: { select: { id: true, title: true } },
          _count: { select: { questions: true, attempts: true } },
        },
      });
      return sendSuccess(res, quizzes);
    }

    if (req.user!.role === Role.ADMIN) {
      const quizzes = await prisma.quiz.findMany({
        where: courseId ? { courseId } : {},
        orderBy: { createdAt: "desc" },
        include: {
          course: { select: { id: true, title: true } },
          _count: { select: { questions: true, attempts: true } },
        },
      });
      return sendSuccess(res, quizzes);
    }

    // Student sees published quizzes for enrolled courses
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: req.user!.id, status: { not: EnrollmentStatus.CANCELLED } },
      select: { courseId: true },
    });
    const enrolledIds = enrollments.map((e) => e.courseId);

    const quizzes = await prisma.quiz.findMany({
      where: {
        isPublished: true,
        courseId: courseId
          ? enrolledIds.includes(courseId)
            ? courseId
            : "__none__"
          : { in: enrolledIds },
      },
      orderBy: { createdAt: "desc" },
      include: {
        course: { select: { id: true, title: true } },
        _count: { select: { questions: true } },
        attempts: {
          where: { studentId: req.user!.id },
          orderBy: { submittedAt: "desc" },
        },
      },
    });

    return sendSuccess(res, quizzes);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const quiz = await prisma.quiz.findUnique({
      where: { id: String(req.params.id) },
      include: {
        course: { select: { id: true, title: true, mentorId: true } },
        questions: { orderBy: { orderIndex: "asc" } },
      },
    });
    if (!quiz) throw new NotFoundError("Quiz not found");

    const isOwnerOrAdmin =
      req.user!.role === Role.ADMIN ||
      (req.user!.role === Role.MENTOR && quiz.mentorId === req.user!.id);

    if (!isOwnerOrAdmin) {
      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId: req.user!.id, courseId: quiz.courseId },
        },
      });
      if (!enrollment || enrollment.status === EnrollmentStatus.CANCELLED || !quiz.isPublished) {
        throw new ForbiddenError("You are not enrolled in this course");
      }

      // Strip correct answers when serving quiz to student
      return sendSuccess(res, {
        ...quiz,
        questions: quiz.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options,
          points: q.points,
          orderIndex: q.orderIndex,
        })),
      });
    }

    return sendSuccess(res, quiz);
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:id/attempts",
  requireRole(Role.STUDENT),
  validateBody(quizAttemptSchema),
  async (req, res, next) => {
    try {
      const quiz = await prisma.quiz.findUnique({
        where: { id: String(req.params.id) },
        include: { questions: { orderBy: { orderIndex: "asc" } } },
      });
      if (!quiz || !quiz.isPublished) throw new NotFoundError("Quiz not found");

      const enrollment = await prisma.enrollment.findUnique({
        where: {
          studentId_courseId: { studentId: req.user!.id, courseId: quiz.courseId },
        },
      });
      if (!enrollment || enrollment.status === EnrollmentStatus.CANCELLED) {
        throw new ForbiddenError("You must be enrolled in this course to attempt this quiz");
      }
      if (quiz.questions.length === 0) {
        throw new BadRequestError("Quiz has no questions");
      }

      const answers: Record<string, string> = req.body.answers || {};
      let earnedPoints = 0;
      let totalPoints = 0;
      let correctCount = 0;

      const breakdown = quiz.questions.map((q) => {
        totalPoints += q.points;
        const selectedOptionId = answers[q.id] || null;
        const isCorrect = selectedOptionId === q.correctOptionId;
        if (isCorrect) {
          earnedPoints += q.points;
          correctCount += 1;
        }
        return {
          questionId: q.id,
          prompt: q.prompt,
          selectedOptionId,
          correctOptionId: q.correctOptionId,
          isCorrect,
          explanation: q.explanation,
        };
      });

      const scorePercentage =
        totalPoints > 0 ? Number(((earnedPoints / totalPoints) * 100).toFixed(2)) : 0;
      const passed = scorePercentage >= quiz.passingPercentage;

      const attempt = await prisma.quizAttempt.create({
        data: {
          quizId: quiz.id,
          studentId: req.user!.id,
          answers,
          scorePercentage,
          correctCount,
          totalQuestions: quiz.questions.length,
          passed,
        },
      });

      return sendSuccess(
        res,
        {
          attempt,
          scorePercentage,
          passed,
          passingPercentage: quiz.passingPercentage,
          correctCount,
          totalQuestions: quiz.questions.length,
          breakdown,
        },
        passed ? "Quiz passed!" : "Quiz submitted",
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

router.get("/:id/results", async (req, res, next) => {
  try {
    const quiz = await prisma.quiz.findUnique({ where: { id: String(req.params.id) } });
    if (!quiz) throw new NotFoundError("Quiz not found");

    if (req.user!.role === Role.STUDENT) {
      const attempts = await prisma.quizAttempt.findMany({
        where: { quizId: quiz.id, studentId: req.user!.id },
        orderBy: { submittedAt: "desc" },
      });
      return sendSuccess(res, attempts);
    }

    if (req.user!.role === Role.MENTOR && quiz.mentorId !== req.user!.id) {
      throw new ForbiddenError("Not quiz owner");
    }

    const attempts = await prisma.quizAttempt.findMany({
      where: { quizId: quiz.id },
      orderBy: { submittedAt: "desc" },
      include: {
        student: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
      },
    });
    return sendSuccess(res, attempts);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireApprovedMentor, async (req, res, next) => {
  try {
    const quiz = await prisma.quiz.findUnique({ where: { id: String(req.params.id) } });
    if (!quiz) throw new NotFoundError("Quiz not found");
    if (quiz.mentorId !== req.user!.id) throw new ForbiddenError("Not quiz owner");

    await prisma.quiz.delete({ where: { id: quiz.id } });
    return sendSuccess(res, { deleted: true }, "Quiz deleted");
  } catch (err) {
    next(err);
  }
});

export default router;
