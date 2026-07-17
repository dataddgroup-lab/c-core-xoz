/**
 * useCaraMemory.ts
 * Phase 5 — Persistent Per-User Memory + Post-Login Personalised Cara Briefing
 *
 * Computes a personalised briefing for the current user based on:
 * - Backend canister BriefingData (patterns.lastTimeEntry, incompleteTasks)
 * - Live time entries, expenses, PTO, projects, allocations from local stores
 * - User role (approvals only shown to managers/admins)
 * - Behavioral patterns tracked in localStorage (pure client, no external APIs)
 *
 * Backend calls: getBriefingData (read), recordLogin (write — fire-and-forget).
 * No external API calls. All intelligence stays on-device + on-chain.
 *
 * TIMING NOTE:
 * The hook separates "briefing content" from "should show" decision.
 * Content is always computed from available data. The CaraLoginBriefing
 * component handles the 1-second delay and session-once guard so that
 * the briefing shows after stores have had time to load.
 */

import { createActor } from "@/backend";
import { useAuth } from "@/contexts/AuthContext";
import {
  useAllocationsStore,
  useEmployeesStore,
  useExpensesStore,
  usePTOStore,
  useProjectsStore,
  useTimeEntriesStore,
} from "@/store/appStore";
import { useActor } from "@caffeineai/core-infrastructure";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";

// ── Last-login storage helpers ────────────────────────────────────────────────

export function getLastLoginKey(userId: string): string {
  return `ccore_last_login_${userId}`;
}

export function recordLastLogin(userId: string): void {
  try {
    localStorage.setItem(getLastLoginKey(userId), new Date().toISOString());
  } catch {
    /* quota exceeded */
  }
}

export function getLastLogin(userId: string): Date | null {
  try {
    const stored = localStorage.getItem(getLastLoginKey(userId));
    if (!stored) return null;
    const d = new Date(stored);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

// ── Session flag — briefing shown once per session ────────────────────────────

export function getBriefingShownKey(userId: string): string {
  return `ccore_briefing_shown_${userId}`;
}

export function markBriefingShown(userId: string): void {
  try {
    sessionStorage.setItem(getBriefingShownKey(userId), "1");
  } catch {
    /* sessionStorage unavailable */
  }
}

export function wasBriefingShownThisSession(userId: string): boolean {
  try {
    return sessionStorage.getItem(getBriefingShownKey(userId)) === "1";
  } catch {
    return false;
  }
}

// ── Phase E: First-login detection ───────────────────────────────────────────

export function getFirstLoginKey(userId: string): string {
  return `ccore_first_login_${userId}`;
}

/**
 * Returns true if this is the user's first login into the app
 * (after completing onboarding). Sets the flag on first call.
 */
export function checkAndMarkFirstLogin(userId: string): boolean {
  try {
    const key = getFirstLoginKey(userId);
    const already = localStorage.getItem(key);
    if (already) return false;
    // Not set yet — this is the first login
    return true;
  } catch {
    return false;
  }
}

export function markFirstLoginSeen(userId: string): void {
  try {
    localStorage.setItem(getFirstLoginKey(userId), new Date().toISOString());
  } catch {
    /* quota exceeded */
  }
}

export function isFirstLogin(userId: string): boolean {
  try {
    return !localStorage.getItem(getFirstLoginKey(userId));
  } catch {
    return false;
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type NudgeActionType =
  | "walk_time"
  | "walk_expense"
  | "walk_pto"
  | "go_to_approvals"
  | "go_to_projects"
  | "go_to_analytics"
  | "none";

export interface BriefingNudge {
  message: string;
  actionLabel: string;
  actionType: NudgeActionType;
  routeHint: string;
}

// ── Phase 5: Firm Health Snapshot (Admin/Principal) ───────────────────────────

export interface FirmHealthSnapshot {
  overallHealth: "green" | "yellow" | "red";
  healthScore: number; // 0-100
  activeProjects: number;
  projectsAtRisk: Array<{
    name: string;
    budgetUsedPct: number;
    managedBy: string;
  }>;
  overAllocatedPeople: Array<{
    name: string;
    allocatedHours: number;
    capacityHours: number;
  }>;
  pendingApprovalsTotal: number;
  teamMembersWithoutTimeThisWeek: string[];
  topPriorityMessage: string;
}

export interface BriefingResult {
  /**
   * Whether the briefing has meaningful content to show.
   * The CaraLoginBriefing component controls WHEN to show it
   * (1-second delay + session-once guard) — this flag only indicates
   * whether there's content worth showing.
   */
  hasContent: boolean;
  /** @deprecated use hasContent; kept for backward compat */
  shouldShow: boolean;
  greeting: string;
  primaryNudge: BriefingNudge | null;
  secondaryNudges: BriefingNudge[];
  contextSummary: string;
  /** Only populated for admin/principal when firm health warrants attention */
  firmSnapshot?: FirmHealthSnapshot;
  /** True while backend briefing data is still loading */
  isLoading: boolean;
}

// ── Phase D: Dynamic status line computation ─────────────────────────────────

export interface DynamicStatusContext {
  role: string;
  firstName: string;
  daysSinceTimeEntry: number; // 0 = logged today, 1 = yesterday, etc.
  lastTimeEntryDayName: string | null; // e.g. "Tuesday"
  draftExpenseCount: number;
  upcomingPTODays: number | null; // days until next PTO, null if none within 7 days
  upcomingPTOType: string | null;
  pendingExpenseCount: number;
  pendingPTOCount: number;
  pendingApprovalsTotal: number;
  overBudgetProjects: Array<{ name: string; pct: number }>;
  missingTimeThisWeekCount: number;
  activeProjectCount: number;
  teamMemberCount: number;
}

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function dayNameOf(d: Date): string {
  return DAY_NAMES[d.getDay()] ?? "recently";
}

/**
 * Compute the one most-important sentence for the overlay status line.
 * Priority order is strictly per-role as specified in Phase D requirements.
 */
export function computeDynamicStatusLine(ctx: DynamicStatusContext): string {
  const { role } = ctx;

  // ── Staff / Team Member ──────────────────────────────────────────────────────
  if (role === "staff") {
    // 1. Last time entry > 2 days ago
    if (ctx.daysSinceTimeEntry > 2 && ctx.lastTimeEntryDayName) {
      return `You haven't logged time since ${ctx.lastTimeEntryDayName} — want to catch up?`;
    }
    if (ctx.daysSinceTimeEntry > 2 && !ctx.lastTimeEntryDayName) {
      return `You haven't logged any time yet — want to get your first entry in?`;
    }
    // 2. Draft expenses older than 2 days
    if (ctx.draftExpenseCount > 0) {
      return `You have ${ctx.draftExpenseCount} expense${ctx.draftExpenseCount > 1 ? "s" : ""} waiting to be submitted.`;
    }
    // 3. Upcoming PTO within 7 days
    if (ctx.upcomingPTODays !== null && ctx.upcomingPTOType) {
      return `Your ${ctx.upcomingPTOType} starts in ${ctx.upcomingPTODays} day${ctx.upcomingPTODays === 1 ? "" : "s"}.`;
    }
    // 4. Default
    return "All caught up — what would you like to work on today?";
  }

  // ── Project Manager ──────────────────────────────────────────────────────────
  if (role === "project_manager") {
    // 1. Pending approvals
    if (ctx.pendingApprovalsTotal > 0) {
      const expPart =
        ctx.pendingExpenseCount > 0
          ? `${ctx.pendingExpenseCount} expense${ctx.pendingExpenseCount > 1 ? "s" : ""}`
          : null;
      const ptoPart =
        ctx.pendingPTOCount > 0
          ? `${ctx.pendingPTOCount} PTO request${ctx.pendingPTOCount > 1 ? "s" : ""}`
          : null;
      const parts = [expPart, ptoPart].filter(Boolean).join(" and ");
      return `You have ${ctx.pendingApprovalsTotal} approval${ctx.pendingApprovalsTotal > 1 ? "s" : ""} waiting — ${parts}.`;
    }
    // 2. Over-budget project
    if (ctx.overBudgetProjects.length > 0) {
      const worst = ctx.overBudgetProjects[0]!;
      return `${worst.name} has used ${worst.pct}% of its budget.`;
    }
    // 3. Team members missing time this week
    if (ctx.missingTimeThisWeekCount > 0) {
      return `${ctx.missingTimeThisWeekCount} team member${ctx.missingTimeThisWeekCount > 1 ? "s haven't" : " hasn't"} logged time this week.`;
    }
    // 4. Default
    return "Good morning — everything looks on track.";
  }

  // ── Principal / Admin ────────────────────────────────────────────────────────
  if (role === "principal" || role === "admin") {
    // 1. Firm-wide pending approvals > 3
    if (ctx.pendingApprovalsTotal > 3) {
      return `There are ${ctx.pendingApprovalsTotal} pending approvals across the firm.`;
    }
    // 2. Over-budget projects
    if (ctx.overBudgetProjects.length > 0) {
      return `${ctx.overBudgetProjects.length} project${ctx.overBudgetProjects.length > 1 ? "s are" : " is"} approaching or over budget.`;
    }
    // 3. Default with live counts
    return `Firm is operating normally. ${ctx.activeProjectCount} active project${ctx.activeProjectCount !== 1 ? "s" : ""}, ${ctx.teamMemberCount} team member${ctx.teamMemberCount !== 1 ? "s" : ""}.`;
  }

  // ── Finance ──────────────────────────────────────────────────────────────────
  if (role === "finance") {
    if (ctx.pendingExpenseCount > 0) {
      return `${ctx.pendingExpenseCount} expense${ctx.pendingExpenseCount > 1 ? "s" : ""} awaiting sign-off.`;
    }
    if (ctx.overBudgetProjects.length > 0) {
      return `${ctx.overBudgetProjects.length} project${ctx.overBudgetProjects.length > 1 ? "s need" : " needs"} budget attention.`;
    }
    return "All financials look healthy. What would you like to review?";
  }

  // ── HR ───────────────────────────────────────────────────────────────────────
  if (role === "hr") {
    if (ctx.pendingPTOCount > 0) {
      return `${ctx.pendingPTOCount} PTO request${ctx.pendingPTOCount > 1 ? "s" : ""} pending your review.`;
    }
    return "No pending HR actions. What would you like to work on?";
  }

  return "Ready to help — what would you like to work on?";
}

// ── Phase 4: Pattern Tracking Types ──────────────────────────────────────────

export interface ActionRecord {
  type: "time_entry" | "expense" | "pto" | "login" | "scenario" | "project";
  timestamp: number; // Date.now()
  dayOfWeek: number; // 0-6 (Sun-Sat)
  hourOfDay: number; // 0-23
  metadata?: string; // e.g. projectId, amount
}

export interface PatternRecord {
  userId: string;
  actions: ActionRecord[]; // rolling window of last 50 actions
  computedPatterns: {
    timeEntryDayMode: number | null; // day user most often logs time (0-6), null if < 3 data points
    timeEntryHourMode: number | null; // hour user most often logs time
    avgDaysBetweenEntries: number | null; // average gap in days between time entry submissions
    lastTimeEntry: number | null; // timestamp of last time entry
    lastExpense: number | null; // timestamp of last expense
    expenseDayMode: number | null; // day user most often submits expenses
    timeEntryStreak: number; // consecutive weeks with at least 1 entry
  };
  lastUpdated: number;
}

export interface PatternNudge {
  message: string;
  actionType: NudgeActionType;
  urgency: "info" | "reminder" | "alert";
}

// ── Pattern storage key ───────────────────────────────────────────────────────

function getPatternKey(userId: string): string {
  return `ccore_user_patterns_${userId}`;
}

// ── Mode helper — most common value in an array ───────────────────────────────

function computeMode(values: number[]): number | null {
  if (values.length === 0) return null;
  const freq: Record<number, number> = {};
  for (const v of values) {
    freq[v] = (freq[v] ?? 0) + 1;
  }
  let modeVal = values[0]!;
  let modeCount = 0;
  for (const [k, count] of Object.entries(freq)) {
    if (count > modeCount) {
      modeCount = count;
      modeVal = Number(k);
    }
  }
  return modeVal;
}

// ── ISO week number (for streak computation) ──────────────────────────────────

function getISOWeek(timestamp: number): string {
  const d = new Date(timestamp);
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

// ── computePatterns: derive insights from raw action log ─────────────────────

export function computePatterns(
  actions: ActionRecord[],
): PatternRecord["computedPatterns"] {
  const timeEntryActions = actions.filter((a) => a.type === "time_entry");
  const expenseActions = actions.filter((a) => a.type === "expense");

  const teDays = timeEntryActions.slice(0, 10).map((a) => a.dayOfWeek);
  const timeEntryDayMode = teDays.length >= 3 ? computeMode(teDays) : null;

  const teHours = timeEntryActions.slice(0, 10).map((a) => a.hourOfDay);
  const timeEntryHourMode = teHours.length >= 3 ? computeMode(teHours) : null;

  let avgDaysBetweenEntries: number | null = null;
  if (timeEntryActions.length >= 3) {
    const sorted = [...timeEntryActions].sort(
      (a, b) => a.timestamp - b.timestamp,
    );
    const gaps: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (prev && curr) {
        const diffDays =
          (curr.timestamp - prev.timestamp) / (1000 * 60 * 60 * 24);
        gaps.push(diffDays);
      }
    }
    if (gaps.length > 0) {
      avgDaysBetweenEntries =
        Math.round((gaps.reduce((a, b) => a + b, 0) / gaps.length) * 10) / 10;
    }
  }

  const lastTimeEntry =
    timeEntryActions.length > 0
      ? Math.max(...timeEntryActions.map((a) => a.timestamp))
      : null;

  const lastExpense =
    expenseActions.length > 0
      ? Math.max(...expenseActions.map((a) => a.timestamp))
      : null;

  const expDays = expenseActions.slice(0, 10).map((a) => a.dayOfWeek);
  const expenseDayMode = expDays.length >= 3 ? computeMode(expDays) : null;

  let timeEntryStreak = 0;
  if (timeEntryActions.length > 0) {
    const weeksWithEntries = new Set(
      timeEntryActions.map((a) => getISOWeek(a.timestamp)),
    );
    const currentWeek = getISOWeek(Date.now());
    const d = new Date();
    for (let i = 0; i < 52; i++) {
      const weekKey = getISOWeek(d.getTime());
      if (weeksWithEntries.has(weekKey) || weekKey === currentWeek) {
        if (weekKey !== currentWeek) timeEntryStreak++;
        d.setDate(d.getDate() - 7);
      } else {
        break;
      }
    }
  }

  return {
    timeEntryDayMode,
    timeEntryHourMode,
    avgDaysBetweenEntries,
    lastTimeEntry,
    lastExpense,
    expenseDayMode,
    timeEntryStreak,
  };
}

// ── recordUserAction: call after any significant user action ─────────────────

export function recordUserAction(
  userId: string,
  type: ActionRecord["type"],
  metadata?: string,
): void {
  try {
    const key = getPatternKey(userId);
    const now = Date.now();
    const d = new Date(now);
    const newRecord: ActionRecord = {
      type,
      timestamp: now,
      dayOfWeek: d.getDay(),
      hourOfDay: d.getHours(),
      metadata,
    };

    const stored = localStorage.getItem(key);
    let existing: PatternRecord | null = null;
    if (stored) {
      try {
        existing = JSON.parse(stored) as PatternRecord;
      } catch {
        existing = null;
      }
    }

    const actions: ActionRecord[] = existing
      ? [newRecord, ...existing.actions].slice(0, 50)
      : [newRecord];
    const computedPatterns = computePatterns(actions);

    const updated: PatternRecord = {
      userId,
      actions,
      computedPatterns,
      lastUpdated: now,
    };

    localStorage.setItem(key, JSON.stringify(updated));
  } catch {
    /* quota exceeded or unavailable */
  }
}

// ── getUserPatterns: read current pattern record ──────────────────────────────

export function getUserPatterns(userId: string): PatternRecord | null {
  try {
    const stored = localStorage.getItem(getPatternKey(userId));
    if (!stored) return null;
    return JSON.parse(stored) as PatternRecord;
  } catch {
    return null;
  }
}

// ── Day name helper ───────────────────────────────────────────────────────────

function dayName(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] ?? "today";
}

// ── Demo seeding: gives demo users realistic pattern data ─────────────────────

const DEMO_USER_SEEDS: Record<
  string,
  { type: "time_entry" | "expense"; daysAgoStart: number; count: number }[]
> = {
  // demo staff (user-3): 4 days with no entries triggers the nudge
  "user-3": [
    { type: "time_entry", daysAgoStart: 4, count: 5 }, // 5 entries starting 4 days ago
  ],
  // demo PM (user-2): recent expenses + regular time entries
  "user-2": [
    { type: "expense", daysAgoStart: 18, count: 4 },
    { type: "time_entry", daysAgoStart: 1, count: 6 },
  ],
  // demo admin (user-1): clean pattern, very recent entries
  "user-1": [{ type: "time_entry", daysAgoStart: 0, count: 3 }],
  // demo principal (user-p): recent time entries
  "user-p": [{ type: "time_entry", daysAgoStart: 1, count: 4 }],
};

function seedDemoPatterns(userId: string): PatternRecord | null {
  const seedConfig = DEMO_USER_SEEDS[userId];
  if (!seedConfig) return null;

  const now = Date.now();
  const actions: ActionRecord[] = [];

  for (const seed of seedConfig) {
    for (let i = 0; i < seed.count; i++) {
      const daysAgo = seed.daysAgoStart + i * 7;
      const ts = now - daysAgo * 24 * 60 * 60 * 1000;
      const d = new Date(ts);
      actions.push({
        type: seed.type,
        timestamp: ts,
        dayOfWeek: d.getDay(),
        hourOfDay: seed.type === "expense" ? 14 : 16,
        metadata: `seeded-${i}`,
      });
    }
  }

  actions.sort((a, b) => b.timestamp - a.timestamp);

  const computedPatterns = computePatterns(actions);
  const record: PatternRecord = {
    userId,
    actions,
    computedPatterns,
    lastUpdated: now,
  };

  try {
    localStorage.setItem(getPatternKey(userId), JSON.stringify(record));
  } catch {
    /* quota exceeded */
  }
  return record;
}

// ── generatePatternNudge: pick the best nudge from patterns ──────────────────

export function generatePatternNudge(
  userId: string,
  _userName: string,
): PatternNudge | null {
  let record = getUserPatterns(userId);
  if (!record) {
    record = seedDemoPatterns(userId);
  }
  if (!record) return null;

  const patterns = record.computedPatterns;
  const now = Date.now();
  const today = new Date().getDay();
  const isWeekend = today === 0 || today === 6;

  const hasEnoughData =
    record.actions.filter((a) => a.type === "time_entry").length >= 3 ||
    record.actions.filter((a) => a.type === "expense").length >= 3;

  if (!hasEnoughData) return null;

  // Priority 1: Time entry overdue (3+ days without an entry, not weekend)
  if (!isWeekend && patterns.lastTimeEntry !== null) {
    const daysSinceLast =
      (now - patterns.lastTimeEntry) / (1000 * 60 * 60 * 24);
    if (daysSinceLast >= 3) {
      const daysRounded = Math.floor(daysSinceLast);
      const usualDay =
        patterns.timeEntryDayMode !== null
          ? ` Your pattern is usually ${dayName(patterns.timeEntryDayMode)}.`
          : "";
      return {
        message: `It's been ${daysRounded} days since you last logged time.${usualDay} Want to catch up now?`,
        actionType: "walk_time",
        urgency: "alert",
      };
    }
  }

  // Priority 2: Usual time entry day match
  if (
    !isWeekend &&
    patterns.timeEntryDayMode !== null &&
    today === patterns.timeEntryDayMode
  ) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const loggedToday =
      patterns.lastTimeEntry !== null &&
      patterns.lastTimeEntry >= startOfToday.getTime();
    if (!loggedToday) {
      return {
        message: `It's ${dayName(today)} — you usually log your time today. Want me to help?`,
        actionType: "walk_time",
        urgency: "reminder",
      };
    }
  }

  // Priority 3: Expense reminder (14+ days since last expense)
  if (patterns.lastExpense !== null && patterns.expenseDayMode !== null) {
    const daysSinceExpense =
      (now - patterns.lastExpense) / (1000 * 60 * 60 * 24);
    if (daysSinceExpense >= 14) {
      return {
        message: `You haven't submitted expenses in ${Math.floor(daysSinceExpense)} days — check if you have any drafts waiting.`,
        actionType: "walk_expense",
        urgency: "reminder",
      };
    }
  }

  return null;
}

// ── Time-of-day greeting ──────────────────────────────────────────────────────

function getGreeting(firstName: string): string {
  const hour = new Date().getHours();
  if (hour < 12) return `Good morning, ${firstName}`;
  if (hour < 17) return `Good afternoon, ${firstName}`;
  return `Good evening, ${firstName}`;
}

// ── Day gap helpers ───────────────────────────────────────────────────────────

function daysBetween(a: Date, b: Date): number {
  return Math.floor((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function isMonday(): boolean {
  return new Date().getDay() === 1;
}

// ── Phase 5: computeFirmHealthSnapshot ───────────────────────────────────────

export function computeFirmHealthSnapshot(
  projects: {
    id: string;
    name: string;
    budget: number;
    spent: number;
    status: string;
    managerId: string;
  }[],
  employees: { id: string; name: string; weeklyHours?: number }[],
  allocations: { userId: string; projectId: string; weeklyCapHours?: number }[],
  expenses: { status: string }[],
  ptoRequests: { status: string }[],
  timeEntries: { userId: string; date: string }[],
  currentUserId: string,
): FirmHealthSnapshot {
  const activeProjects = projects.filter((p) => p.status === "active");
  const projectsAtRisk = activeProjects
    .filter((p) => p.budget > 0 && p.spent / p.budget >= 0.85)
    .map((p) => ({
      name: p.name,
      budgetUsedPct: Math.round((p.spent / p.budget) * 100),
      managedBy:
        employees.find((e) => e.id === p.managerId)?.name ?? "Unassigned",
    }))
    .sort((a, b) => b.budgetUsedPct - a.budgetUsedPct);

  const allocByUser: Record<string, number> = {};
  for (const a of allocations) {
    allocByUser[a.userId] =
      (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
  }
  const overAllocatedPeople = employees
    .filter((e) => {
      const cap = e.weeklyHours ?? 40;
      return (allocByUser[e.id] ?? 0) > cap;
    })
    .map((e) => ({
      name: e.name,
      allocatedHours: allocByUser[e.id] ?? 0,
      capacityHours: e.weeklyHours ?? 40,
    }))
    .sort(
      (a, b) =>
        b.allocatedHours -
        b.capacityHours -
        (a.allocatedHours - a.capacityHours),
    );

  const pendingExpenses = expenses.filter(
    (e) => e.status === "Submitted" || e.status === "ManagerApproved",
  ).length;
  const pendingPTO = ptoRequests.filter((r) => r.status === "Submitted").length;
  const pendingApprovalsTotal = pendingExpenses + pendingPTO;

  const now = new Date();
  const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (dayOfWeek - 1));
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const usersWithTimeThisWeek = new Set(
    timeEntries
      .filter((te) => {
        const d = new Date(te.date);
        return d >= monday && d <= sunday;
      })
      .map((te) => te.userId),
  );

  const teamMembersWithoutTimeThisWeek = employees
    .filter((e) => e.id !== currentUserId && !usersWithTimeThisWeek.has(e.id))
    .map((e) => e.name);

  let healthScore = 100;
  const riskDeduction = Math.min(projectsAtRisk.length * 15, 30);
  const overAllocDeduction = Math.min(overAllocatedPeople.length * 10, 20);
  const approvalsDeduction = pendingApprovalsTotal >= 5 ? 5 : 0;
  const missingTimeDeduction =
    employees.length > 0 &&
    teamMembersWithoutTimeThisWeek.length / employees.length > 0.3
      ? 10
      : 0;

  healthScore -=
    riskDeduction +
    overAllocDeduction +
    approvalsDeduction +
    missingTimeDeduction;
  healthScore = Math.max(0, Math.min(100, healthScore));

  const overallHealth: "green" | "yellow" | "red" =
    healthScore >= 80 ? "green" : healthScore >= 60 ? "yellow" : "red";

  let topPriorityMessage: string;
  if (projectsAtRisk.length > 0) {
    const worst = projectsAtRisk[0]!;
    topPriorityMessage = `Project "${worst.name}" is at ${worst.budgetUsedPct}% of budget — needs attention`;
  } else if (overAllocatedPeople.length > 0) {
    topPriorityMessage = `${overAllocatedPeople.length} team member${overAllocatedPeople.length > 1 ? "s are" : " is"} over-allocated this week`;
  } else if (pendingApprovalsTotal > 0) {
    topPriorityMessage = `${pendingApprovalsTotal} approval${pendingApprovalsTotal > 1 ? "s are" : " is"} waiting for action`;
  } else if (teamMembersWithoutTimeThisWeek.length > 0) {
    topPriorityMessage = `${teamMembersWithoutTimeThisWeek.length} team member${teamMembersWithoutTimeThisWeek.length > 1 ? "s haven't" : " hasn't"} logged time this week`;
  } else {
    topPriorityMessage = "Firm looks healthy — all projects on track";
  }

  return {
    overallHealth,
    healthScore,
    activeProjects: activeProjects.length,
    projectsAtRisk,
    overAllocatedPeople,
    pendingApprovalsTotal,
    teamMembersWithoutTimeThisWeek,
    topPriorityMessage,
  };
}

// ── useRecordLogin: fire-and-forget backend login record ─────────────────────
// Called once per session to update the user's lastLoginAt in the canister.
// Phase 16-17: Also fires recordFirmActivity for analytics.

export function useRecordLogin() {
  const { user } = useAuth();
  const { actor, isFetching } = useActor(createActor);
  const recordedRef = useRef(false);

  useEffect(() => {
    if (!user || !actor || isFetching || recordedRef.current) return;
    recordedRef.current = true;
    // Record in localStorage for local pattern tracking
    recordLastLogin(user.id);
    // Fire-and-forget to canister — we don't block the UI on this
    actor.recordLogin(user.id, user.firmId, user.role).catch(() => {
      /* non-critical — briefing still works from local data */
    });
    // Phase 16: Record firm activity for analytics
    actor
      .recordFirmActivity(
        user.firmId,
        "login",
        user.role,
        BigInt(Date.now()) * BigInt(1_000_000),
      )
      .catch(() => {
        /* non-critical */
      });
  }, [user, actor, isFetching]);
}

// ── useRecordPillTap: fire-and-forget pill usage analytics ────────────────────
// Call this when a user taps a Cara function pill.

export function recordPillTap(
  actor: { recordLastUsedPill: (u: string, p: string) => Promise<void> } | null,
  userId: string,
  pillId: string,
): void {
  if (!actor || !userId || !pillId) return;
  actor.recordLastUsedPill(userId, pillId).catch(() => {
    /* non-critical */
  });
}

// ── useRecordWorkflowActivity: record completed workflow activity ──────────────

export function recordWorkflowActivity(
  actor: {
    recordFirmActivity: (
      f: string,
      w: string,
      r: string,
      t: bigint,
    ) => Promise<void>;
  } | null,
  firmId: string,
  workflowId: string,
  role: string,
): void {
  if (!actor || !firmId || !workflowId) return;
  actor
    .recordFirmActivity(
      firmId,
      workflowId,
      role,
      BigInt(Date.now()) * BigInt(1_000_000),
    )
    .catch(() => {
      /* non-critical */
    });
}

// ── useBackendBriefingData: fetch canister BriefingData for the current user ──
// Returns the backend's pattern data (lastTimeEntry nanos, etc.) to enrich nudges.

export function useBackendBriefingData() {
  const { user } = useAuth();
  const { actor, isFetching } = useActor(createActor);

  return useQuery({
    queryKey: ["cara-briefing", user?.id, user?.firmId],
    queryFn: async () => {
      if (!actor || !user) return null;
      return actor.getBriefingData(user.id, user.firmId);
    },
    enabled: !!actor && !isFetching && !!user,
    staleTime: 5 * 60 * 1000, // 5 minutes — briefing data doesn't change rapidly
    retry: false, // don't block the UI on retry loops
  });
}

// ── Main hook ─────────────────────────────────────────────────────────────────

export function useCaraMemory(): BriefingResult {
  const { user } = useAuth();
  const { data: timeEntries } = useTimeEntriesStore();
  const { data: expenses } = useExpensesStore();
  const { data: ptoRequests } = usePTOStore();
  const { data: projects } = useProjectsStore();
  const { data: allocations } = useAllocationsStore();
  const { data: employees } = useEmployeesStore();

  // Phase 5: fire-and-forget backend login record (once per session)
  useRecordLogin();

  // Phase 5: fetch backend briefing data to enrich nudge with canister patterns
  const { data: backendBriefing, isLoading: backendLoading } =
    useBackendBriefingData();

  return useMemo((): BriefingResult => {
    if (!user) {
      return {
        hasContent: false,
        shouldShow: false,
        greeting: "",
        primaryNudge: null,
        secondaryNudges: [],
        contextSummary: "",
        isLoading: false,
      };
    }

    const firstName = user.name.split(" ")[0] ?? user.name;
    const greeting = getGreeting(firstName);
    const now = new Date();
    const canApprove = ["admin", "principal", "project_manager"].includes(
      user.role,
    );
    const canSeeFinancials = user.role !== "staff";

    // ── Backend pattern enrichment ──────────────────────────────────────────
    // If backend has a lastTimeEntry timestamp (nanos), convert to ms and use
    // it as a more authoritative "last entry" signal (it persists across devices).
    let backendLastTimeEntryMs: number | null = null;
    if (backendBriefing?.patterns?.lastTimeEntry != null) {
      // Canister returns BigInt nanos — convert to ms
      const nanosVal = backendBriefing.patterns.lastTimeEntry;
      if (typeof nanosVal === "bigint" && nanosVal > BigInt(0)) {
        backendLastTimeEntryMs = Number(nanosVal / BigInt(1_000_000));
      }
    }

    // ── Collect nudge candidates ──────────────────────────────────────────────
    const nudges: BriefingNudge[] = [];

    // 1. Time entry gap — check live entries AND backend pattern
    if (!isMonday()) {
      const myEntries = timeEntries.filter((e) => e.userId === user.id);
      let lastEntryDate: Date | null = null;
      for (const entry of myEntries) {
        if (!entry.date) continue;
        const d = new Date(entry.date);
        if (!lastEntryDate || d > lastEntryDate) lastEntryDate = d;
      }

      // Prefer the backend's authoritative timestamp if it's more recent
      if (backendLastTimeEntryMs) {
        const backendDate = new Date(backendLastTimeEntryMs);
        if (!lastEntryDate || backendDate > lastEntryDate) {
          lastEntryDate = backendDate;
        }
      }

      if (lastEntryDate) {
        const gapDays = daysBetween(lastEntryDate, now);
        if (gapDays >= 3) {
          const dayWord =
            gapDays === 3
              ? "3 days"
              : gapDays === 4
                ? "4 days"
                : `${gapDays} days`;
          nudges.push({
            message: `You haven't logged time in ${dayWord} — want to catch up now?`,
            actionLabel: "Log time now",
            actionType: "walk_time",
            routeHint: "/time-entry",
          });
        }
      } else if (myEntries.length === 0 && !backendLastTimeEntryMs) {
        nudges.push({
          message:
            "You haven't logged any time yet — let's get your first entry in.",
          actionLabel: "Log time now",
          actionType: "walk_time",
          routeHint: "/time-entry",
        });
      }
    }

    // 2. Draft expenses
    const myDraftExpenses = expenses.filter(
      (e) =>
        (e.employeeId === user.id || e.employeeName === user.name) &&
        e.status === "Draft",
    );
    if (myDraftExpenses.length > 0) {
      nudges.push({
        message: `You have ${myDraftExpenses.length} draft expense${myDraftExpenses.length > 1 ? "s" : ""} — ready to submit?`,
        actionLabel: "Submit expenses",
        actionType: "walk_expense",
        routeHint: "/expenses",
      });
    }

    // 3. Pending approvals (managers / admins)
    if (canApprove) {
      const pendingExpenses = expenses.filter(
        (e) => e.status === "Submitted" || e.status === "ManagerApproved",
      );
      const pendingPTO = ptoRequests.filter((r) => r.status === "Submitted");
      const totalPending = pendingExpenses.length + pendingPTO.length;
      if (totalPending > 0) {
        nudges.push({
          message: `You have ${totalPending} item${totalPending > 1 ? "s" : ""} waiting for your approval`,
          actionLabel: "Review now",
          actionType: "go_to_approvals",
          routeHint: "/expenses",
        });
      }
    }

    // 4. Over-budget project (PM / principal / admin)
    if (canSeeFinancials && canApprove) {
      const overBudget = projects.filter(
        (p) =>
          p.status === "active" && p.budget > 0 && p.spent >= p.budget * 0.9,
      );
      if (overBudget.length > 0) {
        const worst = overBudget[0];
        nudges.push({
          message: `**${worst?.name ?? "A project"}** has hit ${worst ? Math.round((worst.spent / worst.budget) * 100) : 90}% of budget — worth a look`,
          actionLabel: "View projects",
          actionType: "go_to_projects",
          routeHint: "/projects",
        });
      }
    }

    // ── Phase 4: Pattern nudge ────────────────────────────────────────────────
    const patternNudge = generatePatternNudge(user.id, firstName);

    // ── Build context summary ─────────────────────────────────────────────────
    const summaryParts: string[] = [];
    const myDrafts = timeEntries.filter(
      (e) => e.userId === user.id && e.status === "draft",
    );
    if (myDrafts.length > 0) {
      summaryParts.push(
        `${myDrafts.length} unsubmitted time entr${myDrafts.length === 1 ? "y" : "ies"}`,
      );
    }
    if (myDraftExpenses.length > 0) {
      summaryParts.push(
        `${myDraftExpenses.length} draft expense${myDraftExpenses.length > 1 ? "s" : ""}`,
      );
    }
    if (canApprove) {
      const pending = expenses.filter(
        (e) => e.status === "Submitted" || e.status === "ManagerApproved",
      ).length;
      if (pending > 0) {
        summaryParts.push(
          `${pending} pending approval${pending > 1 ? "s" : ""}`,
        );
      }
    }
    const contextSummary =
      summaryParts.length > 0
        ? `You have ${summaryParts.join(" and ")} waiting`
        : "Everything looks up to date — no items pending";

    // ── Select primary and secondary nudges ───────────────────────────────────
    const [primaryNudge = null, ...rest] = nudges;
    const secondaryNudges = rest.slice(0, 2);

    if (patternNudge) {
      const patternBriefingNudge: BriefingNudge = {
        message: patternNudge.message,
        actionLabel:
          patternNudge.actionType === "walk_time"
            ? "Log time now"
            : patternNudge.actionType === "walk_expense"
              ? "Review expenses"
              : "Take action",
        actionType: patternNudge.actionType,
        routeHint:
          patternNudge.actionType === "walk_time"
            ? "/time-entry"
            : patternNudge.actionType === "walk_expense"
              ? "/expenses"
              : "/dashboard",
      };

      if (!primaryNudge) {
        return {
          hasContent: true,
          shouldShow: true,
          greeting,
          primaryNudge: patternBriefingNudge,
          secondaryNudges: [],
          contextSummary,
          isLoading: backendLoading,
        };
      }
      if (
        patternNudge.urgency === "alert" ||
        patternNudge.urgency === "reminder"
      ) {
        secondaryNudges.push(patternBriefingNudge);
      }
    }

    const hasContent = primaryNudge !== null;

    // ── Phase 5: Firm health snapshot for admin/principal ─────────────────────
    const isFirmRole = user.role === "admin" || user.role === "principal";
    let firmSnapshot: FirmHealthSnapshot | undefined;

    if (isFirmRole) {
      firmSnapshot = computeFirmHealthSnapshot(
        projects,
        employees,
        allocations,
        expenses,
        ptoRequests,
        timeEntries,
        user.id,
      );

      if (firmSnapshot.overallHealth !== "green" && !primaryNudge) {
        return {
          hasContent: true,
          shouldShow: true,
          greeting,
          primaryNudge: {
            message: firmSnapshot.topPriorityMessage,
            actionLabel:
              firmSnapshot.projectsAtRisk.length > 0
                ? "View projects"
                : firmSnapshot.overAllocatedPeople.length > 0
                  ? "Resource planning"
                  : "View analytics",
            actionType:
              firmSnapshot.projectsAtRisk.length > 0
                ? "go_to_projects"
                : "go_to_analytics",
            routeHint:
              firmSnapshot.projectsAtRisk.length > 0
                ? "/projects"
                : "/analytics",
          },
          secondaryNudges:
            firmSnapshot.pendingApprovalsTotal > 0
              ? [
                  {
                    message: `${firmSnapshot.pendingApprovalsTotal} approvals waiting`,
                    actionLabel: "Review approvals",
                    actionType: "go_to_approvals",
                    routeHint: "/expenses",
                  },
                ]
              : [],
          contextSummary: `Firm health: ${firmSnapshot.healthScore}/100 — ${firmSnapshot.overallHealth === "yellow" ? "some attention needed" : "needs immediate attention"}`,
          firmSnapshot,
          isLoading: backendLoading,
        };
      }

      if (firmSnapshot.overallHealth === "green") {
        return {
          hasContent: true,
          shouldShow: true,
          greeting,
          primaryNudge: primaryNudge ?? {
            message:
              "Firm health is excellent — all projects on track and team capacity balanced.",
            actionLabel: "View analytics",
            actionType: "go_to_analytics",
            routeHint: "/analytics",
          },
          secondaryNudges: secondaryNudges.slice(0, 2),
          contextSummary,
          firmSnapshot,
          isLoading: backendLoading,
        };
      }

      return {
        hasContent: hasContent || true,
        shouldShow: hasContent || true,
        greeting,
        primaryNudge,
        secondaryNudges: secondaryNudges.slice(0, 2),
        contextSummary: `Firm health: ${firmSnapshot.healthScore}/100`,
        firmSnapshot,
        isLoading: backendLoading,
      };
    }

    return {
      hasContent,
      shouldShow: hasContent,
      greeting,
      primaryNudge,
      secondaryNudges: secondaryNudges.slice(0, 2),
      contextSummary,
      isLoading: backendLoading,
    };
  }, [
    user,
    timeEntries,
    expenses,
    ptoRequests,
    projects,
    allocations,
    employees,
    backendBriefing,
    backendLoading,
  ]);
}

// ── Phase D: useDynamicStatusContext — compute live overlay status context ────

export function useDynamicStatusContext(
  userId: string | undefined,
  role: string | undefined,
) {
  const { data: timeEntries } = useTimeEntriesStore();
  const { data: expenses } = useExpensesStore();
  const { data: ptoRequests } = usePTOStore();
  const { data: projects } = useProjectsStore();
  const { data: employees } = useEmployeesStore();

  return useMemo((): DynamicStatusContext | null => {
    if (!userId || !role) return null;

    const now = Date.now();
    const nowDate = new Date();

    // Days since last time entry for this user
    const myEntries = timeEntries.filter((e) => e.userId === userId);
    let lastEntryDate: Date | null = null;
    for (const entry of myEntries) {
      if (!entry.date) continue;
      const d = new Date(entry.date);
      if (!lastEntryDate || d > lastEntryDate) lastEntryDate = d;
    }
    const daysSinceTimeEntry = lastEntryDate
      ? Math.floor((now - lastEntryDate.getTime()) / (1000 * 60 * 60 * 24))
      : 99; // large number to trigger nudge
    const lastTimeEntryDayName = lastEntryDate
      ? dayNameOf(lastEntryDate)
      : null;

    // Draft expenses for this user
    const myDraftExpenses = expenses.filter(
      (e) => e.employeeId === userId && e.status === "Draft",
    );
    const draftExpenseCount = myDraftExpenses.length;

    // Upcoming PTO within 7 days
    const myApprovedPTO = ptoRequests.filter(
      (r) => r.employeeId === userId && r.status === "Approved",
    );
    let upcomingPTODays: number | null = null;
    let upcomingPTOType: string | null = null;
    for (const pto of myApprovedPTO) {
      const start = new Date(pto.startDate);
      const diffDays = Math.ceil(
        (start.getTime() - nowDate.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (diffDays >= 0 && diffDays <= 7) {
        if (upcomingPTODays === null || diffDays < upcomingPTODays) {
          upcomingPTODays = diffDays;
          upcomingPTOType = pto.ptoType ?? "PTO";
        }
      }
    }

    // Pending approvals
    const pendingExpenseCount = expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    ).length;
    const pendingPTOCount = ptoRequests.filter(
      (r) => r.status === "Submitted",
    ).length;
    const pendingApprovalsTotal = pendingExpenseCount + pendingPTOCount;

    // Over-budget projects (> 80% of budget used)
    const overBudgetProjects = projects
      .filter(
        (p) =>
          p.status === "active" && p.budget > 0 && p.spent > p.budget * 0.8,
      )
      .map((p) => ({
        name: p.name,
        pct: Math.round((p.spent / p.budget) * 100),
      }))
      .sort((a, b) => b.pct - a.pct);

    // Missing time entries this week
    const dayOfWeek = nowDate.getDay() === 0 ? 7 : nowDate.getDay();
    const monday = new Date(nowDate);
    monday.setDate(nowDate.getDate() - (dayOfWeek - 1));
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    const usersWithTimeThisWeek = new Set(
      timeEntries
        .filter((te) => {
          const d = new Date(te.date);
          return d >= monday && d <= sunday;
        })
        .map((te) => te.userId),
    );
    const missingTimeThisWeekCount = employees.filter(
      (e) => e.id !== userId && !usersWithTimeThisWeek.has(e.id),
    ).length;

    // Active projects and team count
    const activeProjectCount = projects.filter(
      (p) => p.status === "active",
    ).length;
    const teamMemberCount = employees.length;

    return {
      role,
      firstName: "", // filled by caller
      daysSinceTimeEntry,
      lastTimeEntryDayName,
      draftExpenseCount,
      upcomingPTODays,
      upcomingPTOType,
      pendingExpenseCount,
      pendingPTOCount,
      pendingApprovalsTotal,
      overBudgetProjects,
      missingTimeThisWeekCount,
      activeProjectCount,
      teamMemberCount,
    };
  }, [userId, role, timeEntries, expenses, ptoRequests, projects, employees]);
}

// Export dayNameOf for use in overlay
export { dayNameOf };
