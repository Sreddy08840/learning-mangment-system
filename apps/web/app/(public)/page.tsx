"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  Laptop,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/states";
import { CourseCard, type PublicCourseSummary } from "@/components/layout/course-card";
import { DemoCertificatesSection } from "@/components/layout/demo-certificates-section";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  _count?: { courses: number };
}

interface MentorItem {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  mentorProfile?: {
    headline?: string | null;
    expertise: string[];
    experienceYears: number;
  } | null;
  _count?: { coursesCreated: number };
}

interface PublicReview {
  id: string;
  reviewerName: string;
  reviewerRole: string;
  rating: number;
  comment: string;
  course?: { title: string } | null;
}

export default function HomePage() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<PublicCourseSummary[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [mentors, setMentors] = useState<MentorItem[]>([]);
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewRole, setReviewRole] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch<PublicCourseSummary[]>("/courses?limit=6"),
      apiFetch<CategoryItem[]>("/categories"),
      apiFetch<MentorItem[]>("/mentors?limit=4"),
      apiFetch<PublicReview[]>("/reviews?featured=true&limit=6"),
    ])
      .then(([cRes, catRes, mRes, rRes]) => {
        setCourses(cRes.data || []);
        setCategories(catRes.data || []);
        setMentors(mRes.data || []);
        setReviews(rRes.data || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast.error("Please log in as a student to submit a review");
      return;
    }
    setSubmittingReview(true);
    try {
      await apiFetch("/reviews", {
        method: "POST",
        body: JSON.stringify({
          rating: reviewRating,
          reviewerRole: reviewRole || "Learner",
          comment: reviewComment,
        }),
      });
      toast.success("Thank you! Your review is awaiting admin approval.");
      setReviewRole("");
      setReviewComment("");
      setReviewRating(5);
    } catch (err: any) {
      toast.error(err.message || "Could not submit your review");
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-navy via-slate-900 to-blue-950 py-20 text-white sm:py-28">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-cyan/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 h-80 w-80 rounded-full bg-brand-blue/25 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Badge variant="cyan" className="mb-5 px-3 py-1 text-xs">
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                AVGOVA SOLUTIONS PRIVATE LIMITED &middot; Official Learning Platform
              </Badge>
              <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
                Learn. Build. <span className="text-brand-cyan">Grow.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Advance your engineering and technology career with AVGOVA LMS. Learn directly from
                vetted industry mentors through structured video curricula, live interactive
                workshops, evaluated assignments, and verifiable certificates.
              </p>

              <div className="mt-8 flex flex-wrap gap-3.5">
                <Link href="/courses">
                  <Button size="lg" variant="accent">
                    Browse Courses <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/mentors">
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-white/25 bg-white/10 text-white hover:bg-white/20"
                  >
                    Explore Mentors
                  </Button>
                </Link>
              </div>

              <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/10 pt-8">
                <div>
                  <p className="text-2xl font-bold text-white sm:text-3xl">100%</p>
                  <p className="text-xs text-slate-300 sm:text-sm">Admin-Vetted Mentors</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-brand-cyan sm:text-3xl">Live + VOD</p>
                  <p className="text-xs text-slate-300 sm:text-sm">HD Classes &amp; Recordings</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-white sm:text-3xl">Verified</p>
                  <p className="text-xs text-slate-300 sm:text-sm">PDF Credentials</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-md">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-sm font-semibold text-brand-cyan">
                    Inside AVGOVA LMS
                  </span>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                    Live Cohort Ready
                  </span>
                </div>
                <div className="space-y-3.5">
                  {[
                    {
                      icon: Video,
                      title: "Structured Video Curriculum",
                      desc: "Module-by-module streaming lessons with downloadable notes.",
                    },
                    {
                      icon: Laptop,
                      title: "Hands-on Assignments & Quizzes",
                      desc: "Mentor-graded projects and instant quiz diagnostics.",
                    },
                    {
                      icon: MessageSquare,
                      title: "Real-Time Mentor Chat",
                      desc: "Direct Socket.IO messaging with your course instructors.",
                    },
                    {
                      icon: Award,
                      title: "Verifiable PDF Certificates",
                      desc: "Unique AVGOVA certificate IDs employers can verify online.",
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="flex items-start gap-3 rounded-2xl bg-slate-950/40 p-3.5"
                      >
                        <div className="rounded-xl bg-brand-blue/30 p-2 text-brand-cyan">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">{item.title}</p>
                          <p className="text-xs text-slate-300">{item.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Course Categories */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
              Curated Tracks
            </p>
            <h2 className="mt-1 text-2xl font-bold text-foreground sm:text-3xl">
              Course Categories
            </h2>
          </div>
          <Link
            href="/courses"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-blue hover:underline"
          >
            View full catalog <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((cat) => (
              <Link key={cat.id} href={`/courses?category=${cat.slug}`}>
                <Card className="h-full transition-all hover:border-brand-blue hover:shadow-md">
                  <CardContent className="p-5">
                    <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-brand-blue dark:bg-blue-950/60">
                      <Code2 className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-foreground">{cat.name}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {cat.description || "Industry-aligned learning path."}
                    </p>
                    <p className="mt-3 text-xs font-semibold text-brand-blue">
                      {cat._count?.courses ?? 0} published courses
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Popular Courses */}
      <section className="border-y border-border bg-muted/30 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
                Free &amp; Paid Programs
              </p>
              <h2 className="mt-1 text-2xl font-bold text-foreground sm:text-3xl">
                Popular Courses
              </h2>
            </div>
            <Link href="/courses">
              <Button variant="outline" size="sm">
                Explore All Courses
              </Button>
            </Link>
          </div>

          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-80" />
              ))}
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Why Learn With Us */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
            The AVGOVA Advantage
          </p>
          <h2 className="mt-1 text-2xl font-bold text-foreground sm:text-3xl">
            Why Learn With AVGOVA SOLUTIONS PRIVATE LIMITED
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Built for real skill mastery—combining mentor accountability, live classes, and
            verifiable outcomes.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: "Quality-Controlled Curriculum",
              desc: "Every mentor and course is reviewed by AVGOVA SOLUTIONS PRIVATE LIMITED administrators before publication.",
            },
            {
              icon: Compass,
              title: "Structured Learning Player",
              desc: "Track module completion, download lesson resources, join live Zoom/Meet sessions, and pass quizzes.",
            },
            {
              icon: BookOpen,
              title: "Flexible Free & Paid Access",
              desc: "Start with free foundational tracks or enroll securely in flagship bootcamps via Razorpay.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title}>
                <CardContent className="p-6">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-navy text-brand-cyan">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-foreground">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Demo Training & Internship Certificates */}
      <DemoCertificatesSection />

      {/* Expert Mentors */}
      <section className="border-t border-border bg-muted/30 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
                Approved Faculty
              </p>
              <h2 className="mt-1 text-2xl font-bold text-foreground sm:text-3xl">
                Expert Mentors
              </h2>
            </div>
            <Link href="/mentors">
              <Button variant="outline" size="sm">
                View Mentor Directory
              </Button>
            </Link>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {mentors.map((mentor) => (
              <Link key={mentor.id} href={`/mentors/detail?id=${mentor.id}`}>
                <Card className="h-full transition-all hover:border-brand-blue hover:shadow-md">
                  <CardContent className="p-5">
                    <div className="mb-3 flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-navy text-base font-bold text-white">
                        {mentor.fullName
                          .split(" ")
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join("")}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-bold text-foreground">{mentor.fullName}</h3>
                        <p className="text-xs text-muted-foreground">
                          {mentor.mentorProfile?.experienceYears ?? 0}+ yrs experience
                        </p>
                      </div>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {mentor.mentorProfile?.headline || "AVGOVA Mentor"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(mentor.mentorProfile?.expertise || []).slice(0, 3).map((tag) => (
                        <Badge key={tag} variant="outline" className="text-[10px]">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials & Stats */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
            Student Reviews
          </p>
          <h2 className="mt-1 text-2xl font-bold text-foreground sm:text-3xl">
            What learners say about AVGOVA LMS
          </h2>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          {reviews.map((review) => (
            <Card key={review.id} className="bg-card">
              <CardContent className="p-6">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-1 text-amber-400">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-4 w-4 ${star <= review.rating ? "fill-current" : "text-muted"}`}
                      />
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-brand-cyan">
                    <CheckCircle2 className="h-4 w-4" /> Verified
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-foreground">&ldquo;{review.comment}&rdquo;</p>
                <div className="mt-4 border-t border-border pt-3">
                  <p className="text-sm font-bold text-foreground">{review.reviewerName}</p>
                  <p className="text-xs text-muted-foreground">
                    {review.reviewerRole}
                    {review.course?.title ? ` · ${review.course.title}` : ""}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {reviews.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Approved student reviews will appear here.
          </p>
        ) : null}

        <Card className="mt-8">
          <CardContent className="p-6 sm:p-8">
            {user?.role === "STUDENT" ? (
              <form onSubmit={submitReview} className="grid gap-5 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
                    Share Your Experience
                  </p>
                  <h3 className="mt-1 text-xl font-bold text-foreground">Write a review</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Reviews are checked by an administrator before appearing publicly.
                  </p>
                  <div className="mt-4 flex gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="text-amber-400"
                      >
                        <Star className={`h-7 w-7 ${star <= reviewRating ? "fill-current" : "text-muted"}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-3 lg:col-span-8">
                  <input
                    value={reviewRole}
                    onChange={(e) => setReviewRole(e.target.value)}
                    placeholder="Your role (for example: Full-Stack Learner)"
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  />
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Tell future learners about your experience..."
                    minLength={10}
                    maxLength={1000}
                    rows={4}
                    required
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                  <div className="flex justify-end">
                    <Button type="submit" variant="accent" disabled={submittingReview}>
                      {submittingReview ? "Submitting..." : "Submit Review"}
                    </Button>
                  </div>
                </div>
              </form>
            ) : (
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-bold uppercase text-brand-blue">Share Your Experience</p>
                  <h3 className="mt-1 text-xl font-bold text-foreground">Have you studied with AVGOVA?</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Sign in with a student account to submit a review.
                  </p>
                </div>
                <Link href="/student/login">
                  <Button variant="accent">Student Login</Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Bottom CTA */}
        <div className="mt-14 rounded-3xl bg-gradient-to-r from-brand-navy to-brand-blue p-8 text-white sm:p-12">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">
                Ready to start your journey with AVGOVA SOLUTIONS PRIVATE LIMITED?
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-blue-100">
                Create a free student account to enroll today, or apply to become an approved
                mentor on AVGOVA LMS.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/register">
                <Button size="lg" variant="accent">
                  Create Free Account
                </Button>
              </Link>
              <Link href="/courses">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/30 bg-white/10 text-white hover:bg-white/20"
                >
                  <Users className="h-4 w-4" />
                  Browse Catalog
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
