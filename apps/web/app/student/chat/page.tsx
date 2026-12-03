"use client";

import React from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { STUDENT_NAV_ITEMS } from "@/components/dashboards/student-nav";
import { ChatWorkspace } from "@/components/chat/chat-workspace";

export default function StudentChatPage() {
  return (
    <DashboardShell roleRequired="STUDENT" navItems={STUDENT_NAV_ITEMS} title="Mentor Chat">
      <ChatWorkspace />
    </DashboardShell>
  );
}
