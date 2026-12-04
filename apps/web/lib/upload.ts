import { API_BASE_URL, apiFetch, getStoredTokens } from "@/lib/api";

export type UploadFolder = "thumbnails" | "resources" | "submissions" | "avatars" | "videos";

export interface UploadedFileResult {
  fileUrl: string;
  key: string;
  fileSize: number;
}

function uploadWithXhr(params: {
  url: string;
  method: "PUT" | "POST";
  file: File;
  headers: Record<string, string>;
  onProgress?: (pct: number) => void;
}): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(params.method, params.url);
    for (const [k, v] of Object.entries(params.headers)) {
      xhr.setRequestHeader(k, v);
    }
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && params.onProgress) {
        params.onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(xhr.responseText ? JSON.parse(xhr.responseText) : {});
        } catch {
          resolve({});
        }
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText);
          reject(new Error(parsed.message || `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      }
    };
    xhr.onerror = () => reject(new Error("Network error while uploading file"));
    xhr.send(params.file);
  });
}

export async function uploadLmsFile(
  file: File,
  folder: UploadFolder,
  onProgress?: (pct: number) => void,
): Promise<UploadedFileResult> {
  // Check whether S3/R2 cloud storage is configured; otherwise use direct API storage
  const caps = await apiFetch<{ storageConfigured: boolean }>("/uploads/capabilities");

  if (caps.data?.storageConfigured) {
    const presign = await apiFetch<{
      uploadUrl: string;
      key: string;
      publicUrl: string;
    }>("/uploads/presign", {
      method: "POST",
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        fileSize: file.size,
        folder,
      }),
    });

    await uploadWithXhr({
      url: presign.data!.uploadUrl,
      method: "PUT",
      file,
      headers: { "Content-Type": file.type || "application/octet-stream" },
      onProgress,
    });

    return {
      fileUrl: presign.data!.publicUrl,
      key: presign.data!.key,
      fileSize: file.size,
    };
  }

  const { accessToken } = getStoredTokens();
  const res = await uploadWithXhr({
    url: `${API_BASE_URL}/uploads/direct`,
    method: "POST",
    file,
    headers: {
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      "x-portal-auth": "bearer",
      "x-folder": folder,
      "x-file-name": encodeURIComponent(file.name),
      "Content-Type": file.type || "application/octet-stream",
    },
    onProgress,
  });

  return {
    fileUrl: res.data.fileUrl,
    key: res.data.key,
    fileSize: res.data.fileSize,
  };
}
