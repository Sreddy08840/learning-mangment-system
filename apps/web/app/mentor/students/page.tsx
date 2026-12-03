"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, Users } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";

export default function MentorStudentsPage() {
  const router = useRouter();
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<any[]>("/mentors/dashboard/students")
      .then((res) => setEnrollments(res.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function startChat(studentId: string, courseId: string) {
    try {
      await apiFetch("/conversations", {
        method: "POST",
        body: JSON.stringify({ studentId, courseId }),
      });
      router.push("/mentor/chat");
    } catch (err: any) {
      toast.error(err.message || "Could not start conversation");
    }
  }

  return (
    <DashboardShell roleRequired="MENTOR" navItems={MENTOR_NAV_ITEMS} title="Enrolled Students">
      {loading ? (
        <Skeleton className="h-64" />
      ) : enrollments.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No enrolled students yet"
          description="Once students enroll in your published courses, their progress and assessment scores appear here."
        />
      ) : (
        <div className="space-y-3">
          {enrollments.map((enr) => (
            <Card key={enr.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-foreground">{enr.student.fullName}</h3>
                    <Badge variant="cyan">{enr.progressPercent}% Complete</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {enr.student.email} &middot; Course: {enr.course.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Quizzes attempted: {enr.student.quizAttempts?.length ?? 0} &middot; Assignments
                    submitted: {enr.student.submissions?.length ?? 0}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => startChat(enr.student.id, enr.course.id)}
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Message Student
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
