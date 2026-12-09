import { Resend } from "resend";
import { NotificationType } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { EmailAttachment, isSmtpConfigured, sendEmailViaSmtp } from "./smtp.service";

const resend = env.resendApiKey && !env.resendApiKey.includes("replace_with")
  ? new Resend(env.resendApiKey)
  : null;

export function isEmailProviderConfigured(): {
  configured: boolean;
  provider: "RESEND" | "SMTP" | "NONE";
  reason?: string;
} {
  if (resend) return { configured: true, provider: "RESEND" };
  if (isSmtpConfigured()) return { configured: true, provider: "SMTP" };
  return {
    configured: false,
    provider: "NONE",
    reason: "Neither RESEND_API_KEY nor SMTP credentials (SMTP_HOST/SMTP_USER/SMTP_PASS) are configured.",
  };
}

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
  attachments?: EmailAttachment[];
}): Promise<{ sent: boolean; id?: string; provider?: string; reason?: string }> {
  const html = buildAvigenxEmailHtml({
    recipientName: params.recipientName,
    heading: params.heading,
    body: params.body,
    ctaLabel: params.ctaLabel,
    ctaUrl: params.ctaUrl,
  });

  if (resend) {
    try {
      const result = await resend.emails.send({
        from: env.emailFrom,
        to: params.to,
        subject: params.subject,
        html,
        ...(params.attachments?.length
          ? {
              attachments: params.attachments.map((att) => ({
                filename: att.filename,
                content: att.content,
              })),
            }
          : {}),
      });
      if (result.error) {
        return { sent: false, provider: "RESEND", reason: result.error.message };
      }
      return { sent: true, provider: "RESEND", id: result.data?.id };
    } catch (err) {
      console.error("Resend email delivery failed:", err);
      return {
        sent: false,
        provider: "RESEND",
        reason: err instanceof Error ? err.message : "Email provider error",
      };
    }
  }

  if (isSmtpConfigured()) {
    const smtpRes = await sendEmailViaSmtp({
      to: params.to,
      subject: params.subject,
      html,
      attachments: params.attachments,
    });
    return { ...smtpRes, provider: "SMTP" };
  }

  return {
    sent: false,
    provider: "NONE",
    reason: "RESEND_API_KEY or SMTP credentials not configured",
  };
}

export async function sendRegistrationConfirmationEmail(params: {
  to: string;
  studentName: string;
  studentCode: string;
  courseName: string;
  courseDuration: string;
}) {
  return sendEmailNotification({
    to: params.to,
    recipientName: params.studentName,
    subject: "Your Registration is Successful – Avigenx Solutions",
    heading: "Registration Confirmed",
    body: `Thank you for registering with <strong>Avigenx Solutions</strong>.<br/><br/>
      <strong>Student / Registration ID:</strong> ${params.studentCode}<br/>
      <strong>Selected Course / Program:</strong> ${params.courseName}<br/>
      <strong>Duration:</strong> ${params.courseDuration}<br/><br/>
      Your application has been recorded in our system. You will receive your official Offer Letter, Course Invoice, and LMS Account Activation instructions separately.`,
  });
}

export async function sendOfferLetterEmail(params: {
  to: string;
  studentName: string;
  studentCode: string;
  offerLetterNumber: string;
  courseName: string;
  pdfBuffer: Buffer;
  fileName: string;
}) {
  return sendEmailNotification({
    to: params.to,
    recipientName: params.studentName,
    subject: "Your Offer Letter – Avigenx Solutions",
    heading: "Official Offer / Admission Letter",
    body: `Congratulations! Please find attached your official Offer Letter (<strong>${params.offerLetterNumber}</strong>) for <strong>${params.courseName}</strong>.<br/><br/>
      <strong>Student ID:</strong> ${params.studentCode}<br/><br/>
      Please review the terms and conditions inside the attached PDF and complete your LMS account activation.`,
    attachments: [{ filename: params.fileName, content: params.pdfBuffer, contentType: "application/pdf" }],
  });
}

export async function sendInvoiceEmail(params: {
  to: string;
  studentName: string;
  studentCode: string;
  invoiceNumber: string;
  courseName: string;
  totalAmountFormatted: string;
  invoiceStatus: string;
  dueDateFormatted: string;
  pdfBuffer: Buffer;
  fileName: string;
}) {
  return sendEmailNotification({
    to: params.to,
    recipientName: params.studentName,
    subject: "Your Course Invoice – Avigenx Solutions",
    heading: "Course Fee Invoice",
    body: `Please find attached your invoice (<strong>${params.invoiceNumber}</strong>) for <strong>${params.courseName}</strong>.<br/><br/>
      <strong>Student ID:</strong> ${params.studentCode}<br/>
      <strong>Total Amount:</strong> ${params.totalAmountFormatted}<br/>
      <strong>Status:</strong> ${params.invoiceStatus}<br/>
      <strong>Payment Due Date:</strong> ${params.dueDateFormatted}<br/><br/>
      ${env.paymentInstructions}`,
    ctaLabel: "Open Student Portal",
    ctaUrl: `${env.webUrl}/student/login`,
    attachments: [{ filename: params.fileName, content: params.pdfBuffer, contentType: "application/pdf" }],
  });
}

export async function sendLmsAccountActivationEmail(params: {
  to: string;
  studentName: string;
  studentCode: string;
  courseName: string;
  activationUrl: string;
  emailOtp?: string;
}) {
  const loginUrl = `${env.webUrl}/student/login`;
  const otpBlock = params.emailOtp
    ? `<br/><strong>Verification OTP:</strong> <code style="background:#F1F5F9;padding:3px 8px;border-radius:4px;font-size:15px;">${params.emailOtp}</code> (valid for 24 hours)`
    : "";

  return sendEmailNotification({
    to: params.to,
    recipientName: params.studentName,
    subject: "Your LMS Account is Ready – Avigenx Solutions",
    heading: "Activate Your Avigenx LMS Account",
    body: `Your Avigenx Solutions LMS student profile has been provisioned.<br/><br/>
      <strong>Student ID:</strong> ${params.studentCode}<br/>
      <strong>Username (Email):</strong> ${params.to}<br/>
      <strong>Program:</strong> ${params.courseName}<br/>
      <strong>LMS Login URL:</strong> <a href="${loginUrl}">${loginUrl}</a>${otpBlock}<br/><br/>
      <strong>Login Instructions:</strong> Click the button below to verify your account, set your own secure password, and sign in to your Student Portal. For security, we never send passwords in plain text.`,
    ctaLabel: "Activate LMS Account & Set Password",
    ctaUrl: params.activationUrl,
  });
}

export async function sendActivationOtpEmail(params: {
  to: string;
  studentName: string;
  otpCode: string;
}) {
  return sendEmailNotification({
    to: params.to,
    recipientName: params.studentName,
    subject: "Your Avigenx LMS Verification OTP",
    heading: "Email Verification OTP",
    body: `Use the following one-time verification code to complete your Avigenx LMS account activation:<br/><br/>
      <div style="font-size:24px;font-weight:700;letter-spacing:4px;color:#14213D;">${params.otpCode}</div><br/>
      This OTP expires in 15 minutes. If you did not request this code, please ignore this email.`,
  });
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
