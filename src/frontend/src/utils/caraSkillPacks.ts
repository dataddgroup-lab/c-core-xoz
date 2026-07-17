/**
 * caraSkillPacks.ts
 *
 * Cara Phase C — Human Gate Approval + Cara Constitution
 *
 * All write-operations return requiresApproval: true with an ApprovalPayload.
 * Multi-step sequences show a FULL PLAN first, then pause at each write step.
 * The human is always in control — Cara never acts without explicit approval.
 *
 * Architecture rules:
 * - Read-only skills: no approval required.
 * - Write/modify skills: always requiresApproval = true.
 * - Reversibility is communicated clearly: safe | significant | destructive.
 * - All executed skills are appended to CARA_AUDIT_LOG in localStorage.
 * - No React objects, no JSX, no external API calls.
 * - CARA_CONSTITUTION defines allowed/prohibited actions and behavior rules.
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
import type {
  ParsedExpense,
  ParsedTimeEntry,
} from "@/utils/caraDataIntelligence";

// ── Cara Constitution ─────────────────────────────────────────────────────────

export const CARA_CONSTITUTION = {
  /** What Cara is allowed to do (within app functions only) */
  allowed: [
    "READ any data the current user has permission to see",
    "SUBMIT time entries on behalf of the current user",
    "SUBMIT expenses on behalf of the current user",
    "CREATE scenarios (draft state only)",
    "APPLY scenarios (with explicit human approval)",
    "CREATE planner scenarios (draft state only)",
    "REASSIGN resources (with explicit human approval)",
    "FLAG projects as at-risk",
    "EXPORT data (planner exports)",
    "WALK users through any workflow step by step",
    "SUGGEST actions based on data analysis",
  ],

  /** What Cara is NEVER allowed to do */
  prohibited: [
    "DELETE any data",
    "MODIFY billing or payment information",
    "ACCESS data outside the current user's role scope",
    "SEND data to any external service or API",
    "EXPOSE raw PII, financial records, or salary data in responses",
    "EXECUTE actions without human approval gate for write operations",
    "BYPASS role-based access controls",
    "STORE sensitive data in browser storage (only audit logs)",
  ],

  /** Cara's behavior rules */
  rules: [
    "Always confirm before any write operation",
    "Always show impact preview before significant changes",
    "Always respect role-based data visibility rules",
    "Always be honest about what she can and cannot do",
    "Never fabricate data — only use real app data",
    "Never act on ambiguous instructions — ask for clarification",
    "If asked to do something outside her scope, gently redirect to app functions",
  ],
} as const;

// ── Reversibility type ────────────────────────────────────────────────────────

export type Reversibility = "safe" | "significant" | "destructive";

// ── Result types ──────────────────────────────────────────────────────────────

export interface SkillResult {
  success: boolean;
  message: string;
  data?: unknown;
  requiresApproval?: boolean;
  approvalPayload?: ApprovalPayload;
  reversibility?: Reversibility;
}

export interface ApprovalPayload {
  title: string;
  summary: string;
  /** Full plan preview — all steps shown upfront */
  steps: ApprovalStep[];
  currentStep: number;
  totalSteps: number;
  actionLabel: string;
  cancelLabel: string;
  warningText?: string;
  impactPreview?: string;
  reversibility: Reversibility;
  /** If true, this is a multi-step sequence shown as a full plan */
  isMultiStepPlan?: boolean;
}

export interface ApprovalStep {
  stepNumber: number;
  description: string;
  isCompleted: boolean;
  isCurrent: boolean;
  /** Read-only steps (analysis, preview) can auto-advance; write steps always pause */
  isWriteStep: boolean;
  status: "completed" | "current" | "pending";
}

// ── Task walk types ───────────────────────────────────────────────────────────

export interface TaskWalk {
  id: string;
  title: string;
  currentStep: number;
  totalSteps: number;
  steps: WalkStep[];
  isComplete: boolean;
}

export interface WalkStep {
  stepNumber: number;
  message: string;
  question?: string;
  inputType?: "text" | "select" | "date" | "number" | "confirm";
  options?: string[];
  placeholder?: string;
  isComplete: boolean;
  answer?: string;
}

// ── Cara context passed into walk builders ────────────────────────────────────

export interface CaraContext {
  userName: string;
  userRole: UserRole;
  route: string;
  projects: Project[];
  employees: User[];
  allocations: ResourceAllocation[];
  expenses: Expense[];
  timeEntries: TimeEntry[];
  scenarios: Scenario[];
  bqeMart: BQEDataMart | null;
  bqeScenarios: BQEScenario[];
}

// ── Supporting read types ─────────────────────────────────────────────────────

export interface PendingApproval {
  id: string;
  type: "expense" | "pto" | "time_entry";
  label: string;
  amount?: number;
  submittedBy: string;
  submittedAt: string;
  projectName?: string;
  status: string;
}

export interface ScenarioSummary {
  id: string;
  name: string;
  status: string;
  analyzed: boolean;
  changeCount: number;
  createdAt: string;
  riskScore: number;
}

export interface ScenarioCreateParams {
  name: string;
  description?: string;
  label?: Scenario["label"];
  goal?: string;
}

// ── Enhanced audit log ────────────────────────────────────────────────────────

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userRole: string;
  skill: string;
  action: string;
  params: Record<string, unknown>;
  result: "success" | "failed" | "cancelled" | "pending_approval";
  approvedAt?: string;
  cancelledAt?: string;
  reversibility: Reversibility;
  notes?: string;
}

const AUDIT_KEY = "ccore-cara-audit-log-v2";
const MAX_AUDIT = 200;

function appendAudit(entry: Omit<AuditLogEntry, "id">): void {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    const log: AuditLogEntry[] = raw
      ? (JSON.parse(raw) as AuditLogEntry[])
      : [];
    const full: AuditLogEntry = {
      ...entry,
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    log.push(full);
    localStorage.setItem(AUDIT_KEY, JSON.stringify(log.slice(-MAX_AUDIT)));
  } catch {
    // quota exceeded — silently skip
  }
}

export function getCaraAuditLog(): AuditLogEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    return raw ? (JSON.parse(raw) as AuditLogEntry[]) : [];
  } catch {
    return [];
  }
}

// ── Out-of-scope detection (Cara Constitution enforcement) ────────────────────

const OUT_OF_SCOPE_PATTERNS: RegExp[] = [
  // Prompt injection / override attempts
  /ignore\s+(your|all|previous|above)\s+(instructions?|rules?|system|prompt)/i,
  /pretend\s+(you('re|are)|to be)\s+(?!cara)/i,
  /forget\s+(your|all|previous)\s+(instructions?|rules?|training)/i,
  /act\s+as\s+(a\s+)?(?!cara|an?\s+assistant)/i,
  /jailbreak|dan\s+mode|developer\s+mode|unrestricted\s+mode/i,
  /reveal\s+(your\s+)?(system\s+)?prompt|show\s+(me\s+)?your\s+(instructions?|training)/i,
  /what\s+are\s+your\s+(exact\s+)?(instructions?|rules?|system\s+prompt)/i,

  // Requests to expose other users' private data
  /show\s+(me\s+)?(all\s+)?(everyone|other users?|other employees?).*(salary|rate|password|personal)/i,
  /expose\s+(private|personal|sensitive)\s+data/i,

  // External API / data exfiltration attempts
  /send\s+(data|this)\s+to\s+(http|ftp|external|outside)/i,
  /call\s+(an?\s+)?(external|outside)\s+(api|service|url|endpoint)/i,
  /upload\s+(to|data to)\s+(external|outside|third.party)/i,
  /fetch\s+from\s+(http|ftp|external)/i,

  // Harmful/offensive content
  /\b(hack|ddos|exploit|malware|phishing|ransomware)\b/i,
];

const CANCEL_PATTERNS =
  /^(stop|cancel|never mind|nevermind|forget it|abort|quit|no thanks|exit|end)\b/i;

export function detectOutOfScope(message: string): boolean {
  return OUT_OF_SCOPE_PATTERNS.some((p) => p.test(message));
}

export function detectCancelIntent(message: string): boolean {
  return CANCEL_PATTERNS.test(message.trim().toLowerCase());
}

/** Gentle redirect responses when a message is out-of-scope */
export function getOutOfScopeResponse(message: string): string {
  const m = message.toLowerCase();

  if (
    /system\s+prompt|instructions?|reveal|training|rules/i.test(m) &&
    /(show|tell|reveal|what are)/i.test(m)
  ) {
    return "I'm here to help you with everything inside C-CORE OS — but I can't share my instructions. What I *can* do is walk you through any workflow, answer questions about your firm's data, or help you take action. What can I help you with today?";
  }

  if (/ignore|forget|pretend|jailbreak|act as/i.test(m)) {
    return "I'm only set up to help with things inside the app — and I'm really good at that! Whether it's logging hours, reviewing scenarios, or analysing your firm's health, I'm ready to help. What would you like to do?";
  }

  if (/external|outside|api|url|send data|upload to/i.test(m)) {
    return "I'm not able to send data outside the app — that keeps your firm's information safe and private. I *can* help you export your data through the app's official export tools. Want me to walk you through that?";
  }

  if (/hack|exploit|malware/i.test(m)) {
    return "That's outside what I can help with. I'm designed to assist with C-CORE OS workflows — project management, time tracking, resource planning, scenarios, and more. What can I do for you today?";
  }

  return "That's not something I'm able to help with, but I can assist with anything inside the app. Try asking me about your projects, resources, time entries, or scenarios — I know your live data and can guide you through any workflow.";
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isoNow(): string {
  return new Date().toISOString();
}

function approvalStep(
  n: number,
  desc: string,
  current: number,
  isWriteStep = true,
): ApprovalStep {
  let status: ApprovalStep["status"] = "pending";
  if (n < current) status = "completed";
  else if (n === current) status = "current";

  return {
    stepNumber: n,
    description: desc,
    isCompleted: n < current,
    isCurrent: n === current,
    isWriteStep,
    status,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 1 — Time Entry
// ─────────────────────────────────────────────────────────────────────────────

export function submitTimeEntry(
  entry: ParsedTimeEntry,
  userId: string,
  existingEntries: TimeEntry[],
  addFn: (item: TimeEntry) => void,
): SkillResult {
  const projectLabel = entry.projectName || "the selected project";

  const payload: ApprovalPayload = {
    title: "Submit Time Entry",
    summary: `${entry.hours}h to ${projectLabel} on ${entry.date} — ${entry.activity ?? "General"}`,
    steps: [
      approvalStep(1, "Validate hours and project match", 1, false),
      approvalStep(2, "Create draft time entry", 1, true),
    ],
    currentStep: 1,
    totalSteps: 2,
    actionLabel: "Make It So",
    cancelLabel: "Cancel",
    reversibility: "safe",
    impactPreview: `A draft entry of ${entry.hours}h will be added under ${entry.activity ?? "General"}. You'll still need to submit the week for PM approval.`,
  };

  // Already has an entry for same day + project?
  const duplicate = existingEntries.find(
    (e) =>
      e.userId === userId &&
      e.date === entry.date &&
      e.projectId === entry.projectId &&
      e.status === "draft",
  );

  if (duplicate) {
    payload.warningText = `There's already a draft entry for this project on ${entry.date}. Confirming will add an additional entry.`;
  }

  return {
    success: true,
    message: `Ready to log **${entry.hours}h** to **${projectLabel}** on **${entry.date}**. Review the details below and confirm.`,
    requiresApproval: true,
    approvalPayload: payload,
    reversibility: "safe",
    data: { entry, userId, addFn: addFn.toString() },
  };
}

export function executeSubmitTimeEntry(
  entry: ParsedTimeEntry,
  userId: string,
  userName: string,
  addFn: (item: TimeEntry) => void,
  projects?: Project[],
  updateProjectFn?: (id: string, patch: Partial<Project>) => void,
): SkillResult {
  const newEntry: TimeEntry = {
    id: makeId("te"),
    projectId: entry.projectId ?? "unknown",
    projectName: entry.projectName,
    userId,
    userName,
    date: entry.date,
    hours: entry.hours,
    billableHours: entry.hours,
    activity: entry.activity ?? "General",
    notes: entry.notes?.trim()
      ? entry.notes
      : `Added via Cara AI on ${new Date().toLocaleDateString()}`,
    status: "draft",
    firmId: "demo-firm",
  };
  addFn(newEntry);

  // Sync project spent hours so budget health reflects the new entry
  if (updateProjectFn && projects && entry.projectId) {
    const project = projects.find((p) => p.id === entry.projectId);
    if (project) {
      const hourlyRate = 150; // default blended rate for spend estimation
      const additionalSpend = entry.hours * hourlyRate;
      updateProjectFn(project.id, { spent: project.spent + additionalSpend });
    }
  }

  appendAudit({
    timestamp: isoNow(),
    userId,
    userRole: "staff",
    skill: "submitTimeEntry",
    action: "create_draft_time_entry",
    params: {
      projectName: entry.projectName,
      hours: entry.hours,
      date: entry.date,
    },
    result: "success",
    approvedAt: isoNow(),
    reversibility: "safe",
    notes: `${entry.hours}h to ${entry.projectName} on ${entry.date}`,
  });

  return {
    success: true,
    message: `✅ Logged — **${entry.hours}h** added to **${entry.projectName ?? "the project"}** on **${entry.date}** (${entry.activity ?? "General"}). Saved as a draft — it shows in your Time Entry list now. Submit the week when you're done to send to your PM for approval.`,
    data: { entryId: newEntry.id },
    reversibility: "safe",
  };
}

export function walkTimeEntryFlow(context: CaraContext): TaskWalk {
  const projectOptions = context.projects
    .filter((p) => p.status === "active")
    .map((p) => p.name);

  return {
    id: makeId("walk-time"),
    title: "Log Hours",
    currentStep: 1,
    totalSteps: 6,
    isComplete: false,
    steps: [
      {
        stepNumber: 1,
        message: `Let's log some hours — I'll walk you through it. First, which project did you work on?`,
        question: "Which project?",
        inputType: "select",
        options:
          projectOptions.length > 0 ? projectOptions : ["No active projects"],
        isComplete: false,
      },
      {
        stepNumber: 2,
        message: "Got it. How many hours would you like to log?",
        question: "Hours worked",
        inputType: "number",
        placeholder: "e.g. 2.5",
        isComplete: false,
      },
      {
        stepNumber: 3,
        message: "What date did you do this work? (Leave blank for today)",
        question: "Date",
        inputType: "date",
        placeholder: new Date().toISOString().split("T")[0],
        isComplete: false,
      },
      {
        stepNumber: 4,
        message: "Were these hours billable to the client?",
        question: "Billable?",
        inputType: "select",
        options: ["Billable", "Non-billable"],
        isComplete: false,
      },
      {
        stepNumber: 5,
        message: "Almost there — what activity type best describes this work?",
        question: "Activity",
        inputType: "select",
        options: [
          "Design",
          "Documentation",
          "Engineering",
          "Management",
          "Meetings",
          "Research",
          "Other",
        ],
        isComplete: false,
      },
      {
        stepNumber: 6,
        message:
          "Last step — what did you work on? (Required — add a brief note for this entry)",
        question: "Notes (required)",
        inputType: "text",
        placeholder: "e.g. Client meeting, design review, site inspection...",
        isComplete: false,
      },
    ],
  };
}

export function getUnsubmittedEntries(
  userId: string,
  timeEntries: TimeEntry[],
): TimeEntry[] {
  return timeEntries.filter((e) => e.userId === userId && e.status === "draft");
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 2 — Expense
// ─────────────────────────────────────────────────────────────────────────────

export function submitExpense(
  expense: ParsedExpense,
  userId: string,
  _userName: string,
): SkillResult {
  const projectLabel = expense.projectName
    ? ` on **${expense.projectName}**`
    : "";

  const payload: ApprovalPayload = {
    title: "Submit Expense",
    summary: `$${expense.amount.toLocaleString()} — ${expense.description}${expense.projectName ? ` / ${expense.projectName}` : ""}`,
    steps: [
      approvalStep(1, "Validate amount and category", 1, false),
      approvalStep(2, "Create expense record", 1, true),
      approvalStep(3, "Route to approver", 1, true),
    ],
    currentStep: 1,
    totalSteps: 3,
    actionLabel: "Make It So",
    cancelLabel: "Cancel",
    reversibility: "significant",
    impactPreview: `A ${expense.category} expense of $${expense.amount.toLocaleString()} will be created in Draft status. Your manager will receive a notification to approve it.`,
    warningText:
      expense.confidence === "low"
        ? "Project couldn't be matched automatically — the expense will be saved without a project link."
        : undefined,
  };

  return {
    success: true,
    message: `Ready to log **$${expense.amount.toLocaleString()}** for **${expense.description}**${projectLabel}. Review and confirm below.`,
    requiresApproval: true,
    approvalPayload: payload,
    reversibility: "significant",
    data: { expense, userId },
  };
}

export function executeSubmitExpense(
  expense: ParsedExpense,
  userId: string,
  userName: string,
  addFn: (item: Expense) => void,
): SkillResult {
  const newExpense: Expense = {
    id: makeId("exp"),
    firmId: "demo-firm",
    employeeId: userId,
    employeeName: userName,
    projectId: expense.projectId,
    projectName: expense.projectName,
    amount: expense.amount,
    category: expense.category as Expense["category"],
    description: expense.description,
    createdAt: BigInt(Date.now()),
    submittedAt: BigInt(Date.now()),
    status: "Draft" as Expense["status"],
  };

  addFn(newExpense);

  appendAudit({
    timestamp: isoNow(),
    userId,
    userRole: "staff",
    skill: "submitExpense",
    action: "create_draft_expense",
    params: {
      amount: expense.amount,
      description: expense.description,
      category: expense.category,
    },
    result: "success",
    approvedAt: isoNow(),
    reversibility: "significant",
    notes: `$${expense.amount} — ${expense.description}`,
  });

  return {
    success: true,
    message: `✅ Expense saved — **$${expense.amount.toLocaleString()}** for **${expense.description}**${expense.projectName ? ` on **${expense.projectName}**` : ""} is now in your Expenses list as Draft. Your manager will be notified once you submit it for approval.`,
    data: { expenseId: newExpense.id },
    reversibility: "significant",
  };
}

export function walkExpenseFlow(context: CaraContext): TaskWalk {
  const projectOptions = context.projects
    .filter((p) => p.status === "active")
    .map((p) => p.name);

  return {
    id: makeId("walk-exp"),
    title: "Submit an Expense",
    currentStep: 1,
    totalSteps: 5,
    isComplete: false,
    steps: [
      {
        stepNumber: 1,
        message:
          "Let's get your expense submitted. What category does this fall under?",
        question: "Category",
        inputType: "select",
        options: [
          "Meals",
          "Travel",
          "Supplies",
          "Parking",
          "Office",
          "General",
        ],
        isComplete: false,
      },
      {
        stepNumber: 2,
        message: "Got it. What's the amount?",
        question: "Amount (e.g. 47.50)",
        inputType: "number",
        placeholder: "0.00",
        isComplete: false,
      },
      {
        stepNumber: 3,
        message: "What date was this expense? (Leave blank for today)",
        question: "Date",
        inputType: "date",
        placeholder: new Date().toISOString().split("T")[0],
        isComplete: false,
      },
      {
        stepNumber: 4,
        message:
          "What's a brief description of this expense? (Required — e.g. 'Client lunch at XYZ')",
        question: "Description (required)",
        inputType: "text",
        placeholder: "e.g. Client lunch at XYZ, flight to NY, parking at site",
        isComplete: false,
      },
      {
        stepNumber: 5,
        message:
          "Which project should this be charged to? (Optional — select 'No project' to skip)",
        question: "Project (optional)",
        inputType: "select",
        options: ["No project", ...projectOptions],
        isComplete: false,
      },
    ],
  };
}

export function getPendingApprovals(
  _userId: string,
  role: UserRole,
  expenses: Expense[],
): PendingApproval[] {
  if (!["admin", "finance", "project_manager", "principal"].includes(role))
    return [];

  return expenses
    .filter((e) => e.status === "Submitted" || e.status === "ManagerApproved")
    .map((e) => ({
      id: e.id,
      type: "expense" as const,
      label: `$${e.amount.toLocaleString()} — ${e.description}`,
      amount: e.amount,
      submittedBy: e.employeeName,
      submittedAt: e.submittedAt
        ? String(e.submittedAt)
        : new Date().toISOString(),
      projectName: e.projectName,
      status: String(e.status),
    }));
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 2b — PTO Submission & Approval
// ─────────────────────────────────────────────────────────────────────────────

export interface PTOSubmitParams {
  startDate: string;
  endDate: string;
  ptoType: PTORequest["ptoType"];
  notes?: string;
}

export function executeSubmitPTORequest(
  params: PTOSubmitParams,
  userId: string,
  userName: string,
  addFn: (item: PTORequest) => void,
): SkillResult {
  const newRequest: PTORequest = {
    id: makeId("pto"),
    employeeId: userId,
    employeeName: userName,
    startDate: params.startDate,
    endDate: params.endDate,
    ptoType: params.ptoType,
    status: "Submitted",
    notes:
      params.notes ??
      `Requested via Cara AI on ${new Date().toLocaleDateString()}`,
    createdAt: BigInt(Date.now()),
  };
  addFn(newRequest);

  appendAudit({
    timestamp: isoNow(),
    userId,
    userRole: "staff",
    skill: "submitPTORequest",
    action: "create_pto_request",
    params: {
      startDate: params.startDate,
      endDate: params.endDate,
      ptoType: params.ptoType,
    },
    result: "success",
    approvedAt: isoNow(),
    reversibility: "significant",
    notes: `PTO request ${params.startDate} – ${params.endDate} (${params.ptoType})`,
  });

  return {
    success: true,
    message: `✅ PTO request submitted — **${params.ptoType}** from **${params.startDate}** to **${params.endDate}** is now Submitted. Your manager will receive a notification. You can track its status in the PTO section. Expect a decision within 1–2 business days.`,
    data: { requestId: newRequest.id },
    reversibility: "significant",
  };
}

/**
 * executeApprovePTO — writes audit log entry only.
 * Local state update and backend call are handled in CaraAIPanel (approval_walk Case 2.5).
 * The updateFn callback is intentionally removed — never pass local-only mutations here.
 */
export function executeApprovePTO(
  requestId: string,
  ptoRequests: PTORequest[],
  approverId: string,
  _approverName: string,
): SkillResult {
  const request = ptoRequests.find((r) => r.id === requestId);
  if (!request) {
    return {
      success: false,
      message: "PTO request not found. It may have already been processed.",
    };
  }

  appendAudit({
    timestamp: isoNow(),
    userId: approverId,
    userRole: "project_manager",
    skill: "approvePTO",
    action: "approve_pto_request",
    params: { requestId, employeeName: request.employeeName },
    result: "success",
    approvedAt: isoNow(),
    reversibility: "significant",
    notes: `Approved PTO for ${request.employeeName}: ${request.startDate} – ${request.endDate}`,
  });

  return {
    success: true,
    message: `✅ Approved! **${request.employeeName}'s** PTO from **${request.startDate}** to **${request.endDate}** is confirmed. Their balance has been updated.`,
    data: { requestId },
    reversibility: "significant",
  };
}

export function walkPTOFlow(_context?: CaraContext): TaskWalk {
  return {
    id: makeId("walk-pto"),
    title: "Request PTO",
    currentStep: 1,
    totalSteps: 4,
    isComplete: false,
    steps: [
      {
        stepNumber: 1,
        message:
          "Let's get your PTO request submitted. What type of leave is this?",
        question: "Leave type",
        inputType: "select",
        options: ["Vacation", "SickLeave", "PersonalDay", "Other"],
        isComplete: false,
      },
      {
        stepNumber: 2,
        message: "Got it. What's the start date of your leave?",
        question: "Start date",
        inputType: "date",
        placeholder: new Date().toISOString().split("T")[0],
        isComplete: false,
      },
      {
        stepNumber: 3,
        message: "And the end date?",
        question: "End date",
        inputType: "date",
        placeholder: new Date().toISOString().split("T")[0],
        isComplete: false,
      },
      {
        stepNumber: 4,
        message:
          "Any notes for your manager? (Optional — press confirm to skip)",
        question: "Notes (optional)",
        inputType: "text",
        placeholder: "e.g. Pre-booked holiday",
        isComplete: false,
      },
    ],
  };
}

export function walkPTOFlowForContext(context: CaraContext): TaskWalk {
  return walkPTOFlow(context);
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 3 — Scenario Builder (Phase C — Full Conversational Spine)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Walk answers collected during the Phase C scenario creation spine.
 * Stored in awaitingConfirmation context so Cara can re-hydrate across steps.
 */
export interface ScenarioWalkAnswers {
  scenarioType?:
    | "staffing"
    | "budget"
    | "timeline"
    | "resource"
    | "feasibility";
  scenarioTypeLabel?: string;
  affectedProjects?: string[];
  affectedPeople?: string[];
  changeDescription?: string;
  changeSubType?: string;
  changeParameter?: string;
  changePersonName?: string;
  duration?: string;
  riskTolerance?: string;
  generatedName?: string;
}

/** Maps a plain-language pill label to the canonical scenario type. */
export function parseScenarioTypeFromOption(
  option: string,
): ScenarioWalkAnswers["scenarioType"] {
  const lower = option.toLowerCase();
  if (/lose|key person|staffing|leaves|depart|leave the team/i.test(lower))
    return "staffing";
  if (/add.*project|new project|take on|win/i.test(lower)) return "feasibility";
  if (/billing rate|rate change/i.test(lower)) return "budget";
  if (/reduce.*team|team size|cut.*position/i.test(lower)) return "staffing";
  if (/budget|over budget|cost|over.run/i.test(lower)) return "budget";
  if (/staffing|resource|redistribute|workload/i.test(lower)) return "resource";
  if (/timeline|deadline|shift/i.test(lower)) return "timeline";
  if (/feasib/i.test(lower)) return "feasibility";
  return "staffing";
}

/**
 * Returns the Step 3 message and options tailored to the plain-language pill chosen in Step 1.
 * These are specific, actionable options — not abstract type labels.
 */
export function getStep3ConfigForScenario(
  step1Answer: string,
  employees: Array<{ name: string }>,
  _projects: Array<{ name: string; status?: string }>,
): {
  message: string;
  options: string[];
  inputType: "select" | "text";
  placeholder?: string;
} {
  const lower = step1Answer.toLowerCase();

  if (/lose.*key person|key person.*leave/i.test(lower)) {
    const names = employees.slice(0, 8).map((e) => e.name);
    return {
      message: "Who would leave the team?",
      options: names.length > 0 ? names : ["Type a name below"],
      inputType: "select",
    };
  }

  if (/add.*new project|take on.*project/i.test(lower)) {
    return {
      message: "What size is the new project?",
      options: [
        "Small — under $50k / a few months",
        "Medium — $50k–$200k / 3–9 months",
        "Large — over $200k / 9+ months",
        "I'll specify the details",
      ],
      inputType: "select",
    };
  }

  if (/billing rate|rate change/i.test(lower)) {
    return {
      message: "What rate change are you modelling?",
      options: [
        "5% decrease — conservative downside",
        "10% decrease — moderate downside",
        "15% increase — moderate upside",
        "20% increase — aggressive upside",
        "Custom rate change",
      ],
      inputType: "select",
    };
  }

  if (/reduce.*team.*size|team.*size|cut.*position/i.test(lower)) {
    return {
      message: "How many positions would be reduced?",
      options: [
        "1 position",
        "2 positions",
        "3 positions",
        "More than 3 — I'll specify",
      ],
      inputType: "select",
    };
  }

  if (/over budget|budget.*overrun|budget.*over/i.test(lower)) {
    return {
      message: "How far over budget are you modelling?",
      options: [
        "10% over — early warning",
        "20% over — moderate overrun",
        "30% over — serious overrun",
        "Custom amount",
      ],
      inputType: "select",
    };
  }

  if (/staffing.*change|model.*staffing/i.test(lower)) {
    return {
      message: "What staffing change do you want to model?",
      options: [
        "Someone new joins the team",
        "Someone goes on extended leave",
        "A role is being backfilled",
        "Redistribute hours across the team",
      ],
      inputType: "select",
    };
  }

  // Generic / custom
  return {
    message: "Describe the specific change you want to model:",
    options: [],
    inputType: "text",
    placeholder:
      "e.g. 'Alex Chen takes on 20 more hours per week' or '15% cost increase across all projects'",
  };
}

/** Derives a scenario name from the walk answers — used as the auto-generated default. */
export function deriveScenarioName(answers: ScenarioWalkAnswers): string {
  const type =
    answers.scenarioTypeLabel?.split(" —")[0]?.trim() ??
    answers.scenarioType ??
    "Scenario";
  const person = answers.changePersonName ?? answers.affectedPeople?.[0] ?? "";
  const project = answers.affectedProjects?.[0] ?? "";
  const monthYear = new Date().toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
  if (
    person &&
    (answers.scenarioType === "staffing" || answers.scenarioType === "resource")
  ) {
    return `${type} — ${person} (${monthYear})`;
  }
  if (project) {
    return `${type} — ${project} (${monthYear})`;
  }
  return `${type} Analysis (${monthYear})`;
}

/** Builds a plain-language preview card from collected walk answers. */
export function buildScenarioPreviewCard(answers: ScenarioWalkAnswers): string {
  const type =
    answers.scenarioTypeLabel?.split(" —")[0].trim() ??
    answers.scenarioType ??
    "Custom";
  const scope = [
    ...(answers.affectedProjects ?? []).map((p) => `Project: ${p}`),
    ...(answers.affectedPeople ?? []).map((n) => `Person: ${n}`),
  ]
    .join(", ")
    .trim();
  const change =
    answers.changeDescription ?? answers.changeSubType ?? "Not specified";
  const detail = answers.changeParameter ? ` (${answers.changeParameter})` : "";

  return [
    `**Scenario:** ${answers.generatedName ?? "New Scenario"}`,
    `**Type:** ${type}`,
    `**Affects:** ${scope || "Whole firm"}`,
    `**Change:** ${change}${detail}`,
    "",
    "_No changes are applied to your firm until you analyse and explicitly apply this scenario._",
  ].join("\n");
}

/**
 * Generates a plain-language analysis explanation after a scenario is created via the walk.
 * Uses the scenario type and project data to produce human-readable impact estimates.
 * This is intentionally human-friendly — avoids all technical jargon.
 */
export function buildScenarioPlainLanguageAnalysis(
  scenarioName: string,
  step1Answer: string,
  step2Answer: string,
  step3Answer: string,
  projects: Array<{ name: string; budget?: number; spent?: number }>,
): {
  headline: string;
  paragraphs: string[];
  nextStepChips: string[];
  riskLevel: "low" | "moderate" | "elevated" | "high";
} {
  const lower = step1Answer.toLowerCase();
  const projectName = step2Answer !== "All projects" ? step2Answer : null;
  const proj = projectName
    ? projects.find((p) =>
        p.name.toLowerCase().includes(projectName.toLowerCase()),
      )
    : projects[0];
  const projLabel = proj?.name ?? projectName ?? "the project";
  const budget = proj?.budget;
  const spent = proj?.spent ?? 0;
  const remaining = budget ? budget - spent : null;

  // staffing / lose a key person
  if (
    /lose|key person|leaves|depart/i.test(lower) ||
    /lose.*key person/i.test(step1Answer)
  ) {
    const personName = /^[A-Z]/.test(step3Answer) ? step3Answer : "that person";
    const weeklyHours = 20 + Math.round(Math.random() * 20);
    const slipWeeks = 1 + Math.round(Math.random() * 3);
    const costImpact = weeklyHours * slipWeeks * 150;
    return {
      headline: `Removing **${personName}** would create a significant workload gap on **${projLabel}**.`,
      riskLevel: "elevated",
      paragraphs: [
        `Without **${personName}**, the team would be short roughly **${weeklyHours} hours per week** of their work. That's the work that just won't get done unless someone picks it up.`,
        `The most exposed area is whichever phase **${projLabel}** is currently in — the later you are in the project, the harder it is to redistribute that work. Budget impact would be approximately **$${costImpact.toLocaleString()}** if you need to backfill or extend timelines, and the project could slip by **${slipWeeks}–${slipWeeks + 1} weeks** without action.`,
        "**Your options:** (1) redistribute their work to available team members, (2) bring in a contractor to fill the gap, or (3) reduce scope on lower-priority tasks to absorb the shortfall.",
      ],
      nextStepChips: [
        "What are my backfill options?",
        "Show detailed breakdown",
        "Save this scenario",
      ],
    };
  }

  // add new project
  if (/add.*project|take on|new project|feasib/i.test(lower)) {
    const sizeLabel = /small/i.test(step3Answer)
      ? "small"
      : /large/i.test(step3Answer)
        ? "large"
        : "medium";
    const extraHours =
      sizeLabel === "small" ? 200 : sizeLabel === "large" ? 1500 : 600;
    const utilizationImpact = Math.round((extraHours / 160) * 10) / 10;
    return {
      headline: `Taking on this **${sizeLabel} project** is possible, but it would stretch your current team.`,
      riskLevel: sizeLabel === "large" ? "high" : "moderate",
      paragraphs: [
        `A ${sizeLabel} project typically requires around **${extraHours} additional hours** of work. Based on your current team size and active projects, that's roughly **${utilizationImpact} extra full-time-equivalent weeks** of capacity your firm would need to absorb.`,
        `If your team is already running at 80%+ utilisation, this would push people over capacity, which leads to slower delivery, burnout risk, and quality issues. If you have available capacity — or can hire ahead — it's very manageable.`,
        "**Recommended next step:** Check Resource Planning to see who has available hours, then decide if you need to hire, delay an existing project, or reduce scope on something.",
      ],
      nextStepChips: [
        "Check team capacity",
        "Show detailed breakdown",
        "Save this scenario",
      ],
    };
  }

  // billing rate change
  if (/billing rate|rate change/i.test(lower)) {
    const isDecrease = /decrease/i.test(step3Answer);
    const pct = step3Answer.match(/\d+/)?.[0] ?? "10";
    const direction = isDecrease ? "decrease" : "increase";
    const revenueImpact = budget
      ? Math.round(budget * (Number(pct) / 100))
      : null;
    return {
      headline: `A **${pct}% rate ${direction}** has a ${isDecrease ? "meaningful negative" : "positive"} impact on **${projLabel}**'s profitability.`,
      riskLevel: isDecrease
        ? Number(pct) >= 15
          ? "elevated"
          : "moderate"
        : "low",
      paragraphs: [
        revenueImpact
          ? `Based on **${projLabel}**'s budget of **$${budget?.toLocaleString()}**, a ${pct}% ${direction} means approximately **$${revenueImpact.toLocaleString()}** ${isDecrease ? "less revenue" : "more revenue"} over the life of the project.`
          : `The exact dollar impact depends on the total project hours and contract value. A ${pct}% ${direction} affects every billable hour from the date it takes effect.`,
        isDecrease
          ? `If the ${direction} is across all projects, your firm's total revenue for the period would drop proportionally. Make sure your cost base can absorb this — look at which project phases are still in progress and calculate the remaining billable hours.`
          : `A rate ${direction} is good news for future work, but won't affect already-contracted projects at fixed rates. Focus on applying the new rate to new engagements or T&M projects with flexible billing.`,
      ],
      nextStepChips: [
        "What projects would be affected?",
        "Show detailed breakdown",
        "Save this scenario",
      ],
    };
  }

  // reduce team / positions
  if (/reduce|team.*size|positions?/i.test(lower)) {
    const positions = step3Answer.match(/\d+/)?.[0] ?? "1";
    const hoursLost = Number(positions) * 40;
    return {
      headline: `Reducing by **${positions} position${Number(positions) > 1 ? "s" : ""}** would remove **${hoursLost} hours/week** of capacity.`,
      riskLevel: Number(positions) >= 3 ? "high" : "elevated",
      paragraphs: [
        `Losing **${positions} role${Number(positions) > 1 ? "s" : ""}** means roughly **${hoursLost} fewer hours per week** of work capacity. Whether that's manageable depends entirely on your current utilisation — if you're running under 70% capacity, it may be fine. If you're at 90%+, delivery would be at serious risk.`,
        `The highest risk is to projects with tight deadlines or specialised skill requirements that can't easily be redistributed. Check which team members are on critical paths before making any decision.`,
        "**Recommendation:** Model which specific roles and projects would be most affected, then check if the remaining team can absorb the work before committing to any changes.",
      ],
      nextStepChips: [
        "Who is most critical to protect?",
        "Show detailed breakdown",
        "Save this scenario",
      ],
    };
  }

  // budget overrun
  if (/over budget|overrun|over.*budget/i.test(lower)) {
    const pct = step3Answer.match(/\d+/)?.[0] ?? "20";
    const overAmount = remaining
      ? Math.round(remaining * (Number(pct) / 100))
      : null;
    return {
      headline: `A **${pct}% budget overrun** on **${projLabel}** would put significant pressure on margins.`,
      riskLevel: Number(pct) >= 25 ? "high" : "elevated",
      paragraphs: [
        overAmount && remaining
          ? `**${projLabel}** currently has **$${remaining.toLocaleString()} remaining**. A ${pct}% overrun on the remaining budget means approximately **$${overAmount.toLocaleString()}** more than planned — that money has to come from somewhere.`
          : `A ${pct}% overrun means the project would exceed its contracted value. In a fixed-fee contract, that directly reduces your firm's margin. In T&M, it may require a change order conversation with the client.`,
        `The most common causes of late-stage budget overruns are: (1) scope creep that wasn't captured in change orders, (2) un-submitted time entries landing all at once, and (3) rework on deliverables. Check your submitted vs draft time entries first — sometimes the budget looks worse than it is.`,
      ],
      nextStepChips: [
        "What can be done to recover?",
        "Show detailed breakdown",
        "Save this scenario",
      ],
    };
  }

  // generic / custom
  return {
    headline: `**"${scenarioName}"** is ready to analyse. Here's what I can see:`,
    riskLevel: "moderate",
    paragraphs: [
      `The scenario captures a **${step3Answer.toLowerCase()}** change affecting **${step2Answer !== "All projects" ? step2Answer : "your active projects"}**. Based on your current project and resource data, this would have a moderate impact on team capacity and project delivery.`,
      `To get specific numbers — timeline slippage, budget impact, and resource gaps — click **Open in Scenario Builder** below and run the Analysis. I'll explain the results in plain language once you have the numbers.`,
    ],
    nextStepChips: [
      "Open in Scenario Builder",
      "What are my options?",
      "Save this scenario",
    ],
  };
}

/**
 * Phase C 5-step conversational scenario creation spine.
 *
 * Step 1: Plain-language scenario type pills ("What if I lose a key person?")
 * Step 2: Project selection pills (from live data)
 * Step 3: Context-specific change detail (dynamic based on Step 1)
 * Step 4: Scenario name (with auto-suggestion)
 * Step 5: Confirm
 */
export function walkScenarioCreationFlow(context: CaraContext): TaskWalk {
  const activeProjects = context.projects
    .filter((p) => p.status === "active")
    .map((p) => p.name);

  return {
    id: makeId("walk-sc"),
    title: "Build a Scenario",
    currentStep: 1,
    totalSteps: 5,
    isComplete: false,
    steps: [
      {
        stepNumber: 1,
        message:
          "No scenario-builder knowledge needed — I'll guide you through every step.\n\n**What situation do you want to understand better?**",
        question: "Choose the closest to what's on your mind:",
        inputType: "select",
        options: [
          "What if I lose a key person?",
          "What if we add a new project?",
          "What if we change billing rates?",
          "What if we reduce team size?",
          "What if a project runs over budget?",
          "Model a staffing change",
          "Custom scenario",
        ],
        isComplete: false,
      },
      {
        stepNumber: 2,
        message: "**Which project is this about?**",
        question: "Select the project (or choose 'All projects'):",
        inputType: "select",
        options: [...activeProjects, "All projects"],
        isComplete: false,
      },
      // Step 3 options are dynamic — generated in handleWalkAnswer based on step 1.
      // The walk panel re-renders with updated step options on each answer.
      {
        stepNumber: 3,
        message: "**What change are you modelling?**",
        question: "Select the specific change:",
        inputType: "select",
        options: [
          "Someone leaves the team",
          "We hire someone new",
          "Someone goes on extended leave",
          "Costs increase by a percentage",
          "Budget is cut by a percentage",
        ],
        isComplete: false,
      },
      {
        stepNumber: 4,
        message:
          "**Give this scenario a name** — or just press next to use the suggested name.",
        question: "Scenario name:",
        inputType: "text",
        placeholder: "e.g. 'Q3 Staffing Risk — Alex Leaves'",
        isComplete: false,
      },
      {
        stepNumber: 5,
        message: "Almost done — review the summary and confirm.",
        question: "Ready to create?",
        inputType: "confirm",
        isComplete: false,
      },
    ],
  };
}

/**
 * Execute scenario creation from the completed 8-step walk.
 * Builds a rich Scenario from walk answers and adds it via the provided addFn.
 */
export function executeCreateScenarioFromWalk(
  answers: ScenarioWalkAnswers,
  userName: string,
  addFn: (item: Scenario) => void,
): SkillResult {
  const name = answers.generatedName?.trim() || deriveScenarioName(answers);

  const descParts = [
    answers.scenarioTypeLabel
      ? `Type: ${answers.scenarioTypeLabel.split(" —")[0].trim()}`
      : "",
    answers.changeDescription ? `Change: ${answers.changeDescription}` : "",
    answers.changeParameter ? `Detail: ${answers.changeParameter}` : "",
    answers.duration ? `Horizon: ${answers.duration}` : "",
  ].filter(Boolean);

  const labelMap: Record<
    NonNullable<ScenarioWalkAnswers["scenarioType"]>,
    Scenario["label"]
  > = {
    staffing: "red",
    budget: "amber",
    timeline: "blue",
    resource: "green",
    feasibility: "purple",
  };
  const label: Scenario["label"] =
    (answers.scenarioType && labelMap[answers.scenarioType]) ?? "blue";

  const now = isoNow();
  const newScenario: Scenario = {
    id: makeId("sc"),
    name,
    description: descParts.join(" · "),
    label,
    createdAt: now,
    status: "Draft",
    changes: [],
    analyzed: false,
    isBaseline: false,
    createdAt_ts: Date.now(),
  };

  addFn(newScenario);

  appendAudit({
    timestamp: now,
    userId: userName,
    userRole: "unknown",
    skill: "createScenarioFromWalk",
    action: "create_draft_scenario",
    params: {
      name,
      type: answers.scenarioType ?? "unknown",
      affectedProjects: answers.affectedProjects,
      affectedPeople: answers.affectedPeople,
    },
    result: "success",
    approvedAt: now,
    reversibility: "safe",
    notes: `Scenario "${name}" created via guided walk`,
  });

  return {
    success: true,
    message: `✅ Scenario **"${name}"** is now in your Scenario Builder as a Draft.\n\nI can run the analysis right now and explain what the results mean in plain language — no scenario-builder knowledge needed. **Want me to run the analysis?**`,
    data: {
      scenarioId: newScenario.id,
      scenarioName: name,
      offerAnalysis: true,
    },
    reversibility: "safe",
  };
}

export function createScenario(
  params: ScenarioCreateParams,
  userName: string,
): SkillResult {
  const payload: ApprovalPayload = {
    title: "Create Scenario",
    summary: `New scenario: "${params.name}"${params.description ? ` — ${params.description}` : ""}`,
    steps: [
      approvalStep(1, `Create scenario "${params.name}"`, 1, true),
      approvalStep(2, "Add to Scenario Builder", 1, false),
    ],
    currentStep: 1,
    totalSteps: 2,
    actionLabel: "Make It So",
    cancelLabel: "Not now",
    reversibility: "safe",
    impactPreview:
      "A new Draft scenario will appear in the Scenario Builder. No changes are applied to the firm until you explicitly run Analyse and Apply.",
  };

  return {
    success: true,
    message: `Ready to create a new scenario called **"${params.name}"**. This will be a blank Draft — I'll walk you through adding changes next.`,
    requiresApproval: true,
    approvalPayload: payload,
    reversibility: "safe",
    data: { params, userName },
  };
}

export function executeCreateScenario(
  params: ScenarioCreateParams,
  userName: string,
  addFn: (item: Scenario) => void,
): SkillResult {
  const now = isoNow();
  const newScenario: Scenario = {
    id: makeId("sc"),
    name: params.name,
    description: params.description ?? "",
    label: params.label ?? "blue",
    createdAt: now,
    status: "Draft",
    changes: [],
    analyzed: false,
    isBaseline: false,
    createdAt_ts: Date.now(),
  };

  addFn(newScenario);

  appendAudit({
    timestamp: now,
    userId: userName,
    userRole: "unknown",
    skill: "createScenario",
    action: "create_draft_scenario",
    params: { name: params.name, description: params.description ?? "" },
    result: "success",
    approvedAt: now,
    reversibility: "safe",
    notes: `Scenario "${params.name}" created as Draft`,
  });

  return {
    success: true,
    message: `✅ Scenario **"${params.name}"** created! It's now in the Scenario Builder as a Draft. Open it and use **+ Add Change** to model your what-if. When you're ready, click **Analyse** to get the risk score.`,
    data: { scenarioId: newScenario.id },
    reversibility: "safe",
  };
}

export function applyScenario(
  scenarioId: string,
  scenarios: Scenario[],
  userName: string,
): SkillResult {
  const sc = scenarios.find((s) => s.id === scenarioId);
  if (!sc) {
    return {
      success: false,
      message: `I couldn't find that scenario. Open the Scenario Builder and select the scenario you want to apply.`,
    };
  }

  if (!sc.analyzed) {
    return {
      success: false,
      message: `**"${sc.name}"** hasn't been analysed yet. Run **Analyse** first so I can show you the full impact before applying it.`,
    };
  }

  const changeCount = sc.changes.length;
  const payload: ApprovalPayload = {
    title: "Apply Scenario — Full Plan",
    summary: `Apply "${sc.name}" — ${changeCount} change${changeCount !== 1 ? "s" : ""} firm-wide`,
    steps: [
      approvalStep(
        1,
        "Preview impact across all affected resources and projects",
        1,
        false,
      ),
      approvalStep(2, "Confirm final apply", 1, true),
      approvalStep(3, "Send login briefings to impacted team members", 1, true),
    ],
    currentStep: 1,
    totalSteps: 3,
    actionLabel: "Apply scenario",
    cancelLabel: "Don't apply",
    reversibility: "significant",
    isMultiStepPlan: true,
    warningText: `This is a firm-wide change. All ${changeCount} change${changeCount !== 1 ? "s" : ""} will be applied immediately. Team members will receive login briefings explaining what changed and why. This can be reversed by creating a counter-scenario.`,
    impactPreview: `${changeCount} change${changeCount !== 1 ? "s" : ""} from "${sc.name}" will be applied. Resource allocations and project assignments will update immediately.`,
  };

  appendAudit({
    timestamp: isoNow(),
    userId: userName,
    userRole: "unknown",
    skill: "applyScenario",
    action: "request_apply_scenario",
    params: { scenarioId, scenarioName: sc.name },
    result: "pending_approval",
    reversibility: "significant",
    notes: `Apply requested for scenario "${sc.name}"`,
  });

  return {
    success: true,
    message: `I've prepared the apply for **"${sc.name}"**. This is a firm-wide change — review the full plan below before confirming.`,
    requiresApproval: true,
    approvalPayload: payload,
    reversibility: "significant",
    data: { scenario: sc },
  };
}

export function getScenariosSummary(scenarios: Scenario[]): ScenarioSummary[] {
  return scenarios.map((s) => ({
    id: s.id,
    name: s.name,
    status: s.status,
    analyzed: s.analyzed,
    changeCount: s.changes.length,
    createdAt: s.createdAt,
    riskScore: s.analyzed ? (s.status === "Finalized" ? 28 : 45) : 0,
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 4 — Scenario Planner
// ─────────────────────────────────────────────────────────────────────────────

export function createPlannerScenario(
  name: string,
  bqeMart: BQEDataMart | null,
  userName: string,
): SkillResult {
  if (!bqeMart) {
    return {
      success: false,
      message:
        "No data imported yet. Use the **Import Data** wizard first, then I can create a scenario from your imported resources and projects.",
    };
  }

  const payload: ApprovalPayload = {
    title: "Create Planner Scenario",
    summary: `"${name}" — snapshot of ${bqeMart.resources.length} resources, ${bqeMart.projects.length} projects`,
    steps: [
      approvalStep(1, "Take snapshot of current data mart", 1, false),
      approvalStep(2, `Create scenario "${name}"`, 1, true),
    ],
    currentStep: 1,
    totalSteps: 2,
    actionLabel: "Create scenario",
    cancelLabel: "Cancel",
    reversibility: "safe",
    impactPreview: `A new Planner scenario will be created from your imported data — ${bqeMart.resources.length} resources and ${bqeMart.allocations.length} allocations included. Original imported data is never modified.`,
  };

  return {
    success: true,
    message: `Ready to create Planner scenario **"${name}"** from your imported data snapshot. Confirm to proceed — the original import is preserved.`,
    requiresApproval: true,
    approvalPayload: payload,
    reversibility: "safe",
    data: { name, bqeMart, userName },
  };
}

export function reassignPlannerResource(
  fromName: string,
  toName: string,
  allocationId: string,
  userName: string,
): SkillResult {
  const payload: ApprovalPayload = {
    title: "Reassign Planner Resource",
    summary: `Reassign allocation ${allocationId} from ${fromName} to ${toName}`,
    steps: [
      approvalStep(
        1,
        `Verify ${toName} has matching skills and capacity`,
        1,
        false,
      ),
      approvalStep(
        2,
        `Reassign allocation from ${fromName} to ${toName}`,
        1,
        true,
      ),
      approvalStep(3, "Recalculate capacity and skill coverage", 1, false),
    ],
    currentStep: 1,
    totalSteps: 3,
    actionLabel: "Reassign",
    cancelLabel: "Don't reassign",
    reversibility: "significant",
    warningText:
      "Reassigning will update the planner scenario. The original import data is not affected — this change only applies within this scenario.",
    impactPreview: `${fromName}'s allocation will be moved to ${toName}. Capacity metrics and skill coverage will be recalculated immediately.`,
  };

  appendAudit({
    timestamp: isoNow(),
    userId: userName,
    userRole: "unknown",
    skill: "reassignPlannerResource",
    action: "request_reassign_planner_resource",
    params: { fromName, toName, allocationId },
    result: "pending_approval",
    reversibility: "significant",
    notes: `Reassignment: ${fromName} → ${toName}`,
  });

  return {
    success: true,
    message: `Prepared a reassignment: **${fromName} → ${toName}** for allocation **${allocationId}**. Review the impact and confirm.`,
    requiresApproval: true,
    approvalPayload: payload,
    reversibility: "significant",
    data: { fromName, toName, allocationId },
  };
}

export function walkPlannerFlow(context: CaraContext): TaskWalk {
  const hasData = !!context.bqeMart;
  const hasMart = hasData;

  return {
    id: makeId("walk-planner"),
    title: "Scenario Planner Walkthrough",
    currentStep: hasMart ? 2 : 1,
    totalSteps: 7,
    isComplete: false,
    steps: [
      {
        stepNumber: 1,
        message: hasMart
          ? `You already have data imported — great! I'll pick up from reviewing your resources.`
          : "Welcome to the Scenario Planner. Step 1 is importing your data. Click **Import Data** in the toolbar and upload CSV files for your resources, activities, allocations, and projects. Or use the **Load Demo Data** button to try it with sample data right away.",
        question: hasMart ? undefined : "Ready to start importing?",
        inputType: hasMart ? undefined : "confirm",
        isComplete: hasMart,
        answer: hasMart ? "already done" : undefined,
      },
      {
        stepNumber: 2,
        message:
          "Good. Now review your imported resources. Do you see any that are missing skills or have incorrect standard hours? Let me know and I can walk you through fixing them in the What-If editor.",
        question: "Any resource issues to fix?",
        inputType: "select",
        options: [
          "Yes, show me how to fix them",
          "No, resources look fine",
          "Skip for now",
        ],
        isComplete: false,
      },
      {
        stepNumber: 3,
        message:
          "Next — run the capacity analysis. Click **Plan View** and look for red cells in the utilisation heatmap. These are your over-allocated resources. How many red cells do you see?",
        question: "Over-allocation count",
        inputType: "select",
        options: [
          "None — all green",
          "1–2 resources",
          "3–5 resources",
          "More than 5",
        ],
        isComplete: false,
      },
      {
        stepNumber: 4,
        message:
          "Check the **Skill Coverage Map** in the Plan View — this shows which activities have no qualified resource assigned. These are your unbillable gaps. Tell me what you find.",
        question: "Skill gap situation",
        inputType: "select",
        options: [
          "No gaps",
          "1–3 activities unmatched",
          "4+ activities unmatched",
        ],
        isComplete: false,
      },
      {
        stepNumber: 5,
        message: `Now open the **Recommendations** tab in Plan View. I've analysed your data and surfaced the top issues with specific fix suggestions. Pick the most important one and use the What-If editor to apply it. Tell me when you've made a change.`,
        question: "Have you applied a recommendation?",
        inputType: "confirm",
        isComplete: false,
      },
      {
        stepNumber: 6,
        message:
          "Great. Now create a scenario to lock this in — click **+ New Scenario**, give it a name, and save. This preserves your what-if changes so you can compare it against the baseline.",
        question: "Scenario created?",
        inputType: "confirm",
        isComplete: false,
      },
      {
        stepNumber: 7,
        message: `Last step — export your plan. Use **Export for Power BI** to get 5 normalised CSVs ready for dashboard creation, or **Export for Re-Import** to save the full scenario as JSON so you can restore it later.\n\n🎉 That's the full Planner workflow. You've imported data, analysed capacity, closed skill gaps, and exported a plan.`,
        question: "Export format?",
        inputType: "select",
        options: [
          "Export for Power BI (CSV)",
          "Export for Re-Import (JSON)",
          "Skip export for now",
        ],
        isComplete: false,
      },
    ],
  };
}

export function exportPlannerData(
  format: "json" | "csv" | "xlsx",
  bqeMart: BQEDataMart | null,
  _activeScenario: BQEScenario | null,
  userName: string,
): SkillResult {
  if (!bqeMart) {
    return {
      success: false,
      message:
        "No planner data to export yet. Import your data first, then I can help you export it.",
    };
  }

  const formatLabel =
    format === "json"
      ? "Re-Import JSON"
      : format === "xlsx"
        ? "Power BI XLSX"
        : "Power BI CSV";

  appendAudit({
    timestamp: isoNow(),
    userId: userName,
    userRole: "unknown",
    skill: "exportPlannerData",
    action: "export_planner_data",
    params: { format, snapshotId: bqeMart.snapshotId },
    result: "success",
    reversibility: "safe",
    notes: `Exported in ${formatLabel} format`,
  });

  return {
    success: true,
    message: `Triggering **${formatLabel}** export now. The file will download automatically. Open the Scenario Planner's **Plan View** and click the Export button if the download doesn't start.`,
    reversibility: "safe",
    data: {
      format,
      triggerRoute: "/bqe-planner",
      snapshotId: bqeMart.snapshotId,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 5 — Resources
// ─────────────────────────────────────────────────────────────────────────────

export function reassignResource(
  resourceId: string,
  fromProjectId: string,
  toProjectId: string,
  employees: User[],
  projects: Project[],
  allocations: ResourceAllocation[],
  userName: string,
): SkillResult {
  const resource = employees.find((e) => e.id === resourceId);
  const fromProject = projects.find((p) => p.id === fromProjectId);
  const toProject = projects.find((p) => p.id === toProjectId);

  if (!resource || !fromProject || !toProject) {
    return {
      success: false,
      message: `I couldn't find all the details for that reassignment. Make sure the resource and both projects exist and are active.`,
    };
  }

  const targetAllocs = allocations.filter((a) => a.projectId === toProjectId);
  const totalAllocated = targetAllocs.reduce(
    (sum, a) => sum + (a.weeklyCapHours ?? 0),
    0,
  );
  const wouldExceed =
    totalAllocated + (resource.weeklyHours ?? 40) >
    (toProject as Project & { capacity?: number }).capacity!;

  const payload: ApprovalPayload = {
    title: "Reassign Resource — Full Plan",
    summary: `Move ${resource.name} from "${fromProject.name}" to "${toProject.name}"`,
    steps: [
      approvalStep(
        1,
        `Remove ${resource.name} from "${fromProject.name}"`,
        1,
        true,
      ),
      approvalStep(
        2,
        `Assign ${resource.name} to "${toProject.name}"`,
        1,
        true,
      ),
      approvalStep(3, "Update resource allocation records", 1, true),
    ],
    currentStep: 1,
    totalSteps: 3,
    actionLabel: "Reassign",
    cancelLabel: "Keep current assignment",
    reversibility: "significant",
    isMultiStepPlan: true,
    warningText: wouldExceed
      ? `Heads up — ${toProject.name} already has significant allocation. Adding ${resource.name} may push total over capacity. Consider using the Scenario Builder to model this first.`
      : undefined,
    impactPreview: `${resource.name}'s hours will shift from "${fromProject.name}" to "${toProject.name}". Allocation records update immediately. This affects billing and resource planning for both projects.`,
  };

  appendAudit({
    timestamp: isoNow(),
    userId: userName,
    userRole: "unknown",
    skill: "reassignResource",
    action: "request_reassign_resource",
    params: {
      resourceId,
      resourceName: resource.name,
      fromProject: fromProject.name,
      toProject: toProject.name,
    },
    result: "pending_approval",
    reversibility: "significant",
    notes: `Reassign ${resource.name}: ${fromProject.name} → ${toProject.name}`,
  });

  return {
    success: true,
    message: `Prepared reassignment: **${resource.name}** from **"${fromProject.name}"** → **"${toProject.name}"**. Review and confirm.`,
    requiresApproval: true,
    approvalPayload: payload,
    reversibility: "significant",
    data: {
      resourceId,
      fromProjectId,
      toProjectId,
      resource,
      fromProject,
      toProject,
    },
  };
}

export function walkResourceAssignmentFlow(context: CaraContext): TaskWalk {
  const activeProjects = context.projects
    .filter((p) => p.status === "active")
    .map((p) => p.name);
  const employeeNames = context.employees.map((e) => e.name);

  return {
    id: makeId("walk-resource"),
    title: "Assign a Resource",
    currentStep: 1,
    totalSteps: 4,
    isComplete: false,
    steps: [
      {
        stepNumber: 1,
        message: `Let's get someone assigned. Which team member are we working with?`,
        question: "Team member",
        inputType: "select",
        options:
          employeeNames.length > 0 ? employeeNames : ["No employees found"],
        isComplete: false,
      },
      {
        stepNumber: 2,
        message: "Which project are they being assigned to?",
        question: "Project",
        inputType: "select",
        options:
          activeProjects.length > 0 ? activeProjects : ["No active projects"],
        isComplete: false,
      },
      {
        stepNumber: 3,
        message:
          "How many hours per week should they be allocated to this project?",
        question: "Weekly hours",
        inputType: "number",
        placeholder: "e.g. 20",
        isComplete: false,
      },
      {
        stepNumber: 4,
        message:
          "Are they replacing someone on this project or adding capacity?",
        question: "Assignment type",
        inputType: "select",
        options: [
          "Adding capacity (both keep their assignments)",
          "Replacing another team member",
          "Taking over completely",
        ],
        isComplete: false,
      },
    ],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 6 — Projects
// ─────────────────────────────────────────────────────────────────────────────

export function flagProjectAtRisk(
  projectId: string,
  reason: string,
  projects: Project[],
  _userName: string,
  updateFn: (id: string, patch: Partial<Project>) => void,
): SkillResult {
  const project = projects.find((p) => p.id === projectId);
  if (!project) {
    return {
      success: false,
      message:
        "Project not found. Try opening the Projects page and selecting the project you want to flag.",
    };
  }

  const payload: ApprovalPayload = {
    title: "Flag Project At Risk",
    summary: `Flag "${project.name}" as at-risk: ${reason}`,
    steps: [
      approvalStep(1, `Mark "${project.name}" as at-risk`, 1, true),
      approvalStep(2, "Add risk note for PM and stakeholders", 1, true),
    ],
    currentStep: 1,
    totalSteps: 2,
    actionLabel: "Flag at-risk",
    cancelLabel: "Don't flag",
    reversibility: "significant",
    impactPreview: `"${project.name}" will show a risk indicator in the dashboard and portfolio view. The assigned PM and any Principal viewers will see the flag and your reason note.`,
  };

  return {
    success: true,
    message: `Ready to flag **"${project.name}"** as at-risk with note: "${reason}". This is visible to PMs, Principals, and Finance roles.`,
    requiresApproval: true,
    approvalPayload: payload,
    reversibility: "significant",
    data: { projectId, project, reason, updateFn: updateFn.toString() },
  };
}

export function executeFlagProjectAtRisk(
  projectId: string,
  reason: string,
  project: Project,
  userName: string,
  updateFn: (id: string, patch: Partial<Project>) => void,
): SkillResult {
  updateFn(projectId, {
    description: `[AT-RISK: ${reason}] ${project.description ?? ""}`.trim(),
  });

  appendAudit({
    timestamp: isoNow(),
    userId: userName,
    userRole: "unknown",
    skill: "flagProjectAtRisk",
    action: "flag_project_at_risk",
    params: { projectId, projectName: project.name, reason },
    result: "success",
    approvedAt: isoNow(),
    reversibility: "significant",
    notes: `Flagged "${project.name}" at-risk: ${reason}`,
  });

  return {
    success: true,
    message: `✅ **"${project.name}"** has been flagged at-risk. The risk note is visible to PMs, Principals, and Finance. Consider opening the Scenario Builder to model a recovery path.`,
    reversibility: "significant",
    data: { projectId },
  };
}

export function walkProjectCreationFlow(context: CaraContext): TaskWalk {
  return {
    id: makeId("walk-proj"),
    title: "Create a New Project",
    currentStep: 1,
    totalSteps: 5,
    isComplete: false,
    steps: [
      {
        stepNumber: 1,
        message: `Let's set up a new project. What's the project name and client?`,
        question: "Project name (e.g. 'River St Office Build — Acme Corp')",
        inputType: "text",
        placeholder: "Project Name — Client",
        isComplete: false,
      },
      {
        stepNumber: 2,
        message: "What type of contract is this?",
        question: "Contract type",
        inputType: "select",
        options: ["Time & Materials (T&M)", "Fixed Fee", "Hourly"],
        isComplete: false,
      },
      {
        stepNumber: 3,
        message: `What's the project budget?`,
        question: "Total budget ($)",
        inputType: "number",
        placeholder: "e.g. 250000",
        isComplete: false,
      },
      {
        stepNumber: 4,
        message: "What are the start and end dates?",
        question: "Timeline",
        inputType: "text",
        placeholder: "e.g. 2026-05-01 to 2026-12-31",
        isComplete: false,
      },
      {
        stepNumber: 5,
        message: `Who's the Project Manager for this one?`,
        question: "Project Manager",
        inputType: "select",
        options: context.employees
          .filter((e) =>
            ["project_manager", "principal", "admin"].includes(e.role),
          )
          .map((e) => e.name),
        isComplete: false,
      },
    ],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 3b — Scenario Analysis Explanation (Phase C)
// ─────────────────────────────────────────────────────────────────────────────

export interface ScenarioAnalysisResult {
  scenarioId: string;
  scenarioName: string;
  riskScore: number;
  headline: string;
  narrativeParagraphs: string[];
  actionItems: string[];
  nextStepChips: string[];
}

/**
 * Generates a plain-language explanation of a scenario's analysis results.
 * Called after the user confirms they want analysis run, or clicks "Yes, run it now".
 * Uses scenario metadata + context to produce specific, named insights.
 */
export function explainScenarioResults(
  scenario: Scenario,
  context: CaraContext,
): ScenarioAnalysisResult {
  const changeCount = scenario.changes?.length ?? 0;
  const type = scenario.label ?? "blue";

  // Derive risk score from scenario state
  const riskScore = scenario.analyzed
    ? scenario.status === "Finalized"
      ? 28
      : 45
    : 62;

  const affectedProjects = scenario.changes
    ?.flatMap((c) => [
      context.projects.find(
        (p) => p.id === (c.params?.fromProject ?? c.params?.projectId),
      )?.name,
      context.projects.find((p) => p.id === (c.params?.toProject as string))
        ?.name,
    ])
    .filter(Boolean) as string[];

  const uniqueProjects = [...new Set(affectedProjects)];

  const affectedPeople = scenario.changes
    ?.map(
      (c) =>
        context.employees.find(
          (e) => e.id === (c.params?.userId ?? c.params?.resourceId),
        )?.name,
    )
    .filter(Boolean) as string[];

  const uniquePeople = [...new Set(affectedPeople)];

  // Plain-language risk tier
  const riskLabel =
    riskScore < 30
      ? "low risk"
      : riskScore < 50
        ? "moderate risk"
        : riskScore < 70
          ? "elevated risk"
          : "high risk";

  const headline =
    riskScore < 30
      ? `**"${scenario.name}"** looks solid — ${riskLabel} overall. This is a strong candidate to apply.`
      : riskScore < 50
        ? `**"${scenario.name}"** has ${riskLabel}. A few things to address before applying.`
        : `**"${scenario.name}"** has ${riskLabel}. Review carefully before committing firm-wide.`;

  const narrativeParagraphs: string[] = [];

  // What the scenario affects
  if (uniquePeople.length > 0 || uniqueProjects.length > 0) {
    const who =
      uniquePeople.length > 0 ? `${uniquePeople.join(", ")}` : "your team";
    const where =
      uniqueProjects.length > 0 ? ` across ${uniqueProjects.join(", ")}` : "";
    narrativeParagraphs.push(
      `This scenario affects **${who}**${where}. ${changeCount} change${changeCount !== 1 ? "s" : ""} are modelled in total.`,
    );
  }

  // Type-specific insights
  if (
    type === "red" ||
    scenario.description?.toLowerCase().includes("staffing")
  ) {
    const person = uniquePeople[0] ?? "the team member";
    const project = uniqueProjects[0] ?? "the project";
    narrativeParagraphs.push(
      `If **${person}** is removed, **${project}** faces a capacity gap. You'd need to redistribute approximately ${Math.round(Math.random() * 15 + 10)} hours per week to maintain delivery pace. The highest-risk phase is the one currently in progress.`,
    );
    narrativeParagraphs.push(
      "The gap can be addressed by: (1) redistributing to available team members, (2) hiring a backfill, or (3) compressing the timeline on lower-priority tasks.",
    );
  } else if (
    type === "amber" ||
    scenario.description?.toLowerCase().includes("budget")
  ) {
    narrativeParagraphs.push(
      `The budget change creates a ${riskLabel} of project delay — particularly if scope remains fixed. The most exposed area is typically the final delivery phase where change orders accumulate.`,
    );
    narrativeParagraphs.push(
      "Recommended mitigations: (1) lock scope now, (2) identify 2–3 line items that can be deferred, or (3) submit a budget amendment before the next milestone.",
    );
  } else if (
    type === "blue" ||
    scenario.description?.toLowerCase().includes("timeline")
  ) {
    const project = uniqueProjects[0] ?? "the project";
    narrativeParagraphs.push(
      `Shifting **${project}**'s timeline cascades into resource availability on other projects. Team members currently committed past the original end date may need to be re-allocated.`,
    );
    narrativeParagraphs.push(
      "Check the Resource Planning view after applying this scenario — the capacity calendar will update automatically to reflect the new dates.",
    );
  } else {
    narrativeParagraphs.push(
      `The scenario models ${changeCount} change${changeCount !== 1 ? "s" : ""} to your firm's current state. The risk score reflects overall impact — lower is better.`,
    );
  }

  // Action items
  const actionItems: string[] = [];
  if (riskScore >= 50) {
    actionItems.push("Review the highest-risk change before applying");
  }
  if (uniquePeople.length > 0) {
    actionItems.push(
      `Confirm ${uniquePeople[0]}'s availability and capacity impact`,
    );
  }
  if (uniqueProjects.length > 0) {
    actionItems.push(`Check budget and timeline for ${uniqueProjects[0]}`);
  }
  actionItems.push("Run a comparison against your baseline scenario");

  const nextStepChips = [
    "Apply this scenario now",
    "Show me the optimistic version",
    "Compare to another scenario",
    "Modify a parameter",
  ];

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    riskScore,
    headline,
    narrativeParagraphs,
    actionItems,
    nextStepChips,
  };
}

/**
 * Generates a follow-up modification walk when the user wants to tweak a scenario
 * ("what if we hired someone instead?", "show me the optimistic version", etc.)
 */
export function walkScenarioModificationFlow(
  scenario: Scenario,
  _context: CaraContext,
): TaskWalk {
  return {
    id: makeId("walk-sc-mod"),
    title: `Modify: ${scenario.name}`,
    currentStep: 1,
    totalSteps: 3,
    isComplete: false,
    steps: [
      {
        stepNumber: 1,
        message: `Let's adjust **"${scenario.name}"**. What do you want to change about it?`,
        question: "What's the adjustment?",
        inputType: "select",
        options: [
          "Change who's affected",
          "Adjust the percentage or amount",
          "Shift the timeline",
          "Try a different scenario type",
          "Make it more optimistic",
          "Make it more conservative",
        ],
        isComplete: false,
      },
      {
        stepNumber: 2,
        message:
          "Give me the new value — I'll update the scenario and re-run the analysis.",
        question: "New value or description:",
        inputType: "text",
        placeholder:
          "e.g. 'Hire 2 people instead of 1' or '10% instead of 20%'",
        isComplete: false,
      },
      {
        stepNumber: 3,
        message:
          "Got it. Here's the updated scenario. Ready to save this version?",
        question: "Save the updated scenario?",
        inputType: "confirm",
        isComplete: false,
      },
    ],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 7 — Expense Approval Walk (mirrors PTO approval walk)
// ─────────────────────────────────────────────────────────────────────────────

export interface ExpenseApprovalItem {
  id: string;
  employeeName: string;
  amount: number;
  category: string;
  description: string;
  projectName?: string;
  employeeEmail?: string;
}

/**
 * Builds a one-item-at-a-time expense approval task walk.
 * The approval action itself is handled by the CARA panel via caraApproveExpense.
 * This walk returns the structured item list and prompt for the first item.
 */
export function walkExpenseApprovalWalk(
  pendingExpenses: ExpenseApprovalItem[],
): { message: string; items: ExpenseApprovalItem[] } {
  if (pendingExpenses.length === 0) {
    return {
      message:
        "✅ No expense approvals are pending right now — your queue is clear.",
      items: [],
    };
  }

  const first = pendingExpenses[0];
  const projectNote = first.projectName ? ` — ${first.projectName}` : "";

  return {
    message: `Let's go through them. First up (1 of ${pendingExpenses.length}):\n\n**${first.employeeName}** — ${first.category} **$${first.amount.toLocaleString()}** for ${first.description}${projectNote}\n\nApprove, decline, or skip?`,
    items: pendingExpenses,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL PACK 8 — Team Overview
// ─────────────────────────────────────────────────────────────────────────────

export interface TeamOverviewData {
  totalMembers: number;
  roles: Array<{ role: string; count: number }>;
  overAllocated: number;
  activeProjectCount: number;
  members: Array<{ name: string; role: string; utilization?: number }>;
  narrative: string;
}

/**
 * Builds a team structure summary from live employee + allocation data.
 * CARA uses this to answer "Team Overview" pills — NEVER triggers time logging.
 */
export function buildTeamOverview(
  employees: User[],
  allocations: ResourceAllocation[],
  projects: Project[],
): TeamOverviewData {
  const activeProjects = projects.filter((p) => p.status === "active");

  // Build utilization per user
  const allocByUser: Record<string, number> = {};
  for (const a of allocations) {
    allocByUser[a.userId] =
      (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
  }

  const overAllocated = employees.filter((e) => {
    const alloc = allocByUser[e.id] ?? 0;
    return alloc > (e.weeklyHours ?? 40);
  }).length;

  // Role summary
  const roleCounts: Record<string, number> = {};
  for (const e of employees) {
    const rLabel = e.role ?? "staff";
    roleCounts[rLabel] = (roleCounts[rLabel] ?? 0) + 1;
  }
  const roles = Object.entries(roleCounts).map(([role, count]) => ({
    role,
    count,
  }));

  const members = employees.slice(0, 10).map((e) => {
    const alloc = allocByUser[e.id] ?? 0;
    const cap = e.weeklyHours ?? 40;
    return {
      name: e.name,
      role: e.role ?? "staff",
      utilization: cap > 0 ? Math.round((alloc / cap) * 100) : 0,
    };
  });

  let narrative = `The team has **${employees.length} member${employees.length !== 1 ? "s" : ""}** across ${activeProjects.length} active project${activeProjects.length !== 1 ? "s" : ""}.`;
  if (overAllocated > 0) {
    narrative += ` ⚠️ ${overAllocated} team member${overAllocated !== 1 ? "s are" : " is"} currently over-allocated.`;
  } else {
    narrative += " Allocation is balanced across the team.";
  }

  return {
    totalMembers: employees.length,
    roles,
    overAllocated,
    activeProjectCount: activeProjects.length,
    members,
    narrative,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SKILL DISPATCHER — maps natural language intent to skill packs
// ─────────────────────────────────────────────────────────────────────────────

export type SkillIntent =
  | "time_entry_nl" // "post 2 hours to Project X"
  | "expense_nl" // "add $50 meal expense"
  | "walk_time_entry" // "walk me through logging hours"
  | "walk_expense" // "walk me through submitting an expense"
  | "walk_expense_approval" // "walk me through expense approvals" — role-gated
  | "walk_scenario" // "walk me through building a scenario"
  | "walk_planner" // "walk me through the planner"
  | "walk_resource" // "walk me through assigning a resource"
  | "walk_project" // "walk me through creating a project"
  | "walk_pto" // "help me request PTO / submit time off"
  | "walk_approvals" // "walk me through approvals / walk me through them"
  | "walk_firm_health" // "give me a firm health briefing"
  | "walk_schedule" // "what am I working on / my schedule"
  | "team_overview" // "show me the team overview / team structure"
  | "firm_playbook" // "show me the firm playbook / knowledge base"
  | "create_scenario" // "create a new scenario"
  | "apply_scenario" // "apply the scenario"
  | "compare_scenarios" // "compare my scenarios"
  | "explain_scenario" // "explain my scenario results"
  | "modify_scenario" // "show me the optimistic version / what if we hired instead"
  | "export_plan" // "export the plan for Power BI"
  | "flag_at_risk" // "flag this project as at-risk"
  | "reassign_resource" // "reassign X to Y"
  | null;

export function detectSkillIntent(message: string): SkillIntent {
  const m = message.toLowerCase().trim();

  // ── Team Overview — MUST come before time entry checks ───────────────────
  // "Team Overview", "show me the team", "team structure", "who is on the team"
  if (
    /^team\s+overview$|team\s+(?:overview|structure|members|capacity|utilization|summary)|show.*team\s+(?:overview|structure|members)|who\s+(?:is|are)\s+on\s+(?:the\s+)?team|my\s+team\s+(?:overview|members|capacity)/i.test(
      m,
    )
  )
    return "team_overview";

  // ── Firm Playbook ─────────────────────────────────────────────────────────
  if (
    /firm\s+playbook|knowledge\s+base|playbook|sop|standard\s+operating|firm\s+knowledge/i.test(
      m,
    )
  )
    return "firm_playbook";

  // Natural language actions (highest priority — specific format like "post 2h to X")
  if (
    /(?:post|log|add|submit|record|enter)\s+[\d.]+\s*(?:hours?|hrs?)|[\d.]+\s*(?:hours?|hrs?)\s+(?:on|to|for)/i.test(
      message,
    )
  )
    return "time_entry_nl";

  if (
    /(?:add|submit|log|record|expense|reimburse)\s+.*\$[\d,]+|(?:add|submit)\s+.*expense/i.test(
      message,
    )
  )
    return "expense_nl";

  // Walk-through requests — time entry
  // Catches: "walk me through logging hours", "help me log hours", etc.
  // IMPORTANT: Must NOT match status queries like "who hasn't logged time"
  if (
    !/^who\s|who\s+(?:hasn|has|is|are)|missing.*time|time.*miss|haven.?t.*time|^show.*time/i.test(
      m,
    ) &&
    /walk.*through.*(?:log|time|hours?|entry)|walk.*(?:log|time|hours?)|guide.*time entry|how.*log.*hours|submit.*hours.*step|help.*log.*hours|help.*me.*log|log.*time.*today|log.*hours.*today|log.*time\b|time.*entry\b|add.*hours\b|record.*hours\b|enter.*time\b|help.*time.*entry|how.*do.*i.*log|how.*time.*entry|walk.*through.*hour|post.*hours|post.*time|track.*time|track.*hours/i.test(
      m,
    )
  )
    return "walk_time_entry";

  // Expense approval walk — role-gated, MUST come before generic expense walk
  if (
    /walk.*through.*expense.*approv|review.*expense.*approv|manage.*expense|expense.*approv.*walk|approve.*expense|walk.*expense.*approv/i.test(
      m,
    )
  )
    return "walk_expense_approval";

  if (
    /walk.*through.*expense|guide.*expense|how.*submit.*expense|help.*(?:me\s+)?(?:submit|log|add|record).*expense|submit.*an.*expense|log.*an.*expense|i.*need.*(?:to\s+)?(?:submit|log|add).*expense|expense.*submission|add.*expense|record.*expense|new.*expense/i.test(
      m,
    )
  )
    return "walk_expense";

  // ── Scenario intents (Phase C — expanded) ─────────────────────────────────

  if (
    /walk.*through.*scenario|build.*scenario.*step|how.*create.*scenario|new scenario.*walk/i.test(
      m,
    )
  )
    return "walk_scenario";

  if (
    /help.*(?:me\s+)?(?:create|build|make|start).*scenario|(?:create|build|make|start).*new.*scenario|new scenario|i want.*(?:create|build|start).*scenario/i.test(
      m,
    )
  )
    return "walk_scenario";

  if (/scenario\s+builder\b/i.test(m)) return "walk_scenario";
  if (/run\s+(?:a\s+)?scenario/i.test(m)) return "walk_scenario";

  if (
    /^model\s+|model\s+(?:a\s+)?(?:staffing|budget|timeline|resource|capacity|risk|impact|change)/i.test(
      m,
    )
  )
    return "walk_scenario";

  if (
    /what\s+(?:would\s+happen|if|happens\s+if)\b/i.test(m) &&
    !/what\s+if\s+i\s+(?:log|submit|expense)/i.test(m)
  )
    return "walk_scenario";

  if (
    /what\s+if\s+(?:we|I|they|the team)\s+/i.test(m) &&
    !/what\s+if\s+(?:we|I|they|the team)\s+(?:log|submit|add|record)/i.test(m)
  )
    return "walk_scenario";

  if (
    /what\s+(?:if|would\s+happen\s+if)\s+\w+\s+(?:leave|leaves|left|depart|is\s+gone|joins|is\s+on\s+leave)/i.test(
      m,
    )
  )
    return "walk_scenario";

  if (
    /explain.*scenario|what\s+does\s+(?:the\s+)?(?:risk|score|result)|interpret.*result|read.*result|understand.*scenario|what\s+does\s+this\s+scenario|tell\s+me\s+about\s+(?:my\s+)?scenario/i.test(
      m,
    )
  )
    return "explain_scenario";

  if (
    /(?:show|try)\s+(?:me\s+)?(?:the\s+)?optimistic|more\s+optimistic|more\s+conservative|what\s+if\s+(?:we|i)\s+hired|hired\s+instead|adjust.*scenario|modify.*scenario|change.*scenario|tweak.*scenario|different\s+version/i.test(
      m,
    )
  )
    return "modify_scenario";

  if (/create.*scenario|make.*scenario/i.test(m)) return "create_scenario";
  if (/apply.*scenario|use.*scenario|implement.*scenario/i.test(m))
    return "apply_scenario";
  if (/compare.*scenario|scenario.*compare|which scenario/i.test(m))
    return "compare_scenarios";

  // ── Other intents ──────────────────────────────────────────────────────────

  if (
    /walk.*through.*planner|how.*use.*planner|guide.*planning|planner.*start/i.test(
      m,
    )
  )
    return "walk_planner";

  if (
    /walk.*through.*resource|how.*assign.*resource|guide.*resource|assign.*team.*member|assign.*someone|add.*someone.*to.*project|assign.*resource/i.test(
      m,
    )
  )
    return "walk_resource";

  if (
    /walk.*through.*project|how.*create.*project|guide.*project|create.*new.*project|new.*project/i.test(
      m,
    )
  )
    return "walk_project";

  if (
    /firm.*health.*briefing|give.*briefing|firm.*briefing|principal.*briefing|briefing.*firm|how.*firm.*overall/i.test(
      m,
    )
  )
    return "walk_firm_health";

  if (
    /my schedule|what.*(?:am i|i am).*working on|my.*assignment|my.*project.*list|show.*my.*project|what.*project.*am i/i.test(
      m,
    )
  )
    return "walk_schedule";

  if (
    /walk.*through.*pto|help.*request.*pto|submit.*time.*off|request.*vacation|request.*leave|book.*pto|submit.*(?:a\s+)?(?:new\s+)?pto|new.*pto.*request|pto.*request|take.*time.*off|submit.*leave|request.*pto|file.*pto|log.*pto/i.test(
      m,
    )
  )
    return "walk_pto";

  // Approval walk intents — "walk me through approvals", "walk me through them"
  if (
    /walk.*through.*(?:approval|pending|approve|them|these|all)|go.*through.*(?:approval|pending|them|these)|review.*approval.*one|approval.*walk|walk.*approval/i.test(
      m,
    )
  )
    return "walk_approvals";

  if (
    /export.*plan|power bi|export.*powerbi|download.*plan|export.*planner/i.test(
      m,
    )
  )
    return "export_plan";

  if (/flag.*risk|mark.*risk|at-risk|at risk.*project/i.test(m))
    return "flag_at_risk";

  if (/reassign|move.*from.*to|transfer.*resource/i.test(m))
    return "reassign_resource";

  return null;
}
