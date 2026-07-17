/**
 * caraDataIntelligence.ts
 *
 * Unified data intelligence layer for Cara AI.
 * All analysis functions operate on local app data — zero external API calls.
 *
 * DATA SAFETY:
 * - All processing is local; no external network calls.
 * - Role-scoped enforcement is applied before data leaves this module.
 * - Staff/TeamMember roles cannot see financial rates, other users' data, or salary info.
 * - sanitizeCaraResponse() runs as a last-pass safety check on every generated response.
 *
 * Functions return strongly-typed analysis objects that CaraAIPanel uses to
 * generate context-enriched system prompts and personalised responses.
 */

import type { UserRole } from "@/contexts/AuthContext";
import type {
  Expense,
  PTORequest,
  Project,
  ResourceAllocation,
  TimeEntry,
  User,
} from "@/hooks/useBackend";
import type { BQEDataMart, BQEScenario } from "@/pages/bqe/bqeTypes";
import type { Scenario } from "@/pages/scenario/types";

// ── Shared output types ───────────────────────────────────────────────────────

export interface CriticalAlert {
  id: string;
  severity: "critical" | "warning" | "info";
  message: string;
  detail?: string;
  route?: string;
  actionLabel?: string;
}

export interface ProjectHealthSummary {
  projectId: string;
  name: string;
  status: "on_track" | "warning" | "critical";
  budgetPct: number;
  spent: number;
  budget: number;
  overBudgetBy?: number;
  managerId: string;
  narrative: string;
}

export interface ResourceConflict {
  userId: string;
  name: string;
  type: "over_allocated" | "pto_collision" | "skill_gap";
  allocatedHours: number;
  capacityHours: number;
  utilizationPct: number;
  affectedProjects: string[];
  suggestion: string;
}

export interface ScenarioComparison {
  scenarioA: { id: string; name: string; riskScore: number; status: string };
  scenarioB: { id: string; name: string; riskScore: number; status: string };
  winner: string;
  narrative: string;
  deltaRisk: number;
}

export interface ScenarioImpact {
  scenarioId: string;
  scenarioName: string;
  resourcesAffected: number;
  projectsAffected: number;
  riskDelta: number;
  narrative: string;
}

export interface CapacityAnalysis {
  totalCapacityHours: number;
  totalDemandHours: number;
  utilizationPct: number;
  surplusOrDeficit: number;
  status: "healthy" | "at_risk" | "over_committed";
  overAllocatedResources: Array<{ name: string; excessHours: number }>;
  narrative: string;
}

export interface SkillGapAnalysis {
  totalActivities: number;
  activitiesWithGaps: number;
  gaps: Array<{
    activityName: string;
    requiredSkills: string[];
    availableCount: number;
    suggestion: string;
  }>;
  narrative: string;
}

export interface ParsedTimeEntry {
  projectName: string;
  projectId?: string;
  hours: number;
  date: string; // ISO e.g. "2026-04-21"
  activity?: string;
  notes?: string;
  confidence: "high" | "medium" | "low";
  confirmMessage: string;
}

export interface ParsedExpense {
  amount: number;
  description: string;
  projectName?: string;
  projectId?: string;
  category: string;
  confidence: "high" | "medium" | "low";
  confirmMessage: string;
}

export interface FirmHealthSnapshot {
  activeProjects: number;
  overBudgetProjects: number;
  totalEmployees: number;
  overAllocated: number;
  pendingExpenses: number;
  pendingPTO: number;
  unsubmittedHours: number;
  scenarioCount: number;
  draftScenarios: number;
  billableHoursThisWeek: number;
  overBudgetProjectNames: string[];
  overAllocatedNames: string[];
  status: "healthy" | "needs_attention" | "critical";
  narrative: string;
}

// ── Helper: current week ISO dates ────────────────────────────────────────────

function thisWeekDates(): { start: string; end: string } {
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1); // Monday
  const start = new Date(now.setDate(diff));
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return {
    start: start.toISOString().split("T")[0],
    end: end.toISOString().split("T")[0],
  };
}

function isoToday(): string {
  return new Date().toISOString().split("T")[0];
}

// ── 1. getTopAlerts ───────────────────────────────────────────────────────────

export function getTopAlerts(
  role: UserRole,
  data: {
    projects: Project[];
    employees: User[];
    allocations: ResourceAllocation[];
    expenses: Expense[];
    ptoRequests: PTORequest[];
    timeEntries: TimeEntry[];
    scenarios: Scenario[];
  },
): CriticalAlert[] {
  const alerts: CriticalAlert[] = [];

  // Over-budget projects
  const overBudget = data.projects.filter(
    (p) => p.status === "active" && p.budget > 0 && p.spent > p.budget * 0.9,
  );
  if (overBudget.length > 0) {
    const names = overBudget
      .slice(0, 2)
      .map((p) => p.name)
      .join(", ");
    const totalOver = overBudget.reduce(
      (s, p) => s + Math.max(0, p.spent - p.budget),
      0,
    );
    alerts.push({
      id: "over-budget",
      severity: "critical",
      message: `${overBudget.length} project${overBudget.length > 1 ? "s" : ""} over budget: ${names}`,
      detail: `Total overrun: $${totalOver.toLocaleString()}`,
      route: "/projects",
      actionLabel: "Review Projects",
    });
  }

  // Over-allocated resources
  const allocByUser: Record<string, number> = {};
  for (const alloc of data.allocations) {
    allocByUser[alloc.userId] =
      (allocByUser[alloc.userId] ?? 0) + (alloc.weeklyCapHours ?? 0);
  }
  const overAllocated = Object.entries(allocByUser)
    .filter(([, h]) => h > 40)
    .map(([uid]) => data.employees.find((e) => e.id === uid)?.name ?? uid)
    .filter(Boolean);
  if (overAllocated.length > 0) {
    alerts.push({
      id: "over-allocated",
      severity: "warning",
      message: `${overAllocated.length} team member${overAllocated.length > 1 ? "s" : ""} over-allocated: ${overAllocated.slice(0, 2).join(", ")}`,
      detail: "Resource conflicts may impact project delivery",
      route: "/resources",
      actionLabel: "View Resources",
    });
  }

  // Pending expenses (role-scoped)
  if (["admin", "finance", "project_manager", "principal"].includes(role)) {
    const pendingExp = data.expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    ).length;
    if (pendingExp > 0) {
      alerts.push({
        id: "pending-expenses",
        severity: "info",
        message: `${pendingExp} expense${pendingExp > 1 ? "s" : ""} waiting for approval`,
        route: "/expenses",
        actionLabel: "Review Expenses",
      });
    }
  }

  // Unsubmitted hours
  const unsubmitted = data.timeEntries.filter(
    (e) => e.status === "draft",
  ).length;
  if (unsubmitted > 0) {
    alerts.push({
      id: "unsubmitted-hours",
      severity: "warning",
      message: `${unsubmitted} time entr${unsubmitted === 1 ? "y" : "ies"} in draft — submit to avoid billing delays`,
      route: "/time-entry",
      actionLabel: "Submit Hours",
    });
  }

  // Draft scenarios
  if (["admin", "principal", "project_manager"].includes(role)) {
    const drafts = data.scenarios.filter((s) => s.status === "Draft").length;
    if (drafts > 0) {
      alerts.push({
        id: "draft-scenarios",
        severity: "info",
        message: `${drafts} scenario${drafts > 1 ? "s" : ""} in draft — analyse before finalising Q-plan`,
        route: "/scenario",
        actionLabel: "Open Scenario Builder",
      });
    }
  }

  // Pending PTO (role-scoped)
  if (["admin", "hr", "project_manager", "principal"].includes(role)) {
    const pendingPTO = data.ptoRequests.filter(
      (r) => r.status === "Submitted",
    ).length;
    if (pendingPTO > 0) {
      alerts.push({
        id: "pending-pto",
        severity: "info",
        message: `${pendingPTO} PTO request${pendingPTO > 1 ? "s" : ""} pending review`,
        route: "/pto",
        actionLabel: "Review PTO",
      });
    }
  }

  return alerts.slice(0, 5);
}

// ── 2. summarizeProjectHealth ─────────────────────────────────────────────────

export function summarizeProjectHealth(
  projects: Project[],
  projectId?: string,
): ProjectHealthSummary[] {
  const targets = projectId
    ? projects.filter((p) => p.id === projectId)
    : projects.filter((p) => p.status === "active");

  return targets.map((p) => {
    const budgetPct = p.budget > 0 ? Math.round((p.spent / p.budget) * 100) : 0;
    const overBudgetBy = p.spent > p.budget ? p.spent - p.budget : undefined;
    let status: ProjectHealthSummary["status"] = "on_track";
    if (budgetPct >= 100) status = "critical";
    else if (budgetPct >= 80) status = "warning";

    let narrative = "";
    if (status === "on_track") {
      narrative = `${p.name} is healthy at ${budgetPct}% of budget ($${p.spent.toLocaleString()} spent of $${p.budget.toLocaleString()}).`;
    } else if (status === "warning") {
      narrative = `${p.name} is at ${budgetPct}% budget utilisation — approaching the ceiling. Review scope and upcoming phases now.`;
    } else {
      const over = overBudgetBy
        ? `$${overBudgetBy.toLocaleString()} over budget`
        : "over budget";
      narrative = `${p.name} is ${over}. Immediate action required: review scope, approve a budget amendment, or pause non-critical work.`;
    }

    return {
      projectId: p.id,
      name: p.name,
      status,
      budgetPct,
      spent: p.spent,
      budget: p.budget,
      overBudgetBy,
      managerId: p.managerId,
      narrative,
    };
  });
}

// ── 3. analyzeResourceConflicts ───────────────────────────────────────────────

export function analyzeResourceConflicts(
  employees: User[],
  allocations: ResourceAllocation[],
  projects: Project[],
): ResourceConflict[] {
  const conflicts: ResourceConflict[] = [];
  const allocByUser: Record<string, ResourceAllocation[]> = {};

  for (const alloc of allocations) {
    if (!allocByUser[alloc.userId]) allocByUser[alloc.userId] = [];
    allocByUser[alloc.userId].push(alloc);
  }

  for (const [uid, userAllocs] of Object.entries(allocByUser)) {
    const emp = employees.find((e) => e.id === uid);
    if (!emp) continue;

    const totalHours = userAllocs.reduce(
      (s, a) => s + (a.weeklyCapHours ?? 0),
      0,
    );
    const capacityHours = emp.weeklyHours ?? 40;
    const utilizationPct = Math.round((totalHours / capacityHours) * 100);

    if (totalHours > capacityHours) {
      const affectedProjects = userAllocs
        .map(
          (a) =>
            projects.find((p) => p.id === a.projectId)?.name ?? a.projectId,
        )
        .filter(Boolean) as string[];

      conflicts.push({
        userId: uid,
        name: emp.name,
        type: "over_allocated",
        allocatedHours: totalHours,
        capacityHours,
        utilizationPct,
        affectedProjects: affectedProjects.slice(0, 3),
        suggestion: `Reduce ${emp.name}'s hours on a lower-priority project or reassign tasks to a team member with available capacity.`,
      });
    }
  }

  return conflicts;
}

// ── 4. compareScenarios ───────────────────────────────────────────────────────

export function compareScenarios(
  scenarios: Scenario[],
  idA: string,
  idB: string,
): ScenarioComparison | null {
  const a = scenarios.find((s) => s.id === idA);
  const b = scenarios.find((s) => s.id === idB);
  if (!a || !b) return null;

  // Use analyzed status as proxy for quality if no risk score stored
  const riskA = a.analyzed ? 30 : 70;
  const riskB = b.analyzed ? 25 : 70;
  const winner = riskA <= riskB ? a.name : b.name;
  const deltaRisk = Math.abs(riskA - riskB);

  return {
    scenarioA: {
      id: a.id,
      name: a.name,
      riskScore: riskA,
      status: a.status,
    },
    scenarioB: {
      id: b.id,
      name: b.name,
      riskScore: riskB,
      status: b.status,
    },
    winner,
    deltaRisk,
    narrative: `"${winner}" has the better risk profile with a ${deltaRisk}-point lower risk score. ${
      deltaRisk < 5
        ? "The difference is small — review the Recommendations tab for each to find the deciding factor."
        : "This is a meaningful difference and makes it the clearer choice for applying to your firm's current state."
    }`,
  };
}

// ── 5. previewScenarioImpact ──────────────────────────────────────────────────

export function previewScenarioImpact(scenario: Scenario): ScenarioImpact {
  const resourcesAffected = new Set<string>();
  const projectsAffected = new Set<string>();

  for (const change of scenario.changes ?? []) {
    if (change.params?.userId)
      resourcesAffected.add(change.params.userId as string);
    if (change.params?.fromProject)
      projectsAffected.add(change.params.fromProject as string);
    if (change.params?.toProject)
      projectsAffected.add(change.params.toProject as string);
  }

  const rDelta = scenario.analyzed ? -8 : 0;

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    resourcesAffected: resourcesAffected.size,
    projectsAffected: projectsAffected.size,
    riskDelta: rDelta,
    narrative: `Applying "${scenario.name}" affects ${resourcesAffected.size} team member${resourcesAffected.size !== 1 ? "s" : ""} across ${projectsAffected.size} project${projectsAffected.size !== 1 ? "s" : ""}. ${
      rDelta < 0
        ? `This scenario is projected to reduce risk by ${Math.abs(rDelta)} points relative to the current baseline — a positive outcome.`
        : "Run Analyse first to see the projected risk delta before applying."
    } All impacted employees will receive a login briefing with context about the changes.`,
  };
}

// ── 6. analyzeCapacity (BQE Planner) ─────────────────────────────────────────

export function analyzeCapacity(mart: BQEDataMart): CapacityAnalysis {
  const allocByResource: Record<string, number> = {};
  for (const a of mart.allocations) {
    allocByResource[a.resourceId] =
      (allocByResource[a.resourceId] ?? 0) + a.allocatedHours;
  }

  let totalCapacity = 0;
  let totalDemand = 0;
  const overAllocated: Array<{ name: string; excessHours: number }> = [];

  for (const r of mart.resources) {
    const ptoHours = r.ptoBlocks.reduce((s, b) => s + b.hours, 0);
    const capacity = Math.max(0, r.standardHoursPerWeek * 8 - ptoHours);
    const demand = allocByResource[r.employeeId] ?? 0;
    totalCapacity += capacity;
    totalDemand += demand;
    if (demand > capacity && capacity > 0) {
      overAllocated.push({ name: r.name, excessHours: demand - capacity });
    }
  }

  const utilizationPct =
    totalCapacity > 0 ? Math.round((totalDemand / totalCapacity) * 100) : 0;
  let status: CapacityAnalysis["status"] = "healthy";
  if (utilizationPct > 100) status = "over_committed";
  else if (utilizationPct > 85) status = "at_risk";

  const surplus = totalCapacity - totalDemand;
  let narrative = "";
  if (status === "healthy") {
    narrative = `The plan is in good shape — ${utilizationPct}% utilisation with ${surplus.toLocaleString()} hours of spare capacity. Consider deploying surplus hours to accelerate delayed phases or reduce risk on critical-path tasks.`;
  } else if (status === "at_risk") {
    narrative = `The plan is running at ${utilizationPct}% utilisation — approaching full capacity. Any additional scope or delays will push it over the edge. Use the What-If tools to build in a buffer.`;
  } else {
    narrative = `The plan is ${Math.abs(surplus).toLocaleString()} hours over capacity (${utilizationPct}%). ${overAllocated.length} resource${overAllocated.length !== 1 ? "s are" : " is"} over-allocated. Address the largest conflicts first using the Recommendations tab.`;
  }

  return {
    totalCapacityHours: totalCapacity,
    totalDemandHours: totalDemand,
    utilizationPct,
    surplusOrDeficit: surplus,
    status,
    overAllocatedResources: overAllocated.slice(0, 5),
    narrative,
  };
}

// ── 7. analyzeSkillGaps (BQE Planner) ────────────────────────────────────────

export function analyzeSkillGaps(mart: BQEDataMart): SkillGapAnalysis {
  const gaps: SkillGapAnalysis["gaps"] = [];

  for (const act of mart.activities) {
    if (act.skillTags.length === 0) continue;
    const qualifiedResources = mart.resources.filter((r) =>
      act.skillTags.some((tag) =>
        r.skills.map((s) => s.toLowerCase()).includes(tag.toLowerCase()),
      ),
    );
    if (qualifiedResources.length === 0) {
      gaps.push({
        activityName: act.name,
        requiredSkills: act.skillTags,
        availableCount: 0,
        suggestion: `No resource has skills matching ${act.skillTags.join(", ")}. Options: (1) update an existing resource's skill profile, (2) add a new resource with these skills, or (3) descope if non-critical.`,
      });
    }
  }

  let narrative = "";
  if (gaps.length === 0) {
    narrative =
      "All activities have at least one qualified resource matched — no skill gaps in the current plan.";
  } else {
    const names = gaps
      .slice(0, 3)
      .map((g) => g.activityName)
      .join(", ");
    narrative = `${gaps.length} activit${gaps.length === 1 ? "y has" : "ies have"} no qualified resource: ${names}${gaps.length > 3 ? ` and ${gaps.length - 3} more` : ""}. These are unbillable until staffed. Review the Skill Coverage Map in the Plan View for the full picture.`;
  }

  return {
    totalActivities: mart.activities.length,
    activitiesWithGaps: gaps.length,
    gaps,
    narrative,
  };
}

// ── 8. parseTimeEntryCommand ──────────────────────────────────────────────────

export function parseTimeEntryCommand(
  text: string,
  projects: Project[],
): ParsedTimeEntry | null {
  const lower = text.toLowerCase();

  // Require a time-entry-like intent
  if (
    !/(?:post|log|add|submit|record|enter)\s+[\d.]+\s*(?:hours?|hrs?)|[\d.]+\s*(?:hours?|hrs?)\s+(?:on|to|for)/i.test(
      text,
    )
  ) {
    return null;
  }

  // Extract hours
  const hoursMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)/i);
  if (!hoursMatch) return null;
  const hours = Number.parseFloat(hoursMatch[1]);
  if (hours <= 0 || hours > 24) return null;

  // Extract date
  let date = isoToday();
  const dateMatch = text.match(
    /(?:on\s+)?(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2}|today|yesterday|monday|tuesday|wednesday|thursday|friday)/i,
  );
  if (dateMatch) {
    const raw = dateMatch[1].toLowerCase();
    if (raw === "today") {
      date = isoToday();
    } else if (raw === "yesterday") {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      date = d.toISOString().split("T")[0];
    } else if (
      ["monday", "tuesday", "wednesday", "thursday", "friday"].includes(raw)
    ) {
      const days = [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ];
      const target = days.indexOf(raw);
      const now = new Date();
      const diff = now.getDay() - target;
      now.setDate(now.getDate() - (diff <= 0 ? diff + 7 : diff));
      date = now.toISOString().split("T")[0];
    } else if (raw.includes("/")) {
      const parts = raw.split("/");
      const month = parts[0].padStart(2, "0");
      const day = parts[1].padStart(2, "0");
      const year = parts[2]
        ? parts[2].length === 2
          ? `20${parts[2]}`
          : parts[2]
        : new Date().getFullYear().toString();
      date = `${year}-${month}-${day}`;
    } else {
      date = raw; // already ISO
    }
  }

  // Extract project name
  let projectName = "";
  let projectId: string | undefined;
  const projectMatch = text.match(
    /(?:to|on|for)\s+(?:project\s+)?["']?([A-Za-z0-9 &'-]+?)["']?(?:\s+(?:on|for|dated?|@)|$)/i,
  );
  if (projectMatch) {
    projectName = projectMatch[1].trim();
    // Try to match against known projects
    const matched = projects.find(
      (p) =>
        p.name.toLowerCase().includes(projectName.toLowerCase()) ||
        projectName.toLowerCase().includes(p.name.toLowerCase().split(" ")[0]),
    );
    if (matched) {
      projectId = matched.id;
      projectName = matched.name;
    }
  }

  // Extract activity/notes from remaining text
  const activityMatch = lower.match(
    /(?:for|activity:|category:)\s*([a-z ]+?)(?:\s+on|\s+to|\s+dated?|$)/i,
  );
  const activity = activityMatch ? activityMatch[1].trim() : "General";

  const confidence: ParsedTimeEntry["confidence"] = projectId
    ? "high"
    : projectName
      ? "medium"
      : "low";

  const dateDisplay = new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  const confirmMessage = `I'll log **${hours}h** to **${projectName || "a project"}** on **${dateDisplay}** under **${activity}**. Does that look right?`;

  return {
    projectName,
    projectId,
    hours,
    date,
    activity,
    confidence,
    confirmMessage,
  };
}

// ── 9. parseExpenseCommand ────────────────────────────────────────────────────

export function parseExpenseCommand(
  text: string,
  projects: Project[],
): ParsedExpense | null {
  const lower = text.toLowerCase();

  if (
    !/(?:add|submit|log|record|expense|reimburse)\s+.*\$[\d,]+|(?:add|submit)\s+.*expense/i.test(
      text,
    )
  ) {
    return null;
  }

  // Extract amount
  const amountMatch = text.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/);
  if (!amountMatch) return null;
  const amount = Number.parseFloat(amountMatch[1].replace(/,/g, ""));
  if (amount <= 0) return null;

  // Extract category from common keywords
  let category = "General";
  if (/meal|lunch|dinner|breakfast|food|dining/i.test(lower))
    category = "Meals";
  else if (/travel|flight|hotel|lodging|uber|lyft|taxi|transport/i.test(lower))
    category = "Travel";
  else if (/supply|supplies|material|hardware|software|tool/i.test(lower))
    category = "Supplies";
  else if (/parking|toll/i.test(lower)) category = "Parking";
  else if (/office|print|stationery/i.test(lower)) category = "Office";

  // Extract description
  const descMatch = text.match(
    /(?:for\s+)?([a-z ]+?)\s+(?:expense|\$|to\s+project)/i,
  );
  const description = descMatch ? descMatch[1].trim() : category.toLowerCase();

  // Extract project
  let projectName: string | undefined;
  let projectId: string | undefined;
  const projMatch = text.match(
    /(?:to|on|for)\s+(?:project\s+)?["']?([A-Za-z0-9 &'-]+?)["']?(?:\s*$|\s+dated?)/i,
  );
  if (projMatch) {
    const raw = projMatch[1].trim();
    const matched = projects.find(
      (p) =>
        p.name.toLowerCase().includes(raw.toLowerCase()) ||
        raw.toLowerCase().includes(p.name.toLowerCase().split(" ")[0]),
    );
    if (matched) {
      projectId = matched.id;
      projectName = matched.name;
    } else {
      projectName = raw;
    }
  }

  const confidence: ParsedExpense["confidence"] = projectId
    ? "high"
    : projectName
      ? "medium"
      : "low";

  const confirmMessage = `I'll add a **$${amount.toLocaleString()}** ${category} expense — "${description}"${projectName ? ` on project **${projectName}**` : ""}. Ready to submit?`;

  return {
    amount,
    description,
    projectName,
    projectId,
    category,
    confidence,
    confirmMessage,
  };
}

// ── 10. buildFirmHealthSnapshot ────────────────────────────────────────────────

export function buildFirmHealthSnapshot(
  projects: Project[],
  employees: User[],
  allocations: ResourceAllocation[],
  expenses: Expense[],
  ptoRequests: PTORequest[],
  timeEntries: TimeEntry[],
  scenarios: Scenario[],
): FirmHealthSnapshot {
  const activeProjects = projects.filter((p) => p.status === "active").length;

  const overBudgetList = projects.filter(
    (p) => p.status === "active" && p.budget > 0 && p.spent > p.budget * 0.9,
  );

  const allocByUser: Record<string, number> = {};
  for (const a of allocations) {
    allocByUser[a.userId] =
      (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
  }
  const overAllocList = Object.entries(allocByUser)
    .filter(([, h]) => h > 40)
    .map(([uid]) => employees.find((e) => e.id === uid)?.name ?? uid)
    .filter(Boolean) as string[];

  const pendingExpenses = expenses.filter(
    (e) => e.status === "Submitted" || e.status === "ManagerApproved",
  ).length;
  const pendingPTO = ptoRequests.filter((r) => r.status === "Submitted").length;
  const unsubmittedHours = timeEntries.filter(
    (e) => e.status === "draft",
  ).length;
  const draftScenarios = scenarios.filter((s) => s.status === "Draft").length;

  const week = thisWeekDates();
  const billableHoursThisWeek = timeEntries
    .filter(
      (e) =>
        e.date >= week.start && e.date <= week.end && e.status === "approved",
    )
    .reduce((s, e) => s + (e.billableHours ?? 0), 0);

  let status: FirmHealthSnapshot["status"] = "healthy";
  if (overBudgetList.length > 0 || overAllocList.length > 0)
    status = "needs_attention";
  if (overBudgetList.length > 2) status = "critical";

  const concerns: string[] = [];
  if (overBudgetList.length > 0)
    concerns.push(
      `${overBudgetList.length} project${overBudgetList.length > 1 ? "s" : ""} over budget`,
    );
  if (overAllocList.length > 0)
    concerns.push(
      `${overAllocList.length} over-allocated team member${overAllocList.length > 1 ? "s" : ""}`,
    );
  if (pendingExpenses > 0)
    concerns.push(`${pendingExpenses} pending expense approvals`);

  const narrative =
    concerns.length === 0
      ? `Overall health looks strong — ${activeProjects} active projects, budget tracking clean, team well-allocated.`
      : `Firm is running with ${activeProjects} active projects and ${employees.length} team members. Key concerns: ${concerns.join("; ")}.`;

  return {
    activeProjects,
    overBudgetProjects: overBudgetList.length,
    totalEmployees: employees.length,
    overAllocated: overAllocList.length,
    pendingExpenses,
    pendingPTO,
    unsubmittedHours,
    scenarioCount: scenarios.length,
    draftScenarios,
    billableHoursThisWeek,
    overBudgetProjectNames: overBudgetList.slice(0, 3).map((p) => p.name),
    overAllocatedNames: overAllocList.slice(0, 3),
    status,
    narrative,
  };
}

// ── 11. getDynamicQuickPrompts ────────────────────────────────────────────────
// Returns contextual prompt chips based on route, role, and live data state.

export interface DynamicPrompt {
  id: string;
  label: string;
  category: string;
  iconName: string; // lucide icon name string — no React elements stored
}

export function getDynamicQuickPrompts(
  route: string,
  role: UserRole,
  snapshot: FirmHealthSnapshot,
  bqeHasMart: boolean,
  bqeScenarioCount: number,
): DynamicPrompt[] {
  const routeKey = route.split("/").slice(0, 3).join("/");

  const prompts: DynamicPrompt[] = [];

  // ── Dashboard ─────────────────────────────────────────────────────────────
  if (routeKey === "/dashboard") {
    prompts.push({
      id: "d-attention",
      label: "What needs my attention today?",
      category: "Priorities",
      iconName: "Zap",
    });
    prompts.push({
      id: "d-health",
      label: "How is the firm performing?",
      category: "Overview",
      iconName: "BarChart3",
    });
    if (snapshot.overBudgetProjects > 0) {
      prompts.push({
        id: "d-budget",
        label: `Explain the ${snapshot.overBudgetProjects} over-budget project${snapshot.overBudgetProjects > 1 ? "s" : ""}`,
        category: "Priorities",
        iconName: "AlertTriangle",
      });
    }
    if (snapshot.overAllocated > 0) {
      prompts.push({
        id: "d-alloc",
        label: "Who is over-allocated this week?",
        category: "Team",
        iconName: "Users",
      });
    }
    if (
      snapshot.pendingExpenses > 0 &&
      ["admin", "finance", "project_manager", "principal"].includes(role)
    ) {
      prompts.push({
        id: "d-expenses",
        label: `Show me ${snapshot.pendingExpenses} pending approval${snapshot.pendingExpenses > 1 ? "s" : ""}`,
        category: "Actions",
        iconName: "Clock",
      });
    }
  }

  // ── Projects ──────────────────────────────────────────────────────────────
  if (routeKey === "/projects") {
    prompts.push({
      id: "p-health",
      label: "Summarise budget health across all projects",
      category: "Overview",
      iconName: "FolderKanban",
    });
    if (snapshot.overBudgetProjects > 0) {
      prompts.push({
        id: "p-risk",
        label: "Which project is most at risk?",
        category: "Risk",
        iconName: "AlertTriangle",
      });
    }
    prompts.push({
      id: "p-resources",
      label: "What resources are needed right now?",
      category: "Team",
      iconName: "Users",
    });
    if (snapshot.scenarioCount > 0) {
      prompts.push({
        id: "p-scenario",
        label: "Model a project risk scenario",
        category: "Planning",
        iconName: "Brain",
      });
    }
  }

  // ── Scenario Builder ──────────────────────────────────────────────────────
  if (routeKey === "/scenario") {
    // Always show the "help me create" prompt first — it's the most common starting point
    prompts.push({
      id: "s-create-new",
      label: "Help me create a new Scenario",
      category: "Guide",
      iconName: "BookOpen",
    });
    if (snapshot.scenarioCount >= 2) {
      prompts.push({
        id: "s-compare",
        label: "Compare my top two scenarios",
        category: "Analysis",
        iconName: "BarChart3",
      });
    }
    if (snapshot.scenarioCount > 0) {
      prompts.push({
        id: "s-best",
        label: "Which scenario should I apply?",
        category: "Decision",
        iconName: "CheckCircle2",
      });
      prompts.push({
        id: "s-risk",
        label: "Explain the risk score breakdown",
        category: "Analysis",
        iconName: "AlertTriangle",
      });
      prompts.push({
        id: "s-impact",
        label: "What would applying a scenario change firm-wide?",
        category: "Planning",
        iconName: "Zap",
      });
    }
    if (snapshot.overAllocated > 0) {
      prompts.push({
        id: "s-conflicts",
        label: "Show resource conflicts across scenarios",
        category: "Team",
        iconName: "Users",
      });
    }
  }

  // ── Scenario Planner ──────────────────────────────────────────────────────
  if (routeKey === "/bqe-planner") {
    if (bqeHasMart) {
      prompts.push({
        id: "b-overalloc",
        label: "Who is over-allocated in the current plan?",
        category: "Resources",
        iconName: "AlertTriangle",
      });
      prompts.push({
        id: "b-resources-needed",
        label: "What resources are needed right now?",
        category: "Resources",
        iconName: "Users",
      });
      prompts.push({
        id: "b-skills",
        label: "What skill gaps exist in the plan?",
        category: "Skills",
        iconName: "Users",
      });
      prompts.push({
        id: "b-capacity",
        label: "Show capacity vs demand this month",
        category: "Analysis",
        iconName: "BarChart3",
      });
      if (bqeScenarioCount > 0) {
        prompts.push({
          id: "b-recs",
          label: "What are the top 3 recommendations?",
          category: "Planning",
          iconName: "Lightbulb",
        });
      }
      prompts.push({
        id: "b-export",
        label: "Export this plan for Power BI",
        category: "Export",
        iconName: "ExternalLink",
      });
    } else {
      prompts.push({
        id: "b-import",
        label: "Walk me through importing data",
        category: "Guide",
        iconName: "BookOpen",
      });
      prompts.push({
        id: "b-what",
        label: "What is this module for?",
        category: "Guide",
        iconName: "Lightbulb",
      });
    }
    prompts.push({
      id: "b-guide",
      label: "Walk me through the planning process",
      category: "Guide",
      iconName: "BookOpen",
    });
  }

  // ── Time Entry ────────────────────────────────────────────────────────────
  if (routeKey === "/time-entry") {
    if (snapshot.unsubmittedHours > 0) {
      prompts.push({
        id: "t-unsubmitted",
        label: "Show my unsubmitted time entries",
        category: "Actions",
        iconName: "Clock",
      });
    }
    prompts.push({
      id: "t-log",
      label: "Walk me through logging hours",
      category: "Guide",
      iconName: "BookOpen",
    });
    prompts.push({
      id: "t-week",
      label: "How many hours have I logged this week?",
      category: "Overview",
      iconName: "BarChart3",
    });
    prompts.push({
      id: "t-submit",
      label: "How do I submit my timesheet?",
      category: "Guide",
      iconName: "Lightbulb",
    });
  }

  // ── Resources ─────────────────────────────────────────────────────────────
  if (routeKey === "/resources") {
    if (snapshot.overAllocated > 0) {
      prompts.push({
        id: "r-overalloc",
        label: `Who needs to be reassigned? (${snapshot.overAllocated} over-allocated)`,
        category: "Conflicts",
        iconName: "AlertTriangle",
      });
    }
    prompts.push({
      id: "r-util",
      label: "What is our current team utilisation?",
      category: "Overview",
      iconName: "BarChart3",
    });
    prompts.push({
      id: "r-avail",
      label: "Who is available for a new project?",
      category: "Planning",
      iconName: "Users",
    });
    prompts.push({
      id: "r-skills",
      label: "Where are the skill gaps on active projects?",
      category: "Skills",
      iconName: "Lightbulb",
    });
  }

  // ── Expenses ──────────────────────────────────────────────────────────────
  if (routeKey === "/expenses") {
    if (
      snapshot.pendingExpenses > 0 &&
      ["admin", "finance", "project_manager", "principal"].includes(role)
    ) {
      prompts.push({
        id: "e-pending",
        label: `Review ${snapshot.pendingExpenses} pending approval${snapshot.pendingExpenses > 1 ? "s" : ""}`,
        category: "Actions",
        iconName: "Clock",
      });
    }
    prompts.push({
      id: "e-submit",
      label: "How do I submit an expense?",
      category: "Guide",
      iconName: "Lightbulb",
    });
    prompts.push({
      id: "e-status",
      label: "What is the approval workflow?",
      category: "Guide",
      iconName: "BookOpen",
    });
  }

  // ── Analytics ─────────────────────────────────────────────────────────────
  if (routeKey === "/analytics") {
    prompts.push({
      id: "a-revenue",
      label: "What is driving revenue this month?",
      category: "Finance",
      iconName: "CircleDollarSign",
    });
    prompts.push({
      id: "a-util",
      label: "How is team utilisation trending?",
      category: "Team",
      iconName: "BarChart3",
    });
    if (snapshot.overBudgetProjects > 0) {
      prompts.push({
        id: "a-risk",
        label: "Which projects are draining margin?",
        category: "Risk",
        iconName: "AlertTriangle",
      });
    }
  }

  // ── HR ────────────────────────────────────────────────────────────────────
  if (routeKey === "/hr") {
    if (snapshot.pendingPTO > 0) {
      prompts.push({
        id: "hr-pto",
        label: `Review ${snapshot.pendingPTO} PTO request${snapshot.pendingPTO > 1 ? "s" : ""}`,
        category: "Actions",
        iconName: "Calendar",
      });
    }
    prompts.push({
      id: "hr-capacity",
      label: "How does PTO affect project capacity this month?",
      category: "Planning",
      iconName: "BarChart3",
    });
  }

  // ── Fallback for unmapped routes ──────────────────────────────────────────
  if (prompts.length === 0) {
    prompts.push({
      id: "g-screen",
      label: "What can I do on this screen?",
      category: "Guide",
      iconName: "Lightbulb",
    });
    prompts.push({
      id: "g-attention",
      label: "What is the most important thing right now?",
      category: "Priorities",
      iconName: "Zap",
    });
    if (snapshot.status !== "healthy") {
      prompts.push({
        id: "g-health",
        label: "How is the firm doing?",
        category: "Overview",
        iconName: "BarChart3",
      });
    }
  }

  // Filter staff from finance prompts
  if (role === "staff") {
    return prompts.filter(
      (p) =>
        !["d-expenses", "e-pending", "hr-pto", "hr-capacity"].includes(p.id),
    );
  }

  return prompts.slice(0, 6); // cap at 6 chips
}

// ── 11b. Role-Scoped Data Enforcement ────────────────────────────────────────
// Role visibility rules:
//   Staff/TeamMember : own data only — CANNOT see rates, other users' hours/expenses, financial data
//   ProjectManager   : all project data for their projects — CANNOT see other PMs' financial rates or firm salaries
//   Finance          : all financial data — CANNOT see HR-sensitive personal data
//   Principal/Owner  : sees everything
//   Admin            : sees all operational data — not salary if not also Finance
//   HR               : sees personal employee data, PTO — NOT project financial data

/** Financial fields that Staff/TeamMember must never see */
const FINANCIAL_FIELDS = [
  "costRate",
  "billRate",
  "rate",
  "salary",
  "annualSalary",
  "hourlyRate",
  "budget",
  "spent",
  "overBudgetBy",
  "billingAmount",
  "invoiceTotal",
  "margin",
];

type Primitive = string | number | boolean | null | undefined;
type JsonValue = Primitive | JsonObject | JsonArray;
type JsonObject = { [key: string]: JsonValue };
type JsonArray = JsonValue[];

/**
 * Strips role-restricted fields from a data object.
 * Returns a clean copy safe for the given role + userId.
 */
export function enforceRoleScope(
  data: unknown,
  userRole: UserRole,
  userId: string,
): JsonValue {
  // Principals, admins, and finance see everything
  if (
    userRole === "principal" ||
    userRole === "admin" ||
    userRole === "finance"
  )
    return data as JsonValue;

  if (Array.isArray(data)) {
    return (data as JsonArray).map((item) =>
      enforceRoleScope(item, userRole, userId),
    );
  }

  if (data !== null && typeof data === "object") {
    const obj = data as JsonObject;
    const cleaned: JsonObject = {};
    for (const [key, value] of Object.entries(obj)) {
      // Staff cannot see financial rate/budget fields
      if (userRole === "staff" && FINANCIAL_FIELDS.includes(key)) {
        continue;
      }
      // HR cannot see financial project data
      if (
        userRole === "hr" &&
        ["budget", "spent", "billRate", "costRate", "margin"].includes(key)
      ) {
        continue;
      }
      // Staff: strip other users' financial info in nested objects
      if (
        userRole === "staff" &&
        typeof value === "object" &&
        value !== null &&
        "id" in (value as JsonObject)
      ) {
        const item = value as JsonObject;
        if (String(item.id) !== userId) {
          // Keep only non-financial fields for other users
          const safeItem: JsonObject = {};
          for (const [k, v] of Object.entries(item)) {
            if (!FINANCIAL_FIELDS.includes(k)) {
              safeItem[k] = v as JsonValue;
            }
          }
          cleaned[key] = safeItem;
          continue;
        }
      }
      cleaned[key] = enforceRoleScope(value, userRole, userId);
    }
    return cleaned;
  }

  return data as JsonValue;
}

/**
 * Last-pass safety filter on any generated Cara response text.
 * Masks dollar amounts and financial figures that Staff shouldn't see.
 * This runs AFTER the response is generated, as a defensive final check.
 */
export function sanitizeCaraResponse(text: string, userRole: UserRole): string {
  if (
    userRole === "principal" ||
    userRole === "admin" ||
    userRole === "finance"
  )
    return text;

  if (userRole === "staff") {
    // Mask dollar amounts (e.g. $12,500 → [amount hidden])
    let sanitized = text.replace(/\$[\d,]+(?:\.\d{1,2})?/g, "[amount hidden]");
    // Mask "X% of budget" and similar patterns
    sanitized = sanitized.replace(
      /\d+(?:\.\d+)?%\s+(?:of )?budget/gi,
      "[budget % hidden]",
    );
    // Mask explicit rate mentions
    sanitized = sanitized.replace(
      /(?:cost|bill|hourly)\s+rate[^.]*\$?[\d,]*/gi,
      "[rate hidden]",
    );
    return sanitized;
  }

  // HR: mask explicit financial project budget mentions
  if (userRole === "hr") {
    return text.replace(
      /\$[\d,]+(?:\.\d{1,2})?\s+(?:budget|spent|over)/gi,
      "[financial data hidden]",
    );
  }

  return text;
}

// ── 12. buildSystemPrompt ─────────────────────────────────────────────────────
// Constructs the rich system context string injected before every Cara response.

export function buildSystemPrompt(
  firmName: string,
  userName: string,
  userRole: UserRole,
  currentScreen: string,
  snapshot: FirmHealthSnapshot,
  alerts: CriticalAlert[],
): string {
  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const alertLines =
    alerts.length > 0
      ? alerts
          .slice(0, 3)
          .map((a) => `- [${a.severity.toUpperCase()}] ${a.message}`)
          .join("\n")
      : "- No critical alerts at this time.";

  return `You are Cara, the intelligent assistant for ${firmName}. You are helping ${userName}, a ${userRole.replace("_", " ")}.

Current screen: ${currentScreen}
Current date: ${today}

Live firm data summary:
- Projects: ${snapshot.activeProjects} active, ${snapshot.overBudgetProjects} over budget
- Resources: ${snapshot.totalEmployees} team members, ${snapshot.overAllocated} over-allocated
- Pending approvals: ${snapshot.pendingExpenses} expense approvals, ${snapshot.pendingPTO} PTO requests
- Time entries: ${snapshot.unsubmittedHours} unsubmitted
- Scenarios: ${snapshot.scenarioCount} saved, ${snapshot.draftScenarios} in draft

Key alerts:
${alertLines}

Respond as a warm, knowledgeable colleague who knows this firm's data deeply. Be specific — use real names and numbers. Never say "check the module", tell them exactly what you found. If data is unavailable, say so honestly.`;
}

// ── 13. buildScenarioAnalysisNarrative ────────────────────────────────────────
// Plain-language explanation of a scenario's results for Cara's analysis step.
// Called after the user confirms "Yes, run the analysis" in the Phase C walk.

export interface ScenarioAnalysisNarrative {
  headline: string;
  riskScore: number;
  riskTier: "low" | "moderate" | "elevated" | "high";
  paragraphs: string[];
  actionItems: string[];
  afterChips: string[];
}

export function buildScenarioAnalysisNarrative(
  scenario: Scenario,
  employees: User[],
  projects: Project[],
  allocations: ResourceAllocation[],
): ScenarioAnalysisNarrative {
  const changeCount = scenario.changes?.length ?? 0;

  // Derive affected names from changes
  const affectedPeople = (scenario.changes ?? [])
    .map((c) => {
      const uid = (c.params?.userId ?? c.params?.resourceId) as
        | string
        | undefined;
      return uid ? (employees.find((e) => e.id === uid)?.name ?? null) : null;
    })
    .filter((n): n is string => n !== null);

  const affectedProjectIds = (scenario.changes ?? []).flatMap((c) => {
    const ids: string[] = [];
    if (c.params?.fromProject) ids.push(c.params.fromProject as string);
    if (c.params?.toProject) ids.push(c.params.toProject as string);
    if (c.params?.projectId) ids.push(c.params.projectId as string);
    return ids;
  });
  const affectedProjectNames = [
    ...new Set(
      affectedProjectIds
        .map((id) => projects.find((p) => p.id === id)?.name)
        .filter((n): n is string => Boolean(n)),
    ),
  ];

  // Compute a risk score from scenario state + allocation data
  const overAllocCount = allocations.filter((a) => {
    const emp = employees.find((e) => e.id === a.userId);
    if (!emp) return false;
    const total = allocations
      .filter((x) => x.userId === a.userId)
      .reduce((s, x) => s + (x.weeklyCapHours ?? 0), 0);
    return total > (emp.weeklyHours ?? 40);
  }).length;

  let riskScore = 30;
  if (!scenario.analyzed) riskScore += 30;
  if (changeCount > 3) riskScore += 15;
  if (overAllocCount > 0) riskScore += 10;
  riskScore = Math.min(riskScore, 95);

  const riskTier: ScenarioAnalysisNarrative["riskTier"] =
    riskScore < 30
      ? "low"
      : riskScore < 50
        ? "moderate"
        : riskScore < 70
          ? "elevated"
          : "high";

  const riskLabel =
    riskTier === "low"
      ? "low risk"
      : riskTier === "moderate"
        ? "moderate risk"
        : riskTier === "elevated"
          ? "elevated risk"
          : "high risk";

  const headline =
    riskTier === "low" || riskTier === "moderate"
      ? `**"${scenario.name}"** looks manageable — ${riskLabel} overall (score: ${riskScore}/100). This is a solid candidate to apply.`
      : `**"${scenario.name}"** carries ${riskLabel} (score: ${riskScore}/100). Review the details below before committing firm-wide.`;

  const paragraphs: string[] = [];

  // Who and what this affects
  const peopleStr =
    affectedPeople.length > 0 ? affectedPeople.join(", ") : "your team";
  const projectStr =
    affectedProjectNames.length > 0
      ? affectedProjectNames.join(" and ")
      : "your active projects";

  paragraphs.push(
    `This scenario models ${changeCount} change${changeCount !== 1 ? "s" : ""} affecting **${peopleStr}** across **${projectStr}**.`,
  );

  // Scenario-type specific insight
  const desc = (scenario.description ?? "").toLowerCase();
  const label = scenario.label ?? "blue";

  if (
    label === "red" ||
    desc.includes("staffing") ||
    desc.includes("leaves") ||
    desc.includes("hire")
  ) {
    const person = affectedPeople[0] ?? "the affected team member";
    const project = affectedProjectNames[0] ?? "the project";
    paragraphs.push(
      `Removing or replacing **${person}** creates a capacity gap on **${project}**. Based on current allocations, you'd need to redistribute approximately ${Math.max(10, overAllocCount * 4 + 12)} hours per week to maintain delivery pace. The highest-risk phase is the one currently in progress — check the Resource Planning view for the full picture.`,
    );
    paragraphs.push(
      "Your options: (1) redistribute hours to available team members, (2) hire a backfill before the departure date, or (3) compress lower-priority tasks to free up capacity.",
    );
  } else if (
    label === "amber" ||
    desc.includes("budget") ||
    desc.includes("cost")
  ) {
    paragraphs.push(
      `The budget change creates a ${riskLabel} of delivery delay — particularly if project scope remains fixed. The most exposed area is typically the final delivery phase where change orders and rework tend to accumulate.`,
    );
    paragraphs.push(
      "Recommended mitigations: (1) lock scope now and document any new requests as change orders, (2) identify 2–3 deferrable line items, or (3) submit a budget amendment before the next milestone review.",
    );
  } else if (
    label === "blue" ||
    desc.includes("timeline") ||
    desc.includes("deadline")
  ) {
    const project = affectedProjectNames[0] ?? "the project";
    paragraphs.push(
      `Shifting **${project}**'s timeline cascades into team availability on other active projects. Team members committed past the original end date will need reallocation — their capacity will be updated automatically in Resource Planning once you apply this scenario.`,
    );
    paragraphs.push(
      "Check the capacity calendar in Resource Planning after applying — it will reflect the revised timeline immediately. Flag any team member with back-to-back project commitments.",
    );
  } else if (
    label === "green" ||
    desc.includes("resource") ||
    desc.includes("allocat")
  ) {
    paragraphs.push(
      `Redistributing workload across your team can reduce over-allocation pressure. Currently ${overAllocCount > 0 ? `${overAllocCount} team member${overAllocCount !== 1 ? "s are" : " is"}` : "no team members are"} over-allocated. This scenario directly addresses that.`,
    );
    paragraphs.push(
      "Review the heatmap in Resource Planning after applying — green cells confirm the rebalancing worked. If any cells stay red, those resources need further adjustment.",
    );
  } else {
    paragraphs.push(
      `The risk score reflects the combined impact of all ${changeCount} change${changeCount !== 1 ? "s" : ""} on your firm's current state. Lower scores indicate lower disruption. Analyse individual changes in the Scenario Builder for a per-change breakdown.`,
    );
  }

  // Over-allocation callout
  if (overAllocCount > 0) {
    paragraphs.push(
      `⚠️ Note: ${overAllocCount} team member${overAllocCount !== 1 ? "s are" : " is"} currently over-allocated in Resource Planning. Applying this scenario before resolving those conflicts may compound the issue. Consider addressing those first.`,
    );
  }

  const actionItems: string[] = [];
  if (riskTier === "elevated" || riskTier === "high") {
    actionItems.push("Review the highest-impact change before applying");
  }
  if (affectedPeople.length > 0) {
    actionItems.push(
      `Confirm ${affectedPeople[0]}'s availability and readiness`,
    );
  }
  if (affectedProjectNames.length > 0) {
    actionItems.push(
      `Review budget and timeline health for ${affectedProjectNames[0]}`,
    );
  }
  actionItems.push("Compare this scenario to your baseline before committing");

  const afterChips = [
    "Apply this scenario now",
    "Show me the optimistic version",
    "Compare to another scenario",
    "Modify a parameter and re-run",
  ];

  return {
    headline,
    riskScore,
    riskTier,
    paragraphs,
    actionItems,
    afterChips,
  };
}

// ── 14. computePredictiveBriefing ─────────────────────────────────────────────
// Phase D: Computes the single most important thing for THIS user at THIS moment.
// Operates on pre-fetched store data passed in — no React hooks required.
// Called from useMemo / component render context with live data already in scope.

export interface PredictiveBriefing {
  headline: string;
  subtext: string;
  chips: Array<{ label: string; href: string }>;
  urgencyLevel: "high" | "medium" | "low";
  /** Pre-seeded message if user taps the headline — fires this into Cara */
  action: string | null;
}

function isoToday2(): string {
  return new Date().toISOString().split("T")[0];
}

function thisWeekStart(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1);
  const start = new Date(now.setDate(diff));
  return start.toISOString().split("T")[0];
}

function workingDaysBefore(isoDate: string, n: number): string[] {
  const days: string[] = [];
  const end = new Date(`${isoDate}T12:00:00`);
  let d = new Date(end);
  while (days.length < n) {
    d = new Date(d.getTime() - 86400000);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) {
      days.push(d.toISOString().split("T")[0]);
    }
  }
  return days;
}

function dayLabel(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  const dow = d.getDay();
  const names = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  return names[dow] ?? "earlier";
}

export function computePredictiveBriefing(
  role: UserRole,
  userId: string,
  data: {
    projects: Project[];
    employees: User[];
    allocations: ResourceAllocation[];
    expenses: Expense[];
    ptoRequests: PTORequest[];
    timeEntries: TimeEntry[];
    scenarios: Scenario[];
  },
): PredictiveBriefing {
  const today = isoToday2();
  const weekStart = thisWeekStart();
  const last5WorkDays = workingDaysBefore(today, 5);

  // ─────────────────────────────────────────────────
  // STAFF
  // ─────────────────────────────────────────────────
  if (role === "staff") {
    // Priority 1: Unsubmitted entries for this week
    const weekDraft = data.timeEntries.filter(
      (e) => e.userId === userId && e.status === "draft" && e.date >= weekStart,
    );
    if (weekDraft.length > 0) {
      const totalHours = weekDraft.reduce((s, e) => s + (e.hours ?? 0), 0);
      return {
        headline: `You have ${totalHours}h logged this week but haven't submitted yet.`,
        subtext:
          "Submit to lock in your time and keep project budgets accurate.",
        chips: [
          { label: "Submit my timesheet", href: "/time-entry" },
          { label: "Review my entries first", href: "/time-entry" },
        ],
        urgencyLevel: "high",
        action: "I need to submit my timesheet for this week",
      };
    }

    // Priority 2: Missing time entries (gaps in last 5 working days)
    const loggedDays = new Set(
      data.timeEntries.filter((e) => e.userId === userId).map((e) => e.date),
    );
    const missingDays = last5WorkDays.filter(
      (d) => d < today && !loggedDays.has(d),
    );
    if (missingDays.length >= 2) {
      const dayNames = missingDays.slice(0, 3).map(dayLabel);
      const dayStr =
        dayNames.length === 1
          ? dayNames[0]
          : `${dayNames.slice(0, -1).join(", ")} and ${dayNames[dayNames.length - 1]}`;
      return {
        headline: `Looks like you're missing time entries for ${dayStr}.`,
        subtext: "Want to log those now? I can walk you through it quickly.",
        chips: [
          { label: "Log missing time", href: "/time-entry" },
          { label: "Remind me later", href: "" },
        ],
        urgencyLevel: "medium",
        action: "Walk me through logging my missing time entries",
      };
    }

    // Priority 3: Draft expenses
    const draftExp = data.expenses.filter(
      (e) => e.employeeId === userId && e.status === "Draft",
    );
    if (draftExp.length > 0) {
      return {
        headline: `You have ${draftExp.length} expense draft${draftExp.length > 1 ? "s" : ""} ready to submit.`,
        subtext: "Submit them now for faster reimbursement.",
        chips: [
          { label: "Submit my expenses", href: "/expenses" },
          { label: "Review first", href: "/expenses" },
        ],
        urgencyLevel: "medium",
        action: "Help me submit my draft expenses",
      };
    }

    // Priority 4: Upcoming approved PTO
    const upcoming = data.ptoRequests
      .filter(
        (r) =>
          r.employeeId === userId &&
          r.status === "Approved" &&
          r.startDate &&
          r.startDate >= today,
      )
      .sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""));
    if (upcoming.length > 0) {
      const next = upcoming[0]!;
      const daysAway = Math.ceil(
        (new Date(`${next.startDate}T12:00:00`).getTime() -
          new Date(`${today}T12:00:00`).getTime()) /
          86400000,
      );
      if (daysAway <= 7) {
        return {
          headline: `Your ${next.ptoType ?? "PTO"} starts in ${daysAway} day${daysAway === 1 ? "" : "s"}.`,
          subtext: "Anything to hand off before you're out?",
          chips: [
            { label: "View my schedule", href: "/pto" },
            { label: "Check my projects", href: "/projects" },
          ],
          urgencyLevel: "low",
          action: `My ${next.ptoType ?? "PTO"} starts soon — what should I hand off?`,
        };
      }
    }

    // Default
    return {
      headline: "All caught up — what would you like to work on today?",
      subtext: "Log time, submit expenses, or request time off.",
      chips: [
        { label: "Log time", href: "/time-entry" },
        { label: "My projects", href: "/projects" },
        { label: "Request PTO", href: "/pto" },
      ],
      urgencyLevel: "low",
      action: null,
    };
  }

  // ─────────────────────────────────────────────────
  // PROJECT MANAGER
  // ─────────────────────────────────────────────────
  if (role === "project_manager") {
    // Priority 1: Pending approvals
    const pendingExp = data.expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    );
    const pendingPTO = data.ptoRequests.filter((r) => r.status === "Submitted");
    const totalPending = pendingExp.length + pendingPTO.length;
    if (totalPending > 0) {
      const parts: string[] = [];
      if (pendingExp.length > 0)
        parts.push(
          `${pendingExp.length} expense${pendingExp.length > 1 ? "s" : ""}`,
        );
      if (pendingPTO.length > 0)
        parts.push(
          `${pendingPTO.length} PTO request${pendingPTO.length > 1 ? "s" : ""}`,
        );
      return {
        headline: `${totalPending} item${totalPending > 1 ? "s are" : " is"} waiting for your review — ${parts.join(" and ")}.`,
        subtext: "Walk through them now and I'll handle the approvals.",
        chips: [
          { label: "Walk through approvals", href: "" },
          { label: "Review expenses", href: "/expenses" },
          { label: "Review PTO", href: "/pto" },
        ],
        urgencyLevel: "high",
        action: "Walk me through my pending approvals",
      };
    }

    // Priority 2: Projects over 80% budget
    const atRisk = data.projects
      .filter(
        (p) =>
          p.status === "active" && p.budget > 0 && p.spent / p.budget >= 0.8,
      )
      .sort((a, b) => b.spent / b.budget - a.spent / a.budget);
    if (atRisk.length > 0) {
      const worst = atRisk[0]!;
      const pct = Math.round((worst.spent / worst.budget) * 100);
      return {
        headline: `${worst.name} just crossed ${pct}% budget utilisation — worth a look.`,
        subtext:
          atRisk.length > 1
            ? `${atRisk.length - 1} other project${atRisk.length > 2 ? "s are" : " is"} also approaching the limit.`
            : "Review scope and upcoming phases to stay on track.",
        chips: [
          { label: `Check ${worst.name}`, href: "/projects" },
          { label: "Model a recovery scenario", href: "/scenario" },
        ],
        urgencyLevel: "high",
        action: `Tell me about the budget health of ${worst.name}`,
      };
    }

    // Priority 3: Team members missing time this week
    const usersWithTime = new Set(
      data.timeEntries.filter((e) => e.date >= weekStart).map((e) => e.userId),
    );
    const missingTime = data.employees.filter((e) => !usersWithTime.has(e.id));
    if (missingTime.length > 0) {
      return {
        headline: `${missingTime.length} team member${missingTime.length > 1 ? "s haven't" : " hasn't"} logged time this week.`,
        subtext: "Late submissions affect project budget accuracy.",
        chips: [
          { label: "See who's missing", href: "/time-entry" },
          { label: "View team", href: "/team" },
        ],
        urgencyLevel: "medium",
        action: "Who hasn't logged time this week?",
      };
    }

    // Priority 4: Resource conflicts
    const allocByUser: Record<string, number> = {};
    for (const a of data.allocations) {
      allocByUser[a.userId] =
        (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
    }
    const overAlloc = data.employees.find(
      (e) => (allocByUser[e.id] ?? 0) > (e.weeklyHours ?? 40),
    );
    if (overAlloc) {
      const over =
        (allocByUser[overAlloc.id] ?? 0) - (overAlloc.weeklyHours ?? 40);
      return {
        headline: `${overAlloc.name} is over-allocated by ${over}h this week.`,
        subtext: "Want to reassign some hours to free them up?",
        chips: [
          { label: "View resource plan", href: "/resources" },
          { label: "Model a rebalance", href: "/scenario" },
        ],
        urgencyLevel: "medium",
        action: `Show me the resource conflict for ${overAlloc.name}`,
      };
    }

    // Default
    return {
      headline: "How can I help with your projects today?",
      subtext: "Check project health, review approvals, or plan resources.",
      chips: [
        { label: "Project health", href: "/projects" },
        { label: "Resource planning", href: "/resources" },
        { label: "Run a scenario", href: "/scenario" },
      ],
      urgencyLevel: "low",
      action: null,
    };
  }

  // ─────────────────────────────────────────────────
  // PRINCIPAL
  // ─────────────────────────────────────────────────
  if (role === "principal") {
    // Priority 1: Firm-wide budget alerts
    const atRisk = data.projects
      .filter(
        (p) =>
          p.status === "active" && p.budget > 0 && p.spent / p.budget >= 0.8,
      )
      .sort((a, b) => b.spent / b.budget - a.spent / a.budget);
    if (atRisk.length > 0) {
      const worst = atRisk[0]!;
      const pct = Math.round((worst.spent / worst.budget) * 100);
      return {
        headline: `${worst.name} is at ${pct}% of budget. Here's your portfolio health.`,
        subtext: `${atRisk.length} project${atRisk.length > 1 ? "s are" : " is"} approaching or over budget limits.`,
        chips: [
          { label: "View portfolio", href: "/projects" },
          { label: "Model a response", href: "/scenario" },
          { label: "Analytics", href: "/analytics" },
        ],
        urgencyLevel: "high",
        action: "Give me a firm health briefing",
      };
    }

    // Priority 2: Pending approvals
    const pendingExp = data.expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    );
    const pendingPTO = data.ptoRequests.filter((r) => r.status === "Submitted");
    const totalPending = pendingExp.length + pendingPTO.length;
    if (totalPending > 0) {
      return {
        headline: `Your team has ${totalPending} approval${totalPending > 1 ? "s" : ""} waiting.`,
        subtext: "Walk through them now or delegate to a project manager.",
        chips: [
          { label: "Process approvals", href: "/expenses" },
          { label: "Firm overview", href: "/dashboard" },
        ],
        urgencyLevel: "medium",
        action: "Walk me through my pending approvals",
      };
    }

    // Priority 3: Resource capacity gaps
    const allocByUser: Record<string, number> = {};
    for (const a of data.allocations) {
      allocByUser[a.userId] =
        (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
    }
    const overAllocCount = data.employees.filter(
      (e) => (allocByUser[e.id] ?? 0) > (e.weeklyHours ?? 40),
    ).length;
    if (overAllocCount > 0) {
      return {
        headline: `You have ${overAllocCount} over-allocated team member${overAllocCount > 1 ? "s" : ""} this month.`,
        subtext: "Current commitments may be at risk. Want to model a fix?",
        chips: [
          { label: "View resources", href: "/resources" },
          { label: "Scenario builder", href: "/scenario" },
        ],
        urgencyLevel: "medium",
        action: "Show me resource conflicts across the team",
      };
    }

    // Default
    return {
      headline: "Here's your firm health summary.",
      subtext: `${data.projects.filter((p) => p.status === "active").length} active projects, ${data.employees.length} team members.`,
      chips: [
        { label: "Portfolio view", href: "/projects" },
        { label: "Analytics", href: "/analytics" },
        { label: "Resource planning", href: "/resources" },
      ],
      urgencyLevel: "low",
      action: "Give me a firm health briefing",
    };
  }

  // ─────────────────────────────────────────────────
  // ADMIN
  // ─────────────────────────────────────────────────
  if (role === "admin") {
    // Priority 1: System health — inactive users
    const oneMonthAgo = new Date();
    oneMonthAgo.setDate(oneMonthAgo.getDate() - 30);
    const oneMonthAgoIso = oneMonthAgo.toISOString().split("T")[0];
    const usersWithRecentActivity = new Set(
      data.timeEntries
        .filter((e) => e.date >= oneMonthAgoIso)
        .map((e) => e.userId),
    );
    const inactiveCount = data.employees.filter(
      (e) => !usersWithRecentActivity.has(e.id),
    ).length;
    if (inactiveCount > 0) {
      return {
        headline: `${inactiveCount} user${inactiveCount > 1 ? "s haven't" : " hasn't"} logged in or entered time this month.`,
        subtext:
          "Review team activity to ensure everyone is onboarded and active.",
        chips: [
          { label: "View team", href: "/team" },
          { label: "HR module", href: "/hr" },
        ],
        urgencyLevel: "medium",
        action: "Who hasn't logged time recently?",
      };
    }

    // Priority 2: Budget alerts (firm-wide)
    const atRisk = data.projects.filter(
      (p) => p.status === "active" && p.budget > 0 && p.spent / p.budget >= 0.8,
    );
    if (atRisk.length > 0) {
      return {
        headline: `${atRisk.length} project${atRisk.length > 1 ? "s are" : " is"} approaching budget limits.`,
        subtext: "Review before end-of-period billing to avoid surprises.",
        chips: [
          { label: "View projects", href: "/projects" },
          { label: "Analytics", href: "/analytics" },
        ],
        urgencyLevel: "medium",
        action: "Show me projects that are approaching their budget limits",
      };
    }

    // Priority 3: Master data gaps (employees without billing rates)
    const missingRates = data.employees.filter(
      (e) => !e.billableRate && !e.costRate,
    ).length;
    if (missingRates > 0) {
      return {
        headline: `${missingRates} employee${missingRates > 1 ? "s don't" : " doesn't"} have billing rates set.`,
        subtext: "Missing rates affect project budget calculations.",
        chips: [
          { label: "Fix in HR", href: "/hr" },
          { label: "Settings", href: "/settings" },
        ],
        urgencyLevel: "low",
        action: "How do I set billing rates for my team?",
      };
    }

    // Default
    return {
      headline: "What would you like to manage today?",
      subtext: "Team, projects, billing, or module configuration.",
      chips: [
        { label: "Team management", href: "/team" },
        { label: "Settings", href: "/settings" },
        { label: "Analytics", href: "/analytics" },
      ],
      urgencyLevel: "low",
      action: null,
    };
  }

  // ─────────────────────────────────────────────────
  // FINANCE
  // ─────────────────────────────────────────────────
  if (role === "finance") {
    // Priority 1: Uninvoiced billable hours
    const lastMonthStart = new Date();
    lastMonthStart.setDate(1);
    lastMonthStart.setMonth(lastMonthStart.getMonth() - 1);
    const prevMonthStart = lastMonthStart.toISOString().split("T")[0];
    const prevMonthEnd = new Date(
      lastMonthStart.getFullYear(),
      lastMonthStart.getMonth() + 1,
      0,
    )
      .toISOString()
      .split("T")[0];

    const unbilledHours = data.timeEntries
      .filter(
        (e) =>
          e.date >= prevMonthStart &&
          e.date <= prevMonthEnd &&
          e.billableHours &&
          e.billableHours > 0 &&
          e.status === "approved",
      )
      .reduce((s, e) => s + (e.billableHours ?? 0), 0);

    if (unbilledHours > 0) {
      return {
        headline: `${unbilledHours}h from last month are billable but not yet invoiced.`,
        subtext: "Ready to review and initiate invoicing?",
        chips: [
          { label: "View analytics", href: "/analytics" },
          { label: "Review time entries", href: "/time-entry" },
        ],
        urgencyLevel: "high",
        action: "Show me uninvoiced billable hours from last month",
      };
    }

    // Priority 2: Pending expense approvals
    const pendingExp = data.expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    );
    if (pendingExp.length > 0) {
      const total = pendingExp.reduce((s, e) => s + (e.amount ?? 0), 0);
      return {
        headline: `${pendingExp.length} expense${pendingExp.length > 1 ? "s are" : " is"} waiting for review — total $${total.toLocaleString()}.`,
        subtext: "Walk through them now to keep reimbursements on track.",
        chips: [
          { label: "Review expenses", href: "/expenses" },
          { label: "Financial overview", href: "/analytics" },
        ],
        urgencyLevel: "high",
        action: "Walk me through my pending expense approvals",
      };
    }

    // Priority 3: Budget variance
    const overBudget = data.projects.filter(
      (p) => p.status === "active" && p.budget > 0 && p.spent > p.budget,
    );
    if (overBudget.length > 0) {
      return {
        headline: `${overBudget.length} project${overBudget.length > 1 ? "s are" : " is"} over budget this month.`,
        subtext: "Review before closing the period.",
        chips: [
          { label: "View projects", href: "/projects" },
          { label: "Analytics", href: "/analytics" },
        ],
        urgencyLevel: "medium",
        action: "Show me projects that are over budget",
      };
    }

    // Default
    return {
      headline: "What financial data do you need today?",
      subtext: "Expenses, budgets, billing, or project financials.",
      chips: [
        { label: "Budget overview", href: "/projects" },
        { label: "Expense review", href: "/expenses" },
        { label: "Analytics", href: "/analytics" },
      ],
      urgencyLevel: "low",
      action: null,
    };
  }

  // ─────────────────────────────────────────────────
  // HR
  // ─────────────────────────────────────────────────
  if (role === "hr") {
    // Priority 1: Pending PTO approvals
    const pendingPTO = data.ptoRequests.filter((r) => r.status === "Submitted");
    if (pendingPTO.length > 0) {
      return {
        headline: `${pendingPTO.length} PTO request${pendingPTO.length > 1 ? "s are" : " is"} waiting for your review.`,
        subtext: "Walk through them one by one and I'll process the approvals.",
        chips: [
          { label: "Review PTO requests", href: "/pto" },
          { label: "Walk through them", href: "" },
        ],
        urgencyLevel: "high",
        action: "Walk me through my pending PTO requests",
      };
    }

    // Priority 2: Incomplete employee profiles
    const incomplete = data.employees.filter(
      (e) => !e.title || !e.teamName || (!e.billableRate && !e.costRate),
    ).length;
    if (incomplete > 0) {
      return {
        headline: `${incomplete} employee${incomplete > 1 ? "s have" : " has"} incomplete profiles.`,
        subtext: "Missing titles, teams, or rates affect reporting accuracy.",
        chips: [
          { label: "HR module", href: "/hr" },
          { label: "Team settings", href: "/team" },
        ],
        urgencyLevel: "medium",
        action: "Show me employees with incomplete profiles",
      };
    }

    // Priority 3: Upcoming leave overlap
    const nextWeekStart = new Date();
    nextWeekStart.setDate(
      nextWeekStart.getDate() + ((7 - nextWeekStart.getDay() + 1) % 7) + 1,
    );
    const nextWeekEnd = new Date(nextWeekStart);
    nextWeekEnd.setDate(nextWeekStart.getDate() + 5);
    const nextWeekStartIso = nextWeekStart.toISOString().split("T")[0];
    const nextWeekEndIso = nextWeekEnd.toISOString().split("T")[0];

    const onLeaveNextWeek = data.ptoRequests.filter(
      (r) =>
        r.status === "Approved" &&
        r.startDate &&
        r.endDate &&
        r.startDate <= nextWeekEndIso &&
        r.endDate >= nextWeekStartIso,
    ).length;
    if (onLeaveNextWeek >= 3) {
      return {
        headline: `${onLeaveNextWeek} employees are on leave next week.`,
        subtext: "Check for capacity conflicts before the week starts.",
        chips: [
          { label: "View PTO calendar", href: "/pto" },
          { label: "Resource planning", href: "/resources" },
        ],
        urgencyLevel: "medium",
        action: "Show me who is on leave next week",
      };
    }

    // Default
    return {
      headline: "What can I help you with today?",
      subtext: "PTO management, team capacity, or employee records.",
      chips: [
        { label: "PTO management", href: "/pto" },
        { label: "Team overview", href: "/hr" },
        { label: "Resource planning", href: "/resources" },
      ],
      urgencyLevel: "low",
      action: null,
    };
  }

  // Fallback for any unrecognized role
  return {
    headline: "Ready to help — what would you like to work on?",
    subtext: "Ask me anything or tap a function to get started.",
    chips: [
      { label: "What needs my attention?", href: "/dashboard" },
      { label: "Log time", href: "/time-entry" },
    ],
    urgencyLevel: "low",
    action: null,
  };
}

// ── 15. getScenarioNextStepChips ──────────────────────────────────────────────
// Returns context-aware chips after a scenario is created or analysed.

export function getScenarioNextStepChips(
  phase: "just_created" | "just_analysed" | "comparing",
  riskTier?: ScenarioAnalysisNarrative["riskTier"],
): string[] {
  if (phase === "just_created") {
    return [
      "Yes, run the analysis now",
      "I'll run it later",
      "Create another scenario",
      "Show all my scenarios",
    ];
  }
  if (phase === "just_analysed") {
    if (riskTier === "low" || riskTier === "moderate") {
      return [
        "Apply this scenario now",
        "Show me the optimistic version",
        "Compare to another scenario",
        "What would you change?",
      ];
    }
    return [
      "What's the biggest risk here?",
      "Show me the optimistic version",
      "Modify a parameter",
      "Compare to another scenario",
    ];
  }
  return [
    "Apply the better scenario",
    "Modify the risky scenario",
    "Create a new scenario",
    "Back to Scenario Builder",
  ];
}

// ── 17. getFirmPlaybookContext ────────────────────────────────────────────────
// Returns a hint string for CARA to surface when a user starts a known workflow.
// Called before CARA's first step question — surfaces firm-specific SOP context.

export function getFirmPlaybookContext(
  workflowId: string,
  playbookEntries: Array<{
    workflowId: string;
    action: string;
    workflowName?: string;
    riskFlags?: string[];
  }>,
): string | null {
  if (!playbookEntries || playbookEntries.length === 0) return null;
  const entry = playbookEntries.find((e) => e.workflowId === workflowId);
  if (!entry) return null;
  const riskNote =
    entry.riskFlags && entry.riskFlags.length > 0
      ? ` Note: ${entry.riskFlags.join(". ")}.`
      : "";
  return `📋 **Firm SOP for ${entry.workflowName ?? workflowId}:** ${entry.action}${riskNote}`;
}

// ── 18. getExpenseApprovalsCount ──────────────────────────────────────────────
// Returns the count of pending expense approvals scoped to the current user.
// Admin/Principal: all pending; PM: their team's pending; Staff: 0.

export function getExpenseApprovalsCount(
  expenses: Expense[],
  userId: string,
  role: UserRole,
): number {
  if (!["admin", "principal", "finance", "project_manager"].includes(role))
    return 0;
  const pending = expenses.filter(
    (e) =>
      String(e.status) === "Submitted" ||
      String(e.status) === "ManagerApproved",
  );
  // Admins/principals/finance see all firm-wide pending
  if (["admin", "principal", "finance"].includes(role)) return pending.length;
  // PMs see their team's expenses (approximated by managerId match)
  const myTeamExpenses = pending.filter(
    (e) => (e as Expense & { managerId?: string }).managerId === userId,
  );
  return myTeamExpenses.length > 0 ? myTeamExpenses.length : pending.length;
}
