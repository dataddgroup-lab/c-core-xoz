/**
 * stateDiffEngine.ts — Pure state diff simulation for Cara previews.
 *
 * Captures current state, simulates workflow results, computes a
 * plain-language diff, and generates actionable warnings — all without
 * writing to the backend.
 */

// ── Types ─────────────────────────────────────────────────────────────────────

export interface StateCapture {
  entityType: string;
  entityId: string;
  snapshot: Record<string, unknown>;
  timestamp: number;
}

export interface StateDiff {
  before: StateCapture | null; // null for creates
  after: StateCapture;
  changedFields: string[];
  addedFields: string[];
  warnings: string[];
  impactSummary: string;
  /** Formatted key-value pairs suitable for CaraStateDiffCard */
  beforeDisplay: Record<string, string>;
  afterDisplay: Record<string, string>;
}

export interface StoreSnapshot {
  projects: Array<{
    id: string;
    name: string;
    budget: number;
    spent: number;
    status: string;
    clientName?: string;
  }>;
  employees: Array<{
    id: string;
    name: string;
    department?: string;
    ptoBalance?: number;
    weeklyCapacityHours?: number;
  }>;
  timeEntries: Array<{
    id: string;
    userId: string;
    projectId: string;
    date: string;
    hours: number;
    billable: boolean;
  }>;
  expenses: Array<{
    id: string;
    employeeId: string;
    amount: number;
    category: string;
    status: string;
  }>;
  ptoRequests: Array<{
    id: string;
    employeeId: string;
    employeeName?: string;
    startDate: string;
    endDate: string;
    ptoType: string;
    status: string;
    days?: number;
  }>;
  allocations: Array<{
    id: string;
    userId: string;
    projectId: string;
    weeklyCapHours: number;
    startDate?: number;
    endDate?: number;
  }>;
  scenarios: Array<{ id: string; name: string; type?: string }>;
}

// ── captureState ──────────────────────────────────────────────────────────────

export function captureState(
  entityType: string,
  entityId: string | null,
  stores: StoreSnapshot,
): StateCapture {
  let snapshot: Record<string, unknown> = {};

  switch (entityType) {
    case "time_entry": {
      if (entityId) {
        const entry = stores.timeEntries.find((e) => e.id === entityId);
        if (entry) snapshot = { ...entry };
      } else {
        // Aggregate: total hours this week
        const now = Date.now();
        const weekAgo = now - 7 * 86_400_000;
        const weekHours = stores.timeEntries
          .filter((e) => new Date(e.date).getTime() > weekAgo)
          .reduce((s, e) => s + e.hours, 0);
        snapshot = { weeklyHours: weekHours };
      }
      break;
    }
    case "project": {
      if (entityId) {
        const proj = stores.projects.find((p) => p.id === entityId);
        if (proj) snapshot = { ...proj };
      }
      break;
    }
    case "pto_request": {
      if (entityId) {
        const req = stores.ptoRequests.find((r) => r.id === entityId);
        if (req) snapshot = { ...req };
      } else {
        // Employee aggregate
        snapshot = {
          pendingCount: stores.ptoRequests.filter(
            (r) => r.status === "Submitted",
          ).length,
        };
      }
      break;
    }
    case "expense": {
      if (entityId) {
        const exp = stores.expenses.find((e) => e.id === entityId);
        if (exp) snapshot = { ...exp };
      } else {
        const monthStart = new Date();
        monthStart.setDate(1);
        const monthApproved = stores.expenses
          .filter((e) => e.status === "Approved" && e.employeeId)
          .reduce((s, e) => s + e.amount, 0);
        snapshot = { monthlyApproved: monthApproved };
      }
      break;
    }
    case "allocation": {
      if (entityId) {
        const alloc = stores.allocations.find((a) => a.id === entityId);
        if (alloc) snapshot = { ...alloc };
      }
      break;
    }
    case "scenario": {
      snapshot = { count: stores.scenarios.length };
      break;
    }
    default:
      snapshot = {};
  }

  return {
    entityType,
    entityId: entityId ?? "aggregate",
    snapshot,
    timestamp: Date.now(),
  };
}

// ── simulateWorkflow ──────────────────────────────────────────────────────────

export function simulateWorkflow(
  workflowType: string,
  inputs: Record<string, string>,
  currentState: StateCapture | null,
  stores: StoreSnapshot,
): StateCapture {
  const base = currentState?.snapshot ?? {};

  switch (workflowType) {
    case "time_entry": {
      const hours = Number.parseFloat(inputs.hours ?? "0") || 0;
      const now = Date.now();
      const weekAgo = now - 7 * 86_400_000;
      const existingWeekHours = stores.timeEntries
        .filter(
          (e) =>
            e.userId === (inputs.userId ?? "") &&
            new Date(e.date).getTime() > weekAgo,
        )
        .reduce((s, e) => s + e.hours, 0);

      const afterWeekHours =
        ((currentState?.snapshot?.weeklyHours as number) ?? existingWeekHours) +
        hours;

      return {
        entityType: "time_entry",
        entityId: "new",
        snapshot: {
          ...base,
          project: inputs.projectName ?? inputs.projectId ?? "Unknown",
          hours,
          date: inputs.date ?? new Date().toISOString().split("T")[0],
          billable:
            inputs.billable !== "Non-Billable" ? "Billable" : "Non-Billable",
          activity: inputs.activity ?? "General",
          notes: inputs.notes ?? "",
          weeklyHours: afterWeekHours,
        },
        timestamp: Date.now(),
      };
    }

    case "pto_request": {
      const start = inputs.startDate ?? "";
      const end = inputs.endDate ?? inputs.startDate ?? "";
      const days =
        start && end
          ? Math.max(
              1,
              Math.round(
                (new Date(end).getTime() - new Date(start).getTime()) /
                  86_400_000,
              ) + 1,
            )
          : 1;
      const emp = stores.employees.find((e) => e.id === inputs.employeeId);
      const currentBalance = emp?.ptoBalance ?? 15;

      return {
        entityType: "pto_request",
        entityId: "new",
        snapshot: {
          ...base,
          type: inputs.ptoType ?? "Vacation",
          startDate: start,
          endDate: end,
          days,
          status: "Submitted",
          currentBalance,
          afterBalance: Math.max(0, currentBalance - days),
        },
        timestamp: Date.now(),
      };
    }

    case "pto_approve": {
      const req = stores.ptoRequests.find((r) => r.id === inputs.ptoId);
      const emp = req
        ? stores.employees.find((e) => e.id === req.employeeId)
        : null;
      const days = req?.days ?? 1;
      const currentBalance = emp?.ptoBalance ?? 15;

      return {
        entityType: "pto_request",
        entityId: inputs.ptoId ?? "unknown",
        snapshot: {
          ...base,
          employeeName: req?.employeeName ?? "Employee",
          type: req?.ptoType ?? "Vacation",
          startDate: req?.startDate ?? "",
          endDate: req?.endDate ?? "",
          days,
          previousStatus: req?.status ?? "Submitted",
          newStatus: inputs.action === "reject" ? "Rejected" : "Approved",
          ptoBalanceBefore: currentBalance,
          ptoBalanceAfter:
            inputs.action === "reject"
              ? currentBalance
              : Math.max(0, currentBalance - days),
        },
        timestamp: Date.now(),
      };
    }

    case "expense": {
      const amount = Number.parseFloat(inputs.amount ?? "0") || 0;
      const monthApproved =
        (currentState?.snapshot?.monthlyApproved as number) ?? 0;

      return {
        entityType: "expense",
        entityId: "new",
        snapshot: {
          ...base,
          amount,
          category: inputs.category ?? "Other",
          description: inputs.description ?? "",
          project: inputs.projectName ?? "",
          status: "Draft",
          monthlyApprovedBefore: monthApproved,
          monthlyApprovedAfter: monthApproved + amount,
        },
        timestamp: Date.now(),
      };
    }

    case "expense_approve": {
      const exp = stores.expenses.find((e) => e.id === inputs.expenseId);
      const monthApproved = stores.expenses
        .filter((e) => e.status === "Approved")
        .reduce((s, e) => s + e.amount, 0);

      return {
        entityType: "expense",
        entityId: inputs.expenseId ?? "unknown",
        snapshot: {
          ...base,
          employeeName: inputs.employeeName ?? "Employee",
          amount: exp?.amount ?? 0,
          category: exp?.category ?? "Other",
          previousStatus: exp?.status ?? "Submitted",
          newStatus: inputs.action === "reject" ? "Rejected" : "Approved",
          monthlyApprovedBefore: monthApproved,
          monthlyApprovedAfter:
            inputs.action !== "reject"
              ? monthApproved + (exp?.amount ?? 0)
              : monthApproved,
        },
        timestamp: Date.now(),
      };
    }

    case "resource_assignment": {
      const hoursPerWeek = Number.parseFloat(inputs.hoursPerWeek ?? "0") || 0;
      const emp = stores.employees.find((e) => e.id === inputs.employeeId);
      const currentAllocated = stores.allocations
        .filter((a) => a.userId === inputs.employeeId)
        .reduce((s, a) => s + a.weeklyCapHours, 0);
      const capacity = emp?.weeklyCapacityHours ?? 40;
      const newUtilization = Math.round(
        ((currentAllocated + hoursPerWeek) / capacity) * 100,
      );

      return {
        entityType: "allocation",
        entityId: "new",
        snapshot: {
          ...base,
          employee: inputs.employeeName ?? "Employee",
          project: inputs.projectName ?? "",
          hoursPerWeek,
          startDate: inputs.startDate ?? "",
          endDate: inputs.endDate ?? "",
          previousUtilization: Math.round((currentAllocated / capacity) * 100),
          newUtilization,
          capacity,
        },
        timestamp: Date.now(),
      };
    }

    case "project_creation": {
      return {
        entityType: "project",
        entityId: "new",
        snapshot: {
          ...base,
          name: inputs.projectName ?? "",
          client: inputs.clientName ?? "",
          budget: Number.parseFloat(inputs.budget ?? "0") || 0,
          startDate: inputs.startDate ?? "",
          endDate: inputs.endDate ?? "",
          status: "active",
          existingProjectCount: stores.projects.filter(
            (p) => p.status === "active",
          ).length,
        },
        timestamp: Date.now(),
      };
    }

    case "scenario_creation": {
      return {
        entityType: "scenario",
        entityId: "new",
        snapshot: {
          ...base,
          name: inputs.scenarioName ?? inputs.name ?? "New Scenario",
          type: inputs.type ?? inputs.scenarioType ?? "staffing",
          affectedProjects: inputs.affectedProjects ?? "",
          changeDescription: inputs.changeDescription ?? "",
          existingScenarioCount: stores.scenarios.length,
        },
        timestamp: Date.now(),
      };
    }

    default:
      return {
        entityType: workflowType,
        entityId: "simulated",
        snapshot: { ...base, ...inputs },
        timestamp: Date.now(),
      };
  }
}

// ── computeDiff ───────────────────────────────────────────────────────────────

export function computeDiff(
  before: StateCapture | null,
  after: StateCapture,
): StateDiff {
  const beforeSnap = before?.snapshot ?? {};
  const afterSnap = after.snapshot;

  const allKeys = new Set([
    ...Object.keys(beforeSnap),
    ...Object.keys(afterSnap),
  ]);
  const changedFields: string[] = [];
  const addedFields: string[] = [];

  for (const key of allKeys) {
    if (!(key in beforeSnap)) {
      addedFields.push(key);
    } else if (String(beforeSnap[key]) !== String(afterSnap[key])) {
      changedFields.push(key);
    }
  }

  const impactSummary = generateImpactSummary(before, after);
  const warnings = generateWarnings(
    {
      before,
      after,
      changedFields,
      addedFields,
      warnings: [],
      impactSummary,
      beforeDisplay: {},
      afterDisplay: {},
    },
    {},
  );

  // Build display-friendly key-value maps
  const beforeDisplay = before
    ? buildDisplayMap(before.entityType, beforeSnap)
    : {};
  const afterDisplay = buildDisplayMap(after.entityType, afterSnap);

  return {
    before,
    after,
    changedFields,
    addedFields,
    warnings,
    impactSummary,
    beforeDisplay,
    afterDisplay,
  };
}

// ── buildDisplayMap — human-readable key/value rendering ─────────────────────

function buildDisplayMap(
  entityType: string,
  snap: Record<string, unknown>,
): Record<string, string> {
  const _et = entityType; // used in switch below
  const fmt = (v: unknown): string => {
    if (v === null || v === undefined || v === "") return "\u2014";
    if (typeof v === "number") return String(v);
    return String(v);
  };

  switch (_et) {
    case "time_entry":
      return {
        ...(snap.project ? { Project: fmt(snap.project) } : {}),
        ...(snap.hours ? { Hours: `${snap.hours}h` } : {}),
        ...(snap.date ? { Date: fmt(snap.date) } : {}),
        ...(snap.billable !== undefined
          ? { Billable: fmt(snap.billable) }
          : {}),
        ...(snap.activity ? { Activity: fmt(snap.activity) } : {}),
        ...(snap.notes ? { Notes: fmt(snap.notes) } : {}),
        ...(snap.weeklyHours !== undefined
          ? { "Week total": `${snap.weeklyHours}h` }
          : {}),
      };

    case "pto_request":
      return {
        ...(snap.type ? { Type: fmt(snap.type) } : {}),
        ...(snap.startDate ? { From: fmt(snap.startDate) } : {}),
        ...(snap.endDate ? { To: fmt(snap.endDate) } : {}),
        ...(snap.days !== undefined ? { Days: fmt(snap.days) } : {}),
        ...(snap.status ? { Status: fmt(snap.status) } : {}),
        ...(snap.ptoBalanceBefore !== undefined
          ? { "Balance before": `${snap.ptoBalanceBefore}d` }
          : {}),
        ...(snap.afterBalance !== undefined
          ? { "Balance after": `${snap.afterBalance}d` }
          : {}),
        ...(snap.ptoBalanceAfter !== undefined
          ? { "Balance after": `${snap.ptoBalanceAfter}d` }
          : {}),
        ...(snap.employeeName ? { Employee: fmt(snap.employeeName) } : {}),
        ...(snap.newStatus ? { "New status": fmt(snap.newStatus) } : {}),
      };

    case "expense":
      return {
        ...(snap.amount !== undefined
          ? { Amount: `$${Number(snap.amount).toLocaleString()}` }
          : {}),
        ...(snap.category ? { Category: fmt(snap.category) } : {}),
        ...(snap.description ? { Description: fmt(snap.description) } : {}),
        ...(snap.project ? { Project: fmt(snap.project) } : {}),
        ...(snap.status ? { Status: fmt(snap.status) } : {}),
        ...(snap.employeeName ? { Employee: fmt(snap.employeeName) } : {}),
        ...(snap.newStatus ? { "New status": fmt(snap.newStatus) } : {}),
        ...(snap.monthlyApprovedBefore !== undefined
          ? {
              "Monthly approved": `$${Number(snap.monthlyApprovedBefore).toLocaleString()} → $${Number(snap.monthlyApprovedAfter ?? snap.monthlyApprovedBefore).toLocaleString()}`,
            }
          : {}),
      };

    case "allocation":
      return {
        ...(snap.employee ? { Employee: fmt(snap.employee) } : {}),
        ...(snap.project ? { Project: fmt(snap.project) } : {}),
        ...(snap.hoursPerWeek !== undefined
          ? { "Hours/week": `${snap.hoursPerWeek}h` }
          : {}),
        ...(snap.startDate ? { From: fmt(snap.startDate) } : {}),
        ...(snap.endDate ? { To: fmt(snap.endDate) } : {}),
        ...(snap.newUtilization !== undefined
          ? {
              Utilization: `${snap.previousUtilization}% → ${snap.newUtilization}%`,
            }
          : {}),
      };

    case "project":
      return {
        ...(snap.name ? { Name: fmt(snap.name) } : {}),
        ...(snap.client ? { Client: fmt(snap.client) } : {}),
        ...(snap.budget !== undefined
          ? { Budget: `$${Number(snap.budget).toLocaleString()}` }
          : {}),
        ...(snap.startDate ? { "Start date": fmt(snap.startDate) } : {}),
        ...(snap.endDate ? { "End date": fmt(snap.endDate) } : {}),
        ...(snap.status ? { Status: fmt(snap.status) } : {}),
      };

    case "scenario":
      return {
        ...(snap.name ? { Name: fmt(snap.name) } : {}),
        ...(snap.type ? { Type: fmt(snap.type) } : {}),
        ...(snap.affectedProjects
          ? { "Affected projects": fmt(snap.affectedProjects) }
          : {}),
        ...(snap.changeDescription
          ? { Description: fmt(snap.changeDescription) }
          : {}),
      };

    default:
      return Object.fromEntries(
        Object.entries(snap)
          .filter(([, v]) => v !== undefined && v !== null && v !== "")
          .map(([k, v]) => [k, fmt(v)]),
      );
  }
}

// ── generateImpactSummary ─────────────────────────────────────────────────────

function generateImpactSummary(
  before: StateCapture | null,
  after: StateCapture,
): string {
  const snap = after.snapshot;

  switch (after.entityType) {
    case "time_entry": {
      const billable =
        snap.billable !== "Non-Billable" ? "billable" : "non-billable";
      const oldWeekHours = (before?.snapshot?.weeklyHours as number) ?? 0;
      const newWeekHours = (snap.weeklyHours as number) ?? 0;
      return `Adds ${snap.hours}h ${billable} to **${snap.project}** on ${snap.date}. Week total: ${oldWeekHours}h → ${newWeekHours}h.`;
    }

    case "pto_request": {
      if (snap.newStatus) {
        // Approval action
        const action = snap.newStatus === "Approved" ? "Approves" : "Declines";
        const balBefore = (snap.ptoBalanceBefore as number) ?? 0;
        const balAfter = (snap.ptoBalanceAfter as number) ?? balBefore;
        return `${action} ${snap.days}d PTO for **${snap.employeeName}** (${snap.type}). ${snap.startDate} – ${snap.endDate}.${snap.newStatus === "Approved" ? ` PTO balance: ${balBefore}d → ${balAfter}d.` : ""}`;
      }
      // New request
      const balBefore = (snap.currentBalance as number) ?? 15;
      const balAfter = (snap.afterBalance as number) ?? balBefore;
      return `Submits ${snap.days}d ${snap.type} request. ${snap.startDate} → ${snap.endDate}. Balance: ${balBefore}d → ${balAfter}d remaining.`;
    }

    case "expense": {
      if (snap.newStatus) {
        const action = snap.newStatus === "Approved" ? "Approves" : "Declines";
        return `${action} $${Number(snap.amount).toLocaleString()} ${snap.category} expense from **${snap.employeeName}**. Monthly approved: $${Number(snap.monthlyApprovedBefore ?? 0).toLocaleString()} → $${Number(snap.monthlyApprovedAfter ?? snap.monthlyApprovedBefore ?? 0).toLocaleString()}.`;
      }
      return `Creates $${Number(snap.amount).toLocaleString()} ${snap.category} expense${snap.project ? ` for **${snap.project}**` : ""}. Status: Draft (pending submission).`;
    }

    case "allocation": {
      const prevUtil = (snap.previousUtilization as number) ?? 0;
      const newUtil = (snap.newUtilization as number) ?? prevUtil;
      const overCapacity = newUtil > 100;
      return `Assigns **${snap.employee}** to **${snap.project}** at ${snap.hoursPerWeek}h/week. Utilization: ${prevUtil}% → ${newUtil}%${overCapacity ? " ⚠️ OVER CAPACITY" : ""}.`;
    }

    case "project": {
      return `Creates project **"${snap.name}"** for ${snap.client}. Budget: $${Number(snap.budget ?? 0).toLocaleString()}. Start: ${snap.startDate}.`;
    }

    case "scenario": {
      return `Creates scenario **"${snap.name}"** (${snap.type}). Affected: ${snap.affectedProjects || "all projects"}.`;
    }

    default:
      return "Review the changes below and confirm.";
  }
}

// ── generateWarnings ──────────────────────────────────────────────────────────

export function generateWarnings(
  diff: StateDiff,
  _inputs: Record<string, string>,
): string[] {
  const warnings: string[] = [];
  const snap = diff.after.snapshot;

  // Over-capacity warning for resource assignments
  if (diff.after.entityType === "allocation") {
    const newUtil = (snap.newUtilization as number) ?? 0;
    if (newUtil > 100) {
      warnings.push(
        `${snap.employee} will be at ${newUtil}% utilization — over their ${snap.capacity}h/week capacity. Consider reducing hours or extending the timeline.`,
      );
    } else if (newUtil > 85) {
      warnings.push(
        `${snap.employee} will be at ${newUtil}% utilization — nearing full capacity. Review before finalizing.`,
      );
    }
  }

  // PTO balance warning
  if (diff.after.entityType === "pto_request") {
    const balAfter = (snap.afterBalance ?? snap.ptoBalanceAfter) as number;
    if (balAfter !== undefined && balAfter < 3) {
      warnings.push(
        `This leaves only ${balAfter}d of PTO balance — below the recommended minimum.`,
      );
    }
    if (balAfter !== undefined && balAfter < 0) {
      const _b = balAfter;
      void _b;
      warnings.push(
        "Insufficient PTO balance for this request. Current balance would go negative.",
      );
    }
  }

  // Budget overrun warning for expense creation
  if (diff.after.entityType === "expense" && !snap.newStatus) {
    const amount = (snap.amount as number) ?? 0;
    if (amount > 500) {
      warnings.push("Expenses over $500 may require additional approval.");
    }
  }

  // Missing mandatory fields
  const mandatoryTimeEntryFields = ["project", "hours", "date", "notes"];
  if (diff.after.entityType === "time_entry") {
    for (const field of mandatoryTimeEntryFields) {
      if (!snap[field] || snap[field] === "" || snap[field] === "—") {
        warnings.push(`"${field}" is required but not provided.`);
      }
    }
  }

  // Hours too high warning
  if (diff.after.entityType === "time_entry") {
    const hours = (snap.hours as number) ?? 0;
    if (hours > 12) {
      warnings.push(
        `${hours}h is unusually high for a single day. Please verify.`,
      );
    }
  }

  return warnings;
}
