"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, KeyRound, Mail, Send, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/states";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch, setStoredTokens } from "@/lib/api";

interface ActivationDetails {
  fullName: string;
  email: string;
  maskedEmail: string;
  maskedPhone: string | null;
  hasMobile: boolean;
  mobileOtpAvailable: boolean;
  requireEmailOtp: boolean;
  requireMobileOtp: boolean;
  studentCode: string | null;
  courseName: string | null;
  courseDuration: string | null;
  expiresAt: string;
}

function ActivateAccountInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const router = useRouter();
  const { refreshUser } = useAuth();

  const [details, setDetails] = useState<ActivationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const [emailOtp, setEmailOtp] = useState("");
  const [mobileOtp, setMobileOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [sendingOtp, setSendingOtp] = useState<"EMAIL" | "MOBILE" | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setTokenError("Activation token is missing from the link.");
      setLoading(false);
      return;
    }

    apiFetch<ActivationDetails>(`/auth/activation/${encodeURIComponent(token)}`, {
      skipAuthRetry: true,
    })
      .then((res) => {
        setDetails(res.data || null);
      })
      .catch((err: any) => {
        setTokenError(err.message || "Invalid or expired activation link.");
      })
      .finally(() => setLoading(false));
  }, [token]);

  async function handleSendOtp(channel: "EMAIL" | "MOBILE") {
    setSendingOtp(channel);
    try {
      const res = await apiFetch<{ sent: boolean; reason?: string }>("/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ token, channel }),
        skipAuthRetry: true,
      });
      if (res.data?.sent) {
        toast.success(
          channel === "EMAIL"
            ? `Verification OTP sent to ${details?.maskedEmail}`
            : `Verification OTP sent to ${details?.maskedPhone}`,
        );
      } else {
        toast.error(res.data?.reason || res.message || "OTP provider unavailable");
      }
    } catch (err: any) {
      toast.error(err.message || "Could not send OTP");
    } finally {
      setSendingOtp(null);
    }
  }

  async function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        accessToken: string;
        refreshToken: string;
      }>("/auth/activate", {
        method: "POST",
        body: JSON.stringify({
          token,
          password,
          ...(details?.requireEmailOtp ? { emailOtp } : {}),
          ...(details?.requireMobileOtp ? { mobileOtp } : {}),
        }),
        skipAuthRetry: true,
      });

      if (res.data?.accessToken && res.data?.refreshToken) {
        setStoredTokens(res.data.accessToken, res.data.refreshToken);
        await refreshUser();
      }
      toast.success("LMS account activated! Welcome to AVGOVA SOLUTIONS PRIVATE LIMITED.");
      router.push("/student");
    } catch (err: any) {
      toast.error(err.message || "Account activation failed");
    } finally {
      setSubmitting(false);
    }
  }

  const passwordRules = [
    { label: "At least 8 characters", ok: password.length >= 8 },
    { label: "One uppercase letter", ok: /[A-Z]/.test(password) },
    { label: "One lowercase letter", ok: /[a-z]/.test(password) },
    { label: "One number", ok: /[0-9]/.test(password) },
    { label: "Passwords match", ok: password.length > 0 && password === confirmPassword },
  ];

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-navy via-slate-900 to-blue-950 p-4 py-12">
      <Card className="w-full max-w-lg border-white/10 shadow-2xl">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto">
            <BrandLogo />
          </div>
          <div className="flex justify-center">
            <Badge variant="cyan" className="gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              SECURE LMS ACCOUNT ACTIVATION
            </Badge>
          </div>
          <CardTitle className="text-2xl">Activate Your Student Account</CardTitle>
          <CardDescription>
            Verify your identity and set a secure password to access AVGOVA LMS.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-40" />
            </div>
          ) : tokenError || !details ? (
            <div className="space-y-4 rounded-xl border border-red-200 bg-red-50/70 p-5 text-center dark:border-red-900 dark:bg-red-950/30">
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                {tokenError || "Activation link is invalid."}
              </p>
              <Link href="/student/login">
                <Button variant="outline">Go to Student Sign In</Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleActivate} className="space-y-4">
              <div className="rounded-xl border border-border bg-muted/40 p-4 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-foreground">{details.fullName}</span>
                  {details.studentCode ? <Badge variant="navy">{details.studentCode}</Badge> : null}
                </div>
                <p className="text-muted-foreground">Username: {details.email}</p>
                {details.courseName ? (
                  <p className="text-muted-foreground">
                    Program: <strong className="text-foreground">{details.courseName}</strong>
                    {details.courseDuration ? ` (${details.courseDuration})` : ""}
                  </p>
                ) : null}
              </div>

              {details.requireEmailOtp ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-xs font-semibold">
                      <Mail className="h-3.5 w-3.5 text-brand-blue" />
                      Email Verification OTP ({details.maskedEmail})
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-brand-blue"
                      onClick={() => handleSendOtp("EMAIL")}
                      disabled={sendingOtp === "EMAIL"}
                    >
                      <Send className="h-3 w-3" />
                      {sendingOtp === "EMAIL" ? "Sending..." : "Resend Email OTP"}
                    </Button>
                  </div>
                  <Input
                    required
                    maxLength={6}
                    value={emailOtp}
                    onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="Enter 6-digit Email OTP"
                    className="font-mono tracking-widest"
                  />
                </div>
              ) : null}

              {details.requireMobileOtp && details.mobileOtpAvailable ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-xs font-semibold">
                      <Smartphone className="h-3.5 w-3.5 text-brand-cyan" />
                      Mobile Verification OTP ({details.maskedPhone})
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-brand-blue"
                      onClick={() => handleSendOtp("MOBILE")}
                      disabled={sendingOtp === "MOBILE"}
                    >
                      <Send className="h-3 w-3" />
                      {sendingOtp === "MOBILE" ? "Sending..." : "Send Mobile OTP"}
                    </Button>
                  </div>
                  <Input
                    required
                    maxLength={6}
                    value={mobileOtp}
                    onChange={(e) => setMobileOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="Enter 6-digit Mobile OTP"
                    className="font-mono tracking-widest"
                  />
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Set Password</label>
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create strong password"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Confirm Password</label>
                  <Input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted/40 p-3 text-[11px]">
                {passwordRules.map((r) => (
                  <div
                    key={r.label}
                    className={`flex items-center gap-1.5 ${
                      r.ok ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>{r.label}</span>
                  </div>
                ))}
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                <KeyRound className="h-4 w-4" />
                {submitting ? "Activating Account..." : "Activate Account & Enter LMS"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ActivateAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-brand-navy text-white">
          Loading activation details...
        </div>
      }
    >
      <ActivateAccountInner />
    </Suspense>
  );
}
