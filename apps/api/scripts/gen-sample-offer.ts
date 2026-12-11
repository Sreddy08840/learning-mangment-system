import fs from "node:fs";
import {
  generateOfferLetterPdfBuffer,
  generateInvoicePdfBuffer,
} from "../src/services/document.service";

async function main() {
  const offer = await generateOfferLetterPdfBuffer({
    offerLetterNumber: "AVX-OFR-2026-DEMO",
    studentCode: "AVX-STU-2026-DEMO",
    studentName: "Demo Student",
    email: "demo.student@example.com",
    mobileNumber: "+91-9000000000",
    collegeName: "Demo College",
    collegeType: "Engineering",
    rollNumber: "DEMO123",
    courseName: "Full Stack Web Development",
    courseDuration: "6 Months",
    startDate: new Date("2026-01-05"),
    issueDate: new Date("2025-12-10"),
  });
  fs.writeFileSync("sample-offer-letter.pdf", offer);
  console.log("Wrote sample-offer-letter.pdf", offer.length, "bytes");

  const invoice = await generateInvoicePdfBuffer({
    invoiceNumber: "AVX-INV-2026-DEMO",
    invoiceDate: new Date("2025-12-10"),
    dueDate: new Date("2025-12-24"),
    studentCode: "AVX-STU-2026-DEMO",
    studentName: "Demo Student",
    email: "demo.student@example.com",
    mobileNumber: "+91-9000000000",
    collegeName: "Demo College",
    address: "Bengaluru, India",
    courseName: "Full Stack Web Development",
    courseDuration: "6 Months",
    courseFee: 25000,
    discountAmount: 0,
    taxPercent: 18,
    taxAmount: 4500,
    totalAmount: 29500,
    paidAmount: 0,
    currency: "INR",
    status: "PENDING",
  });
  fs.writeFileSync("sample-invoice.pdf", invoice);
  console.log("Wrote sample-invoice.pdf", invoice.length, "bytes");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
