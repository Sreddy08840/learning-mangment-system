import { Router } from "express";
import bcrypt from "bcryptjs";
import { AccountStatus, MentorApprovalStatus, Role } from "@prisma/client";
import { loginSchema, refreshSchema, registerSchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { env } from "../../config/env";
import { validateBody } from "../../middleware/validate";
import { authRateLimiter } from "../../middleware/rateLimit";
import { ConflictError, ForbiddenError, UnauthorizedError } from "../../utils/errors";
import {
  generateRandomId,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../utils/jwt";
import { sendSuccess } from "../../utils/response";

const router = Router();

function setAuthCookies(res: any, accessToken: string, refreshToken: string) {
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.isProduction,
    path: "/",
  };
  res.cookie("avigenx_access_token", accessToken, {
    ...cookieOpts,
    maxAge: 15 * 60 * 1000,
  });
  res.cookie("avigenx_refresh_token", refreshToken, {
    ...cookieOpts,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: any) {
  res.clearCookie("avigenx_access_token", { path: "/" });
  res.clearCookie("avigenx_refresh_token", { path: "/" });
}

async function issueSessionTokens(params: {
  user: { id: string; email: string; role: Role };
  familyId?: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const familyId = params.familyId || generateRandomId();
  const jti = generateRandomId();

  const accessToken = signAccessToken({
    sub: params.user.id,
    email: params.user.email,
    role: params.user.role,
  });

  const refreshToken = signRefreshToken({
    sub: params.user.id,
    familyId,
    jti,
  });

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const record = await prisma.refreshToken.create({
    data: {
      userId: params.user.id,
      tokenHash: hashToken(refreshToken),
      familyId,
      expiresAt,
      userAgent: params.userAgent,
      ipAddress: params.ipAddress,
    },
  });

  return { accessToken, refreshToken, tokenRecordId: record.id };
}

router.post("/register", authRateLimiter, validateBody(registerSchema), async (req, res, next) => {
  try {
    const body = req.body;
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw new ConflictError("An account with this email already exists");
    }

    if (body.role === "MENTOR") {
      const settings = await prisma.platformSetting.findUnique({ where: { id: "default" } });
      if (settings && !settings.allowMentorSignup) {
        throw new ForbiddenError("Mentor registration is currently closed by Avigenx Solutions");
      }
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const isMentor = body.role === "MENTOR";

    const user = await prisma.user.create({
      data: {
        email: body.email,
        passwordHash,
        fullName: body.fullName,
        phone: body.phone || null,
        role: isMentor ? Role.MENTOR : Role.STUDENT,
        status: isMentor ? AccountStatus.PENDING : AccountStatus.ACTIVE,
        ...(isMentor
          ? {
              mentorProfile: {
                create: {
                  headline: body.headline || null,
                  bio: body.bio || null,
                  expertise: body.expertise || [],
                  experienceYears: body.experienceYears || 0,
                  linkedinUrl: body.linkedinUrl || null,
                  approvalStatus: MentorApprovalStatus.PENDING,
                },
              },
            }
          : {
              studentProfile: {
                create: {},
              },
            }),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        avatarUrl: true,
        mentorProfile: { select: { approvalStatus: true } },
      },
    });

    const { accessToken, refreshToken } = await issueSessionTokens({
      user,
      userAgent: req.headers["user-agent"],
      ipAddress: req.ip,
    });

    setAuthCookies(res, accessToken, refreshToken);

    return sendSuccess(
      res,
      {
        user: {
          ...user,
          mentorApprovalStatus: user.mentorProfile?.approvalStatus ?? null,
        },
        accessToken,
        refreshToken,
      },
      isMentor
        ? "Mentor application submitted. An Avigenx administrator will review your profile."
        : "Welcome to Avigenx Solutions LMS!",
      201,
    );
  } catch (err) {
    next(err);
  }
});

router.post("/login", authRateLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        mentorProfile: { select: { approvalStatus: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedError("Invalid email or password");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError("Invalid email or password");
    }

    if (user.status === AccountStatus.SUSPENDED) {
      throw new ForbiddenError("Your account has been suspended. Contact support@avigenxsolutions.com");
    }
    if (user.status === AccountStatus.REJECTED) {
      throw new ForbiddenError("Your account application was not approved.");
    }

    const { accessToken, refreshToken } = await issueSessionTokens({
      user,
      userAgent: req.headers["user-agent"],
      ipAddress: req.ip,
    });

    setAuthCookies(res, accessToken, refreshToken);

    return sendSuccess(
      res,
      {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          status: user.status,
          avatarUrl: user.avatarUrl,
          mentorApprovalStatus: user.mentorProfile?.approvalStatus ?? null,
        },
        accessToken,
        refreshToken,
      },
      "Signed in successfully",
    );
  } catch (err) {
    next(err);
  }
});

router.post("/refresh", validateBody(refreshSchema), async (req, res, next) => {
  try {
    const rawRefresh = req.body.refreshToken || req.cookies?.avigenx_refresh_token;
    if (!rawRefresh) {
      throw new UnauthorizedError("Refresh token missing");
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(rawRefresh);
    } catch {
      throw new UnauthorizedError("Invalid or expired refresh token");
    }

    const tokenHash = hashToken(rawRefresh);
    const existing = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            status: true,
            avatarUrl: true,
            mentorProfile: { select: { approvalStatus: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new UnauthorizedError("Refresh token not recognized");
    }

    // Reuse detection: revoke entire token family if already revoked
    if (existing.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      clearAuthCookies(res);
      throw new UnauthorizedError("Refresh token reuse detected; all sessions in family revoked");
    }

    if (existing.expiresAt < new Date()) {
      throw new UnauthorizedError("Refresh token expired");
    }

    if (existing.user.status === AccountStatus.SUSPENDED) {
      throw new ForbiddenError("Account suspended");
    }

    const nextTokens = await issueSessionTokens({
      user: existing.user,
      familyId: decoded.familyId,
      userAgent: req.headers["user-agent"],
      ipAddress: req.ip,
    });

    await prisma.refreshToken.update({
      where: { id: existing.id },
      data: {
        revokedAt: new Date(),
        replacedById: nextTokens.tokenRecordId,
      },
    });

    setAuthCookies(res, nextTokens.accessToken, nextTokens.refreshToken);

    return sendSuccess(res, {
      accessToken: nextTokens.accessToken,
      refreshToken: nextTokens.refreshToken,
      user: {
        id: existing.user.id,
        email: existing.user.email,
        fullName: existing.user.fullName,
        role: existing.user.role,
        status: existing.user.status,
        avatarUrl: existing.user.avatarUrl,
        mentorApprovalStatus: existing.user.mentorProfile?.approvalStatus ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", async (req, res, next) => {
  try {
    const rawRefresh = req.body?.refreshToken || req.cookies?.avigenx_refresh_token;
    if (rawRefresh && typeof rawRefresh === "string") {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(rawRefresh), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    clearAuthCookies(res);
    return sendSuccess(res, { loggedOut: true }, "Logged out successfully");
  } catch (err) {
    next(err);
  }
});

export default router;
