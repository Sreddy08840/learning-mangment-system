"use client";

import React, { useEffect, useState } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/utils";

interface AssignmentItem {
  id: string;
  title: string;
  instructions: string;
  maxMarks: number;
  dueDate: string;
  course: { id: string; title: string };
  _count: { submissions: number };
}

interface SubmissionItem {
  id: string;
  contentText?: string | null;
  fileUrl?: string | null;
  status: string;
  marksAwarded?: number | null;
  feedback?: string | null;
  submittedAt: string;
  student: { fullName: string; email: string };
}

export default function MentorAssignmentsPage() {
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [courses, setCourses] = useState<{ id: string; title: string }[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [courseId, setCourseId] = useState("");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");
  const [dueDate, setDueDate] = useState("");
  const [creating, setCreating] = useState(false);

  const [marksDraft, setMarksDraft] = useState<Record<string, string>>({});
  const [feedbackDraft, setFeedbackDraft] = useState<Record<string, string>>({});

  async function loadAll() {
    setLoading(true);
    try {
      const [aRes, cRes] = await Promise.all([
        apiFetch<AssignmentItem[]>("/assignments"),
        apiFetch<{ id: string; title: string }[]>("/mentors/dashboard/courses"),
      ]);
      setAssignments(aRes.data || []);
      const cList = cRes.data || [];
      setCourses(cList);
      if (cList.length > 0 && !courseId) setCourseId(cList[0].id);
    } catch {
      toast.error("Failed to load assignments");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadSubmissions(assignmentId: string) {
    setSelectedId(assignmentId);
    try {
      const res = await apiFetch<SubmissionItem[]>(`/assignments/${assignmentId}/submissions`);
      setSubmissions(res.data || []);
    } catch {
      toast.error("Failed to load submissions");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await apiFetch("/assignments", {
        method: "POST",
        body: JSON.stringify({
          courseId,
          title,
          instructions,
          maxMarks: Number(maxMarks) || 100,
          dueDate: new Date(dueDate).toISOString(),
        }),
      });
      toast.success("Assignment published");
      setTitle("");
      setInstructions("");
      setDueDate("");
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Could not create assignment");
    } finally {
      setCreating(false);
    }
  }

  async function handleGrade(submissionId: string) {
    try {
      await apiFetch(`/submissions/${submissionId}/grade`, {
        method: "PATCH",
        body: JSON.stringify({
          marksAwarded: Number(marksDraft[submissionId] || 0),
          feedback: feedbackDraft[submissionId] || "",
          status: "GRADED",
        }),
      });
      toast.success("Submission graded and student notified");
      if (selectedId) loadSubmissions(selectedId);
    } catch (err: any) {
      toast.error(err.message || "Grading failed");
    }
  }

  return (
    <DashboardShell roleRequired="MENTOR" navItems={MENTOR_NAV_ITEMS} title="Assignments">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Create Assignment</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3.5 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold">Course</label>
                <Select required value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Title</label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Build REST API Pagination"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Instructions</label>
                <Textarea
                  required
                  minLength={10}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Detailed task requirements..."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Max Marks</label>
                  <Input
                    type="number"
                    min={1}
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Due Date</label>
                  <Input
                    required
                    type="datetime-local"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" disabled={creating || courses.length === 0} className="w-full">
                <Plus className="h-4 w-4" />
                {creating ? "Creating..." : "Create Assignment"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          {loading ? (
            <Skeleton className="h-64" />
          ) : assignments.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No assignments yet"
              description="Create an assignment for your students using the panel on the left."
            />
          ) : (
            assignments.map((a) => (
              <Card key={a.id}>
                <CardContent className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-foreground">{a.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        {a.course.title} &middot; Due {formatDate(a.dueDate)} &middot; Max {a.maxMarks}{" "}
                        marks
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => loadSubmissions(a.id)}
                    >
                      View Submissions ({a._count.submissions})
                    </Button>
                  </div>

                  {selectedId === a.id ? (
                    <div className="mt-4 space-y-3 border-t border-border pt-4">
                      {submissions.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No student submissions yet.</p>
                      ) : (
                        submissions.map((sub) => (
                          <div
                            key={sub.id}
                            className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-foreground">
                                {sub.student.fullName} ({sub.student.email})
                              </span>
                              <Badge variant={sub.status === "GRADED" ? "success" : "warning"}>
                                {sub.status}
                              </Badge>
                            </div>
                            {sub.contentText ? (
                              <p className="text-foreground">{sub.contentText}</p>
                            ) : null}
                            {sub.fileUrl ? (
                              <a
                                href={sub.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-block font-semibold text-brand-blue hover:underline"
                              >
                                View Submitted File
                              </a>
                            ) : null}
                            <div className="grid gap-2 pt-2 sm:grid-cols-12">
                              <Input
                                type="number"
                                min={0}
                                max={a.maxMarks}
                                placeholder={`Marks / ${a.maxMarks}`}
                                value={
                                  marksDraft[sub.id] ??
                                  (sub.marksAwarded !== null && sub.marksAwarded !== undefined
                                    ? String(sub.marksAwarded)
                                    : "")
                                }
                                onChange={(e) =>
                                  setMarksDraft({ ...marksDraft, [sub.id]: e.target.value })
                                }
                                className="sm:col-span-3"
                              />
                              <Input
                                placeholder="Mentor feedback..."
                                value={feedbackDraft[sub.id] ?? sub.feedback ?? ""}
                                onChange={(e) =>
                                  setFeedbackDraft({ ...feedbackDraft, [sub.id]: e.target.value })
                                }
                                className="sm:col-span-6"
                              />
                              <Button
                                size="sm"
                                className="sm:col-span-3"
                                onClick={() => handleGrade(sub.id)}
                              >
                                Save Grade
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
