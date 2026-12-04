"use client";

import React, { useEffect, useState } from "react";
import { Bell, Plus, Trash2, Upload, Video } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { uploadLmsFile } from "@/lib/upload";
import { formatDateTime } from "@/lib/utils";

interface LiveClassItem {
  id: string;
  title: string;
  description?: string | null;
  provider: "ZOOM" | "GOOGLE_MEET";
  meetingUrl: string;
  scheduledAt: string;
  durationMinutes: number;
  recordingUrl?: string | null;
  status: string;
  course: { id: string; title: string };
}

interface MentorCourseOption {
  id: string;
  title: string;
}

export default function MentorLiveClassesPage() {
  const [classes, setClasses] = useState<LiveClassItem[]>([]);
  const [courses, setCourses] = useState<MentorCourseOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [courseId, setCourseId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [provider, setProvider] = useState<"ZOOM" | "GOOGLE_MEET">("ZOOM");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [creating, setCreating] = useState(false);
  const [uploadingRecId, setUploadingRecId] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [lcRes, cRes] = await Promise.all([
        apiFetch<LiveClassItem[]>("/live-classes"),
        apiFetch<MentorCourseOption[]>("/mentors/dashboard/courses"),
      ]);
      setClasses(lcRes.data || []);
      const cList = cRes.data || [];
      setCourses(cList);
      if (cList.length > 0 && !courseId) setCourseId(cList[0].id);
    } catch {
      toast.error("Failed to load live classes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await apiFetch("/live-classes", {
        method: "POST",
        body: JSON.stringify({
          courseId,
          title,
          description,
          provider,
          meetingUrl,
          scheduledAt: new Date(scheduledAt).toISOString(),
          durationMinutes: Number(durationMinutes) || 60,
        }),
      });
      toast.success("Live class scheduled and enrolled students notified");
      setTitle("");
      setDescription("");
      setMeetingUrl("");
      setScheduledAt("");
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Could not schedule live class");
    } finally {
      setCreating(false);
    }
  }

  async function handleRemind(id: string) {
    try {
      const res = await apiFetch<{ notifiedStudents: number }>(`/live-classes/${id}/remind`, {
        method: "POST",
      });
      toast.success(`Reminders sent to ${res.data?.notifiedStudents ?? 0} enrolled students`);
    } catch (err: any) {
      toast.error(err.message || "Failed to send reminders");
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/live-classes/${id}`, { method: "DELETE" });
      toast.success("Live class deleted");
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Could not delete live class");
    }
  }

  async function handleRecordingUpload(id: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRecId(id);
    try {
      const uploaded = await uploadLmsFile(file, "videos");
      await apiFetch(`/live-classes/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ recordingUrl: uploaded.fileUrl, status: "COMPLETED" }),
      });
      toast.success("Class recording uploaded and linked for students");
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Recording upload failed");
    } finally {
      setUploadingRecId(null);
      e.target.value = "";
    }
  }

  return (
    <DashboardShell roleRequired="MENTOR" navItems={MENTOR_NAV_ITEMS} title="Live Classes">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Schedule Live Session</CardTitle>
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
                <label className="mb-1 block text-xs font-semibold">Session Title</label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Weekly Architecture Q&A"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Provider</label>
                  <Select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as "ZOOM" | "GOOGLE_MEET")}
                  >
                    <option value="ZOOM">Zoom</option>
                    <option value="GOOGLE_MEET">Google Meet</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Duration (min)</label>
                  <Input
                    type="number"
                    min={15}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Meeting Link</label>
                <Input
                  required
                  type="url"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://zoom.us/j/... or https://meet.google.com/..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Date &amp; Time</label>
                <Input
                  required
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Description</label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Agenda and prerequisites..."
                />
              </div>
              <Button type="submit" disabled={creating || courses.length === 0} className="w-full">
                <Plus className="h-4 w-4" />
                {creating ? "Scheduling..." : "Schedule Live Class"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          {loading ? (
            <Skeleton className="h-64" />
          ) : classes.length === 0 ? (
            <EmptyState
              icon={Video}
              title="No live classes scheduled"
              description="Use the form to schedule a Zoom or Google Meet session for your students."
            />
          ) : (
            classes.map((lc) => (
              <Card key={lc.id}>
                <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-foreground">{lc.title}</h3>
                      <Badge variant="cyan">{lc.provider}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {lc.course.title} &middot; {formatDateTime(lc.scheduledAt)} ({lc.durationMinutes} min)
                    </p>
                    <a
                      href={lc.meetingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-xs font-medium text-brand-blue hover:underline"
                    >
                      {lc.meetingUrl}
                    </a>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted">
                      <Upload className="h-3.5 w-3.5 text-brand-blue" />
                      {uploadingRecId === lc.id
                        ? "Uploading..."
                        : lc.recordingUrl
                          ? "Replace Recording"
                          : "Upload Recording"}
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={(e) => handleRecordingUpload(lc.id, e)}
                      />
                    </label>
                    <Button size="sm" variant="outline" onClick={() => handleRemind(lc.id)}>
                      <Bell className="h-3.5 w-3.5" /> Send Reminder
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(lc.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
