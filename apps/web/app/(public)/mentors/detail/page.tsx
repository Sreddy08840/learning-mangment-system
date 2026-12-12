"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Briefcase, Github, Globe, Linkedin } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/states";
import { CourseCard, type PublicCourseSummary } from "@/components/layout/course-card";
import { apiFetch } from "@/lib/api";

interface MentorProfileData {
  id: string;
  fullName: string;
  mentorProfile?: {
    headline?: string | null;
    bio?: string | null;
    expertise: string[];
    experienceYears: number;
    linkedinUrl?: string | null;
    githubUrl?: string | null;
    websiteUrl?: string | null;
  } | null;
  coursesCreated: PublicCourseSummary[];
}

function MentorProfilePage() {
  const id = useSearchParams().get("id") ?? "";
  const [mentor, setMentor] = useState<MentorProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) {
      setMentor(null);
      setLoading(false);
      return;
    }
    apiFetch<MentorProfileData>(`/mentors/${id}`)
      .then((res) => setMentor(res.data || null))
      .catch(() => setMentor(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-12">
        <Skeleton className="h-48" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (!mentor) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Mentor not found</h1>
        <Link href="/mentors" className="mt-4 inline-block">
          <Button>Back to Mentor Directory</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <Card className="mb-10 overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-brand-navy to-brand-blue" />
        <CardContent className="p-6 sm:p-8">
          <div className="-mt-14 mb-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-card bg-brand-navy text-2xl font-bold text-white shadow">
                {mentor.fullName
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")}
              </div>
              <div>
                <h1 className="text-2xl font-extrabold text-foreground">{mentor.fullName}</h1>
                <p className="text-sm text-muted-foreground">
                  {mentor.mentorProfile?.headline || "Approved AVGOVA Mentor"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {mentor.mentorProfile?.linkedinUrl ? (
                <a href={mentor.mentorProfile.linkedinUrl} target="_blank" rel="noreferrer">
                  <Button variant="outline" size="icon">
                    <Linkedin className="h-4 w-4" />
                  </Button>
                </a>
              ) : null}
              {mentor.mentorProfile?.githubUrl ? (
                <a href={mentor.mentorProfile.githubUrl} target="_blank" rel="noreferrer">
                  <Button variant="outline" size="icon">
                    <Github className="h-4 w-4" />
                  </Button>
                </a>
              ) : null}
              {mentor.mentorProfile?.websiteUrl ? (
                <a href={mentor.mentorProfile.websiteUrl} target="_blank" rel="noreferrer">
                  <Button variant="outline" size="icon">
                    <Globe className="h-4 w-4" />
                  </Button>
                </a>
              ) : null}
            </div>
          </div>

          <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-brand-blue">
            <Briefcase className="h-4 w-4" />
            <span>{mentor.mentorProfile?.experienceYears ?? 0} years industry experience</span>
          </div>

          {mentor.mentorProfile?.bio ? (
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {mentor.mentorProfile.bio}
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap gap-2">
            {(mentor.mentorProfile?.expertise || []).map((tag) => (
              <Badge key={tag} variant="default">
                {tag}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      <h2 className="mb-6 text-xl font-bold text-foreground">
        Courses by {mentor.fullName} ({mentor.coursesCreated.length})
      </h2>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {mentor.coursesCreated.map((course) => (
          <CourseCard key={course.id} course={course} />
        ))}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MentorProfilePage />
    </Suspense>
  );
}
