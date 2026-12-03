import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "Avigenx LMS — Avigenx Solutions | Learn. Build. Grow.",
  description:
    "Official Learning Management System of Avigenx Solutions. Master engineering, cloud, AI, and design with approved mentors.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
