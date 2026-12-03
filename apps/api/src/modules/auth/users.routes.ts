import { Router } from "express";
import { Role } from "@prisma/client";
import {
  updateMentorProfileSchema,
  updateProfileSchema,
  updateStudentProfileSchema,
} from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        avatarUrl: true,
        phone: true,
        createdAt: true,
        mentorProfile: true,
        studentProfile: true,
      },
    });
    if (!user) throw new NotFoundError("User not found");
    return sendSuccess(res, user);
  } catch (err) {
    next(err);
  }
});

router.patch("/me", authenticate, validateBody(updateProfileSchema), async (req, res, next) => {
  try {
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(req.body.fullName !== undefined ? { fullName: req.body.fullName } : {}),
        ...(req.body.phone !== undefined ? { phone: req.body.phone || null } : {}),
        ...(req.body.avatarUrl !== undefined ? { avatarUrl: req.body.avatarUrl || null } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        avatarUrl: true,
        phone: true,
      },
    });
    return sendSuccess(res, updated, "Profile updated");
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/me/mentor",
  authenticate,
  requireRole(Role.MENTOR),
  validateBody(updateMentorProfileSchema),
  async (req, res, next) => {
    try {
      const { fullName, phone, avatarUrl, ...profileData } = req.body;
      const updated = await prisma.user.update({
        where: { id: req.user!.id },
        data: {
          ...(fullName !== undefined ? { fullName } : {}),
          ...(phone !== undefined ? { phone: phone || null } : {}),
          ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
          mentorProfile: {
            upsert: {
              create: {
                headline: profileData.headline || null,
                bio: profileData.bio || null,
                expertise: profileData.expertise || [],
                experienceYears: profileData.experienceYears || 0,
                linkedinUrl: profileData.linkedinUrl || null,
                githubUrl: profileData.githubUrl || null,
                websiteUrl: profileData.websiteUrl || null,
              },
              update: {
                ...(profileData.headline !== undefined ? { headline: profileData.headline || null } : {}),
                ...(profileData.bio !== undefined ? { bio: profileData.bio || null } : {}),
                ...(profileData.expertise !== undefined ? { expertise: profileData.expertise } : {}),
                ...(profileData.experienceYears !== undefined
                  ? { experienceYears: profileData.experienceYears }
                  : {}),
                ...(profileData.linkedinUrl !== undefined
                  ? { linkedinUrl: profileData.linkedinUrl || null }
                  : {}),
                ...(profileData.githubUrl !== undefined ? { githubUrl: profileData.githubUrl || null } : {}),
                ...(profileData.websiteUrl !== undefined
                  ? { websiteUrl: profileData.websiteUrl || null }
                  : {}),
              },
            },
          },
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
          avatarUrl: true,
          phone: true,
          mentorProfile: true,
        },
      });
      return sendSuccess(res, updated, "Mentor profile updated");
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/me/student",
  authenticate,
  requireRole(Role.STUDENT),
  validateBody(updateStudentProfileSchema),
  async (req, res, next) => {
    try {
      const { fullName, phone, avatarUrl, ...profileData } = req.body;
      const updated = await prisma.user.update({
        where: { id: req.user!.id },
        data: {
          ...(fullName !== undefined ? { fullName } : {}),
          ...(phone !== undefined ? { phone: phone || null } : {}),
          ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
          studentProfile: {
            upsert: {
              create: {
                bio: profileData.bio || null,
                education: profileData.education || null,
                skills: profileData.skills || [],
                linkedinUrl: profileData.linkedinUrl || null,
                githubUrl: profileData.githubUrl || null,
                city: profileData.city || null,
                country: profileData.country || null,
              },
              update: {
                ...(profileData.bio !== undefined ? { bio: profileData.bio || null } : {}),
                ...(profileData.education !== undefined ? { education: profileData.education || null } : {}),
                ...(profileData.skills !== undefined ? { skills: profileData.skills } : {}),
                ...(profileData.linkedinUrl !== undefined
                  ? { linkedinUrl: profileData.linkedinUrl || null }
                  : {}),
                ...(profileData.githubUrl !== undefined ? { githubUrl: profileData.githubUrl || null } : {}),
                ...(profileData.city !== undefined ? { city: profileData.city || null } : {}),
                ...(profileData.country !== undefined ? { country: profileData.country || null } : {}),
              },
            },
          },
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
          avatarUrl: true,
          phone: true,
          studentProfile: true,
        },
      });
      return sendSuccess(res, updated, "Student profile updated");
    } catch (err) {
      next(err);
    }
  },
);

export default router;
