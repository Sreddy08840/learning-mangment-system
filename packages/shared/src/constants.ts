export const BRAND = {
  institutionName: "AVGOVA SOLUTIONS PRIVATE LIMITED",
  platformName: "AVGOVA LMS",
  tagline: "Learn. Build. Grow.",
  supportEmail: "support@avgovasolutions.com",
  colors: {
    primary: "#14213D",
    secondary: "#2563EB",
    accent: "#06B6D4",
    background: "#F8FAFC",
    text: "#0F172A",
  },
} as const;

export const ROLES = ["ADMIN", "MENTOR", "STUDENT"] as const;
export type UserRole = (typeof ROLES)[number];

export const ACCOUNT_STATUSES = ["ACTIVE", "PENDING", "SUSPENDED", "REJECTED"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const MENTOR_APPROVAL_STATUSES = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;
export type MentorApprovalStatus = (typeof MENTOR_APPROVAL_STATUSES)[number];

export const COURSE_TYPES = ["FREE", "PAID"] as const;
export type CourseType = (typeof COURSE_TYPES)[number];

export const COURSE_STATUSES = [
  "DRAFT",
  "PENDING_APPROVAL",
  "PUBLISHED",
  "REJECTED",
  "ARCHIVED",
] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export const SKILL_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const RESOURCE_TYPES = [
  "PDF",
  "DOCUMENT",
  "PRESENTATION",
  "EXTERNAL_LINK",
  "OTHER",
] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const LIVE_CLASS_PROVIDERS = ["ZOOM", "GOOGLE_MEET"] as const;
export type LiveClassProvider = (typeof LIVE_CLASS_PROVIDERS)[number];

export const LIVE_CLASS_STATUSES = ["SCHEDULED", "LIVE", "COMPLETED", "CANCELLED"] as const;
export type LiveClassStatus = (typeof LIVE_CLASS_STATUSES)[number];

export const PAYMENT_STATUSES = ["CREATED", "PENDING", "PAID", "FAILED", "REFUNDED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REGISTRATION_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const DOCUMENT_GEN_STATUSES = ["PENDING", "GENERATED", "UPLOADED", "FAILED"] as const;
export type DocumentGenStatus = (typeof DOCUMENT_GEN_STATUSES)[number];

export const DELIVERY_STATUSES = ["PENDING", "SENT", "FAILED", "SKIPPED"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const INVOICE_STATUSES = ["PENDING", "PARTIALLY_PAID", "PAID", "CANCELLED"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const LMS_ACCOUNT_STATUSES = [
  "PENDING_CREATION",
  "PENDING_ACTIVATION",
  "ACTIVE",
  "LINKED_EXISTING",
  "FAILED",
] as const;
export type LmsAccountStatus = (typeof LMS_ACCOUNT_STATUSES)[number];

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  errors?: Record<string, string[]>;
}
