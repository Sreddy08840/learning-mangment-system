"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Edit, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

interface MentorCourse {
  id: string;
  title: string;
  status: string;
  courseType: "FREE" | "PAID";
  price: string | number;
  rejectionReason?: string | null;
  category: { id: string; name: string };
  _count: { modules: number; enrollments: number };
}

interface Category {
  id: string;
  name: string;
}

export default function MentorCoursesPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<MentorCourse[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [courseType, setCourseType] = useState<"FREE" | "PAID">("FREE");
  const [price, setPrice] = useState("0");
  const [skillLevel, setSkillLevel] = useState("BEGINNER");
  const [language, setLanguage] = useState("English");
  const [creating, setCreating] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const [cRes, catRes] = await Promise.all([
        apiFetch<MentorCourse[]>("/mentors/dashboard/courses"),
        apiFetch<Category[]>("/categories"),
      ]);
      setCourses(cRes.data || []);
      const cats = catRes.data || [];
      setCategories(cats);
      if (cats.length > 0 && !categoryId) {
        setCategoryId(cats[0].id);
      }
    } catch {
      toast.error("Failed to load courses");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiFetch<{ id: string }>("/courses", {
        method: "POST",
        body: JSON.stringify({
          title,
          subtitle,
          description,
          categoryId,
          courseType,
          price: courseType === "FREE" ? 0 : Number(price),
          skillLevel,
          language,
        }),
      });
      toast.success("Course draft created! Opening Course Builder...");
      router.push(`/mentor/courses/detail?id=${res.data!.id}`);
    } catch (err: any) {
      toast.error(err.message || "Could not create course");
    } finally {
      setCreating(false);
    }
  }

  async function handleSubmitCourse(id: string) {
    try {
      await apiFetch(`/courses/${id}/submit`, { method: "POST" });
      toast.success("Course submitted for admin review");
      loadData();
    } catch (err: any) {
      toast.error(err.message || "Cannot submit course");
    }
  }

  async function handleDeleteCourse(id: string) {
    if (!window.confirm("Delete this draft course permanently?")) return;
    try {
      await apiFetch(`/courses/${id}`, { method: "DELETE" });
      toast.success("Course deleted");
      loadData();
    } catch (err: any) {
      toast.error(err.message || "Cannot delete course");
    }
  }

  return (
    <DashboardShell
      roleRequired="MENTOR"
      navItems={MENTOR_NAV_ITEMS}
      title="My Courses & Builder"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          Create courses, structure modules and lessons, and submit for AVGOVA SOLUTIONS PRIVATE LIMITED review.
        </p>
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" />
          {showCreate ? "Close Form" : "Create New Course"}
        </Button>
      </div>

      {showCreate ? (
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Create Course Draft</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateCourse} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Course Title</label>
                  <Input
                    required
                    minLength={4}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Full-Stack TypeScript Architecture"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Category</label>
                  <Select
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold">Subtitle</label>
                <Input
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Short headline for course cards"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold">
                  Description (min 20 chars)
                </label>
                <Textarea
                  required
                  minLength={20}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detailed overview of what students will build..."
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Pricing Type</label>
                  <Select
                    value={courseType}
                    onChange={(e) => {
                      const val = e.target.value as "FREE" | "PAID";
                      setCourseType(val);
                      if (val === "FREE") setPrice("0");
                    }}
                  >
                    <option value="FREE">Free</option>
                    <option value="PAID">Paid</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Price (INR)</label>
                  <Input
                    type="number"
                    min={0}
                    disabled={courseType === "FREE"}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Skill Level</label>
                  <Select value={skillLevel} onChange={(e) => setSkillLevel(e.target.value)}>
                    <option value="BEGINNER">Beginner</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="ADVANCED">Advanced</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Language</label>
                  <Input value={language} onChange={(e) => setLanguage(e.target.value)} />
                </div>
              </div>

              <Button type="submit" disabled={creating}>
                {creating ? "Creating..." : "Create Draft & Open Builder"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No courses created yet"
          description="Click Create New Course to build your first AVGOVA LMS curriculum."
        />
      ) : (
        <div className="space-y-4">
          {courses.map((c) => (
            <Card key={c.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-foreground">{c.title}</h3>
                    <Badge
                      variant={
                        c.status === "PUBLISHED"
                          ? "success"
                          : c.status === "PENDING_APPROVAL"
                            ? "warning"
                            : c.status === "REJECTED"
                              ? "destructive"
                              : "outline"
                      }
                    >
                      {c.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {c.category.name} &middot;{" "}
                    {c.courseType === "FREE" ? "Free" : formatCurrency(c.price)} &middot;{" "}
                    {c._count.modules} modules &middot; {c._count.enrollments} enrolled students
                  </p>
                  {c.rejectionReason ? (
                    <p className="text-xs font-medium text-red-600">
                      Admin Feedback: {c.rejectionReason}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link href={`/mentor/courses/detail?id=${c.id}`}>
                    <Button size="sm" variant="outline">
                      <Edit className="h-3.5 w-3.5" /> Upload Videos / PDFs (Builder)
                    </Button>
                  </Link>
                  {c.status === "DRAFT" || c.status === "REJECTED" ? (
                    <>
                      <Button size="sm" onClick={() => handleSubmitCourse(c.id)}>
                        <Send className="h-3.5 w-3.5" /> Submit for Approval
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleDeleteCourse(c.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
