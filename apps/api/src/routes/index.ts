import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes";
import usersRoutes from "../modules/auth/users.routes";
import adminRoutes from "../modules/admin/admin.routes";
import categoriesRoutes from "../modules/categories/categories.routes";
import mentorsRoutes from "../modules/mentors/mentors.routes";
import coursesRoutes, { lessonsRouter, modulesRouter } from "../modules/courses/courses.routes";
import uploadsRoutes from "../modules/uploads/uploads.routes";
import enrollmentsRoutes from "../modules/enrollments/enrollments.routes";
import paymentsRoutes from "../modules/payments/payments.routes";
import learningRoutes from "../modules/learning/learning.routes";
import liveClassesRoutes from "../modules/live-classes/liveClasses.routes";
import assignmentsRoutes, { submissionsRouter } from "../modules/assignments/assignments.routes";
import quizzesRoutes from "../modules/quizzes/quizzes.routes";
import chatRoutes, { messagesRouter } from "../modules/chat/chat.routes";
import certificatesRoutes from "../modules/certificates/certificates.routes";
import notificationsRoutes from "../modules/notifications/notifications.routes";
import contactRoutes from "../modules/contact/contact.routes";
import reviewRoutes from "../modules/reviews/reviews.routes";
import registrationsRoutes from "../modules/registrations/registrations.routes";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({
    success: true,
    service: "AVGOVA LMS API",
    institution: "AVGOVA SOLUTIONS PRIVATE LIMITED",
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/admin", adminRoutes);
router.use("/categories", categoriesRoutes);
router.use("/mentors", mentorsRoutes);
router.use("/courses", coursesRoutes);
router.use("/modules", modulesRouter);
router.use("/lessons", lessonsRouter);
router.use("/uploads", uploadsRoutes);
router.use("/enrollments", enrollmentsRoutes);
router.use("/payments", paymentsRoutes);
router.use("/learning", learningRoutes);
router.use("/live-classes", liveClassesRoutes);
router.use("/assignments", assignmentsRoutes);
router.use("/submissions", submissionsRouter);
router.use("/quizzes", quizzesRoutes);
router.use("/conversations", chatRoutes);
router.use("/messages", messagesRouter);
router.use("/certificates", certificatesRoutes);
router.use("/notifications", notificationsRoutes);
router.use("/contact", contactRoutes);
router.use("/reviews", reviewRoutes);
router.use("/registrations", registrationsRoutes);

export default router;
