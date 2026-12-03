"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Video } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";

export default function StudentLiveClassesPage() {
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<any[]>("/live-classes")
      .then((res) => setClasses(res.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardShell roleRequired="STUDENT" navItems={STUDENT_NAV_ITEMS} title="Live Classes">
      {loading ? (
        <Skeleton className="h-64" />
      ) : classes.length === 0 ? (
        <EmptyState
          icon={Video}
          title="No live classes scheduled"
          description="Scheduled Zoom and Google Meet sessions for your enrolled courses will appear here."
        />
      ) : (
        <div className="space-y-3">
          {classes.map((lc) => (
            <Card key={lc.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-foreground">{lc.title}</h3>
                    <Badge variant="cyan">{lc.provider}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {lc.course?.title} &middot; Mentor: {lc.mentor?.fullName} &middot;{" "}
                    {formatDateTime(lc.scheduledAt)} ({lc.durationMinutes} min)
                  </p>
                  {lc.description ? (
                    <p className="text-xs text-muted-foreground">{lc.description}</p>
                  ) : null}
                </div>

                <div className="flex gap-2">
                  <a href={lc.meetingUrl} target="_blank" rel="noreferrer">
                    <Button size="sm">
                      Join Class <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </a>
                  {lc.recordingUrl ? (
                    <a href={lc.recordingUrl} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="outline">
                        Recording
                      </Button>
                    </a>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
