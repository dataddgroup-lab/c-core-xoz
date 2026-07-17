import { useAuth } from "@/contexts/AuthContext";
import { useCallback, useMemo, useState } from "react";

export type NotificationType =
  | "resource_assigned"
  | "budget_alert"
  | "pto_approved"
  | "pto_rejected"
  | "expense_approved"
  | "expense_rejected"
  | "time_reminder"
  | "over_allocation"
  | "milestone";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  projectId?: string;
  projectName?: string;
  /** userId this notification is for (undefined = firm-wide / admin only) */
  targetUserId?: string;
  /** projectIds this notification applies to (for PM scoping) */
  targetProjectIds?: string[];
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function hoursAgo(n: number): Date {
  return new Date(Date.now() - n * 60 * 60 * 1000);
}

const SEED_NOTIFICATIONS: AppNotification[] = [
  {
    id: "notif-1",
    type: "budget_alert",
    title: "Budget Warning: Civic Center",
    message:
      "Civic Center Renovation is at 87% of its total budget. Action recommended.",
    timestamp: hoursAgo(1),
    read: false,
    projectId: "proj-1",
    projectName: "Civic Center Renovation",
    targetProjectIds: ["proj-1"],
  },
  {
    id: "notif-2",
    type: "over_allocation",
    title: "Over-Allocation Detected",
    message:
      "Sofia Alvarez is allocated to 3 active projects simultaneously — 142% utilization.",
    timestamp: hoursAgo(3),
    read: false,
    targetProjectIds: ["proj-1", "proj-2", "proj-3"],
  },
  {
    id: "notif-3",
    type: "expense_approved",
    title: "Expense Approved",
    message:
      "Your expense — Flight to Portland ($287.50) — was approved by Marcus Chen.",
    timestamp: hoursAgo(5),
    read: false,
    targetUserId: "user-3",
  },
  {
    id: "notif-4",
    type: "pto_approved",
    title: "PTO Request Approved",
    message: "Your vacation request for May 19–23 (5 days) was approved.",
    timestamp: daysAgo(1),
    read: true,
    targetUserId: "user-3",
  },
  {
    id: "notif-5",
    type: "time_reminder",
    title: "Timesheet Reminder",
    message:
      "You have 12 hours unlogged this week. Submit your timesheet before Friday 5 PM.",
    timestamp: daysAgo(1),
    read: false,
    targetUserId: "user-3",
  },
  {
    id: "notif-6",
    type: "milestone",
    title: "Milestone Due Soon",
    message:
      "Harbor District Mixed-Use: Permit submission milestone is due in 3 days.",
    timestamp: daysAgo(2),
    read: true,
    projectId: "proj-2",
    projectName: "Harbor District Mixed-Use",
    targetProjectIds: ["proj-2"],
  },
  {
    id: "notif-7",
    type: "resource_assigned",
    title: "New Project Assignment",
    message:
      "You've been assigned 60 hours to Ridgeline Corporate Campus (Phase 2).",
    timestamp: daysAgo(3),
    read: true,
    projectId: "proj-3",
    projectName: "Ridgeline Corporate Campus",
    targetUserId: "user-3",
    targetProjectIds: ["proj-3"],
  },
  {
    id: "notif-8",
    type: "budget_alert",
    title: "Budget Warning: Harbor District",
    message:
      "Harbor District Mixed-Use is at 93% of contract hours. Review allocations.",
    timestamp: hoursAgo(6),
    read: false,
    projectId: "proj-2",
    projectName: "Harbor District Mixed-Use",
    targetProjectIds: ["proj-2"],
  },
  {
    id: "notif-9",
    type: "expense_approved",
    title: "Expense Recorded by Finance",
    message: "Marcus Chen's drawing tablet expense ($512) has been recorded.",
    timestamp: daysAgo(2),
    read: true,
    targetUserId: "user-2",
  },
];

// Marcus manages proj-1, proj-2, proj-3, proj-4
const PM_MARCUS_PROJECT_IDS = new Set(["proj-1", "proj-2", "proj-3", "proj-4"]);

export function useNotifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] =
    useState<AppNotification[]>(SEED_NOTIFICATIONS);

  // Filter notifications to what current user should see
  const visibleNotifications = useMemo(() => {
    if (!user) return [];
    if (user.role === "admin") return notifications;

    return notifications.filter((n) => {
      // Always show notifications explicitly targeting this user
      if (n.targetUserId === user.id) return true;
      // Show if no specific target (firm-wide) AND admin-level? No — PM/staff see only their scope
      if (n.targetUserId) return false; // has a target but it's not this user

      if (user.role === "project_manager") {
        // PMs see firm-wide notifications AND project-scoped ones within their scope
        if (!n.targetProjectIds) return true; // no project scope = firm-wide
        return n.targetProjectIds.some((pid) => PM_MARCUS_PROJECT_IDS.has(pid));
      }

      // Staff: only see notifications with no target (they shouldn't see firm-wide budget alerts)
      // except time_reminder / pto_ which are user-specific
      return false;
    });
  }, [notifications, user]);

  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const markRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
  }, []);

  const addNotification = useCallback((notif: Omit<AppNotification, "id">) => {
    const id = `notif-${Date.now()}`;
    setNotifications((prev) => [{ ...notif, id }, ...prev]);
  }, []);

  return {
    notifications: visibleNotifications,
    unreadCount,
    markAllRead,
    markRead,
    addNotification,
  };
}
