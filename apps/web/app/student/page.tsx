"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Award, BookOpen, Calendar, ClipboardList, Compass } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/states";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/utils";

interface StudentOverview {
  metrics: {
    enrolledCourses: number;
    completedCourses: number;
    averageProgress: number;
    upcomingClasses: number;
    pendingAssignments: number;
    certificatesEarned: number;
  };
  enrollments: {
    id: string;
    progressPercent: number;
    course: { id: string; title: string; mentor: { fullName: string } };
  }[];
  upcomingClasses: {
    id: string;
    title: string;
    scheduledAt: string;
    course: { title: string };
  }[];
  pendingAssignments: {
    id: string;
    title: string;
    dueDate: string;
    course: { title: string };
  }[];
}

export default function StudentOverviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState<StudentOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<StudentOverview>("/enrollments/dashboard-overview")
      .then((res) => setData(res.data || null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardShell roleRequired="STUDENT" navItems={STUDENT_NAV_ITEMS} title="Student Dashboard">
      {loading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <Card className="bg-gradient-to-r from-brand-navy to-brand-blue text-white">
            <CardContent className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-cyan">
                  AVGOVA SOLUTIONS PRIVATE LIMITED &middot; Learn. Build. Grow.
                </p>
                <h2 className="mt-1 text-2xl font-bold">Welcome back, {user?.fullName}</h2>
                <p className="mt-1 text-sm text-blue-100">
                  Average course progress: {data.metrics.averageProgress}% &middot;{" "}
                  {data.metrics.certificatesEarned} certificates earned
                </p>
              </div>
              <Link href="/courses">
                <Button variant="accent">
                  <Compass className="h-4 w-4" /> Browse Courses
                </Button>
              </Link>
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Enrolled Courses", value: data.metrics.enrolledCourses, icon: BookOpen },
              { label: "Upcoming Classes", value: data.metrics.upcomingClasses, icon: Calendar },
              {
                label: "Pending Assignments",
                value: data.metrics.pendingAssignments,
                icon: ClipboardList,
              },
              { label: "Certificates", value: data.metrics.certificatesEarned, icon: Award },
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
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Continue Learning</CardTitle>
                <Link href="/student/courses">
                  <Button size="sm" variant="outline">
                    All Courses
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.enrollments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    You have not enrolled in any courses yet.
                  </p>
                ) : (
                  data.enrollments.map((e) => (
                    <Link
                      key={e.id}
                      href={`/student/learn?id=${e.course.id}`}
                      className="block rounded-xl border border-border p-3.5 transition-colors hover:border-brand-blue"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{e.course.title}</span>
                        <Badge variant="cyan">{e.progressPercent}%</Badge>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-brand-blue"
                          style={{ width: `${e.progressPercent}%` }}
                        />
                      </div>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Upcoming Live Classes &amp; Deadlines</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {data.upcomingClasses.map((lc) => (
                  <div key={lc.id} className="rounded-xl border border-border p-3">
                    <p className="font-semibold">{lc.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {lc.course.title} &middot; {formatDateTime(lc.scheduledAt)}
                    </p>
                  </div>
                ))}
                {data.pendingAssignments.map((a) => (
                  <div key={a.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                    <p className="font-semibold">Assignment: {a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.course.title} &middot; Due {formatDate(a.dueDate)}
                    </p>
                  </div>
                ))}
                {data.upcomingClasses.length === 0 && data.pendingAssignments.length === 0 ? (
                  <p className="text-muted-foreground">No upcoming live classes or pending deadlines.</p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
