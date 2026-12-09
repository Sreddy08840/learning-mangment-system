import crypto from "node:crypto";
import fs from "node:fs";
import { env } from "../config/env";

interface ServiceAccountCredentials {
  clientEmail: string;
  privateKey: string;
}

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

const tokenCache = new Map<string, CachedToken>();

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export function getGoogleServiceAccountCredentials(): ServiceAccountCredentials | null {
  if (env.googleServiceAccountJson) {
    try {
      const raw = fs.existsSync(env.googleServiceAccountJson)
        ? fs.readFileSync(env.googleServiceAccountJson, "utf8")
        : env.googleServiceAccountJson;
      const parsed = JSON.parse(raw) as { client_email?: string; private_key?: string };
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch (err) {
      console.error("Failed to parse GOOGLE_SERVICE_ACCOUNT_JSON:", err);
    }
  }

  if (
    env.googleServiceAccountEmail &&
    !env.googleServiceAccountEmail.includes("replace_with") &&
    env.googleServiceAccountPrivateKey &&
    !env.googleServiceAccountPrivateKey.includes("replace_with")
  ) {
    return {
      clientEmail: env.googleServiceAccountEmail,
      privateKey: env.googleServiceAccountPrivateKey,
    };
  }

  return null;
}

export function isGoogleConfigured(): {
  configured: boolean;
  clientEmail?: string;
  reason?: string;
} {
  const creds = getGoogleServiceAccountCredentials();
  if (!creds) {
    return {
      configured: false,
      reason:
        "Google Service Account credentials (GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY) are not configured.",
    };
  }
  return { configured: true, clientEmail: creds.clientEmail };
}

export async function getGoogleAccessToken(scopes: string[]): Promise<string> {
  const creds = getGoogleServiceAccountCredentials();
  if (!creds) {
    throw new Error(
      "Google Service Account credentials are not configured in environment variables.",
    );
  }

  const scopeKey = scopes.slice().sort().join(" ");
  const cached = tokenCache.get(scopeKey);
  if (cached && cached.expiresAtMs > Date.now() + 60_000) {
    return cached.accessToken;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: scopeKey,
      aud: "https://oauth2.googleapis.com/token",
      exp: nowSec + 3600,
      iat: nowSec,
    }),
  );

  const signingInput = `${header}.${claimSet}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.privateKey));
  const assertion = `${signingInput}.${signature}`;

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    throw new Error(`Google OAuth token exchange failed (${resp.status}): ${errText}`);
  }

  const data = (await resp.json()) as { access_token: string; expires_in?: number };
  const expiresIn = (data.expires_in || 3600) * 1000;
  tokenCache.set(scopeKey, {
    accessToken: data.access_token,
    expiresAtMs: Date.now() + expiresIn,
  });

  return data.access_token;
}
