import {
  Award,
  BookOpen,
  ClipboardList,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  User,
  Video,
} from "lucide-react";
import type { SidebarNavItem } from "@/components/layout/dashboard-shell";

export const STUDENT_NAV_ITEMS: SidebarNavItem[] = [
  { href: "/student", label: "Dashboard", icon: LayoutDashboard },
  { href: "/student/courses", label: "My Courses", icon: BookOpen },
  { href: "/student/live-classes", label: "Live Classes", icon: Video },
  { href: "/student/assignments", label: "Assignments", icon: ClipboardList },
  { href: "/student/quizzes", label: "Quizzes", icon: HelpCircle },
  { href: "/student/certificates", label: "Certificates", icon: Award },
  { href: "/student/chat", label: "Mentor Chat", icon: MessageSquare },
  { href: "/student/profile", label: "Profile & Payments", icon: User },
];
