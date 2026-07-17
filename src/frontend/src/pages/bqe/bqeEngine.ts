// ─────────────────────────────────────────────────────────────────────────────
// BQE Scenario Planning Engine
// Pure TypeScript functions — no React, no side effects
// Isolated from existing Scenario Builder
// ─────────────────────────────────────────────────────────────────────────────

import type {
  BQEActivity,
  BQEAllocation,
  BQECapacityResult,
  BQEDataMart,
  BQEResource,
  BQESkillMatch,
  BQETask,
  BQEWhatIfChange,
} from "./bqeTypes";

// ─────────────────────────────────────────────────────────────────────────────
// Re-exported engine types (new types defined in this file)
// ─────────────────────────────────────────────────────────────────────────────

export interface BQEScenarioState {
  resources: BQEResource[];
  allocations: BQEAllocation[];
  tasks: BQETask[];
  changes: BQEWhatIfChange[];
}

export interface BQEScenarioComparison {
  capacityDelta: Record<string, number>; // resourceId → capacity change
  allocationDelta: number; // total allocated hours delta
  utilizationDelta: number; // average utilization pct delta
  overAllocatedBefore: number; // count of over-allocated resources before
  overAllocatedAfter: number;
  skillCoverageBefore: number; // pct of activities fully skill-matched
  skillCoverageAfter: number;
  riskScore: number; // 0-100, lower is better
  recommendations: string[];
}

export interface GanttRow {
  id: string;
  label: string;
  type: "project" | "phase" | "task" | "resource";
  startDate: string;
  endDate: string;
  progress: number;
  resourceId?: string;
  color: string;
  dependencies?: string[];
}

export interface HeatmapCell {
  resourceId: string;
  resourceName: string;
  weekLabel: string;
  weekStart: string;
  utilization: number;
  allocatedHours: number;
  availableHours: number;
  overAllocated: boolean;
}

export interface CapacityDemandPoint {
  weekLabel: string;
  weekStart: string;
  totalCapacity: number;
  totalDemand: number;
  surplus: number;
  deficitResources: string[];
}

export interface SkillCoverageRow {
  activityId: string;
  activityName: string;
  requiredSkills: string[];
  fullyCoveredBy: string[];
  partiallyCoveredBy: string[];
  notCoveredBy: string[];
  coveragePct: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal date helpers
// ─────────────────────────────────────────────────────────────────────────────

function parseDate(iso: string): Date {
  return new Date(iso);
}

/** Count calendar weeks (Mon–Sun) overlapping [start, end] */
function countWeeksInPeriod(start: Date, end: Date): number {
  if (end <= start) return 0;
  const msPerWeek = 7 * 24 * 60 * 60 * 1000;
  const diff = end.getTime() - start.getTime();
  return Math.max(diff / msPerWeek, 1 / 7); // at least a fraction
}

/** Short date label like "Apr 21" for chart axes */
function weekLabel(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Return the Monday of the week containing `date` */
function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Add N weeks to a date */
function addWeeks(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n * 7);
  return d;
}

/** Check if two date ranges overlap [s1,e1] ∩ [s2,e2] */
function rangesOverlap(s1: Date, e1: Date, s2: Date, e2: Date): boolean {
  return s1 < e2 && e1 > s2;
}

/** Sum PTO hours in [periodStart, periodEnd] */
function sumPtoInPeriod(
  resource: BQEResource,
  periodStart: Date,
  periodEnd: Date,
): number {
  return resource.ptoBlocks.reduce((sum, pto) => {
    const ps = parseDate(pto.startDate);
    const pe = parseDate(pto.endDate);
    if (rangesOverlap(ps, pe, periodStart, periodEnd)) {
      // Proportion of PTO block that falls within period
      const overlapStart = ps < periodStart ? periodStart : ps;
      const overlapEnd = pe > periodEnd ? periodEnd : pe;
      const overlapDays =
        (overlapEnd.getTime() - overlapStart.getTime()) / 86400000;
      const totalDays = (pe.getTime() - ps.getTime()) / 86400000 || 1;
      return sum + pto.hours * (overlapDays / totalDays);
    }
    return sum;
  }, 0);
}

// ─────────────────────────────────────────────────────────────────────────────
// A. CAPACITY MODEL
// ─────────────────────────────────────────────────────────────────────────────

export function computeCapacity(
  resource: BQEResource,
  allocations: BQEAllocation[],
  periodStart: string,
  periodEnd: string,
): BQECapacityResult {
  const ps = parseDate(periodStart);
  const pe = parseDate(periodEnd);

  const weeks = countWeeksInPeriod(ps, pe);
  const standardHours = resource.standardHoursPerWeek * weeks;
  const ptoHours = sumPtoInPeriod(resource, ps, pe);

  const allocatedHours = allocations
    .filter((a) => {
      if (a.resourceId !== resource.employeeId) return false;
      const as = parseDate(a.startDate);
      const ae = parseDate(a.endDate);
      return rangesOverlap(as, ae, ps, pe);
    })
    .reduce((sum, a) => {
      // Proportional hours for the overlapping portion of the allocation
      const as = parseDate(a.startDate);
      const ae = parseDate(a.endDate);
      const overlapStart = as < ps ? ps : as;
      const overlapEnd = ae > pe ? pe : ae;
      const overlapWeeks = countWeeksInPeriod(overlapStart, overlapEnd);
      const totalWeeks = countWeeksInPeriod(as, ae) || 1;
      return sum + a.allocatedHours * (overlapWeeks / totalWeeks);
    }, 0);

  const workableHours = Math.max(standardHours - ptoHours, 0);
  const availableCapacity = Math.max(workableHours - allocatedHours, 0);
  const utilizationPct =
    workableHours > 0
      ? Math.min(Math.max((allocatedHours / workableHours) * 100, 0), 200)
      : 0;
  const overAllocated = availableCapacity <= 0 || utilizationPct > 100;

  return {
    resourceId: resource.employeeId,
    resourceName: resource.name,
    standardHours,
    ptoHours,
    allocatedHours,
    availableCapacity,
    utilizationPct,
    overAllocated,
  };
}

export function computeAllCapacities(
  mart: BQEDataMart,
  periodStart: string,
  periodEnd: string,
): BQECapacityResult[] {
  return mart.resources
    .map((r) => computeCapacity(r, mart.allocations, periodStart, periodEnd))
    .sort((a, b) => b.utilizationPct - a.utilizationPct);
}

// ─────────────────────────────────────────────────────────────────────────────
// B. SKILL-BASED MATCHING
// ─────────────────────────────────────────────────────────────────────────────

export function computeSkillMatch(
  resource: BQEResource,
  activity: BQEActivity,
): BQESkillMatch {
  const matchedSkills = resource.skills.filter((s) =>
    activity.skillTags.includes(s),
  );
  const missingSkills = activity.skillTags.filter(
    (s) => !resource.skills.includes(s),
  );
  const matchScore =
    (matchedSkills.length / Math.max(activity.skillTags.length, 1)) * 100;

  let rateCategory: BQESkillMatch["rateCategory"];
  if (resource.billRate < activity.billRate * 0.8) {
    rateCategory = "low";
  } else if (resource.billRate > activity.billRate * 1.2) {
    rateCategory = "high";
  } else {
    rateCategory = "mid";
  }

  return {
    resourceId: resource.employeeId,
    resourceName: resource.name,
    activityId: activity.activityId,
    activityName: activity.name,
    matchScore,
    matchedSkills,
    missingSkills,
    costRate: resource.costRate,
    billRate: resource.billRate,
    rateCategory,
  };
}

export function findBestMatches(
  activity: BQEActivity,
  resources: BQEResource[],
  topN = 5,
): BQESkillMatch[] {
  return resources
    .map((r) => computeSkillMatch(r, activity))
    .sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return a.billRate - b.billRate; // lower cost preferred for equal skill
    })
    .slice(0, topN);
}

export function findAllSkillMatches(
  mart: BQEDataMart,
): Map<string, BQESkillMatch[]> {
  const result = new Map<string, BQESkillMatch[]>();
  for (const activity of mart.activities) {
    result.set(activity.activityId, findBestMatches(activity, mart.resources));
  }
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// C. WHAT-IF MODELING ENGINE
// ─────────────────────────────────────────────────────────────────────────────

export function applyWhatIfChange(
  state: BQEScenarioState,
  change: BQEWhatIfChange,
): BQEScenarioState {
  switch (change.changeType) {
    case "shift_allocation": {
      const after = change.after as {
        startDate?: string;
        endDate?: string;
        deltaDays?: number;
      };
      const allocations = state.allocations.map((a) => {
        if (a.allocationId !== change.entityId) return a;
        if (after.startDate !== undefined && after.endDate !== undefined) {
          return { ...a, startDate: after.startDate, endDate: after.endDate };
        }
        if (typeof after.deltaDays === "number") {
          const s = new Date(a.startDate);
          const e = new Date(a.endDate);
          s.setDate(s.getDate() + after.deltaDays);
          e.setDate(e.getDate() + after.deltaDays);
          return {
            ...a,
            startDate: s.toISOString().slice(0, 10),
            endDate: e.toISOString().slice(0, 10),
          };
        }
        return a;
      });
      return { ...state, allocations, changes: [...state.changes, change] };
    }
    case "reassign_resource": {
      const after = change.after as { resourceId: string };
      const allocations = state.allocations.map((a) =>
        a.allocationId === change.entityId
          ? { ...a, resourceId: after.resourceId }
          : a,
      );
      return { ...state, allocations, changes: [...state.changes, change] };
    }
    case "change_skill": {
      const after = change.after as { skills: string[] };
      const resources = state.resources.map((r) =>
        r.employeeId === change.entityId ? { ...r, skills: after.skills } : r,
      );
      return { ...state, resources, changes: [...state.changes, change] };
    }
    case "add_task": {
      const newTask = change.after as unknown as BQETask;
      return {
        ...state,
        tasks: [...state.tasks, newTask],
        changes: [...state.changes, change],
      };
    }
    case "remove_task": {
      const tasks = state.tasks.filter((t) => t.taskId !== change.entityId);
      return { ...state, tasks, changes: [...state.changes, change] };
    }
    default:
      return state;
  }
}

export function undoWhatIfChange(
  state: BQEScenarioState,
  changeIndex: number,
): BQEScenarioState {
  const change = state.changes[changeIndex];
  if (!change) return state;

  // Rebuild state by replaying all changes except the one at changeIndex
  const remaining = state.changes.filter((_, i) => i !== changeIndex);

  // Build an initial state from before all changes by reversing the targeted change
  const restoreChange: BQEWhatIfChange = {
    changeType: change.changeType,
    entityId: change.entityId,
    before: change.after,
    after: change.before,
    description: `Undo: ${change.description}`,
  };

  // Apply the inverse on current state (minus the removed change tracking)
  const stateWithoutChange: BQEScenarioState = { ...state, changes: remaining };
  return applyWhatIfChange(stateWithoutChange, restoreChange);
}

// ─────────────────────────────────────────────────────────────────────────────
// Scenario comparison helpers
// ─────────────────────────────────────────────────────────────────────────────

function skillCoverageForState(
  state: BQEScenarioState,
  mart: BQEDataMart,
): number {
  if (mart.activities.length === 0) return 100;
  let fullyCovered = 0;
  for (const activity of mart.activities) {
    const hasFull = state.resources.some((r) =>
      activity.skillTags.every((s) => r.skills.includes(s)),
    );
    if (hasFull) fullyCovered++;
  }
  return (fullyCovered / mart.activities.length) * 100;
}

function avgUtilization(state: BQEScenarioState, _mart: BQEDataMart): number {
  if (state.resources.length === 0) return 0;
  const now = new Date().toISOString().slice(0, 10);
  const futureEnd = new Date();
  futureEnd.setDate(futureEnd.getDate() + 90);
  const end = futureEnd.toISOString().slice(0, 10);
  const capacities = state.resources.map((r) =>
    computeCapacity(r, state.allocations, now, end),
  );
  const total = capacities.reduce((s, c) => s + c.utilizationPct, 0);
  return total / capacities.length;
}

export function compareScenarios(
  baseState: BQEScenarioState,
  altState: BQEScenarioState,
  mart: BQEDataMart,
): BQEScenarioComparison {
  const now = new Date().toISOString().slice(0, 10);
  const futureEnd = new Date();
  futureEnd.setDate(futureEnd.getDate() + 90);
  const end = futureEnd.toISOString().slice(0, 10);

  // Capacity delta per resource
  const capacityDelta: Record<string, number> = {};
  for (const r of mart.resources) {
    const base = computeCapacity(r, baseState.allocations, now, end);
    const alt = computeCapacity(r, altState.allocations, now, end);
    capacityDelta[r.employeeId] =
      alt.availableCapacity - base.availableCapacity;
  }

  const baseAlloc = baseState.allocations.reduce(
    (s, a) => s + a.allocatedHours,
    0,
  );
  const altAlloc = altState.allocations.reduce(
    (s, a) => s + a.allocatedHours,
    0,
  );

  const baseUtil = avgUtilization(baseState, mart);
  const altUtil = avgUtilization(altState, mart);

  const baseCapacities = baseState.resources.map((r) =>
    computeCapacity(r, baseState.allocations, now, end),
  );
  const altCapacities = altState.resources.map((r) =>
    computeCapacity(r, altState.allocations, now, end),
  );

  const overAllocatedBefore = baseCapacities.filter(
    (c) => c.overAllocated,
  ).length;
  const overAllocatedAfter = altCapacities.filter(
    (c) => c.overAllocated,
  ).length;

  const skillCoverageBefore = skillCoverageForState(baseState, mart);
  const skillCoverageAfter = skillCoverageForState(altState, mart);

  const riskScore = computeScenarioRiskScore(altState, mart);

  // Generate recommendations based on comparison
  const recommendations: string[] = [];
  if (overAllocatedAfter < overAllocatedBefore) {
    recommendations.push(
      `Over-allocation reduced from ${overAllocatedBefore} to ${overAllocatedAfter} resources — staffing balance improved.`,
    );
  } else if (overAllocatedAfter > overAllocatedBefore) {
    recommendations.push(
      `Over-allocation increased to ${overAllocatedAfter} resources — consider redistributing workload.`,
    );
  }
  if (skillCoverageAfter > skillCoverageBefore) {
    recommendations.push(
      `Skill coverage improved by ${(skillCoverageAfter - skillCoverageBefore).toFixed(1)}% — more activities are fully staffed.`,
    );
  } else if (skillCoverageAfter < skillCoverageBefore) {
    recommendations.push(
      `Skill coverage dropped by ${(skillCoverageBefore - skillCoverageAfter).toFixed(1)}% — review resource skill assignments.`,
    );
  }
  if (altAlloc > baseAlloc) {
    recommendations.push(
      `Total allocated hours increased by ${(altAlloc - baseAlloc).toFixed(0)} hrs — ensure budget headroom is sufficient.`,
    );
  }
  if (riskScore > 70) {
    recommendations.push(
      "High risk score detected — address over-allocation and skill gaps before applying this scenario.",
    );
  } else if (riskScore < 30) {
    recommendations.push(
      "Low risk score — this scenario appears well-balanced and ready to apply.",
    );
  }

  return {
    capacityDelta,
    allocationDelta: altAlloc - baseAlloc,
    utilizationDelta: altUtil - baseUtil,
    overAllocatedBefore,
    overAllocatedAfter,
    skillCoverageBefore,
    skillCoverageAfter,
    riskScore,
    recommendations,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Risk Score
// ─────────────────────────────────────────────────────────────────────────────

export function computeScenarioRiskScore(
  state: BQEScenarioState,
  mart: BQEDataMart,
): number {
  const now = new Date().toISOString().slice(0, 10);
  const futureEnd = new Date();
  futureEnd.setDate(futureEnd.getDate() + 90);
  const end = futureEnd.toISOString().slice(0, 10);

  // Factor 1: Over-allocation (weight 0.35)
  const capacities = state.resources.map((r) =>
    computeCapacity(r, state.allocations, now, end),
  );
  const overAllocCount = capacities.filter((c) => c.overAllocated).length;
  const overAllocFactor =
    state.resources.length > 0
      ? (overAllocCount / state.resources.length) * 100
      : 0;

  // Factor 2: Skill gaps (weight 0.3)
  let totalSkillGapPct = 0;
  if (mart.activities.length > 0) {
    for (const activity of mart.activities) {
      const bestMatch = findBestMatches(activity, state.resources, 1)[0];
      const gapPct = bestMatch ? 100 - bestMatch.matchScore : 100;
      totalSkillGapPct += gapPct;
    }
    totalSkillGapPct /= mart.activities.length;
  }

  // Factor 3: Schedule conflicts (weight 0.2)
  // Detect resources double-booked (allocations on same resource overlapping same period)
  let conflictCount = 0;
  for (const r of state.resources) {
    const rAllocs = state.allocations
      .filter((a) => a.resourceId === r.employeeId)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    for (let i = 0; i < rAllocs.length - 1; i++) {
      const curr = rAllocs[i];
      const next = rAllocs[i + 1];
      if (curr.endDate > next.startDate) {
        conflictCount++;
      }
    }
  }
  const totalAllocs = state.allocations.length || 1;
  const scheduleFactor = Math.min((conflictCount / totalAllocs) * 100, 100);

  // Factor 4: Cost overrun (weight 0.15)
  // Compare total allocated cost vs total project budgets
  let totalAllocCost = 0;
  for (const a of state.allocations) {
    const resource = state.resources.find((r) => r.employeeId === a.resourceId);
    if (resource) totalAllocCost += a.allocatedHours * resource.costRate;
  }
  const totalBudget = mart.projects.reduce(
    (s, p) => s + p.budgets.laborBudget,
    0,
  );
  const costOverrunFactor =
    totalBudget > 0
      ? Math.min(
          Math.max(((totalAllocCost - totalBudget) / totalBudget) * 100, 0),
          100,
        )
      : 0;

  const riskScore =
    overAllocFactor * 0.35 +
    totalSkillGapPct * 0.3 +
    scheduleFactor * 0.2 +
    costOverrunFactor * 0.15;

  return Math.min(Math.max(Math.round(riskScore), 0), 100);
}

// ─────────────────────────────────────────────────────────────────────────────
// D. GANTT DATA GENERATOR
// ─────────────────────────────────────────────────────────────────────────────

// Hex colors only — Recharts does NOT render oklch() values
const GANTT_COLORS = [
  "#22c55e", // green
  "#14b8a6", // teal
  "#3b82f6", // blue
  "#f59e0b", // amber
  "#a855f7", // purple
  "#ef4444", // red
];

// Lighter variants for phase rows (+30% brightness approximation)
const GANTT_PHASE_COLORS = [
  "#4ade80", // green light
  "#2dd4bf", // teal light
  "#60a5fa", // blue light
  "#fcd34d", // amber light
  "#c084fc", // purple light
  "#fca5a5", // red light
];

// Even lighter variants for task rows
const GANTT_TASK_COLORS = [
  "#86efac", // green lighter
  "#5eead4", // teal lighter
  "#93c5fd", // blue lighter
  "#fde68a", // amber lighter
  "#d8b4fe", // purple lighter
  "#fecaca", // red lighter
];

export function buildGanttData(
  mart: BQEDataMart,
  filterResourceIds?: string[],
): GanttRow[] {
  const rows: GanttRow[] = [];

  mart.projects.forEach((project, projectIdx) => {
    const idx = projectIdx % GANTT_COLORS.length;
    const projectColor = GANTT_COLORS[idx] as string;
    const phaseColor = GANTT_PHASE_COLORS[idx] as string;
    const taskColor = GANTT_TASK_COLORS[idx] as string;

    // Project row
    const allTaskDates = project.tasks
      .flatMap((t) => [t.startDate, t.endDate])
      .sort();
    const projectStart =
      allTaskDates[0] ??
      project.phases[0]?.startDate ??
      new Date().toISOString().slice(0, 10);
    const projectEnd =
      allTaskDates[allTaskDates.length - 1] ??
      project.phases[project.phases.length - 1]?.endDate ??
      projectStart;

    const totalEstimated = project.tasks.reduce(
      (s, t) => s + t.estimatedHours,
      0,
    );
    const totalActual = mart.actuals
      .filter((a) => a.projectId === project.projectId)
      .reduce((s, a) => s + a.hoursLogged, 0);
    const projectProgress =
      totalEstimated > 0
        ? Math.min((totalActual / totalEstimated) * 100, 100)
        : 0;

    rows.push({
      id: `project_${project.projectId}`,
      label: project.name,
      type: "project",
      startDate: projectStart,
      endDate: projectEnd,
      progress: Math.round(projectProgress),
      color: projectColor,
    });

    // Phase rows
    for (const phase of project.phases) {
      rows.push({
        id: `phase_${phase.phaseId}`,
        label: `  ${phase.name}`,
        type: "phase",
        startDate: phase.startDate,
        endDate: phase.endDate,
        progress:
          phase.status === "completed"
            ? 100
            : phase.status === "in_progress"
              ? 50
              : 0,
        color: phaseColor,
      });

      // Task rows within this phase
      const phaseTasks = project.tasks.filter(
        (t) => t.phaseId === phase.phaseId,
      );
      for (const task of phaseTasks) {
        if (
          filterResourceIds &&
          !filterResourceIds.includes(task.assignedResourceId)
        ) {
          continue;
        }
        const resource = mart.resources.find(
          (r) => r.employeeId === task.assignedResourceId,
        );
        const taskProgress =
          task.estimatedHours > 0
            ? Math.min((task.actualHours / task.estimatedHours) * 100, 100)
            : 0;

        rows.push({
          id: `task_${task.taskId}`,
          label: `    ${task.name}${resource ? ` (${resource.name})` : ""}`,
          type: "task",
          startDate: task.startDate,
          endDate: task.endDate,
          progress: Math.round(taskProgress),
          resourceId: task.assignedResourceId,
          color: taskColor,
          dependencies: task.dependencies.map((d) => `task_${d}`),
        });
      }
    }
  });

  return rows;
}

// ─────────────────────────────────────────────────────────────────────────────
// E. HEATMAP DATA GENERATOR
// ─────────────────────────────────────────────────────────────────────────────

export function buildHeatmapData(
  mart: BQEDataMart,
  weeks: number,
): HeatmapCell[][] {
  const today = startOfWeek(new Date());

  // Build week boundaries
  const weekStarts: Date[] = [];
  for (let i = 0; i < weeks; i++) {
    weekStarts.push(addWeeks(today, i));
  }

  return mart.resources.map((resource) => {
    return weekStarts.map((ws) => {
      const we = addWeeks(ws, 1);
      const capacity = computeCapacity(
        resource,
        mart.allocations,
        ws.toISOString().slice(0, 10),
        we.toISOString().slice(0, 10),
      );

      return {
        resourceId: resource.employeeId,
        resourceName: resource.name,
        weekLabel: weekLabel(ws),
        weekStart: ws.toISOString().slice(0, 10),
        utilization: Math.round(capacity.utilizationPct),
        allocatedHours: Math.round(capacity.allocatedHours * 10) / 10,
        availableHours: Math.round(capacity.availableCapacity * 10) / 10,
        overAllocated: capacity.overAllocated,
      };
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// F. CAPACITY VS DEMAND CHART DATA
// ─────────────────────────────────────────────────────────────────────────────

export function buildCapacityDemandCurve(
  mart: BQEDataMart,
  weeks: number,
): CapacityDemandPoint[] {
  const today = startOfWeek(new Date());

  const points: CapacityDemandPoint[] = [];

  for (let i = 0; i < weeks; i++) {
    const ws = addWeeks(today, i);
    const we = addWeeks(ws, 1);
    const wsStr = ws.toISOString().slice(0, 10);
    const weStr = we.toISOString().slice(0, 10);

    let totalCapacity = 0;
    let totalDemand = 0;
    const deficitResources: string[] = [];

    for (const resource of mart.resources) {
      const capacity = computeCapacity(
        resource,
        mart.allocations,
        wsStr,
        weStr,
      );
      totalCapacity += resource.standardHoursPerWeek - capacity.ptoHours;
      totalDemand += capacity.allocatedHours;
      if (capacity.overAllocated) {
        deficitResources.push(resource.name);
      }
    }

    points.push({
      weekLabel: weekLabel(ws),
      weekStart: wsStr,
      totalCapacity: Math.round(totalCapacity * 10) / 10,
      totalDemand: Math.round(totalDemand * 10) / 10,
      surplus: Math.round((totalCapacity - totalDemand) * 10) / 10,
      deficitResources,
    });
  }

  return points;
}

// ─────────────────────────────────────────────────────────────────────────────
// G. SKILL COVERAGE MAP
// ─────────────────────────────────────────────────────────────────────────────

export function buildSkillCoverageMap(mart: BQEDataMart): SkillCoverageRow[] {
  return mart.activities.map((activity) => {
    const fullyCoveredBy: string[] = [];
    const partiallyCoveredBy: string[] = [];
    const notCoveredBy: string[] = [];

    for (const resource of mart.resources) {
      const matched = resource.skills.filter((s) =>
        activity.skillTags.includes(s),
      );
      if (activity.skillTags.length === 0) {
        // No skill requirements — everyone qualifies
        fullyCoveredBy.push(resource.name);
      } else if (matched.length === activity.skillTags.length) {
        fullyCoveredBy.push(resource.name);
      } else if (matched.length > 0) {
        partiallyCoveredBy.push(resource.name);
      } else {
        notCoveredBy.push(resource.name);
      }
    }

    const coveragePct =
      mart.resources.length > 0
        ? (fullyCoveredBy.length / mart.resources.length) * 100
        : 0;

    return {
      activityId: activity.activityId,
      activityName: activity.name,
      requiredSkills: activity.skillTags,
      fullyCoveredBy,
      partiallyCoveredBy,
      notCoveredBy,
      coveragePct: Math.round(coveragePct * 10) / 10,
    };
  });
}
