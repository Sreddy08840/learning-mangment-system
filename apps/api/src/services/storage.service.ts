import crypto from "node:crypto";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env";
import { BadRequestError, ServiceUnavailableError } from "../utils/errors";

const ALLOWED_MIME_TYPES: Record<string, string[]> = {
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
  folder: "thumbnails" | "resources" | "submissions" | "avatars" | "videos";
  fileName: string;
  contentType: string;
  fileSize: number;
}) {
  const allowed = ALLOWED_MIME_TYPES[params.folder] || [];
  if (!allowed.includes(params.contentType)) {
    throw new BadRequestError(
      `Unsupported content type '${params.contentType}' for folder '${params.folder}'`,
    );
  }

  const maxBytes = params.folder === "videos" ? 500 * 1024 * 1024 : 25 * 1024 * 1024;
  if (params.fileSize > maxBytes) {
    throw new BadRequestError(`File exceeds maximum allowed size (${maxBytes / (1024 * 1024)} MB)`);
  }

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
