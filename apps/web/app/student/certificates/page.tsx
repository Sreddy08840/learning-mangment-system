"use client";

import React, { useEffect, useState } from "react";
import { Award, Download } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { API_BASE_URL, apiFetch, getStoredTokens } from "@/lib/api";
import { formatDate } from "@/lib/utils";

export default function StudentCertificatesPage() {
  const [certs, setCerts] = useState<any[]>([]);
  const [completedCourses, setCompletedCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const [cRes, enrRes] = await Promise.all([
        apiFetch<any[]>("/certificates/my-certificates"),
        apiFetch<any[]>("/enrollments/my-courses"),
      ]);
      const earned = cRes.data || [];
      setCerts(earned);
      const earnedCourseIds = new Set(earned.map((c) => c.courseId));
      setCompletedCourses(
        (enrRes.data || []).filter(
          (e) => e.progressPercent === 100 && !earnedCourseIds.has(e.courseId),
        ),
      );
    } catch {
      toast.error("Failed to load certificates");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function generateCertificate(courseId: string) {
    try {
      await apiFetch("/certificates/generate", {
        method: "POST",
        body: JSON.stringify({ courseId }),
      });
      toast.success("AVGOVA SOLUTIONS PRIVATE LIMITED certificate generated!");
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Completion requirements not yet satisfied");
    }
  }

  async function downloadPdf(certId: string, code: string) {
    try {
      const { accessToken } = getStoredTokens();
      const res = await fetch(`${API_BASE_URL}/certificates/${certId}/download`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `AVGOVA-Certificate-${code}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Could not download PDF certificate");
    }
  }

  return (
    <DashboardShell roleRequired="STUDENT" navItems={STUDENT_NAV_ITEMS} title="My Certificates">
      {completedCourses.length > 0 ? (
        <div className="mb-6 space-y-3">
          <h2 className="text-sm font-bold uppercase text-brand-blue">
            Eligible for Certificate Generation
          </h2>
          {completedCourses.map((e) => (
            <Card key={e.id}>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-bold">{e.course.title}</p>
                  <p className="text-xs text-muted-foreground">100% lessons completed</p>
                </div>
                <Button size="sm" onClick={() => generateCertificate(e.courseId)}>
                  <Award className="h-4 w-4" /> Generate Certificate
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {loading ? (
        <Skeleton className="h-64" />
      ) : certs.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No certificates earned yet"
          description="Complete 100% of lessons and pass course quizzes to earn verifiable AVGOVA SOLUTIONS PRIVATE LIMITED PDF certificates."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {certs.map((c) => (
            <Card key={c.id}>
              <CardContent className="space-y-3 p-6">
                <div className="flex items-center justify-between">
                  <Badge variant="cyan">{c.certificateCode}</Badge>
                  <span className="text-xs text-muted-foreground">{formatDate(c.issuedAt)}</span>
                </div>
                <h3 className="text-lg font-bold text-foreground">{c.courseTitle}</h3>
                <p className="text-xs text-muted-foreground">
                  Awarded to <strong>{c.studentName}</strong> &middot; Mentor: {c.mentorName}
                </p>
                <Button size="sm" onClick={() => downloadPdf(c.id, c.certificateCode)}>
                  <Download className="h-4 w-4" /> Download PDF Certificate
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
