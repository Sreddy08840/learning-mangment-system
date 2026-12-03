"use client";

import React, { useEffect, useState } from "react";
import { ClipboardList, Send } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/utils";

export default function StudentAssignmentsPage() {
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [textDraft, setTextDraft] = useState<Record<string, string>>({});
  const [fileUrlDraft, setFileUrlDraft] = useState<Record<string, string>>({});

  async function loadAssignments() {
    setLoading(true);
    try {
      const res = await apiFetch<any[]>("/assignments");
      setAssignments(res.data || []);
    } catch {
      toast.error("Failed to load assignments");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAssignments();
  }, []);

  async function handleSubmit(assignmentId: string) {
    try {
      await apiFetch("/submissions", {
        method: "POST",
        body: JSON.stringify({
          assignmentId,
          contentText: textDraft[assignmentId] || undefined,
          fileUrl: fileUrlDraft[assignmentId] || undefined,
        }),
      });
      toast.success("Assignment submitted!");
      loadAssignments();
    } catch (err: any) {
      toast.error(err.message || "Submission failed");
    }
  }

  return (
    <DashboardShell roleRequired="STUDENT" navItems={STUDENT_NAV_ITEMS} title="Assignments">
      {loading ? (
        <Skeleton className="h-64" />
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No assignments yet"
          description="Assignments from your enrolled courses will appear here."
        />
      ) : (
        <div className="space-y-4">
          {assignments.map((a) => {
            const sub = a.submissions?.[0];
            return (
              <Card key={a.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-foreground">{a.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        {a.course?.title} &middot; Due {formatDate(a.dueDate)} &middot; Max Marks:{" "}
                        {a.maxMarks}
                      </p>
                    </div>
                    {sub ? (
                      <Badge variant={sub.status === "GRADED" ? "success" : "cyan"}>
                        {sub.status}
                        {sub.marksAwarded !== null && sub.marksAwarded !== undefined
                          ? ` (${sub.marksAwarded}/${a.maxMarks})`
                          : ""}
                      </Badge>
                    ) : (
                      <Badge variant="warning">Pending</Badge>
                    )}
                  </div>

                  <p className="text-sm text-muted-foreground">{a.instructions}</p>

                  {sub?.feedback ? (
                    <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                      <strong>Mentor Feedback:</strong> {sub.feedback}
                    </div>
                  ) : null}

                  <div className="space-y-2 border-t border-border pt-3">
                    <Textarea
                      placeholder="Write your solution summary or repository link..."
                      value={textDraft[a.id] ?? sub?.contentText ?? ""}
                      onChange={(e) => setTextDraft({ ...textDraft, [a.id]: e.target.value })}
                    />
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        placeholder="Optional attachment URL (https://...)"
                        value={fileUrlDraft[a.id] ?? sub?.fileUrl ?? ""}
                        onChange={(e) =>
                          setFileUrlDraft({ ...fileUrlDraft, [a.id]: e.target.value })
                        }
                      />
                      <Button size="sm" onClick={() => handleSubmit(a.id)}>
                        <Send className="h-3.5 w-3.5" /> {sub ? "Resubmit" : "Submit"}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
