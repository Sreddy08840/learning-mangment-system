"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ADMIN_NAV_ITEMS } from "@/components/dashboards/admin-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";

export default function AdminOperationsPage() {
  const [settings, setSettings] = useState<any>(null);
  const [liveClasses, setLiveClasses] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch("/admin/settings"),
      apiFetch("/admin/live-classes"),
      apiFetch("/admin/certificates"),
      apiFetch("/admin/audit-logs"),
    ])
      .then(([s, lc, c, a]) => {
        setSettings(s.data);
        setLiveClasses(lc.data || []);
        setCertificates(c.data || []);
        setAuditLogs(a.data || []);
      })
      .catch(() => {});
  }, []);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch("/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          supportEmail: settings.supportEmail,
          allowMentorSignup: settings.allowMentorSignup,
          requireCourseApproval: settings.requireCourseApproval,
          platformFeePercent: Number(settings.platformFeePercent),
          certificatePassMinPct: Number(settings.certificatePassMinPct),
        }),
      });
      setSettings(res.data);
      toast.success("Platform settings saved");
    } catch (err: any) {
      toast.error(err.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardShell
      roleRequired="ADMIN"
      navItems={ADMIN_NAV_ITEMS}
      title="Governance, Monitoring & Settings"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Avigenx LMS Platform Settings</CardTitle>
          </CardHeader>
          <CardContent>
            {settings ? (
              <form onSubmit={saveSettings} className="space-y-4 text-sm">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Support Email</label>
                  <Input
                    value={settings.supportEmail}
                    onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Platform Fee %</label>
                    <Input
                      type="number"
                      value={settings.platformFeePercent}
                      onChange={(e) =>
                        setSettings({ ...settings, platformFeePercent: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Min Quiz Pass %</label>
                    <Input
                      type="number"
                      value={settings.certificatePassMinPct}
                      onChange={(e) =>
                        setSettings({ ...settings, certificatePassMinPct: e.target.value })
                      }
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.allowMentorSignup}
                    onChange={(e) =>
                      setSettings({ ...settings, allowMentorSignup: e.target.checked })
                    }
                  />
                  <span>Allow new mentor applications</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.requireCourseApproval}
                    onChange={(e) =>
                      setSettings({ ...settings, requireCourseApproval: e.target.checked })
                    }
                  />
                  <span>Require admin approval before course publishing</span>
                </label>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Settings"}
                </Button>
              </form>
            ) : null}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Recent Administrative Audit Logs</CardTitle>
          </CardHeader>
          <CardContent className="max-h-80 space-y-2 overflow-y-auto">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between rounded-xl border border-border p-3 text-xs"
              >
                <div>
                  <span className="font-bold text-brand-blue">{log.action}</span>{" "}
                  <span className="text-muted-foreground">by {log.actor?.fullName}</span>
                </div>
                <span className="text-muted-foreground">{formatDateTime(log.createdAt)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Live Class Monitoring ({liveClasses.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {liveClasses.slice(0, 8).map((lc) => (
              <div
                key={lc.id}
                className="flex items-center justify-between rounded-xl border border-border p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-foreground">{lc.title}</p>
                  <p className="text-muted-foreground">
                    {lc.course?.title} &middot; {lc.mentor?.fullName}
                  </p>
                </div>
                <Badge variant="outline">{lc.provider}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Issued Certificates ({certificates.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {certificates.slice(0, 8).map((cert) => (
              <div
                key={cert.id}
                className="flex items-center justify-between rounded-xl border border-border p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-foreground">{cert.studentName}</p>
                  <p className="text-muted-foreground">{cert.courseTitle}</p>
                </div>
                <Badge variant="cyan">{cert.certificateCode}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
