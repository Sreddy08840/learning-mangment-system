import { Router } from "express";
import { CourseStatus, Role } from "@prisma/client";
import { categorySchema } from "@avigenx/shared";
import { prisma } from "../../config/prisma";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { recordAuditLog } from "../../services/audit.service";
import { ConflictError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";
import { slugify } from "../../utils/slug";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === "true";
    const categories = await prisma.courseCategory.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: {
            courses: { where: { status: CourseStatus.PUBLISHED } },
          },
        },
      },
    });
    return sendSuccess(res, categories);
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  authenticate,
  requireRole(Role.ADMIN),
  validateBody(categorySchema),
  async (req, res, next) => {
    try {
      const slug = slugify(req.body.name);
      const existing = await prisma.courseCategory.findFirst({
        where: { OR: [{ name: req.body.name }, { slug }] },
      });
      if (existing) {
        throw new ConflictError("A category with this name already exists");
      }

      const category = await prisma.courseCategory.create({
        data: {
          name: req.body.name,
          slug,
          description: req.body.description || null,
          iconName: req.body.iconName || null,
          isActive: req.body.isActive ?? true,
        },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: "CATEGORY_CREATED",
        targetType: "CourseCategory",
        targetId: category.id,
        ipAddress: req.ip,
      });

      return sendSuccess(res, category, "Category created", 201);
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/:id",
  authenticate,
  requireRole(Role.ADMIN),
  validateBody(categorySchema.partial()),
  async (req, res, next) => {
    try {
      const existing = await prisma.courseCategory.findUnique({ where: { id: String(req.params.id) } });
      if (!existing) throw new NotFoundError("Category not found");

      const category = await prisma.courseCategory.update({
        where: { id: String(req.params.id) },
        data: {
          ...(req.body.name !== undefined ? { name: req.body.name, slug: slugify(req.body.name) } : {}),
          ...(req.body.description !== undefined ? { description: req.body.description || null } : {}),
          ...(req.body.iconName !== undefined ? { iconName: req.body.iconName || null } : {}),
          ...(req.body.isActive !== undefined ? { isActive: req.body.isActive } : {}),
        },
      });

      return sendSuccess(res, category, "Category updated");
    } catch (err) {
      next(err);
    }
  },
);

router.delete("/:id", authenticate, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const courseCount = await prisma.course.count({ where: { categoryId: String(req.params.id) } });
    if (courseCount > 0) {
      throw new ConflictError("Cannot delete category that has existing courses");
    }
    await prisma.courseCategory.delete({ where: { id: String(req.params.id) } });
    return sendSuccess(res, { deleted: true }, "Category deleted");
  } catch (err) {
    next(err);
  }
});

export default router;
