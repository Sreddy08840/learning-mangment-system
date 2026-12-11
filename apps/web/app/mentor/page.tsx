"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BookOpen, ClipboardList, Users, Video } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";

interface MentorOverview {
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  metrics: {
    totalCourses: number;
    publishedCourses: number;
    totalEnrollments: number;
    upcomingLiveClassesCount: number;
    pendingAssignments: number;
  };
  upcomingLiveClasses: {
    id: string;
    title: string;
    scheduledAt: string;
    provider: string;
    course: { title: string };
  }[];
  recentActivity: {
    id: string;
    enrolledAt: string;
    student: { fullName: string; email: string };
    course: { title: string };
  }[];
}

export default function MentorDashboardPage() {
  const [data, setData] = useState<MentorOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<MentorOverview>("/mentors/dashboard/overview")
      .then((res) => setData(res.data || null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardShell roleRequired="MENTOR" navItems={MENTOR_NAV_ITEMS} title="Mentor Dashboard">
      {loading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {data.approvalStatus !== "APPROVED" ? (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">Mentor Approval Status: {data.approvalStatus}</p>
                <p className="mt-1 text-sm">
                  Your AVGOVA SOLUTIONS PRIVATE LIMITED mentor profile is awaiting administrator approval. Course
                  creation and publishing are enabled once approved.
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Total Courses",
                value: data.metrics.totalCourses,
                sub: `${data.metrics.publishedCourses} published`,
                icon: BookOpen,
              },
              {
                label: "Enrolled Students",
                value: data.metrics.totalEnrollments,
                sub: "Across your courses",
                icon: Users,
              },
              {
                label: "Upcoming Live Classes",
                value: data.metrics.upcomingLiveClassesCount,
                sub: "Scheduled sessions",
                icon: Video,
              },
              {
                label: "Pending Evaluations",
                value: data.metrics.pendingAssignments,
                sub: "Assignment submissions",
                icon: ClipboardList,
              },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <Card key={stat.label}>
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase text-muted-foreground">
                        {stat.label}
                      </span>
                      <Icon className="h-4 w-4 text-brand-blue" />
                    </div>
                    <p className="mt-2 text-2xl font-extrabold text-foreground">{stat.value}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{stat.sub}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Upcoming Live Classes</CardTitle>
                <Link href="/mentor/live-classes">
                  <Button size="sm" variant="outline">
                    Manage
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.upcomingLiveClasses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No upcoming live sessions scheduled.</p>
                ) : (
                  data.upcomingLiveClasses.map((lc) => (
                    <div
                      key={lc.id}
                      className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{lc.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {lc.course.title} &middot; {formatDateTime(lc.scheduledAt)}
                        </p>
                      </div>
                      <Badge variant="cyan">{lc.provider}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Student Enrollments</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.recentActivity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No recent student enrollments.</p>
                ) : (
                  data.recentActivity.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{act.student.fullName}</p>
                        <p className="text-xs text-muted-foreground">Enrolled in {act.course.title}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(act.enrolledAt)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
