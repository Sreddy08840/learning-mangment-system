"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, FileText, Trash2, Upload, Video } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { uploadLmsFile } from "@/lib/upload";

interface CourseSummary {
  id: string;
  title: string;
  status: string;
}

interface CourseDetail {
  id: string;
  title: string;
  modules: {
    id: string;
    title: string;
    lessons: {
      id: string;
      title: string;
      videoUrl?: string | null;
      isPreview: boolean;
      resources: {
        id: string;
        title: string;
        resourceType: string;
        fileUrl: string;
      }[];
    }[];
  }[];
}

export default function MentorMaterialsPage() {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [courseDetail, setCourseDetail] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);

  // Recorded Video Upload form
  const [targetModuleId, setTargetModuleId] = useState("__new__");
  const [newModuleTitle, setNewModuleTitle] = useState("Module 1: Recorded Lectures");
  const [lessonTitle, setLessonTitle] = useState("");
  const [isPreview, setIsPreview] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPct, setVideoPct] = useState<number | null>(null);

  // PDF / Study Material Upload form
  const [targetLessonId, setTargetLessonId] = useState("");
  const [materialTitle, setMaterialTitle] = useState("");
  const [materialType, setMaterialType] = useState("PDF");
  const [materialFile, setMaterialFile] = useState<File | null>(null);
  const [materialPct, setMaterialPct] = useState<number | null>(null);

  async function loadCourses() {
    setLoading(true);
    try {
      const res = await apiFetch<CourseSummary[]>("/mentors/dashboard/courses");
      const list = res.data || [];
      setCourses(list);
      if (list.length > 0 && !selectedCourseId) {
        setSelectedCourseId(list[0].id);
      }
    } catch {
      toast.error("Failed to load your courses");
    } finally {
      setLoading(false);
    }
  }

  async function loadCourseDetail(courseId: string) {
    if (!courseId) return;
    try {
      const res = await apiFetch<CourseDetail>(`/courses/${courseId}`);
      const detail = res.data || null;
      setCourseDetail(detail);
      if (detail && detail.modules.length > 0) {
        setTargetModuleId(detail.modules[0].id);
        const firstLesson = detail.modules.flatMap((m) => m.lessons)[0];
        if (firstLesson) setTargetLessonId(firstLesson.id);
      } else {
        setTargetModuleId("__new__");
        setTargetLessonId("");
      }
    } catch {
      setCourseDetail(null);
    }
  }

  useEffect(() => {
    loadCourses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedCourseId) {
      loadCourseDetail(selectedCourseId);
    }
  }, [selectedCourseId]);

  const allLessons = useMemo(() => {
    if (!courseDetail) return [];
    return courseDetail.modules.flatMap((m) =>
      m.lessons.map((l) => ({ ...l, moduleTitle: m.title })),
    );
  }, [courseDetail]);

  async function handleUploadRecordedVideo(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !videoFile || !lessonTitle.trim()) {
      toast.error("Select a course, enter a lesson title, and choose a video file");
      return;
    }

    setVideoPct(0);
    try {
      let moduleId = targetModuleId;
      if (moduleId === "__new__" || !moduleId) {
        const modRes = await apiFetch<{ id: string }>(`/courses/${selectedCourseId}/modules`, {
          method: "POST",
          body: JSON.stringify({ title: newModuleTitle.trim() || "Recorded Classes" }),
        });
        moduleId = modRes.data!.id;
      }

      const uploaded = await uploadLmsFile(videoFile, "videos", (pct) => setVideoPct(pct));

      await apiFetch("/lessons", {
        method: "POST",
        body: JSON.stringify({
          moduleId,
          title: lessonTitle.trim(),
          videoUrl: uploaded.fileUrl,
          durationSeconds: 0,
          isPreview,
        }),
      });

      toast.success(`Recorded class "${lessonTitle}" uploaded!`);
      setLessonTitle("");
      setVideoFile(null);
      setIsPreview(false);
      await loadCourseDetail(selectedCourseId);
    } catch (err: any) {
      toast.error(err.message || "Could not upload recorded class");
    } finally {
      setVideoPct(null);
    }
  }

  async function handleUploadStudyMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!targetLessonId || !materialFile || !materialTitle.trim()) {
      toast.error("Select a lesson, enter a material title, and choose a PDF/document");
      return;
    }

    setMaterialPct(0);
    try {
      const uploaded = await uploadLmsFile(materialFile, "resources", (pct) =>
        setMaterialPct(pct),
      );

      await apiFetch(`/lessons/${targetLessonId}/resources`, {
        method: "POST",
        body: JSON.stringify({
          title: materialTitle.trim(),
          resourceType: materialType,
          fileUrl: uploaded.fileUrl,
          fileKey: uploaded.key,
          fileSize: uploaded.fileSize,
        }),
      });

      toast.success(`Study material "${materialTitle}" attached!`);
      setMaterialTitle("");
      setMaterialFile(null);
      await loadCourseDetail(selectedCourseId);
    } catch (err: any) {
      toast.error(err.message || "Could not upload study material");
    } finally {
      setMaterialPct(null);
    }
  }

  async function handleDeleteResource(resourceId: string) {
    try {
      await apiFetch(`/lessons/resources/${resourceId}`, { method: "DELETE" });
      toast.success("Study material removed");
      await loadCourseDetail(selectedCourseId);
    } catch (err: any) {
      toast.error(err.message || "Failed to remove resource");
    }
  }

  return (
    <DashboardShell
      roleRequired="MENTOR"
      navItems={MENTOR_NAV_ITEMS}
      title="Upload Recorded Classes & Study PDFs"
    >
      {loading ? (
        <Skeleton className="h-72" />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Create a course first"
          description="Once you create a course draft, you can upload recorded video lectures and PDF study materials here."
          action={
            <Link href="/mentor/courses">
              <Button>Go to Courses &amp; Builder</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase text-brand-blue">Selected Course</p>
                <p className="text-sm text-muted-foreground">
                  Choose which course to upload recorded video lessons and PDF notes into.
                </p>
              </div>
              <Select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="max-w-md"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.status})
                  </option>
                ))}
              </Select>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Upload Recorded Video */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Video className="h-5 w-5 text-brand-blue" />
                  Upload Recorded Video Class
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUploadRecordedVideo} className="space-y-4 text-sm">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Module</label>
                    <Select
                      value={targetModuleId}
                      onChange={(e) => setTargetModuleId(e.target.value)}
                    >
                      {(courseDetail?.modules || []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                      <option value="__new__">+ Create New Module</option>
                    </Select>
                  </div>

                  {targetModuleId === "__new__" ? (
                    <div>
                      <label className="mb-1 block text-xs font-semibold">New Module Name</label>
                      <Input
                        required
                        value={newModuleTitle}
                        onChange={(e) => setNewModuleTitle(e.target.value)}
                        placeholder="Module 1: Recorded Lectures"
                      />
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-1 block text-xs font-semibold">Lesson Title</label>
                    <Input
                      required
                      value={lessonTitle}
                      onChange={(e) => setLessonTitle(e.target.value)}
                      placeholder="e.g. Lecture 1 - System Architecture"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Video File (.mp4, .webm, .mov up to 500MB)
                    </label>
                    <Input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      required
                      onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={isPreview}
                      onChange={(e) => setIsPreview(e.target.checked)}
                    />
                    Allow Free Preview before enrollment
                  </label>

                  <Button type="submit" disabled={videoPct !== null} className="w-full">
                    <Upload className="h-4 w-4" />
                    {videoPct !== null
                      ? `Uploading Recorded Class (${videoPct}%)...`
                      : "Upload Recorded Class"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Upload Study Material / PDF */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-brand-cyan" />
                  Upload Study Material (PDF / Docs / Slides)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUploadStudyMaterial} className="space-y-4 text-sm">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Target Lesson</label>
                    <Select
                      required
                      value={targetLessonId}
                      onChange={(e) => setTargetLessonId(e.target.value)}
                      disabled={allLessons.length === 0}
                    >
                      {allLessons.length === 0 ? (
                        <option value="">Upload or create a lesson first</option>
                      ) : (
                        allLessons.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.moduleTitle} — {l.title}
                          </option>
                        ))
                      )}
                    </Select>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Material Title</label>
                      <Input
                        required
                        value={materialTitle}
                        onChange={(e) => setMaterialTitle(e.target.value)}
                        placeholder="e.g. Week 1 Notes PDF"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Material Type</label>
                      <Select
                        value={materialType}
                        onChange={(e) => setMaterialType(e.target.value)}
                      >
                        <option value="PDF">PDF Notes</option>
                        <option value="DOCUMENT">Document (DOC/TXT)</option>
                        <option value="PRESENTATION">Slides (PPT/PPTX)</option>
                        <option value="OTHER">Archive (ZIP)</option>
                      </Select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Study Material File (.pdf, .doc, .docx, .ppt, .pptx, .txt, .zip)
                    </label>
                    <Input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.zip"
                      required
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setMaterialFile(file);
                        if (file && !materialTitle.trim()) {
                          setMaterialTitle(file.name.replace(/\.[^.]+$/, ""));
                        }
                      }}
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="navy"
                    disabled={materialPct !== null || allLessons.length === 0}
                    className="w-full"
                  >
                    <Upload className="h-4 w-4" />
                    {materialPct !== null
                      ? `Uploading Study Material (${materialPct}%)...`
                      : "Upload & Attach Study Material"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Current Uploaded Content Overview */}
          <Card>
            <CardHeader>
              <CardTitle>Uploaded Lectures &amp; Study Materials ({allLessons.length} lessons)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {allLessons.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No lessons uploaded yet for this course. Use the Recorded Video Class uploader
                  above to add your first lecture.
                </p>
              ) : (
                allLessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="rounded-xl border border-border p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-foreground">{lesson.title}</p>
                        <p className="text-xs text-muted-foreground">{lesson.moduleTitle}</p>
                      </div>
                      <Badge variant={lesson.videoUrl ? "success" : "outline"}>
                        {lesson.videoUrl ? "Recorded Video Attached" : "No Video"}
                      </Badge>
                    </div>

                    {lesson.resources.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {lesson.resources.map((r) => (
                          <div
                            key={r.id}
                            className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/40 px-3 py-1 text-xs"
                          >
                            <a
                              href={r.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-semibold text-brand-blue hover:underline"
                            >
                              {r.resourceType}: {r.title}
                            </a>
                            <button
                              type="button"
                              onClick={() => handleDeleteResource(r.id)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardShell>
  );
}
