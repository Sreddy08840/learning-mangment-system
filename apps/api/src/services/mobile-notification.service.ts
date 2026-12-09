import { env } from "../config/env";

export type MobileNotificationEvent =
  | "REGISTRATION_CONFIRMATION"
  | "OFFER_LETTER_GENERATED"
  | "INVOICE_GENERATED"
  | "ACCOUNT_ACTIVATION"
  | "ENROLLMENT_CONFIRMED"
  | "MOBILE_OTP";

export interface MobileNotificationResult {
  sent: boolean;
  skipped?: boolean;
  provider: string;
  externalId?: string;
  reason?: string;
}

export function normalizeIndianOrE164Phone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d+]/g, "");
  if (!digits) return null;
  if (digits.startsWith("+") && digits.length >= 10) return digits;
  const onlyDigits = digits.replace(/\D/g, "");
  if (onlyDigits.length === 10) return `+91${onlyDigits}`;
  if (onlyDigits.length >= 11 && onlyDigits.length <= 15) return `+${onlyDigits}`;
  return null;
}

export function isMobileNotificationConfigured(): {
  configured: boolean;
  provider: string;
  reason?: string;
} {
  const provider = env.mobileNotificationProvider;
  if (provider === "FAST2SMS") {
    return env.fast2smsApiKey && !env.fast2smsApiKey.includes("replace_with")
      ? { configured: true, provider }
      : { configured: false, provider, reason: "FAST2SMS_API_KEY is not configured." };
  }
  if (provider === "MSG91") {
    return env.msg91AuthKey && !env.msg91AuthKey.includes("replace_with")
      ? { configured: true, provider }
      : { configured: false, provider, reason: "MSG91_AUTH_KEY is not configured." };
  }
  if (provider === "WHATSAPP_CLOUD") {
    return env.whatsappPhoneNumberId && env.whatsappAccessToken
      ? { configured: true, provider }
      : {
          configured: false,
          provider,
          reason: "WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN is not configured.",
        };
  }
  return {
    configured: false,
    provider: "NONE",
    reason:
      "MOBILE_NOTIFICATION_PROVIDER is not configured (supported: FAST2SMS, MSG91, WHATSAPP_CLOUD).",
  };
}

export function buildMobileNotificationMessage(params: {
  event: MobileNotificationEvent;
  studentName: string;
  studentCode: string;
  courseName: string;
  invoiceNumber?: string | null;
  activationUrl?: string | null;
  otpCode?: string | null;
}): string {
  switch (params.event) {
    case "REGISTRATION_CONFIRMATION":
      return `Avigenx Solutions: Hi ${params.studentName}, your registration (${params.studentCode}) for ${params.courseName} has been received. Check your email for updates.`;
    case "OFFER_LETTER_GENERATED":
      return `Avigenx Solutions: Hi ${params.studentName}, your Offer Letter for ${params.courseName} (${params.studentCode}) has been generated and emailed to you.`;
    case "INVOICE_GENERATED":
      return `Avigenx Solutions: Hi ${params.studentName}, Invoice ${params.invoiceNumber || ""} for ${params.courseName} has been generated and sent to your email.`;
    case "ACCOUNT_ACTIVATION":
      return `Avigenx Solutions: Hi ${params.studentName}, your LMS account (${params.studentCode}) is ready! Activate here: ${params.activationUrl || `${env.webUrl}/student/login`}`;
    case "ENROLLMENT_CONFIRMED":
      return `Avigenx Solutions: Hi ${params.studentName}, your enrollment in ${params.courseName} is now ACTIVE! Sign in at ${env.webUrl}/student/login.`;
    case "MOBILE_OTP":
      return `Avigenx Solutions: Your LMS account verification OTP is ${params.otpCode}. Valid for 10 minutes. Do not share this code.`;
  }
}

export async function sendMobileNotification(params: {
  phone?: string | null;
  whatsappPhone?: string | null;
  consentGranted: boolean;
  message: string;
}): Promise<MobileNotificationResult> {
  if (!params.consentGranted) {
    return {
      sent: false,
      skipped: true,
      provider: env.mobileNotificationProvider,
      reason: "Student notification consent not granted.",
    };
  }

  const config = isMobileNotificationConfigured();
  if (!config.configured) {
    return {
      sent: false,
      skipped: true,
      provider: config.provider,
      reason: config.reason,
    };
  }

  const targetPhone =
    config.provider === "WHATSAPP_CLOUD"
      ? normalizeIndianOrE164Phone(params.whatsappPhone || params.phone)
      : normalizeIndianOrE164Phone(params.phone || params.whatsappPhone);

  if (!targetPhone) {
    return {
      sent: false,
      skipped: true,
      provider: config.provider,
      reason: "No valid mobile/WhatsApp number provided.",
    };
  }

  try {
    if (config.provider === "FAST2SMS") {
      const indian10 = targetPhone.replace(/^\+91/, "").replace(/\D/g, "");
      const resp = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: env.fast2smsApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: "q",
          message: params.message,
          language: "english",
          numbers: indian10,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        return?: boolean;
        request_id?: string;
        message?: string | string[];
      };
      if (!resp.ok || json.return === false) {
        return {
          sent: false,
          provider: "FAST2SMS",
          reason: Array.isArray(json.message)
            ? json.message.join(", ")
            : json.message || `Fast2SMS HTTP ${resp.status}`,
        };
      }
      return { sent: true, provider: "FAST2SMS", externalId: json.request_id };
    }

    if (config.provider === "MSG91") {
      const digitsNoPlus = targetPhone.replace(/^\+/, "");
      const resp = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        headers: {
          authkey: env.msg91AuthKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          template_id: env.msg91TemplateId || undefined,
          sender: env.msg91SenderId,
          short_url: "0",
          mobiles: digitsNoPlus,
          VAR1: params.message,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        type?: string;
        message?: string;
      };
      if (!resp.ok || json.type === "error") {
        return {
          sent: false,
          provider: "MSG91",
          reason: json.message || `MSG91 HTTP ${resp.status}`,
        };
      }
      return { sent: true, provider: "MSG91", externalId: json.message };
    }

    // WHATSAPP_CLOUD
    const waTo = targetPhone.replace(/^\+/, "");
    const resp = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(env.whatsappPhoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.whatsappAccessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: waTo,
          type: "text",
          text: { body: params.message },
        }),
      },
    );
    const json = (await resp.json().catch(() => ({}))) as {
      messages?: Array<{ id: string }>;
      error?: { message?: string };
    };
    if (!resp.ok || json.error) {
      return {
        sent: false,
        provider: "WHATSAPP_CLOUD",
        reason: json.error?.message || `WhatsApp Cloud HTTP ${resp.status}`,
      };
    }
    return {
      sent: true,
      provider: "WHATSAPP_CLOUD",
      externalId: json.messages?.[0]?.id,
    };
  } catch (err) {
    return {
      sent: false,
      provider: config.provider,
      reason: err instanceof Error ? err.message : "Mobile notification request failed",
    };
  }
}
