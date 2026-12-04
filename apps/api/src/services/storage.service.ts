import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env";
import { BadRequestError, ServiceUnavailableError } from "../utils/errors";

export type UploadFolder = "thumbnails" | "resources" | "submissions" | "avatars" | "videos";

export const ALLOWED_MIME_TYPES: Record<UploadFolder, string[]> = {
  thumbnails: ["image/jpeg", "image/png", "image/webp"],
  avatars: ["image/jpeg", "image/png", "image/webp"],
  resources: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "application/zip",
  ],
  submissions: [
    "application/pdf",
    "application/zip",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "image/png",
    "image/jpeg",
  ],
  videos: ["video/mp4", "video/webm", "video/quicktime"],
};

export const LOCAL_UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");

export function validateUploadMetadata(params: {
  folder: UploadFolder;
  contentType: string;
  fileSize: number;
}) {
  const allowed = ALLOWED_MIME_TYPES[params.folder] || [];
  if (!allowed.includes(params.contentType)) {
    throw new BadRequestError(
      `Unsupported file type '${params.contentType}' for folder '${params.folder}'`,
    );
  }
  const maxBytes = params.folder === "videos" ? 500 * 1024 * 1024 : 25 * 1024 * 1024;
  if (params.fileSize <= 0 || params.fileSize > maxBytes) {
    throw new BadRequestError(
      `File size must be between 1 byte and ${maxBytes / (1024 * 1024)} MB`,
    );
  }
}

export function isStorageConfigured(): boolean {
  return Boolean(
    env.storageBucket &&
      env.storageAccessKeyId &&
      !env.storageAccessKeyId.includes("replace_with") &&
      env.storageSecretAccessKey &&
      !env.storageSecretAccessKey.includes("replace_with"),
  );
}

function createS3Client(): S3Client {
  if (!isStorageConfigured()) {
    throw new ServiceUnavailableError(
      "File storage (AWS S3 / Cloudflare R2) credentials are not configured in environment variables",
    );
  }
  return new S3Client({
    region: env.storageProvider === "r2" ? "auto" : env.storageRegion,
    ...(env.storageEndpoint ? { endpoint: env.storageEndpoint } : {}),
    credentials: {
      accessKeyId: env.storageAccessKeyId,
      secretAccessKey: env.storageSecretAccessKey,
    },
  });
}

export async function createPresignedUploadUrl(params: {
  userId: string;
  folder: UploadFolder;
  fileName: string;
  contentType: string;
  fileSize: number;
}) {
  validateUploadMetadata(params);

  const sanitizedName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `${params.folder}/${params.userId}/${crypto.randomUUID()}-${sanitizedName}`;

  const client = createS3Client();
  const command = new PutObjectCommand({
    Bucket: env.storageBucket,
    Key: key,
    ContentType: params.contentType,
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 900 });
  const publicUrl = env.storagePublicBaseUrl
    ? `${env.storagePublicBaseUrl.replace(/\/$/, "")}/${key}`
    : `https://${env.storageBucket}.s3.${env.storageRegion}.amazonaws.com/${key}`;

  return { uploadUrl, key, publicUrl, expiresInSeconds: 900 };
}

export async function createPresignedDownloadUrl(key: string): Promise<string> {
  const client = createS3Client();
  const command = new GetObjectCommand({
    Bucket: env.storageBucket,
    Key: key,
  });
  return getSignedUrl(client, command, { expiresIn: 3600 });
}

export function buildSafeLocalUploadPath(params: {
  userId: string;
  folder: UploadFolder;
  fileName: string;
}) {
  const safeFolder = path.basename(params.folder);
  const safeUserId = path.basename(params.userId).replace(/[^a-zA-Z0-9_-]/g, "");
  const sanitizedName = path.basename(params.fileName).replace(/[^a-zA-Z0-9._-]/g, "_") || "file";
  const storedName = `${crypto.randomUUID()}-${sanitizedName}`;

  const dir = path.join(LOCAL_UPLOAD_ROOT, safeFolder, safeUserId);
  fs.mkdirSync(dir, { recursive: true });

  const fullPath = path.join(dir, storedName);
  const key = `${safeFolder}/${safeUserId}/${storedName}`;
  const publicUrl = `${env.apiUrl.replace(/\/$/, "")}/api/uploads/files/${key}`;

  return { fullPath, key, publicUrl, storedName };
}

export function resolveSafeLocalFile(folder: string, userId: string, fileName: string): string | null {
  if (!["thumbnails", "resources", "submissions", "avatars", "videos"].includes(folder)) {
    return null;
  }
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeName = path.basename(fileName);
  if (!safeUserId || safeUserId !== userId || !safeName || safeName !== fileName) {
    return null;
  }
  const resolved = path.resolve(LOCAL_UPLOAD_ROOT, folder, safeUserId, safeName);
  if (!resolved.startsWith(LOCAL_UPLOAD_ROOT)) {
    return null;
  }
  return fs.existsSync(resolved) ? resolved : null;
}

export function inferMimeFromExtension(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  const map: Record<string, string> = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".txt": "text/plain",
    ".zip": "application/zip",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
  };
  return map[ext] || "application/octet-stream";
}
