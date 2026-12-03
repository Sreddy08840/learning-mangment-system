"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, CreditCard, GraduationCap, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ADMIN_NAV_ITEMS } from "@/components/dashboards/admin-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";

interface AdminOverview {
  metrics: {
    totalStudents: number;
    totalMentors: number;
    pendingMentors: number;
    totalCourses: number;
    publishedCourses: number;
    pendingCourses: number;
    totalEnrollments: number;
    totalRevenue: number;
  };
  recentRegistrations: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    status: string;
    createdAt: string;
  }[];
  popularCourses: {
    id: string;
    title: string;
    courseType: string;
    price: string | number;
    category: { name: string };
    mentor: { fullName: string };
    _count: { enrollments: number };
  }[];
  enrollmentAnalytics: { month: string; enrollments: number }[];
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<AdminOverview>("/admin/overview")
      .then((res) => setData(res.data || null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const maxBar = Math.max(
    1,
    ...(data?.enrollmentAnalytics.map((a) => a.enrollments) || [1]),
  );

  return (
    <DashboardShell
      roleRequired="ADMIN"
      navItems={ADMIN_NAV_ITEMS}
      title="Avigenx Admin Overview"
    >
      {loading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                label: "Total Students",
                value: data.metrics.totalStudents,
                sub: `${data.metrics.totalEnrollments} enrollments`,
                icon: GraduationCap,
              },
              {
                label: "Total Mentors",
                value: data.metrics.totalMentors,
                sub: `${data.metrics.pendingMentors} pending review`,
                icon: Users,
              },
              {
                label: "Courses",
                value: data.metrics.totalCourses,
                sub: `${data.metrics.publishedCourses} published / ${data.metrics.pendingCourses} pending`,
                icon: BookOpen,
              },
              {
                label: "Enrollments",
                value: data.metrics.totalEnrollments,
                sub: "Active & completed",
                icon: GraduationCap,
              },
              {
                label: "Total Revenue",
                value: formatCurrency(data.metrics.totalRevenue, "INR"),
                sub: "Verified Razorpay payments",
                icon: CreditCard,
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

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>6-Month Enrollment Analytics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex h-56 items-end justify-between gap-3 pt-4">
                  {data.enrollmentAnalytics.map((item) => {
                    const heightPct = Math.max(8, Math.round((item.enrollments / maxBar) * 100));
                    return (
                      <div key={item.month} className="flex flex-1 flex-col items-center gap-2">
                        <span className="text-xs font-bold text-foreground">
                          {item.enrollments}
                        </span>
                        <div className="flex h-40 w-full items-end rounded-xl bg-muted/50 p-1">
                          <div
                            style={{ height: `${heightPct}%` }}
                            className="w-full rounded-lg bg-gradient-to-t from-brand-blue to-brand-cyan transition-all"
                          />
                        </div>
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {item.month}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Recent Registrations</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.recentRegistrations.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{u.fullName}</p>
                      <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant={u.role === "MENTOR" ? "cyan" : "default"}>{u.role}</Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {formatDate(u.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Popular Courses</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                      <th className="py-2.5 pr-4">Course</th>
                      <th className="py-2.5 pr-4">Mentor</th>
                      <th className="py-2.5 pr-4">Category</th>
                      <th className="py-2.5 pr-4">Pricing</th>
                      <th className="py-2.5">Enrollments</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.popularCourses.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 pr-4 font-semibold text-foreground">{c.title}</td>
                        <td className="py-3 pr-4 text-muted-foreground">{c.mentor.fullName}</td>
                        <td className="py-3 pr-4 text-muted-foreground">{c.category.name}</td>
                        <td className="py-3 pr-4">
                          {c.courseType === "FREE" ? "Free" : formatCurrency(c.price)}
                        </td>
                        <td className="py-3 font-bold text-brand-blue">{c._count.enrollments}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardShell>
  );
}
