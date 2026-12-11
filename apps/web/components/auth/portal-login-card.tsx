"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GraduationCap, Lock, LogIn, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import type { UserRole } from "@avigenx/shared";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { getDashboardPathForRole, useAuth } from "@/hooks/use-auth";

const PORTAL_META: Record<
  UserRole,
  {
    title: string;
    subtitle: string;
    badge: string;
    port: string;
    demoEmail: string;
    icon: typeof GraduationCap;
  }
> = {
  STUDENT: {
    title: "Student Portal Sign In",
    subtitle: "Sign in to access your enrolled courses, live classes, quizzes, and certificates.",
    badge: "STUDENT LMS · PORT 3000",
    port: "3000",
    demoEmail: "ananya.verma@student.avgovasolutions.com",
    icon: GraduationCap,
  },
  MENTOR: {
    title: "Mentor Faculty Sign In",
    subtitle: "Sign in to build courses, host live classes, grade assignments, and chat with students.",
    badge: "MENTOR PORTAL · PORT 3001",
    port: "3001",
    demoEmail: "priya.nair@avgovasolutions.com",
    icon: Users,
  },
  ADMIN: {
    title: "Administrator Sign In",
    subtitle: "Sign in to manage mentors, approve courses, monitor payments, and govern AVGOVA LMS.",
    badge: "ADMIN PORTAL · PORT 3002",
    port: "3002",
    demoEmail: "admin@avgovasolutions.com",
    icon: ShieldCheck,
  },
};

export function PortalLoginCard({ expectedRole }: { expectedRole: UserRole }) {
  const { login, clearSession } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next");

  const meta = PORTAL_META[expectedRole];
  const Icon = meta.icon;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function getPortalUrl(targetPort: string, path: string) {
    if (typeof window === "undefined") return `http://localhost:${targetPort}${path}`;
    return `${window.location.protocol}//${window.location.hostname}:${targetPort}${path}`;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (user.role !== expectedRole) {
        clearSession();
        const correctMeta = PORTAL_META[user.role];
        toast.error(
          `This is a ${user.role} account. Please sign in on the ${correctMeta.title} (port ${correctMeta.port}).`,
        );
        return;
      }

      toast.success(`Welcome back, ${user.fullName}`);
      router.push(nextUrl || getDashboardPathForRole(user.role));
    } catch (err: any) {
      toast.error(err.message || "Invalid credentials");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-navy via-slate-900 to-blue-950 p-4">
      <Card className="w-full max-w-md border-white/10 shadow-2xl">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto">
            <BrandLogo href={getPortalUrl("3000", "/")} />
          </div>
          <div className="flex justify-center">
            <Badge variant="cyan" className="gap-1.5">
              <Icon className="h-3.5 w-3.5" />
              {meta.badge}
            </Badge>
          </div>
          <CardTitle className="text-2xl">{meta.title}</CardTitle>
          <CardDescription>{meta.subtitle}</CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold">Email Address</label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={meta.demoEmail}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold">Password</label>
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              <LogIn className="h-4 w-4" />
              {submitting ? "Signing in..." : `Sign In to ${expectedRole} Portal`}
            </Button>
          </form>

          <div className="mt-5 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
            <p className="mb-1 flex items-center gap-1.5 font-semibold text-foreground">
              <Lock className="h-3.5 w-3.5 text-brand-blue" /> Seeded {expectedRole} Account
            </p>
            <p>Email: {meta.demoEmail}</p>
            <p>Password: AVGOVA@123</p>
          </div>

          {expectedRole !== "ADMIN" ? (
            <p className="mt-4 text-center text-sm text-muted-foreground">
              New here?{" "}
              <Link
                href={expectedRole === "MENTOR" ? "/register?role=MENTOR" : "/register"}
                className="font-semibold text-brand-blue hover:underline"
              >
                {expectedRole === "MENTOR" ? "Apply as a Mentor" : "Create Student Account"}
              </Link>
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
            <a href={getPortalUrl("3000", "/")} className="hover:text-foreground hover:underline">
              Home (:3000)
            </a>
            <span>&middot;</span>
            <a
              href={getPortalUrl("3000", "/student/login")}
              className="hover:text-foreground hover:underline"
            >
              Student (:3000)
            </a>
            <span>&middot;</span>
            <a
              href={getPortalUrl("3001", "/mentor/login")}
              className="hover:text-foreground hover:underline"
            >
              Mentor (:3001)
            </a>
            <span>&middot;</span>
            <a
              href={getPortalUrl("3002", "/admin/login")}
              className="hover:text-foreground hover:underline"
            >
              Admin (:3002)
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
