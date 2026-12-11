"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  KeyRound,
  Link2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Sheet,
  ShieldAlert,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ADMIN_NAV_ITEMS } from "@/components/dashboards/admin-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { API_BASE_URL, apiFetch, getStoredTokens } from "@/lib/api";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";

interface RegistrationStats {
  totalRegistrations: number;
  todaysRegistrations: number;
  approvedStudents: number;
  pendingRegistrations: number;
  rejectedRegistrations: number;
  activeLmsAccounts: number;
  pendingPayments: number;
  completedPayments: number;
}

interface IntegrationHealth {
  google: { configured: boolean; clientEmail?: string; reason?: string };
  email: { configured: boolean; provider: string; reason?: string };
  mobile: { configured: boolean; provider: string; reason?: string };
  spreadsheetId: string;
  driveFolderId: string;
}

interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  courseName: string;
  courseFee: string | number;
  discountAmount: string | number;
  taxPercent: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
  paidAmount: string | number;
  currency: string;
  status: "PENDING" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
  dueDate: string;
  paidAt?: string | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  notes?: string | null;
}

interface RegistrationItem {
  id: string;
  studentCode: string;
  source: string;
  fullName: string;
  email: string;
  mobileNumber?: string | null;
  whatsappNumber?: string | null;
  rollNumber?: string | null;
  collegeName?: string | null;
  collegeType?: string | null;
  qualification?: string | null;
  address?: string | null;
  domainSelected: string;
  courseName: string;
  courseDuration: string;
  startDate?: string | null;
  registrationDate: string;
  paymentDetails?: string | null;
  notificationConsent: boolean;
  registrationStatus: "PENDING" | "APPROVED" | "REJECTED";
  lmsAccountStatus: string;
  enrollmentStatus: string;
  offerLetterNumber?: string | null;
  offerLetterStatus: string;
  offerLetterDriveUrl?: string | null;
  invoiceNumber?: string | null;
  invoiceStatus: "PENDING" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
  invoiceDocStatus: string;
  invoiceDriveUrl?: string | null;
  emailDeliveryStatus: string;
  smsDeliveryStatus: string;
  sheetSyncStatus: string;
  lastError?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  course?: { id: string; title: string; courseType: string; price: string | number } | null;
  invoice?: InvoiceRecord | null;
  user?: { id: string; email: string; status: string; studentCode?: string | null } | null;
  deliveryLogs?: Array<{
    id: string;
    channel: string;
    recipient?: string | null;
    status: string;
    provider?: string | null;
    errorMessage?: string | null;
    createdAt: string;
  }>;
}

interface CourseOption {
  id: string;
  title: string;
  courseType: string;
  price: string | number;
}

interface DomainMappingItem {
  id: string;
  domainKey: string;
  domainLabel: string;
  courseId?: string | null;
  defaultFee?: string | number | null;
  taxPercent?: string | number | null;
  course?: { id: string; title: string } | null;
}

function statusBadgeVariant(status: string) {
  if (["APPROVED", "ACTIVE", "PAID", "SENT", "UPLOADED", "LINKED_EXISTING"].includes(status)) {
    return "success" as const;
  }
  if (["REJECTED", "FAILED", "CANCELLED"].includes(status)) {
    return "destructive" as const;
  }
  if (["PENDING", "PENDING_ACTIVATION", "PARTIALLY_PAID", "GENERATED"].includes(status)) {
    return "warning" as const;
  }
  return "outline" as const;
}

export default function AdminRegistrationsPage() {
  const [stats, setStats] = useState<RegistrationStats | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationHealth | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [mappings, setMappings] = useState<DomainMappingItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");

  // Selected detail inspector
  const [selected, setSelected] = useState<RegistrationItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  // Invoice update state inside detail drawer
  const [invStatus, setInvStatus] = useState<"PENDING" | "PARTIALLY_PAID" | "PAID" | "CANCELLED">("PENDING");
  const [invPaidAmount, setInvPaidAmount] = useState("0");
  const [invDiscount, setInvDiscount] = useState("0");
  const [invTaxPct, setInvTaxPct] = useState("0");
  const [invMethod, setInvMethod] = useState("");
  const [invRef, setInvRef] = useState("");

  // Enrollment update state inside detail drawer
  const [enrollStatus, setEnrollStatus] = useState("PENDING");
  const [enrollCourseId, setEnrollCourseId] = useState("");
  const [generatedActivation, setGeneratedActivation] = useState<{
    activationUrl: string;
    emailOtp: string;
  } | null>(null);

  // Manual creation & Domain mapping modals
  const [showCreate, setShowCreate] = useState(false);
  const [showMappings, setShowMappings] = useState(false);

  // Manual create fields
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newMobile, setNewMobile] = useState("");
  const [newCollege, setNewCollege] = useState("");
  const [newRoll, setNewRoll] = useState("");
  const [newDomain, setNewDomain] = useState("Full-Stack Development");
  const [newCourseId, setNewCourseId] = useState("");
  const [newDuration, setNewDuration] = useState("2 Months");
  const [newStartDate, setNewStartDate] = useState("");
  const [newConsent, setNewConsent] = useState(true);
  const [newAutoApprove, setNewAutoApprove] = useState(false);

  // Domain mapping fields
  const [mapLabel, setMapLabel] = useState("");
  const [mapCourseId, setMapCourseId] = useState("");
  const [mapFee, setMapFee] = useState("");
  const [mapTax, setMapTax] = useState("0");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (courseFilter.trim()) qs.set("course", courseFilter.trim());
      qs.set("limit", "50");

      const [statsRes, listRes] = await Promise.all([
        apiFetch<{ stats: RegistrationStats; integrations: IntegrationHealth }>(
          "/registrations/admin/stats",
        ),
        apiFetch<RegistrationItem[]>(`/registrations/admin?${qs.toString()}`),
      ]);

      setStats(statsRes.data?.stats || null);
      setIntegrations(statsRes.data?.integrations || null);
      setRegistrations(listRes.data || []);
    } catch {
      toast.error("Failed to load student registrations");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, courseFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    apiFetch<CourseOption[]>("/admin/courses?limit=100")
      .then((res) => setCourses(res.data || []))
      .catch(() => {});
    apiFetch<DomainMappingItem[]>("/registrations/admin/domain-mappings")
      .then((res) => setMappings(res.data || []))
      .catch(() => {});
  }, []);

  async function openDetail(id: string) {
    setDetailLoading(true);
    setGeneratedActivation(null);
    try {
      const res = await apiFetch<RegistrationItem>(`/registrations/admin/${id}`);
      const item = res.data || null;
      setSelected(item);
      if (item) {
        setInvStatus(item.invoice?.status || item.invoiceStatus || "PENDING");
        setInvPaidAmount(String(item.invoice?.paidAmount ?? 0));
        setInvDiscount(String(item.invoice?.discountAmount ?? 0));
        setInvTaxPct(String(item.invoice?.taxPercent ?? 0));
        setInvMethod(item.invoice?.paymentMethod || "");
        setInvRef(item.invoice?.paymentReference || "");
        setEnrollStatus(item.enrollmentStatus || "PENDING");
        setEnrollCourseId(item.course?.id || "");
      }
    } catch (err: any) {
      toast.error(err.message || "Could not load registration details");
    } finally {
      setDetailLoading(false);
    }
  }

  async function downloadPdf(regId: string, kind: "offer-letter" | "invoice", fallbackName: string) {
    try {
      const { accessToken } = getStoredTokens();
      const resp = await fetch(`${API_BASE_URL}/registrations/admin/${regId}/${kind}`, {
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          "x-portal-auth": "bearer",
        },
        credentials: "include",
      });
      if (!resp.ok) {
        throw new Error(`Download failed (${resp.status})`);
      }
      const blob = await resp.blob();
      const disposition = resp.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const fileName = match ? match[1] : fallbackName;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${fileName}`);
    } catch (err: any) {
      toast.error(err.message || "PDF download failed");
    }
  }

  async function runRowAction(
    regId: string,
    key: string,
    fn: () => Promise<any>,
    successMsg: string,
  ) {
    setActionBusy(key);
    try {
      await fn();
      toast.success(successMsg);
      await loadData();
      if (selected?.id === regId) {
        await openDetail(regId);
      }
    } catch (err: any) {
      toast.error(err.message || "Action failed");
    } finally {
      setActionBusy(null);
    }
  }

  async function handlePullGoogleSheet() {
    setActionBusy("pull-sheet");
    try {
      const res = await apiFetch<{
        ok: boolean;
        processedCount: number;
        duplicateCount: number;
        reason?: string;
      }>("/registrations/admin/pull-sheet", { method: "POST" });
      if (!res.data?.ok) {
        toast.error(res.data?.reason || res.message || "Google Sheet pull failed");
      } else {
        toast.success(
          `Synced Google Sheet: ${res.data.processedCount} new, ${res.data.duplicateCount} already imported`,
        );
        await loadData();
      }
    } catch (err: any) {
      toast.error(err.message || "Google Sheet pull failed");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleGenerateActivationLink(regId: string) {
    setActionBusy("gen-activation");
    try {
      const res = await apiFetch<{ activationUrl: string; emailOtp: string }>(
        `/registrations/admin/${regId}/activation-link`,
        { method: "POST" },
      );
      if (res.data) {
        setGeneratedActivation(res.data);
        toast.success("Activation link & OTP generated");
      }
    } catch (err: any) {
      toast.error(err.message || "Could not generate activation link");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleReject(regId: string) {
    const reason = window.prompt("Enter reason for rejecting this registration:");
    if (!reason || reason.trim().length < 3) return;
    await runRowAction(
      regId,
      `reject-${regId}`,
      () =>
        apiFetch(`/registrations/admin/${regId}/reject`, {
          method: "POST",
          body: JSON.stringify({ reason: reason.trim() }),
        }),
      "Registration rejected",
    );
  }

  async function handleSaveInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    await runRowAction(
      selected.id,
      "save-invoice",
      () =>
        apiFetch(`/registrations/admin/${selected.id}/invoice`, {
          method: "PATCH",
          body: JSON.stringify({
            status: invStatus,
            paidAmount: Number(invPaidAmount || 0),
            discountAmount: Number(invDiscount || 0),
            taxPercent: Number(invTaxPct || 0),
            paymentMethod: invMethod || null,
            paymentReference: invRef || null,
            enrollStudentIfPaid: true,
          }),
        }),
      "Invoice updated and documents refreshed",
    );
  }

  async function handleSaveEnrollment(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    await runRowAction(
      selected.id,
      "save-enrollment",
      () =>
        apiFetch(`/registrations/admin/${selected.id}/enrollment`, {
          method: "PATCH",
          body: JSON.stringify({
            enrollmentStatus: enrollStatus,
            ...(enrollCourseId ? { courseId: enrollCourseId } : {}),
          }),
        }),
      "Enrollment status updated",
    );
  }

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    setActionBusy("create-manual");
    try {
      await apiFetch("/registrations/admin", {
        method: "POST",
        body: JSON.stringify({
          fullName: newFullName,
          email: newEmail,
          mobileNumber: newMobile || null,
          collegeName: newCollege || null,
          rollNumber: newRoll || null,
          domainSelected: newDomain,
          courseId: newCourseId || null,
          courseDuration: newDuration,
          startDate: newStartDate || null,
          notificationConsent: newConsent,
          autoApprove: newAutoApprove,
        }),
      });
      toast.success("Registration created and automation pipeline executed");
      setShowCreate(false);
      setNewFullName("");
      setNewEmail("");
      setNewMobile("");
      setNewCollege("");
      setNewRoll("");
      await loadData();
    } catch (err: any) {
      toast.error(err.message || "Could not create registration");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleSaveMapping(e: React.FormEvent) {
    e.preventDefault();
    if (!mapLabel.trim()) return;
    setActionBusy("save-mapping");
    try {
      await apiFetch("/registrations/admin/domain-mappings", {
        method: "POST",
        body: JSON.stringify({
          domainLabel: mapLabel.trim(),
          courseId: mapCourseId || null,
          defaultFee: mapFee ? Number(mapFee) : null,
          taxPercent: mapTax ? Number(mapTax) : 0,
          isActive: true,
        }),
      });
      const res = await apiFetch<DomainMappingItem[]>("/registrations/admin/domain-mappings");
      setMappings(res.data || []);
      setMapLabel("");
      setMapFee("");
      toast.success("Domain mapping saved");
    } catch (err: any) {
      toast.error(err.message || "Failed to save domain mapping");
    } finally {
      setActionBusy(null);
    }
  }

  const statCards = stats
    ? [
        { label: "Total Registrations", value: stats.totalRegistrations, icon: Users },
        { label: "Today's Registrations", value: stats.todaysRegistrations, icon: FileCheck2 },
        { label: "Approved Students", value: stats.approvedStudents, icon: CheckCircle2 },
        { label: "Pending Registrations", value: stats.pendingRegistrations, icon: ShieldAlert },
        { label: "Rejected Registrations", value: stats.rejectedRegistrations, icon: XCircle },
        { label: "Active LMS Accounts", value: stats.activeLmsAccounts, icon: UserCheck },
        { label: "Pending Payments", value: stats.pendingPayments, icon: CreditCard },
        { label: "Completed Payments", value: stats.completedPayments, icon: CreditCard },
      ]
    : [];

  return (
    <DashboardShell
      roleRequired="ADMIN"
      navItems={ADMIN_NAV_ITEMS}
      title="Student Registration Management"
    >
      {/* 8 Dashboard Statistics Cards */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {loading && !stats
          ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)
          : statCards.map((s) => {
              const Icon = s.icon;
              return (
                <Card key={s.label}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {s.label}
                      </span>
                      <Icon className="h-4 w-4 text-brand-blue" />
                    </div>
                    <p className="mt-1.5 text-2xl font-extrabold text-foreground">{s.value}</p>
                  </CardContent>
                </Card>
              );
            })}
      </div>

      {/* Integration Status Banner */}
      {integrations ? (
        <Card className="mb-6 border-border bg-muted/30">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">External Connectors:</span>
              <Badge variant={integrations.google.configured ? "success" : "warning"}>
                Google Sheets & Drive:{" "}
                {integrations.google.configured ? "Configured" : "Credentials Needed"}
              </Badge>
              <Badge variant={integrations.email.configured ? "success" : "warning"}>
                Email ({integrations.email.provider}):{" "}
                {integrations.email.configured ? "Ready" : "Not Configured"}
              </Badge>
              <Badge variant={integrations.mobile.configured ? "success" : "outline"}>
                SMS/WhatsApp ({integrations.mobile.provider}):{" "}
                {integrations.mobile.configured ? "Ready" : "Optional / Not Configured"}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handlePullGoogleSheet}
                disabled={actionBusy === "pull-sheet"}
              >
                <Sheet className="h-3.5 w-3.5" />
                {actionBusy === "pull-sheet" ? "Pulling..." : "Pull Google Form Sheet"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowMappings((v) => !v)}>
                <Link2 className="h-3.5 w-3.5" /> Domain-Course Mappings
              </Button>
              <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
                <Plus className="h-3.5 w-3.5" /> New Registration
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Domain-Course Mapping Panel */}
      {showMappings ? (
        <Card className="mb-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Google Form Domain → LMS Course & Fee Mappings
            </CardTitle>
            <Button size="sm" variant="ghost" onClick={() => setShowMappings(false)}>
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSaveMapping} className="grid gap-3 sm:grid-cols-5">
              <Input
                required
                value={mapLabel}
                onChange={(e) => setMapLabel(e.target.value)}
                placeholder="Form Domain (e.g. Generative AI)"
              />
              <Select value={mapCourseId} onChange={(e) => setMapCourseId(e.target.value)}>
                <option value="">Select LMS Course (Optional)</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.courseType})
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                min={0}
                value={mapFee}
                onChange={(e) => setMapFee(e.target.value)}
                placeholder="Override Fee (INR)"
              />
              <Input
                type="number"
                min={0}
                max={50}
                value={mapTax}
                onChange={(e) => setMapTax(e.target.value)}
                placeholder="Tax %"
              />
              <Button type="submit" disabled={actionBusy === "save-mapping"}>
                Save Mapping
              </Button>
            </form>
            {mappings.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {mappings.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold">{m.domainLabel}</p>
                      <p className="text-muted-foreground">
                        {m.course?.title || "Auto-match"} &middot;{" "}
                        {m.defaultFee !== null && m.defaultFee !== undefined
                          ? formatCurrency(m.defaultFee, "INR")
                          : "Course price"}{" "}
                        {Number(m.taxPercent || 0) > 0 ? `+ ${m.taxPercent}% tax` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No custom mappings yet. Registrations automatically match published LMS courses by
                domain keywords.
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Manual Create Registration Form */}
      {showCreate ? (
        <Card className="mb-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Register Student & Trigger Automated Onboarding Pipeline
            </CardTitle>
            <Button size="sm" variant="ghost" onClick={() => setShowCreate(false)}>
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateManual} className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Full Name *</label>
                <Input
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Student full name"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Email *</label>
                <Input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="student@example.com"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Mobile Number</label>
                <Input
                  value={newMobile}
                  onChange={(e) => setNewMobile(e.target.value)}
                  placeholder="+91 9876543210"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">College / University</label>
                <Input
                  value={newCollege}
                  onChange={(e) => setNewCollege(e.target.value)}
                  placeholder="College name"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Roll No.</label>
                <Input
                  value={newRoll}
                  onChange={(e) => setNewRoll(e.target.value)}
                  placeholder="Roll / Registration number"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Domain / Program *</label>
                <Input
                  required
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">LMS Course</label>
                <Select value={newCourseId} onChange={(e) => setNewCourseId(e.target.value)}>
                  <option value="">Auto-match by Domain</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.courseType})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Duration</label>
                <Input
                  required
                  value={newDuration}
                  onChange={(e) => setNewDuration(e.target.value)}
                  placeholder="2 Months"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Start Date</label>
                <Input
                  type="date"
                  value={newStartDate}
                  onChange={(e) => setNewStartDate(e.target.value)}
                />
              </div>
              <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={newConsent}
                      onChange={(e) => setNewConsent(e.target.checked)}
                    />
                    <span>SMS / WhatsApp notification consent</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={newAutoApprove}
                      onChange={(e) => setNewAutoApprove(e.target.checked)}
                    />
                    <span>Immediately approve registration</span>
                  </label>
                </div>
                <Button type="submit" disabled={actionBusy === "create-manual"}>
                  {actionBusy === "create-manual" ? "Processing..." : "Create & Run Automation"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Search & Filter Toolbar */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email, phone, or Student ID..."
          className="max-w-sm"
        />
        <Input
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          placeholder="Filter by course or domain..."
          className="max-w-xs"
        />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-48"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </Select>
        <Button variant="outline" size="sm" onClick={loadData}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {/* Registrations Table */}
      {loading ? (
        <Skeleton className="h-72" />
      ) : registrations.length === 0 ? (
        <EmptyState
          icon={FileCheck2}
          title="No student registrations found"
          description="Google Form submissions and manually registered candidates will appear here."
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                  <th className="p-3.5">Student & ID</th>
                  <th className="p-3.5">Course / Domain</th>
                  <th className="p-3.5">Reg. Status</th>
                  <th className="p-3.5">LMS / Enrollment</th>
                  <th className="p-3.5">Payment / Invoice</th>
                  <th className="p-3.5">Documents & Delivery</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {registrations.map((reg) => (
                  <tr
                    key={reg.id}
                    className="transition-colors hover:bg-muted/20"
                  >
                    <td className="p-3.5">
                      <p className="font-semibold text-foreground">{reg.fullName}</p>
                      <p className="font-mono text-xs text-brand-blue">{reg.studentCode}</p>
                      <p className="text-xs text-muted-foreground">{reg.email}</p>
                      {reg.mobileNumber ? (
                        <p className="text-[11px] text-muted-foreground">{reg.mobileNumber}</p>
                      ) : null}
                    </td>
                    <td className="p-3.5">
                      <p className="font-medium">{reg.courseName}</p>
                      <p className="text-xs text-muted-foreground">
                        {reg.domainSelected} &middot; {reg.courseDuration}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDate(reg.registrationDate)}
                      </p>
                    </td>
                    <td className="p-3.5">
                      <Badge variant={statusBadgeVariant(reg.registrationStatus)}>
                        {reg.registrationStatus}
                      </Badge>
                    </td>
                    <td className="p-3.5 space-y-1">
                      <div>
                        <Badge variant={statusBadgeVariant(reg.lmsAccountStatus)}>
                          LMS: {reg.lmsAccountStatus}
                        </Badge>
                      </div>
                      <div>
                        <Badge variant={statusBadgeVariant(reg.enrollmentStatus)}>
                          Enroll: {reg.enrollmentStatus}
                        </Badge>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <p className="font-mono text-xs">{reg.invoiceNumber || "—"}</p>
                      <Badge variant={statusBadgeVariant(reg.invoiceStatus)}>
                        {reg.invoiceStatus}
                      </Badge>
                      {reg.invoice ? (
                        <p className="mt-0.5 text-xs font-semibold">
                          Paid {formatCurrency(reg.invoice.paidAmount, reg.invoice.currency)}
                          {Number(reg.invoice.paidAmount) + 0.001 < Number(reg.invoice.totalAmount)
                            ? ` / ${formatCurrency(reg.invoice.totalAmount, reg.invoice.currency)}`
                            : ""}
                        </p>
                      ) : null}
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1 text-[10px]">
                        <Badge variant={statusBadgeVariant(reg.offerLetterStatus)}>
                          Offer: {reg.offerLetterStatus}
                        </Badge>
                        <Badge variant={statusBadgeVariant(reg.emailDeliveryStatus)}>
                          Email: {reg.emailDeliveryStatus}
                        </Badge>
                        <Badge variant={statusBadgeVariant(reg.smsDeliveryStatus)}>
                          SMS: {reg.smsDeliveryStatus}
                        </Badge>
                        <Badge variant={statusBadgeVariant(reg.sheetSyncStatus)}>
                          Sheet: {reg.sheetSyncStatus}
                        </Badge>
                      </div>
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => openDetail(reg.id)}>
                          Manage
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Download Offer Letter PDF"
                          onClick={() =>
                            downloadPdf(
                              reg.id,
                              "offer-letter",
                              `Offer_Letter_${reg.studentCode}.pdf`,
                            )
                          }
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Download Invoice PDF"
                          onClick={() =>
                            downloadPdf(
                              reg.id,
                              "invoice",
                              `Invoice_${reg.studentCode}_${reg.invoiceNumber || "INV"}.pdf`,
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        {reg.registrationStatus === "PENDING" ? (
                          <Button
                            size="sm"
                            variant="default"
                            disabled={actionBusy === `approve-${reg.id}`}
                            onClick={() =>
                              runRowAction(
                                reg.id,
                                `approve-${reg.id}`,
                                () =>
                                  apiFetch(`/registrations/admin/${reg.id}/approve`, {
                                    method: "POST",
                                  }),
                                "Registration approved",
                              )
                            }
                          >
                            Approve
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Detail Management Modal / Drawer */}
      {selected || detailLoading ? (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/50 backdrop-blur-sm">
          <div className="h-full w-full max-w-2xl overflow-y-auto border-l border-border bg-background p-6 shadow-2xl">
            {detailLoading || !selected ? (
              <Skeleton className="h-96" />
            ) : (
              <div className="space-y-6">
                <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">{selected.fullName}</h2>
                      <Badge variant="navy">{selected.studentCode}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {selected.email} &middot; Registered {formatDateTime(selected.registrationDate)} (
                      {selected.source})
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Quick Admin Actions */}
                <div className="flex flex-wrap gap-2">
                  {selected.registrationStatus !== "APPROVED" ? (
                    <Button
                      size="sm"
                      disabled={actionBusy === `approve-${selected.id}`}
                      onClick={() =>
                        runRowAction(
                          selected.id,
                          `approve-${selected.id}`,
                          () =>
                            apiFetch(`/registrations/admin/${selected.id}/approve`, {
                              method: "POST",
                            }),
                          "Registration approved",
                        )
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve Registration
                    </Button>
                  ) : null}
                  {selected.registrationStatus !== "REJECTED" ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={actionBusy === `reject-${selected.id}`}
                      onClick={() => handleReject(selected.id)}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionBusy === "gen-docs"}
                    onClick={() =>
                      runRowAction(
                        selected.id,
                        "gen-docs",
                        () =>
                          apiFetch(`/registrations/admin/${selected.id}/generate-documents`, {
                            method: "POST",
                          }),
                        "Offer Letter & Invoice PDFs generated",
                      )
                    }
                  >
                    <FileText className="h-3.5 w-3.5" /> Regenerate Docs & Drive
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionBusy === "resend-email"}
                    onClick={() =>
                      runRowAction(
                        selected.id,
                        "resend-email",
                        () =>
                          apiFetch(`/registrations/admin/${selected.id}/resend-emails`, {
                            method: "POST",
                          }),
                        "Email resend processed",
                      )
                    }
                  >
                    <Mail className="h-3.5 w-3.5" /> Resend Emails
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionBusy === "resend-sms"}
                    onClick={() =>
                      runRowAction(
                        selected.id,
                        "resend-sms",
                        () =>
                          apiFetch(`/registrations/admin/${selected.id}/resend-mobile`, {
                            method: "POST",
                          }),
                        "Mobile notification processed",
                      )
                    }
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Resend SMS/WA
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionBusy === "sync-sheet"}
                    onClick={() =>
                      runRowAction(
                        selected.id,
                        "sync-sheet",
                        () =>
                          apiFetch(`/registrations/admin/${selected.id}/sync-sheet`, {
                            method: "POST",
                          }),
                        "Google Sheet sync attempted",
                      )
                    }
                  >
                    <Sheet className="h-3.5 w-3.5" /> Sync Sheet
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionBusy === "gen-activation"}
                    onClick={() => handleGenerateActivationLink(selected.id)}
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Get Activation Link & OTP
                  </Button>
                </div>

                {generatedActivation ? (
                  <Card className="border-brand-blue/40 bg-blue-50/50 dark:bg-blue-950/20">
                    <CardContent className="space-y-2 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-brand-navy dark:text-white">
                          Student LMS Activation Link & Email OTP
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            navigator.clipboard.writeText(
                              `Activation Link: ${generatedActivation.activationUrl}\nEmail OTP: ${generatedActivation.emailOtp}`,
                            );
                            toast.success("Copied activation link & OTP");
                          }}
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </Button>
                      </div>
                      <p className="break-all font-mono text-[11px]">
                        <a
                          href={generatedActivation.activationUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand-blue underline"
                        >
                          {generatedActivation.activationUrl}
                        </a>
                      </p>
                      <p>
                        <strong>6-Digit Email OTP:</strong>{" "}
                        <code className="rounded bg-black/10 px-1.5 py-0.5 font-mono font-bold dark:bg-white/10">
                          {generatedActivation.emailOtp}
                        </code>
                      </p>
                    </CardContent>
                  </Card>
                ) : null}

                {/* Student Profile & Form Metadata */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Student & Program Details</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-2 text-xs sm:grid-cols-2">
                    <p><strong>Mobile:</strong> {selected.mobileNumber || "—"}</p>
                    <p><strong>WhatsApp:</strong> {selected.whatsappNumber || "—"}</p>
                    <p><strong>Roll No.:</strong> {selected.rollNumber || "—"}</p>
                    <p><strong>College:</strong> {selected.collegeName || "—"}</p>
                    <p><strong>College Type:</strong> {selected.collegeType || "—"}</p>
                    <p><strong>Qualification:</strong> {selected.qualification || "—"}</p>
                    <p><strong>Domain Selected:</strong> {selected.domainSelected}</p>
                    <p><strong>Duration:</strong> {selected.courseDuration}</p>
                    <p>
                      <strong>Start Date:</strong>{" "}
                      {selected.startDate ? formatDate(selected.startDate) : "TBD"}
                    </p>
                    <p>
                      <strong>Notification Consent:</strong>{" "}
                      {selected.notificationConsent ? "Yes" : "No"}
                    </p>
                    {selected.address ? (
                      <p className="sm:col-span-2"><strong>Address:</strong> {selected.address}</p>
                    ) : null}
                    {selected.paymentDetails ? (
                      <p className="sm:col-span-2">
                        <strong>Submitted Payment Details:</strong> {selected.paymentDetails}
                      </p>
                    ) : null}
                  </CardContent>
                </Card>

                {/* Documents (Offer Letter & Invoice) */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Generated Documents & Google Drive</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div className="rounded-xl border border-border p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Offer Letter</span>
                        <Badge variant={statusBadgeVariant(selected.offerLetterStatus)}>
                          {selected.offerLetterStatus}
                        </Badge>
                      </div>
                      <p className="font-mono text-muted-foreground">
                        {selected.offerLetterNumber || "—"}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            downloadPdf(
                              selected.id,
                              "offer-letter",
                              `Offer_Letter_${selected.studentCode}.pdf`,
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" /> Download PDF
                        </Button>
                        {selected.offerLetterDriveUrl ? (
                          <a
                            href={selected.offerLetterDriveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-brand-blue hover:underline"
                          >
                            Drive <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null}
                      </div>
                    </div>

                    <div className="rounded-xl border border-border p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Invoice PDF</span>
                        <Badge variant={statusBadgeVariant(selected.invoiceDocStatus)}>
                          {selected.invoiceDocStatus}
                        </Badge>
                      </div>
                      <p className="font-mono text-muted-foreground">
                        {selected.invoiceNumber || "—"}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            downloadPdf(
                              selected.id,
                              "invoice",
                              `Invoice_${selected.studentCode}_${selected.invoiceNumber || "INV"}.pdf`,
                            )
                          }
                        >
                          <Download className="h-3.5 w-3.5" /> Download PDF
                        </Button>
                        {selected.invoiceDriveUrl ? (
                          <a
                            href={selected.invoiceDriveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-brand-blue hover:underline"
                          >
                            Drive <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Invoice Payment & Verification Controls */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">
                      Invoice & Payment Verification (Never Auto-Paid)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleSaveInvoice} className="grid gap-3 sm:grid-cols-3 text-xs">
                      <div>
                        <label className="mb-1 block font-semibold">Invoice Status</label>
                        <Select
                          value={invStatus}
                          onChange={(e) => setInvStatus(e.target.value as any)}
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
                          <option value="PAID">PAID</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </Select>
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold">Paid Amount</label>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={invPaidAmount}
                          onChange={(e) => setInvPaidAmount(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold">Discount</label>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={invDiscount}
                          onChange={(e) => setInvDiscount(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold">Tax %</label>
                        <Input
                          type="number"
                          min={0}
                          max={50}
                          step="0.01"
                          value={invTaxPct}
                          onChange={(e) => setInvTaxPct(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold">Payment Method</label>
                        <Input
                          value={invMethod}
                          onChange={(e) => setInvMethod(e.target.value)}
                          placeholder="Razorpay / UPI / NEFT"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold">Reference / Txn ID</label>
                        <Input
                          value={invRef}
                          onChange={(e) => setInvRef(e.target.value)}
                          placeholder="pay_... / UTR"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-center justify-between pt-1">
                        <span className="text-muted-foreground">
                          Course Fee:{" "}
                          <strong>
                            {formatCurrency(
                              selected.invoice?.courseFee ?? 0,
                              selected.invoice?.currency || "INR",
                            )}
                          </strong>{" "}
                          &middot; Total:{" "}
                          <strong>
                            {formatCurrency(
                              selected.invoice?.totalAmount ?? 0,
                              selected.invoice?.currency || "INR",
                            )}
                          </strong>
                        </span>
                        <Button type="submit" size="sm" disabled={actionBusy === "save-invoice"}>
                          Update Payment & Refresh PDF
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>

                {/* Enrollment Controls */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Course Enrollment & LMS Status</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleSaveEnrollment} className="grid gap-3 sm:grid-cols-3 text-xs">
                      <div>
                        <label className="mb-1 block font-semibold">Matched LMS Course</label>
                        <Select
                          value={enrollCourseId}
                          onChange={(e) => setEnrollCourseId(e.target.value)}
                        >
                          <option value="">Unlinked</option>
                          {courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.title}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold">Enrollment Status</label>
                        <Select
                          value={enrollStatus}
                          onChange={(e) => setEnrollStatus(e.target.value)}
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="ACTIVE">ACTIVE</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </Select>
                      </div>
                      <div className="flex items-end">
                        <Button
                          type="submit"
                          size="sm"
                          className="w-full"
                          disabled={actionBusy === "save-enrollment"}
                        >
                          Save Enrollment
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>

                {/* Delivery Logs */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">
                      Automation Delivery Logs ({selected.deliveryLogs?.length || 0})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="max-h-64 space-y-2 overflow-y-auto text-xs">
                    {(selected.deliveryLogs || []).length === 0 ? (
                      <p className="text-muted-foreground">No delivery attempts recorded yet.</p>
                    ) : (
                      selected.deliveryLogs?.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-border p-2.5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{log.channel}</span>
                              <Badge variant={statusBadgeVariant(log.status)}>{log.status}</Badge>
                              {log.provider ? (
                                <span className="text-[10px] text-muted-foreground">
                                  ({log.provider})
                                </span>
                              ) : null}
                            </div>
                            {log.errorMessage ? (
                              <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                                {log.errorMessage}
                              </p>
                            ) : null}
                          </div>
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
