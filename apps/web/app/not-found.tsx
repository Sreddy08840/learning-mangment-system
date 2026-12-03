import Link from "next/link";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <BrandLogo />
      <h1 className="mt-8 text-5xl font-extrabold text-brand-navy dark:text-white">404</h1>
      <p className="mt-2 text-lg font-semibold text-foreground">Page Not Found</p>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        The page you requested on Avigenx LMS could not be located.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/">
          <Button>Back to Home</Button>
        </Link>
        <Link href="/courses">
          <Button variant="outline">Browse Courses</Button>
        </Link>
      </div>
    </div>
  );
}
