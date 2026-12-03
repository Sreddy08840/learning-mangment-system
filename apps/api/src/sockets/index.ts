import { Server as HttpServer } from "node:http";
import { Server as SocketServer } from "socket.io";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { registerChatEmitter } from "../modules/chat/chat.routes";
import { registerNotificationEmitter } from "../services/notification.service";
import { verifyAccessToken } from "../utils/jwt";

export function initializeSocketServer(httpServer: HttpServer): SocketServer {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        socket.handshake.headers.authorization?.replace("Bearer ", "");
      if (!token) {
        return next(new Error("Authentication token required"));
      }
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      next();
    } catch {
      next(new Error("Invalid authentication token"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId as string;
    socket.join(`user:${userId}`);

    socket.on("conversation:join", async (conversationId: string) => {
      if (!conversationId) return;
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { id: true, studentId: true, mentorId: true },
      });
      if (
        conversation &&
        (conversation.studentId === userId || conversation.mentorId === userId)
      ) {
        socket.join(`conversation:${conversationId}`);
      }
    });

    socket.on("conversation:leave", (conversationId: string) => {
      if (conversationId) {
        socket.leave(`conversation:${conversationId}`);
      }
    });
  });

  registerNotificationEmitter((userId, event, payload) => {
    io.to(`user:${userId}`).emit(event, payload);
  });

  registerChatEmitter((conversationId, event, payload) => {
    io.to(`conversation:${conversationId}`).emit(event, payload);
  });

  return io;
}
