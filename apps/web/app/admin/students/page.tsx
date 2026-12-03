"use client";

import React, { useEffect, useState } from "react";
import { BookPlus, Copy, Eye, EyeOff, GraduationCap, KeyRound, Plus, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ADMIN_NAV_ITEMS } from "@/components/dashboards/admin-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";

interface AdminStudent {
  id: string;
  fullName: string;
  email: string;
  status: string;
  createdAt: string;
  _count: { enrollments: number; certificates: number };
}

interface CourseOption {
  id: string;
  title: string;
  status: string;
  courseType: "FREE" | "PAID";
  price: string | number;
}

function generateStrongPassword() {
  const rand = Math.random().toString(36).slice(-5).toUpperCase();
  return `AvxStu@${rand}9`;
}

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [education, setEducation] = useState("");
  const [city, setCity] = useState("");
  const [selectedCreateCourses, setSelectedCreateCourses] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    fullName: string;
    email: string;
    password: string;
    assignedCoursesCount: number;
  } | null>(null);

  // Assign courses modal/panel for an existing student
  const [assignTarget, setAssignTarget] = useState<AdminStudent | null>(null);
  const [assignCourseIds, setAssignCourseIds] = useState<string[]>([]);
  const [existingCourseIds, setExistingCourseIds] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);

  async function loadStudents() {
    setLoading(true);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
      const res = await apiFetch<AdminStudent[]>(`/admin/students${q}`);
      setStudents(res.data || []);
    } catch {
      toast.error("Failed to load students");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    apiFetch<CourseOption[]>("/admin/courses?limit=100")
      .then((res) => setCourses(res.data || []))
      .catch(() => {});
  }, []);

  function toggleCourseInList(list: string[], setList: (v: string[]) => void, id: string) {
    setList(list.includes(id) ? list.filter((c) => c !== id) : [...list, id]);
  }

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiFetch<{ assignedCoursesCount?: number }>("/admin/students", {
        method: "POST",
        body: JSON.stringify({
          fullName,
          email,
          password,
          phone: phone || null,
          education: education || null,
          city: city || null,
          courseIds: selectedCreateCourses,
        }),
      });
      toast.success("Student credentials created");
      setCreatedCreds({
        fullName,
        email,
        password,
        assignedCoursesCount: res.data?.assignedCoursesCount ?? selectedCreateCourses.length,
      });
      setFullName("");
      setEmail("");
      setPassword("");
      setPhone("");
      setEducation("");
      setCity("");
      setSelectedCreateCourses([]);
      setShowCreate(false);
      loadStudents();
    } catch (err: any) {
      toast.error(err.message || "Could not create student credentials");
    } finally {
      setCreating(false);
    }
  }

  async function openAssignCourses(student: AdminStudent) {
    setAssignTarget(student);
    setAssignCourseIds([]);
    setExistingCourseIds([]);
    try {
      const res = await apiFetch<{
        enrollments?: { course: { id: string } }[];
      }>(`/admin/students/${student.id}`);
      const already = (res.data?.enrollments || []).map((e) => e.course.id);
      setExistingCourseIds(already);
    } catch {
      // ignore
    }
  }

  async function handleAssignCourses(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTarget || assignCourseIds.length === 0) return;
    setAssigning(true);
    try {
      await apiFetch(`/admin/students/${assignTarget.id}/assign-courses`, {
        method: "POST",
        body: JSON.stringify({ courseIds: assignCourseIds }),
      });
      toast.success(`Assigned ${assignCourseIds.length} course(s) to ${assignTarget.fullName}`);
      setAssignTarget(null);
      setAssignCourseIds([]);
      loadStudents();
    } catch (err: any) {
      toast.error(err.message || "Could not assign courses");
    } finally {
      setAssigning(false);
    }
  }

  async function toggleStatus(student: AdminStudent) {
    const action = student.status === "SUSPENDED" ? "activate" : "suspend";
    try {
      await apiFetch(`/admin/students/${student.id}/${action}`, { method: "PATCH" });
      toast.success(`Student account ${action}d`);
      loadStudents();
    } catch (err: any) {
      toast.error(err.message || "Failed to update student");
    }
  }

  async function handleResetPassword(student: AdminStudent) {
    const newPassword = window.prompt(
      `Enter a new password for ${student.fullName} (min 8 chars, upper/lower/number):`,
      generateStrongPassword(),
    );
    if (!newPassword) return;
    try {
      await apiFetch(`/admin/users/${student.id}/reset-password`, {
        method: "PATCH",
        body: JSON.stringify({ newPassword }),
      });
      setCreatedCreds({
        fullName: student.fullName,
        email: student.email,
        password: newPassword,
        assignedCoursesCount: 0,
      });
      toast.success("Student password updated");
    } catch (err: any) {
      toast.error(err.message || "Could not reset password");
    }
  }

  function copyCredentials() {
    if (!createdCreds) return;
    const text = `Avigenx LMS Student Credentials\nPortal: http://localhost:3000/student/login\nName: ${createdCreds.fullName}\nEmail: ${createdCreds.email}\nPassword: ${createdCreds.password}`;
    navigator.clipboard.writeText(text);
    toast.success("Credentials copied to clipboard");
  }

  return (
    <DashboardShell roleRequired="ADMIN" navItems={ADMIN_NAV_ITEMS} title="Student Management">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search students by name or email..."
          className="max-w-sm"
        />
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" />
          {showCreate ? "Close Form" : "Create Student Credentials"}
        </Button>
      </div>

      {createdCreds ? (
        <Card className="mb-6 border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30">
          <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="space-y-0.5 text-xs">
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Student Credentials Ready — {createdCreds.fullName}
              </p>
              <p>
                <strong>Portal:</strong> http://localhost:3000/student/login
                {createdCreds.assignedCoursesCount > 0
                  ? ` · ${createdCreds.assignedCoursesCount} course(s) assigned`
                  : ""}
              </p>
              <p>
                <strong>Email:</strong> {createdCreds.email} &middot; <strong>Password:</strong>{" "}
                <code className="rounded bg-black/10 px-1.5 py-0.5 dark:bg-white/10">
                  {createdCreds.password}
                </code>
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={copyCredentials}>
                <Copy className="h-3.5 w-3.5" /> Copy
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setCreatedCreds(null)}>
                Dismiss
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {assignTarget ? (
        <Card className="mb-6 border-brand-blue/40">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Assign Courses to {assignTarget.fullName}</CardTitle>
            <Button size="sm" variant="ghost" onClick={() => setAssignTarget(null)}>
              Close
            </Button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAssignCourses} className="space-y-4">
              {courses.length === 0 ? (
                <p className="text-sm text-muted-foreground">No courses available to assign.</p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {courses.map((c) => {
                    const alreadyEnrolled = existingCourseIds.includes(c.id);
                    const checked = assignCourseIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 text-sm ${
                          alreadyEnrolled
                            ? "border-emerald-300 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/20"
                            : "border-border hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            disabled={alreadyEnrolled}
                            checked={alreadyEnrolled || checked}
                            onChange={() =>
                              toggleCourseInList(assignCourseIds, setAssignCourseIds, c.id)
                            }
                          />
                          <div>
                            <p className="font-semibold text-foreground">{c.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {c.courseType === "FREE" ? "Free" : formatCurrency(c.price)} &middot;{" "}
                              {c.status}
                            </p>
                          </div>
                        </div>
                        {alreadyEnrolled ? <Badge variant="success">Assigned</Badge> : null}
                      </label>
                    );
                  })}
                </div>
              )}
              <Button type="submit" disabled={assigning || assignCourseIds.length === 0}>
                <BookPlus className="h-4 w-4" />
                {assigning ? "Assigning..." : `Assign ${assignCourseIds.length} Selected Course(s)`}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {showCreate ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Provision New Student Account</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateStudent} className="space-y-4 text-sm">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Full Name</label>
                  <Input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ananya Verma"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Email Address</label>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@avigenxsolutions.com"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Password (min 8 chars, upper/lower/number)
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Strong password"
                        className="pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-2.5 text-muted-foreground"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setPassword(generateStrongPassword());
                        setShowPassword(true);
                      }}
                    >
                      <Wand2 className="h-3.5 w-3.5" /> Generate
                    </Button>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Phone (Optional)</label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98000 00000"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Education (Optional)</label>
                  <Input
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    placeholder="B.Tech CSE"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">City (Optional)</label>
                  <Input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Bengaluru"
                  />
                </div>
              </div>

              {courses.length > 0 ? (
                <div>
                  <label className="mb-2 block text-xs font-semibold">
                    Assign Courses Immediately (Optional)
                  </label>
                  <div className="grid max-h-48 gap-2 overflow-y-auto rounded-xl border border-border p-3 sm:grid-cols-2">
                    {courses.map((c) => (
                      <label
                        key={c.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 text-xs hover:bg-muted/50"
                      >
                        <input
                          type="checkbox"
                          checked={selectedCreateCourses.includes(c.id)}
                          onChange={() =>
                            toggleCourseInList(selectedCreateCourses, setSelectedCreateCourses, c.id)
                          }
                        />
                        <span className="truncate font-medium">{c.title}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              <Button type="submit" disabled={creating}>
                {creating ? "Creating..." : "Create Student Credentials"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {loading ? (
        <Skeleton className="h-72" />
      ) : students.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No students found"
          description="No student accounts matched your search."
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                  <th className="p-4">Student</th>
                  <th className="p-4">Joined</th>
                  <th className="p-4">Enrollments</th>
                  <th className="p-4">Certificates</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="p-4">
                      <p className="font-semibold text-foreground">{s.fullName}</p>
                      <p className="text-xs text-muted-foreground">{s.email}</p>
                    </td>
                    <td className="p-4 text-muted-foreground">{formatDate(s.createdAt)}</td>
                    <td className="p-4 font-medium">{s._count.enrollments}</td>
                    <td className="p-4 font-medium">{s._count.certificates}</td>
                    <td className="p-4">
                      <Badge variant={s.status === "ACTIVE" ? "success" : "destructive"}>
                        {s.status}
                      </Badge>
                    </td>
                    <td className="p-4 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => openAssignCourses(s)}
                        >
                          <BookPlus className="h-3.5 w-3.5" /> Assign Courses
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleResetPassword(s)}
                        >
                          <KeyRound className="h-3.5 w-3.5" /> Reset Password
                        </Button>
                        <Button
                          size="sm"
                          variant={s.status === "SUSPENDED" ? "default" : "outline"}
                          onClick={() => toggleStatus(s)}
                        >
                          {s.status === "SUSPENDED" ? "Activate" : "Suspend"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </DashboardShell>
  );
}
