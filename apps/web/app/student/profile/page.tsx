"use client";

import React, { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { API_BASE_URL, apiFetch, getStoredTokens } from "@/lib/api";
import { formatCurrency, formatDateTime } from "@/lib/utils";

export default function StudentProfilePage() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState("");
  const [education, setEducation] = useState("");
  const [skills, setSkills] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [payments, setPayments] = useState<any[]>([]);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || "");
      setEducation(user.studentProfile?.education || "");
      setSkills((user.studentProfile?.skills || []).join(", "));
      setBio(user.studentProfile?.bio || "");
      setCity(user.studentProfile?.city || "");
      setCountry(user.studentProfile?.country || "");
    }
    apiFetch<{ payments: any[] }>("/payments/my-history")
      .then((res) => setPayments(res.data?.payments || []))
      .catch(() => {});
    apiFetch<any[]>("/registrations/my")
      .then((res) => setRegistrations(res.data || []))
      .catch(() => {});
  }, [user]);

  async function downloadMyDoc(regId: string, kind: "offer-letter" | "invoice", fallback: string) {
    try {
      const { accessToken } = getStoredTokens();
      const resp = await fetch(`${API_BASE_URL}/registrations/my/${regId}/${kind}`, {
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          "x-portal-auth": "bearer",
        },
        credentials: "include",
      });
      if (!resp.ok) throw new Error("Could not download document");
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fallback;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err.message || "Download failed");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/users/me/student", {
        method: "PATCH",
        body: JSON.stringify({
          fullName,
          education,
          bio,
          city,
          country,
          skills: skills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      await refreshUser();
      toast.success("Student profile updated");
    } catch (err: any) {
      toast.error(err.message || "Could not update profile");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardShell
      roleRequired="STUDENT"
      navItems={STUDENT_NAV_ITEMS}
      title="Profile & Payment History"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Personal Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold">Full Name</label>
                <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Education</label>
                <Input value={education} onChange={(e) => setEducation(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Skills (comma-separated)</label>
                <Input value={skills} onChange={(e) => setSkills(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">City</label>
                  <Input value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Country</label>
                  <Input value={country} onChange={(e) => setCountry(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Bio</label>
                <Textarea value={bio} onChange={(e) => setBio(e.target.value)} />
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Payment History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No paid course transactions yet.</p>
            ) : (
              payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-border p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-foreground">{p.course?.title}</p>
                    <p className="text-muted-foreground">
                      Order: {p.razorpayOrderId} &middot; {formatDateTime(p.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{formatCurrency(p.amount, p.currency)}</p>
                    <Badge variant={p.status === "PAID" ? "success" : "destructive"}>
                      {p.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {registrations.length > 0 ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Registrations, Offer Letters & Invoices</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {registrations.map((reg) => (
              <div
                key={reg.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{reg.courseName}</span>
                    <Badge variant="navy">{reg.studentCode}</Badge>
                    <Badge
                      variant={
                        reg.registrationStatus === "APPROVED"
                          ? "success"
                          : reg.registrationStatus === "REJECTED"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {reg.registrationStatus}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    Duration: {reg.courseDuration} &middot; Offer No: {reg.offerLetterNumber || "—"} &middot; Invoice:{" "}
                    {reg.invoiceNumber || "—"} ({reg.invoiceStatus})
                    {reg.invoice
                      ? ` · Paid ${formatCurrency(reg.invoice.paidAmount, reg.invoice.currency || "INR")}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadMyDoc(reg.id, "offer-letter", `Offer_Letter_${reg.studentCode}.pdf`)
                    }
                  >
                    <FileText className="h-3.5 w-3.5" /> Offer Letter
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadMyDoc(
                        reg.id,
                        "invoice",
                        `Invoice_${reg.studentCode}_${reg.invoiceNumber || "INV"}.pdf`,
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" /> Invoice
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </DashboardShell>
  );
}
