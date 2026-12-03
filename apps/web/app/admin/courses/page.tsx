"use client";

import React, { useEffect, useState } from "react";
import { Archive, BookOpen, Check, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ADMIN_NAV_ITEMS } from "@/components/dashboards/admin-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

interface AdminCourse {
  id: string;
  title: string;
  status: string;
  courseType: string;
  price: string | number;
  mentor: { fullName: string };
  category: { name: string };
  _count: { modules: number; enrollments: number };
}

interface Category {
  id: string;
  name: string;
  slug: string;
  _count?: { courses: number };
}

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<AdminCourse[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const q = statusFilter ? `?status=${statusFilter}` : "";
      const [cRes, catRes] = await Promise.all([
        apiFetch<AdminCourse[]>(`/admin/courses${q}`),
        apiFetch<Category[]>("/categories?includeInactive=true"),
      ]);
      setCourses(cRes.data || []);
      setCategories(catRes.data || []);
    } catch {
      toast.error("Failed to load courses");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function handleCourseAction(
    id: string,
    action: "approve" | "reject" | "publish" | "unpublish" | "archive",
  ) {
    try {
      const body =
        action === "reject"
          ? {
              reason:
                window.prompt("Provide course revision feedback for the mentor:") ||
                "Please review syllabus completeness before resubmitting.",
            }
          : {};
      await apiFetch(`/admin/courses/${id}/${action}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      toast.success(`Course ${action} action completed`);
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Action failed");
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await apiFetch("/categories", {
        method: "POST",
        body: JSON.stringify({ name: newCatName.trim(), description: newCatDesc.trim() }),
      });
      toast.success("Category created");
      setNewCatName("");
      setNewCatDesc("");
      loadAll();
    } catch (err: any) {
      toast.error(err.message || "Could not create category");
    }
  }

  return (
    <DashboardShell
      roleRequired="ADMIN"
      navItems={ADMIN_NAV_ITEMS}
      title="Course Governance & Categories"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold">All Platform Courses</h2>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="max-w-[200px]"
            >
              <option value="">All Statuses</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="REJECTED">Rejected</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </div>

          {loading ? (
            <Skeleton className="h-64" />
          ) : (
            <div className="space-y-3">
              {courses.map((c) => (
                <Card key={c.id}>
                  <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <BookOpen className="h-4 w-4 text-brand-blue" />
                        <h3 className="font-bold text-foreground">{c.title}</h3>
                        <Badge
                          variant={
                            c.status === "PUBLISHED"
                              ? "success"
                              : c.status === "PENDING_APPROVAL"
                                ? "warning"
                                : "outline"
                          }
                        >
                          {c.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Mentor: {c.mentor.fullName} &middot; {c.category.name} &middot;{" "}
                        {c.courseType === "FREE" ? "Free" : formatCurrency(c.price)} &middot;{" "}
                        {c._count.modules} modules &middot; {c._count.enrollments} enrolled
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {c.status === "PENDING_APPROVAL" ? (
                        <>
                          <Button size="sm" onClick={() => handleCourseAction(c.id, "approve")}>
                            <Check className="h-3.5 w-3.5" /> Approve &amp; Publish
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleCourseAction(c.id, "reject")}
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </>
                      ) : null}
                      {c.status === "PUBLISHED" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCourseAction(c.id, "unpublish")}
                        >
                          Unpublish
                        </Button>
                      ) : c.status !== "PENDING_APPROVAL" && c.status !== "ARCHIVED" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCourseAction(c.id, "publish")}
                        >
                          Publish
                        </Button>
                      ) : null}
                      {c.status !== "ARCHIVED" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleCourseAction(c.id, "archive")}
                        >
                          <Archive className="h-3.5 w-3.5" /> Archive
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Course Categories</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddCategory} className="space-y-2.5">
                <Input
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category name"
                />
                <Input
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Short description"
                />
                <Button type="submit" size="sm" className="w-full">
                  <Plus className="h-3.5 w-3.5" /> Add Category
                </Button>
              </form>

              <div className="divide-y divide-border">
                {categories.map((cat) => (
                  <div key={cat.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-medium text-foreground">{cat.name}</span>
                    <Badge variant="outline">{cat._count?.courses ?? 0} courses</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
