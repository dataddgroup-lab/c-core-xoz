import type { Project, User } from "@/hooks/useBackend";

// ── Change types ──────────────────────────────────────────────────────────────

export type ChangeType =
  | "move_resource"
  | "add_resource"
  | "remove_resource"
  | "adjust_availability"
  | "add_project"
  | "extend_deadline"
  | "resource_pto";

export interface ScenarioChange {
  id: string;
  type: ChangeType;
  description: string;
  params: Record<string, string | number>;
  conflict?: string;
}

export type ScenarioStatus = "Draft" | "Analyzing" | "Finalized" | "Archived";

export type ScenarioLabel =
  | "blue"
  | "green"
  | "amber"
  | "red"
  | "purple"
  | "teal";

export interface Scenario {
  id: string;
  name: string;
  createdAt: string;
  status: ScenarioStatus;
  changes: ScenarioChange[];
  analyzed: boolean;
  isBaseline?: boolean;
  winner?: boolean;
  // Extended metadata
  description?: string;
  label?: ScenarioLabel;
  archived?: boolean;
  pinned?: boolean;
  createdAt_ts?: number;
  duplicatedFrom?: string;
}

// ── Guided decision flow ──────────────────────────────────────────────────────

export type PlanningGoal =
  | "staff_new_project"
  | "departing_member"
  | "optimize_utilization"
  | "new_client"
  | "custom";

export interface ScenarioConstraints {
  goal: PlanningGoal;
  budgetLimit?: number;
  startDate?: string;
  endDate?: string;
  weeklyHoursAvailable?: number;
  riskTolerance: "conservative" | "balanced" | "aggressive";
}

// ── Analysis types ────────────────────────────────────────────────────────────

export interface RiskFlag {
  id: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  title: string;
  detail: string;
  action: string;
}

export interface Recommendation {
  id: string;
  priority: "high" | "medium" | "low";
  title: string;
  detail: string;
  actionRoute: string;
}

export interface ImpactAnalysis {
  utilizationDeltas: {
    user: User;
    before: number;
    after: number;
    delta: number;
  }[];
  projectHealth: {
    project: Project;
    budgetBefore: number;
    budgetAfter: number;
    riskDelta: "improved" | "worsened" | "unchanged";
  }[];
  skillGaps: {
    projectId: string;
    projectName: string;
    missingSkills: string[];
    matchScore: number;
  }[];
  riskFlags: RiskFlag[];
  recommendations: Recommendation[];
}

// ── Week heatmap ──────────────────────────────────────────────────────────────

export interface HeatmapCell {
  userId: string;
  userName: string;
  weekLabel: string;
  weekDate: string;
  allocatedHours: number;
  capacityHours: number;
  utilizationPct: number;
}

// ── Risk factor for radar chart ───────────────────────────────────────────────

export interface RiskRadarData {
  factor: string;
  score: number;
  fullMark: number;
}
