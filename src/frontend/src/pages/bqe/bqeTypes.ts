// ─────────────────────────────────────────────────────────────────────────────
// BQE Scenario Importer & Planner — Type Definitions
// Isolated namespace: all types prefixed with BQE
// DO NOT import from or mix with existing Scenario Builder types
// ─────────────────────────────────────────────────────────────────────────────

// ── Primitive sub-types ───────────────────────────────────────────────────────

export interface BQEPTOBlock {
  startDate: string; // ISO 8601 e.g. "2025-07-04"
  endDate: string;
  hours: number;
}

export interface BQEPhase {
  phaseId: string;
  name: string;
  startDate: string;
  endDate: string;
  status: "not_started" | "in_progress" | "completed" | "on_hold";
}

export interface BQETask {
  taskId: string;
  phaseId: string;
  name: string;
  assignedResourceId: string;
  estimatedHours: number;
  actualHours: number;
  startDate: string;
  endDate: string;
  dependencies: string[]; // taskId references
  status: "not_started" | "in_progress" | "completed" | "blocked";
}

export interface BQEBudget {
  totalBudget: number;
  laborBudget: number;
  expenseBudget: number;
  billedToDate: number;
  remainingBudget: number;
}

// ── Core domain entities ──────────────────────────────────────────────────────

export interface BQEResource {
  employeeId: string;
  name: string;
  role: string;
  skills: string[];
  standardHoursPerWeek: number;
  costRate: number;
  billRate: number;
  calendar: string; // e.g. "US Standard", "UK Standard"
  ptoBlocks: BQEPTOBlock[];
  importedAt: string;
}

export interface BQEActivity {
  activityId: string;
  name: string;
  skillTags: string[];
  costRate: number;
  billRate: number;
  minHours: number;
  customFields: Record<string, string>;
}

export interface BQEAllocation {
  allocationId: string;
  projectId: string;
  activityId: string;
  resourceId: string;
  startDate: string;
  endDate: string;
  allocatedHours: number;
  remainingHours: number;
  ptoDriven: boolean;
}

export interface BQEActual {
  timeEntryId: string;
  resourceId: string;
  projectId: string;
  activityId: string;
  date: string;
  hoursLogged: number;
  billable: boolean;
}

export interface BQEProject {
  projectId: string;
  name: string;
  phases: BQEPhase[];
  tasks: BQETask[];
  budgets: BQEBudget;
  importedAt: string;
}

// ── Data mart (the aggregate snapshot) ───────────────────────────────────────

export interface BQEDataMart {
  resources: BQEResource[];
  activities: BQEActivity[];
  allocations: BQEAllocation[];
  actuals: BQEActual[];
  projects: BQEProject[];
  importedAt: string;
  snapshotId: string;
}

// ── Import pipeline types ─────────────────────────────────────────────────────

export type BQEValidationSeverity = "error" | "warning";

export interface BQEValidationError {
  domain: "resources" | "activities" | "allocations" | "actuals" | "projects";
  row: number;
  field: string;
  message: string;
  severity: BQEValidationSeverity;
}

export interface BQEImportResult {
  success: boolean;
  errors: BQEValidationError[];
  warnings: BQEValidationError[];
  importedCounts: Record<string, number>;
  snapshotId: string;
  rollbackAvailable: boolean;
}

// ── Scenario types ────────────────────────────────────────────────────────────

export type BQEScenarioStatus = "draft" | "active" | "archived";

export interface BQEScenario {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  status: BQEScenarioStatus;
  dataMartSnapshot: BQEDataMart;
  editedAllocations: BQEAllocation[];
  editedResources: BQEResource[];
  editedTasks: BQETask[];
  tags: string[];
  notes: string;
}

// ── Analysis output types ─────────────────────────────────────────────────────

export interface BQECapacityResult {
  resourceId: string;
  resourceName: string;
  standardHours: number;
  ptoHours: number;
  allocatedHours: number;
  availableCapacity: number;
  utilizationPct: number;
  overAllocated: boolean;
}

export type BQESkillRateCategory = "low" | "mid" | "high";

export interface BQESkillMatch {
  resourceId: string;
  resourceName: string;
  activityId: string;
  activityName: string;
  matchScore: number; // 0–100
  matchedSkills: string[];
  missingSkills: string[];
  costRate: number;
  billRate: number;
  rateCategory: BQESkillRateCategory;
}

export type BQEWhatIfChangeType =
  | "shift_allocation"
  | "reassign_resource"
  | "change_skill"
  | "add_task"
  | "remove_task";

export interface BQEWhatIfChange {
  changeType: BQEWhatIfChangeType;
  entityId: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  description: string;
}

// ── Import wizard step state ──────────────────────────────────────────────────

export type BQEImportDomain =
  | "resources"
  | "activities"
  | "allocations"
  | "actuals"
  | "projects";

export interface BQEImportStep {
  domain: BQEImportDomain;
  label: string;
  description: string;
  required: boolean;
  completed: boolean;
  skipped: boolean;
  result?: {
    count: number;
    errors: number;
    warnings: number;
  };
}

export interface BQEFieldMapping {
  csvHeader: string;
  internalField: string;
  columnIndex: number;
  confidence: "exact" | "fuzzy" | "manual";
}

// ── Export plan types ─────────────────────────────────────────────────────────

export interface BQEExportManifest {
  exportedAt: string;
  snapshotId: string;
  scenarioId?: string;
  scenarioName?: string;
  version: string;
  domains: BQEImportDomain[];
  recordCounts: Record<string, number>;
  format: "json_reimport" | "csv_powerbi";
}
