import React, { Suspense } from "react";
import { PortalLoginCard } from "@/components/auth/portal-login-card";

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-brand-navy text-white">Loading...</div>}>
      <PortalLoginCard expectedRole="ADMIN" />
    </Suspense>
  );
}
