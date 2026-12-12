"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Plus,
  Send,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { uploadLmsFile } from "@/lib/upload";

interface BuilderCourse {
  id: string;
  title: string;
  subtitle?: string | null;
  description: string;
  thumbnailUrl?: string | null;
  status: string;
  courseType: "FREE" | "PAID";
  price: string | number;
  skillLevel: string;
  language: string;
  durationMinutes: number;
  learningObjectives: string[];
  prerequisites: string[];
  modules: {
    id: string;
    title: string;
    description?: string | null;
    orderIndex: number;
    lessons: {
      id: string;
      title: string;
      description?: string | null;
      videoUrl?: string | null;
      durationSeconds: number;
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

function CourseBuilderPage() {
  const id = useSearchParams().get("id") ?? "";
  const [course, setCourse] = useState<BuilderCourse | null>(null);
  const [loading, setLoading] = useState(true);

  // Module creation
  const [moduleTitle, setModuleTitle] = useState("");
  const [moduleDesc, setModuleDesc] = useState("");

  // Lesson creation per module
  const [lessonTargetMod, setLessonTargetMod] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonDesc, setLessonDesc] = useState("");
  const [lessonVideoUrl, setLessonVideoUrl] = useState("");
  const [lessonDurationSec, setLessonDurationSec] = useState("600");
  const [lessonPreview, setLessonPreview] = useState(false);
  const [videoUploadPct, setVideoUploadPct] = useState<number | null>(null);

  // Replace/upload video on an existing lesson
  const [uploadingLessonId, setUploadingLessonId] = useState<string | null>(null);

  // Resource / study material creation per lesson
  const [resTargetLesson, setResTargetLesson] = useState<string | null>(null);
  const [resTitle, setResTitle] = useState("");
  const [resType, setResType] = useState("PDF");
  const [resUrl, setResUrl] = useState("");
  const [resUploadPct, setResUploadPct] = useState<number | null>(null);
  const [resFileSize, setResFileSize] = useState<number | null>(null);
  const [resFileKey, setResFileKey] = useState<string | null>(null);

  // Thumbnail upload
  const [thumbUploading, setThumbUploading] = useState(false);

  async function loadCourse() {
    if (!id) {
      setCourse(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<BuilderCourse>(`/courses/${id}`);
      setCourse(res.data || null);
    } catch {
      toast.error("Failed to load course");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCourse();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleThumbnailUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !course) return;
    setThumbUploading(true);
    try {
      const uploaded = await uploadLmsFile(file, "thumbnails");
      setCourse({ ...course, thumbnailUrl: uploaded.fileUrl });
      toast.success("Thumbnail uploaded — click Save Course Settings to persist");
    } catch (err: any) {
      toast.error(err.message || "Thumbnail upload failed");
    } finally {
      setThumbUploading(false);
      e.target.value = "";
    }
  }

  async function handleSaveMeta(e: React.FormEvent) {
    e.preventDefault();
    if (!course) return;
    try {
      await apiFetch(`/courses/${course.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: course.title,
          subtitle: course.subtitle,
          description: course.description,
          thumbnailUrl: course.thumbnailUrl,
          courseType: course.courseType,
          price: course.courseType === "FREE" ? 0 : Number(course.price),
          durationMinutes: Number(course.durationMinutes) || 0,
        }),
      });
      toast.success("Course details saved");
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Could not update course");
    }
  }

  async function handleAddModule(e: React.FormEvent) {
    e.preventDefault();
    if (!course || !moduleTitle.trim()) return;
    try {
      await apiFetch(`/courses/${course.id}/modules`, {
        method: "POST",
        body: JSON.stringify({ title: moduleTitle.trim(), description: moduleDesc.trim() }),
      });
      toast.success("Module added");
      setModuleTitle("");
      setModuleDesc("");
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Failed to add module");
    }
  }

  async function handleDeleteModule(modId: string) {
    try {
      await apiFetch(`/modules/${modId}`, { method: "DELETE" });
      toast.success("Module deleted");
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete module");
    }
  }

  async function handleNewLessonVideoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoUploadPct(0);
    try {
      const uploaded = await uploadLmsFile(file, "videos", (pct) => setVideoUploadPct(pct));
      setLessonVideoUrl(uploaded.fileUrl);
      toast.success(`Recorded class "${file.name}" uploaded`);
    } catch (err: any) {
      toast.error(err.message || "Video upload failed");
    } finally {
      setVideoUploadPct(null);
      e.target.value = "";
    }
  }

  async function handleExistingLessonVideoUpload(
    lessonId: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLessonId(lessonId);
    try {
      const uploaded = await uploadLmsFile(file, "videos");
      await apiFetch(`/lessons/${lessonId}`, {
        method: "PATCH",
        body: JSON.stringify({ videoUrl: uploaded.fileUrl }),
      });
      toast.success(`Recorded video uploaded to lesson`);
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Failed to upload recorded video");
    } finally {
      setUploadingLessonId(null);
      e.target.value = "";
    }
  }

  async function handleAddLesson(e: React.FormEvent) {
    e.preventDefault();
    if (!lessonTargetMod) return;
    try {
      await apiFetch("/lessons", {
        method: "POST",
        body: JSON.stringify({
          moduleId: lessonTargetMod,
          title: lessonTitle,
          description: lessonDesc,
          videoUrl: lessonVideoUrl,
          durationSeconds: Number(lessonDurationSec) || 0,
          isPreview: lessonPreview,
        }),
      });
      toast.success("Lesson added");
      setLessonTargetMod(null);
      setLessonTitle("");
      setLessonDesc("");
      setLessonVideoUrl("");
      setLessonPreview(false);
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Failed to add lesson");
    }
  }

  async function handleDeleteLesson(lessonId: string) {
    try {
      await apiFetch(`/lessons/${lessonId}`, { method: "DELETE" });
      toast.success("Lesson deleted");
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete lesson");
    }
  }

  async function handleResourceFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setResUploadPct(0);
    try {
      const uploaded = await uploadLmsFile(file, "resources", (pct) => setResUploadPct(pct));
      setResUrl(uploaded.fileUrl);
      setResFileKey(uploaded.key);
      setResFileSize(uploaded.fileSize);
      if (!resTitle.trim()) {
        setResTitle(file.name.replace(/\.[^.]+$/, ""));
      }
      if (file.name.toLowerCase().endsWith(".pdf")) setResType("PDF");
      else if (/\.(ppt|pptx)$/i.test(file.name)) setResType("PRESENTATION");
      else if (/\.(doc|docx|txt)$/i.test(file.name)) setResType("DOCUMENT");
      toast.success(`Study material "${file.name}" uploaded — click Attach to save`);
    } catch (err: any) {
      toast.error(err.message || "Study material upload failed");
    } finally {
      setResUploadPct(null);
      e.target.value = "";
    }
  }

  async function handleAddResource(e: React.FormEvent) {
    e.preventDefault();
    if (!resTargetLesson) return;
    try {
      await apiFetch(`/lessons/${resTargetLesson}/resources`, {
        method: "POST",
        body: JSON.stringify({
          title: resTitle,
          resourceType: resType,
          fileUrl: resUrl,
          fileKey: resFileKey,
          fileSize: resFileSize,
        }),
      });
      toast.success("Study material attached to lesson");
      setResTargetLesson(null);
      setResTitle("");
      setResUrl("");
      setResFileKey(null);
      setResFileSize(null);
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Failed to attach resource");
    }
  }

  async function handleDeleteResource(resourceId: string) {
    try {
      await apiFetch(`/lessons/resources/${resourceId}`, { method: "DELETE" });
      toast.success("Study material removed");
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Failed to remove resource");
    }
  }

  async function handleSubmitForApproval() {
    if (!course) return;
    try {
      await apiFetch(`/courses/${course.id}/submit`, { method: "POST" });
      toast.success("Course submitted for admin approval!");
      loadCourse();
    } catch (err: any) {
      toast.error(err.message || "Could not submit course");
    }
  }

  return (
    <DashboardShell roleRequired="MENTOR" navItems={MENTOR_NAV_ITEMS} title="Course Builder">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/mentor/courses">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" /> Back to Courses
          </Button>
        </Link>
        {course ? (
          <div className="flex items-center gap-3">
            <Badge variant={course.status === "PUBLISHED" ? "success" : "warning"}>
              {course.status}
            </Badge>
            {course.status === "DRAFT" || course.status === "REJECTED" ? (
              <Button size="sm" onClick={handleSubmitForApproval}>
                <Send className="h-4 w-4" /> Submit for Approval
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {loading || !course ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Course Metadata */}
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle>Course Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveMeta} className="space-y-3 text-sm">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Title</label>
                  <Input
                    value={course.title}
                    onChange={(e) => setCourse({ ...course, title: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Subtitle</label>
                  <Input
                    value={course.subtitle || ""}
                    onChange={(e) => setCourse({ ...course, subtitle: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Thumbnail Image</label>
                  <div className="flex gap-2">
                    <Input
                      value={course.thumbnailUrl || ""}
                      onChange={(e) => setCourse({ ...course, thumbnailUrl: e.target.value })}
                      placeholder="https://... or upload"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold hover:bg-muted">
                      <Upload className="h-3.5 w-3.5" />
                      {thumbUploading ? "..." : "Upload"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleThumbnailUpload}
                      />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Description</label>
                  <Textarea
                    value={course.description}
                    onChange={(e) => setCourse({ ...course, description: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Type</label>
                    <Select
                      value={course.courseType}
                      onChange={(e) =>
                        setCourse({
                          ...course,
                          courseType: e.target.value as "FREE" | "PAID",
                          price: e.target.value === "FREE" ? 0 : course.price,
                        })
                      }
                    >
                      <option value="FREE">Free</option>
                      <option value="PAID">Paid</option>
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Price (INR)</label>
                    <Input
                      type="number"
                      disabled={course.courseType === "FREE"}
                      value={course.price}
                      onChange={(e) => setCourse({ ...course, price: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Duration (Minutes)</label>
                  <Input
                    type="number"
                    value={course.durationMinutes}
                    onChange={(e) =>
                      setCourse({ ...course, durationMinutes: Number(e.target.value) })
                    }
                  />
                </div>
                <Button type="submit" className="w-full">
                  Save Course Settings
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Modules & Lessons */}
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <CardHeader>
                <CardTitle>Add Curriculum Module</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddModule} className="grid gap-3 sm:grid-cols-12">
                  <Input
                    required
                    value={moduleTitle}
                    onChange={(e) => setModuleTitle(e.target.value)}
                    placeholder="Module title (e.g. Module 1: Fundamentals)"
                    className="sm:col-span-5"
                  />
                  <Input
                    value={moduleDesc}
                    onChange={(e) => setModuleDesc(e.target.value)}
                    placeholder="Short description"
                    className="sm:col-span-5"
                  />
                  <Button type="submit" className="sm:col-span-2">
                    <Plus className="h-4 w-4" /> Add
                  </Button>
                </form>
              </CardContent>
            </Card>

            {course.modules.map((mod, idx) => (
              <Card key={mod.id}>
                <CardHeader className="flex flex-row items-center justify-between bg-muted/40 py-4">
                  <div>
                    <CardTitle className="text-base">
                      Module {idx + 1}: {mod.title}
                    </CardTitle>
                    {mod.description ? (
                      <p className="text-xs text-muted-foreground">{mod.description}</p>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setLessonTargetMod(lessonTargetMod === mod.id ? null : mod.id)
                      }
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Lesson
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteModule(mod.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-4">
                  {lessonTargetMod === mod.id ? (
                    <form
                      onSubmit={handleAddLesson}
                      className="space-y-3 rounded-xl border border-brand-blue/30 bg-blue-50/40 p-4 dark:bg-blue-950/20"
                    >
                      <p className="text-xs font-bold uppercase text-brand-blue">
                        New Lesson &amp; Recorded Class Upload
                      </p>
                      <Input
                        required
                        value={lessonTitle}
                        onChange={(e) => setLessonTitle(e.target.value)}
                        placeholder="Lesson title"
                      />

                      <div className="space-y-2 rounded-lg border border-border bg-card p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold">
                            Recorded Video Class (.mp4, .webm, .mov)
                          </span>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand-blue px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">
                            <Upload className="h-3.5 w-3.5" />
                            {videoUploadPct !== null
                              ? `Uploading ${videoUploadPct}%`
                              : "Upload Video File"}
                            <input
                              type="file"
                              accept="video/mp4,video/webm,video/quicktime"
                              className="hidden"
                              onChange={handleNewLessonVideoFile}
                            />
                          </label>
                        </div>
                        <Input
                          value={lessonVideoUrl}
                          onChange={(e) => setLessonVideoUrl(e.target.value)}
                          placeholder="Or paste external video URL (https://...)"
                        />
                      </div>

                      <Textarea
                        value={lessonDesc}
                        onChange={(e) => setLessonDesc(e.target.value)}
                        placeholder="Lesson description / notes"
                      />
                      <div className="flex flex-wrap items-center gap-4">
                        <Input
                          type="number"
                          value={lessonDurationSec}
                          onChange={(e) => setLessonDurationSec(e.target.value)}
                          placeholder="Duration (sec)"
                          className="w-36"
                        />
                        <label className="flex items-center gap-2 text-xs font-medium">
                          <input
                            type="checkbox"
                            checked={lessonPreview}
                            onChange={(e) => setLessonPreview(e.target.checked)}
                          />
                          Free Preview Lesson
                        </label>
                        <Button type="submit" size="sm" disabled={videoUploadPct !== null}>
                          Save Lesson
                        </Button>
                      </div>
                    </form>
                  ) : null}

                  {mod.lessons.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No lessons in this module yet.</p>
                  ) : (
                    mod.lessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="rounded-xl border border-border p-3.5 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Video className="h-4 w-4 text-brand-blue" />
                            <span className="font-semibold">{lesson.title}</span>
                            {lesson.isPreview ? (
                              <Badge variant="cyan" className="text-[10px]">
                                Preview
                              </Badge>
                            ) : null}
                            {lesson.videoUrl ? (
                              <Badge variant="success" className="gap-1 text-[10px]">
                                <CheckCircle2 className="h-3 w-3" /> Video Ready
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px]">
                                No Video
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-muted">
                              <Upload className="h-3.5 w-3.5 text-brand-blue" />
                              {uploadingLessonId === lesson.id
                                ? "Uploading..."
                                : lesson.videoUrl
                                  ? "Replace Video"
                                  : "Upload Video"}
                              <input
                                type="file"
                                accept="video/mp4,video/webm,video/quicktime"
                                className="hidden"
                                onChange={(e) => handleExistingLessonVideoUpload(lesson.id, e)}
                              />
                            </label>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setResTargetLesson(
                                  resTargetLesson === lesson.id ? null : lesson.id,
                                )
                              }
                            >
                              <FileText className="h-3.5 w-3.5" /> + Study Material (PDF)
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDeleteLesson(lesson.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </div>

                        {lesson.resources.length > 0 ? (
                          <div className="mt-2.5 flex flex-wrap gap-2 pl-6">
                            {lesson.resources.map((r) => (
                              <div
                                key={r.id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-[11px]"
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
                                  aria-label={`Remove ${r.title}`}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : null}

                        {resTargetLesson === lesson.id ? (
                          <form
                            onSubmit={handleAddResource}
                            className="mt-3 space-y-2.5 rounded-lg border border-border bg-muted/40 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-foreground">
                                Upload Study Material (PDF, DOC, PPT, TXT, ZIP)
                              </span>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
                                <Upload className="h-3.5 w-3.5" />
                                {resUploadPct !== null
                                  ? `Uploading ${resUploadPct}%`
                                  : "Choose PDF / File"}
                                <input
                                  type="file"
                                  accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.zip"
                                  className="hidden"
                                  onChange={handleResourceFileUpload}
                                />
                              </label>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-12">
                              <Input
                                required
                                value={resTitle}
                                onChange={(e) => setResTitle(e.target.value)}
                                placeholder="Material title (e.g. Lecture Notes PDF)"
                                className="sm:col-span-4"
                              />
                              <Select
                                value={resType}
                                onChange={(e) => setResType(e.target.value)}
                                className="sm:col-span-3"
                              >
                                <option value="PDF">PDF</option>
                                <option value="DOCUMENT">Document</option>
                                <option value="PRESENTATION">Slides</option>
                                <option value="EXTERNAL_LINK">External Link</option>
                              </Select>
                              <Input
                                required
                                value={resUrl}
                                onChange={(e) => setResUrl(e.target.value)}
                                placeholder="Uploaded URL or https://..."
                                className="sm:col-span-3"
                              />
                              <Button
                                type="submit"
                                size="sm"
                                className="sm:col-span-2"
                                disabled={resUploadPct !== null}
                              >
                                Attach
                              </Button>
                            </div>
                          </form>
                        ) : null}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CourseBuilderPage />
    </Suspense>
  );
}
