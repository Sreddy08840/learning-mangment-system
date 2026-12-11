import React from "react";
import Link from "next/link";
import { Award, CheckCircle2, QrCode, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function DemoCertificatesSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <Card className="overflow-hidden border-border bg-gradient-to-br from-slate-50 via-white to-blue-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/30">
        <CardContent className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <Badge variant="cyan" className="gap-1.5">
              <Award className="h-3.5 w-3.5" />
              Sample Certificates
            </Badge>
            <h2 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              AVGOVA SOLUTIONS PRIVATE LIMITED Training &amp; Internship Certificates
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Every learner who completes an approved program and passes the required assessments
              receives an official AVGOVA SOLUTIONS PRIVATE LIMITED certificate—featuring QR-ready verification and
              a unique credential ID employers can validate online.
            </p>

            <div className="space-y-2.5 pt-1 text-sm text-foreground">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-blue" />
                <span>Certificate of Training &amp; Certificate of Internship formats</span>
              </div>
              <div className="flex items-center gap-2.5">
                <QrCode className="h-4 w-4 shrink-0 text-brand-blue" />
                <span>Unique certificate ID &amp; verification QR support</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-brand-blue" />
                <span>Instant PDF download from your Student Portal</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/verify-certificate">
                <Button size="sm">Verify a Certificate</Button>
              </Link>
              <Link href="/courses">
                <Button size="sm" variant="outline">
                  Explore Certified Courses
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-border bg-slate-950 p-2 shadow-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/avigenx-demo-certificates.jpg"
                alt="AVGOVA SOLUTIONS PRIVATE LIMITED Demo Certificate of Training and Certificate of Internship"
                className="h-auto w-full rounded-xl object-cover"
              />
            </div>
            <p className="mt-2.5 text-center text-xs text-muted-foreground">
              Demo preview of official AVGOVA SOLUTIONS PRIVATE LIMITED Training &amp; Internship Certificates
            </p>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
