import PDFDocument from "pdfkit";

export function generateCertificatePdfBuffer(params: {
  certificateCode: string;
  studentName: string;
  courseTitle: string;
  mentorName: string;
  issuedAt: Date;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      layout: "landscape",
      size: "A4",
      margin: 40,
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const width = doc.page.width;
    const height = doc.page.height;

    // Background & decorative borders
    doc.rect(0, 0, width, height).fill("#F8FAFC");
    doc.lineWidth(6).strokeColor("#0B3A5E").rect(24, 24, width - 48, height - 48).stroke();
    doc.lineWidth(1.5).strokeColor("#2E9BD6").rect(36, 36, width - 72, height - 72).stroke();

    // Header Band
    doc.rect(36, 36, width - 72, 86).fill("#0B3A5E");
    doc
      .fillColor("#FFFFFF")
      .fontSize(24)
      .font("Helvetica-Bold")
      .text("AVGOVA SOLUTIONS PRIVATE LIMITED", 0, 56, { align: "center" });
    doc
      .fillColor("#2E9BD6")
      .fontSize(12)
      .font("Helvetica")
      .text("AVGOVA LMS  •  LEARN. BUILD. GROW.", 0, 88, { align: "center" });

    // Certificate Title
    doc
      .fillColor("#0A5C8E")
      .fontSize(14)
      .font("Helvetica-Bold")
      .text("CERTIFICATE OF COMPLETION", 0, 154, { align: "center", characterSpacing: 2 });

    doc
      .fillColor("#475569")
      .fontSize(14)
      .font("Helvetica")
      .text("This proudly certifies that", 0, 196, { align: "center" });

    // Student Name
    doc
      .fillColor("#0F172A")
      .fontSize(34)
      .font("Helvetica-Bold")
      .text(params.studentName, 60, 228, { align: "center", width: width - 120 });

    doc
      .fillColor("#475569")
      .fontSize(14)
      .font("Helvetica")
      .text("has successfully fulfilled all curriculum, assessment, and completion requirements for", 60, 282, {
        align: "center",
        width: width - 120,
      });

    // Course Title
    doc
      .fillColor("#0B3A5E")
      .fontSize(22)
      .font("Helvetica-Bold")
      .text(params.courseTitle, 70, 316, { align: "center", width: width - 140 });

    // Footer signatures & verification metadata
    const footerY = height - 132;
    doc.moveTo(90, footerY).lineTo(290, footerY).lineWidth(1).strokeColor("#94A3B8").stroke();
    doc
      .fillColor("#0F172A")
      .fontSize(13)
      .font("Helvetica-Bold")
      .text(params.mentorName, 90, footerY + 10, { width: 200, align: "center" });
    doc
      .fillColor("#64748B")
      .fontSize(10)
      .font("Helvetica")
      .text("Course Mentor, AVGOVA SOLUTIONS PRIVATE LIMITED", 90, footerY + 28, { width: 200, align: "center" });

    doc
      .moveTo(width - 290, footerY)
      .lineTo(width - 90, footerY)
      .lineWidth(1)
      .strokeColor("#94A3B8")
      .stroke();
    doc
      .fillColor("#0F172A")
      .fontSize(13)
      .font("Helvetica-Bold")
      .text("AVGOVA Academic Board", width - 290, footerY + 10, { width: 200, align: "center" });
    doc
      .fillColor("#64748B")
      .fontSize(10)
      .font("Helvetica")
      .text(`Issued ${params.issuedAt.toISOString().slice(0, 10)}`, width - 290, footerY + 28, {
        width: 200,
        align: "center",
      });

    doc
      .fillColor("#0A5C8E")
      .fontSize(10)
      .font("Helvetica-Bold")
      .text(`Certificate ID: ${params.certificateCode}`, 0, height - 68, { align: "center" });

    doc.end();
  });
}
