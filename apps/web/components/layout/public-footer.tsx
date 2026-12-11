import React from "react";
import Link from "next/link";
import { Mail, MapPin, Phone, Globe, Linkedin, Github } from "lucide-react";
import { BrandLogo } from "./brand-logo";

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-brand-navy text-slate-200">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-4">
            <BrandLogo darkText />
            <p className="text-sm leading-relaxed text-slate-300">
              AVGOVA SOLUTIONS PRIVATE LIMITED delivers structured technical education, live mentor coaching,
              hands-on projects, and verified career credentials. Learn. Build. Grow.
            </p>
            <div className="flex items-center gap-3 text-slate-300">
              <a
                href="https://avgovasolutions.com"
                target="_blank"
                rel="noreferrer"
                aria-label="Website"
                className="rounded-lg bg-white/10 p-2 hover:bg-brand-blue"
              >
                <Globe className="h-4 w-4" />
              </a>
              <a
                href="https://linkedin.com"
                target="_blank"
                rel="noreferrer"
                aria-label="LinkedIn"
                className="rounded-lg bg-white/10 p-2 hover:bg-brand-blue"
              >
                <Linkedin className="h-4 w-4" />
              </a>
              <a
                href="https://github.com"
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
                className="rounded-lg bg-white/10 p-2 hover:bg-brand-blue"
              >
                <Github className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div>
            <h4 className="mb-4 text-sm font-semibold uppercase tracking-wider text-brand-cyan">
              Platform
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <Link href="/courses" className="hover:text-white">
                  Explore Courses
                </Link>
              </li>
              <li>
                <Link href="/mentors" className="hover:text-white">
                  Mentor Directory
                </Link>
              </li>
              <li>
                <Link href="/verify-certificate" className="hover:text-white">
                  Verify Certificate
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-white">
                  Student &amp; Mentor Registration
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-sm font-semibold uppercase tracking-wider text-brand-cyan">
              AVGOVA SOLUTIONS PRIVATE LIMITED
            </h4>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <Link href="/about" className="hover:text-white">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white">
                  Contact &amp; Support
                </Link>
              </li>
              <li>
                <Link href="/student/login" className="hover:text-white">
                  Student Portal (Port 3000)
                </Link>
              </li>
              <li>
                <a href="http://localhost:3001/mentor/login" className="hover:text-white">
                  Mentor Portal (Port 3001)
                </a>
              </li>
              <li>
                <a href="http://localhost:3002/admin/login" className="hover:text-white">
                  Admin Portal (Port 3002)
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-sm font-semibold uppercase tracking-wider text-brand-cyan">
              Contact
            </h4>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-cyan" />
                <span>support@avgovasolutions.com</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand-cyan" />
                <span>+91 80 4120 8890</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-cyan" />
                <span>AVGOVA SOLUTIONS PRIVATE LIMITED Campus, Bengaluru, India</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row">
          <p>&copy; {new Date().getFullYear()} AVGOVA SOLUTIONS PRIVATE LIMITED. All rights reserved.</p>
          <p>AVGOVA LMS &mdash; Learn. Build. Grow.</p>
        </div>
      </div>
    </footer>
  );
}
