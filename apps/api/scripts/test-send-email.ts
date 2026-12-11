import { sendEmailNotification, isEmailProviderConfigured } from "../src/services/notification.service";
import { env } from "../src/config/env";

async function main() {
  console.log("provider:", JSON.stringify(isEmailProviderConfigured()));
  const to = env.smtpUser || "test@example.com";
  const res = await sendEmailNotification({
    to,
    recipientName: "AVGOVA Test",
    subject: "AVGOVA LMS - Email Delivery Test",
    heading: "Email Delivery Test",
    body: "This is a test email verifying AVGOVA LMS email delivery, inline logo (CID), and SMTP/Resend configuration.",
    ctaLabel: "Open Portal",
    ctaUrl: `${env.webUrl}/student/login`,
  });
  console.log("result:", JSON.stringify(res));
}
main().catch((e) => { console.error("THREW:", e); process.exit(1); });
