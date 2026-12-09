import {
  BookOpen,
  CreditCard,
  FileCheck2,
  GraduationCap,
  LayoutDashboard,
  Settings,
  MessageSquare,
  UserCheck,
} from "lucide-react";
import type { SidebarNavItem } from "@/components/layout/dashboard-shell";

export const ADMIN_NAV_ITEMS: SidebarNavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/registrations", label: "Registrations", icon: FileCheck2 },
  { href: "/admin/mentors", label: "Mentors", icon: UserCheck },
  { href: "/admin/students", label: "Students", icon: GraduationCap },
  { href: "/admin/courses", label: "Courses & Categories", icon: BookOpen },
  { href: "/admin/payments", label: "Payments & Revenue", icon: CreditCard },
  { href: "/admin/reviews", label: "Student Reviews", icon: MessageSquare },
  { href: "/admin/operations", label: "Governance & Settings", icon: Settings },
];
