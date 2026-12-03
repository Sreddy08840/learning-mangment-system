import { Resend } from "resend";
import { NotificationType } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";

const resend = env.resendApiKey && !env.resendApiKey.includes("replace_with")
  ? new Resend(env.resendApiKey)
  : null;

type SocketEmitter = (userId: string, event: string, payload: unknown) => void;
let emitToUser: SocketEmitter | null = null;

export function registerNotificationEmitter(emitter: SocketEmitter) {
  emitToUser = emitter;
}

export function buildAvigenxEmailHtml(params: {
  recipientName: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
}) {
  const ctaHtml = params.ctaLabel && params.ctaUrl
    ? `<p style="margin:24px 0;"><a href="${params.ctaUrl}" style="background:#2563EB;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">${params.ctaLabel}</a></p>`
    : "";

  return `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">
      <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
        <tr>
          <td align="center">
            <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E2E8F0;">
              <tr>
                <td style="background:#14213D;padding:24px 32px;color:#ffffff;">
                  <div style="font-size:20px;font-weight:700;letter-spacing:0.3px;">Avigenx Solutions</div>
                  <div style="font-size:13px;color:#06B6D4;margin-top:4px;">Avigenx LMS — Learn. Build. Grow.</div>
                </td>
              </tr>
              <tr>
                <td style="padding:32px;">
                  <h2 style="margin:0 0 12px;color:#14213D;font-size:20px;">${params.heading}</h2>
                  <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hello ${params.recipientName},</p>
                  <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${params.body}</p>
                  ${ctaHtml}
                  <hr style="border:none;border-top:1px solid #E2E8F0;margin:24px 0;" />
                  <p style="margin:0;font-size:12px;color:#64748B;">
                    Sent by Avigenx Solutions &middot; Avigenx LMS<br/>
                    Need help? Contact support@avigenxsolutions.com
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`;
}

export async function sendEmailNotification(params: {
  to: string;
  recipientName: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
}) {
  if (!resend) {
    return { sent: false, reason: "RESEND_API_KEY not configured" };
  }
  try {
    const html = buildAvigenxEmailHtml({
      recipientName: params.recipientName,
      heading: params.heading,
      body: params.body,
      ctaLabel: params.ctaLabel,
      ctaUrl: params.ctaUrl,
    });
    const result = await resend.emails.send({
      from: env.emailFrom,
      to: params.to,
      subject: params.subject,
      html,
    });
    return { sent: true, id: result.data?.id };
  } catch (err) {
    console.error("Resend email delivery failed:", err);
    return { sent: false, reason: "Email provider error" };
  }
}

export async function notifyUser(params: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkUrl?: string;
  sendEmail?: boolean;
  emailSubject?: string;
  ctaLabel?: string;
}) {
  const notification = await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      linkUrl: params.linkUrl,
    },
  });

  if (emitToUser) {
    emitToUser(params.userId, "notification:new", notification);
  }

  if (params.sendEmail) {
    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { email: true, fullName: true },
    });
    if (user) {
      await sendEmailNotification({
        to: user.email,
        recipientName: user.fullName,
        subject: params.emailSubject || `${params.title} | Avigenx LMS`,
        heading: params.title,
        body: params.body,
        ctaLabel: params.ctaLabel,
        ctaUrl: params.linkUrl ? `${env.webUrl}${params.linkUrl}` : undefined,
      });
    }
  }

  return notification;
}
