"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, MessageSquare, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";

export default function StudentCoursesPage() {
  const router = useRouter();
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<any[]>("/enrollments/my-courses")
      .then((res) => setEnrollments(res.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function messageMentor(mentorId: string, courseId: string) {
    try {
      await apiFetch("/conversations", {
        method: "POST",
        body: JSON.stringify({ mentorId, courseId }),
      });
      router.push("/student/chat");
    } catch (err: any) {
      toast.error(err.message || "Could not open chat");
    }
  }

  return (
    <DashboardShell roleRequired="STUDENT" navItems={STUDENT_NAV_ITEMS} title="My Enrolled Courses">
      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : enrollments.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="You have not enrolled in any courses yet"
          description="Explore AVGOVA SOLUTIONS PRIVATE LIMITED free and paid courses to start learning."
          action={
            <Link href="/courses">
              <Button>Browse Courses</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {enrollments.map((enr) => (
            <Card key={enr.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <Badge variant="outline">{enr.course.category?.name}</Badge>
                  <Badge variant={enr.status === "COMPLETED" ? "success" : "cyan"}>
                    {enr.progressPercent}%
                  </Badge>
                </div>
                <h3 className="text-base font-bold text-foreground">{enr.course.title}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Mentor: {enr.course.mentor?.fullName}
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-brand-blue"
                    style={{ width: `${enr.progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="mt-5 flex gap-2">
                <Link href={`/student/learn?id=${enr.course.id}`} className="flex-1">
                  <Button size="sm" className="w-full">
                    <PlayCircle className="h-4 w-4" /> Open Player
                  </Button>
                </Link>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => messageMentor(enr.course.mentorId, enr.course.id)}
                >
                  <MessageSquare className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
