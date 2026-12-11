import fs from "node:fs";
import { buildAVGOVAEmailHtml } from "../src/services/notification.service";

const html = buildAVGOVAEmailHtml({
  recipientName: "Demo Student",
  heading: "Your Offer Letter is Ready",
  body: "Dear student, your offer letter and invoice have been generated. <strong>Student ID:</strong> AVX-STU-2026-DEMO<br/><strong>Course:</strong> Full Stack Web Development",
  ctaLabel: "Open Student Portal",
  ctaUrl: "http://localhost:3000/student/login",
});
fs.writeFileSync("email-preview.html", html);
console.log("Wrote email-preview.html");
