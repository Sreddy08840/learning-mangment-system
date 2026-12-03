"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AccountStatus, MentorApprovalStatus, UserRole } from "@avigenx/shared";
import {
  apiFetch,
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from "@/lib/api";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  avatarUrl?: string | null;
  phone?: string | null;
  mentorApprovalStatus?: MentorApprovalStatus | null;
  mentorProfile?: {
    id: string;
    headline?: string | null;
    bio?: string | null;
    expertise: string[];
    experienceYears: number;
    linkedinUrl?: string | null;
    githubUrl?: string | null;
    websiteUrl?: string | null;
    approvalStatus: MentorApprovalStatus;
    approvalNotes?: string | null;
  } | null;
  studentProfile?: {
    id: string;
    bio?: string | null;
    education?: string | null;
    skills: string[];
    linkedinUrl?: string | null;
    githubUrl?: string | null;
    city?: string | null;
    country?: string | null;
  } | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: Record<string, unknown>) => Promise<AuthUser>;
  clearSession: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function getDashboardPathForRole(role: UserRole) {
  if (role === "ADMIN") return "/admin";
  if (role === "MENTOR") return "/mentor";
  return "/student";
}

export function getLoginPathForRole(role: UserRole) {
  if (role === "ADMIN") return "/admin/login";
  if (role === "MENTOR") return "/mentor/login";
  return "/student/login";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    const { accessToken, refreshToken } = getStoredTokens();
    if (!accessToken && !refreshToken) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<AuthUser>("/users/me");
      if (res.data) {
        setUser({
          ...res.data,
          mentorApprovalStatus: res.data.mentorProfile?.approvalStatus ?? null,
        });
      }
    } catch {
      clearStoredTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{
      user: AuthUser;
      accessToken: string;
      refreshToken: string;
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
      skipAuthRetry: true,
    });
    if (!res.data) throw new Error("Unexpected login response");
    setStoredTokens(res.data.accessToken, res.data.refreshToken);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(async (payload: Record<string, unknown>) => {
    const res = await apiFetch<{
      user: AuthUser;
      accessToken: string;
      refreshToken: string;
    }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuthRetry: true,
    });
    if (!res.data) throw new Error("Unexpected registration response");
    setStoredTokens(res.data.accessToken, res.data.refreshToken);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const clearSession = useCallback(() => {
    clearStoredTokens();
    setUser(null);
  }, []);

  const logout = useCallback(async () => {
    const targetLogin = user ? getLoginPathForRole(user.role) : "/student/login";
    try {
      const { refreshToken } = getStoredTokens();
      await apiFetch("/auth/logout", {
        method: "POST",
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
        skipAuthRetry: true,
      });
    } catch {
      // Ignore logout errors
    } finally {
      clearStoredTokens();
      setUser(null);
      router.push(targetLogin);
    }
  }, [router, user]);

  return (
    <AuthContext.Provider
      value={{ user, loading, refreshUser, login, register, clearSession, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
