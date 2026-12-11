import { z } from "zod";
import {
  COURSE_TYPES,
  LIVE_CLASS_PROVIDERS,
  LIVE_CLASS_STATUSES,
  RESOURCE_TYPES,
  SKILL_LEVELS,
} from "./constants";

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Password must include at least one uppercase letter")
    .regex(/[a-z]/, "Password must include at least one lowercase letter")
    .regex(/[0-9]/, "Password must include at least one number"),
  role: z.enum(["STUDENT", "MENTOR"]).default("STUDENT"),
  phone: z.string().trim().max(20).optional(),
  headline: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(2000).optional(),
  expertise: z.array(z.string().trim().min(1).max(60)).max(15).optional(),
  experienceYears: z.coerce.number().int().min(0).max(60).optional(),
  linkedinUrl: z.string().trim().url("Invalid LinkedIn URL").optional().or(z.literal("")),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email required").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10, "Refresh token is required").optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  avatarUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
});

export const updateMentorProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  avatarUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  headline: z.string().trim().max(160).optional().nullable(),
  bio: z.string().trim().max(3000).optional().nullable(),
  expertise: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  experienceYears: z.coerce.number().int().min(0).max(60).optional(),
  linkedinUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  githubUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  websiteUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
});

export const updateStudentProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  avatarUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  bio: z.string().trim().max(2000).optional().nullable(),
  education: z.string().trim().max(200).optional().nullable(),
  skills: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  linkedinUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  githubUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  city: z.string().trim().max(80).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional().nullable(),
  iconName: z.string().trim().max(50).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const courseSchema = z
  .object({
    title: z.string().trim().min(4, "Title must be at least 4 characters").max(160),
    subtitle: z.string().trim().max(240).optional().nullable(),
    description: z.string().trim().min(20, "Description must be at least 20 characters").max(10000),
    thumbnailUrl: z.string().trim().url("Valid thumbnail URL required").optional().nullable().or(z.literal("")),
    categoryId: z.string().min(1, "Category is required"),
    courseType: z.enum(COURSE_TYPES),
    price: z.coerce.number().min(0).max(1000000).default(0),
    currency: z.string().trim().length(3).default("INR"),
    skillLevel: z.enum(SKILL_LEVELS).default("BEGINNER"),
    language: z.string().trim().min(2).max(50).default("English"),
    durationMinutes: z.coerce.number().int().min(0).max(100000).default(0),
    learningObjectives: z.array(z.string().trim().min(2).max(300)).max(20).default([]),
    prerequisites: z.array(z.string().trim().min(2).max(300)).max(20).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.courseType === "PAID" && data.price <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Paid courses must have a price greater than 0",
        path: ["price"],
      });
    }
    if (data.courseType === "FREE" && data.price !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Free courses must have price 0",
        path: ["price"],
      });
    }
  });

export const updateCourseSchema = z.object({
  title: z.string().trim().min(4).max(160).optional(),
  subtitle: z.string().trim().max(240).optional().nullable(),
  description: z.string().trim().min(20).max(10000).optional(),
  thumbnailUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  categoryId: z.string().min(1).optional(),
  courseType: z.enum(COURSE_TYPES).optional(),
  price: z.coerce.number().min(0).max(1000000).optional(),
  currency: z.string().trim().length(3).optional(),
  skillLevel: z.enum(SKILL_LEVELS).optional(),
  language: z.string().trim().min(2).max(50).optional(),
  durationMinutes: z.coerce.number().int().min(0).max(100000).optional(),
  learningObjectives: z.array(z.string().trim().min(2).max(300)).max(20).optional(),
  prerequisites: z.array(z.string().trim().min(2).max(300)).max(20).optional(),
});

export const moduleSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional().nullable(),
  orderIndex: z.coerce.number().int().min(0).optional(),
});

export const lessonSchema = z.object({
  moduleId: z.string().min(1, "Module ID is required"),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(5000).optional().nullable(),
  videoUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  muxAssetId: z.string().trim().optional().nullable(),
  muxPlaybackId: z.string().trim().optional().nullable(),
  durationSeconds: z.coerce.number().int().min(0).max(86400).default(0),
  orderIndex: z.coerce.number().int().min(0).optional(),
  isPreview: z.boolean().default(false),
});

export const updateLessonSchema = lessonSchema.omit({ moduleId: true }).partial();

export const lessonResourceSchema = z.object({
  title: z.string().trim().min(2).max(160),
  resourceType: z.enum(RESOURCE_TYPES).default("PDF"),
  fileUrl: z.string().trim().url("Valid resource URL is required"),
  fileKey: z.string().trim().optional().nullable(),
  fileSize: z.coerce.number().int().min(0).optional().nullable(),
});

export const enrollmentSchema = z.object({
  courseId: z.string().min(1, "Course ID is required"),
});

export const createPaymentOrderSchema = z.object({
  courseId: z.string().min(1, "Course ID is required"),
});

export const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export const liveClassSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).optional().nullable(),
  provider: z.enum(LIVE_CLASS_PROVIDERS).default("ZOOM"),
  meetingUrl: z.string().trim().url("Valid meeting URL required"),
  meetingId: z.string().trim().max(100).optional().nullable(),
  scheduledAt: z.string().datetime({ message: "Valid ISO datetime required" }),
  durationMinutes: z.coerce.number().int().min(15).max(480).default(60),
  recordingUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
});

export const updateLiveClassSchema = liveClassSchema
  .omit({ courseId: true })
  .partial()
  .extend({
    status: z.enum(LIVE_CLASS_STATUSES).optional(),
  });

export const assignmentSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  instructions: z.string().trim().min(10).max(10000),
  referenceFileUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  maxMarks: z.coerce.number().int().min(1).max(1000).default(100),
  dueDate: z.string().datetime({ message: "Valid ISO due date required" }),
});

export const submissionSchema = z.object({
  assignmentId: z.string().min(1),
  contentText: z.string().trim().max(10000).optional().nullable(),
  fileUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
  fileName: z.string().trim().max(255).optional().nullable(),
});

export const gradeSubmissionSchema = z.object({
  marksAwarded: z.coerce.number().int().min(0).max(1000),
  feedback: z.string().trim().max(3000).optional().nullable(),
  status: z.enum(["GRADED", "RESUBMISSION_REQUESTED"]).default("GRADED"),
});

export const questionInputSchema = z.object({
  prompt: z.string().trim().min(3).max(1500),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().trim().min(1).max(500),
      }),
    )
    .min(2)
    .max(6),
  correctOptionId: z.string().min(1),
  explanation: z.string().trim().max(1000).optional().nullable(),
  points: z.coerce.number().int().min(1).max(100).default(1),
});

export const quizSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).optional().nullable(),
  durationMinutes: z.coerce.number().int().min(1).max(300).default(30),
  passingPercentage: z.coerce.number().int().min(1).max(100).default(60),
  isPublished: z.boolean().default(true),
  questions: z.array(questionInputSchema).min(1, "At least one question is required").max(100),
});

export const quizAttemptSchema = z.object({
  answers: z.record(z.string(), z.string()),
});

export const createConversationSchema = z.object({
  mentorId: z.string().min(1).optional(),
  studentId: z.string().min(1).optional(),
  courseId: z.string().min(1).optional(),
});

export const sendMessageSchema = z.object({
  conversationId: z.string().min(1),
  content: z.string().trim().min(1, "Message cannot be empty").max(4000),
  attachmentUrl: z.string().trim().url().optional().nullable().or(z.literal("")),
});

export const generateCertificateSchema = z.object({
  courseId: z.string().min(1),
});

export const contactInquirySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(3000),
});

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "Review must be at least 10 characters").max(1000),
  reviewerRole: z.string().trim().min(2).max(100).optional(),
  courseId: z.string().trim().min(1).optional().nullable(),
});

export const mentorApprovalActionSchema = z.object({
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const assignMentorCategoriesSchema = z.object({
  categoryIds: z.array(z.string().min(1)).max(20),
});

export const rejectCourseSchema = z.object({
  reason: z.string().trim().min(5, "Please provide a rejection reason").max(1000),
});

const passwordRule = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number");

export const adminCreateStudentSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  password: passwordRule,
  phone: z.string().trim().max(20).optional().nullable(),
  education: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
  courseIds: z.array(z.string().min(1)).max(50).optional(),
});

export const adminAssignCoursesSchema = z.object({
  courseIds: z.array(z.string().min(1)).min(1, "Select at least one course").max(50),
});

export const adminCreateMentorSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  password: passwordRule,
  phone: z.string().trim().max(20).optional().nullable(),
  headline: z.string().trim().max(160).optional().nullable(),
  bio: z.string().trim().max(3000).optional().nullable(),
  expertise: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  experienceYears: z.coerce.number().int().min(0).max(60).default(0),
  linkedinUrl: z.string().trim().url("Invalid LinkedIn URL").optional().nullable().or(z.literal("")),
  autoApprove: z.boolean().default(true),
});

export const adminResetPasswordSchema = z.object({
  newPassword: passwordRule,
});

export const createReviewSchema = z.object({
  reviewerName: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  reviewerRole: z.string().trim().min(2).max(100).default("Learner"),
  reviewerEmail: z.string().trim().email("Enter a valid email").toLowerCase().optional().or(z.literal("")),
  courseId: z.string().min(1).optional().nullable().or(z.literal("")),
  rating: z.coerce.number().int().min(1, "Rating must be 1 to 5").max(5, "Rating must be 1 to 5"),
  comment: z.string().trim().min(10, "Review must be at least 10 characters").max(1500),
});

export const updateReviewFeatureSchema = z.object({
  isFeatured: z.boolean(),
});

export const platformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(80).optional(),
  institutionName: z.string().trim().min(2).max(80).optional(),
  supportEmail: z.string().trim().email().optional(),
  allowMentorSignup: z.boolean().optional(),
  requireCourseApproval: z.boolean().optional(),
  platformFeePercent: z.coerce.number().min(0).max(50).optional(),
  certificatePassMinPct: z.coerce.number().int().min(1).max(100).optional(),
  maintenanceMode: z.boolean().optional(),
  autoApproveFormRegistrations: z.boolean().optional(),
  autoEnrollFreeCourses: z.boolean().optional(),
  requirePaymentForPaidCourses: z.boolean().optional(),
  defaultTaxPercent: z.coerce.number().min(0).max(50).optional(),
  defaultInvoiceDueDays: z.coerce.number().int().min(1).max(90).optional(),
  googleSheetId: z.string().trim().max(120).optional().nullable(),
  googleDriveFolderId: z.string().trim().max(120).optional().nullable(),
});

export const presignUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.string().trim().min(3).max(100),
  fileSize: z.coerce.number().int().min(1).max(500 * 1024 * 1024),
  folder: z.enum(["thumbnails", "resources", "submissions", "avatars", "videos"]).default("resources"),
});

// ============================================================================
// AUTOMATED REGISTRATION, ACTIVATION, INVOICE & DOMAIN MAPPING SCHEMAS
// ============================================================================

export const googleFormWebhookSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(200).optional(),
  responseId: z.string().trim().max(200).optional(),
  sheetRowNumber: z.coerce.number().int().min(1).optional(),
  submittedAt: z.string().trim().optional(),
  namedValues: z.record(z.string(), z.unknown()).optional(),
  fields: z.record(z.string(), z.unknown()).optional(),
  // Optional direct normalized fields (for manual/API submissions)
  fullName: z.string().trim().max(150).optional(),
  email: z.string().trim().max(180).optional(),
  mobileNumber: z.string().trim().max(30).optional(),
  whatsappNumber: z.string().trim().max(30).optional(),
  rollNumber: z.string().trim().max(60).optional(),
  collegeName: z.string().trim().max(200).optional(),
  collegeType: z.string().trim().max(80).optional(),
  qualification: z.string().trim().max(160).optional(),
  address: z.string().trim().max(500).optional(),
  domain: z.string().trim().max(160).optional(),
  courseName: z.string().trim().max(180).optional(),
  courseDuration: z.string().trim().max(80).optional(),
  startDate: z.string().trim().max(60).optional(),
  paidAmount: z.union([z.coerce.number(), z.string()]).optional(),
  paymentDetails: z.string().trim().max(500).optional(),
  notificationConsent: z.union([z.boolean(), z.string()]).optional(),
});

export const adminCreateRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(150),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  mobileNumber: z.string().trim().max(30).optional().nullable(),
  whatsappNumber: z.string().trim().max(30).optional().nullable(),
  rollNumber: z.string().trim().max(60).optional().nullable(),
  collegeName: z.string().trim().max(200).optional().nullable(),
  collegeType: z.string().trim().max(80).optional().nullable(),
  qualification: z.string().trim().max(160).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  domainSelected: z.string().trim().min(2).max(160),
  courseId: z.string().trim().min(1).optional().nullable(),
  courseDuration: z.string().trim().min(1).max(80).default("2 Months"),
  startDate: z.string().trim().optional().nullable(),
  paymentDetails: z.string().trim().max(500).optional().nullable(),
  notificationConsent: z.boolean().default(true),
  autoApprove: z.boolean().default(false),
});

export const rejectRegistrationSchema = z.object({
  reason: z.string().trim().min(3, "Rejection reason is required").max(1000),
});

export const updateInvoiceStatusSchema = z.object({
  status: z.enum(["PENDING", "PARTIALLY_PAID", "PAID", "CANCELLED"]),
  paidAmount: z.coerce.number().min(0).max(10000000).optional(),
  discountAmount: z.coerce.number().min(0).max(10000000).optional(),
  taxPercent: z.coerce.number().min(0).max(50).optional(),
  paymentMethod: z.string().trim().max(80).optional().nullable(),
  paymentReference: z.string().trim().max(160).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  enrollStudentIfPaid: z.boolean().default(true),
});

export const updateRegistrationEnrollmentSchema = z.object({
  enrollmentStatus: z.enum(["ACTIVE", "COMPLETED", "CANCELLED", "PENDING"]),
  courseId: z.string().min(1).optional(),
});

export const domainCourseMappingSchema = z.object({
  domainLabel: z.string().trim().min(2).max(160),
  courseId: z.string().min(1).optional().nullable(),
  defaultDurationMonths: z.coerce.number().int().min(1).max(48).optional().nullable(),
  defaultFee: z.coerce.number().min(0).max(10000000).optional().nullable(),
  taxPercent: z.coerce.number().min(0).max(50).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const activateAccountSchema = z.object({
  token: z.string().trim().min(16, "Activation token is required"),
  password: passwordRule,
  emailOtp: z.string().trim().regex(/^\d{6}$/, "6-digit email OTP is required").optional(),
  mobileOtp: z.string().trim().regex(/^\d{6}$/, "6-digit mobile OTP is required").optional(),
});

export const sendActivationOtpSchema = z.object({
  token: z.string().trim().min(16),
  channel: z.enum(["EMAIL", "MOBILE"]),
});

export const verifyActivationOtpSchema = z.object({
  token: z.string().trim().min(16),
  channel: z.enum(["EMAIL", "MOBILE"]),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits"),
});
