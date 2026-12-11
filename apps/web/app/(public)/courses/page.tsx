"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BookOpen, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { CourseCard, type PublicCourseSummary } from "@/components/layout/course-card";
import { apiFetch } from "@/lib/api";

interface Category {
  id: string;
  name: string;
  slug: string;
}

function CoursesCatalogInner() {
  const searchParams = useSearchParams();
  const initialCat = searchParams.get("category") || "";

  const [courses, setCourses] = useState<PublicCourseSummary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [categorySlug, setCategorySlug] = useState(initialCat);
  const [courseType, setCourseType] = useState("");
  const [skillLevel, setSkillLevel] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Category[]>("/categories")
      .then((res) => setCategories(res.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: "9",
    });
    if (search.trim()) params.set("search", search.trim());
    if (categorySlug) params.set("category", categorySlug);
    if (courseType) params.set("courseType", courseType);
    if (skillLevel) params.set("skillLevel", skillLevel);

    apiFetch<PublicCourseSummary[]>(`/courses?${params.toString()}`)
      .then((res) => {
        setCourses(res.data || []);
        setTotalPages(res.meta?.totalPages || 1);
      })
      .catch(() => setCourses([]))
      .finally(() => setLoading(false));
  }, [search, categorySlug, courseType, skillLevel, page]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
          AVGOVA LMS Catalog
        </p>
        <h1 className="mt-1 text-3xl font-extrabold text-foreground">Explore Courses</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Discover approved free and paid programs taught by AVGOVA SOLUTIONS PRIVATE LIMITED mentors.
        </p>
      </div>

      <div className="mb-8 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search courses..."
            className="pl-9"
          />
        </div>

        <Select
          value={categorySlug}
          onChange={(e) => {
            setPage(1);
            setCategorySlug(e.target.value);
          }}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>

        <Select
          value={courseType}
          onChange={(e) => {
            setPage(1);
            setCourseType(e.target.value);
          }}
        >
          <option value="">Free &amp; Paid</option>
          <option value="FREE">Free Courses</option>
          <option value="PAID">Paid Courses</option>
        </Select>

        <Select
          value={skillLevel}
          onChange={(e) => {
            setPage(1);
            setSkillLevel(e.target.value);
          }}
        >
          <option value="">All Levels</option>
          <option value="BEGINNER">Beginner</option>
          <option value="INTERMEDIATE">Intermediate</option>
          <option value="ADVANCED">Advanced</option>
        </Select>
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-80" />
          ))}
        </div>
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No matching courses found"
          description="Try clearing your search or adjusting the category and price filters."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setCategorySlug("");
                setCourseType("");
                setSkillLevel("");
                setPage(1);
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>

          {totalPages > 1 ? (
            <div className="mt-10 flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export default function ExploreCoursesPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-8"><Skeleton className="h-96" /></div>}>
      <CoursesCatalogInner />
    </Suspense>
  );
}
