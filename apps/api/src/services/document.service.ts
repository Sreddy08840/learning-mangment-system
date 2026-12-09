import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { env } from "../config/env";
import { LOCAL_UPLOAD_ROOT } from "./storage.service";

export const LOCAL_DOCUMENTS_ROOT = path.join(LOCAL_UPLOAD_ROOT, "documents");

export function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9-]+/g, "_")
    .replace(/^_+|_+$/g, "") || "Student";
}

export function buildOfferLetterFileName(studentCode: string, studentName: string): string {
  return `Offer_Letter_${sanitizeFileSegment(studentCode)}_${sanitizeFileSegment(studentName)}.pdf`;
}

export function buildInvoiceFileName(studentCode: string, invoiceNumber: string): string {
  return `Invoice_${sanitizeFileSegment(studentCode)}_${sanitizeFileSegment(invoiceNumber)}.pdf`;
}

export function saveDocumentLocally(
  registrationId: string,
  fileName: string,
  buffer: Buffer,
): string {
  const safeRegId = registrationId.replace(/[^a-zA-Z0-9_-]/g, "");
  const dir = path.join(LOCAL_DOCUMENTS_ROOT, safeRegId);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, path.basename(fileName));
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

export function resolveLocalDocumentPath(localPath: string | null | undefined): string | null {
  if (!localPath) return null;
  const resolved = path.resolve(localPath);
  if (!resolved.startsWith(LOCAL_DOCUMENTS_ROOT)) {
    return null;
  }
  return fs.existsSync(resolved) ? resolved : null;
}

function formatPdfDate(d?: Date | null): string {
  if (!d) return "To Be Confirmed";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatMoney(amount: number, currency: string): string {
  const symbol = currency === "INR" ? "INR " : `${currency} `;
  return `${symbol}${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function drawAvigenxLetterhead(doc: PDFKit.PDFDocument, subtitle: string) {
  const pageWidth = doc.page.width;

  // Top navy letterhead banner
  doc.rect(0, 0, pageWidth, 96).fill("#14213D");
  doc.rect(0, 96, pageWidth, 4).fill("#06B6D4");

  // Vector emblem mark on left
  doc.roundedRect(44, 24, 46, 46, 8).fill("#2563EB");
  doc
    .fillColor("#FFFFFF")
    .font("Helvetica-Bold")
    .fontSize(20)
    .text("AX", 44, 37, { width: 46, align: "center" });

  // Company Title & Tagline
  doc
    .fillColor("#FFFFFF")
    .font("Helvetica-Bold")
    .fontSize(19)
    .text("AVIGENX SOLUTIONS", 104, 24);
  doc
    .fillColor("#06B6D4")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text("AVIGENX LMS  •  LEARN. BUILD. GROW.", 104, 48);
  doc
    .fillColor("#CBD5E1")
    .font("Helvetica")
    .fontSize(8.5)
    .text(
      `${env.companyAddress}  |  ${env.companyPhone}  |  support@avigenxsolutions.com`,
      104,
      64,
      { width: pageWidth - 150 },
    );

  // Document type pill on right
  doc
    .roundedRect(pageWidth - 178, 28, 134, 26, 4)
    .fill("#0F172A");
  doc
    .fillColor("#06B6D4")
    .font("Helvetica-Bold")
    .fontSize(9)
    .text(subtitle.toUpperCase(), pageWidth - 178, 36, {
      width: 134,
      align: "center",
    });
}

function drawFooterContact(doc: PDFKit.PDFDocument) {
  const pageHeight = doc.page.height;
  const pageWidth = doc.page.width;
  doc
    .moveTo(44, pageHeight - 58)
    .lineTo(pageWidth - 44, pageHeight - 58)
    .lineWidth(0.75)
    .strokeColor("#CBD5E1")
    .stroke();
  doc
    .fillColor("#64748B")
    .font("Helvetica")
    .fontSize(8.5)
    .text(
      `Avigenx Solutions  •  ${env.companyWebsite}  •  support@avigenxsolutions.com  •  ${env.companyPhone}`,
      44,
      pageHeight - 46,
      { width: pageWidth - 88, align: "center" },
    );
  doc
    .fillColor("#94A3B8")
    .fontSize(7.5)
    .text(
      "This is an electronically generated official document from Avigenx Solutions LMS.",
      44,
      pageHeight - 33,
      { width: pageWidth - 88, align: "center" },
    );
}

export interface OfferLetterPdfParams {
  offerLetterNumber: string;
  studentCode: string;
  studentName: string;
  email: string;
  mobileNumber?: string | null;
  collegeName?: string | null;
  rollNumber?: string | null;
  courseName: string;
  courseDuration: string;
  startDate?: Date | null;
  issueDate: Date;
}

export function generateOfferLetterPdfBuffer(params: OfferLetterPdfParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 44,
    });

    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 88;

    drawAvigenxLetterhead(doc, "Offer Letter");

    // Reference & Date Row
    let y = 120;
    doc
      .fillColor("#0F172A")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(`Offer Letter No: ${params.offerLetterNumber}`, 44, y);
    doc
      .fillColor("#475569")
      .font("Helvetica")
      .fontSize(10)
      .text(`Issue Date: ${formatPdfDate(params.issueDate)}`, 44, y, {
        width: contentWidth,
        align: "right",
      });

    y += 28;
    doc
      .fillColor("#14213D")
      .font("Helvetica-Bold")
      .fontSize(16)
      .text("OFFICIAL ADMISSION & PROGRAM OFFER LETTER", 44, y, {
        width: contentWidth,
        align: "center",
      });

    y += 28;
    // Candidate Summary Card
    doc
      .roundedRect(44, y, contentWidth, 94, 6)
      .fillAndStroke("#F8FAFC", "#E2E8F0");

    const leftX = 58;
    const rightX = 315;
    doc.fillColor("#64748B").font("Helvetica-Bold").fontSize(8.5);
    doc.text("STUDENT NAME", leftX, y + 12);
    doc.text("STUDENT ID", rightX, y + 12);
    doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(10.5);
    doc.text(params.studentName, leftX, y + 24, { width: 240 });
    doc.text(params.studentCode, rightX, y + 24, { width: 220 });

    doc.fillColor("#64748B").font("Helvetica-Bold").fontSize(8.5);
    doc.text("EMAIL ADDRESS", leftX, y + 48);
    doc.text("INSTITUTION / ROLL NO.", rightX, y + 48);
    doc.fillColor("#334155").font("Helvetica").fontSize(9.5);
    doc.text(params.email, leftX, y + 60, { width: 240 });
    const collegeLine = [params.collegeName, params.rollNumber ? `Roll: ${params.rollNumber}` : null]
      .filter(Boolean)
      .join(" | ") || "Registered Candidate";
    doc.text(collegeLine, rightX, y + 60, { width: 220 });

    y += 114;
    doc.fillColor("#0F172A").font("Helvetica").fontSize(10.5).lineGap(3);
    doc.text(`Dear ${params.studentName},`, 44, y);
    y += 20;
    doc.text(
      `Congratulations! On behalf of Avigenx Solutions, we are pleased to extend this formal offer of admission into the "${params.courseName}" program. Your academic and technical registration has been recorded in the Avigenx LMS.`,
      44,
      y,
      { width: contentWidth, align: "justify" },
    );

    y += 56;
    // Program Details Table
    doc
      .roundedRect(44, y, contentWidth, 88, 6)
      .fillAndStroke("#EFF6FF", "#BFDBFE");

    doc.fillColor("#14213D").font("Helvetica-Bold").fontSize(10);
    doc.text("PROGRAM & ENROLLMENT DETAILS", 58, y + 12);

    doc.font("Helvetica").fontSize(9.5).fillColor("#1E293B");
    doc.text(`Course / Internship Program:`, 58, y + 32);
    doc.font("Helvetica-Bold").text(params.courseName, 230, y + 32, { width: 300 });

    doc.font("Helvetica").text(`Program Duration:`, 58, y + 50);
    doc.font("Helvetica-Bold").text(params.courseDuration, 230, y + 50, { width: 300 });

    doc.font("Helvetica").text(`Joining / Start Date:`, 58, y + 68);
    doc.font("Helvetica-Bold").text(formatPdfDate(params.startDate), 230, y + 68, { width: 300 });

    y += 108;
    doc.fillColor("#14213D").font("Helvetica-Bold").fontSize(10.5).text("Terms & Conditions", 44, y);
    y += 18;
    const terms = [
      "1. LMS Account Activation: Activate your Avigenx LMS account using your registered email and the secure activation link sent to you.",
      "2. Tuition & Verification: For paid programs, course enrollment becomes active upon verification of the corresponding invoice payment via Razorpay or authorized Avigenx administrator confirmation.",
      "3. Academic Integrity: Participants must uphold Avigenx Solutions standards for assignments, quizzes, and live project deliverables.",
      "4. Certification Eligibility: Certificates are issued upon 100% curriculum completion and passing all required assessments.",
    ];
    doc.fillColor("#334155").font("Helvetica").fontSize(9).lineGap(2);
    for (const term of terms) {
      doc.text(term, 44, y, { width: contentWidth });
      y += 24;
    }

    // Signatory block
    const sigY = Math.max(y + 18, 645);
    doc.fillColor("#0F172A").font("Helvetica").fontSize(9.5).text("For Avigenx Solutions,", 44, sigY);
    doc
      .moveTo(44, sigY + 42)
      .lineTo(220, sigY + 42)
      .lineWidth(0.8)
      .strokeColor("#64748B")
      .stroke();
    doc.fillColor("#14213D").font("Helvetica-Bold").fontSize(10).text(env.signatoryName, 44, sigY + 48);
    doc.fillColor("#475569").font("Helvetica").fontSize(8.5).text(env.signatoryTitle, 44, sigY + 62);
    doc.text("Authorized Signatory", 44, sigY + 74);

    drawFooterContact(doc);
    doc.end();
  });
}

export interface InvoicePdfParams {
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate: Date;
  studentCode: string;
  studentName: string;
  email: string;
  mobileNumber?: string | null;
  collegeName?: string | null;
  address?: string | null;
  courseName: string;
  courseDuration: string;
  courseFee: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  currency: string;
  status: "PENDING" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
}

export function generateInvoicePdfBuffer(params: InvoicePdfParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 44,
    });

    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 88;

    drawAvigenxLetterhead(doc, "Tax / Fee Invoice");

    let y = 122;
    // Invoice Metadata + Status Badge
    doc.fillColor("#14213D").font("Helvetica-Bold").fontSize(16).text("INVOICE", 44, y);

    const statusColors: Record<InvoicePdfParams["status"], { bg: string; fg: string; label: string }> = {
      PENDING: { bg: "#FEF3C7", fg: "#92400E", label: "PAYMENT PENDING" },
      PARTIALLY_PAID: { bg: "#DBEAFE", fg: "#1E40AF", label: "PARTIALLY PAID" },
      PAID: { bg: "#D1FAE5", fg: "#065F46", label: "PAID" },
      CANCELLED: { bg: "#FEE2E2", fg: "#991B1B", label: "CANCELLED" },
    };
    const badge = statusColors[params.status];
    doc.roundedRect(pageWidth - 180, y - 2, 136, 22, 4).fill(badge.bg);
    doc
      .fillColor(badge.fg)
      .font("Helvetica-Bold")
      .fontSize(9)
      .text(badge.label, pageWidth - 180, y + 4, { width: 136, align: "center" });

    y += 30;
    // Two-column billing block
    doc.roundedRect(44, y, contentWidth, 108, 6).fillAndStroke("#F8FAFC", "#E2E8F0");

    doc.fillColor("#64748B").font("Helvetica-Bold").fontSize(8.5);
    doc.text("BILLED TO", 58, y + 12);
    doc.text("INVOICE DETAILS", 320, y + 12);

    doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(10.5).text(params.studentName, 58, y + 26, { width: 245 });
    doc.fillColor("#334155").font("Helvetica").fontSize(9);
    doc.text(`Student ID: ${params.studentCode}`, 58, y + 42, { width: 245 });
    doc.text(`Email: ${params.email}`, 58, y + 55, { width: 245 });
    if (params.mobileNumber) {
      doc.text(`Phone: ${params.mobileNumber}`, 58, y + 68, { width: 245 });
    }
    if (params.address || params.collegeName) {
      doc.text(params.address || params.collegeName || "", 58, y + 81, { width: 245 });
    }

    doc.fillColor("#334155").font("Helvetica").fontSize(9);
    doc.text(`Invoice Number:`, 320, y + 28);
    doc.font("Helvetica-Bold").text(params.invoiceNumber, 420, y + 28, { width: 120, align: "right" });
    doc.font("Helvetica").text(`Invoice Date:`, 320, y + 44);
    doc.font("Helvetica-Bold").text(formatPdfDate(params.invoiceDate), 420, y + 44, { width: 120, align: "right" });
    doc.font("Helvetica").text(`Payment Due Date:`, 320, y + 60);
    doc.font("Helvetica-Bold").text(formatPdfDate(params.dueDate), 420, y + 60, { width: 120, align: "right" });
    if (env.companyGstin) {
      doc.font("Helvetica").text(`GSTIN:`, 320, y + 76);
      doc.font("Helvetica-Bold").text(env.companyGstin, 420, y + 76, { width: 120, align: "right" });
    }

    y += 130;
    // Line Items Header
    doc.rect(44, y, contentWidth, 26).fill("#14213D");
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9);
    doc.text("DESCRIPTION", 56, y + 8);
    doc.text("DURATION", 300, y + 8, { width: 80, align: "center" });
    doc.text("AMOUNT", 400, y + 8, { width: 138, align: "right" });

    y += 26;
    doc.rect(44, y, contentWidth, 42).fillAndStroke("#FFFFFF", "#E2E8F0");
    doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(10);
    doc.text(params.courseName, 56, y + 10, { width: 235 });
    doc.fillColor("#64748B").font("Helvetica").fontSize(8.5).text("Avigenx LMS Program Enrollment Fee", 56, y + 25);
    doc.fillColor("#334155").font("Helvetica").fontSize(9.5).text(params.courseDuration, 300, y + 15, { width: 80, align: "center" });
    doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(10).text(formatMoney(params.courseFee, params.currency), 400, y + 15, { width: 138, align: "right" });

    y += 58;
    // Totals Box
    const totalsX = 310;
    const totalsW = pageWidth - 44 - totalsX;

    const addTotalRow = (label: string, value: string, bold = false, highlight = false) => {
      if (highlight) {
        doc.rect(totalsX, y - 4, totalsW, 24).fill("#EFF6FF");
      }
      doc
        .fillColor(highlight ? "#14213D" : "#334155")
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(highlight ? 10.5 : 9.5);
      doc.text(label, totalsX + 8, y + 2);
      doc.text(value, totalsX + 8, y + 2, { width: totalsW - 16, align: "right" });
      y += 22;
    };

    addTotalRow("Course Fee", formatMoney(params.courseFee, params.currency));
    if (params.discountAmount > 0) {
      addTotalRow("Discount", `- ${formatMoney(params.discountAmount, params.currency)}`);
    }
    if (params.taxPercent > 0 || params.taxAmount > 0) {
      addTotalRow(`Tax (${params.taxPercent}%)`, formatMoney(params.taxAmount, params.currency));
    }
    addTotalRow("Total Amount", formatMoney(params.totalAmount, params.currency), true, true);
    if (params.paidAmount > 0) {
      addTotalRow("Amount Paid", formatMoney(params.paidAmount, params.currency));
      const balance = Math.max(0, params.totalAmount - params.paidAmount);
      addTotalRow("Balance Due", formatMoney(balance, params.currency), true);
    }

    y += 20;
    // Payment Instructions
    doc.roundedRect(44, y, contentWidth, 86, 6).fillAndStroke("#F8FAFC", "#E2E8F0");
    doc.fillColor("#14213D").font("Helvetica-Bold").fontSize(10).text("Payment Instructions", 58, y + 12);
    doc
      .fillColor("#334155")
      .font("Helvetica")
      .fontSize(9)
      .lineGap(2)
      .text(env.paymentInstructions, 58, y + 30, { width: contentWidth - 28 });
    doc
      .fillColor("#64748B")
      .fontSize(8.5)
      .text(
        `Note: Invoices are marked PAID only after payment gateway verification or authorized Avigenx administrator confirmation.`,
        58,
        y + 62,
        { width: contentWidth - 28 },
      );

    drawFooterContact(doc);
    doc.end();
  });
}
