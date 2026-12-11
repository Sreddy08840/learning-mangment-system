import crypto from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import { env } from "../config/env";

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
  inlineContentId?: string;
}

export function isSmtpConfigured(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}

function readSmtpResponse(socket: net.Socket | tls.TLSSocket): Promise<{ code: number; text: string }> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/).filter((l) => l.length > 0);
      if (lines.length === 0) return;
      const last = lines[lines.length - 1];
      if (/^\d{3} /.test(last)) {
        cleanup();
        resolve({ code: Number(last.slice(0, 3)), text: buffer });
      }
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      cleanup();
      reject(new Error("SMTP connection closed unexpectedly"));
    };
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    };
    socket.on("data", onData);
    socket.on("error", onError);
    socket.on("close", onClose);
  });
}

async function sendCommand(
  socket: net.Socket | tls.TLSSocket,
  cmd: string,
  expectedCodes: number[],
): Promise<string> {
  socket.write(`${cmd}\r\n`);
  const resp = await readSmtpResponse(socket);
  if (!expectedCodes.includes(resp.code)) {
    throw new Error(`SMTP command '${cmd.split(" ")[0]}' failed (${resp.code}): ${resp.text}`);
  }
  return resp.text;
}

function extractEmailAddress(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  return match ? match[1].trim() : fromHeader.trim();
}

function buildMimeMessage(params: {
  from: string;
  to: string;
  subject: string;
  html: string;
  attachments?: EmailAttachment[];
}): string {
  const boundary = `avigenx_mime_${crypto.randomBytes(12).toString("hex")}`;
  const headers = [
    `From: ${params.from}`,
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
  ];

  const parts: string[] = [
    `--${boundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    Buffer.from(params.html, "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n"),
    "",
  ];

  for (const att of params.attachments || []) {
    const safeFilename = att.filename.replace(/["\r\n]/g, "");
    const disposition = att.inlineContentId ? "inline" : "attachment";
    parts.push(
      `--${boundary}`,
      `Content-Type: ${att.contentType || "application/pdf"}; name="${safeFilename}"`,
      ...(att.inlineContentId ? [`Content-ID: <${att.inlineContentId}>`] : []),
      `Content-Disposition: ${disposition}; filename="${safeFilename}"`,
      `Content-Transfer-Encoding: base64`,
      "",
      att.content.toString("base64").replace(/(.{76})/g, "$1\r\n"),
      "",
    );
  }

  parts.push(`--${boundary}--`, "");
  return [...headers, ...parts].join("\r\n");
}

function effectiveFromAddress(): string {
  return env.smtpHost.toLowerCase().includes("gmail") &&
    env.emailFrom.includes("avgovasolutions.com")
    ? `AVGOVA LMS <${env.smtpUser}>`
    : env.emailFrom;
}

function isTransientSmtpError(reason: string): boolean {
  return /ETIMEDOUT|ECONNRESET|EAI_AGAIN|timeout|421|450|451|452|454|try again|too many|rate limit|temporarily|4\.7\./i.test(
    reason,
  );
}

async function openAuthenticatedSocket(): Promise<net.Socket | tls.TLSSocket> {
  let socket: net.Socket | tls.TLSSocket = env.smtpSecure
    ? tls.connect({
        host: env.smtpHost,
        port: env.smtpPort,
        servername: env.smtpHost,
      })
    : net.connect({
        host: env.smtpHost,
        port: env.smtpPort,
        family: 4,
      });
  socket.setTimeout(20000);
  socket.once("timeout", () => {
    socket.destroy(new Error("SMTP socket timeout"));
  });

  await new Promise<void>((resolve, reject) => {
    socket.once("connect", () => resolve());
    socket.once("error", reject);
  });

  const greeting = await readSmtpResponse(socket);
  if (greeting.code !== 220) {
    socket.destroy();
    throw new Error(`Unexpected SMTP greeting (${greeting.code}): ${greeting.text}`);
  }

  const ehloResp = await sendCommand(socket, "EHLO avgovasolutions.com", [250]);
  if (!env.smtpSecure && ehloResp.toUpperCase().includes("STARTTLS")) {
    await sendCommand(socket, "STARTTLS", [220]);
    socket = tls.connect({ socket, servername: env.smtpHost });
    socket.setTimeout(20000);
    await new Promise<void>((resolve, reject) => {
      (socket as tls.TLSSocket).once("secureConnect", () => resolve());
      socket.once("error", reject);
    });
    await sendCommand(socket, "EHLO avgovasolutions.com", [250]);
  }

  const authPlain = Buffer.from(`\0${env.smtpUser}\0${env.smtpPass}`, "utf8").toString("base64");
  await sendCommand(socket, `AUTH PLAIN ${authPlain}`, [235]);
  return socket;
}

async function deliverOnSocket(
  socket: net.Socket | tls.TLSSocket,
  params: {
    to: string;
    subject: string;
    html: string;
    attachments?: EmailAttachment[];
  },
): Promise<void> {
  const fromHeader = effectiveFromAddress();
  const mailFrom = extractEmailAddress(fromHeader);
  await sendCommand(socket, `MAIL FROM:<${mailFrom}>`, [250]);
  await sendCommand(socket, `RCPT TO:<${params.to}>`, [250, 251]);
  await sendCommand(socket, "DATA", [354]);

  const mime = buildMimeMessage({
    from: fromHeader,
    to: params.to,
    subject: params.subject,
    html: params.html,
    attachments: params.attachments,
  });
  const stuffed = mime.replace(/(^|\r\n)\./g, "$1..");
  socket.write(`${stuffed}\r\n.\r\n`);
  const dataResp = await readSmtpResponse(socket);
  if (dataResp.code !== 250) {
    throw new Error(`SMTP DATA rejected (${dataResp.code}): ${dataResp.text}`);
  }
}

let sharedSocket: net.Socket | tls.TLSSocket | null = null;
let smtpQueue: Promise<unknown> = Promise.resolve();

function closeSharedSocket() {
  const socket = sharedSocket;
  sharedSocket = null;
  if (!socket) return;
  socket.write("QUIT\r\n");
  socket.end();
  socket.destroy();
}

async function sendEmailViaSmtpOnce(params: {
  to: string;
  subject: string;
  html: string;
  attachments?: EmailAttachment[];
}): Promise<{ sent: boolean; id?: string; reason?: string }> {
  try {
    if (!sharedSocket || sharedSocket.destroyed) {
      sharedSocket = await openAuthenticatedSocket();
    }
    await deliverOnSocket(sharedSocket, params);
    return { sent: true, id: `smtp_${Date.now()}` };
  } catch (err) {
    closeSharedSocket();
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "SMTP delivery failed",
    };
  }
}

export async function sendEmailViaSmtp(params: {
  to: string;
  subject: string;
  html: string;
  attachments?: EmailAttachment[];
}): Promise<{ sent: boolean; id?: string; reason?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: "SMTP credentials are not configured." };
  }

  const run = smtpQueue.then(async () => {
    let lastResult = await sendEmailViaSmtpOnce(params);
    let attempt = 1;
    while (!lastResult.sent && lastResult.reason && isTransientSmtpError(lastResult.reason) && attempt < 3) {
      await new Promise((r) => setTimeout(r, attempt === 1 ? 2000 : 5000));
      lastResult = await sendEmailViaSmtpOnce(params);
      attempt += 1;
    }
    return lastResult;
  });
  smtpQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
