import fs from "node:fs";
import path from "node:path";
import { Resend } from "resend";
import { NotificationType } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { EmailAttachment, isSmtpConfigured, sendEmailViaSmtp } from "./smtp.service";

export const EMAIL_LOGO_CID = "avgova-logo";

let cachedEmailLogo: Buffer | null | undefined;

function loadEmailLogo(): Buffer | null {
  if (cachedEmailLogo !== undefined) return cachedEmailLogo;
  const candidates = [
    path.resolve(__dirname, "../../assets/avgova-logo.png"),
    path.resolve(__dirname, "../../../web/public/images/avgova-logo.png"),
    path.resolve(process.cwd(), "assets/avgova-logo.png"),
    path.resolve(process.cwd(), "apps/api/assets/avgova-logo.png"),
    path.resolve(process.cwd(), "apps/web/public/images/avgova-logo.png"),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        cachedEmailLogo = fs.readFileSync(candidate);
        return cachedEmailLogo;
      }
    } catch {
      // try next candidate
    }
  }
  cachedEmailLogo = null;
  return null;
}

export function buildEmailLogoAttachment(): EmailAttachment | null {
  const logo = loadEmailLogo();
  if (!logo) return null;
  return {
    filename: "avgova-logo.png",
    content: logo,
    contentType: "image/png",
    inlineContentId: EMAIL_LOGO_CID,
  };
}

function withInlineLogo(attachments?: EmailAttachment[]): EmailAttachment[] {
  const logo = buildEmailLogoAttachment();
  const all = logo ? [logo, ...(attachments || [])] : attachments || [];
  return all;
}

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

export function buildAVGOVAEmailHtml(params: {
  recipientName: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
}) {
  const logoSrc = `cid:${EMAIL_LOGO_CID}`;
  const ctaHtml = params.ctaLabel && params.ctaUrl
    ? `<p style="margin:24px 0;"><a href="${params.ctaUrl}" style="background:#0A5C8E;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">${params.ctaLabel}</a></p>`
    : "";

  return `
  <!DOCTYPE html>
  <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <style>
        @media only screen and (max-width: 640px) {
          .email-shell { padding: 16px 8px !important; }
          .email-card { width: 100% !important; }
          .email-header { padding: 18px 20px !important; }
          .email-body { padding: 22px 18px !important; }
        }
      </style>
    </head>
    <body style="margin:0;padding:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">
      <table class="email-shell" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
        <tr>
          <td align="center">
            <table class="email-card" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E2E8F0;">
              <tr>
                <td class="email-header" style="background:#0B3A5E;padding:20px 32px;color:#ffffff;">
                  <table cellpadding="0" cellspacing="0" width="100%"><tr>
                    <td style="padding-right:14px;vertical-align:middle;">
                      <img src="${logoSrc}" alt="AVGOVA Solutions Private Limited" width="42" height="48" style="display:block;border:0;max-width:42px;height:auto;" />
                    </td>
                    <td style="vertical-align:middle;">
                      <div style="font-size:19px;font-weight:700;letter-spacing:0.3px;">AVGOVA SOLUTIONS</div>
                      <div style="font-size:10px;font-weight:600;letter-spacing:1.5px;color:#9CC8E8;margin-top:3px;">PRIVATE LIMITED</div>
                    </td>
                  </tr></table>
                  <div style="font-size:13px;color:#7FB6DE;margin-top:10px;">AVGOVA LMS — Learn. Build. Grow.</div>
                </td>
              </tr>
              <tr>
                <td class="email-body" style="padding:32px;">
                  <h2 style="margin:0 0 12px;color:#0B3A5E;font-size:20px;">${params.heading}</h2>
                  <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hello ${params.recipientName},</p>
                  <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${params.body}</p>
                  ${ctaHtml}
                  <hr style="border:none;border-top:1px solid #E2E8F0;margin:24px 0;" />
                  <p style="margin:0;font-size:12px;color:#64748B;">
                    Sent by AVGOVA SOLUTIONS PRIVATE LIMITED &middot; AVGOVA LMS<br/>
                    Need help? Contact ${env.companyEmail}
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
  rawHtml?: string;
  attachments?: EmailAttachment[];
}): Promise<{ sent: boolean; id?: string; provider?: string; reason?: string }> {
  if (env.isTest) {
    return {
      sent: false,
      provider: "NONE",
      reason: "External email delivery skipped in test environment",
    };
  }

  const html =
    params.rawHtml ||
    buildAVGOVAEmailHtml({
      recipientName: params.recipientName,
      heading: params.heading,
      body: params.body,
      ctaLabel: params.ctaLabel,
      ctaUrl: params.ctaUrl,
    });

  const logoAttachments = withInlineLogo(params.attachments);

  if (resend) {
    try {
      const result = await resend.emails.send({
        from: env.emailFrom,
        to: params.to,
        subject: params.subject,
        html,
        ...(logoAttachments.length
          ? {
              attachments: logoAttachments.map((att) => ({
                filename: att.filename,
                content: att.content,
                contentType: att.contentType,
                inlineContentId: att.inlineContentId,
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
      attachments: logoAttachments,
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
    subject: "Your Registration is Successful – AVGOVA",
    heading: "Registration Confirmed",
    body: `Thank you for registering with <strong>AVGOVA SOLUTIONS PRIVATE LIMITED</strong>.<br/><br/>
      <strong>Student / Registration ID:</strong> ${params.studentCode}<br/>
      <strong>Selected Course / Program:</strong> ${params.courseName}<br/>
      <strong>Duration:</strong> ${params.courseDuration}<br/><br/>
      Your application has been recorded in our system. You will receive your official Offer Letter, Course Invoice, and LMS Account Activation instructions separately.`,
  });
}

function formatEmailDate(d?: Date | null): string {
  if (!d) return "To Be Confirmed";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function computeEmailEndDate(startDate?: Date | null, duration?: string): Date | null {
  if (!startDate || !duration) return null;
  const lower = duration.toLowerCase();
  const numMatch = lower.match(/(\d+)/);
  if (!numMatch) return null;
  const n = Number(numMatch[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const end = new Date(startDate.getTime());
  if (lower.includes("week")) {
    end.setDate(end.getDate() + n * 7);
    return end;
  }
  if (lower.includes("day")) {
    end.setDate(end.getDate() + n);
    return end;
  }
  end.setMonth(end.getMonth() + n);
  return end;
}

export async function sendOfferLetterEmail(params: {
  to: string;
  studentName: string;
  studentCode: string;
  offerLetterNumber: string;
  courseName: string;
  domainSelected?: string | null;
  collegeName?: string | null;
  courseDuration?: string | null;
  startDate?: Date | null;
  courseId?: string | null;
  pdfBuffer: Buffer;
  fileName: string;
}) {
  const startLabel = formatEmailDate(params.startDate);
  const durationLabel = params.courseDuration || "To Be Confirmed";
  const endDate = computeEmailEndDate(params.startDate, durationLabel);
  const endLabel = endDate ? formatEmailDate(endDate) : "As per schedule";
  const resourcesUrl = params.courseId
    ? `${env.webUrl.replace(/\/$/, "")}/student/courses/${params.courseId}`
    : `${env.webUrl.replace(/\/$/, "")}/student/courses`;

  const offerHtml = `
  <!DOCTYPE html>
  <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <style>
        @media only screen and (max-width: 680px) {
          .offer-shell { padding: 16px 8px !important; }
          .offer-card { width: 100% !important; }
          .offer-header { padding: 16px 18px !important; }
          .offer-body { padding: 20px 16px !important; font-size: 13.5px !important; }
        }
      </style>
    </head>
    <body style="margin:0;padding:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#1E293B;">
      <table class="offer-shell" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
        <tr>
          <td align="center">
            <table class="offer-card" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#ffffff;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
              <tr>
                <td class="offer-header" style="background:#0B3A5E;padding:18px 28px;border-bottom:4px solid #2E9BD6;">
                  <table cellpadding="0" cellspacing="0" width="100%"><tr>
                    <td style="padding-right:12px;vertical-align:middle;">
                      <img src="cid:${EMAIL_LOGO_CID}" alt="AVGOVA Solutions Private Limited" width="38" height="44" style="display:block;border:0;max-width:38px;height:auto;" />
                    </td>
                    <td style="vertical-align:middle;">
                      <div style="font-size:17px;font-weight:700;color:#ffffff;letter-spacing:0.4px;">AVGOVA SOLUTIONS</div>
                      <div style="font-size:10px;font-weight:600;letter-spacing:1.5px;color:#9CC8E8;margin-top:2px;">PRIVATE LIMITED</div>
                    </td>
                  </tr></table>
                  <div style="font-size:12px;color:#BEE3F8;margin-top:8px;">Offer Letter &amp; Internship Onboarding &middot; ${params.offerLetterNumber}</div>
                </td>
              </tr>
              <tr>
                <td class="offer-body" style="padding:28px;font-size:14px;line-height:1.65;color:#1E293B;">
                  <p style="margin:0 0 14px;">Dear <strong>${params.studentName}</strong>,</p>
                  <p style="margin:0 0 12px;">
                    Thank you for registering with us. We are pleased to inform you that your registration has been successfully completed under our AICTE, MSME and other accredited programmes.
                  </p>
                  <p style="margin:0 0 12px;">
                    Our programme offers opportunities such as Study Scholarships, Stipend-Based Internships, Live Classes, Training, Real-Time Projects and Placement Support.
                  </p>
                  <p style="margin:0 0 20px;">
                    Scholarships and stipends are subject to eligibility criteria and the selection process.
                  </p>

                  <h3 style="margin:18px 0 8px;font-size:14px;font-weight:700;color:#0A5C8E;text-transform:uppercase;">
                    IMPORTANT &ndash; FUTURE PLACEMENT SUPPORT
                  </h3>
                  <p style="margin:0 0 8px;">
                    Please keep our contact details for future reference, especially when you complete your graduation. If you are unable to secure a placement or remain unemployed after graduation, you can contact us at:
                  </p>
                  <ul style="margin:0 0 10px;padding-left:20px;">
                    <li><a href="mailto:hr@avgovasolutions.com" style="color:#0A5C8E;">hr@avgovasolutions.com</a></li>
                    <li><a href="mailto:bala@avgovasolutions.com" style="color:#0A5C8E;">bala@avgovasolutions.com</a></li>
                    <li><a href="mailto:hrofsandeep@avgovasolutions.com" style="color:#0A5C8E;">hrofsandeep@avgovasolutions.com</a></li>
                  </ul>
                  <p style="margin:0 0 18px;">
                    We provide 100% placement assistance in IT and Non-IT domains, subject to skills, eligibility, vacancies and interview performance.
                  </p>

                  <h3 style="margin:18px 0 8px;font-size:14px;font-weight:700;color:#0A5C8E;text-transform:uppercase;">
                    NON-IT JOB DOMAINS
                  </h3>
                  <p style="margin:0 0 18px;">
                    Business Development, Digital Marketing, Human Resource Management, Lead Generation, Sales and Marketing, Market Research, CRM, Entrepreneurship, Financial Management, Operations Management, Talent Acquisition, Recruitment and Social Media Marketing.
                  </p>

                  <h3 style="margin:18px 0 8px;font-size:14px;font-weight:700;color:#0A5C8E;text-transform:uppercase;">
                    CURRENTLY AVAILABLE AICTE INTERNSHIP DOMAINS
                  </h3>
                  <p style="margin:0 0 8px;">
                    AI &amp; Machine Learning, VLSI &amp; Embedded Systems, Human Resources, Lead Generation and Marketing.
                  </p>
                  <p style="margin:0 0 18px;">
                    Explore internship opportunities through the AICTE portal:<br/>
                    <a href="https://internship.aicte-india.org/" style="color:#0A5C8E;text-decoration:underline;">AICTE Internship Portal</a>
                  </p>

                  <h3 style="margin:18px 0 10px;font-size:14px;font-weight:700;color:#0A5C8E;text-transform:uppercase;">
                    YOUR INTERNSHIP DETAILS
                  </h3>
                  <table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;border:1px solid #CBD5E1;margin:0 0 20px;font-size:13.5px;">
                    <tr>
                      <td width="38%" style="border:1px solid #CBD5E1;font-weight:700;background:#F8FAFC;">Student ID</td>
                      <td style="border:1px solid #CBD5E1;">${params.studentCode}</td>
                    </tr>
                    <tr>
                      <td style="border:1px solid #CBD5E1;font-weight:700;background:#F8FAFC;">Name</td>
                      <td style="border:1px solid #CBD5E1;">${params.studentName}</td>
                    </tr>
                    <tr>
                      <td style="border:1px solid #CBD5E1;font-weight:700;background:#F8FAFC;">College</td>
                      <td style="border:1px solid #CBD5E1;">${params.collegeName || "&mdash;"}</td>
                    </tr>
                    <tr>
                      <td style="border:1px solid #CBD5E1;font-weight:700;background:#F8FAFC;">Domain</td>
                      <td style="border:1px solid #CBD5E1;">${params.domainSelected || params.courseName}</td>
                    </tr>
                    <tr>
                      <td style="border:1px solid #CBD5E1;font-weight:700;background:#F8FAFC;">Start Date</td>
                      <td style="border:1px solid #CBD5E1;">${startLabel}</td>
                    </tr>
                    <tr>
                      <td style="border:1px solid #CBD5E1;font-weight:700;background:#F8FAFC;">Duration</td>
                      <td style="border:1px solid #CBD5E1;">${durationLabel}</td>
                    </tr>
                    <tr>
                      <td style="border:1px solid #CBD5E1;font-weight:700;background:#F8FAFC;">End Date</td>
                      <td style="border:1px solid #CBD5E1;">${endLabel}</td>
                    </tr>
                  </table>

                  <h3 style="margin:18px 0 10px;font-size:14px;font-weight:700;color:#0A5C8E;text-transform:uppercase;">
                    YOUR DOMAIN-SPECIFIC RESOURCES
                  </h3>
                  <p style="margin:0 0 14px;">
                    <a href="${resourcesUrl}" style="background:#0A5C8E;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block;">Access Your Resources</a>
                  </p>
                  <p style="margin:0 0 14px;">
                    <strong>Attachment:</strong> Your personalised internship offer letter is attached as a PDF.
                  </p>
                  <p style="margin:0 0 14px;">
                    Make the best use of these opportunities, improve your skills and build a successful career with us.
                  </p>
                  <p style="margin:0 0 4px;">Thank you for choosing AVGOVA SOLUTIONS PRIVATE LIMITED.</p>
                  <p style="margin:0 0 18px;">Happy Learning &amp; All the Best for Your Future!</p>
                  <p style="margin:0;">
                    Regards,<br/>
                    <strong>HR Team</strong><br/>
                    AVGOVA SOLUTIONS PRIVATE LIMITED
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`;

  return sendEmailNotification({
    to: params.to,
    recipientName: params.studentName,
    subject: "Your Offer Letter – AVGOVA",
    heading: "Official Offer / Admission Letter",
    body: "",
    rawHtml: offerHtml,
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
  paidAmountFormatted?: string;
  invoiceStatus: string;
  dueDateFormatted: string;
  pdfBuffer: Buffer;
  fileName: string;
}) {
  const isPaid = params.invoiceStatus === "PAID";
  return sendEmailNotification({
    to: params.to,
    recipientName: params.studentName,
    subject: "Your Course Invoice – AVGOVA",
    heading: isPaid ? "Course Payment Invoice & Receipt" : "Course Fee Invoice",
    body: isPaid
      ? `Please find attached your invoice (<strong>${params.invoiceNumber}</strong>) for <strong>${params.courseName}</strong>.<br/><br/>
        <strong>Student ID:</strong> ${params.studentCode}<br/>
        <strong>Amount Paid:</strong> ${params.paidAmountFormatted || params.totalAmountFormatted}<br/>
        <strong>Status:</strong> PAID (No Pending Balance)<br/><br/>
        Thank you for your payment. You can also download this invoice anytime from your AVGOVA Student Portal.`
      : `Please find attached your invoice (<strong>${params.invoiceNumber}</strong>) for <strong>${params.courseName}</strong>.<br/><br/>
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
    subject: "Your LMS Account is Ready – AVGOVA",
    heading: "Activate Your AVGOVA LMS Account",
    body: `Your AVGOVA LMS student profile has been provisioned.<br/><br/>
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
    subject: "Your AVGOVA LMS Verification OTP",
    heading: "Email Verification OTP",
    body: `Use the following one-time verification code to complete your AVGOVA LMS account activation:<br/><br/>
      <div style="font-size:24px;font-weight:700;letter-spacing:4px;color:#0B3A5E;">${params.otpCode}</div><br/>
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
        subject: params.emailSubject || `${params.title} | AVGOVA LMS`,
        heading: params.title,
        body: params.body,
        ctaLabel: params.ctaLabel,
        ctaUrl: params.linkUrl ? `${env.webUrl}${params.linkUrl}` : undefined,
      });
    }
  }

  return notification;
}
