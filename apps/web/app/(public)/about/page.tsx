import React from "react";
import Link from "next/link";
import { Award, CheckCircle, Shield, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DemoCertificatesSection } from "@/components/layout/demo-certificates-section";

export default function AboutPage() {
  return (
    <>
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-blue">
          About AVGOVA SOLUTIONS PRIVATE LIMITED
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-foreground sm:text-4xl">
          Empowering Builders Through Structured Mentorship
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          AVGOVA SOLUTIONS PRIVATE LIMITED is a technology and engineering education organization dedicated to
          bridging the gap between academic theory and production software craftsmanship. Our
          platform, AVGOVA LMS, combines curated courses, live mentor sessions, hands-on
          assignments, and verified credentials under the guiding ethos:{" "}
          <strong className="text-foreground">Learn. Build. Grow.</strong>
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-2">
        {[
          {
            icon: Shield,
            title: "Vetted Mentor Governance",
            desc: "Every instructor on AVGOVA LMS goes through administrative review before publishing courses, ensuring high pedagogical and technical standards.",
          },
          {
            icon: Users,
            title: "Interactive Cohort Learning",
            desc: "Students learn asynchronously with structured video modules while staying connected via live Zoom/Google Meet workshops and real-time mentor chat.",
          },
          {
            icon: CheckCircle,
            title: "Outcome-Driven Assessments",
            desc: "Courses pair recorded lessons with practical assignments graded by mentors and timed quizzes with instant feedback.",
          },
          {
            icon: Award,
            title: "Verifiable Credentials",
            desc: "Upon 100% completion and assessment mastery, graduates receive downloadable PDF certificates backed by unique verification IDs.",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title}>
              <CardContent className="p-6">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-brand-blue dark:bg-blue-950/60">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-bold text-foreground">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/courses">
          <Button size="lg">Browse Courses</Button>
        </Link>
        <Link href="/contact">
          <Button size="lg" variant="outline">
            Contact AVGOVA SOLUTIONS PRIVATE LIMITED
          </Button>
        </Link>
      </div>
    </div>

    <DemoCertificatesSection />
    </>
  );
}
