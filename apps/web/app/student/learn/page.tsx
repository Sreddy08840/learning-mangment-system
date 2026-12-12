"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Download,
  PlayCircle,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatSeconds } from "@/lib/utils";

interface PlayerLesson {
  id: string;
  title: string;
  description?: string | null;
  playbackUrl?: string | null;
  durationSeconds: number;
  isCompleted: boolean;
  resources: { id: string; title: string; resourceType: string; fileUrl: string }[];
}

interface PlayerData {
  course: {
    id: string;
    title: string;
    mentor: { fullName: string };
    modules: {
      id: string;
      title: string;
      lessons: PlayerLesson[];
    }[];
  };
  enrollment: { progressPercent: number; status: string };
}

function CourseLearningPlayerPage() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [data, setData] = useState<PlayerData | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);

  async function loadPlayer() {
    if (!id) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<PlayerData>(`/learning/courses/${id}`);
      setData(res.data || null);
      const firstLesson = res.data?.course.modules[0]?.lessons[0]?.id || null;
      if (!activeLessonId && firstLesson) {
        setActiveLessonId(firstLesson);
      }
    } catch (err: any) {
      toast.error(err.message || "Enrollment required to access this course");
      router.push(`/course?id=${id}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlayer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const flatLessons = useMemo(() => {
    if (!data) return [];
    return data.course.modules.flatMap((m) => m.lessons);
  }, [data]);

  const activeIndex = flatLessons.findIndex((l) => l.id === activeLessonId);
  const activeLesson = activeIndex >= 0 ? flatLessons[activeIndex] : flatLessons[0] || null;

  async function markCompleted() {
    if (!activeLesson) return;
    setCompleting(true);
    try {
      await apiFetch(`/learning/lessons/${activeLesson.id}/complete`, { method: "POST" });
      toast.success("Lesson marked as completed!");
      await loadPlayer();
    } catch (err: any) {
      toast.error(err.message || "Could not update progress");
    } finally {
      setCompleting(false);
    }
  }

  return (
    <DashboardShell
      roleRequired="STUDENT"
      navItems={STUDENT_NAV_ITEMS}
      title={data?.course.title || "Learning Player"}
    >
      {loading || !data ? (
        <Skeleton className="h-[520px]" />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link href="/student/courses">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4" /> My Courses
              </Button>
            </Link>

            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold">
                Progress: {data.enrollment.progressPercent}%
              </span>
              {data.enrollment.progressPercent === 100 ? (
                <Link href="/student/certificates">
                  <Button size="sm" variant="accent">
                    <Award className="h-4 w-4" /> Claim Certificate
                  </Button>
                </Link>
              ) : null}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Main Video Player + Controls */}
            <div className="space-y-4 lg:col-span-8">
              <Card className="overflow-hidden">
                <div className="aspect-video w-full bg-slate-950">
                  {activeLesson?.playbackUrl ? (
                    <video
                      key={activeLesson.id}
                      src={activeLesson.playbackUrl}
                      controls
                      className="h-full w-full"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-300">
                      <PlayCircle className="mb-3 h-12 w-12 text-brand-cyan" />
                      <p className="text-base font-semibold text-white">
                        {activeLesson?.title || "Select a lesson"}
                      </p>
                      <p className="mt-1 max-w-md text-xs text-slate-400">
                        No video stream URL is attached to this lesson yet. Review the lesson notes
                        and downloadable resources below, then mark completed when ready.
                      </p>
                    </div>
                  )}
                </div>

                <CardContent className="space-y-4 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-foreground">{activeLesson?.title}</h2>
                      <p className="text-xs text-muted-foreground">
                        Mentor: {data.course.mentor.fullName}
                      </p>
                    </div>

                    {activeLesson ? (
                      <Button
                        onClick={markCompleted}
                        disabled={completing || activeLesson.isCompleted}
                        variant={activeLesson.isCompleted ? "outline" : "default"}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {activeLesson.isCompleted
                          ? "Completed"
                          : completing
                            ? "Saving..."
                            : "Mark as Completed"}
                      </Button>
                    ) : null}
                  </div>

                  {activeLesson?.description ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {activeLesson.description}
                    </p>
                  ) : null}

                  {activeLesson && activeLesson.resources.length > 0 ? (
                    <div className="border-t border-border pt-4">
                      <h3 className="mb-2 text-xs font-bold uppercase text-muted-foreground">
                        Downloadable Resources
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {activeLesson.resources.map((r) => (
                          <a
                            key={r.id}
                            href={r.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs font-semibold hover:border-brand-blue"
                          >
                            <Download className="h-3.5 w-3.5 text-brand-blue" />
                            <span>{r.title}</span>
                            <Badge variant="outline">{r.resourceType}</Badge>
                          </a>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between border-t border-border pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={activeIndex <= 0}
                      onClick={() => setActiveLessonId(flatLessons[activeIndex - 1].id)}
                    >
                      <ArrowLeft className="h-4 w-4" /> Previous Lesson
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={activeIndex < 0 || activeIndex >= flatLessons.length - 1}
                      onClick={() => setActiveLessonId(flatLessons[activeIndex + 1].id)}
                    >
                      Next Lesson <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Module Sidebar */}
            <Card className="h-fit lg:col-span-4">
              <CardHeader>
                <CardTitle className="text-base">Course Curriculum</CardTitle>
              </CardHeader>
              <CardContent className="max-h-[600px] space-y-4 overflow-y-auto">
                {data.course.modules.map((mod, mIdx) => (
                  <div key={mod.id} className="space-y-1.5">
                    <p className="text-xs font-bold uppercase text-muted-foreground">
                      Module {mIdx + 1}: {mod.title}
                    </p>
                    <div className="space-y-1">
                      {mod.lessons.map((lesson) => {
                        const selected = lesson.id === activeLesson?.id;
                        return (
                          <button
                            key={lesson.id}
                            onClick={() => setActiveLessonId(lesson.id)}
                            className={`flex w-full items-center justify-between rounded-xl p-2.5 text-left text-xs transition-colors ${
                              selected
                                ? "bg-brand-blue text-white"
                                : "hover:bg-muted text-foreground"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              {lesson.isCompleted ? (
                                <CheckCircle2
                                  className={`h-4 w-4 shrink-0 ${
                                    selected ? "text-cyan-200" : "text-emerald-600"
                                  }`}
                                />
                              ) : (
                                <Circle className="h-4 w-4 shrink-0 opacity-60" />
                              )}
                              <span className="font-medium">{lesson.title}</span>
                            </div>
                            <span className="ml-2 shrink-0 opacity-75">
                              {formatSeconds(lesson.durationSeconds)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CourseLearningPlayerPage />
    </Suspense>
  );
}
