import React from "react";
import Image from "next/image";
import Link from "next/link";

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
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200 transition-transform group-hover:scale-105">
        <Image
          src="/images/avgova-logo.png"
          alt="AVGOVA SOLUTIONS PRIVATE LIMITED Logo"
          width={32}
          height={38}
          unoptimized
          className="h-full w-full object-contain"
        />
      </div>
      {!compact ? (
        <div className="flex flex-col leading-tight">
          <span
            className={`text-base font-extrabold tracking-tight ${
              darkText ? "text-white" : "text-brand-navy dark:text-white"
            }`}
          >
            AVGOVA <span className="text-brand-blue dark:text-brand-cyan">LMS</span>
          </span>
          <span
            className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${
              darkText ? "text-sky-200/90" : "text-muted-foreground"
            }`}
          >
            AVGOVA SOLUTIONS PRIVATE LIMITED
          </span>
        </div>
      ) : null}
    </Link>
  );
}
