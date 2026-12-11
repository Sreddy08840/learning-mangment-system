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

function resolveAssetPath(fileName: string): string | null {
  const candidates = [
    path.resolve(__dirname, "../../assets", fileName),
    path.resolve(__dirname, "../assets", fileName),
    path.resolve(process.cwd(), "assets", fileName),
    path.resolve(process.cwd(), "apps/api/assets", fileName),
    path.resolve(process.cwd(), "apps/web/public/images", fileName),
    path.resolve(__dirname, "../../../web/public/images", fileName),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function formatPdfDate(d?: Date | null): string {
  if (!d) return "To Be Confirmed";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function computeEndDate(startDate?: Date | null, duration?: string): Date | null {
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

function formatMoney(amount: number, currency: string): string {
  const symbol = currency === "INR" ? "INR " : `${currency} `;
  return `${symbol}${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function drawDocumentHeader(doc: PDFKit.PDFDocument, pillLabel: string) {
  const pageWidth = doc.page.width;

  const headerGrad = doc.linearGradient(0, 0, pageWidth, 115);
  headerGrad
    .stop(0, "#F0F7FC")
    .stop(0.45, "#C2E0F4")
    .stop(0.78, "#7FB6DE")
    .stop(1, "#3E8FC4");

  doc.save();
  doc
    .moveTo(0, 0)
    .lineTo(pageWidth, 0)
    .lineTo(pageWidth, 118)
    .bezierCurveTo(pageWidth * 0.72, 102, pageWidth * 0.36, 122, 0, 106)
    .closePath()
    .fill(headerGrad);

  const cornerGrad = doc.linearGradient(pageWidth * 0.55, 0, pageWidth, 112);
  cornerGrad.stop(0, "#3E8FC4").stop(1, "#0A5C8E");
  doc
    .opacity(0.32)
    .moveTo(pageWidth * 0.52, 0)
    .lineTo(pageWidth, 0)
    .lineTo(pageWidth, 94)
    .bezierCurveTo(pageWidth * 0.86, 60, pageWidth * 0.7, 25, pageWidth * 0.52, 0)
    .closePath()
    .fill(cornerGrad);
  doc.restore();

  const iconPath = resolveAssetPath("avgova-logo.png");
  if (iconPath) {
    doc.image(iconPath, 42, 22, { height: 58 });
  } else {
    doc.roundedRect(44, 24, 48, 48, 8).fill("#0A5C8E");
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(20).text("A", 44, 38, {
      width: 48,
      align: "center",
    });
  }

  doc
    .moveTo(110, 22)
    .lineTo(110, 82)
    .lineWidth(1.5)
    .strokeColor("#0B3A5E")
    .stroke();

  doc
    .fillColor("#0B3A5E")
    .font("Helvetica-Bold")
    .fontSize(17)
    .text(env.companyName, 124, 24, { width: 330 });
  doc
    .fillColor("#475569")
    .font("Helvetica")
    .fontSize(9)
    .lineGap(1.5)
    .text(env.companyAddress, 124, 50, { width: 320 });

  const pillW = 196;
  const pillX = (pageWidth - pillW) / 2;
  doc.roundedRect(pillX, 134, pillW, 30, 15).fill("#0A5C8E");
  doc
    .fillColor("#FFFFFF")
    .font("Helvetica-Bold")
    .fontSize(14)
    .text(pillLabel.toUpperCase(), pillX, 143, {
      width: pillW,
      align: "center",
    });
}

function drawWatermark(doc: PDFKit.PDFDocument) {
  const iconPath = resolveAssetPath("avgova-logo.png");
  if (!iconPath) return;
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  doc.save();
  doc.opacity(0.08);
  const wmHeight = 250;
  const wmWidth = 215;
  doc.image(iconPath, (pageWidth - wmWidth) / 2, (pageHeight - wmHeight) / 2 + 45, {
    height: wmHeight,
  });
  doc.restore();
}

function drawDocumentFooterWave(doc: PDFKit.PDFDocument) {
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;

  doc.save();
  const waveGrad = doc.linearGradient(0, pageHeight - 70, pageWidth, pageHeight);
  waveGrad.stop(0, "#0A3D5E").stop(0.5, "#1E7FB8").stop(1, "#57B8E6");

  doc
    .moveTo(0, pageHeight - 54)
    .bezierCurveTo(
      pageWidth * 0.28,
      pageHeight - 24,
      pageWidth * 0.68,
      pageHeight - 78,
      pageWidth,
      pageHeight - 42,
    )
    .lineTo(pageWidth, pageHeight)
    .lineTo(0, pageHeight)
    .closePath()
    .fill(waveGrad);

  doc
    .opacity(0.4)
    .moveTo(0, pageHeight - 30)
    .bezierCurveTo(
      pageWidth * 0.3,
      pageHeight - 62,
      pageWidth * 0.65,
      pageHeight - 10,
      pageWidth,
      pageHeight - 48,
    )
    .lineTo(pageWidth, pageHeight)
    .lineTo(0, pageHeight)
    .closePath()
    .fill("#0A3D5E");
  doc.restore();

  doc
    .fillColor("#FFFFFF")
    .font("Helvetica")
    .fontSize(7.8)
    .text(
      `${env.companyName}  •  ${env.companyWebsite}  •  ${env.companyEmail}  •  ${env.companyPhone}`,
      44,
      pageHeight - 19,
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
  collegeType?: string | null;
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
    const pageHeight = doc.page.height;
    const contentWidth = pageWidth - 88;

    drawDocumentHeader(doc, "OFFER LETTER");
    drawWatermark(doc);

    let y = 174;
    doc
      .fillColor("#0A5C8E")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text(`Offer Letter No: ${params.offerLetterNumber}`, 44, y);
    doc
      .fillColor("#475569")
      .font("Helvetica")
      .fontSize(9)
      .text(`Issue Date: ${formatPdfDate(params.issueDate)}`, 44, y, {
        width: contentWidth,
        align: "right",
      });

    y += 18;
    const tableRows: Array<[string, string]> = [
      ["Student Name", params.studentName],
      ["Student ID", params.studentCode],
      ["Roll Number", params.rollNumber || "—"],
      ["College Name", params.collegeName || "—"],
      ["College Type", params.collegeType || "—"],
    ];

    const labelColW = 155;
    const valueColW = contentWidth - labelColW;
    const rowH = 22;

    for (const [label, value] of tableRows) {
      doc.rect(44, y, labelColW, rowH).fill("#0A5C8E");
      doc.rect(44 + labelColW, y, valueColW, rowH).fillAndStroke("#FFFFFF", "#0A5C8E");
      doc
        .moveTo(44, y + rowH)
        .lineTo(44 + labelColW, y + rowH)
        .lineWidth(0.5)
        .strokeColor("#7FB6DE")
        .stroke();

      doc
        .fillColor("#FFFFFF")
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .text(label, 56, y + 6, { width: labelColW - 20 });
      doc
        .fillColor("#0F172A")
        .font("Helvetica")
        .fontSize(9.5)
        .text(value, 44 + labelColW + 14, y + 6, { width: valueColW - 24 });

      y += rowH;
    }

    doc
      .rect(44, y - tableRows.length * rowH, contentWidth, tableRows.length * rowH)
      .lineWidth(1)
      .strokeColor("#0A5C8E")
      .stroke();

    y += 22;
    doc.fillColor("#0F172A").font("Helvetica").fontSize(10.5).lineGap(3.5);
    doc.text("Dear ", 44, y, { continued: true });
    doc.font("Helvetica-Bold").text(`${params.studentName},`);

    y += 24;
    doc.font("Helvetica").fontSize(10.2).lineGap(3.5);
    doc
      .text("We are pleased to extend to you an offer for a program / internship in ", 44, y, {
        width: contentWidth,
        align: "justify",
        continued: true,
      })
      .font("Helvetica-Bold")
      .text(params.courseName, { continued: true })
      .font("Helvetica")
      .text(
        " at AVGOVA SOLUTIONS PRIVATE LIMITED. This program is designed to provide you with an invaluable learning experience, hands-on engineering exposure, and the opportunity to learn alongside industry mentors.",
        { align: "justify" },
      );

    y += 72;
    const startLabel = formatPdfDate(params.startDate);
    const computedEnd = computeEndDate(params.startDate, params.courseDuration);
    const endClause = computedEnd ? `, concluding on ${formatPdfDate(computedEnd)}` : "";

    doc
      .font("Helvetica")
      .text("The program is set to commence on ", 44, y, {
        width: contentWidth,
        align: "justify",
        continued: true,
      })
      .font("Helvetica-Bold")
      .text(startLabel, { continued: true })
      .font("Helvetica")
      .text(" and will have a duration of ", { continued: true })
      .font("Helvetica-Bold")
      .text(params.courseDuration, { continued: true })
      .font("Helvetica")
      .text(
        `${endClause}. Please note that this schedule may be adjusted based on academic milestones or by mutual agreement. Participants must adhere to AVGOVA SOLUTIONS PRIVATE LIMITED curriculum, assessment, and LMS participation guidelines.`,
        { align: "justify" },
      );

    y += 76;
    doc.font("Helvetica").text(
      `As a registered learner/intern, you will not be classified as an employee of AVGOVA SOLUTIONS PRIVATE LIMITED and will not receive any salary, wages, or monetary compensation. Activate your AVGOVA LMS account via your registered email (${params.email}) to access course modules and verify any applicable fee invoice.`,
      44,
      y,
      { width: contentWidth, align: "justify" },
    );

    const sigImgPath = resolveAssetPath("sigture.png");
    const sigTop = Math.min(Math.max(doc.y + 30, y + 90), pageHeight - 250);
    if (sigImgPath) {
      doc.image(sigImgPath, 44, sigTop, { width: 140, height: 70 });
    }
    const sigLineY = sigTop + (sigImgPath ? 82 : 26);
    doc
      .moveTo(44, sigLineY)
      .lineTo(200, sigLineY)
      .lineWidth(0.8)
      .strokeColor("#0A5C8E")
      .stroke();
    doc
      .fillColor("#312E81")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("Authorised Signatory", 44, sigLineY + 8);
    doc
      .fillColor("#475569")
      .font("Helvetica")
      .fontSize(9)
      .text("HR Department", 44, sigLineY + 24);
    doc
      .fillColor("#0B3A5E")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text(env.companyName.toUpperCase(), 44, sigLineY + 40);

    doc
      .fillColor("#0B3A5E")
      .font("Helvetica-Bold")
      .fontSize(12)
      .text("We look forward to having you on board!", 44, pageHeight - 98, {
        width: contentWidth,
        align: "center",
      });
    doc
      .fillColor("#0A5C8E")
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .text(`Team ${env.companyShortName}`, 44, pageHeight - 81, {
        width: contentWidth,
        align: "center",
      });

    drawDocumentFooterWave(doc);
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
    const pageHeight = doc.page.height;
    const contentWidth = pageWidth - 88;

    drawDocumentHeader(doc, "INVOICE");
    drawWatermark(doc);

    let y = 176;
    doc
      .fillColor("#0A5C8E")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(`Invoice Number: ${params.invoiceNumber}`, 44, y);

    const statusColors: Record<
      InvoicePdfParams["status"],
      { bg: string; fg: string; label: string }
    > = {
      PENDING: { bg: "#FEF3C7", fg: "#92400E", label: "PAYMENT PENDING" },
      PARTIALLY_PAID: { bg: "#DBEAFE", fg: "#1E40AF", label: "PARTIALLY PAID" },
      PAID: { bg: "#D1FAE5", fg: "#065F46", label: "PAID" },
      CANCELLED: { bg: "#FEE2E2", fg: "#991B1B", label: "CANCELLED" },
    };
    const badge = statusColors[params.status];
    doc.roundedRect(pageWidth - 180, y - 4, 136, 22, 11).fill(badge.bg);
    doc
      .fillColor(badge.fg)
      .font("Helvetica-Bold")
      .fontSize(8.8)
      .text(badge.label, pageWidth - 180, y + 3, { width: 136, align: "center" });

    y += 28;
    doc.roundedRect(44, y, contentWidth, 108, 6).fillAndStroke("#F0F7FC", "#0A5C8E");

    doc.fillColor("#0A5C8E").font("Helvetica-Bold").fontSize(8.5);
    doc.text("BILLED TO", 58, y + 12);
    doc.text("INVOICE DETAILS", 320, y + 12);

    doc
      .fillColor("#0F172A")
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .text(params.studentName, 58, y + 26, { width: 245 });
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
    doc.text("Invoice Date:", 320, y + 28);
    doc.font("Helvetica-Bold").text(formatPdfDate(params.invoiceDate), 420, y + 28, {
      width: 120,
      align: "right",
    });
    doc.font("Helvetica").text("Payment Due Date:", 320, y + 44);
    doc.font("Helvetica-Bold").text(formatPdfDate(params.dueDate), 420, y + 44, {
      width: 120,
      align: "right",
    });
    doc.font("Helvetica").text("Currency:", 320, y + 60);
    doc.font("Helvetica-Bold").text(params.currency, 420, y + 60, {
      width: 120,
      align: "right",
    });
    if (env.companyGstin) {
      doc.font("Helvetica").text("GSTIN:", 320, y + 76);
      doc.font("Helvetica-Bold").text(env.companyGstin, 420, y + 76, {
        width: 120,
        align: "right",
      });
    }

    y += 126;
    doc.rect(44, y, contentWidth, 26).fill("#0A5C8E");
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9);
    doc.text("DESCRIPTION", 56, y + 8);
    doc.text("DURATION", 300, y + 8, { width: 80, align: "center" });
    doc.text("AMOUNT", 400, y + 8, { width: 138, align: "right" });

    y += 26;
    doc.rect(44, y, contentWidth, 44).fillAndStroke("#FFFFFF", "#0A5C8E");
    doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(10);
    doc.text(params.courseName, 56, y + 10, { width: 235 });
    doc
      .fillColor("#64748B")
      .font("Helvetica")
      .fontSize(8.5)
      .text("AVGOVA LMS Program Enrollment Fee", 56, y + 26);
    doc
      .fillColor("#334155")
      .font("Helvetica")
      .fontSize(9.5)
      .text(params.courseDuration, 300, y + 16, { width: 80, align: "center" });
    doc
      .fillColor("#0F172A")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(formatMoney(params.courseFee, params.currency), 400, y + 16, {
        width: 138,
        align: "right",
      });

    y += 60;
    const totalsX = 305;
    const totalsW = pageWidth - 44 - totalsX;

    const addTotalRow = (label: string, value: string, bold = false, highlight = false) => {
      if (highlight) {
        doc.rect(totalsX, y - 4, totalsW, 24).fill("#0A5C8E");
      }
      doc
        .fillColor(highlight ? "#FFFFFF" : "#334155")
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
    const fullyPaid =
      params.status === "PAID" ||
      (params.paidAmount > 0 && params.paidAmount + 0.001 >= params.totalAmount);
    if (params.paidAmount > 0 || fullyPaid) {
      addTotalRow(
        "Amount Paid",
        formatMoney(fullyPaid ? Math.max(params.paidAmount, params.totalAmount) : params.paidAmount, params.currency),
        true,
      );
    }
    if (!fullyPaid) {
      const balance = Math.max(0, params.totalAmount - params.paidAmount);
      addTotalRow("Balance Due", formatMoney(balance, params.currency), true);
    }

    y += 18;
    doc.roundedRect(44, y, contentWidth, 84, 6).fillAndStroke("#F0F7FC", "#BBDCF2");
    const fullyPaidNote =
      params.status === "PAID" ||
      (params.paidAmount > 0 && params.paidAmount + 0.001 >= params.totalAmount);
    doc
      .fillColor("#0A5C8E")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(fullyPaidNote ? "Payment Received" : "Payment Instructions", 58, y + 12);
    doc
      .fillColor("#334155")
      .font("Helvetica")
      .fontSize(9)
      .lineGap(2)
      .text(
        fullyPaidNote
          ? `Payment received in full. Amount paid: ${formatMoney(params.paidAmount, params.currency)}. No balance is pending on this invoice.`
          : env.paymentInstructions,
        58,
        y + 29,
        { width: contentWidth - 28 },
      );
    if (!fullyPaidNote) {
      doc
        .fillColor("#64748B")
        .fontSize(8.3)
        .text(
          "Note: Invoices are marked PAID only after payment gateway verification or authorized AVGOVA administrator confirmation.",
          58,
          y + 58,
          { width: contentWidth - 28 },
        );
    }

    doc
      .fillColor("#0A5C8E")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(`Thank you for learning with Team ${env.companyShortName}!`, 44, pageHeight - 86, {
        width: contentWidth,
        align: "center",
      });

    drawDocumentFooterWave(doc);
    doc.end();
  });
}
