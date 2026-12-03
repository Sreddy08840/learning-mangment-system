import React from "react";
import Link from "next/link";
import { GraduationCap } from "lucide-react";

export function BrandLogo({
  href = "/",
  compact = false,
  darkText = false,
}: {
  href?: string;
  compact?: boolean;
  darkText?: boolean;
}) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 group">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-navy via-brand-blue to-brand-cyan text-white shadow-sm transition-transform group-hover:scale-105">
        <GraduationCap className="h-5 w-5" />
      </div>
      {!compact ? (
        <div className="flex flex-col leading-tight">
          <span
            className={`text-base font-bold tracking-tight ${
              darkText ? "text-white" : "text-brand-navy dark:text-white"
            }`}
          >
            Avigenx <span className="text-brand-blue dark:text-brand-cyan">LMS</span>
          </span>
          <span
            className={`text-[10px] font-medium uppercase tracking-wider ${
              darkText ? "text-cyan-300" : "text-muted-foreground"
            }`}
          >
            Avigenx Solutions
          </span>
        </div>
      ) : null}
    </Link>
  );
}
