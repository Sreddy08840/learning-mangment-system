import Mux from "@mux/mux-node";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { ServiceUnavailableError } from "../utils/errors";

export function isMuxConfigured(): boolean {
  return Boolean(
    env.muxTokenId &&
      !env.muxTokenId.includes("replace_with") &&
      env.muxTokenSecret &&
      !env.muxTokenSecret.includes("replace_with"),
  );
}

function getMuxClient(): Mux {
  if (!isMuxConfigured()) {
    throw new ServiceUnavailableError(
      "Mux video streaming credentials (MUX_TOKEN_ID, MUX_TOKEN_SECRET) are not configured",
    );
  }
  return new Mux({
    tokenId: env.muxTokenId,
    tokenSecret: env.muxTokenSecret,
  });
}

export async function createMuxDirectUpload(corsOrigin: string) {
  const mux = getMuxClient();
  const upload = await mux.video.uploads.create({
    cors_origin: corsOrigin,
    new_asset_settings: {
      playback_policy: [env.muxSigningKeyId ? "signed" : "public"],
    },
  });

  return {
    uploadId: upload.id,
    uploadUrl: upload.url,
  };
}

export function buildSecurePlaybackUrl(params: {
  playbackId?: string | null;
  fallbackVideoUrl?: string | null;
}): string | null {
  if (params.playbackId) {
    if (env.muxSigningKeyId && env.muxSigningPrivateKey) {
      const privateKey = Buffer.from(env.muxSigningPrivateKey, "base64").toString("utf8");
      const token = jwt.sign(
        { sub: params.playbackId, aud: "v" },
        privateKey,
        {
          algorithm: "RS256",
          keyid: env.muxSigningKeyId,
          expiresIn: "2h",
        },
      );
      return `https://stream.mux.com/${params.playbackId}.m3u8?token=${token}`;
    }
    return `https://stream.mux.com/${params.playbackId}.m3u8`;
  }
  return params.fallbackVideoUrl || null;
}
