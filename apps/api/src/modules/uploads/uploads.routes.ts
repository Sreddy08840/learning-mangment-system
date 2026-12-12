import fs from "node:fs";
import express, { Router } from "express";
import { Role } from "@prisma/client";
import { presignUploadSchema } from "@avigenx/shared";
import { env } from "../../config/env";
import { authenticate, requireApprovedMentor } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { createMuxDirectUpload, isMuxConfigured } from "../../services/mux.service";
import {
  buildSafeLocalUploadPath,
  createPresignedUploadUrl,
  inferMimeFromExtension,
  isStorageConfigured,
  resolveSafeLocalFile,
  type UploadFolder,
  validateUploadMetadata,
} from "../../services/storage.service";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../utils/errors";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.get("/capabilities", authenticate, (_req, res) => {
  return sendSuccess(res, {
    storageConfigured: isStorageConfigured(),
    localUploadEnabled: true,
    muxConfigured: isMuxConfigured(),
  });
});

router.post(
  "/presign",
  authenticate,
  validateBody(presignUploadSchema),
  async (req, res, next) => {
    try {
      const result = await createPresignedUploadUrl({
        userId: req.user!.id,
        folder: req.body.folder,
        fileName: req.body.fileName,
        contentType: req.body.contentType,
        fileSize: req.body.fileSize,
      });
      return sendSuccess(res, result, "Presigned upload URL generated");
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/direct",
  authenticate,
  express.raw({ type: "*/*", limit: "500mb" }),
  async (req, res, next) => {
    try {
      const rawFolder = String(req.headers["x-folder"] || "resources") as UploadFolder;
      const rawFileName = String(req.headers["x-file-name"] || "upload.bin");
      const contentType = String(req.headers["content-type"] || "application/octet-stream")
        .split(";")[0]
        .trim();

      if (!["thumbnails", "resources", "submissions", "avatars", "videos"].includes(rawFolder)) {
        throw new BadRequestError("Invalid upload folder");
      }

      // Only approved mentors or admins can upload recorded course videos, resources, or thumbnails
      if (["videos", "resources", "thumbnails"].includes(rawFolder)) {
        const isAllowed =
          req.user!.role === Role.ADMIN ||
          (req.user!.role === Role.MENTOR && req.user!.mentorApprovalStatus === "APPROVED");
        if (!isAllowed) {
          throw new ForbiddenError(
            "Only approved mentors or administrators can upload course videos and study materials",
          );
        }
      }

      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
      validateUploadMetadata({
        folder: rawFolder,
        contentType,
        fileSize: buffer.length,
      });

      const target = buildSafeLocalUploadPath({
        userId: req.user!.id,
        folder: rawFolder,
        fileName: decodeURIComponent(rawFileName),
      });

      await fs.promises.writeFile(target.fullPath, buffer);

      return sendSuccess(
        res,
        {
          fileUrl: target.publicUrl,
          key: target.key,
          fileName: target.storedName,
          fileSize: buffer.length,
          contentType,
        },
        "File uploaded successfully",
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

router.get("/files/:folder/:userId/:fileName", (req, res, next) => {
  try {
    const folder = String(req.params.folder);
    const userId = String(req.params.userId);
    const fileName = String(req.params.fileName);

    const filePath = resolveSafeLocalFile(folder, userId, fileName);
    if (!filePath) {
      throw new NotFoundError("Uploaded file not found");
    }

    const stat = fs.statSync(filePath);
    const mime = inferMimeFromExtension(fileName);
    res.setHeader("Content-Type", mime);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (Number.isNaN(start) || start >= stat.size || end >= stat.size || start > end) {
        res.status(416).setHeader("Content-Range", `bytes */${stat.size}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Content-Length": chunkSize,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader("Content-Length", stat.size);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    next(err);
  }
});

router.post("/mux", authenticate, requireApprovedMentor, async (_req, res, next) => {
  try {
    const result = await createMuxDirectUpload(env.webUrl);
    return sendSuccess(res, result, "Mux direct upload URL created");
  } catch (err) {
    next(err);
  }
});

export default router;
