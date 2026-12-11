import { NextFunction, Request, Response } from "express";
import { AccountStatus, MentorApprovalStatus, Role } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ForbiddenError, UnauthorizedError } from "../utils/errors";
import { verifyAccessToken } from "../utils/jwt";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: AccountStatus;
  mentorApprovalStatus?: MentorApprovalStatus | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  if (req.headers["x-portal-auth"] === "bearer") {
    return null;
  }
  if (req.cookies?.avigenx_access_token) {
    return String(req.cookies.avigenx_access_token);
  }
  return null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new UnauthorizedError("Access token missing");
    }

    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        mentorProfile: { select: { approvalStatus: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedError("User account no longer exists");
    }
    if (user.status === AccountStatus.SUSPENDED) {
      throw new ForbiddenError("Your AVGOVA LMS account has been suspended");
    }
    if (user.status === AccountStatus.REJECTED) {
      throw new ForbiddenError("Your AVGOVA LMS application was rejected");
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
      mentorApprovalStatus: user.mentorProfile?.approvalStatus ?? null,
    };

    next();
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
      next(err);
    } else {
      next(new UnauthorizedError("Invalid or expired access token"));
    }
  }
}

export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }
  try {
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        mentorProfile: { select: { approvalStatus: true } },
      },
    });
    if (user && user.status === AccountStatus.ACTIVE) {
      req.user = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        status: user.status,
        mentorApprovalStatus: user.mentorProfile?.approvalStatus ?? null,
      };
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError());
    }
    if (!roles.includes(req.user.role)) {
      return next(new ForbiddenError(`Requires role: ${roles.join(" or ")}`));
    }
    next();
  };
}

export function requireApprovedMentor(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new UnauthorizedError());
  }
  if (req.user.role !== Role.MENTOR) {
    return next(new ForbiddenError("Mentor access required"));
  }
  if (
    req.user.status !== AccountStatus.ACTIVE ||
    req.user.mentorApprovalStatus !== MentorApprovalStatus.APPROVED
  ) {
    return next(
      new ForbiddenError(
        "Your mentor account must be approved by an AVGOVA SOLUTIONS PRIVATE LIMITED administrator before performing this action",
      ),
    );
  }
  next();
}
