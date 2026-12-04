import {
  BookOpen,
  ClipboardList,
  FileUp,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  User,
  Users,
  Video,
} from "lucide-react";
import type { SidebarNavItem } from "@/components/layout/dashboard-shell";

export const MENTOR_NAV_ITEMS: SidebarNavItem[] = [
  { href: "/mentor", label: "Dashboard", icon: LayoutDashboard },
  { href: "/mentor/courses", label: "Courses & Builder", icon: BookOpen },
  { href: "/mentor/materials", label: "Videos & Study PDFs", icon: FileUp },
  { href: "/mentor/live-classes", label: "Live Classes", icon: Video },
  { href: "/mentor/assignments", label: "Assignments", icon: ClipboardList },
  { href: "/mentor/quizzes", label: "Quizzes", icon: HelpCircle },
  { href: "/mentor/students", label: "Students", icon: Users },
  { href: "/mentor/chat", label: "Student Chat", icon: MessageSquare },
  { href: "/mentor/profile", label: "Profile", icon: User },
];
