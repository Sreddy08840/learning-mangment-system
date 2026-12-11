import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "AVGOVA LMS — AVGOVA SOLUTIONS PRIVATE LIMITED | Learn. Build. Grow.",
  description:
    "Official Learning Management System of AVGOVA SOLUTIONS PRIVATE LIMITED. Master engineering, cloud, AI, and design with approved mentors.",
  icons: {
    icon: "/images/avgova-logo.png",
    apple: "/images/avgova-logo.png",
  },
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
