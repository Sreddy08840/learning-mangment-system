"use client";

import React, { useState } from "react";
import { Award, CheckCircle2, Search, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { formatDate } from "@/lib/utils";

interface VerifiedCert {
  valid: boolean;
  institution: string;
  certificateCode: string;
  studentName: string;
  courseTitle: string;
  mentorName: string;
  issuedAt: string;
}

export default function VerifyCertificatePage() {
  const [certId, setCertId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifiedCert | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!certId.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiFetch<VerifiedCert>(
        `/certificates/verify/${encodeURIComponent(certId.trim())}`,
      );
      setResult(res.data || null);
    } catch (err: any) {
      setError(err.message || "Certificate could not be verified");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-navy text-brand-cyan">
          <Award className="h-6 w-6" />
        </div>
        <h1 className="text-3xl font-extrabold text-foreground">
          AVGOVA Certificate Verification
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter a unique AVGOVA LMS Certificate ID (e.g. AVX-2026-TS0001) to verify authenticity.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Verify Credential</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleVerify} className="flex flex-col gap-3 sm:flex-row">
            <Input
              value={certId}
              onChange={(e) => setCertId(e.target.value)}
              placeholder="Enter Certificate ID (e.g. AVX-2026-TS0001)"
              required
            />
            <Button type="submit" disabled={loading}>
              <Search className="h-4 w-4" />
              {loading ? "Checking..." : "Verify"}
            </Button>
          </form>

          {result ? (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                <span className="font-bold">Authentic AVGOVA SOLUTIONS PRIVATE LIMITED Certificate</span>
                <Badge variant="success">{result.certificateCode}</Badge>
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Recipient</dt>
                  <dd className="font-semibold text-foreground">{result.studentName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Issued On</dt>
                  <dd className="font-semibold text-foreground">{formatDate(result.issuedAt)}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Program Completed</dt>
                  <dd className="font-semibold text-foreground">{result.courseTitle}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Course Mentor</dt>
                  <dd className="font-semibold text-foreground">{result.mentorName}</dd>
                </div>
              </dl>
            </div>
          ) : null}

          {error ? (
            <div className="mt-6 flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              <XCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
