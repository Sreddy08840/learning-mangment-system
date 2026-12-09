-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "DocumentGenStatus" AS ENUM ('PENDING', 'GENERATED', 'UPLOADED', 'FAILED');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('PENDING', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LmsAccountStatus" AS ENUM ('PENDING_CREATION', 'PENDING_ACTIVATION', 'ACTIVE', 'LINKED_EXISTING', 'FAILED');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('EMAIL_ACTIVATION', 'MOBILE_ACTIVATION');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'REGISTRATION';
ALTER TYPE "NotificationType" ADD VALUE 'OFFER_LETTER';
ALTER TYPE "NotificationType" ADD VALUE 'INVOICE';

-- AlterTable
ALTER TABLE "PlatformSetting" ADD COLUMN     "autoApproveFormRegistrations" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "autoEnrollFreeCourses" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "defaultInvoiceDueDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "defaultTaxPercent" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
ADD COLUMN     "googleDriveFolderId" TEXT,
ADD COLUMN     "googleSheetId" TEXT,
ADD COLUMN     "requirePaymentForPaidCourses" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "address" TEXT,
ADD COLUMN     "collegeName" TEXT,
ADD COLUMN     "collegeType" TEXT,
ADD COLUMN     "notificationConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "qualification" TEXT,
ADD COLUMN     "rollNumber" TEXT,
ADD COLUMN     "whatsappNumber" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "phoneVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "studentCode" TEXT;

-- CreateTable
CREATE TABLE "DomainCourseMapping" (
    "id" TEXT NOT NULL,
    "domainKey" TEXT NOT NULL,
    "domainLabel" TEXT NOT NULL,
    "courseId" TEXT,
    "defaultDurationMonths" INTEGER,
    "defaultFee" DECIMAL(10,2),
    "taxPercent" DECIMAL(5,2),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DomainCourseMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentRegistration" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'GOOGLE_FORM',
    "googleResponseId" TEXT,
    "sheetRowNumber" INTEGER,
    "studentCode" TEXT NOT NULL,
    "userId" TEXT,
    "courseId" TEXT,
    "enrollmentId" TEXT,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "mobileNumber" TEXT,
    "whatsappNumber" TEXT,
    "rollNumber" TEXT,
    "collegeName" TEXT,
    "collegeType" TEXT,
    "qualification" TEXT,
    "address" TEXT,
    "domainSelected" TEXT NOT NULL,
    "courseName" TEXT NOT NULL,
    "courseDuration" TEXT NOT NULL,
    "startDate" TIMESTAMP(3),
    "registrationDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentDetails" TEXT,
    "notificationConsent" BOOLEAN NOT NULL DEFAULT false,
    "rawPayload" JSONB,
    "registrationStatus" "RegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "lmsAccountStatus" "LmsAccountStatus" NOT NULL DEFAULT 'PENDING_CREATION',
    "enrollmentStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "offerLetterNumber" TEXT,
    "offerLetterStatus" "DocumentGenStatus" NOT NULL DEFAULT 'PENDING',
    "offerLetterLocalPath" TEXT,
    "offerLetterDriveFileId" TEXT,
    "offerLetterDriveUrl" TEXT,
    "invoiceNumber" TEXT,
    "invoiceStatus" "InvoiceStatus" NOT NULL DEFAULT 'PENDING',
    "invoiceDocStatus" "DocumentGenStatus" NOT NULL DEFAULT 'PENDING',
    "invoiceLocalPath" TEXT,
    "invoiceDriveFileId" TEXT,
    "invoiceDriveUrl" TEXT,
    "emailDeliveryStatus" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "smsDeliveryStatus" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "sheetSyncStatus" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "lastError" TEXT,
    "stepStates" JSONB,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "studentId" TEXT,
    "courseId" TEXT,
    "courseName" TEXT NOT NULL,
    "courseFee" DECIMAL(10,2) NOT NULL,
    "discountAmount" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "taxPercent" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "taxAmount" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "totalAmount" DECIMAL(10,2) NOT NULL,
    "paidAmount" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "InvoiceStatus" NOT NULL DEFAULT 'PENDING',
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "paymentMethod" TEXT,
    "paymentReference" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountActivationToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "registrationId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountActivationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OtpVerification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "target" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationDeliveryLog" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "recipient" TEXT,
    "status" "DeliveryStatus" NOT NULL,
    "provider" TEXT,
    "externalId" TEXT,
    "errorMessage" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomationDeliveryLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DomainCourseMapping_domainKey_key" ON "DomainCourseMapping"("domainKey");

-- CreateIndex
CREATE INDEX "DomainCourseMapping_isActive_idx" ON "DomainCourseMapping"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "StudentRegistration_idempotencyKey_key" ON "StudentRegistration"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "StudentRegistration_googleResponseId_key" ON "StudentRegistration"("googleResponseId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentRegistration_studentCode_key" ON "StudentRegistration"("studentCode");

-- CreateIndex
CREATE UNIQUE INDEX "StudentRegistration_offerLetterNumber_key" ON "StudentRegistration"("offerLetterNumber");

-- CreateIndex
CREATE UNIQUE INDEX "StudentRegistration_invoiceNumber_key" ON "StudentRegistration"("invoiceNumber");

-- CreateIndex
CREATE INDEX "StudentRegistration_email_idx" ON "StudentRegistration"("email");

-- CreateIndex
CREATE INDEX "StudentRegistration_registrationStatus_idx" ON "StudentRegistration"("registrationStatus");

-- CreateIndex
CREATE INDEX "StudentRegistration_courseId_idx" ON "StudentRegistration"("courseId");

-- CreateIndex
CREATE INDEX "StudentRegistration_createdAt_idx" ON "StudentRegistration"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoiceNumber_key" ON "Invoice"("invoiceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_registrationId_key" ON "Invoice"("registrationId");

-- CreateIndex
CREATE INDEX "Invoice_status_idx" ON "Invoice"("status");

-- CreateIndex
CREATE INDEX "Invoice_studentId_idx" ON "Invoice"("studentId");

-- CreateIndex
CREATE INDEX "Invoice_createdAt_idx" ON "Invoice"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AccountActivationToken_tokenHash_key" ON "AccountActivationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "AccountActivationToken_userId_idx" ON "AccountActivationToken"("userId");

-- CreateIndex
CREATE INDEX "AccountActivationToken_expiresAt_idx" ON "AccountActivationToken"("expiresAt");

-- CreateIndex
CREATE INDEX "OtpVerification_userId_purpose_idx" ON "OtpVerification"("userId", "purpose");

-- CreateIndex
CREATE INDEX "OtpVerification_expiresAt_idx" ON "OtpVerification"("expiresAt");

-- CreateIndex
CREATE INDEX "AutomationDeliveryLog_registrationId_channel_idx" ON "AutomationDeliveryLog"("registrationId", "channel");

-- CreateIndex
CREATE INDEX "AutomationDeliveryLog_createdAt_idx" ON "AutomationDeliveryLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "User_studentCode_key" ON "User"("studentCode");

-- AddForeignKey
ALTER TABLE "DomainCourseMapping" ADD CONSTRAINT "DomainCourseMapping_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentRegistration" ADD CONSTRAINT "StudentRegistration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentRegistration" ADD CONSTRAINT "StudentRegistration_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "StudentRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountActivationToken" ADD CONSTRAINT "AccountActivationToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountActivationToken" ADD CONSTRAINT "AccountActivationToken_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "StudentRegistration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtpVerification" ADD CONSTRAINT "OtpVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationDeliveryLog" ADD CONSTRAINT "AutomationDeliveryLog_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "StudentRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

