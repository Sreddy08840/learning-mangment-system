import crypto from "node:crypto";

export interface NormalizedRegistrationInput {
  idempotencyKey: string;
  googleResponseId?: string;
  sheetRowNumber?: number;
  fullName: string;
  email: string;
  mobileNumber?: string;
  whatsappNumber?: string;
  rollNumber?: string;
  collegeName?: string;
  collegeType?: string;
  qualification?: string;
  address?: string;
  domainSelected: string;
  courseName: string;
  courseDuration: string;
  startDate?: Date | null;
  registrationDate: Date;
  paidAmount?: number;
  paymentDetails?: string;
  notificationConsent: boolean;
  rawPayload: Record<string, unknown>;
}

const DOMAIN_NORMALIZATION_MAP: Record<string, string> = {
  "android development": "Android Development",
  "generative al": "Generative AI",
  "generative ai": "Generative AI",
  "devops & cloud": "DevOps & Cloud",
  "al & machine learning": "AI & Machine Learning",
  "ai & machine learning": "AI & Machine Learning",
  "full-stack development": "Full-Stack Development",
  "full stack development": "Full-Stack Development",
  "cyber security": "Cyber Security",
  "data science": "Data Science",
  "data analytics": "Data Analytics",
  "vlsi design": "VLSI Design",
};

function cleanString(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    const first = value.find((v) => v !== null && v !== undefined && String(v).trim() !== "");
    return first !== undefined ? String(first).trim() : undefined;
  }
  const str = String(value).trim();
  return str.length > 0 ? str : undefined;
}

function normalizeKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/\u00a0/g, " ")
    .replace(/[*():"']/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeDomainLabel(rawDomain: string): string {
  const cleaned = rawDomain.trim();
  const key = cleaned.toLowerCase().replace(/\s+/g, " ");
  return DOMAIN_NORMALIZATION_MAP[key] || cleaned;
}

export function normalizeDurationLabel(rawDuration?: string): string {
  if (!rawDuration) return "2 Months";
  const cleaned = rawDuration.trim();
  if (/^\d+$/.test(cleaned)) {
    const n = Number(cleaned);
    return `${n} ${n === 1 ? "Month" : "Months"}`;
  }
  return cleaned;
}

export function normalizeCollegeType(rawType?: string): string | undefined {
  if (!rawType) return undefined;
  const lower = rawType.trim().toLowerCase();
  if (lower.includes("non") && (lower.includes("auto") || lower.includes("automous"))) {
    return "Non-Autonomous";
  }
  if (lower.includes("auto")) {
    return "Autonomous";
  }
  return rawType.trim();
}

export function parseFlexibleDate(raw?: string): Date | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // ISO format YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(cleaned)) {
    const d = new Date(cleaned);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Slash or dash date with optional time: DD/MM/YYYY[ HH:mm[:ss]] (Google Form / Sheets format)
  const parts = cleaned.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (parts) {
    const p1 = Number(parts[1]);
    const p2 = Number(parts[2]);
    let year = Number(parts[3]);
    if (year < 100) year += 2000;
    const hour = parts[4] ? Number(parts[4]) : 0;
    const minute = parts[5] ? Number(parts[5]) : 0;
    const second = parts[6] ? Number(parts[6]) : 0;

    // If first part > 12, definitely DD/MM/YYYY; if second part > 12, MM/DD/YYYY; else prefer DD/MM/YYYY (India)
    let month: number;
    let day: number;
    if (p1 > 12) {
      day = p1;
      month = p2;
    } else if (p2 > 12) {
      month = p1;
      day = p2;
    } else {
      day = p1;
      month = p2;
    }

    const d = parts[4]
      ? new Date(year, month - 1, day, hour, minute, second)
      : new Date(Date.UTC(year, month - 1, day));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(cleaned);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseConsent(val: unknown): boolean {
  if (typeof val === "boolean") return val;
  const str = cleanString(val)?.toLowerCase();
  if (!str) return false;
  return ["yes", "true", "1", "y", "agree", "accepted", "opt-in", "opt in"].includes(str);
}

function parseCurrencyAmount(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    return Number(val.toFixed(2));
  }
  const str = cleanString(val);
  if (!str) return undefined;
  const stripped = str.replace(/[,₹$€£\s]|inr|rs\.?/gi, "");
  const match = stripped.match(/^\d+(?:\.\d{1,2})?$/);
  if (!match) {
    const anyNum = stripped.match(/\d+(?:\.\d{1,2})?/);
    if (!anyNum) return undefined;
    const n = Number(anyNum[0]);
    return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : undefined;
  }
  const n = Number(match[0]);
  return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : undefined;
}

function pickField(
  normalizedMap: Map<string, string>,
  candidates: string[],
): string | undefined {
  for (const candidate of candidates) {
    const direct = normalizedMap.get(candidate);
    if (direct) return direct;
  }
  for (const [k, v] of normalizedMap.entries()) {
    for (const candidate of candidates) {
      if (k.startsWith(candidate) || k.includes(candidate)) {
        return v;
      }
    }
  }
  return undefined;
}

export function mapGoogleFormSubmission(
  payload: Record<string, unknown>,
): { data?: NormalizedRegistrationInput; errors: string[] } {
  const flatMap = new Map<string, string>();

  const sources: Array<Record<string, unknown>> = [];
  if (payload.namedValues && typeof payload.namedValues === "object") {
    sources.push(payload.namedValues as Record<string, unknown>);
  }
  if (payload.fields && typeof payload.fields === "object") {
    sources.push(payload.fields as Record<string, unknown>);
  }
  sources.push(payload);

  for (const src of sources) {
    for (const [rawKey, rawVal] of Object.entries(src)) {
      if (rawKey === "namedValues" || rawKey === "fields") continue;
      const val = cleanString(rawVal);
      if (val !== undefined) {
        const nk = normalizeKey(rawKey);
        if (nk && !flatMap.has(nk)) {
          flatMap.set(nk, val);
        }
      }
    }
  }

  const fullName =
    cleanString(payload.fullName) ||
    pickField(flatMap, ["full name", "student name", "name"]);

  const emailRaw =
    cleanString(payload.email) ||
    pickField(flatMap, ["email address", "email", "e mail"]);
  const email = emailRaw?.toLowerCase();

  const mobileNumber =
    cleanString(payload.mobileNumber) ||
    pickField(flatMap, [
      "mobile number",
      "phone number",
      "mobile",
      "phone",
      "contact number",
    ]);

  const whatsappNumber =
    cleanString(payload.whatsappNumber) ||
    pickField(flatMap, ["whatsapp number", "whatsapp", "wa number"]);

  const rollNumber =
    cleanString(payload.rollNumber) ||
    pickField(flatMap, ["roll no", "roll number", "register number", "usn"]);

  const collegeName =
    cleanString(payload.collegeName) ||
    pickField(flatMap, ["college name", "college university", "university", "college"]);

  const rawCollegeType =
    cleanString(payload.collegeType) ||
    pickField(flatMap, ["collage type", "college type", "institution type"]);
  const collegeType = normalizeCollegeType(rawCollegeType);

  const qualification =
    cleanString(payload.qualification) ||
    pickField(flatMap, ["qualification", "degree", "education", "branch"]);

  const address =
    cleanString(payload.address) ||
    pickField(flatMap, ["address", "residential address", "city", "location"]);

  const rawDomain =
    cleanString(payload.domain) ||
    cleanString(payload.courseName) ||
    pickField(flatMap, ["domain", "course name", "course", "program", "internship"]);

  const rawDuration =
    cleanString(payload.courseDuration) ||
    pickField(flatMap, ["duration", "course duration"]);

  const rawStartDate =
    cleanString(payload.startDate) ||
    pickField(flatMap, ["start date", "joining date"]);

  const paymentDetails =
    cleanString(payload.paymentDetails) ||
    pickField(flatMap, ["payment details", "payment reference", "transaction id"]);

  const paidAmount = parseCurrencyAmount(
    payload.paidAmount !== undefined
      ? payload.paidAmount
      : pickField(flatMap, ["paid amount", "amount paid", "fee paid", "paid fee"]),
  );

  const rawTimestamp =
    cleanString(payload.submittedAt) ||
    pickField(flatMap, ["timestamp", "registration date", "submitted at"]);

  const rawConsent =
    payload.notificationConsent !== undefined
      ? payload.notificationConsent
      : pickField(flatMap, ["notification consent", "sms consent", "whatsapp consent", "consent"]);

  const errors: string[] = [];
  if (!fullName || fullName.length < 2) {
    errors.push("Full Name is required and must be at least 2 characters.");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push("A valid Email address is required.");
  }
  if (!rawDomain) {
    errors.push("Course / Domain selection is required.");
  }

  if (errors.length > 0 || !fullName || !email || !rawDomain) {
    return { errors };
  }

  const domainSelected = normalizeDomainLabel(rawDomain);
  const courseDuration = normalizeDurationLabel(rawDuration);
  const startDate = parseFlexibleDate(rawStartDate);
  const registrationDate = parseFlexibleDate(rawTimestamp) || new Date();

  const googleResponseId = cleanString(payload.responseId);
  const sheetRowNumber =
    typeof payload.sheetRowNumber === "number" && Number.isFinite(payload.sheetRowNumber)
      ? payload.sheetRowNumber
      : undefined;

  const explicitIdempotency = cleanString(payload.idempotencyKey);
  const idempotencyKey =
    explicitIdempotency ||
    (googleResponseId ? `gform:${googleResponseId}` : undefined) ||
    `gform_hash:${crypto
      .createHash("sha256")
      .update(
        [
          email,
          domainSelected.toLowerCase(),
          rawTimestamp || "",
          rollNumber || "",
          sheetRowNumber ? String(sheetRowNumber) : "",
        ].join("|"),
      )
      .digest("hex")}`;

  return {
    errors: [],
    data: {
      idempotencyKey,
      googleResponseId,
      sheetRowNumber,
      fullName,
      email,
      mobileNumber,
      whatsappNumber: whatsappNumber || mobileNumber,
      rollNumber,
      collegeName,
      collegeType,
      qualification,
      address,
      domainSelected,
      courseName: cleanString(payload.courseName) || domainSelected,
      courseDuration,
      startDate,
      registrationDate,
      paidAmount,
      paymentDetails,
      notificationConsent: parseConsent(rawConsent),
      rawPayload: payload,
    },
  };
}
