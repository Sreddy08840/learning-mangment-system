import crypto from "node:crypto";
import { env } from "../config/env";
import { getGoogleAccessToken, isGoogleConfigured } from "./google-auth.service";

const DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive"];

export async function uploadPdfToGoogleDrive(params: {
  fileName: string;
  pdfBuffer: Buffer;
  folderId?: string | null;
  existingFileId?: string | null;
}): Promise<{
  uploaded: boolean;
  fileId?: string;
  webViewLink?: string;
  reason?: string;
}> {
  const folderId = params.folderId || env.googleDriveFolderId;
  if (!folderId) {
    return { uploaded: false, reason: "GOOGLE_DRIVE_FOLDER_ID is not configured." };
  }

  // Optional Apps Script Web App uploader (runs under personal Gmail owner quota)
  if (env.googleDriveAppsScriptUrl) {
    try {
      const resp = await fetch(env.googleDriveAppsScriptUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: env.googleFormWebhookSecret,
          folderId,
          fileName: params.fileName,
          base64Pdf: params.pdfBuffer.toString("base64"),
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        fileId?: string;
        webViewLink?: string;
        error?: string;
      };
      if (resp.ok && json.ok && json.fileId) {
        return {
          uploaded: true,
          fileId: json.fileId,
          webViewLink: json.webViewLink || `https://drive.google.com/file/d/${json.fileId}/view`,
        };
      }
      return {
        uploaded: false,
        reason: json.error || `Apps Script Drive upload failed (${resp.status})`,
      };
    } catch (err) {
      return {
        uploaded: false,
        reason: err instanceof Error ? err.message : "Apps Script Drive upload error",
      };
    }
  }

  const status = isGoogleConfigured();
  if (!status.configured) {
    return { uploaded: false, reason: status.reason };
  }

  try {
    const token = await getGoogleAccessToken(DRIVE_SCOPES);
    const boundary = `avigenx_${crypto.randomBytes(12).toString("hex")}`;

    const metadata = params.existingFileId
      ? { name: params.fileName }
      : { name: params.fileName, parents: [folderId] };

    const part1 = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
        metadata,
      )}\r\n`,
      "utf8",
    );
    const part2Header = Buffer.from(
      `--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`,
      "utf8",
    );
    const closing = Buffer.from(`\r\n--${boundary}--`, "utf8");
    const multipartBody = Buffer.concat([part1, part2Header, params.pdfBuffer, closing]);

    const endpoint = params.existingFileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
          params.existingFileId,
        )}?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink`
      : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink`;

    const resp = await fetch(endpoint, {
      method: params.existingFileId ? "PATCH" : "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
        "Content-Length": String(multipartBody.length),
      },
      body: multipartBody,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      return {
        uploaded: false,
        reason: `Google Drive upload failed (${resp.status}): ${errText}`,
      };
    }

    const result = (await resp.json()) as {
      id: string;
      name: string;
      webViewLink?: string;
    };

    const webViewLink =
      result.webViewLink || `https://drive.google.com/file/d/${result.id}/view`;

    return {
      uploaded: true,
      fileId: result.id,
      webViewLink,
    };
  } catch (err) {
    return {
      uploaded: false,
      reason: err instanceof Error ? err.message : "Unknown Google Drive upload error",
    };
  }
}
