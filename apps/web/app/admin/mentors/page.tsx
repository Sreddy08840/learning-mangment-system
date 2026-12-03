"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Plus, ShieldBan, UserCheck, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ADMIN_NAV_ITEMS } from "@/components/dashboards/admin-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/api";

interface AdminMentor {
  id: string;
  fullName: string;
  email: string;
  status: string;
  mentorProfile?: {
    headline?: string | null;
    bio?: string | null;
    expertise: string[];
    experienceYears: number;
    approvalStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  } | null;
  _count: { coursesCreated: number };
}

function generateStrongPassword() {
  const rand = Math.random().toString(36).slice(-5).toUpperCase();
  return `AvxMnt@${rand}9`;
}

export default function AdminMentorsPage() {
  const [mentors, setMentors] = useState<AdminMentor[]>([]);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [headline, setHeadline] = useState("");
  const [expertiseText, setExpertiseText] = useState("");
  const [experienceYears, setExperienceYears] = useState("5");
  const [bio, setBio] = useState("");
  const [autoApprove, setAutoApprove] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    fullName: string;
    email: string;
    password: string;
  } | null>(null);

  async function loadMentors() {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (filter) q.set("approvalStatus", filter);
      if (search.trim()) q.set("search", search.trim());
      const res = await apiFetch<AdminMentor[]>(`/admin/mentors?${q.toString()}`);
      setMentors(res.data || []);
    } catch {
      toast.error("Failed to load mentors");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMentors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, search]);

  async function handleCreateMentor(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await apiFetch("/admin/mentors", {
        method: "POST",
        body: JSON.stringify({
          fullName,
          email,
          password,
          phone: phone || null,
          headline: headline || null,
          bio: bio || null,
          experienceYears: Number(experienceYears) || 0,
          expertise: expertiseText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          autoApprove,
        }),
      });
      toast.success("Mentor credentials created");
      setCreatedCreds({ fullName, email, password });
      setFullName("");
      setEmail("");
      setPassword("");
      setPhone("");
      setHeadline("");
      setExpertiseText("");
      setBio("");
      setShowCreate(false);
      loadMentors();
    } catch (err: any) {
      toast.error(err.message || "Could not create mentor credentials");
    } finally {
      setCreating(false);
    }
  }

  async function runAction(id: string, action: "approve" | "reject" | "suspend" | "activate") {
    try {
      await apiFetch(`/admin/mentors/${id}/${action}`, {
        method: "PATCH",
        body: JSON.stringify({}),
      });
      toast.success(`Mentor ${action}d successfully`);
      loadMentors();
    } catch (err: any) {
      toast.error(err.message || "Action failed");
    }
  }

  async function handleResetPassword(mentor: AdminMentor) {
    const newPassword = window.prompt(
      `Enter a new password for ${mentor.fullName} (min 8 chars, upper/lower/number):`,
      generateStrongPassword(),
    );
    if (!newPassword) return;
    try {
      await apiFetch(`/admin/users/${mentor.id}/reset-password`, {
        method: "PATCH",
        body: JSON.stringify({ newPassword }),
      });
      setCreatedCreds({
        fullName: mentor.fullName,
        email: mentor.email,
        password: newPassword,
      });
      toast.success("Mentor password updated");
    } catch (err: any) {
      toast.error(err.message || "Could not reset password");
    }
  }

  function copyCredentials() {
    if (!createdCreds) return;
    const text = `Avigenx LMS Mentor Credentials\nPortal: http://localhost:3001/mentor/login\nName: ${createdCreds.fullName}\nEmail: ${createdCreds.email}\nPassword: ${createdCreds.password}`;
    navigator.clipboard.writeText(text);
    toast.success("Mentor credentials copied to clipboard");
  }

  return (
    <DashboardShell
      roleRequired="ADMIN"
      navItems={ADMIN_NAV_ITEMS}
      title="Mentor Applications & Faculty"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search mentor name or email..."
            className="max-w-xs"
          />
          <Select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="max-w-[200px]"
          >
            <option value="">All Approval States</option>
            <option value="PENDING">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="SUSPENDED">Suspended</option>
          </Select>
        </div>

        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" />
          {showCreate ? "Close Form" : "Create Mentor Credentials"}
        </Button>
      </div>

      {createdCreds ? (
        <Card className="mb-6 border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30">
          <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="space-y-0.5 text-xs">
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Mentor Credentials Ready — {createdCreds.fullName}
              </p>
              <p>
                <strong>Portal:</strong> http://localhost:3001/mentor/login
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

      {showCreate ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Provision New Mentor Account</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateMentor} className="space-y-4 text-sm">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Full Name</label>
                  <Input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Priya Nair"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Email Address</label>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="mentor@avigenxsolutions.com"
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

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold">Headline</label>
                  <Input
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Senior Cloud & Full-Stack Mentor"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Experience (Years)</label>
                  <Input
                    type="number"
                    min={0}
                    max={60}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Expertise (comma-separated)
                </label>
                <Input
                  value={expertiseText}
                  onChange={(e) => setExpertiseText(e.target.value)}
                  placeholder="TypeScript, Next.js, PostgreSQL"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Short Bio</label>
                <Textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Faculty background..."
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={autoApprove}
                  onChange={(e) => setAutoApprove(e.target.checked)}
                />
                <span>Approve mentor immediately (allow immediate login &amp; course creation)</span>
              </label>

              <Button type="submit" disabled={creating}>
                {creating ? "Creating..." : "Create Mentor Credentials"}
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
      ) : mentors.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No mentors found"
          description="No mentor applications match the selected filters."
        />
      ) : (
        <div className="space-y-4">
          {mentors.map((m) => {
            const approval = m.mentorProfile?.approvalStatus || "PENDING";
            return (
              <Card key={m.id}>
                <CardContent className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-foreground">{m.fullName}</h3>
                      <Badge
                        variant={
                          approval === "APPROVED"
                            ? "success"
                            : approval === "PENDING"
                              ? "warning"
                              : "destructive"
                        }
                      >
                        {approval}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {m._count.coursesCreated} courses
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {m.email} &middot; {m.mentorProfile?.experienceYears ?? 0} yrs experience
                    </p>
                    {m.mentorProfile?.headline ? (
                      <p className="text-sm font-medium text-foreground">
                        {m.mentorProfile.headline}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(m.mentorProfile?.expertise || []).map((tag) => (
                        <Badge key={tag} variant="outline" className="text-[10px]">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleResetPassword(m)}>
                      <KeyRound className="h-3.5 w-3.5" /> Reset Password
                    </Button>
                    {approval !== "APPROVED" ? (
                      <Button size="sm" onClick={() => runAction(m.id, "approve")}>
                        <Check className="h-3.5 w-3.5" /> Approve
                      </Button>
                    ) : null}
                    {approval === "PENDING" ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => runAction(m.id, "reject")}
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </Button>
                    ) : null}
                    {approval === "APPROVED" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => runAction(m.id, "suspend")}
                      >
                        <ShieldBan className="h-3.5 w-3.5" /> Suspend
                      </Button>
                    ) : null}
                    {approval === "SUSPENDED" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => runAction(m.id, "activate")}
                      >
                        Activate
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
