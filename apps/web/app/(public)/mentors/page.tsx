"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";

interface MentorDirectoryItem {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  mentorProfile?: {
    headline?: string | null;
    bio?: string | null;
    expertise: string[];
    experienceYears: number;
  } | null;
  _count?: { coursesCreated: number };
}

export default function MentorsDirectoryPage() {
  const [mentors, setMentors] = useState<MentorDirectoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    apiFetch<MentorDirectoryItem[]>(`/mentors${q}`)
      .then((res) => setMentors(res.data || []))
      .catch(() => setMentors([]))
      .finally(() => setLoading(false));
  }, [search]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
            Approved Faculty
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-foreground">Mentor Directory</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Meet the industry practitioners vetted by AVGOVA SOLUTIONS PRIVATE LIMITED administrators.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search mentors or skills..."
            className="pl-9"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : mentors.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No mentors matched your search"
          description="Try another keyword or clear your search query."
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {mentors.map((mentor) => (
            <Link key={mentor.id} href={`/mentors/detail?id=${mentor.id}`}>
              <Card className="h-full transition-all hover:border-brand-blue hover:shadow-md">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-navy text-lg font-bold text-white">
                      {mentor.fullName
                        .split(" ")
                        .map((p) => p[0])
                        .slice(0, 2)
                        .join("")}
                    </div>
                    <div>
                      <h2 className="font-bold text-foreground">{mentor.fullName}</h2>
                      <p className="text-xs text-muted-foreground">
                        {mentor.mentorProfile?.experienceYears ?? 0}+ yrs experience &middot;{" "}
                        {mentor._count?.coursesCreated ?? 0} courses
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                    {mentor.mentorProfile?.headline || mentor.mentorProfile?.bio}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {(mentor.mentorProfile?.expertise || []).slice(0, 4).map((skill) => (
                      <Badge key={skill} variant="outline" className="text-[11px]">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
