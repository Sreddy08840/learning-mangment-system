"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  PlayCircle,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/states";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDuration, formatSeconds } from "@/lib/utils";

interface CourseDetail {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  description: string;
  thumbnailUrl?: string | null;
  courseType: "FREE" | "PAID";
  price: string | number;
  currency: string;
  skillLevel: string;
  language: string;
  durationMinutes: number;
  learningObjectives: string[];
  prerequisites: string[];
  isEnrolled: boolean;
  category: { id: string; name: string };
  mentor: {
    id: string;
    fullName: string;
    mentorProfile?: {
      headline?: string | null;
      bio?: string | null;
      experienceYears: number;
      expertise: string[];
    } | null;
  };
  modules: {
    id: string;
    title: string;
    description?: string | null;
    lessons: {
      id: string;
      title: string;
      durationSeconds: number;
      isPreview: boolean;
      locked: boolean;
      videoUrl?: string | null;
    }[];
  }[];
  _count: { enrollments: number; liveClasses: number; assignments: number; quizzes: number };
}

declare global {
  interface Window {
    Razorpay?: any;
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function CourseDetailPage() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { user } = useAuth();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);

  async function fetchCourse() {
    if (!id) {
      setCourse(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<CourseDetail>(`/courses/${id}`);
      setCourse(res.data || null);
    } catch {
      setCourse(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchCourse();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleFreeEnroll() {
    if (!user) {
      router.push(`/login?next=/course?id=${id}`);
      return;
    }
    if (user.role !== "STUDENT") {
      toast.error("Only student accounts can enroll in courses");
      return;
    }
    setEnrolling(true);
    try {
      await apiFetch("/enrollments", {
        method: "POST",
        body: JSON.stringify({ courseId: course!.id }),
      });
      toast.success("Enrolled successfully! Opening learning player...");
      router.push(`/student/learn?id=${course!.id}`);
    } catch (err: any) {
      toast.error(err.message || "Enrollment failed");
    } finally {
      setEnrolling(false);
    }
  }

  async function handlePaidEnroll() {
    if (!user) {
      router.push(`/login?next=/course?id=${id}`);
      return;
    }
    if (user.role !== "STUDENT") {
      toast.error("Only student accounts can purchase courses");
      return;
    }
    setEnrolling(true);
    try {
      const orderRes = await apiFetch<{
        orderId: string;
        amount: number;
        currency: string;
        razorpayKeyId: string;
        courseTitle: string;
      }>("/payments/create-order", {
        method: "POST",
        body: JSON.stringify({ courseId: course!.id }),
      });

      const order = orderRes.data!;
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error("Could not load Razorpay Checkout SDK");
      }

      const rzp = new window.Razorpay({
        key: order.razorpayKeyId,
        amount: order.amount,
        currency: order.currency,
        name: "AVGOVA SOLUTIONS PRIVATE LIMITED",
        description: order.courseTitle,
        order_id: order.orderId,
        prefill: {
          name: user.fullName,
          email: user.email,
        },
        theme: { color: "#14213D" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiFetch("/payments/verify", {
              method: "POST",
              body: JSON.stringify({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            toast.success("Payment verified! Enrollment activated.");
            router.push(`/student/learn?id=${course!.id}`);
          } catch (verifyErr: any) {
            toast.error(verifyErr.message || "Payment verification failed");
          }
        },
      });
      rzp.open();
    } catch (err: any) {
      toast.error(err.message || "Could not initiate Razorpay checkout");
    } finally {
      setEnrolling(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-12">
        <Skeleton className="h-64" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Course not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This course may be unpublished or unavailable.
        </p>
        <Link href="/courses" className="mt-6 inline-block">
          <Button>Back to Courses</Button>
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Course Banner */}
      <section className="bg-brand-navy py-14 text-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-8">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge variant="cyan">{course.category.name}</Badge>
              <Badge variant="outline" className="border-white/25 text-white">
                {course.skillLevel}
              </Badge>
            </div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">{course.title}</h1>
            {course.subtitle ? (
              <p className="mt-3 text-base text-slate-300">{course.subtitle}</p>
            ) : null}

            <div className="mt-6 flex flex-wrap items-center gap-5 text-sm text-slate-300">
              <span>
                Instructor:{" "}
                <Link
                  href={`/mentors/detail?id=${course.mentor.id}`}
                  className="font-semibold text-brand-cyan hover:underline"
                >
                  {course.mentor.fullName}
                </Link>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-brand-cyan" />
                {formatDuration(course.durationMinutes)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe className="h-4 w-4 text-brand-cyan" />
                {course.language}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-brand-cyan" />
                {course._count.enrollments} enrolled
              </span>
            </div>
          </div>

          <div className="lg:col-span-4">
            <Card className="bg-card text-foreground">
              <CardContent className="p-6">
                <div className="mb-4 flex items-baseline justify-between">
                  <span className="text-3xl font-extrabold text-brand-navy dark:text-white">
                    {course.courseType === "FREE"
                      ? "Free"
                      : formatCurrency(course.price, course.currency)}
                  </span>
                  <Badge variant={course.courseType === "FREE" ? "cyan" : "default"}>
                    {course.courseType}
                  </Badge>
                </div>

                {course.isEnrolled ? (
                  <Link href={`/student/learn?id=${course.id}`}>
                    <Button className="w-full" size="lg">
                      Continue Learning <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                ) : course.courseType === "FREE" ? (
                  <Button
                    className="w-full"
                    size="lg"
                    disabled={enrolling}
                    onClick={handleFreeEnroll}
                  >
                    {enrolling ? "Enrolling..." : "Enroll for Free"}
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    size="lg"
                    disabled={enrolling}
                    onClick={handlePaidEnroll}
                  >
                    {enrolling ? "Opening Razorpay..." : "Buy & Enroll via Razorpay"}
                  </Button>
                )}

                <div className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-brand-blue" />
                    <span>Server-verified enrollment &amp; lifetime access</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-brand-blue" />
                    <span>
                      Includes {course._count.liveClasses} live classes, {course._count.assignments}{" "}
                      assignments &amp; {course._count.quizzes} quizzes
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Body */}
      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="space-y-8 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Course Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {course.description}
              </p>

              {course.learningObjectives.length > 0 ? (
                <div className="pt-2">
                  <h4 className="mb-2.5 text-sm font-bold text-foreground">What you will learn</h4>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {course.learningObjectives.map((obj, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {course.prerequisites.length > 0 ? (
                <div className="pt-2">
                  <h4 className="mb-2 text-sm font-bold text-foreground">Prerequisites</h4>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                    {course.prerequisites.map((pre, idx) => (
                      <li key={idx}>{pre}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Curriculum */}
          <Card>
            <CardHeader>
              <CardTitle>Course Curriculum</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {course.modules.map((mod, mIdx) => (
                <div key={mod.id} className="overflow-hidden rounded-xl border border-border">
                  <div className="bg-muted/50 px-4 py-3">
                    <h4 className="text-sm font-bold text-foreground">
                      Module {mIdx + 1}: {mod.title}
                    </h4>
                    {mod.description ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">{mod.description}</p>
                    ) : null}
                  </div>
                  <div className="divide-y divide-border">
                    {mod.lessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="flex items-center justify-between px-4 py-3 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          {lesson.locked ? (
                            <Lock className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <PlayCircle className="h-4 w-4 text-brand-blue" />
                          )}
                          <span>{lesson.title}</span>
                          {lesson.isPreview ? (
                            <Badge variant="cyan" className="text-[10px]">
                              Free Preview
                            </Badge>
                          ) : null}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatSeconds(lesson.durationSeconds)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Mentor Card */}
        <div className="lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Your Mentor</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Link
                  href={`/mentors/detail?id=${course.mentor.id}`}
                  className="text-base font-bold text-brand-blue hover:underline"
                >
                  {course.mentor.fullName}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {course.mentor.mentorProfile?.headline || "Approved AVGOVA Mentor"}
                </p>
              </div>
              {course.mentor.mentorProfile?.bio ? (
                <p className="text-sm text-muted-foreground">{course.mentor.mentorProfile.bio}</p>
              ) : null}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(course.mentor.mentorProfile?.expertise || []).map((tag) => (
                  <Badge key={tag} variant="outline" className="text-[11px]">
                    {tag}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CourseDetailPage />
    </Suspense>
  );
}
