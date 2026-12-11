"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { getDashboardPathForRole, useAuth } from "@/hooks/use-auth";

function RegisterFormInner() {
  const { register } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole = searchParams.get("role") === "MENTOR" ? "MENTOR" : "STUDENT";

  const [role, setRole] = useState<"STUDENT" | "MENTOR">(initialRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [expertiseText, setExpertiseText] = useState("");
  const [experienceYears, setExperienceYears] = useState("2");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (searchParams.get("role") === "MENTOR") {
      setRole("MENTOR");
    }
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        fullName,
        email,
        password,
        role,
        ...(phone ? { phone } : {}),
      };
      if (role === "MENTOR") {
        payload.headline = headline;
        payload.bio = bio;
        payload.experienceYears = Number(experienceYears) || 0;
        payload.expertise = expertiseText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }

      const user = await register(payload);
      toast.success(
        role === "MENTOR"
          ? "Mentor application submitted! Awaiting admin approval."
          : "Welcome to AVGOVA LMS!",
      );

      if (role === "MENTOR" && typeof window !== "undefined" && window.location.port === "3000") {
        window.location.href = `${window.location.protocol}//${window.location.hostname}:3001/mentor/login`;
        return;
      }
      router.push(getDashboardPathForRole(user.role));
    } catch (err: any) {
      toast.error(err.message || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-navy via-slate-900 to-blue-950 p-4 py-12">
      <Card className="w-full max-w-lg border-white/10 shadow-2xl">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto">
            <BrandLogo />
          </div>
          <CardTitle className="text-2xl">Join AVGOVA SOLUTIONS PRIVATE LIMITED</CardTitle>
          <CardDescription>
            Register as a Student or apply to teach as an approved AVGOVA Mentor.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
            <button
              type="button"
              onClick={() => setRole("STUDENT")}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                role === "STUDENT" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              Student Account
            </button>
            <button
              type="button"
              onClick={() => setRole("MENTOR")}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                role === "MENTOR" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              Mentor Application
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold">Full Name</label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold">Phone (Optional)</label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98000 00000"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold">Email Address</label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold">
                Password (min 8 chars, upper/lower/number)
              </label>
              <Input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Strong password"
              />
            </div>

            {role === "MENTOR" ? (
              <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-4">
                <p className="text-xs font-semibold text-brand-blue">
                  Mentor applications require AVGOVA SOLUTIONS PRIVATE LIMITED admin approval before course
                  publishing.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">Headline</label>
                    <Input
                      required
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="Senior Cloud Engineer"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">Years Experience</label>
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
                  <label className="mb-1.5 block text-xs font-semibold">
                    Expertise (comma-separated)
                  </label>
                  <Input
                    value={expertiseText}
                    onChange={(e) => setExpertiseText(e.target.value)}
                    placeholder="TypeScript, Next.js, PostgreSQL"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Short Bio</label>
                  <Textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Describe your teaching background..."
                  />
                </div>
              </div>
            ) : null}

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              <UserPlus className="h-4 w-4" />
              {submitting
                ? "Creating account..."
                : role === "MENTOR"
                  ? "Submit Mentor Application"
                  : "Create Student Account"}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Already registered?{" "}
            <Link
              href={role === "MENTOR" ? "/mentor/login" : "/student/login"}
              className="font-semibold text-brand-blue hover:underline"
            >
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-brand-navy text-white">Loading...</div>}>
      <RegisterFormInner />
    </Suspense>
  );
}
