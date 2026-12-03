"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api";

export default function MentorProfilePage() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [expertise, setExpertise] = useState("");
  const [experienceYears, setExperienceYears] = useState("0");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || "");
      setHeadline(user.mentorProfile?.headline || "");
      setBio(user.mentorProfile?.bio || "");
      setExpertise((user.mentorProfile?.expertise || []).join(", "));
      setExperienceYears(String(user.mentorProfile?.experienceYears ?? 0));
      setLinkedinUrl(user.mentorProfile?.linkedinUrl || "");
      setGithubUrl(user.mentorProfile?.githubUrl || "");
      setWebsiteUrl(user.mentorProfile?.websiteUrl || "");
    }
  }, [user]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/users/me/mentor", {
        method: "PATCH",
        body: JSON.stringify({
          fullName,
          headline,
          bio,
          experienceYears: Number(experienceYears) || 0,
          expertise: expertise
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          linkedinUrl,
          githubUrl,
          websiteUrl,
        }),
      });
      await refreshUser();
      toast.success("Mentor profile updated");
    } catch (err: any) {
      toast.error(err.message || "Update failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardShell roleRequired="MENTOR" navItems={MENTOR_NAV_ITEMS} title="Mentor Profile">
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Public Faculty Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4 text-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Full Name</label>
                <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Experience (Years)</label>
                <Input
                  type="number"
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Headline</label>
              <Input value={headline} onChange={(e) => setHeadline(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Bio</label>
              <Textarea value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Expertise (comma-separated)
              </label>
              <Input value={expertise} onChange={(e) => setExpertise(e.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">LinkedIn URL</label>
                <Input value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">GitHub URL</label>
                <Input value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Website URL</label>
                <Input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} />
              </div>
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Mentor Profile"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </DashboardShell>
  );
}
