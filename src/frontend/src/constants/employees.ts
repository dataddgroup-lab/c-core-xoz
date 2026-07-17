/**
 * MASTER EMPLOYEE DATA — single source of truth for all modules.
 *
 * Every module that needs employee/user information must import from here.
 * No module should define its own employee array.
 *
 * Source of truth: the DEMO_USERS array in useBackend.ts (9 users).
 * This file re-exports a canonical mapping used by HRContext and any
 * component that needs name/title/role lookups keyed by userId.
 */

import type { UserRole } from "@/contexts/AuthContext";

// ── Canonical user → display info lookup ──────────────────────────────────────
// Used by HRContext, HREmployeesTab, and anywhere else that needs
// a user's display name, title, or role from their userId.

export interface EmployeeDisplayInfo {
  userId: string;
  name: string;
  title: string;
  role: UserRole;
  department: string;
  email: string;
}

export const EMPLOYEE_DISPLAY_MAP: Record<string, EmployeeDisplayInfo> = {
  "user-1": {
    userId: "user-1",
    name: "Alexandra Reid",
    title: "System Administrator",
    role: "admin",
    department: "Executive",
    email: "alexandra.reid@meridianae.com",
  },
  "user-p": {
    userId: "user-p",
    name: "Jordan Ellis",
    title: "Principal & Owner",
    role: "principal",
    department: "Executive",
    email: "jordan.ellis@meridianae.com",
  },
  "user-2": {
    userId: "user-2",
    name: "Marcus Chen",
    title: "Senior Project Manager",
    role: "project_manager",
    department: "Project Management",
    email: "marcus.chen@meridianae.com",
  },
  "user-3": {
    userId: "user-3",
    name: "Sofia Alvarez",
    title: "Senior Architect",
    role: "staff",
    department: "Architecture",
    email: "sofia.alvarez@meridianae.com",
  },
  "user-f": {
    userId: "user-f",
    name: "Rachel Torres",
    title: "Finance Director",
    role: "finance",
    department: "Finance",
    email: "rachel.torres@meridianae.com",
  },
  "user-h": {
    userId: "user-h",
    name: "Devon Park",
    title: "HR Manager",
    role: "hr",
    department: "Human Resources",
    email: "devon.park@meridianae.com",
  },
  "user-4": {
    userId: "user-4",
    name: "Naomi Walsh",
    title: "Project Architect",
    role: "staff",
    department: "Architecture",
    email: "naomi.walsh@meridianae.com",
  },
  "user-5": {
    userId: "user-5",
    name: "Priya Sharma",
    title: "Structural Consultant",
    role: "staff",
    department: "Engineering",
    email: "priya.sharma@externalfirm.com",
  },
  "user-6": {
    userId: "user-6",
    name: "Tyler Brooks",
    title: "CAD Technician",
    role: "staff",
    department: "Production",
    email: "tyler.brooks@meridianae.com",
  },
};

/** Ordered list of all user IDs — matches DEMO_USERS in useBackend.ts */
export const ALL_USER_IDS = [
  "user-1",
  "user-p",
  "user-2",
  "user-3",
  "user-f",
  "user-h",
  "user-4",
  "user-5",
  "user-6",
] as const;

/** Get display info for a userId, with a safe fallback */
export function getEmployeeDisplay(userId: string): EmployeeDisplayInfo {
  return (
    EMPLOYEE_DISPLAY_MAP[userId] ?? {
      userId,
      name: "Unknown Employee",
      title: "Staff",
      role: "staff" as UserRole,
      department: "General",
      email: "",
    }
  );
}
