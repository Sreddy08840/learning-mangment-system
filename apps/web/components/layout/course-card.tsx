import React from "react";
import Link from "next/link";
import { BookOpen, Clock, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDuration } from "@/lib/utils";

export interface PublicCourseSummary {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  thumbnailUrl?: string | null;
  courseType: "FREE" | "PAID";
  price: string | number;
  currency?: string;
  skillLevel: string;
  durationMinutes: number;
  category?: { id: string; name: string; slug: string } | null;
  mentor?: { id: string; fullName: string; avatarUrl?: string | null } | null;
  _count?: { enrollments: number; modules: number };
}

export function CourseCard({ course }: { course: PublicCourseSummary }) {
  return (
    <Link href={`/courses/${course.slug || course.id}`} className="group block h-full">
      <Card className="flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-lg">
        <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-brand-navy via-blue-900 to-cyan-700">
          {course.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={course.thumbnailUrl}
              alt={course.title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full flex-col justify-between p-5 text-white">
              <span className="inline-flex w-fit rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold backdrop-blur">
                Avigenx LMS
              </span>
              <p className="line-clamp-2 text-base font-semibold text-white/95">
                {course.title}
              </p>
            </div>
          )}
          <div className="absolute right-3 top-3">
            <Badge variant={course.courseType === "FREE" ? "cyan" : "navy"}>
              {course.courseType === "FREE"
                ? "FREE"
                : formatCurrency(course.price, course.currency || "INR")}
            </Badge>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-brand-blue dark:text-brand-cyan">
                {course.category?.name || "Technology"}
              </span>
              <Badge variant="outline" className="text-[10px]">
                {course.skillLevel}
              </Badge>
            </div>
            <h3 className="line-clamp-2 text-base font-bold text-foreground group-hover:text-brand-blue">
              {course.title}
            </h3>
            {course.subtitle ? (
              <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                {course.subtitle}
              </p>
            ) : null}
          </div>

          <div className="mt-4 border-t border-border pt-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="truncate font-medium text-foreground">
                {course.mentor?.fullName || "Avigenx Mentor"}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {formatDuration(course.durationMinutes)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5" />
                {course._count?.modules ?? 0} modules
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {course._count?.enrollments ?? 0} learners
              </span>
            </div>
          </div>
        </div>
      </Card>
    </Link>
  );
}
