import { Router } from "express";
import { EnrollmentStatus, NotificationType, Role } from "@prisma/client";
import { createConversationSchema, sendMessageSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { notifyUser } from "../../services/notification.service";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();
export const messagesRouter = Router();

router.use(authenticate);
messagesRouter.use(authenticate);

let emitConversationEvent:
  | ((conversationId: string, event: string, payload: unknown) => void)
  | null = null;

export function registerChatEmitter(
  emitter: (conversationId: string, event: string, payload: unknown) => void,
) {
  emitConversationEvent = emitter;
}

router.get("/", async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const conversations = await prisma.conversation.findMany({
      where: {
        OR: [{ studentId: userId }, { mentorId: userId }],
      },
      orderBy: [{ lastMessageAt: "desc" }, { updatedAt: "desc" }],
      include: {
        student: { select: { id: true, fullName: true, avatarUrl: true, email: true } },
        mentor: { select: { id: true, fullName: true, avatarUrl: true, email: true } },
        course: { select: { id: true, title: true } },
        messages: {
          take: 1,
          orderBy: { createdAt: "desc" },
        },
        _count: {
          select: {
            messages: {
              where: {
                isRead: false,
                senderId: { not: userId },
              },
            },
          },
        },
      },
    });
    return sendSuccess(res, conversations);
  } catch (err) {
    next(err);
  }
});

router.post("/", validateBody(createConversationSchema), async (req, res, next) => {
  try {
    let studentId = req.user!.id;
    let mentorId = req.body.mentorId as string | undefined;

    if (req.user!.role === Role.MENTOR) {
      mentorId = req.user!.id;
      studentId = req.body.studentId || "";
      if (!studentId) {
        throw new BadRequestError("studentId is required when mentor starts a conversation");
      }
    } else if (req.user!.role === Role.STUDENT) {
      if (!mentorId) {
        throw new BadRequestError("mentorId is required");
      }
    } else {
      throw new ForbiddenError("Only students and mentors can participate in course chats");
    }

    // Verify that the student is enrolled in at least one course taught by this mentor
    const validEnrollment = await prisma.enrollment.findFirst({
      where: {
        studentId,
        status: { not: EnrollmentStatus.CANCELLED },
        course: {
          mentorId,
          ...(req.body.courseId ? { id: req.body.courseId } : {}),
        },
      },
      select: { courseId: true },
    });

    if (!validEnrollment) {
      throw new ForbiddenError(
        "Chat is only available between a student and an assigned mentor of an enrolled course",
      );
    }

    const conversation = await prisma.conversation.upsert({
      where: {
        studentId_mentorId: { studentId, mentorId },
      },
      update: {
        ...(req.body.courseId ? { courseId: req.body.courseId } : {}),
      },
      create: {
        studentId,
        mentorId,
        courseId: req.body.courseId || validEnrollment.courseId,
      },
      include: {
        student: { select: { id: true, fullName: true, avatarUrl: true } },
        mentor: { select: { id: true, fullName: true, avatarUrl: true } },
        course: { select: { id: true, title: true } },
      },
    });

    return sendSuccess(res, conversation, "Conversation ready", 201);
  } catch (err) {
    next(err);
  }
});

router.get("/:id/messages", async (req, res, next) => {
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!conversation) throw new NotFoundError("Conversation not found");
    if (
      conversation.studentId !== req.user!.id &&
      conversation.mentorId !== req.user!.id &&
      req.user!.role !== Role.ADMIN
    ) {
      throw new ForbiddenError("You are not a participant in this conversation");
    }

    const messages = await prisma.message.findMany({
      where: { conversationId: conversation.id },
      orderBy: { createdAt: "asc" },
      include: {
        sender: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
      },
    });

    return sendSuccess(res, messages);
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/read", async (req, res, next) => {
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!conversation) throw new NotFoundError("Conversation not found");
    if (conversation.studentId !== req.user!.id && conversation.mentorId !== req.user!.id) {
      throw new ForbiddenError("You are not a participant in this conversation");
    }

    const result = await prisma.message.updateMany({
      where: {
        conversationId: conversation.id,
        senderId: { not: req.user!.id },
        isRead: false,
      },
      data: { isRead: true, readAt: new Date() },
    });

    if (emitConversationEvent && result.count > 0) {
      emitConversationEvent(conversation.id, "message:read", {
        conversationId: conversation.id,
        readBy: req.user!.id,
      });
    }

    return sendSuccess(res, { markedRead: result.count });
  } catch (err) {
    next(err);
  }
});

messagesRouter.post("/", validateBody(sendMessageSchema), async (req, res, next) => {
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id: req.body.conversationId },
    });
    if (!conversation) throw new NotFoundError("Conversation not found");

    if (conversation.studentId !== req.user!.id && conversation.mentorId !== req.user!.id) {
      throw new ForbiddenError("You are not authorized to send messages in this conversation");
    }

    const message = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: req.user!.id,
        content: req.body.content,
        attachmentUrl: req.body.attachmentUrl || null,
      },
      include: {
        sender: { select: { id: true, fullName: true, avatarUrl: true, role: true } },
      },
    });

    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date() },
    });

    if (emitConversationEvent) {
      emitConversationEvent(conversation.id, "message:new", message);
    }

    const recipientId =
      conversation.studentId === req.user!.id ? conversation.mentorId : conversation.studentId;
    const recipientRolePath =
      conversation.studentId === req.user!.id ? "/mentor/chat" : "/student/chat";

    await notifyUser({
      userId: recipientId,
      type: NotificationType.CHAT_MESSAGE,
      title: `New message from ${req.user!.fullName}`,
      body: req.body.content.slice(0, 140),
      linkUrl: recipientRolePath,
    });

    return sendSuccess(res, message, "Message sent", 201);
  } catch (err) {
    next(err);
  }
});

export default router;
