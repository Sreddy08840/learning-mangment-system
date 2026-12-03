"use client";

import React from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MENTOR_NAV_ITEMS } from "@/components/dashboards/mentor-nav";
import { ChatWorkspace } from "@/components/chat/chat-workspace";

export default function MentorChatPage() {
  return (
    <DashboardShell roleRequired="MENTOR" navItems={MENTOR_NAV_ITEMS} title="Student Chat">
      <ChatWorkspace />
    </DashboardShell>
  );
}
