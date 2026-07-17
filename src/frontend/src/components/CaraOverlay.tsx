/**
 * CaraOverlay.tsx — Cara Mode: Self-Contained Chat Interface
 *
 * Full GPT/Copilot-style chat. All responses, guided flows, pill selectors,
 * preview cards, and confirmations render directly here. No sidebar bounce.
 *
 * Layout: compact header → scrollable chat → pills row → prompt input
 *
 * Shares localStorage key "ccore-cara-ai-messages-v3" with CaraAIPanel
 * so history is unified across both interfaces.
 */

import CaraStateDiffCard from "@/components/CaraStateDiffCard";
import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";
import {
  APPROVAL_THRESHOLDS,
  BackendError,
  ExpenseCategory,
  ExpenseStatus,
  PTOType,
  useBackendService,
  validateExpenseClient,
  validatePTOClient,
  validateTimeEntryClient,
} from "@/hooks/useBackendService";
import type {
  ApprovalRequest,
  Expense,
  PTORequest,
  WorkflowIntentObject,
} from "@/hooks/useBackendService";
import {
  getUserPatterns,
  isFirstLogin,
  markFirstLoginSeen,
  recordPillTap,
  recordUserAction,
  recordWorkflowActivity,
  useDynamicStatusContext,
} from "@/hooks/useCaraMemory";
import {
  useAllocationsStore,
  useEmployeesStore,
  useExpensesStore,
  usePTOStore,
  useProjectsStore,
  useScenariosStore,
  useTimeEntriesStore,
} from "@/store/appStore";
import { useBQEDataMart } from "@/store/bqeStore";
import {
  analyzeResourceConflicts,
  buildFirmHealthSnapshot,
  computePredictiveBriefing,
  getTopAlerts,
  parseExpenseCommand,
  parseTimeEntryCommand,
  sanitizeCaraResponse,
  summarizeProjectHealth,
} from "@/utils/caraDataIntelligence";
import {
  detectCancelIntent,
  detectOutOfScope,
  detectSkillIntent,
  executeApprovePTO,
  executeCreateScenarioFromWalk,
  executeSubmitExpense,
  executeSubmitPTORequest,
  executeSubmitTimeEntry,
  getOutOfScopeResponse,
  walkExpenseFlow,
  walkScenarioCreationFlow,
} from "@/utils/caraSkillPacks";
import type {
  ApprovalPayload,
  CaraContext,
  TaskWalk,
} from "@/utils/caraSkillPacks";
import {
  captureState,
  computeDiff,
  simulateWorkflow,
} from "@/utils/stateDiffEngine";
import type { StateDiff } from "@/utils/stateDiffEngine";
import { useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckSquare,
  Clock,
  DollarSign,
  FolderOpen,
  LayoutGrid,
  Loader2,
  Monitor,
  Receipt,
  Send,
  Sparkles,
  Users,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

// ── CaraOverlay has its own separate storage key from CaraAIPanel ─────────────
// IMPORTANT: CaraAIPanel uses "ccore-cara-ai-messages-v3".
// CaraOverlay uses its own key so the two don't bleed old messages into each other.
// v2: taskContext is NOW persisted so lastTaskContext works across re-renders
const STORAGE_KEY = "ccore-cara-overlay-messages-v2";
const MAX_STORED = 60;

// ── Types ─────────────────────────────────────────────────────────────────────

interface ActionSuggestion {
  label: string;
  href?: string;
}

interface TaskWalkContext {
  taskType:
    | "time_entry"
    | "expense"
    | "expense_walk"
    | "scenario"
    | "onboarding"
    | "generic"
    | "pto_request"
    | "pto_approve"
    | "resource_assignment"
    | "resource_assignment_walk"
    | "project_creation_walk"
    | "reconcile_time"
    | "reconcile_expense"
    | "reconcile_approvals"
    | "approval_walk";
  currentStep: number;
  totalSteps: number;
  data: Record<string, unknown>;
  awaitingConfirmation?: boolean;
  pendingQuestion?: string;
  pendingAction?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "cara";
  content: string;
  timestamp: number;
  isError?: boolean;
  actions?: ActionSuggestion[];
  taskContext?: TaskWalkContext;
  approvalPayload?: ApprovalPayload;
  approvalKey?: string;
  /** When set, renders an inline CaraStateDiffCard after the message bubble */
  diffCard?: {
    diff: StateDiff;
    approvalKey: string;
    title: string;
  };
}

interface ActiveWalk {
  walk: TaskWalk;
  answers: Record<number, string>;
}

interface FunctionPill {
  id: string;
  label: string;
  icon: React.ReactNode;
  description: string;
  caraPrompt: string;
  badge?: number | string;
  badgeColor?: "emerald" | "amber" | "red";
}

interface ResponsePayload {
  text: string;
  actions?: ActionSuggestion[];
  taskContext?: TaskWalkContext | null;
  approvalPayload?: ApprovalPayload;
  approvalKey?: string;
  /** When present, renders a StateDiffCard inline in the chat bubble */
  diffCard?: {
    diff: StateDiff;
    approvalKey: string;
    title: string;
  };
}

// ── localStorage helpers ──────────────────────────────────────────────────────

function loadMessages(): ChatMessage[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored) as ChatMessage[];
    // Revive taskContext — it is now persisted so lastTaskContext works correctly.
    // approvalPayload is NOT revived (buttons must not appear on reload — they'd be stale).
    return parsed.map((msg) => ({
      ...msg,
      actions: msg.actions?.map(({ label, href }) => ({ label, href })),
      approvalPayload: undefined, // don't revive approval gates — stale after reload
      diffCard: undefined, // don't revive diff cards — stale after reload
    }));
  } catch {
    return [];
  }
}

function saveMessages(messages: ChatMessage[]): void {
  try {
    const toStore = messages.slice(-MAX_STORED).map((m) => ({
      ...m,
      // Persist taskContext so lastTaskContext survives re-renders and soft refreshes.
      // Strip only approvalPayload and diffCard (UI-only, stale after reload).
      approvalPayload: undefined,
      diffCard: undefined,
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    /* quota */
  }
}

// ── Role-aware pills ──────────────────────────────────────────────────────────
// Returns ALL pills for role; callers slice to top N for initial display.

function buildPillsForRole(
  role: UserRole,
  pendingApprovals: number,
  draftExpenses: number,
  activeProjects: number,
  pendingPTO: number,
  daysSinceTimeEntry: number,
  overBudgetCount: number,
  missingTimeCount: number,
  isFirmWide = false,
): FunctionPill[] {
  const approvalLabel = isFirmWide
    ? `Review Approvals (Firm-wide${pendingApprovals > 0 ? `: ${pendingApprovals}` : ""})`
    : "Review Approvals";

  const staffPills: FunctionPill[] = [
    {
      id: "log-time",
      label: "Log My Time",
      icon: <Clock className="size-4" />,
      description: "Track hours for your projects",
      caraPrompt: "Walk me through logging time",
      badge: daysSinceTimeEntry >= 2 ? `${daysSinceTimeEntry}d` : undefined,
      badgeColor: daysSinceTimeEntry > 2 ? "red" : "amber",
    },
    {
      id: "submit-expenses",
      label: "Submit Expenses",
      icon: <Receipt className="size-4" />,
      description: "Submit your expense claims",
      caraPrompt: "Help me submit an expense",
      badge: draftExpenses > 0 ? draftExpenses : undefined,
      badgeColor: "amber",
    },
    {
      id: "request-pto",
      label: "Request PTO",
      icon: <Calendar className="size-4" />,
      description: "Request time off",
      caraPrompt: "I need to request PTO",
    },
    {
      id: "my-projects",
      label: "My Projects",
      icon: <FolderOpen className="size-4" />,
      description: "View your active work",
      caraPrompt: "Show me the health of all my projects",
      badge: activeProjects > 0 ? activeProjects : undefined,
      badgeColor: "emerald",
    },
    {
      id: "ask-cara",
      label: "Ask Cara",
      icon: <Sparkles className="size-4" />,
      description: "Ask me anything",
      caraPrompt: "",
    },
  ];

  const pmPills: FunctionPill[] = [
    {
      id: "review-approvals",
      label: approvalLabel,
      icon: <CheckSquare className="size-4" />,
      description:
        pendingApprovals > 0
          ? `${pendingApprovals} item${pendingApprovals > 1 ? "s" : ""} need sign-off`
          : "No pending approvals",
      caraPrompt: "Walk me through my pending approvals",
      badge: pendingApprovals > 0 ? pendingApprovals : undefined,
      badgeColor: pendingApprovals > 3 ? "red" : "amber",
    },
    {
      id: "manage-pto",
      label: "Manage PTO Requests",
      icon: <Calendar className="size-4" />,
      description:
        pendingPTO > 0 ? `${pendingPTO} pending your review` : "No PTO pending",
      caraPrompt: "Walk me through my pending approvals",
      badge: pendingPTO > 0 ? pendingPTO : undefined,
      badgeColor: "amber",
    },
    {
      id: "project-health",
      label: "Project Health",
      icon: <BarChart3 className="size-4" />,
      description: "Budget and timeline status",
      caraPrompt: "Show me the health of all my projects",
      badge: overBudgetCount > 0 ? overBudgetCount : undefined,
      badgeColor: "red",
    },
    {
      id: "log-time",
      label: "Log My Time",
      icon: <Clock className="size-4" />,
      description: "Track your own hours",
      caraPrompt: "Walk me through logging time",
      badge: daysSinceTimeEntry >= 2 ? `${daysSinceTimeEntry}d` : undefined,
      badgeColor: "amber",
    },
    {
      id: "run-scenario",
      label: "Run Scenario",
      icon: <Zap className="size-4" />,
      description: "Model what-if changes safely",
      caraPrompt: "Walk me through creating a scenario",
    },
    {
      id: "team-capacity",
      label: "Team Capacity",
      icon: <Users className="size-4" />,
      description: "Who has capacity available",
      caraPrompt: "Who has capacity available right now?",
      badge: missingTimeCount > 0 ? missingTimeCount : undefined,
      badgeColor: "amber",
    },
    {
      id: "ask-cara",
      label: "Ask Cara",
      icon: <Sparkles className="size-4" />,
      description: "Ask me anything",
      caraPrompt: "",
    },
  ];

  const principalAdminPills: FunctionPill[] = [
    {
      id: "firm-health",
      label: "Firm Health",
      icon: <Building2 className="size-4" />,
      description: "Overall firm intelligence",
      caraPrompt: "Give me a firm health briefing",
      badge:
        overBudgetCount + (pendingApprovals > 3 ? 1 : 0) > 0
          ? overBudgetCount + pendingApprovals
          : undefined,
      badgeColor: "red",
    },
    {
      id: "review-approvals",
      label: approvalLabel,
      icon: <CheckSquare className="size-4" />,
      description: isFirmWide
        ? "Firm-wide expenses and PTO awaiting you"
        : "Expenses and PTO awaiting you",
      caraPrompt: "Walk me through my pending approvals",
      badge: pendingApprovals > 0 ? pendingApprovals : undefined,
      badgeColor: pendingApprovals > 3 ? "red" : "amber",
    },
    {
      id: "manage-pto",
      label: "Manage PTO Requests",
      icon: <Calendar className="size-4" />,
      description: isFirmWide
        ? pendingPTO > 0
          ? `${pendingPTO} firm-wide pending`
          : "No PTO pending"
        : pendingPTO > 0
          ? `${pendingPTO} pending your review`
          : "No PTO pending",
      caraPrompt: "Walk me through my pending approvals",
      badge: pendingPTO > 0 ? pendingPTO : undefined,
      badgeColor: "amber",
    },
    {
      id: "resource-planning",
      label: "Resource Planning",
      icon: <LayoutGrid className="size-4" />,
      description: "Team capacity and allocation",
      caraPrompt: "Show me resource conflicts and capacity",
    },
    {
      id: "run-scenario",
      label: "Run Scenario",
      icon: <Zap className="size-4" />,
      description: "Strategic what-if modeling",
      caraPrompt: "Walk me through creating a scenario",
    },
    {
      id: "team-overview",
      label: "Team Overview",
      icon: <Users className="size-4" />,
      description: "Full team structure and workload",
      caraPrompt: "Show me the team overview",
      badge: missingTimeCount > 0 ? missingTimeCount : undefined,
      badgeColor: "amber",
    },
    {
      id: "ask-cara",
      label: "Ask Cara",
      icon: <Sparkles className="size-4" />,
      description: "Ask me anything",
      caraPrompt: "",
    },
  ];

  const financePills: FunctionPill[] = [
    {
      id: "review-approvals",
      label: approvalLabel,
      icon: <CheckSquare className="size-4" />,
      description: "Expenses awaiting sign-off",
      caraPrompt: "Walk me through my pending approvals",
      badge: pendingApprovals > 0 ? pendingApprovals : undefined,
      badgeColor: "amber",
    },
    {
      id: "project-health",
      label: "Budget Health",
      icon: <DollarSign className="size-4" />,
      description: "All project financial status",
      caraPrompt: "Summarize budget health across all projects",
      badge: overBudgetCount > 0 ? overBudgetCount : undefined,
      badgeColor: "red",
    },
    {
      id: "run-scenario",
      label: "Run Scenario",
      icon: <Zap className="size-4" />,
      description: "Model financial scenarios",
      caraPrompt: "Walk me through creating a scenario",
    },
    {
      id: "ask-cara",
      label: "Ask Cara",
      icon: <Sparkles className="size-4" />,
      description: "Ask me anything",
      caraPrompt: "",
    },
  ];

  const hrPills: FunctionPill[] = [
    {
      id: "manage-pto",
      label: "Manage PTO Requests",
      icon: <Calendar className="size-4" />,
      description:
        pendingPTO > 0 ? `${pendingPTO} requests pending` : "No PTO pending",
      caraPrompt: "Walk me through my pending approvals",
      badge: pendingPTO > 0 ? pendingPTO : undefined,
      badgeColor: "amber",
    },
    {
      id: "review-pto",
      label: "Review PTO",
      icon: <Calendar className="size-4" />,
      description:
        pendingPTO > 0 ? `${pendingPTO} requests pending` : "Time-off requests",
      caraPrompt: "Walk me through my pending approvals",
      badge: pendingPTO > 0 ? pendingPTO : undefined,
      badgeColor: "amber",
    },
    {
      id: "team-capacity",
      label: "Team Capacity",
      icon: <Users className="size-4" />,
      description: "Headcount and availability",
      caraPrompt: "Show me who is over-allocated",
    },
    {
      id: "ask-cara",
      label: "Ask Cara",
      icon: <Sparkles className="size-4" />,
      description: "Ask me anything",
      caraPrompt: "",
    },
  ];

  switch (role) {
    case "staff":
      return staffPills;
    case "project_manager":
      return pmPills;
    case "principal":
    case "admin":
      return principalAdminPills;
    case "finance":
      return financePills;
    case "hr":
      return hrPills;
    default:
      return staffPills;
  }
}

// ── Pill Badge ────────────────────────────────────────────────────────────────

function PillBadge({
  badge,
  color = "amber",
}: { badge: number | string; color?: "emerald" | "amber" | "red" }) {
  const colorMap = {
    emerald: "bg-emerald-500 text-white",
    amber: "bg-amber-500 text-white",
    red: "bg-red-500 text-white",
  };
  return (
    <span
      className={`absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full text-[9px] font-bold flex items-center justify-center px-1 shadow-sm ${colorMap[color]}`}
    >
      {badge}
    </span>
  );
}

// ── CaraGhostOrb (compact header, 36px) ──────────────────────────────────────

function CaraGhostOrbCompact({
  active = false,
  successFlash = false,
}: {
  active?: boolean;
  successFlash?: boolean;
}) {
  return (
    <div className="relative flex items-center justify-center shrink-0">
      <motion.div
        className="absolute w-12 h-12 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, oklch(0.62 0.18 145 / 0.18) 0%, transparent 70%)",
        }}
        animate={
          active
            ? { scale: [1, 1.5, 1], opacity: [0.4, 0.8, 0.4] }
            : { scale: [1, 1.35, 1], opacity: [0.2, 0.5, 0.2] }
        }
        transition={{
          duration: active ? 1.0 : 3.0,
          repeat: Number.POSITIVE_INFINITY,
          ease: "easeInOut",
        }}
      />
      <motion.div
        className="relative w-9 h-9 rounded-full flex items-center justify-center"
        style={{
          background:
            "radial-gradient(circle at 35% 35%, #4ade80 0%, #22c55e 50%, #15803d 100%)",
          border: "1.5px solid rgba(74,222,128,0.5)",
        }}
        animate={
          successFlash
            ? {
                boxShadow: [
                  "0 0 12px rgba(34,197,94,0.4)",
                  "0 0 40px rgba(34,197,94,1), 0 0 80px rgba(34,197,94,0.4)",
                  "0 0 12px rgba(34,197,94,0.4)",
                ],
                scale: [1, 1.15, 1],
              }
            : active
              ? {
                  boxShadow: [
                    "0 0 12px rgba(34,197,94,0.5)",
                    "0 0 24px rgba(34,197,94,0.8)",
                    "0 0 12px rgba(34,197,94,0.5)",
                  ],
                  scale: [1, 1.06, 1],
                }
              : {
                  boxShadow: [
                    "0 0 10px rgba(34,197,94,0.3)",
                    "0 0 18px rgba(34,197,94,0.5)",
                    "0 0 10px rgba(34,197,94,0.3)",
                  ],
                  scale: [1, 1.04, 1],
                }
        }
        transition={
          successFlash
            ? { duration: 0.4, ease: "easeOut" }
            : {
                duration: active ? 1.0 : 3.0,
                repeat: successFlash ? 0 : Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }
        }
      >
        <Sparkles className="size-4 text-white opacity-90" />
      </motion.div>
    </div>
  );
}

// ── CaraGhostOrbLarge (welcome screen, 48px) ──────────────────────────────────

function CaraGhostOrbLarge({ active = false }: { active?: boolean }) {
  return (
    <div className="relative flex items-center justify-center">
      {/* Outer glow ring */}
      <motion.div
        className="absolute rounded-full pointer-events-none"
        style={{
          width: "80px",
          height: "80px",
          background:
            "radial-gradient(circle, oklch(0.62 0.18 145 / 0.2) 0%, transparent 70%)",
        }}
        animate={
          active
            ? { scale: [1, 1.6, 1], opacity: [0.3, 0.7, 0.3] }
            : { scale: [1, 1.4, 1], opacity: [0.2, 0.5, 0.2] }
        }
        transition={{
          duration: active ? 1.2 : 3.5,
          repeat: Number.POSITIVE_INFINITY,
          ease: "easeInOut",
        }}
      />
      {/* Middle ring */}
      <motion.div
        className="absolute rounded-full pointer-events-none"
        style={{
          width: "62px",
          height: "62px",
          background: "transparent",
          border: "1px solid rgba(34,197,94,0.25)",
        }}
        animate={{ scale: [1, 1.15, 1], opacity: [0.4, 0.8, 0.4] }}
        transition={{
          duration: 2.5,
          repeat: Number.POSITIVE_INFINITY,
          ease: "easeInOut",
          delay: 0.5,
        }}
      />
      {/* Core orb */}
      <motion.div
        className="relative w-12 h-12 rounded-full flex items-center justify-center"
        style={{
          background:
            "radial-gradient(circle at 35% 35%, #4ade80 0%, #22c55e 50%, #15803d 100%)",
          border: "2px solid rgba(74,222,128,0.5)",
        }}
        animate={{
          boxShadow: active
            ? [
                "0 0 16px rgba(34,197,94,0.6)",
                "0 0 32px rgba(34,197,94,0.9)",
                "0 0 16px rgba(34,197,94,0.6)",
              ]
            : [
                "0 0 16px rgba(34,197,94,0.4)",
                "0 0 28px rgba(34,197,94,0.6), 0 0 48px rgba(34,197,94,0.15)",
                "0 0 16px rgba(34,197,94,0.4)",
              ],
          scale: [1, 1.06, 1],
        }}
        transition={{
          duration: active ? 1.2 : 3.5,
          repeat: Number.POSITIVE_INFINITY,
          ease: "easeInOut",
        }}
      >
        <Sparkles className="size-5 text-white opacity-90" />
      </motion.div>
    </div>
  );
}

// ── ApprovalGate ──────────────────────────────────────────────────────────────

function ApprovalGate({
  payload,
  approvalKey,
  onConfirm,
  onCancel,
}: {
  payload: ApprovalPayload;
  approvalKey: string;
  onConfirm: (key: string) => void;
  onCancel: (key: string) => void;
}) {
  const isRed = payload.reversibility === "destructive";
  const isGreen = payload.reversibility === "safe";
  const borderColor = isRed
    ? "rgba(239,68,68,0.3)"
    : isGreen
      ? "rgba(16,185,129,0.25)"
      : "rgba(245,158,11,0.3)";
  const bgColor = isRed
    ? "rgba(254,242,242,0.97)"
    : isGreen
      ? "rgba(240,253,244,0.97)"
      : "rgba(255,251,235,0.97)";
  const titleColor = isRed
    ? "#dc2626"
    : isGreen
      ? "oklch(0.42 0.18 162)"
      : "#92400e";
  const revLabel = isRed
    ? "⚠️ Cannot be undone"
    : isGreen
      ? "Safe — reversible"
      : "Significant change";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mt-2 rounded-xl border overflow-hidden"
      style={{ border: `1px solid ${borderColor}`, background: bgColor }}
      data-ocid={`cara-overlay.approval_gate.${approvalKey}`}
    >
      <div className="px-3 py-2.5 space-y-2">
        <p className="text-[11px] font-bold" style={{ color: titleColor }}>
          {payload.title}
        </p>
        <p className="text-[11px] leading-snug" style={{ color: "#374151" }}>
          {payload.summary}
        </p>
        {payload.impactPreview && (
          <p
            className="text-[10px] leading-snug rounded-lg px-2 py-1.5"
            style={{ background: "rgba(0,0,0,0.04)", color: "#6b7280" }}
          >
            {payload.impactPreview}
          </p>
        )}
        <p className="text-[9px] font-semibold" style={{ color: titleColor }}>
          {revLabel}
        </p>
      </div>
      <div className="flex gap-2 px-3 pb-3">
        <button
          type="button"
          onClick={() => onConfirm(approvalKey)}
          data-ocid={`cara-overlay.approval_gate.${approvalKey}.confirm_button`}
          className="flex-1 text-[11px] font-bold py-2.5 rounded-lg transition-all active:scale-95"
          style={{
            background: isRed ? "#dc2626" : "oklch(0.52 0.2 162)",
            color: "#fff",
          }}
        >
          ✦ {payload.actionLabel || "Make It So"}
        </button>
        <button
          type="button"
          onClick={() => onCancel(approvalKey)}
          data-ocid={`cara-overlay.approval_gate.${approvalKey}.cancel_button`}
          className="flex-1 text-[11px] font-medium py-2.5 rounded-lg"
          style={{
            background: "rgba(0,0,0,0.05)",
            color: "#6b7280",
            border: "1px solid rgba(0,0,0,0.1)",
          }}
        >
          {payload.cancelLabel}
        </button>
      </div>
    </motion.div>
  );
}

// ── TaskWalkPanel ─────────────────────────────────────────────────────────────

function TaskWalkPanel({
  activeWalk,
  onAnswer,
  onCancel,
}: {
  activeWalk: ActiveWalk;
  onAnswer: (stepNum: number, answer: string) => void;
  onCancel: () => void;
}) {
  const { walk } = activeWalk;
  const currentStep = walk.steps.find((s) => s.stepNumber === walk.currentStep);
  const [localAnswer, setLocalAnswer] = useState("");

  if (!currentStep) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="shrink-0 px-3 py-3 mx-1 mb-2 rounded-xl"
      style={{
        background: "rgba(240,253,244,0.95)",
        border: "1.5px solid rgba(16,185,129,0.25)",
      }}
      data-ocid="cara-overlay.task_walk_panel"
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <BookOpen className="size-3 text-accent" />
          <span
            className="text-[10px] font-bold"
            style={{ color: "oklch(0.42 0.18 162)" }}
          >
            {walk.title}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px]" style={{ color: "#9ca3af" }}>
            Step {walk.currentStep}/{walk.totalSteps}
          </span>
          <button
            type="button"
            onClick={onCancel}
            data-ocid="cara-overlay.task_walk_panel.cancel_button"
            className="text-[10px]"
            style={{ color: "#9ca3af" }}
          >
            ✕ cancel
          </button>
        </div>
      </div>
      <div className="flex gap-0.5 mb-2">
        {walk.steps.map((s) => (
          <div
            key={s.stepNumber}
            className={[
              "h-1 rounded-full flex-1 transition-all",
              s.stepNumber < walk.currentStep
                ? "bg-accent"
                : s.stepNumber === walk.currentStep
                  ? "bg-accent/60"
                  : "bg-muted/40",
            ].join(" ")}
          />
        ))}
      </div>
      <p className="text-[11px] leading-snug mb-2" style={{ color: "#374151" }}>
        {currentStep.message}
      </p>
      {currentStep.question && (
        <div className="space-y-2">
          {currentStep.inputType === "select" && currentStep.options ? (
            <div className="flex flex-wrap gap-1.5">
              {currentStep.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  data-ocid={`cara-overlay.task_walk_panel.pill.${opt.toLowerCase().replace(/\s+/g, "_")}`}
                  onClick={() => {
                    setLocalAnswer(opt);
                    onAnswer(currentStep.stepNumber, opt);
                    setLocalAnswer("");
                  }}
                  className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all active:scale-95"
                  style={{
                    background:
                      localAnswer === opt
                        ? "oklch(0.52 0.2 162)"
                        : "rgba(255,255,255,0.95)",
                    border: "1.5px solid rgba(16,185,129,0.4)",
                    color: localAnswer === opt ? "#fff" : "#374151",
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : currentStep.inputType === "confirm" ? (
            <button
              type="button"
              onClick={() => {
                onAnswer(currentStep.stepNumber, "confirmed");
                setLocalAnswer("");
              }}
              data-ocid="cara-overlay.task_walk_panel.confirm_button"
              className="w-full text-[11px] font-bold py-2 rounded-lg"
              style={{ background: "oklch(0.52 0.2 162)", color: "#fff" }}
            >
              Yes, continue ›
            </button>
          ) : (
            <div className="flex gap-2">
              <input
                type={
                  currentStep.inputType === "number"
                    ? "number"
                    : currentStep.inputType === "date"
                      ? "date"
                      : "text"
                }
                value={localAnswer}
                onChange={(e) => setLocalAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && localAnswer.trim()) {
                    onAnswer(currentStep.stepNumber, localAnswer.trim());
                    setLocalAnswer("");
                  }
                }}
                placeholder={currentStep.placeholder ?? currentStep.question}
                data-ocid="cara-overlay.task_walk_panel.input"
                className="flex-1 text-xs px-2 py-1.5 rounded-lg focus:outline-none"
                style={{
                  background: "rgba(255,255,255,0.97)",
                  border: "1.5px solid rgba(16,185,129,0.35)",
                  color: "#111827",
                }}
              />
              <button
                type="button"
                onClick={() => {
                  if (localAnswer.trim()) {
                    onAnswer(currentStep.stepNumber, localAnswer.trim());
                    setLocalAnswer("");
                  }
                }}
                disabled={!localAnswer.trim()}
                data-ocid="cara-overlay.task_walk_panel.next_button"
                className="text-[10px] font-semibold px-3 py-1.5 rounded-lg disabled:opacity-40"
                style={{ background: "oklch(0.52 0.2 162)", color: "#fff" }}
              >
                Next ›
              </button>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

// ── Message content (supports **bold** and newlines) ─────────────────────────

function MessageContent({ content }: { content: string }) {
  const parts = content.split(/(\*\*[^*]+\*\*)/g);
  return (
    <span className="leading-relaxed">
      {parts.map((part, i) => {
        const key = `mc-${i}`;
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={key} className="font-semibold">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.includes("\n")) {
          return (
            <span key={key}>
              {part.split("\n").map((line, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static split
                <span key={`${key}-${j}`}>
                  {j > 0 && <br />}
                  {line}
                </span>
              ))}
            </span>
          );
        }
        return <span key={key}>{part}</span>;
      })}
    </span>
  );
}

// ── Component Props ───────────────────────────────────────────────────────────

interface CaraOverlayProps {
  onSwitchToTraditional: () => void;
  /** Legacy prop — kept for AppLayout compatibility. Inject via "cara:overlay-inject" event instead. */
  onOpenCara?: (initialMessage?: string) => void;
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function CaraOverlay({
  onSwitchToTraditional,
}: CaraOverlayProps) {
  const { user } = useAuth();
  const routerState = useRouterState();
  const route = routerState.location.pathname;

  const backendService = useBackendService();
  const caraVersion = "2.0";

  const [messages, setMessages] = useState<ChatMessage[]>(() => loadMessages());
  const [inputValue, setInputValue] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [activeWalk, setActiveWalk] = useState<ActiveWalk | null>(null);
  const [dismissing, setDismissing] = useState(false);
  const [showFirstLogin, setShowFirstLogin] = useState<boolean>(
    () => !!(user && isFirstLogin(user.id)),
  );
  // Orb state — active while workflow is in progress, flash on commit success
  const [orbActive, setOrbActive] = useState(false);
  const [orbSuccessFlash, setOrbSuccessFlash] = useState(false);
  // Track which message IDs should show a success glow
  const [successMsgIds, setSuccessMsgIds] = useState<Set<string>>(new Set());
  // Phase 13: Workflow binding — stable session ID per overlay mount
  const [sessionId] = useState(
    () => `session-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const [pendingApprovalNotice, setPendingApprovalNotice] = useState<
    string | null
  >(null);
  // Phase 13: Track active workflow type for binding
  const activeWorkflowTypeRef = useRef<string | null>(null);

  // Phase 3: User-scoped approval count (loaded from canister when overlay opens)
  // This replaces the firm-global store count so the badge matches the walk queue.
  const [userScopedApprovalCount, setUserScopedApprovalCount] =
    useState<number>(0);

  // Phase 4: "More options" pill toggle — show top 3 initially, expand on demand
  const [showAllPills, setShowAllPills] = useState(false);

  const chatBottomRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // ── Live data stores (with mutators for backend writes) ───────────────────
  const { data: expenses } = useExpensesStore();
  const {
    data: ptoRequests,
    addItem: addPTOItem,
    updateItem: updatePTOItem,
  } = usePTOStore();
  const { data: projects, addItem: addProjectItem } = useProjectsStore();
  const { data: timeEntries, addItem: addTimeEntryItem } =
    useTimeEntriesStore();
  const { data: allocations, addItem: addAllocationItem } =
    useAllocationsStore();
  const { data: employees } = useEmployeesStore();
  const { data: scenarios, addItem: addScenarioItem } = useScenariosStore();
  const { addItem: addExpenseItem, updateItem: updateExpenseItem } =
    useExpensesStore();
  const { mart: bqeMart } = useBQEDataMart();
  const statusCtx = useDynamicStatusContext(user?.id, user?.role);

  // ── Derived badge counts ──────────────────────────────────────────────────
  const pendingApprovals = useMemo(() => {
    return (
      expenses.filter(
        (e) => e.status === "Submitted" || e.status === "ManagerApproved",
      ).length + ptoRequests.filter((r) => r.status === "Submitted").length
    );
  }, [expenses, ptoRequests]);

  const pendingPTO = useMemo(
    () => ptoRequests.filter((r) => r.status === "Submitted").length,
    [ptoRequests],
  );
  const draftExpenses = useMemo(
    () =>
      expenses.filter((e) => e.status === "Draft" && e.employeeId === user?.id)
        .length,
    [expenses, user],
  );
  const activeProjectsCount = useMemo(
    () => projects.filter((p) => p.status === "active").length,
    [projects],
  );
  const overBudgetCount = useMemo(
    () =>
      projects.filter(
        (p) =>
          p.status === "active" && p.budget > 0 && p.spent > p.budget * 0.8,
      ).length,
    [projects],
  );
  const daysSinceTimeEntry = useMemo(() => {
    if (!user) return 0;
    const dates = timeEntries
      .filter((e) => e.userId === user.id)
      .map((e) => new Date(e.date).getTime())
      .filter((d) => !Number.isNaN(d));
    if (dates.length === 0) return 3;
    return Math.floor((Date.now() - Math.max(...dates)) / 86_400_000);
  }, [timeEntries, user]);
  const missingTimeCount = statusCtx?.missingTimeThisWeekCount ?? 0;

  const pills = useMemo(() => {
    if (!user) return [];
    const isFirmWide = user.role === "admin" || user.role === "principal";
    return buildPillsForRole(
      user.role,
      userScopedApprovalCount,
      draftExpenses,
      activeProjectsCount,
      pendingPTO,
      daysSinceTimeEntry,
      overBudgetCount,
      missingTimeCount,
      isFirmWide,
    );
  }, [
    user,
    userScopedApprovalCount,
    draftExpenses,
    activeProjectsCount,
    pendingPTO,
    daysSinceTimeEntry,
    overBudgetCount,
    missingTimeCount,
  ]);

  const predictiveBriefing = useMemo(() => {
    if (!user) return null;
    return computePredictiveBriefing(user.role, user.id ?? "", {
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    });
  }, [
    user,
    projects,
    employees,
    allocations,
    expenses,
    ptoRequests,
    timeEntries,
    scenarios,
  ]);

  const statusLine =
    predictiveBriefing?.headline ??
    "Ready to help — what would you like to work on?";
  const firstName = user?.name.split(" ")[0] ?? "there";

  // ── Persist messages ──────────────────────────────────────────────────────
  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  // ── Auto-scroll ───────────────────────────────────────────────────────────
  // Scroll the chat container to the bottom after every message update.
  // Direct scrollTop is more reliable than scrollIntoView inside absolute containers.
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional scroll on message/thinking changes
  useLayoutEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop =
        chatContainerRef.current.scrollHeight;
    }
  }, [messages.length, isThinking]);

  // Secondary smooth scroll after animations settle
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional scroll on message/thinking changes
  useEffect(() => {
    const timer = setTimeout(() => {
      if (chatContainerRef.current) {
        chatContainerRef.current.scrollTop =
          chatContainerRef.current.scrollHeight;
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [messages.length, isThinking]);

  // ── First login ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (user) setShowFirstLogin(isFirstLogin(user.id));
  }, [user]);
  useEffect(() => {
    if (!showFirstLogin || !user) return;
    const t = setTimeout(() => {
      markFirstLoginSeen(user.id);
      setShowFirstLogin(false);
    }, 300_000);
    return () => clearTimeout(t);
  }, [showFirstLogin, user]);

  // ── Phase 3: Load user-scoped approval count on mount ────────────────────
  // This replaces the firm-global store-based pendingApprovals count so the
  // pill badge matches what actually appears in the approval walk queue.
  useEffect(() => {
    if (!user) return;
    const canApprove = [
      "admin",
      "principal",
      "project_manager",
      "finance",
      "hr",
    ].includes(user.role);
    if (!canApprove) {
      setUserScopedApprovalCount(0);
      return;
    }
    const firmId = user.firmId ?? "firm-1";
    const userId = user.id ?? "";
    const userRole = user.role;
    Promise.all([
      backendService
        .listExpensesPendingApprovalForUser(firmId, userId, userRole)
        .catch(() => [] as Expense[]),
      backendService
        .listPTOPendingApprovalForUser(firmId, userId, userRole)
        .catch(() => [] as PTORequest[]),
    ])
      .then(([pendingExpenses, pendingPTO]) => {
        setUserScopedApprovalCount(pendingExpenses.length + pendingPTO.length);
      })
      .catch(() => {
        // Non-critical — fall back to 0 so pill shows no badge rather than wrong badge
        setUserScopedApprovalCount(0);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, backendService]);

  // ── Last task context ─────────────────────────────────────────────────────
  const lastTaskContext = useMemo((): TaskWalkContext | null => {
    const found = [...messages]
      .reverse()
      .find((m) => m.role === "cara" && m.taskContext);
    return (found?.taskContext as TaskWalkContext | undefined) ?? null;
  }, [messages]);

  // ── Phase 13: Workflow binding — bind/touch on workflow start/step ────────
  const bindCurrentWorkflow = useCallback(
    (workflowId: string, taskType: string) => {
      activeWorkflowTypeRef.current = taskType;
      const intent: WorkflowIntentObject = {
        workflowId,
        stepId: "step-0",
        status: "active",
        userRole: workflowId,
        nextActions: [taskType],
        userId: user?.id ?? "",
        createdAt: BigInt(Date.now()) * BigInt(1_000_000),
        stateSnapshot: "",
        updatedAt: BigInt(Date.now()) * BigInt(1_000_000),
        firmId: user?.firmId ?? "",
        inputs: [],
        currentItemIndex: BigInt(0),
        expectedInput: taskType,
        totalItems: BigInt(0),
      };
      backendService
        .bindWorkflowToSession(
          user?.id ?? "",
          sessionId,
          intent as unknown as Parameters<
            typeof backendService.bindWorkflowToSession
          >[2],
        )
        .catch(() => {});
    },
    [backendService, sessionId, user],
  );

  const touchCurrentWorkflow = useCallback(() => {
    backendService.touchWorkflowBinding(sessionId).catch(() => {});
  }, [backendService, sessionId]);

  const completeWorkflow = useCallback(
    (workflowId: string) => {
      activeWorkflowTypeRef.current = null;
      backendService.unbindWorkflow(sessionId).catch(() => {});
      if (user) {
        recordWorkflowActivity(
          // pass a minimal actor-like shape
          {
            recordFirmActivity: (f, w, r, t) =>
              backendService.recordFirmActivity(f, w, r, t),
          },
          user.firmId ?? "firm-1",
          workflowId,
          user.role,
        );
      }
    },
    [backendService, sessionId, user],
  );

  // ── Phase 13: Context resumption on overlay mount ─────────────────────────
  const resumptionCheckedRef = useRef(false);
  useEffect(() => {
    if (!user || resumptionCheckedRef.current || !backendService.isReady)
      return;
    resumptionCheckedRef.current = true;
    backendService
      .getActiveWorkflowIntent(user.id)
      .then((intent) => {
        if (intent && Number(intent.stepIndex) > 0) {
          setMessages((prev) => {
            // Don't show resumption if there are already messages asking
            if (
              prev.some((m) => m.content.includes("pick up where you left off"))
            )
              return prev;
            return [
              ...prev,
              {
                id: `resume-${Date.now()}`,
                role: "cara" as const,
                content: `You were in the middle of **${intent.workflowId}** — want to pick up where you left off?`,
                timestamp: Date.now(),
                actions: [
                  { label: "Yes, resume" },
                  { label: "No, start fresh" },
                ],
                taskContext: {
                  taskType: "generic" as const,
                  currentStep: 0,
                  totalSteps: 1,
                  data: { resumeWorkflowId: intent.workflowId },
                  awaitingConfirmation: true,
                  pendingAction: "resume_workflow",
                },
              },
            ];
          });
        }
      })
      .catch(() => {});
  }, [user, backendService]);

  // ── Phase 12: Check for pending approvals after workflow completes ────────
  const checkPendingApprovals = useCallback(async () => {
    if (
      !user ||
      !["admin", "principal", "project_manager", "finance", "hr"].includes(
        user.role,
      )
    )
      return;
    try {
      const pending = await backendService.listPendingApprovals(
        user.firmId ?? "firm-1",
        user.role,
      );
      if (pending.length > 0) {
        setPendingApprovalNotice(
          `${pending.length} item${pending.length > 1 ? "s" : ""} need${pending.length === 1 ? "s" : ""} your approval.`,
        );
        setTimeout(() => setPendingApprovalNotice(null), 7000);
      }
    } catch {
      /* non-critical */
    }
  }, [user, backendService]);

  // ── Helper: format BackendError for chat display ───────────────────────────
  const formatBackendError = useCallback(
    (err: unknown, taskType?: string): string => {
      if (err instanceof BackendError) {
        if (err.code === "PERMISSION_DENIED") {
          return `🔒 You don't have permission to ${taskType ?? "do that"}. Contact your Admin if you believe this is wrong.`;
        }
        if (err.code === "VALIDATION_FAILED") {
          return `⚠️ ${err.message} Please correct this and try again.`;
        }
        if (err.code === "PRECONDITION_FAILED") {
          return `⚠️ ${err.message} Want to sort this out first?`;
        }
        if (err.code === "CANISTER_ERROR" && err.canRetry) {
          return `⚠️ I hit a technical issue — ${err.message} Want to try again?`;
        }
        return `⚠️ ${err.message}`;
      }
      return "⚠️ I ran into an unexpected issue. Please try again.";
    },
    [],
  );

  // ── Core message sender ───────────────────────────────────────────────────
  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!user || isThinking || !text.trim()) return;
      const trimmed = text.trim();

      if (showFirstLogin) {
        markFirstLoginSeen(user.id);
        setShowFirstLogin(false);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}`,
          role: "user",
          content: trimmed,
          timestamp: Date.now(),
        },
      ]);
      setInputValue("");
      setIsThinking(true);
      setOrbActive(true);

      await new Promise((r) => setTimeout(r, 400));

      try {
        // ── ASYNC INTERCEPT: walk_approvals — load REAL canister data ──────────
        // This MUST run before buildCaraResponse because that function is synchronous
        // and reads from the Zustand store (demo/local data), NOT the real canister.
        // The demo data IDs do not exist in the canister → approvals always fail.
        // Here we detect walk_approvals intent, fetch fresh canister data, and
        // build the approval walk from real records — bypassing buildCaraResponse entirely.
        // Phase 3: Also uses userScopedApprovalItems (preloaded on mount) as a fast-path
        // so the pill badge count matches the approval walk queue length.
        const earlyIntent = detectSkillIntent(trimmed);
        const isWalkApprovalsIntent =
          earlyIntent === "walk_approvals" ||
          /walk.*through.*approval|review.*approval|pending.*approval|approval.*walk|go.*through.*approval/i.test(
            trimmed,
          ) ||
          (lastTaskContext?.pendingQuestion === "walk_approvals" &&
            (isAffirmativeResponse(trimmed) ||
              /walk.*through|go.*through/i.test(trimmed)));

        if (
          isWalkApprovalsIntent &&
          lastTaskContext?.taskType !== "approval_walk" // not already IN a walk
        ) {
          const canApproveExp = [
            "admin",
            "principal",
            "project_manager",
            "finance",
          ].includes(user.role);
          const canApprovePTO = [
            "admin",
            "principal",
            "project_manager",
            "hr",
          ].includes(user.role);

          if (!canApproveExp && !canApprovePTO) {
            setMessages((prev) => [
              ...prev,
              {
                id: `c-${Date.now()}`,
                role: "cara" as const,
                content:
                  "Approval permissions are for Project Managers, Principals, Admins, Finance (expenses), and HR (PTO).",
                timestamp: Date.now(),
              },
            ]);
            setIsThinking(false);
            setOrbActive(false);
            return;
          }

          // Show "fetching..." placeholder while we load canister data
          setMessages((prev) => [
            ...prev,
            {
              id: `c-fetch-${Date.now()}`,
              role: "cara" as const,
              content: "Fetching your pending approvals from the system…",
              timestamp: Date.now(),
            },
          ]);

          try {
            const firmId = user.firmId ?? "firm-1";
            const userId = user.id ?? "";
            // Phase 3: Use user-scoped queries so count matches badge and Admin
            // sees firm-wide items correctly labeled, not just their direct reports.
            const [caniRealExpenses, caniRealPTO] = await Promise.all([
              canApproveExp
                ? backendService.listExpensesPendingApprovalForUser(
                    firmId,
                    userId,
                    user.role,
                  )
                : Promise.resolve([] as Expense[]),
              canApprovePTO
                ? backendService.listPTOPendingApprovalForUser(
                    firmId,
                    userId,
                    user.role,
                  )
                : Promise.resolve([] as PTORequest[]),
            ]);

            // These are already filtered to Submitted/pending by the backend functions
            const pendingExpenses = caniRealExpenses;
            const pendingPTO = caniRealPTO;

            // Update the user-scoped count so pill badge stays in sync after a walk
            setUserScopedApprovalCount(
              pendingExpenses.length + pendingPTO.length,
            );

            // Update local store with real canister data
            if (caniRealExpenses.length > 0) {
              // Sync the store so UI elsewhere reflects canister state
              window.dispatchEvent(
                new CustomEvent("cara:data-updated", {
                  detail: { entityType: "expense" },
                }),
              );
            }

            // Build approval items from REAL canister records
            type ApprovalItemCanister = {
              id: string;
              type: "expense" | "pto";
              label: string;
              employeeName: string;
              employeeEmail: string;
              employeeId: string;
            };

            // Look up real employee emails from the store to avoid fabricated @firm.com addresses
            // that cause backend approval calls to fail.
            const findEmpEmail = (empId: string, empName: string): string => {
              const emp = employees.find((em) => em.id === empId);
              if (emp?.email) return emp.email;
              // Fallback: derive a reasonable email — name-based slug
              const slug = (emp?.name ?? empName)
                .toLowerCase()
                .replace(/\s+/g, ".")
                .replace(/[^a-z0-9.]/g, "");
              return `${slug}@firm.com`;
            };

            const approvalItems: ApprovalItemCanister[] = [
              ...pendingExpenses.slice(0, 5).map((e) => ({
                id: e.id,
                type: "expense" as const,
                label: `**${e.employeeName ?? "team member"}** — Expense $${Number(e.amount ?? 0).toLocaleString()} for ${e.description ?? "expense"}`,
                employeeName: e.employeeName ?? "Employee",
                employeeEmail: findEmpEmail(
                  e.employeeId ?? "",
                  e.employeeName ?? "",
                ),
                employeeId: e.employeeId ?? "",
              })),
              ...pendingPTO.slice(0, 3).map((r) => ({
                id: r.id,
                type: "pto" as const,
                label: `**${r.employeeName ?? "team member"}** — PTO ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`,
                employeeName: r.employeeName ?? "Employee",
                employeeEmail: findEmpEmail(
                  r.employeeId ?? "",
                  r.employeeName ?? "",
                ),
                employeeId: r.employeeId ?? "",
              })),
            ];

            // Remove the "fetching..." placeholder and add real result
            setMessages((prev) => {
              const withoutFetch = prev.filter(
                (m) => !m.content.startsWith("Fetching your pending approvals"),
              );
              if (approvalItems.length === 0) {
                return [
                  ...withoutFetch,
                  {
                    id: `c-${Date.now()}`,
                    role: "cara" as const,
                    content:
                      "Your approval queue is clear — nothing pending in the system right now! 🎉",
                    timestamp: Date.now(),
                    actions: [
                      { label: "Dashboard", href: "/dashboard" },
                      { label: "What needs attention?" },
                    ],
                  },
                ];
              }
              const firstItem = approvalItems[0];
              return [
                ...withoutFetch,
                {
                  id: `c-${Date.now()}`,
                  role: "cara" as const,
                  content: `Found **${approvalItems.length} item${approvalItems.length > 1 ? "s" : ""}** pending your review. First up (1 of ${approvalItems.length}):\n\n${firstItem?.label ?? ""}\n\n**Approve**, **decline**, or **skip**?`,
                  timestamp: Date.now(),
                  actions: [
                    { label: "Approve" },
                    { label: "Decline" },
                    { label: "Skip for now" },
                  ],
                  taskContext: {
                    taskType: "approval_walk" as const,
                    currentStep: 1,
                    totalSteps: approvalItems.length,
                    data: {
                      approvalItems,
                      currentIndex: 0,
                      approved: 0,
                      declined: 0,
                      skipped: 0,
                    },
                    awaitingConfirmation: false,
                  },
                },
              ];
            });
          } catch (fetchErr) {
            console.warn("[cara] canister approval fetch failed:", fetchErr);
            // Remove placeholder, show error
            setMessages((prev) => {
              const withoutFetch = prev.filter(
                (m) => !m.content.startsWith("Fetching your pending approvals"),
              );
              return [
                ...withoutFetch,
                {
                  id: `c-err-${Date.now()}`,
                  role: "cara" as const,
                  content:
                    "⚠️ I couldn't reach the backend to fetch your approvals. Please check your connection and try again.",
                  timestamp: Date.now(),
                  isError: true,
                  actions: [
                    { label: "Try again" },
                    { label: "View Expenses", href: "/expenses" },
                  ],
                },
              ];
            });
          }

          setIsThinking(false);
          setOrbActive(false);
          return; // Done — skip buildCaraResponse entirely
        }

        // ── FAST PATH: approval_walk inline execution ─────────────────────────
        // When the user says "Approve", "Decline", or "Skip" during an approval walk,
        // execute the backend call immediately — no double-click confirmation gate.
        const approvalWalkCtx =
          lastTaskContext?.taskType === "approval_walk"
            ? lastTaskContext
            : null;
        const isApproveMsg =
          /^(approve|yes|ok|good|looks good|go ahead|approve it|do it)\b/i.test(
            trimmed,
          );
        const isDeclineMsg = /^(decline|no|reject|deny)\b/i.test(trimmed);
        const isSkipMsg = /^(skip|skip for now|later|not now|next)\b/i.test(
          trimmed,
        );

        if (approvalWalkCtx && (isApproveMsg || isDeclineMsg || isSkipMsg)) {
          const d = approvalWalkCtx.data as {
            approvalItems?: Array<{
              id: string;
              type: "expense" | "pto";
              label: string;
              employeeName?: string;
              employeeEmail?: string;
              employeeId?: string;
            }>;
            currentIndex?: number;
            approved?: number;
            declined?: number;
            skipped?: number;
          };
          const items = d.approvalItems ?? [];
          const currentIndex = d.currentIndex ?? 0;
          const approved = d.approved ?? 0;
          const declined = d.declined ?? 0;
          const skipped = d.skipped ?? 0;
          const currentItem = items[currentIndex];

          if (currentItem) {
            const isPTO = currentItem.type === "pto";
            let actionResultText = "";
            // Use real employee email from store — fabricated @firm.com emails cause backend rejections.
            // Precedence: embedded email in item → store lookup → name-based fallback
            const empName = currentItem.employeeName ?? "Employee";
            // Look up by ID first, then by name — never fabricate @firm.com addresses
            const empStoreRecord =
              employees.find(
                (em) => em.id === (currentItem.employeeId ?? ""),
              ) ??
              employees.find(
                (em) => em.name.toLowerCase() === empName.toLowerCase(),
              );
            const empEmail =
              currentItem.employeeEmail &&
              !currentItem.employeeEmail.endsWith("@firm.com")
                ? currentItem.employeeEmail
                : (empStoreRecord?.email ?? null);

            // If we still have no real email, skip this item with a visible message
            if (!isSkipMsg && empEmail === null) {
              const skipMsg = `Could not find employee record for ${empName}. Skipping this item.`;
              const nextIdx = currentIndex + 1;
              const nextItem = items[nextIdx];
              if (!nextItem) {
                const total = approved + declined + skipped + 1;
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `walk-skip-noemail-${Date.now()}`,
                    role: "cara" as const,
                    content: `${skipMsg}\n\nAll ${total} items reviewed.\n\n✅ Approved: ${approved}  ❌ Declined: ${declined}  ⏭ Skipped: ${skipped + 1}`,
                    timestamp: Date.now(),
                    actions: [
                      { label: "View Expenses", href: "/expenses" },
                      { label: "View PTO", href: "/pto" },
                    ],
                  },
                ]);
              } else {
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `walk-skip-noemail-${Date.now()}`,
                    role: "cara" as const,
                    content: `${skipMsg}\n\nNext up (${nextIdx + 1} of ${items.length}):\n\n${nextItem.label}\n\n**Approve**, **decline**, or **skip**?`,
                    timestamp: Date.now(),
                    taskContext: {
                      taskType: "approval_walk",
                      currentStep: nextIdx + 1,
                      totalSteps: items.length,
                      data: {
                        ...d,
                        currentIndex: nextIdx,
                        skipped: skipped + 1,
                      },
                      awaitingConfirmation: false,
                    } as TaskWalkContext,
                    actions: [
                      { label: "Approve" },
                      { label: "Decline" },
                      { label: "Skip for now" },
                    ],
                  },
                ]);
              }
              setIsThinking(false);
              setOrbActive(false);
              return;
            }

            const resolvedEmail = empEmail as string;

            if (isSkipMsg) {
              // Skip — no backend call, just advance
              actionResultText = "⏭ Skipped.";
            } else {
              try {
                if (isApproveMsg) {
                  if (isPTO) {
                    await backendService.approvePTO(
                      currentItem.id,
                      user.id,
                      user.name,
                      null,
                      resolvedEmail,
                      empName,
                      user.role,
                    );
                    updatePTOItem(currentItem.id, {
                      status: "Approved",
                      managerId: user.id,
                      managerName: user.name,
                      resolvedAt: BigInt(Date.now()),
                    });
                    actionResultText = `✅ Approved! PTO for **${empName}** confirmed.`;
                  } else {
                    await backendService.approveExpense(
                      currentItem.id,
                      user.id,
                      user.name,
                      null,
                      resolvedEmail,
                      empName,
                      user.role,
                    );
                    updateExpenseItem(currentItem.id, {
                      status:
                        "ManagerApproved" as (typeof expenses)[0]["status"],
                    });
                    actionResultText = `✅ Approved! Expense for **${empName}** confirmed.`;
                  }
                } else {
                  // Decline
                  if (isPTO) {
                    await backendService.rejectPTO(
                      currentItem.id,
                      user.id,
                      user.name,
                      null,
                      resolvedEmail,
                      empName,
                      user.role,
                    );
                    updatePTOItem(currentItem.id, {
                      status: "Rejected",
                      managerId: user.id,
                      managerName: user.name,
                    });
                    actionResultText = `❌ Declined! PTO for **${empName}** has been rejected.`;
                  } else {
                    await backendService.rejectExpense(
                      currentItem.id,
                      user.id,
                      user.name,
                      null,
                      resolvedEmail,
                      empName,
                      user.role,
                    );
                    updateExpenseItem(currentItem.id, {
                      status: "Rejected" as (typeof expenses)[0]["status"],
                    });
                    actionResultText = `❌ Declined! Expense for **${empName}** has been rejected.`;
                  }
                }
              } catch (err) {
                // Surface the real error — do NOT advance the walk
                const rawMsg = err instanceof Error ? err.message : String(err);
                // Friendly message — hide canister internals, show actionable guidance
                const friendlyMsg =
                  rawMsg.includes("PERMISSION") ||
                  rawMsg.includes("not authorized")
                    ? "You don't have permission to approve this item. You can skip it and continue."
                    : rawMsg.includes("not found") ||
                        rawMsg.includes("NOT_FOUND")
                      ? "This item may have already been processed. You can skip it."
                      : `Could not process (${rawMsg.slice(0, 60)}). You can retry or skip.`;
                console.warn("[backend] approval_walk execution failed:", err);
                actionResultText = `⚠️ ${friendlyMsg}`;
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `walk-err-${Date.now()}`,
                    role: "cara" as const,
                    content: actionResultText,
                    timestamp: Date.now(),
                    taskContext: approvalWalkCtx,
                    actions: [
                      { label: "Approve" },
                      { label: "Decline" },
                      { label: "Skip for now" },
                    ],
                  },
                ]);
                setIsThinking(false);
                setOrbActive(false);
                return; // Do NOT advance — let the user retry or skip
              }
            } // end non-skip

            // Only reach here on success or skip — advance to next item
            const newApproved = approved + (isApproveMsg ? 1 : 0);
            const newDeclined = declined + (isDeclineMsg ? 1 : 0);
            const newSkipped = skipped + (isSkipMsg ? 1 : 0);
            const nextIndex = currentIndex + 1;
            const nextItem = items[nextIndex];

            let continuationContent: string;
            let continuationContext: TaskWalkContext | undefined;
            let continuationActions: ActionSuggestion[] = [];

            if (nextItem) {
              continuationContent = `${actionResultText}\n\nNext up (${nextIndex + 1} of ${items.length}):\n\n${nextItem.label}\n\n**Approve**, **decline**, or **skip**?`;
              continuationContext = {
                taskType: "approval_walk",
                currentStep: nextIndex + 1,
                totalSteps: items.length,
                data: {
                  approvalItems: items,
                  currentIndex: nextIndex,
                  approved: newApproved,
                  declined: newDeclined,
                  skipped: newSkipped,
                },
                awaitingConfirmation: false,
              };
              continuationActions = [
                { label: "Approve" },
                { label: "Decline" },
                { label: "Skip for now" },
              ];
            } else {
              const total = newApproved + newDeclined + newSkipped;
              continuationContent = `${actionResultText}\n\nAll ${total} items reviewed.\n\n✅ Approved: ${newApproved}  ❌ Declined: ${newDeclined}  ⏭ Skipped: ${newSkipped}\n\nAll changes saved to backend.`;
              continuationActions = [
                { label: "View Expenses", href: "/expenses" },
                { label: "View PTO", href: "/pto" },
                { label: "What needs attention?" },
              ];
            }

            // Orb success flash
            if (!actionResultText.startsWith("⚠️")) {
              setOrbSuccessFlash(true);
              setTimeout(() => setOrbSuccessFlash(false), 600);
              window.dispatchEvent(
                new CustomEvent("cara:data-updated", {
                  detail: { entityType: isPTO ? "pto" : "expense" },
                }),
              );
            }

            setMessages((prev) => [
              ...prev,
              {
                id: `walk-act-${Date.now()}`,
                role: "cara",
                content: continuationContent,
                timestamp: Date.now(),
                taskContext: continuationContext,
                actions: continuationActions,
              },
            ]);
            setIsThinking(false);
            setOrbActive(false);
            return;
          }
        }

        // ── CRITICAL: Check awaitingConfirmation BEFORE anything else ────────
        // This ensures "yes", "walk me through them one by one", and any other
        // affirmative ALWAYS fires the pending action — never the generic fallback.
        const taskCtx = lastTaskContext;
        const isAff = isAffirmativeResponse(trimmed);
        const isContextualWalk =
          /^(walk me through|walk through|take me through|guide me|run me through|one by one|go through)/i.test(
            trimmed.toLowerCase(),
          );
        const isNeg = isNegativeResponse(trimmed);

        // ── awaitingConfirmation GUARD: early short-circuit for affirmatives ──
        // When the user replies to an active question (yes/no/walk-through),
        // we pass the message straight to buildCaraResponse with the current
        // lastTaskContext — ensuring the awaitingConfirmation path fires first
        // before any other intent detection can intercept the message.
        let guardResponse: ReturnType<typeof buildCaraResponse> | null = null;
        if (
          taskCtx?.awaitingConfirmation &&
          (isAff || isContextualWalk || isNeg)
        ) {
          guardResponse = buildCaraResponse(
            trimmed,
            user.name.split(" ")[0],
            user.role,
            user.id ?? "",
            route,
            projects,
            employees,
            allocations,
            expenses,
            ptoRequests,
            timeEntries,
            scenarios,
            bqeMart,
            lastTaskContext,
            setActiveWalk,
            {
              projects: projects.map((p) => ({
                id: p.id,
                name: p.name,
                budget: p.budget,
                spent: p.spent,
                status: p.status,
                clientName: p.clientName,
              })),
              employees: employees.map((e) => ({
                id: e.id,
                name: e.name,
                weeklyCapacityHours: e.weeklyHours ?? 40,
              })),
              timeEntries: timeEntries.map((t) => ({
                id: t.id,
                userId: t.userId,
                projectId: t.projectId,
                date: t.date,
                hours: t.hours,
                billable: t.billableHours > 0,
              })),
              expenses: expenses.map((e) => ({
                id: e.id,
                employeeId: e.employeeId,
                amount: e.amount,
                category: String(e.category),
                status: String(e.status),
              })),
              ptoRequests: ptoRequests.map((r) => ({
                id: r.id,
                employeeId: r.employeeId,
                employeeName: r.employeeName,
                startDate: r.startDate,
                endDate: r.endDate,
                ptoType: String(r.ptoType),
                status: r.status,
              })),
              allocations: allocations.map((a) => ({
                id: a.id,
                userId: a.userId,
                projectId: a.projectId,
                weeklyCapHours: a.weeklyCapHours,
                startDate: a.startDate,
                endDate: a.endDate,
              })),
              scenarios: scenarios.map((s) => ({ id: s.id, name: s.name })),
            },
          );
        }

        const response =
          guardResponse ??
          buildCaraResponse(
            trimmed,
            user.name.split(" ")[0],
            user.role,
            user.id ?? "",
            route,
            projects,
            employees,
            allocations,
            expenses,
            ptoRequests,
            timeEntries,
            scenarios,
            bqeMart,
            lastTaskContext,
            setActiveWalk,
            {
              projects: projects.map((p) => ({
                id: p.id,
                name: p.name,
                budget: p.budget,
                spent: p.spent,
                status: p.status,
                clientName: p.clientName,
              })),
              employees: employees.map((e) => ({
                id: e.id,
                name: e.name,
                weeklyCapacityHours: e.weeklyHours ?? 40,
              })),
              timeEntries: timeEntries.map((t) => ({
                id: t.id,
                userId: t.userId,
                projectId: t.projectId,
                date: t.date,
                hours: t.hours,
                billable: t.billableHours > 0,
              })),
              expenses: expenses.map((e) => ({
                id: e.id,
                employeeId: e.employeeId,
                amount: e.amount,
                category: String(e.category),
                status: String(e.status),
              })),
              ptoRequests: ptoRequests.map((r) => ({
                id: r.id,
                employeeId: r.employeeId,
                employeeName: r.employeeName,
                startDate: r.startDate,
                endDate: r.endDate,
                ptoType: String(r.ptoType),
                status: r.status,
              })),
              allocations: allocations.map((a) => ({
                id: a.id,
                userId: a.userId,
                projectId: a.projectId,
                weeklyCapHours: a.weeklyCapHours,
                startDate: a.startDate,
                endDate: a.endDate,
              })),
              scenarios: scenarios.map((s) => ({ id: s.id, name: s.name })),
            },
          );

        setMessages((prev) => [
          ...prev,
          {
            id: `c-${Date.now()}`,
            role: "cara",
            content: sanitizeCaraResponse(response.text, user.role),
            timestamp: Date.now(),
            actions: response.actions,
            taskContext: response.taskContext ?? undefined,
            approvalPayload: response.approvalPayload,
            approvalKey: response.approvalKey,
            diffCard: response.diffCard,
          },
        ]);
        recordUserAction(user.id, "login", trimmed.slice(0, 60));
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "cara",
            content: "I ran into an issue. Please try again.",
            timestamp: Date.now(),
            isError: true,
          },
        ]);
      } finally {
        setIsThinking(false);
        setOrbActive(false);
      }
    },
    [
      user,
      isThinking,
      showFirstLogin,
      route,
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
      bqeMart,
      lastTaskContext,
      backendService,
      updatePTOItem,
      updateExpenseItem,
    ],
  );

  // ── Listen for injected prompts from skill chips / AppLayout ──────────────
  useEffect(() => {
    function onInject(e: Event) {
      const q = (e as CustomEvent<{ question: string }>).detail?.question;
      if (q) handleSendMessage(q);
    }
    function onFocus() {
      inputRef.current?.focus();
    }
    window.addEventListener("cara:overlay-inject", onInject);
    window.addEventListener("cara:overlay-focus", onFocus);
    return () => {
      window.removeEventListener("cara:overlay-inject", onInject);
      window.removeEventListener("cara:overlay-focus", onFocus);
    };
  }, [handleSendMessage]);

  // ── Approval confirm ──────────────────────────────────────────────────────
  const handleApprovalConfirm = useCallback(
    async (approvalKey: string) => {
      const approvalMsg = messages.find((m) => m.approvalKey === approvalKey);
      // Allow both ApprovalGate (approvalPayload) and StateDiff card (diffCard) paths.
      // Both carry taskContext — that's all we need to execute the workflow.
      const hasPayload = !!(
        approvalMsg?.approvalPayload || approvalMsg?.diffCard
      );
      if (!hasPayload || !user) return;

      setIsThinking(true);
      // Phase 13: keep the workflow binding alive during execution
      touchCurrentWorkflow();
      try {
        // CRITICAL FIX: Use the taskContext from the specific approval message,
        // not lastTaskContext. lastTaskContext may point to a different message if
        // the user typed something after the approval card appeared.
        // Fall back to lastTaskContext only if the approval message has no taskContext.
        const ctx = approvalMsg.taskContext ?? lastTaskContext;
        let resultText = "✅ Done!";

        // ── Phase 14-15: Frontend validation BEFORE backend call ──────────────
        if (ctx?.taskType === "time_entry" && ctx.data.hours) {
          // Use || not ?? so empty string "" falls through to the next fallback
          const projectIdOrName =
            (ctx.data.projectId as string) ||
            (ctx.data.projectName as string) ||
            "";
          const v = validateTimeEntryClient({
            projectId: projectIdOrName,
            hours: ctx.data.hours as number,
            date: String(ctx.data.date ?? ""),
            description:
              (ctx.data.notes as string) || (ctx.data.activity as string) || "",
          });
          if (!v.valid) {
            const errMsg =
              Object.values(v.errors)[0] ??
              "Please fill in all required fields.";
            setMessages((prev) => [
              ...prev,
              {
                id: `val-${Date.now()}`,
                role: "cara" as const,
                content: `⚠️ ${errMsg}`,
                timestamp: Date.now(),
                isError: true,
                actions: [{ label: "Let me fix that" }],
              },
            ]);
            setIsThinking(false);
            return;
          }
        } else if (
          (ctx?.taskType === "expense" || ctx?.taskType === "expense_walk") &&
          ctx.data.amount
        ) {
          const v = validateExpenseClient({
            amount: ctx.data.amount as number,
            description: String(ctx.data.description ?? ""),
            category: String(ctx.data.category ?? ""),
          });
          if (!v.valid) {
            const errMsg =
              Object.values(v.errors)[0] ??
              "Please fill in all required fields.";
            setMessages((prev) => [
              ...prev,
              {
                id: `val-${Date.now()}`,
                role: "cara" as const,
                content: `⚠️ ${errMsg}`,
                timestamp: Date.now(),
                isError: true,
                actions: [{ label: "Let me fix that" }],
              },
            ]);
            setIsThinking(false);
            return;
          }
          // Phase 12: high-value expense approval gate
          const expAmount = ctx.data.amount as number;
          if (expAmount > APPROVAL_THRESHOLDS.EXPENSE_HIGH_VALUE) {
            // Submit approval request before local commit
            try {
              const reqId = `appreq-${Date.now()}`;
              const approvalReq: ApprovalRequest = {
                requestId: reqId,
                workflowId: ctx.taskType,
                caraWorkflowId: sessionId,
                entityType: "expense",
                entityId: String(ctx.data.projectId ?? ""),
                initiatorId: user.id,
                initiatorRole: user.role,
                requestedGate:
                  "PreCommitReview" as ApprovalRequest["requestedGate"],
                requiredRoles: [
                  "FinanceController" as ApprovalRequest["requiredRoles"][0],
                ],
                beforeState: JSON.stringify({ amount: 0 }),
                afterState: JSON.stringify({
                  amount: expAmount,
                  description: ctx.data.description,
                }),
                status: "Pending" as ApprovalRequest["status"],
                approvals: [],
                rejections: [],
                auditId: "",
                createdAt: BigInt(Date.now()) * BigInt(1_000_000),
                expiresAt:
                  BigInt(Date.now() + 7 * 24 * 60 * 60 * 1000) *
                  BigInt(1_000_000),
              };
              await backendService.createApprovalRequest(approvalReq);
              resultText = `✅ Expense of $${expAmount} submitted for Finance Controller approval — Request ID: ${reqId.slice(0, 12)}. You'll be notified when it's reviewed.`;
              // Skip the normal backend write — approval will trigger it
              setMessages((prev) => [
                ...prev,
                {
                  id: `gov-${Date.now()}`,
                  role: "cara" as const,
                  content: resultText,
                  timestamp: Date.now(),
                  actions: [
                    { label: "What needs my attention?" },
                    { label: "View my expenses", href: "/expenses" },
                  ],
                },
              ]);
              setIsThinking(false);
              completeWorkflow(ctx.taskType);
              return;
            } catch {
              /* fallthrough to normal write if approval request fails */
            }
          }
        } else if (ctx?.taskType === "pto_request") {
          const v = validatePTOClient({
            ptoType: String(ctx.data.ptoType ?? ""),
            startDate: String(ctx.data.startDate ?? ""),
            endDate: String(ctx.data.endDate ?? ctx.data.startDate ?? ""),
          });
          if (!v.valid) {
            const errMsg =
              Object.values(v.errors)[0] ??
              "Please fill in all required fields.";
            setMessages((prev) => [
              ...prev,
              {
                id: `val-${Date.now()}`,
                role: "cara" as const,
                content: `⚠️ ${errMsg}`,
                timestamp: Date.now(),
                isError: true,
              },
            ]);
            setIsThinking(false);
            return;
          }
          // Phase 12: long-leave PTO gate
          const start = new Date(String(ctx.data.startDate));
          const end = new Date(String(ctx.data.endDate ?? ctx.data.startDate));
          const days =
            Math.ceil((end.getTime() - start.getTime()) / 86_400_000) + 1;
          if (days > APPROVAL_THRESHOLDS.PTO_LONG_LEAVE) {
            try {
              const reqId = `appreq-pto-${Date.now()}`;
              const approvalReq: ApprovalRequest = {
                requestId: reqId,
                workflowId: "pto_long_leave",
                caraWorkflowId: sessionId,
                entityType: "pto",
                entityId: user.id,
                initiatorId: user.id,
                initiatorRole: user.role,
                requestedGate:
                  "RoleBasedApproval" as ApprovalRequest["requestedGate"],
                requiredRoles: [
                  "HRAdmin" as ApprovalRequest["requiredRoles"][0],
                ],
                beforeState: JSON.stringify({ days: 0 }),
                afterState: JSON.stringify({ days, ptoType: ctx.data.ptoType }),
                status: "Pending" as ApprovalRequest["status"],
                approvals: [],
                rejections: [],
                auditId: "",
                createdAt: BigInt(Date.now()) * BigInt(1_000_000),
                expiresAt:
                  BigInt(Date.now() + 7 * 24 * 60 * 60 * 1000) *
                  BigInt(1_000_000),
              };
              await backendService.createApprovalRequest(approvalReq);
              resultText = `✅ Long-leave PTO (${days} days) submitted for HR Admin approval — Request ID: ${reqId.slice(0, 12)}. You'll be notified when it's reviewed.`;
              setMessages((prev) => [
                ...prev,
                {
                  id: `gov-pto-${Date.now()}`,
                  role: "cara" as const,
                  content: resultText,
                  timestamp: Date.now(),
                  actions: [
                    { label: "What needs my attention?" },
                    { label: "View PTO", href: "/pto" },
                  ],
                },
              ]);
              setIsThinking(false);
              completeWorkflow("pto_request");
              return;
            } catch {
              /* fallthrough */
            }
          }
        }

        if (ctx?.taskType === "time_entry" && ctx.data.hours) {
          try {
            // BACKEND-FIRST: await canister write before updating local state.
            // Capture the return value so we can log it and confirm success.
            const backendResult = await backendService.caraCreateTimeEntry({
              projectId:
                (ctx.data.projectId as string) ||
                (ctx.data.projectName as string) ||
                "unknown",
              userId: user.id,
              firmId: user.firmId ?? "firm-1",
              date:
                (ctx.data.date as string) ??
                new Date().toISOString().split("T")[0],
              hours: ctx.data.hours as number,
              billable:
                String(ctx.data.billable ?? "Billable").toLowerCase() !==
                "non-billable",
              description:
                (ctx.data.notes as string) ||
                (ctx.data.activity as string) ||
                "Time entry via Cara",
            });
            // Log the result so failures are visible in browser dev tools
            console.log("[CARA] caraCreateTimeEntry result:", backendResult);
            // Backend confirmed — sync local store cache
            executeSubmitTimeEntry(
              {
                projectId: (ctx.data.projectId as string) ?? "",
                projectName: (ctx.data.projectName as string) ?? "",
                hours: ctx.data.hours as number,
                date:
                  (ctx.data.date as string) ??
                  new Date().toISOString().split("T")[0],
                activity: (ctx.data.activity as string) ?? "General",
                notes:
                  (ctx.data.notes as string) ??
                  `Added via Cara on ${new Date().toLocaleDateString()}`,
                confidence: "high",
                confirmMessage: "",
              },
              user.id,
              user.name,
              addTimeEntryItem,
            );
            // Success is determined by whether the backend call succeeded (would have thrown on error)
            resultText = `✅ Logged — ${ctx.data.hours}h added to ${ctx.data.projectName} on ${ctx.data.date}. Saved to your firm's records. It's in your Time Entry list.`;
            recordUserAction(
              user.id,
              "time_entry",
              String(ctx.data.projectId ?? ""),
            );
          } catch (err) {
            console.warn("[CARA] caraCreateTimeEntry failed:", err);
            resultText = `${formatBackendError(err, "log time")} [Retry]`;
          }
        } else if (ctx?.taskType === "expense" && ctx.data.amount) {
          try {
            // BACKEND-FIRST: await canister write before updating local state
            await backendService.createExpense({
              firmId: user.firmId ?? "firm-1",
              employeeId: user.id,
              employeeName: user.name,
              amount: ctx.data.amount as number,
              category:
                (ctx.data.category as ExpenseCategory) ?? ExpenseCategory.Other,
              description: (ctx.data.description as string) ?? "",
              projectId: (ctx.data.projectId as string) || undefined,
              status: ExpenseStatus.Draft,
            });
            const result = executeSubmitExpense(
              {
                projectId: (ctx.data.projectId as string) ?? "",
                projectName: (ctx.data.projectName as string) ?? "",
                amount: ctx.data.amount as number,
                description: (ctx.data.description as string) ?? "",
                category: (ctx.data.category as string) ?? "Other",
                confidence: "high",
                confirmMessage: "",
              },
              user.id,
              user.name,
              addExpenseItem,
            );
            resultText = result.success
              ? `✅ Expense saved — $${ctx.data.amount} for ${ctx.data.description} is pending approval.`
              : `❌ Couldn't submit: ${result.message}`;
            if (result.success)
              recordUserAction(
                user.id,
                "expense",
                String(ctx.data.projectId ?? ""),
              );
          } catch (err) {
            console.warn("[backend] createExpense failed:", err);
            resultText =
              "⚠️ Could not save the expense to the backend. Please try again.";
          }
        } else if (ctx?.taskType === "pto_request" && ctx.data.startDate) {
          const ptoTypeVal = (ctx.data.ptoType as string) ?? "Vacation";
          const validPTOType = (
            ["Vacation", "SickLeave", "PersonalDay", "Other"].includes(
              ptoTypeVal,
            )
              ? ptoTypeVal
              : "Vacation"
          ) as "Vacation" | "SickLeave" | "PersonalDay" | "Other";
          const ptoTypeMap: Record<string, PTOType> = {
            Vacation: PTOType.Vacation,
            SickLeave: PTOType.SickLeave,
            PersonalDay: PTOType.PersonalDay,
            Other: PTOType.Other,
          };
          try {
            // Resolve a real manager from the employees store:
            // Strategy: find a project_manager, then a principal, then an admin, then hr
            // This avoids fabricated @firm.com addresses that the canister rejects.
            const managerRolePriority = [
              "project_manager",
              "principal",
              "admin",
              "hr",
            ];
            const resolvedManager =
              managerRolePriority
                .map((r) =>
                  employees.find((em) => em.role === r && em.id !== user.id),
                )
                .find(Boolean) ?? null;
            const managerEmail =
              resolvedManager?.email ??
              `${(resolvedManager?.name ?? "manager").toLowerCase().replace(/\s+/g, ".")}@firm.com`;
            const managerName = resolvedManager?.name ?? "Your Manager";

            // Calculate days between start and end
            const startMs = Date.parse(ctx.data.startDate as string);
            const endMs = Date.parse(
              (ctx.data.endDate as string) ?? (ctx.data.startDate as string),
            );
            const ptoDays =
              Number.isNaN(startMs) || Number.isNaN(endMs)
                ? 1
                : Math.max(1, Math.ceil((endMs - startMs) / 86_400_000) + 1);

            // BACKEND-FIRST: await canister write before updating local state
            const createdPTO = await backendService.submitPTORequest(
              {
                firmId: user.firmId ?? "firm-1",
                employeeId: user.id,
                employeeName: user.name,
                startDate: ctx.data.startDate as string,
                endDate:
                  (ctx.data.endDate as string) ??
                  (ctx.data.startDate as string),
                days: ptoDays,
                ptoType: ptoTypeMap[validPTOType] ?? PTOType.Vacation,
                notes: (ctx.data.notes as string) ?? undefined,
              },
              managerEmail,
              managerName,
            );
            console.log("[CARA] submitPTORequest result:", createdPTO);

            // Backend confirmed — sync local store cache
            const result = executeSubmitPTORequest(
              {
                ptoType: validPTOType,
                startDate: ctx.data.startDate as string,
                endDate:
                  (ctx.data.endDate as string) ??
                  (ctx.data.startDate as string),
                notes: (ctx.data.notes as string) ?? "",
              },
              user.id,
              user.name,
              addPTOItem,
            );
            resultText = result.success
              ? `✅ PTO request submitted — ${ctx.data.startDate} to ${ctx.data.endDate ?? ctx.data.startDate} (${ptoDays} day${ptoDays !== 1 ? "s" : ""}). ${managerName} has been notified for approval. It's in your PTO list.`
              : `❌ Couldn't submit: ${result.message}`;
            if (result.success) {
              recordUserAction(user.id, "pto");
              // Refresh approval count so manager's pill badge updates
              window.dispatchEvent(
                new CustomEvent("cara:data-updated", {
                  detail: { entityType: "pto" },
                }),
              );
            }
          } catch (err) {
            console.warn("[backend] submitPTORequest failed:", err);
            resultText = formatBackendError(err, "submit PTO request");
          }
        } else if (ctx?.taskType === "pto_approve" && ctx.data.ptoId) {
          const req = ptoRequests.find((r) => r.id === ctx.data.ptoId);
          const isApproveAction = ctx.data.isApprove !== false; // default approve
          if (req) {
            try {
              if (isApproveAction) {
                // BACKEND-FIRST: await canister write before updating local state
                await backendService.approvePTO(
                  ctx.data.ptoId as string,
                  user.id,
                  user.name,
                  null,
                  `${req.employeeId}@firm.com`,
                  req.employeeName ?? "Employee",
                  user.role,
                );
                const result = executeApprovePTO(
                  ctx.data.ptoId as string,
                  ptoRequests,
                  user.id,
                  user.name,
                );
                // Backend confirmed — update local state
                if (result.success) {
                  updatePTOItem(ctx.data.ptoId as string, {
                    status: "Approved",
                    managerId: user.id,
                    managerName: user.name,
                  });
                }
                resultText = result.success
                  ? `✅ PTO approved — ${req.employeeName}'s request from ${req.startDate} to ${req.endDate} is confirmed. Saved to backend.`
                  : `❌ Couldn't approve: ${result.message}`;
                if (result.success)
                  recordUserAction(
                    user.id,
                    "login",
                    `pto_approved:${ctx.data.ptoId}`,
                  );
              } else {
                // Decline
                await backendService.rejectPTO(
                  ctx.data.ptoId as string,
                  user.id,
                  user.name,
                  null,
                  `${req.employeeId}@firm.com`,
                  req.employeeName ?? "Employee",
                  user.role,
                );
                updatePTOItem(ctx.data.ptoId as string, {
                  status: "Rejected",
                  managerId: user.id,
                  managerName: user.name,
                  resolvedAt: BigInt(Date.now()),
                });
                resultText = `❌ PTO declined — ${req.employeeName}'s request has been rejected. Saved to backend.`;
              }
            } catch (err) {
              console.warn("[backend] approvePTO/rejectPTO failed:", err);
              resultText = isApproveAction
                ? "⚠️ Could not approve the PTO request. Please try again."
                : "⚠️ Could not decline the PTO request. Please try again.";
            }
          } else {
            resultText =
              "I couldn't find that PTO request. It may have already been processed.";
          }
        } else if (ctx?.taskType === "expense_walk" && ctx.data.amount) {
          // Expense submitted via guided walk spine OR approved from approval walk
          try {
            const expCat = (ctx.data.category as string) ?? "Other";
            // Map display categories to backend ExpenseCategory enum
            const catMap: Record<string, ExpenseCategory> = {
              Travel: ExpenseCategory.Travel,
              "Meals & Entertainment": ExpenseCategory.Meals,
              Meals: ExpenseCategory.Meals,
              "Office Supplies": ExpenseCategory.Equipment,
              "Software & Tools": ExpenseCategory.Software,
              Software: ExpenseCategory.Software,
              "Professional Services": ExpenseCategory.Other,
              Training: ExpenseCategory.Other,
              Lodging: ExpenseCategory.AccommodationLodging,
              Equipment: ExpenseCategory.Equipment,
              Other: ExpenseCategory.Other,
            };

            // Check if this is an approval of an EXISTING expense from the approval walk
            const existingExpenseId = ctx.data._expenseId as string | undefined;
            const isApproveAction = ctx.data.isApprove !== false;
            const existingExpense = existingExpenseId
              ? expenses.find((e) => e.id === existingExpenseId)
              : null;

            if (existingExpenseId && existingExpense) {
              // APPROVAL PATH: approve or reject an existing expense
              if (isApproveAction) {
                await backendService.approveExpense(
                  existingExpenseId,
                  user.id,
                  user.name,
                  null,
                  `${existingExpense.employeeId}@firm.com`,
                  existingExpense.employeeName ?? "Employee",
                  user.role,
                );
                // Update local store after backend confirms
                updateExpenseItem(existingExpenseId, {
                  status: "ManagerApproved" as Expense["status"],
                });
                resultText = `✅ Expense approved — $${existingExpense.amount?.toLocaleString()} for ${existingExpense.description ?? "expense"}. Saved to backend.`;
              } else {
                await backendService.rejectExpense(
                  existingExpenseId,
                  user.id,
                  user.name,
                  null,
                  `${existingExpense.employeeId}@firm.com`,
                  existingExpense.employeeName ?? "Employee",
                  user.role,
                );
                updateExpenseItem(existingExpenseId, {
                  status: "Rejected" as Expense["status"],
                });
                resultText = `❌ Expense declined — $${existingExpense.amount?.toLocaleString()} for ${existingExpense.description ?? "expense"}. Saved to backend.`;
              }
              recordUserAction(user.id, "expense", existingExpenseId);
            } else {
              // CREATE + SUBMIT PATH: new expense from guided walk
              // Step 1: Create as Draft
              const createdExp = await backendService.createExpense({
                firmId: user.firmId ?? "firm-1",
                employeeId: user.id,
                employeeName: user.name,
                amount: ctx.data.amount as number,
                category: catMap[expCat] ?? ExpenseCategory.Other,
                description: (ctx.data.description as string) ?? "",
                projectId: (ctx.data.projectId as string) || undefined,
                status: ExpenseStatus.Draft,
              });

              // Step 2: Immediately submit for approval — find a manager to route to
              const managerRolePriority = [
                "project_manager",
                "principal",
                "admin",
                "hr",
              ];
              const resolvedManager =
                managerRolePriority
                  .map((r) =>
                    employees.find((em) => em.role === r && em.id !== user.id),
                  )
                  .find(Boolean) ?? null;
              const managerEmail =
                resolvedManager?.email ??
                `${(resolvedManager?.name ?? "manager").toLowerCase().replace(/\s+/g, ".")}@firm.com`;
              const managerName = resolvedManager?.name ?? "Your Manager";
              const userEmail =
                employees.find((em) => em.id === user.id)?.email ??
                `${user.name.toLowerCase().replace(/\s+/g, ".")}@firm.com`;

              try {
                await backendService.submitExpense(
                  createdExp.id,
                  userEmail,
                  user.name,
                  managerEmail,
                  managerName,
                );
                // Update local store after backend confirms submit
                const result = executeSubmitExpense(
                  {
                    projectId: (ctx.data.projectId as string) ?? "",
                    projectName: (ctx.data.projectName as string) ?? "",
                    amount: ctx.data.amount as number,
                    description: (ctx.data.description as string) ?? "",
                    category: expCat,
                    confidence: "high",
                    confirmMessage: "",
                  },
                  user.id,
                  user.name,
                  addExpenseItem,
                );
                resultText = result.success
                  ? `✅ Expense submitted — $${(ctx.data.amount as number).toFixed(2)} for ${ctx.data.description}${ctx.data.projectName ? ` on ${ctx.data.projectName}` : ""}. **${managerName} has been notified** and it's pending approval. Check your Expenses page to track its status.`
                  : `✅ Expense created (ID: ${createdExp.id.slice(0, 8)}) — $${(ctx.data.amount as number).toFixed(2)} for ${ctx.data.description}. Submission notification may have an issue — check the Expenses page.`;
              } catch (_submitErr) {
                // Submission failed but expense was created — show partial success
                const result = executeSubmitExpense(
                  {
                    projectId: (ctx.data.projectId as string) ?? "",
                    projectName: (ctx.data.projectName as string) ?? "",
                    amount: ctx.data.amount as number,
                    description: (ctx.data.description as string) ?? "",
                    category: expCat,
                    confidence: "high",
                    confirmMessage: "",
                  },
                  user.id,
                  user.name,
                  addExpenseItem,
                );
                resultText = result.success
                  ? `✅ Expense saved as Draft — $${(ctx.data.amount as number).toFixed(2)} for ${ctx.data.description}. Go to Expenses to submit it for approval.`
                  : "⚠️ Could not save the expense. Please try again.";
              }
              if (!resultText.startsWith("⚠️"))
                recordUserAction(
                  user.id,
                  "expense",
                  String(ctx.data.projectId ?? ""),
                );
            }
          } catch (err) {
            console.warn("[backend] expense_walk handler failed:", err);
            resultText = formatBackendError(err, "process expense");
          }
        } else if (
          ctx?.taskType === "resource_assignment_walk" &&
          ctx.data.employeeId
        ) {
          // Resource assignment spine
          try {
            const startMs =
              Date.parse(ctx.data.startDate as string) || Date.now();
            const endMs = ctx.data.endDate
              ? Date.parse(ctx.data.endDate as string)
              : undefined;
            await backendService.createAllocation({
              firmId: user.firmId ?? "firm-1",
              projectId: (ctx.data.projectId as string) ?? "",
              userId: (ctx.data.employeeId as string) ?? "",
              createdBy: user.id,
              allocatedHours: (ctx.data.hoursPerWeek as number) * 4,
              weeklyCapHours: ctx.data.hoursPerWeek as number,
              role: (ctx.data.employeeRole as string) ?? "team_member",
              notes: `Assigned via Cara on ${new Date().toLocaleDateString()}`,
              startDate: startMs,
              endDate: endMs,
            });
            addAllocationItem({
              id: `alloc-${Date.now()}`,
              firmId: user.firmId ?? "firm-1",
              projectId: (ctx.data.projectId as string) ?? "",
              userId: (ctx.data.employeeId as string) ?? "",
              role: (ctx.data.employeeRole as string) ?? "team_member",
              weeklyCapHours: ctx.data.hoursPerWeek as number,
              allocatedHours: (ctx.data.hoursPerWeek as number) * 4,
              startDate: startMs,
              endDate: endMs,
              notes: `Assigned via Cara on ${new Date().toLocaleDateString()}`,
              createdAt: Date.now(),
              createdBy: user.id,
              updatedAt: Date.now(),
            });
            resultText = `✅ ${ctx.data.employeeName} is now assigned to **${ctx.data.projectName}** at **${ctx.data.hoursPerWeek} hours/week**. Allocation record saved.`;
            recordUserAction(
              user.id,
              "login",
              `resource_assigned:${ctx.data.employeeId}`,
            );
          } catch (err) {
            console.warn("[backend] createAllocation failed:", err);
            resultText = "⚠️ Could not save the assignment. Please try again.";
          }
        } else if (
          ctx?.taskType === "project_creation_walk" &&
          ctx.data.projectName
        ) {
          // Project creation spine
          try {
            const projectId = `proj-${Date.now()}`;
            const baseProject = {
              id: projectId,
              firmId: user.firmId ?? "firm-1",
              name: ctx.data.projectName as string,
              clientName: (ctx.data.clientName as string) ?? "",
              contractType: "time_and_materials" as const,
              budget: (ctx.data.budget as number) ?? 0,
              spent: 0,
              status: "active" as const,
              startDate:
                (ctx.data.startDate as string) ??
                new Date().toISOString().split("T")[0],
              endDate: (ctx.data.endDate as string) ?? "",
              managerId: (ctx.data.pmId as string) ?? user.id,
              description: `Created via Cara on ${new Date().toLocaleDateString()}`,
              contractHours: 0,
              isArchived: false,
            };
            // Backend requires createdAt as bigint
            await backendService.createProject({
              ...baseProject,
              createdAt: BigInt(Date.now()),
            } as Parameters<typeof backendService.createProject>[0]);
            addProjectItem(baseProject);
            resultText = `✅ Project **"${ctx.data.projectName}"** created for ${ctx.data.clientName ?? "client"}! Budget: $${((ctx.data.budget as number) ?? 0).toLocaleString()}. It's now active and ready for team assignments.`;
            recordUserAction(
              user.id,
              "project",
              String(ctx.data.projectName ?? ""),
            );
          } catch (err) {
            console.warn("[backend] createProject failed:", err);
            resultText = "⚠️ Could not create the project. Please try again.";
          }
        } else if (ctx?.taskType === "scenario" && ctx.data.scenarioName) {
          // Scenario created from walk — already in store via executeCreateScenarioFromWalk
          // This handles the "Make It So" for the scenario analysis confirmation
          const scenarioName = ctx.data.scenarioName as string;
          const step1 = (ctx.data.step1Answer as string) ?? "";
          const step2 = (ctx.data.step2Answer as string) ?? "";
          const step3 = (ctx.data.step3Answer as string) ?? "";
          const result = executeCreateScenarioFromWalk(
            {
              scenarioType: "staffing",
              scenarioTypeLabel: step1,
              affectedProjects: step2 ? [step2] : [],
              changeDescription: step3,
              generatedName: scenarioName,
            },
            user.name,
            addScenarioItem,
          );
          resultText = result.success
            ? `✅ Scenario **"${scenarioName}"** saved to your Scenario Builder as a Draft.\n\nWant me to run the analysis now and explain what it means in plain language?`
            : `❌ ${result.message}`;
          if (result.success)
            recordUserAction(user.id, "scenario", scenarioName);
        }

        // ── Walk continuation: advance to next item after approval ──────────
        // If this was part of an approval walk (approvalItems exists in ctx.data),
        // auto-advance to the next item after the backend commit succeeds.
        const walkItems = ctx?.data?.approvalItems as
          | Array<{ id: string; type: string; label: string }>
          | undefined;
        const walkCurrentIndex =
          (ctx?.data?.currentIndex as number | undefined) ?? -1;
        let walkContinuationMsg: ChatMessage | null = null;

        if (walkItems && walkCurrentIndex >= 0 && !resultText.startsWith("⚠️")) {
          const nextIndex = walkCurrentIndex + 1;
          const nextItem = walkItems[nextIndex];
          const totalItems = walkItems.length;
          const approved = (ctx?.data?.approved as number) ?? 0;
          const declined = (ctx?.data?.declined as number) ?? 0;
          const skipped = (ctx?.data?.skipped as number) ?? 0;

          if (nextItem) {
            walkContinuationMsg = {
              id: `walk-next-${Date.now()}`,
              role: "cara" as const,
              content: `Next (${nextIndex + 1} of ${totalItems}):\n\n${nextItem.label}\n\n**Approve**, **decline**, or **skip**?`,
              timestamp: Date.now() + 1,
              actions: [
                { label: "Approve" },
                { label: "Decline" },
                { label: "Skip for now" },
              ],
              taskContext: {
                taskType: "approval_walk" as const,
                currentStep: nextIndex + 1,
                totalSteps: totalItems,
                data: {
                  approvalItems: walkItems,
                  currentIndex: nextIndex,
                  approved,
                  declined,
                  skipped,
                },
                awaitingConfirmation: false,
              },
            };
          } else {
            // All done
            walkContinuationMsg = {
              id: `walk-done-${Date.now()}`,
              role: "cara" as const,
              content: `All ${approved + declined + skipped} items reviewed.\n\n✅ Approved: ${approved}  ❌ Declined: ${declined}  ⏭ Skipped: ${skipped}\n\nAll changes are saved to the backend.`,
              timestamp: Date.now() + 1,
              actions: [
                { label: "View Expenses", href: "/expenses" },
                { label: "View PTO", href: "/pto" },
                { label: "What needs attention?" },
              ],
            };
          }
        }

        setMessages((prev) => {
          const confirmMsgId = `confirm-${Date.now()}`;
          const isSuccess = resultText.startsWith("✅");
          const confirmMsg: ChatMessage = {
            id: confirmMsgId,
            role: "cara",
            content: resultText,
            timestamp: Date.now(),
            actions: walkContinuationMsg
              ? []
              : buildContextChips(
                  user.role,
                  ctx?.taskType,
                  pendingApprovals,
                  draftExpenses,
                  daysSinceTimeEntry,
                ),
          };

          // Post-action micro-animations (side effects inside setState are intentional
          // since we need the new message ID synchronously before returning)
          if (isSuccess) {
            // Orb success flash
            setOrbSuccessFlash(true);
            setTimeout(() => setOrbSuccessFlash(false), 600);
            // Success glow on the new message bubble
            setSuccessMsgIds((s) => new Set(s).add(confirmMsgId));
            setTimeout(() => {
              setSuccessMsgIds((s) => {
                const next = new Set(s);
                next.delete(confirmMsgId);
                return next;
              });
            }, 1800);
            // Dispatch data-updated event so the relevant module page can re-fetch
            const entityType =
              ctx?.taskType === "time_entry"
                ? "timeEntry"
                : ctx?.taskType?.startsWith("expense")
                  ? "expense"
                  : ctx?.taskType?.startsWith("pto")
                    ? "pto"
                    : ctx?.taskType === "project_creation_walk"
                      ? "project"
                      : ctx?.taskType?.startsWith("resource")
                        ? "allocation"
                        : ctx?.taskType === "scenario"
                          ? "scenario"
                          : "generic";
            window.dispatchEvent(
              new CustomEvent("cara:data-updated", {
                detail: { entityType },
              }),
            );
          }

          return walkContinuationMsg
            ? [...prev, confirmMsg, walkContinuationMsg]
            : [...prev, confirmMsg];
        });
        // Phase 12: After any successful approval, check if more approvals are pending
        if (resultText.startsWith("✅")) {
          completeWorkflow(lastTaskContext?.taskType ?? "unknown");
          checkPendingApprovals();
        }
      } finally {
        setIsThinking(false);
      }
    },
    [
      messages,
      user,
      backendService,
      lastTaskContext,
      addTimeEntryItem,
      addExpenseItem,
      updateExpenseItem,
      addPTOItem,
      addAllocationItem,
      addProjectItem,
      addScenarioItem,
      employees,
      expenses,
      ptoRequests,
      updatePTOItem,
      pendingApprovals,
      draftExpenses,
      daysSinceTimeEntry,
      touchCurrentWorkflow,
      completeWorkflow,
      checkPendingApprovals,
      sessionId,
      formatBackendError,
    ],
  );

  const handleApprovalCancel = useCallback((_key: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `cancel-${Date.now()}`,
        role: "cara",
        content:
          "No problem — cancelled. Let me know if you'd like to try something different.",
        timestamp: Date.now(),
      },
    ]);
  }, []);

  // ── Task walk answer ──────────────────────────────────────────────────────
  const handleWalkAnswer = useCallback(
    (stepNum: number, answer: string) => {
      if (!activeWalk || !user) return;
      const newAnswers = { ...activeWalk.answers, [stepNum]: answer };
      const walk = { ...activeWalk.walk };
      const nextStep = stepNum + 1;

      setMessages((prev) => [
        ...prev,
        {
          id: `wa-${Date.now()}`,
          role: "user",
          content: answer,
          timestamp: Date.now(),
        },
      ]);

      if (nextStep > walk.totalSteps) {
        setActiveWalk(null);
        // CRITICAL FIX: Don't call handleSendMessage("Confirmed: ...") — that hits the
        // generic fallback. Instead, build a meaningful prompt from the walk type and answers.
        // For scenario walks (walk-sc), build a proper scenario creation prompt.
        // For other walks, send the last answer directly as context.
        const walkType = walk.id.split("-")[1]; // "sc", "time", "exp", "pto", etc.
        if (walkType === "sc") {
          const step1 = newAnswers[1] ?? "";
          const step2 = newAnswers[2] ?? "";
          const step3 = newAnswers[3] ?? "";
          const step4 = newAnswers[4] ?? "";
          handleSendMessage(
            `Build scenario: type="${step1}", project="${step2}", change="${step3}", name="${step4 || "auto"}"`,
          );
        } else {
          // For other walks (time, expense, pto), the answers are collected inline
          // so just acknowledge completion
          handleSendMessage(answer);
        }
      } else {
        walk.currentStep = nextStep;
        setActiveWalk({ walk, answers: newAnswers });
      }
    },
    [activeWalk, user, handleSendMessage],
  );

  // ── Pill click ────────────────────────────────────────────────────────────
  const handlePillClick = useCallback(
    (pill: FunctionPill) => {
      if (pill.id === "ask-cara") {
        inputRef.current?.focus();
        return;
      }
      if (showFirstLogin && user) {
        markFirstLoginSeen(user.id);
        setShowFirstLogin(false);
      }
      // Phase 16: record pill tap for analytics
      if (user) {
        const actorShape = {
          recordLastUsedPill: (u: string, p: string) =>
            backendService.recordLastUsedPill(u, p),
        };
        recordPillTap(actorShape, user.id, pill.id);
      }
      // Phase 13: bind workflow session when a guided pill starts
      if (pill.caraPrompt) {
        bindCurrentWorkflow(pill.id, pill.id);
        handleSendMessage(pill.caraPrompt);
      }
    },
    [
      showFirstLogin,
      user,
      handleSendMessage,
      backendService,
      bindCurrentWorkflow,
    ],
  );

  const handleSwitchToTraditional = useCallback(() => {
    setDismissing(true);
    setTimeout(() => onSwitchToTraditional(), 280);
  }, [onSwitchToTraditional]);

  if (!user) return null;
  const hasMessages = messages.length > 0;
  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();
  const roleSubtitle: Record<string, string> = {
    staff: "Here's what you can do today.",
    project_manager: "Your team needs attention.",
    principal: "Viewing firm-wide — full visibility.",
    admin: "Viewing firm-wide — you have full visibility across all data.",
    finance: "Financial health awaits your review.",
    hr: "Your people need you.",
  };

  return (
    <motion.div
      key="cara-overlay"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: dismissing ? 0 : 1, scale: dismissing ? 0.97 : 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: dismissing ? 0.15 : 0.2, ease: "easeOut" }}
      className="absolute inset-0 z-40 flex flex-col"
      style={{ background: "#f8fafb", colorScheme: "light" }}
      data-ocid="cara-overlay.panel"
    >
      {/* Ambient decorative particles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[0, 1, 2, 3].map((i) => (
          <motion.div
            key={`p-${i}`}
            className="absolute rounded-full"
            style={{
              width: `${70 + i * 28}px`,
              height: `${70 + i * 28}px`,
              background: `radial-gradient(circle, oklch(0.62 0.18 ${145 + i * 8} / 0.05) 0%, transparent 70%)`,
              left: `${6 + i * 22}%`,
              top: `${3 + i * 12}%`,
            }}
            animate={{ y: [0, -14, 0], opacity: [0.2, 0.45, 0.2] }}
            transition={{
              duration: 7 + i * 1.4,
              repeat: Number.POSITIVE_INFINITY,
              ease: "easeInOut",
              delay: i * 0.9,
            }}
          />
        ))}
      </div>

      {/* ── Pending approval notice toast ─────────────────────────────── */}
      <AnimatePresence>
        {pendingApprovalNotice && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="absolute top-16 left-4 right-4 z-50 flex items-center gap-2 px-3 py-2.5 rounded-xl"
            style={{
              background: "rgba(34,197,94,0.1)",
              border: "1px solid rgba(34,197,94,0.3)",
              boxShadow: "0 4px 16px rgba(34,197,94,0.12)",
            }}
            data-ocid="cara-overlay.pending_approval_notice"
          >
            <CheckSquare
              className="size-3.5 shrink-0"
              style={{ color: "oklch(0.42 0.18 145)" }}
            />
            <p
              className="text-xs font-semibold flex-1"
              style={{ color: "oklch(0.38 0.18 145)" }}
            >
              {pendingApprovalNotice}
            </p>
            <button
              type="button"
              onClick={() =>
                handleSendMessage("Walk me through my pending approvals")
              }
              className="text-[10px] font-bold px-2 py-1 rounded-full"
              style={{
                background: "rgba(34,197,94,0.15)",
                color: "oklch(0.38 0.18 145)",
              }}
              data-ocid="cara-overlay.pending_approval_notice.review_button"
            >
              Review Now
            </button>
            <button
              type="button"
              onClick={() => setPendingApprovalNotice(null)}
              aria-label="Dismiss"
            >
              <X className="size-3.5 text-muted-foreground" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div
        className="shrink-0 flex items-center gap-3 px-4 py-3 border-b z-10"
        style={{
          background: "rgba(248,250,251,0.97)",
          borderColor: "rgba(34,197,94,0.15)",
          boxShadow: "0 1px 8px rgba(0,0,0,0.04)",
        }}
      >
        <CaraGhostOrbCompact
          active={orbActive}
          successFlash={orbSuccessFlash}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="text-sm font-bold font-display"
              style={{ color: "#111827" }}
            >
              <span
                style={{
                  background:
                    "linear-gradient(135deg, oklch(0.42 0.2 145), oklch(0.35 0.22 165))",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                CARA
              </span>
            </span>
            <span
              className="text-[9px] px-1.5 py-0.5 rounded-full font-semibold tracking-wide"
              style={{
                background: "rgba(0,0,0,0.06)",
                color: "#6b7280",
                border: "1px solid rgba(0,0,0,0.1)",
              }}
            >
              v{caraVersion}
            </span>
            <span
              className="text-[9px] px-1.5 py-0.5 rounded-full font-semibold tracking-wide uppercase"
              style={{
                background: "rgba(34,197,94,0.1)",
                color: "oklch(0.42 0.18 145)",
                border: "1px solid rgba(34,197,94,0.2)",
              }}
            >
              Operational Intelligence
            </span>
            <a
              href="/workflow-guide"
              onClick={(e) => {
                e.preventDefault();
                window.dispatchEvent(
                  new CustomEvent("cara:navigate", {
                    detail: { href: "/workflow-guide" },
                  }),
                );
              }}
              className="text-[9px] font-medium hover:underline"
              style={{ color: "#9ca3af" }}
            >
              Workflow Guide
            </a>
          </div>
          <button
            type="button"
            className="text-[11px] truncate mt-0.5 text-left w-full"
            style={{
              color: "#6b7280",
              background: "none",
              border: "none",
              padding: 0,
              cursor: predictiveBriefing?.action ? "pointer" : "default",
            }}
            data-ocid="cara-overlay.status_line"
            onClick={() => {
              if (predictiveBriefing?.action)
                handleSendMessage(predictiveBriefing.action);
            }}
          >
            {statusLine}
          </button>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasMessages && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="text-[10px] px-2.5 py-1 rounded-full transition-colors"
              style={{
                background: "rgba(0,0,0,0.04)",
                color: "#9ca3af",
                border: "1px solid rgba(0,0,0,0.07)",
              }}
              title="Clear chat history"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={handleSwitchToTraditional}
            data-ocid="cara-overlay.traditional_view_button"
            aria-label="Switch to traditional dashboard view"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all hover:scale-105 active:scale-95"
            style={{
              background: "rgba(0,0,0,0.04)",
              border: "1px solid rgba(0,0,0,0.1)",
              color: "#374151",
            }}
          >
            <Monitor className="size-3 shrink-0" />
            <span className="hidden sm:inline">Traditional View</span>
          </button>
        </div>
      </div>

      {/* ── Chat history ──────────────────────────────────────────────────── */}
      {/* flex-col: new messages push chatBottomRef sentinel to scroll bottom */}
      <div
        ref={chatContainerRef}
        className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3 min-h-0"
        data-ocid="cara-overlay.chat_history"
      >
        {!hasMessages && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.35 }}
            className="flex flex-col items-center justify-center flex-1 text-center py-6 gap-4"
          >
            {/* Large pulsing orb */}
            <CaraGhostOrbLarge active={orbActive} />

            {/* Greeting */}
            <div className="space-y-1">
              <p
                className="text-lg font-semibold font-display leading-tight"
                style={{ color: "#111827" }}
              >
                {showFirstLogin
                  ? "Welcome to C-CORE OS."
                  : `${greeting}, ${firstName}.`}
              </p>
              <p className="text-sm" style={{ color: "#6b7280" }}>
                {showFirstLogin
                  ? "I'm Cara — your operational intelligence."
                  : (roleSubtitle[user.role] ??
                    "Here's what you can do today.")}
              </p>
            </div>

            {/* Proactive briefing action — only when there's something to surface */}
            {!showFirstLogin &&
              predictiveBriefing &&
              predictiveBriefing.headline !==
                "All caught up — what would you like to work on today?" && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="px-4 py-2.5 rounded-xl text-center max-w-xs"
                  style={{
                    background: "rgba(34,197,94,0.06)",
                    border: "1px solid rgba(34,197,94,0.2)",
                  }}
                >
                  <p
                    className="text-xs leading-snug"
                    style={{ color: "#374151" }}
                  >
                    {predictiveBriefing.headline}
                  </p>
                  {predictiveBriefing.action && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSendMessage(predictiveBriefing.action!)
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold mt-2 px-3 py-1 rounded-full transition-all hover:scale-105"
                      style={{
                        background: "rgba(34,197,94,0.15)",
                        color: "oklch(0.38 0.18 145)",
                        border: "1px solid rgba(34,197,94,0.3)",
                      }}
                      data-ocid="cara-overlay.proactive_action_button"
                    >
                      {predictiveBriefing.chips[0]?.label ?? "Let's go"}
                      <Send className="size-3" />
                    </button>
                  )}
                </motion.div>
              )}

            {/* Role-specific pill grid — top 3 shown initially, expand for more */}
            <div className="w-full max-w-xs mt-1 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {(showAllPills ? pills : pills.slice(0, 3))
                  .filter((p) => p.id !== "ask-cara")
                  .map((pill, index) => (
                    <motion.button
                      key={pill.id}
                      type="button"
                      onClick={() => handlePillClick(pill)}
                      data-ocid={`cara-overlay.welcome_pill.${pill.id}`}
                      initial={{ opacity: 0, y: 8, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        delay: 0.2 + index * 0.06,
                        duration: 0.25,
                        ease: [0.4, 0, 0.2, 1],
                      }}
                      whileHover={{ scale: 1.03, y: -1 }}
                      whileTap={{ scale: 0.97 }}
                      className="relative flex flex-col items-start gap-1 px-3 py-2.5 rounded-xl text-left transition-all"
                      style={{
                        background: "rgba(255,255,255,0.9)",
                        border: "1.5px solid rgba(34,197,94,0.15)",
                        boxShadow: "0 1px 6px rgba(0,0,0,0.04)",
                      }}
                    >
                      {pill.badge !== undefined && (
                        <PillBadge
                          badge={pill.badge}
                          color={pill.badgeColor ?? "amber"}
                        />
                      )}
                      <span style={{ color: "oklch(0.42 0.2 145)" }}>
                        {pill.icon}
                      </span>
                      <span
                        className="text-[11px] font-semibold leading-tight"
                        style={{ color: "#1e293b" }}
                      >
                        {pill.label}
                      </span>
                      <span
                        className="text-[9px] leading-snug"
                        style={{ color: "#9ca3af" }}
                      >
                        {pill.description}
                      </span>
                    </motion.button>
                  ))}
              </div>
              {/* More / Less options toggle */}
              {pills.filter((p) => p.id !== "ask-cara").length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllPills((v) => !v)}
                  data-ocid="cara-overlay.show_more_pills"
                  className="w-full text-[10px] font-semibold py-1.5 rounded-full transition-all hover:scale-102"
                  style={{
                    background: "rgba(0,0,0,0.04)",
                    color: "#9ca3af",
                    border: "1px solid rgba(0,0,0,0.07)",
                  }}
                >
                  {showAllPills
                    ? "Show fewer options"
                    : `+ ${pills.filter((p) => p.id !== "ask-cara").length - 3} more options`}
                </button>
              )}
            </div>

            {/* Streak acknowledgement */}
            {(() => {
              const patterns = getUserPatterns(user.id);
              if (!patterns) return null;
              const streak = patterns.computedPatterns.timeEntryStreak;
              if (streak >= 3) {
                return (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.7 }}
                    className="text-[10px] px-3 py-1.5 rounded-full"
                    style={{
                      background: "rgba(34,197,94,0.07)",
                      color: "oklch(0.42 0.18 145)",
                    }}
                  >
                    🔥 {streak}-week time entry streak — great consistency!
                  </motion.p>
                );
              }
              return null;
            })()}

            <p className="text-[11px]" style={{ color: "#b0bec5" }}>
              or just tell me what you need…
            </p>
          </motion.div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const isSuccess = successMsgIds.has(msg.id);
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0, 0, 0.2, 1] }}
                className={`flex gap-2 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "cara" && (
                  <div
                    className="size-6 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      background:
                        "radial-gradient(circle at 35% 35%, #4ade80 0%, #22c55e 50%, #15803d 100%)",
                      boxShadow: "0 0 8px rgba(34,197,94,0.3)",
                    }}
                    aria-hidden="true"
                  >
                    <Sparkles className="size-3 text-white" />
                  </div>
                )}
                <div className="flex flex-col gap-1.5 max-w-[82%]">
                  <motion.div
                    className={`px-3.5 py-2.5 rounded-2xl text-sm ${msg.role === "user" ? "rounded-br-sm" : "rounded-bl-sm"}`}
                    animate={
                      isSuccess
                        ? {
                            boxShadow: [
                              "0 0 0 0 rgba(34,197,94,0.6)",
                              "0 0 0 4px rgba(34,197,94,0.4)",
                              "0 0 0 0 rgba(34,197,94,0)",
                            ],
                          }
                        : {}
                    }
                    transition={{ duration: 1.5, ease: "easeOut" }}
                    style={
                      msg.role === "user"
                        ? { background: "oklch(0.48 0.2 145)", color: "#fff" }
                        : msg.isError
                          ? {
                              background: "rgba(254,242,242,1)",
                              color: "#dc2626",
                              border: "1px solid rgba(239,68,68,0.2)",
                            }
                          : {
                              background: "rgba(243,244,246,1)",
                              color: "#111827",
                            }
                    }
                  >
                    <MessageContent content={msg.content} />
                  </motion.div>
                  {/* Timestamp */}
                  <span
                    className="text-[9px] px-1"
                    style={{
                      color: "#c0cad4",
                      alignSelf:
                        msg.role === "user" ? "flex-end" : "flex-start",
                    }}
                  >
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  {msg.role === "cara" &&
                    msg.approvalPayload &&
                    msg.approvalKey && (
                      <ApprovalGate
                        payload={msg.approvalPayload}
                        approvalKey={msg.approvalKey}
                        onConfirm={handleApprovalConfirm}
                        onCancel={handleApprovalCancel}
                      />
                    )}
                  {/* Inline StateDiff card */}
                  {msg.role === "cara" && msg.diffCard && (
                    <CaraStateDiffCard
                      title={msg.diffCard.title}
                      before={
                        msg.diffCard.diff.before
                          ? msg.diffCard.diff.beforeDisplay
                          : undefined
                      }
                      after={msg.diffCard.diff.afterDisplay}
                      warnings={msg.diffCard.diff.warnings}
                      impactSummary={msg.diffCard.diff.impactSummary}
                      onCommit={() =>
                        handleApprovalConfirm(msg.diffCard!.approvalKey)
                      }
                      onCancel={() =>
                        handleApprovalCancel(msg.diffCard!.approvalKey)
                      }
                    />
                  )}
                  {msg.role === "cara" &&
                    msg.actions &&
                    msg.actions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {msg.actions.map((action, chipIndex) => (
                          <motion.button
                            key={`${msg.id}-${action.label}`}
                            type="button"
                            initial={{ opacity: 0, y: 8, scale: 0.9 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{
                              delay: chipIndex * 0.05,
                              duration: 0.25,
                              ease: [0.68, -0.55, 0.265, 1.55],
                            }}
                            onClick={() => {
                              if (action.href && action.href !== "") {
                                window.dispatchEvent(
                                  new CustomEvent("cara:navigate", {
                                    detail: { href: action.href },
                                  }),
                                );
                              } else {
                                handleSendMessage(action.label);
                              }
                            }}
                            data-ocid={`cara-overlay.action_chip.${action.label.toLowerCase().replace(/\s+/g, "_").slice(0, 30)}`}
                            className="text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors hover:scale-105 active:scale-95"
                            style={{
                              background: "rgba(34,197,94,0.08)",
                              color: "oklch(0.38 0.18 145)",
                              border: "1px solid rgba(34,197,94,0.22)",
                            }}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                          >
                            {action.label}
                          </motion.button>
                        ))}
                      </div>
                    )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {isThinking && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            className="flex gap-2 items-start"
          >
            <div
              className="size-6 rounded-full flex items-center justify-center shrink-0"
              style={{
                background:
                  "radial-gradient(circle at 35% 35%, #4ade80 0%, #22c55e 50%, #15803d 100%)",
                boxShadow: "0 0 8px rgba(34,197,94,0.4)",
              }}
              aria-hidden="true"
            >
              <Sparkles className="size-3 text-white" />
            </div>
            <div
              className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm"
              style={{ background: "rgba(243,244,246,1)" }}
            >
              <div className="flex gap-1 items-center h-4">
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: "oklch(0.55 0.18 145)" }}
                    animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }}
                    transition={{
                      duration: 1.2,
                      repeat: Number.POSITIVE_INFINITY,
                      delay: i * 0.2,
                    }}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        )}

        <div ref={chatBottomRef} />
      </div>

      {/* ── Task walk panel ───────────────────────────────────────────────── */}
      <AnimatePresence>
        {activeWalk && (
          <TaskWalkPanel
            activeWalk={activeWalk}
            onAnswer={handleWalkAnswer}
            onCancel={() => {
              setActiveWalk(null);
              setMessages((prev) => [
                ...prev,
                {
                  id: `cw-${Date.now()}`,
                  role: "cara",
                  content:
                    "Walkthrough cancelled. What else can I help you with?",
                  timestamp: Date.now(),
                },
              ]);
            }}
          />
        )}
      </AnimatePresence>

      {/* ── Function pills ────────────────────────────────────────────────── */}
      <div
        className="shrink-0 px-4 py-2 overflow-x-auto"
        style={{ borderTop: "1px solid rgba(16,185,129,0.12)" }}
      >
        <div className="flex gap-2 w-max">
          {pills.map((pill, index) => (
            <motion.button
              key={pill.id}
              type="button"
              onClick={() => handlePillClick(pill)}
              data-ocid={`cara-overlay.pill.${pill.id}`}
              className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all"
              style={{
                background: "rgba(255,255,255,0.92)",
                border: "1.5px solid rgba(16,185,129,0.2)",
                color: "#374151",
                boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
              }}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: index * 0.05,
                duration: 0.25,
                ease: [0.4, 0, 0.2, 1],
              }}
              whileHover={{
                scale: 1.04,
                boxShadow: "0 4px 16px rgba(16,185,129,0.2)",
                y: -1,
              }}
              whileTap={{ scale: 0.96 }}
            >
              {pill.badge !== undefined && (
                <PillBadge
                  badge={pill.badge}
                  color={pill.badgeColor ?? "amber"}
                />
              )}
              <span style={{ color: "oklch(0.52 0.2 162)" }}>{pill.icon}</span>
              <span>{pill.label}</span>
            </motion.button>
          ))}
        </div>
      </div>

      {/* ── Prompt input ──────────────────────────────────────────────────── */}
      <div
        className="shrink-0 px-4 py-3"
        style={{
          background: "rgba(248,250,251,0.97)",
          borderTop: "1px solid rgba(16,185,129,0.12)",
          paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))",
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage(inputValue);
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Ask Cara anything, or tap a function above…"
            data-ocid="cara-overlay.prompt_input"
            aria-label="Message Cara"
            disabled={isThinking}
            className="flex-1 text-sm px-4 py-2.5 rounded-xl focus:outline-none disabled:opacity-60"
            style={{
              background: "rgba(255,255,255,0.95)",
              border: "1.5px solid rgba(16,185,129,0.25)",
              color: "#111827",
            }}
            onFocus={(e) => {
              (e.target as HTMLInputElement).style.borderColor =
                "oklch(0.52 0.2 162)";
              // Do NOT scroll on focus — the input is already visible at the bottom.
              // Scrolling here causes the window to jump when the user clicks into the field.
              // Auto-scroll is handled only when new messages are added (see useLayoutEffect above).
            }}
            onBlur={(e) => {
              (e.target as HTMLInputElement).style.borderColor =
                "rgba(16,185,129,0.25)";
            }}
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isThinking}
            data-ocid="cara-overlay.send_button"
            aria-label="Send message"
            className="flex items-center justify-center size-10 rounded-xl shrink-0 transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
            style={{ background: "oklch(0.52 0.2 162)", color: "#fff" }}
          >
            {isThinking ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </button>
        </form>
        <p
          className="text-[10px] text-center mt-1.5"
          style={{ color: "#9ca3af" }}
        >
          Cara AI · On-chain · Zero cost · No data leaves your firm
        </p>
      </div>
    </motion.div>
  );
}

// ── Affirmative / Negative helpers ───────────────────────────────────────────

export function isAffirmativeResponse(message: string): boolean {
  const text = message.toLowerCase().trim();
  const affirmatives = [
    "yes",
    "sure",
    "ok",
    "okay",
    "yep",
    "yeah",
    "yea",
    "yup",
    "do it",
    "go",
    "go ahead",
    "proceed",
    "continue",
    "next",
    "walk me through",
    "walk me through it",
    "walk me through them",
    "walk me through them one by one",
    "walk through them",
    "take me through",
    "guide me",
    "run me through",
    "one by one",
    "let's do it",
    "let's go",
    "make it so",
    "confirm",
    "confirmed",
    "approved",
    "approve",
    "sounds good",
    "absolutely",
    "correct",
    "that's right",
    "right",
    "start",
    "begin",
    "execute",
    "run it",
    "save it",
    "submit",
    "submit it",
    "send it",
    "i'm ready",
    "ready",
    "perfect",
    "great",
    "good",
    "looks good",
    "looks right",
    "do that",
    "yes please",
    "please do",
    "definitely",
    "of course",
    "please",
  ];
  // Exact match or starts/ends with the phrase
  return affirmatives.some(
    (a) =>
      text === a ||
      text.startsWith(`${a} `) ||
      text.endsWith(` ${a}`) ||
      text.startsWith(`${a},`) ||
      text === `${a}.`,
  );
}

export function isNegativeResponse(message: string): boolean {
  const text = message.toLowerCase().trim();
  const negatives = [
    "no",
    "nope",
    "nah",
    "cancel",
    "stop",
    "abort",
    "quit",
    "never mind",
    "nevermind",
    "don't",
    "skip",
    "not now",
    "not yet",
    "wait",
    "hold on",
    "actually no",
    "forget it",
    "change",
    "wrong",
    "different",
  ];
  return negatives.some(
    (n) =>
      text === n ||
      text.startsWith(`${n} `) ||
      text.endsWith(` ${n}`) ||
      text.startsWith(`${n},`),
  );
}

// ── Context-aware chips builder ───────────────────────────────────────────────

function buildContextChips(
  userRole: UserRole,
  taskType: string | undefined,
  pendingApprovals: number,
  draftExpenses: number,
  daysSinceTimeEntry: number,
): ActionSuggestion[] {
  if (taskType === "time_entry") {
    return [
      { label: "Submit week for approval" },
      { label: "Add another entry" },
      { label: "What needs my attention?" },
    ];
  }
  if (taskType === "expense" || taskType === "expense_walk") {
    return [
      { label: "Submit for approval" },
      { label: "Add another expense" },
      { label: "View my expenses", href: "/expenses" },
    ];
  }
  if (taskType === "pto_request") {
    return [
      { label: "Check my PTO balance" },
      { label: "View upcoming PTO" },
      { label: "Log time for today" },
    ];
  }
  if (taskType === "pto_approve" || taskType === "approval_walk") {
    return [
      { label: "What needs attention?" },
      { label: "Show project health" },
      { label: "Team capacity", href: "/resources" },
    ];
  }
  if (taskType === "resource_assignment_walk") {
    return [
      { label: "Assign someone else" },
      { label: "Show resource conflicts" },
      { label: "Resource Planning", href: "/resources" },
    ];
  }
  if (taskType === "project_creation_walk") {
    return [
      { label: "Assign team members" },
      { label: "Log time to this project" },
      { label: "View Projects", href: "/projects" },
    ];
  }
  if (taskType === "scenario") {
    return [
      { label: "Run the analysis now" },
      { label: "Create another scenario" },
      { label: "Open Scenario Builder", href: "/scenario" },
    ];
  }
  // Default context-aware chips by role
  const chips: ActionSuggestion[] = [];
  if (daysSinceTimeEntry >= 1) chips.push({ label: "Log time for today" });
  if (pendingApprovals > 0)
    chips.push({ label: "Walk me through my pending approvals" });
  if (draftExpenses > 0) chips.push({ label: "Help me submit an expense" });
  if (["admin", "principal", "project_manager"].includes(userRole))
    chips.push({ label: "Show project health" });
  chips.push({ label: "What needs my attention?" });
  return chips.slice(0, 4);
}

// ── Step-collection helpers for guided walks ─────────────────────────────────

function continueTimeEntryWalk(
  msg: string,
  ctx: TaskWalkContext,
  projects: ReturnType<typeof useProjectsStore>["data"],
  storeSnapshot?: Parameters<typeof captureState>[2],
): ResponsePayload {
  const d = ctx.data;
  const step = d.awaitingStep as string;
  const activeProjects = projects.filter((p) => p.status === "active");

  if (step === "project") {
    // Try to match input to a project name
    const matched = activeProjects.find(
      (p) =>
        p.name.toLowerCase().includes(msg) ||
        msg.includes(p.name.toLowerCase().split(" ")[0]),
    );
    const projId = matched?.id ?? "";
    const projName = matched?.name ?? msg.trim();
    return {
      text: `Got it — **${projName}**. How many hours did you work?`,
      taskContext: {
        ...ctx,
        data: {
          ...d,
          projectName: projName,
          projectId: projId,
          awaitingStep: "hours",
        },
      },
      actions: ["0.5", "1", "1.5", "2", "2.5", "3", "4", "6", "8"].map((h) => ({
        label: `${h}h`,
      })),
    };
  }

  if (step === "hours") {
    const hours = Number.parseFloat(msg.replace(/[^0-9.]/g, "")) || 0;
    if (!hours) {
      return {
        text: "How many hours? Please enter a number (e.g. 2, 1.5, 3).",
        taskContext: ctx,
        actions: ["1", "2", "3", "4", "8"].map((h) => ({ label: `${h}h` })),
      };
    }
    return {
      text: `${hours}h ✓ — Was this billable or non-billable?`,
      taskContext: {
        ...ctx,
        data: { ...d, hours, awaitingStep: "billable" },
      },
      actions: [{ label: "Billable" }, { label: "Non-billable" }],
    };
  }

  if (step === "billable") {
    const billable = !/non/i.test(msg);
    const today = new Date().toISOString().split("T")[0];
    return {
      text: `${billable ? "Billable" : "Non-billable"} ✓ — What date was this? (Today is ${today})`,
      taskContext: {
        ...ctx,
        data: {
          ...d,
          billable: billable ? "Billable" : "Non-billable",
          awaitingStep: "date",
        },
      },
      actions: [{ label: "Today" }, { label: "Yesterday" }],
    };
  }

  if (step === "date") {
    const today = new Date().toISOString().split("T")[0];
    let date = today;
    if (/yesterday/i.test(msg)) {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      date = y.toISOString().split("T")[0];
    } else if (/\d{4}-\d{2}-\d{2}/.test(msg)) {
      const match = msg.match(/\d{4}-\d{2}-\d{2}/);
      if (match) date = match[0];
    } else if (/today/i.test(msg)) {
      date = today;
    }
    return {
      text: `${date} ✓ — What did you work on? (Required note for this time entry)`,
      taskContext: {
        ...ctx,
        data: { ...d, date, awaitingStep: "notes" },
      },
    };
  }

  if (step === "notes") {
    if (!msg.trim()) {
      return {
        text: 'A note is required — what did you work on? (e.g. "Client call", "Design review", "Code review")',
        taskContext: {
          ...ctx,
          awaitingConfirmation: true,
          data: { ...d, awaitingStep: "notes" },
        },
      };
    }
    const notes = msg.trim();
    const newData = { ...d, notes, awaitingStep: undefined };
    const approvalKey = `te-${Date.now()}`;

    // Build state diff for visual preview
    let diff: StateDiff | undefined;
    if (storeSnapshot) {
      try {
        const beforeState = captureState("time_entry", null, storeSnapshot);
        const afterState = simulateWorkflow(
          "time_entry",
          {
            projectName: String(d.projectName ?? ""),
            projectId: String(d.projectId ?? ""),
            hours: String(d.hours ?? "0"),
            date: String(d.date ?? new Date().toISOString().split("T")[0]),
            billable: String(d.billable ?? "Billable"),
            activity: String(d.activity ?? "General"),
            notes,
          },
          beforeState,
          storeSnapshot,
        );
        diff = computeDiff(null, afterState);
      } catch {
        // diff remains undefined — fall back to ApprovalGate
      }
    }

    return {
      text: "Here's exactly what will be created:",
      taskContext: {
        ...ctx,
        data: newData,
        awaitingConfirmation: true,
        pendingQuestion: undefined,
      },
      approvalPayload: diff
        ? undefined
        : {
            title: "Log Time Entry",
            summary: `${d.hours}h on ${d.projectName} for ${d.date} — "${notes}"`,
            impactPreview:
              "Will be saved as a draft. Submit your week to send for PM approval.",
            reversibility: "safe",
            actionLabel: "Make It So",
            cancelLabel: "Cancel",
            steps: [
              {
                stepNumber: 1,
                description: "Create time entry",
                isCompleted: false,
                isCurrent: true,
                isWriteStep: true,
                status: "current",
              },
            ],
            isMultiStepPlan: false,
            currentStep: 1,
            totalSteps: 1,
          },
      approvalKey,
      diffCard: diff ? { diff, approvalKey, title: "Time Entry" } : undefined,
    };
  }

  // Fallback: restart from project selection
  return {
    text: "Which project was this for?",
    taskContext: {
      ...ctx,
      data: { awaitingStep: "project" },
    },
    actions: activeProjects.slice(0, 6).map((p) => ({ label: p.name })),
  };
}

function continuePTORequestWalk(
  msg: string,
  ctx: TaskWalkContext,
): ResponsePayload {
  const d = ctx.data;
  const step = d.awaitingStep as string;

  if (step === "type") {
    const typeMap: Record<string, string> = {
      vacation: "Vacation",
      sick: "SickLeave",
      sickleave: "SickLeave",
      personal: "PersonalDay",
      personalday: "PersonalDay",
      bereavement: "Other",
      other: "Other",
    };
    const normalized = msg.toLowerCase().replace(/\s+/g, "");
    const ptoType =
      typeMap[normalized] ?? (msg.length > 2 ? "Vacation" : "Vacation");
    return {
      text: `${ptoType.replace(/([A-Z])/g, " $1").trim()} ✓ — What's the start date? (YYYY-MM-DD or "next Monday")`,
      taskContext: {
        ...ctx,
        data: { ...d, ptoType, awaitingStep: "startDate" },
      },
    };
  }

  if (step === "startDate") {
    const dateMatch = msg.match(/\d{4}-\d{2}-\d{2}/);
    const startDate = dateMatch ? dateMatch[0] : msg.trim();
    return {
      text: `Start: ${startDate} ✓ — What's the end date? (Same date if it's one day)`,
      taskContext: {
        ...ctx,
        data: { ...d, startDate, awaitingStep: "endDate" },
      },
      actions: [{ label: startDate }],
    };
  }

  if (step === "endDate") {
    const dateMatch = msg.match(/\d{4}-\d{2}-\d{2}/);
    const endDate = dateMatch ? dateMatch[0] : msg.trim();
    return {
      text: `End: ${endDate} ✓ — Any notes for your manager? (Optional — press Enter to skip)`,
      taskContext: {
        ...ctx,
        data: { ...d, endDate, awaitingStep: "notes" },
      },
      actions: [{ label: "No notes needed" }],
    };
  }

  if (step === "notes") {
    const notes = /no notes|skip|none/i.test(msg) ? "" : msg.trim();
    const startDate = String(d.startDate ?? "");
    const endDate = String(d.endDate ?? d.startDate ?? "");
    const ptoType = String(d.ptoType ?? "Vacation");
    const ptoTypeLabel = ptoType
      .replace("SickLeave", "Sick Leave")
      .replace("PersonalDay", "Personal Day");

    // Calculate business days
    let businessDays = 1;
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      let current = new Date(start);
      businessDays = 0;
      while (current <= end) {
        const day = current.getDay();
        if (day !== 0 && day !== 6) businessDays++;
        current.setDate(current.getDate() + 1);
      }
    } catch {
      businessDays = 1;
    }

    const approvalKey = `pto-${Date.now()}`;

    // Build StateDiff card (same pattern as time logging)
    const afterDisplay: Record<string, string> = {
      Type: ptoTypeLabel,
      "Start Date": startDate,
      "End Date": endDate,
      Duration: `${businessDays} business day${businessDays !== 1 ? "s" : ""}`,
    };
    if (notes) afterDisplay.Notes = notes;

    const diff = {
      before: null,
      after: {
        entityType: "ptoRequest",
        entityId: approvalKey,
        snapshot: {
          type: ptoType,
          startDate,
          endDate,
          notes: notes ?? "",
        } as Record<string, unknown>,
        timestamp: Date.now(),
      },
      beforeDisplay: {} as Record<string, string>,
      afterDisplay,
      changedFields: [] as string[],
      addedFields: Object.keys(afterDisplay),
      warnings: [] as string[],
      impactSummary:
        "PTO request routes to your manager for approval. Expected response within 1–2 business days.",
    };

    return {
      text: "Here's exactly what will be submitted:",
      taskContext: {
        ...ctx,
        data: { ...d, notes, awaitingStep: undefined },
        awaitingConfirmation: true,
        pendingQuestion: undefined,
      },
      diffCard: {
        diff: diff as import("@/utils/stateDiffEngine").StateDiff,
        approvalKey,
        title: "PTO Request",
      },
      approvalKey,
    };
  }

  // Fallback
  return {
    text: "What type of time off? (Vacation, Sick, Personal, Other)",
    taskContext: { ...ctx, data: { awaitingStep: "type" } },
    actions: ["Vacation", "Sick", "Personal", "Other"].map((t) => ({
      label: t,
    })),
  };
}

// ── Response builder ──────────────────────────────────────────────────────────

// ── Expense Walk (inline, step-by-step) ──────────────────────────────────────

function continueExpenseWalk(
  msg: string,
  ctx: TaskWalkContext,
  projects: ReturnType<typeof useProjectsStore>["data"],
): ResponsePayload {
  const d = ctx.data;
  const step = d.awaitingStep as string;
  const activeProjects = projects.filter((p) => p.status === "active");

  if (step === "category") {
    const categories = [
      "Travel",
      "Meals & Entertainment",
      "Office Supplies",
      "Software & Tools",
      "Professional Services",
      "Training",
      "Lodging",
      "Other",
    ];
    // Find closest matching category from input (exact or partial match)
    const matched =
      categories.find(
        (c) =>
          c.toLowerCase() === msg.toLowerCase() ||
          msg.toLowerCase().includes(c.toLowerCase().split(" ")[0]) ||
          c.toLowerCase().includes(msg.toLowerCase().split(" ")[0]),
      ) ?? msg.trim();
    return {
      text: `${matched} ✓ — What's the total amount? (Enter a number like 47.50)`,
      taskContext: {
        ...ctx,
        data: { ...d, category: matched, awaitingStep: "amount" },
      },
      actions: [],
    };
  }

  if (step === "amount") {
    const amount = Number.parseFloat(msg.replace(/[$,\s]/g, "")) || 0;
    if (!amount || amount <= 0) {
      return {
        text: "Please enter a valid amount (e.g. 47.50 or $120).",
        taskContext: ctx,
      };
    }
    const today = new Date().toISOString().split("T")[0];
    return {
      text: `$${amount.toFixed(2)} ✓ — What date was this expense? (Today is ${today})`,
      taskContext: { ...ctx, data: { ...d, amount, awaitingStep: "date" } },
      actions: [{ label: "Today" }],
    };
  }

  if (step === "date") {
    const today = new Date().toISOString().split("T")[0];
    let date = today;
    if (/today/i.test(msg)) date = today;
    else if (/\d{4}-\d{2}-\d{2}/.test(msg)) {
      const match = msg.match(/\d{4}-\d{2}-\d{2}/);
      if (match) date = match[0];
    }
    return {
      text: `${date} ✓ — What was this expense for? (Required description)`,
      taskContext: {
        ...ctx,
        data: { ...d, date, awaitingStep: "description" },
      },
    };
  }

  if (step === "description") {
    const description = msg.trim();
    if (!description) {
      return {
        text: "Please provide a brief description (e.g. 'Client lunch', 'Flight to NYC').",
        taskContext: ctx,
      };
    }
    return {
      text: `"${description}" ✓ — Which project should this be charged to? (Or say "no project" to skip)`,
      taskContext: {
        ...ctx,
        data: { ...d, description, awaitingStep: "project" },
      },
      actions: [
        { label: "No project" },
        ...activeProjects.slice(0, 6).map((p) => ({ label: p.name })),
      ],
    };
  }

  if (step === "project") {
    const isNoProject = /^no\s*project$/i.test(msg.trim());
    const matched = isNoProject
      ? null
      : activeProjects.find(
          (p) =>
            p.name.toLowerCase().includes(msg.toLowerCase().split(" ")[0]) ||
            msg.toLowerCase().includes(p.name.toLowerCase().split(" ")[0]),
        );
    const projectName = isNoProject ? undefined : (matched?.name ?? msg.trim());
    const projectId = matched?.id;
    const amount = d.amount as number;
    const category = d.category as string;
    const description = d.description as string;
    const date = d.date as string;
    return {
      text: `Here's your expense:\n\n🧾 **${description}**\n💰 $${amount?.toFixed(2)} — ${category}\n📅 ${date}${projectName ? `\n📁 ${projectName}` : ""}\n\nReady to submit this for approval?`,
      taskContext: {
        ...ctx,
        data: { ...d, projectName, projectId, awaitingStep: undefined },
        awaitingConfirmation: true,
        taskType: "expense_walk",
      },
      approvalPayload: {
        title: "Submit Expense",
        summary: `$${amount?.toFixed(2)} — ${description}${projectName ? ` / ${projectName}` : ""}`,
        impactPreview:
          "Will be saved as Draft and routed to your manager for approval.",
        reversibility: "safe",
        actionLabel: "Make It So",
        cancelLabel: "Cancel",
        steps: [
          {
            stepNumber: 1,
            description: "Create expense record",
            isCompleted: false,
            isCurrent: true,
            isWriteStep: true,
            status: "current",
          },
        ],
        isMultiStepPlan: false,
        currentStep: 1,
        totalSteps: 1,
      },
      approvalKey: `exp-walk-${Date.now()}`,
    };
  }

  return {
    text: "What category is this expense? (Travel, Meals, Software, Equipment, Lodging, Other)",
    taskContext: { ...ctx, data: { awaitingStep: "category" } },
    actions: [
      "Travel",
      "Meals",
      "Software",
      "Equipment",
      "Lodging",
      "Other",
    ].map((c) => ({ label: c })),
  };
}

// ── Resource Assignment Walk (inline) ─────────────────────────────────────────

function continueResourceAssignmentWalk(
  msg: string,
  ctx: TaskWalkContext,
  projects: ReturnType<typeof useProjectsStore>["data"],
  employees: ReturnType<typeof useEmployeesStore>["data"],
): ResponsePayload {
  const d = ctx.data;
  const step = d.awaitingStep as string;
  const activeProjects = projects.filter((p) => p.status === "active");

  if (step === "employee") {
    const matched = employees.find(
      (e) =>
        e.name.toLowerCase().includes(msg.toLowerCase().split(" ")[0]) ||
        msg.toLowerCase().includes(e.name.toLowerCase().split(" ")[0]),
    );
    if (!matched) {
      return {
        text: `I couldn't find "${msg}" in your team. Who did you mean?`,
        taskContext: ctx,
        actions: employees.slice(0, 8).map((e) => ({ label: e.name })),
      };
    }
    return {
      text: `${matched.name} ✓ — Which project are we assigning them to?`,
      taskContext: {
        ...ctx,
        data: {
          ...d,
          employeeId: matched.id,
          employeeName: matched.name,
          employeeRole: matched.role,
          awaitingStep: "project",
        },
      },
      actions: activeProjects.slice(0, 6).map((p) => ({ label: p.name })),
    };
  }

  if (step === "project") {
    const matched = activeProjects.find(
      (p) =>
        p.name.toLowerCase().includes(msg.toLowerCase().split(" ")[0]) ||
        msg.toLowerCase().includes(p.name.toLowerCase().split(" ")[0]),
    );
    const projectName = matched?.name ?? msg.trim();
    const projectId = matched?.id ?? "";
    return {
      text: `${projectName} ✓ — How many hours per week?`,
      taskContext: {
        ...ctx,
        data: { ...d, projectId, projectName, awaitingStep: "hours" },
      },
      actions: ["10", "20", "30", "40"].map((h) => ({ label: `${h}h/week` })),
    };
  }

  if (step === "hours") {
    const hours = Number.parseInt(msg.replace(/[^0-9]/g, "")) || 20;
    return {
      text: `${hours}h/week ✓ — What's the start date? (YYYY-MM-DD or "today")`,
      taskContext: {
        ...ctx,
        data: { ...d, hoursPerWeek: hours, awaitingStep: "startDate" },
      },
      actions: [{ label: "Today" }],
    };
  }

  if (step === "startDate") {
    const today = new Date().toISOString().split("T")[0];
    const dateMatch = msg.match(/\d{4}-\d{2}-\d{2}/);
    const startDate = /today/i.test(msg)
      ? today
      : dateMatch
        ? dateMatch[0]
        : today;
    return {
      text: `Starting ${startDate} ✓ — What's the end date? (Optional — say "open ended" to skip)`,
      taskContext: {
        ...ctx,
        data: { ...d, startDate, awaitingStep: "endDate" },
      },
      actions: [{ label: "Open ended" }],
    };
  }

  if (step === "endDate") {
    const dateMatch = msg.match(/\d{4}-\d{2}-\d{2}/);
    const endDate = /open|skip|none|no end/i.test(msg)
      ? undefined
      : dateMatch
        ? dateMatch[0]
        : undefined;
    const employeeName = d.employeeName as string;
    const projectName = d.projectName as string;
    const hoursPerWeek = d.hoursPerWeek as number;
    const startDate = d.startDate as string;
    return {
      text: `Here's the assignment:\n\n👤 **${employeeName}** → **${projectName}**\n⏰ ${hoursPerWeek} hours/week\n📅 From ${startDate}${endDate ? ` to ${endDate}` : " (open-ended)"}\n\nConfirm this assignment?`,
      taskContext: {
        ...ctx,
        data: { ...d, endDate, awaitingStep: undefined },
        awaitingConfirmation: true,
        taskType: "resource_assignment_walk",
      },
      approvalPayload: {
        title: "Assign Team Member",
        summary: `${employeeName} to ${projectName} — ${hoursPerWeek}h/week`,
        impactPreview:
          "Allocation record will be created. Resource Planning view will update immediately.",
        reversibility: "significant",
        actionLabel: "Make It So",
        cancelLabel: "Cancel",
        steps: [
          {
            stepNumber: 1,
            description: "Create allocation record",
            isCompleted: false,
            isCurrent: true,
            isWriteStep: true,
            status: "current",
          },
        ],
        isMultiStepPlan: false,
        currentStep: 1,
        totalSteps: 1,
      },
      approvalKey: `assign-${Date.now()}`,
    };
  }

  return {
    text: "Which team member would you like to assign?",
    taskContext: { ...ctx, data: { awaitingStep: "employee" } },
    actions: employees.slice(0, 8).map((e) => ({ label: e.name })),
  };
}

// ── Project Creation Walk (inline) ────────────────────────────────────────────

function continueProjectCreationWalk(
  msg: string,
  ctx: TaskWalkContext,
  employees: ReturnType<typeof useEmployeesStore>["data"],
): ResponsePayload {
  const d = ctx.data;
  const step = d.awaitingStep as string;
  const projectTypes = [
    "AEC — Building Design",
    "AEC — Infrastructure",
    "Consulting Engagement",
    "Pharma / Biotech Study",
    "Legal Matter",
    "Marketing Campaign",
    "Financial Advisory",
    "Other",
  ];

  if (step === "name") {
    const name = msg.trim();
    if (!name)
      return { text: "Please enter the project name.", taskContext: ctx };
    return {
      text: `"${name}" ✓ — Who is the client?`,
      taskContext: {
        ...ctx,
        data: { ...d, projectName: name, awaitingStep: "client" },
      },
    };
  }

  if (step === "client") {
    return {
      text: `Client: ${msg.trim()} ✓ — What type of project is this?`,
      taskContext: {
        ...ctx,
        data: { ...d, clientName: msg.trim(), awaitingStep: "type" },
      },
      actions: projectTypes.map((t) => ({ label: t })),
    };
  }

  if (step === "type") {
    return {
      text: `${msg.trim()} ✓ — What's the total budget? (e.g. 250000)`,
      taskContext: {
        ...ctx,
        data: { ...d, projectType: msg.trim(), awaitingStep: "budget" },
      },
    };
  }

  if (step === "budget") {
    const budget = Number.parseFloat(msg.replace(/[$,\s]/g, "")) || 0;
    return {
      text: `Budget: $${budget.toLocaleString()} ✓ — What's the start date? (YYYY-MM-DD)`,
      taskContext: {
        ...ctx,
        data: { ...d, budget, awaitingStep: "startDate" },
      },
      actions: [{ label: new Date().toISOString().split("T")[0] }],
    };
  }

  if (step === "startDate") {
    const today = new Date().toISOString().split("T")[0];
    const dateMatch = msg.match(/\d{4}-\d{2}-\d{2}/);
    const startDate = /today/i.test(msg)
      ? today
      : dateMatch
        ? dateMatch[0]
        : today;
    return {
      text: `Start: ${startDate} ✓ — What's the end date? (Or "TBD" to set later)`,
      taskContext: {
        ...ctx,
        data: { ...d, startDate, awaitingStep: "endDate" },
      },
      actions: [{ label: "TBD" }],
    };
  }

  if (step === "endDate") {
    const dateMatch = msg.match(/\d{4}-\d{2}-\d{2}/);
    const endDate = /tbd|none|open/i.test(msg)
      ? undefined
      : dateMatch
        ? dateMatch[0]
        : undefined;
    const pms = employees.filter((e) =>
      ["project_manager", "principal", "admin"].includes(e.role),
    );
    return {
      text: `End: ${endDate ?? "TBD"} ✓ — Who is the Project Manager?`,
      taskContext: { ...ctx, data: { ...d, endDate, awaitingStep: "pm" } },
      actions: pms.slice(0, 6).map((e) => ({ label: e.name })),
    };
  }

  if (step === "pm") {
    const pm = employees.find(
      (e) =>
        e.name.toLowerCase().includes(msg.toLowerCase().split(" ")[0]) ||
        msg.toLowerCase().includes(e.name.toLowerCase().split(" ")[0]),
    );
    const pmName = pm?.name ?? msg.trim();
    const pmId = pm?.id ?? "";
    return {
      text: `Here's the project:\n\n📁 **${d.projectName}**\n🏢 Client: ${d.clientName}\n🏷 Type: ${d.projectType}\n💰 Budget: $${(d.budget as number)?.toLocaleString()}\n📅 ${d.startDate}${d.endDate ? ` → ${d.endDate}` : ""}\n👤 PM: ${pmName}\n\nCreate this project?`,
      taskContext: {
        ...ctx,
        data: { ...d, pmId, pmName, awaitingStep: undefined },
        awaitingConfirmation: true,
        taskType: "project_creation_walk",
      },
      approvalPayload: {
        title: "Create Project",
        summary: `"${d.projectName}" — ${d.clientName} — $${(d.budget as number)?.toLocaleString()}`,
        impactPreview:
          "Project will be created as Active. You can immediately assign team members.",
        reversibility: "safe",
        actionLabel: "Make It So",
        cancelLabel: "Cancel",
        steps: [
          {
            stepNumber: 1,
            description: "Create project record",
            isCompleted: false,
            isCurrent: true,
            isWriteStep: true,
            status: "current",
          },
        ],
        isMultiStepPlan: false,
        currentStep: 1,
        totalSteps: 1,
      },
      approvalKey: `proj-${Date.now()}`,
    };
  }

  return {
    text: "What's the project name?",
    taskContext: { ...ctx, data: { awaitingStep: "name" } },
  };
}

function buildCaraResponse(
  message: string,
  userName: string,
  userRole: UserRole,
  userId: string,
  route: string,
  projects: ReturnType<typeof useProjectsStore>["data"],
  employees: ReturnType<typeof useEmployeesStore>["data"],
  allocations: ReturnType<typeof useAllocationsStore>["data"],
  expenses: ReturnType<typeof useExpensesStore>["data"],
  ptoRequests: ReturnType<typeof usePTOStore>["data"],
  timeEntries: ReturnType<typeof useTimeEntriesStore>["data"],
  scenarios: ReturnType<typeof useScenariosStore>["data"],
  bqeMart: ReturnType<typeof useBQEDataMart>["mart"],
  prevTaskContext: TaskWalkContext | null | undefined,
  setActiveWalk: (w: ActiveWalk | null) => void,
  storeSnapshot?: Parameters<typeof simulateWorkflow>[3],
): ResponsePayload {
  const msg = message.toLowerCase().trim();
  const _userId = userId;
  const _storeSnap = storeSnapshot;

  // ── Out-of-scope / cancel ────────────────────────────────────────────────
  if (detectOutOfScope(message))
    return { text: getOutOfScopeResponse(message) };
  if (detectCancelIntent(message))
    return {
      text: "No problem — cancelled. Is there anything else I can help you with?",
      actions: [{ label: "What needs attention?" }],
    };

  // ── Cara Constitution: Sensitive data protection ─────────────────────────
  // If someone asks for salary, compensation, or raw financial rates, redirect
  // to aggregated views rather than exposing individual-level private data.
  if (
    /(?:salary|salaries|compensation|payroll|what (?:is|are) (?:everyone'?s?|their|his|her) (?:pay|salary|rate|comp))/i.test(
      message,
    )
  ) {
    return {
      text: "I keep individual compensation data private — that's between each person and HR. I can show you aggregated team capacity, project costs, or utilization rates. Want to see one of those instead?",
      actions: [
        { label: "Show team utilization", href: "/resources" },
        { label: "View project costs", href: "/analytics" },
      ],
    };
  }

  // Cara Constitution: Off-topic / creative requests → warm redirect
  if (
    /(?:write me a|tell me a joke|poem|recipe|weather|news|sports|movie|song|story about)/i.test(
      message,
    )
  ) {
    return {
      text: "I'm focused on helping you manage your firm's work — projects, time, expenses, and your team. Want me to check on your projects, log some time, or walk you through approvals?",
      actions: [
        { label: "What needs attention?" },
        { label: "Log time for today" },
        { label: "Walk me through approvals" },
      ],
    };
  }

  // ── STEP 1: Confirmation context check — MUST come before intent parsing ──
  // This ensures "walk me through them one by one", "yes", "sure", etc. ALL
  // fire the pending action when awaitingConfirmation is true.
  //
  // CRITICAL EXCEPTION: If the message contains explicit NEW INTENT keywords
  // (e.g. "walk me through logging hours", "submit an expense", "request PTO"),
  // we MUST skip the confirmation path and let intent detection handle it.
  // "Walk me through logging hours" is NOT an affirmative to a prior question.
  const hasExplicitNewIntent =
    detectSkillIntent(message) !== null ||
    /(?:log.*hour|log.*time|time.*entry|submit.*expense|request.*pto|request.*time.?off|create.*project|assign.*resource|run.*scenario|create.*scenario|walk.*through.*log|walk.*through.*hour|walk.*through.*time|walk.*through.*expense|walk.*through.*pto|walk.*through.*project|walk.*through.*resource|walk.*through.*scenario|help.*log|help.*submit|how.*log|post.*hour|post.*time)/i.test(
      message,
    );

  if (prevTaskContext?.awaitingConfirmation && !hasExplicitNewIntent) {
    // Special case: awaiting notes input (not a yes/no, but a text reply for notes)
    if (prevTaskContext.data?.awaitingStep === "notes") {
      // Route directly to continueTimeEntryWalk or continueExpenseWalk
      if (prevTaskContext.taskType === "time_entry") {
        return continueTimeEntryWalk(
          msg,
          prevTaskContext,
          projects,
          storeSnapshot,
        );
      }
      if (prevTaskContext.taskType === "expense_walk") {
        return continueExpenseWalk(msg, prevTaskContext, projects);
      }
    }

    const isNeg = isNegativeResponse(message);
    if (isNeg) {
      return {
        text: "No problem — let me know the correct details and I'll update it.",
        actions: [
          { label: "What needs attention?" },
          { label: "Log time for today" },
        ],
      };
    }
    // Check if it's an affirmative OR a contextual phrase like "walk me through them"
    const isAff = isAffirmativeResponse(message);
    const isContextualWalk =
      /^(walk me through|walk through|take me through|guide me|run me through|one by one|go through|let'?s go through)/i.test(
        msg,
      );

    if ((isAff || isContextualWalk) && prevTaskContext.pendingQuestion) {
      return continuePendingQuestion(
        prevTaskContext.pendingQuestion,
        prevTaskContext.data,
        employees,
        expenses,
        ptoRequests,
      );
    }

    if (
      (isAff || isContextualWalk) &&
      prevTaskContext.taskType === "time_entry"
    ) {
      const d = prevTaskContext.data;
      // If notes not yet collected, ask for it now
      if (!d.notes) {
        return {
          text: "Almost there! What did you work on? (This note is required for the time entry.)",
          taskContext: {
            ...prevTaskContext,
            data: { ...d, awaitingStep: "notes" },
          },
          actions: [],
        };
      }
      return {
        text: "Here's what I'll log:",
        approvalPayload: {
          title: "Log Time Entry",
          summary: `${d.hours}h on ${d.projectName} for ${d.date}${d.notes ? ` — "${d.notes}"` : ""}`,
          impactPreview:
            "Will be saved as a draft entry. Submit your week to send for approval.",
          reversibility: "safe",
          actionLabel: "Make It So",
          cancelLabel: "Cancel",
          steps: [
            {
              stepNumber: 1,
              description: "Create time entry",
              isCompleted: false,
              isCurrent: true,
              isWriteStep: true,
              status: "current",
            },
          ],
          isMultiStepPlan: false,
          currentStep: 1,
          totalSteps: 1,
        },
        approvalKey: `te-${Date.now()}`,
        taskContext: prevTaskContext,
      };
    }

    if ((isAff || isContextualWalk) && prevTaskContext.taskType === "expense") {
      const d = prevTaskContext.data;
      return {
        text: "Here's what I'll submit:",
        approvalPayload: {
          title: "Submit Expense",
          summary: `$${d.amount} for ${d.description}${d.projectName ? ` — ${d.projectName}` : ""}`,
          impactPreview:
            "Will be submitted for approval. Your approver will be notified.",
          reversibility: "safe",
          actionLabel: "Make It So",
          cancelLabel: "Cancel",
          steps: [
            {
              stepNumber: 1,
              description: "Submit expense",
              isCompleted: false,
              isCurrent: true,
              isWriteStep: true,
              status: "current",
            },
          ],
          isMultiStepPlan: false,
          currentStep: 1,
          totalSteps: 1,
        },
        approvalKey: `exp-${Date.now()}`,
        taskContext: prevTaskContext,
      };
    }

    if (
      (isAff || isContextualWalk) &&
      prevTaskContext.taskType === "pto_request"
    ) {
      const d = prevTaskContext.data;
      return {
        text: "Here's your PTO request:",
        approvalPayload: {
          title: "Submit PTO Request",
          summary: `${d.ptoType}: ${d.startDate} to ${d.endDate ?? d.startDate}`,
          impactPreview: "Request will be submitted for manager approval.",
          reversibility: "safe",
          actionLabel: "Make It So",
          cancelLabel: "Cancel",
          steps: [
            {
              stepNumber: 1,
              description: "Submit PTO request",
              isCompleted: false,
              isCurrent: true,
              isWriteStep: true,
              status: "current",
            },
          ],
          isMultiStepPlan: false,
          currentStep: 1,
          totalSteps: 1,
        },
        approvalKey: `pto-${Date.now()}`,
        taskContext: prevTaskContext,
      };
    }
  }

  // ── Step collection within active task walks ──────────────────────────────
  // When Cara is mid-walk (collecting steps), route answers to the right step.
  // SKIP if user explicitly wants to start a completely new workflow.
  if (!hasExplicitNewIntent) {
    if (
      prevTaskContext?.taskType === "time_entry" &&
      !prevTaskContext.awaitingConfirmation &&
      prevTaskContext.data?.awaitingStep
    ) {
      return continueTimeEntryWalk(
        msg,
        prevTaskContext,
        projects,
        storeSnapshot,
      );
    }

    if (
      prevTaskContext?.taskType === "pto_request" &&
      !prevTaskContext.awaitingConfirmation &&
      prevTaskContext.data?.awaitingStep
    ) {
      return continuePTORequestWalk(msg, prevTaskContext);
    }

    // Expense walk spine
    if (
      prevTaskContext?.taskType === "expense_walk" &&
      !prevTaskContext.awaitingConfirmation &&
      prevTaskContext.data?.awaitingStep
    ) {
      return continueExpenseWalk(msg, prevTaskContext, projects);
    }
  } // end !hasExplicitNewIntent guard

  // Resource assignment walk spine
  if (
    !hasExplicitNewIntent &&
    prevTaskContext?.taskType === "resource_assignment_walk" &&
    !prevTaskContext.awaitingConfirmation &&
    prevTaskContext.data?.awaitingStep
  ) {
    return continueResourceAssignmentWalk(
      msg,
      prevTaskContext,
      projects,
      employees,
    );
  }

  // Project creation walk spine
  if (
    !hasExplicitNewIntent &&
    prevTaskContext?.taskType === "project_creation_walk" &&
    !prevTaskContext.awaitingConfirmation &&
    prevTaskContext.data?.awaitingStep
  ) {
    return continueProjectCreationWalk(msg, prevTaskContext, employees);
  }

  // ── TaskWalk skill intents ────────────────────────────────────────────────
  const skillIntent = detectSkillIntent(message);
  if (skillIntent === "walk_time_entry") {
    // Inline conversational walk — starts immediately asking for project
    const activeProjects = projects
      .filter((p) => p.status === "active")
      .slice(0, 8);
    return {
      text: "I'll walk you through logging time step by step.\n\nWhich project was this for?",
      taskContext: {
        taskType: "time_entry",
        currentStep: 1,
        totalSteps: 5,
        awaitingConfirmation: false,
        data: { awaitingStep: "project" },
      },
      actions: activeProjects.map((p) => ({ label: p.name })),
    };
  }

  if (skillIntent === "walk_pto") {
    return {
      text: "I'll help you request time off. What type of PTO is this?",
      taskContext: {
        taskType: "pto_request",
        currentStep: 1,
        totalSteps: 4,
        awaitingConfirmation: false,
        data: { awaitingStep: "type" },
      },
      actions: [
        { label: "Vacation" },
        { label: "Sick" },
        { label: "Personal" },
        { label: "Other" },
      ],
    };
  }

  if (skillIntent === "walk_approvals") {
    const canApproveExpenses = [
      "admin",
      "principal",
      "project_manager",
      "finance",
    ].includes(userRole);
    const canApprovePTO = [
      "admin",
      "principal",
      "project_manager",
      "hr_admin",
      "hr",
    ].includes(userRole);
    const canApprove = canApproveExpenses || canApprovePTO;
    if (!canApprove)
      return {
        text: "Approval permissions are for Project Managers, Principals, Admins, Finance (expenses), and HR Admins (PTO).",
      };
    const pendingExp = canApproveExpenses
      ? expenses.filter(
          (e) => e.status === "Submitted" || e.status === "ManagerApproved",
        )
      : [];
    const pendingPTOItems = canApprovePTO
      ? ptoRequests.filter((r) => r.status === "Submitted")
      : [];
    if (pendingExp.length === 0 && pendingPTOItems.length === 0)
      return {
        text: "Your approval queue is clear — nothing waiting right now! 🎉",
        actions: [{ label: "Dashboard", href: "/dashboard" }],
      };
    const approvalItems = [
      ...pendingExp.slice(0, 5).map((e) => {
        const emp = employees.find((em) => em.id === e.employeeId);
        return {
          id: e.id,
          type: "expense" as const,
          label: `**${emp?.name ?? e.employeeName ?? "team member"}** — Expense $${(e.amount ?? 0).toLocaleString()} for ${e.description ?? "expense"}`,
          employeeName: emp?.name ?? e.employeeName ?? "Employee",
          employeeEmail: emp?.email ?? `${e.employeeId}@firm.com`,
          employeeId: e.employeeId,
        };
      }),
      ...pendingPTOItems.slice(0, 3).map((r) => {
        const emp = employees.find((em) => em.id === r.employeeId);
        return {
          id: r.id,
          type: "pto" as const,
          label: `**${emp?.name ?? r.employeeName ?? "team member"}** — PTO ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`,
          employeeName: emp?.name ?? r.employeeName ?? "Employee",
          employeeEmail: emp?.email ?? `${r.employeeId}@firm.com`,
          employeeId: r.employeeId,
        };
      }),
    ];
    const firstItem = approvalItems[0];
    return {
      text: `Let's go through them. First up (1 of ${approvalItems.length}):\n\n${firstItem?.label ?? ""}\n\n**Approve**, **decline**, or **skip**?`,
      actions: [
        { label: "Approve" },
        { label: "Decline" },
        { label: "Skip for now" },
      ],
      taskContext: {
        taskType: "approval_walk",
        currentStep: 1,
        totalSteps: approvalItems.length,
        data: {
          approvalItems,
          currentIndex: 0,
          approved: 0,
          declined: 0,
          skipped: 0,
        },
        awaitingConfirmation: false,
      },
    };
  }

  if (skillIntent) {
    // Inline walks — handled directly in conversation, no panel
    if (skillIntent === "walk_expense") {
      const expCategories = [
        "Travel",
        "Meals & Entertainment",
        "Office Supplies",
        "Software & Tools",
        "Professional Services",
        "Training",
        "Lodging",
        "Other",
      ];
      return {
        text: "Let's get your expense submitted. What category does this fall under?",
        taskContext: {
          taskType: "expense_walk",
          currentStep: 1,
          totalSteps: 5,
          awaitingConfirmation: false,
          data: { awaitingStep: "category" },
        },
        actions: expCategories.map((c) => ({ label: c })),
      };
    }

    if (skillIntent === "walk_resource") {
      return {
        text: "I'll help you assign a team member. Who would you like to assign?",
        taskContext: {
          taskType: "resource_assignment_walk",
          currentStep: 1,
          totalSteps: 5,
          awaitingConfirmation: false,
          data: { awaitingStep: "employee" },
        },
        actions: employees.slice(0, 8).map((e) => ({ label: e.name })),
      };
    }

    if (skillIntent === "walk_project") {
      return {
        text: "I'll help you create a new project. What's the project name?",
        taskContext: {
          taskType: "project_creation_walk",
          currentStep: 1,
          totalSteps: 6,
          awaitingConfirmation: false,
          data: { awaitingStep: "name" },
        },
      };
    }

    if (skillIntent === "team_overview") {
      const activeEmps = employees;
      const roleBreakdown = activeEmps.reduce<Record<string, number>>(
        (acc, e) => {
          const r = e.role ?? "Other";
          acc[r] = (acc[r] ?? 0) + 1;
          return acc;
        },
        {},
      );
      const roleLines = Object.entries(roleBreakdown)
        .map(([r, count]) => `• ${r}: ${count}`)
        .join("\n");
      const assignedToProjects = new Set(allocations.map((a) => a.userId)).size;
      const avgCapacity =
        activeEmps.length > 0
          ? Math.round(
              activeEmps.reduce((sum, e) => sum + (e.weeklyHours ?? 40), 0) /
                activeEmps.length,
            )
          : 40;
      const activeProjectCount = projects.filter(
        (p) => p.status === "active",
      ).length;
      return {
        text: `**Team Overview** — ${activeEmps.length} team member${activeEmps.length !== 1 ? "s" : ""}\n\n**Roles:**\n${roleLines || "• No role data yet"}\n\n**Assignments:** ${assignedToProjects} of ${activeEmps.length} members assigned to active projects (${activeProjectCount} active)\n\n**Avg weekly capacity:** ${avgCapacity}h`,
        actions: [{ label: "View Team", href: "/team" }],
      };
    }

    if (skillIntent === "walk_firm_health") {
      // Route to the firm health response inline below
    }

    if (skillIntent === "walk_schedule") {
      // Route to the schedule response inline below
    }

    const caraCtx: CaraContext = {
      userName,
      userRole,
      route,
      projects,
      employees,
      allocations,
      expenses: expenses as CaraContext["expenses"],
      timeEntries: timeEntries as CaraContext["timeEntries"],
      scenarios,
      bqeMart: bqeMart ?? null,
      bqeScenarios: [],
    };

    let walk: TaskWalk | null = null;
    if (skillIntent === "walk_scenario" || skillIntent === "create_scenario")
      walk = walkScenarioCreationFlow(caraCtx);

    if (walk) {
      setActiveWalk({ walk, answers: {} });
      return {
        text: "I'll walk you through this step by step. Use the guided panel below to answer each question — I'll complete everything for you when we're done.",
        taskContext: {
          taskType: "generic",
          currentStep: 1,
          totalSteps: walk.totalSteps,
          data: { walkMode: true },
        },
      };
    }
  }

  // ── Pure affirmative with no context ────────────────────────────────────
  if (
    /^(?:yes|yep|yup|sure|ok|okay|go ahead|do it|confirmed?|ready|proceed|sounds good|great|perfect|let's do it|let's go)\.?$/i.test(
      msg.trim(),
    ) &&
    !prevTaskContext
  ) {
    return {
      text: "Go ahead with what? Tell me what you'd like to do — or tap one of the function pills and I'll get started right away.",
    };
  }

  // ── Approval walk state machine ──────────────────────────────────────────
  // NOTE: For approve/decline actions this should NOT be reached — the fast path
  // in handleSendMessage handles those via direct backend calls. This section
  // handles SKIP (no backend call) and the "re-ask" fallback.
  if (prevTaskContext?.taskType === "approval_walk") {
    const d = prevTaskContext.data as {
      approvalItems?: Array<{
        id: string;
        type: "expense" | "pto";
        label: string;
        employeeName?: string;
        employeeEmail?: string;
        employeeId?: string;
      }>;
      currentIndex?: number;
      approved?: number;
      declined?: number;
      skipped?: number;
    };
    const items = d.approvalItems ?? [];
    const currentIndex = d.currentIndex ?? 0;
    const approved = d.approved ?? 0;
    const declined = d.declined ?? 0;
    const skipped = d.skipped ?? 0;
    const currentItem = items[currentIndex];
    const isLast = currentIndex >= items.length - 1;
    const isApprove =
      /^(approve|yes|ok|good|looks good|go ahead|approve it|do it)\b/i.test(
        msg,
      );
    const isDecline = /^(decline|no|reject|deny)\b/i.test(msg);
    const isSkip = /^(skip|later|not now|next)\b/i.test(msg);

    // Approve/Decline: tell user we're processing — actual execution is in handleSendMessage fast path.
    // If we reach here, return a processing message rather than another approval gate.
    if ((isApprove || isDecline) && currentItem) {
      // This path should NOT normally be reached (fast path handles it).
      // Return a safe processing message — the fast path has already or will execute.
      return {
        text: `Processing **${currentItem.label}**… Please wait.`,
        taskContext: prevTaskContext as TaskWalkContext,
      };
    }

    if (isSkip && currentItem) {
      // Skip: just advance without backend call
      const na = approved;
      const nd = declined;
      const ns = skipped + 1;
      if (isLast) {
        return {
          text: `Skipped! All ${na + nd + ns} items reviewed.\n\n✅ Approved: ${na}  ❌ Declined: ${nd}  ⏭ Skipped: ${ns}`,
          actions: [
            { label: "View Expenses", href: "/expenses" },
            { label: "View PTO", href: "/pto" },
          ],
        };
      }
      const next = items[currentIndex + 1];
      return {
        text: `Skipped! Next (${currentIndex + 2} of ${items.length}):\n\n${next?.label ?? ""}\n\n**Approve**, **decline**, or **skip**?`,
        actions: [
          { label: "Approve" },
          { label: "Decline" },
          { label: "Skip for now" },
        ],
        taskContext: {
          taskType: "approval_walk",
          currentStep: currentIndex + 2,
          totalSteps: items.length,
          data: {
            ...d,
            currentIndex: currentIndex + 1,
            approved: na,
            declined: nd,
            skipped: ns,
          },
          awaitingConfirmation: false,
        },
      };
    }
    if (currentItem) {
      return {
        text: `We're reviewing: ${currentItem.label}\n\nSay **approve**, **decline**, or **skip**.`,
        actions: [
          { label: "Approve" },
          { label: "Decline" },
          { label: "Skip for now" },
        ],
        taskContext: prevTaskContext as TaskWalkContext,
      };
    }
  }

  // ── "Who hasn't logged time?" — team query, NOT a time-logging flow ────────
  // MUST come before walk_time_entry matching to prevent incorrect routing.
  if (
    /who\s+hasn.?t\s+logged|who.?s\s+missing\s+time|missing.*time.*entries|team.*time.*status|haven.?t\s+(?:submitted|logged)\s+time|time\s+sheet\s+status/i.test(
      msg,
    )
  ) {
    const now = new Date();
    const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dayOfWeek - 1));
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    const usersWithTime = new Set(
      timeEntries
        .filter((te) => {
          const d = new Date(te.date);
          return d >= monday && d <= sunday;
        })
        .map((te) => te.userId),
    );
    const missing = employees.filter((e) => !usersWithTime.has(e.id));

    if (missing.length === 0) {
      return {
        text: `Great news — all ${employees.length} team members have logged time this week! Everyone is current.`,
        actions: [{ label: "View Time Entries", href: "/time-entry" }],
      };
    }

    const names = missing
      .slice(0, 6)
      .map((e) => `• **${e.name}**`)
      .join("\n");
    const extra =
      missing.length > 6 ? `\n_...and ${missing.length - 6} more_` : "";
    return {
      text: `**${missing.length} team member${missing.length > 1 ? "s haven't" : " hasn't"} logged time this week:**\n\n${names}${extra}\n\nWant me to help you follow up with them, or pull their project assignments?`,
      actions: [
        { label: "View Time Entry", href: "/time-entry" },
        { label: "Team", href: "/team" },
      ],
    };
  }

  // ── Natural language time entry ──────────────────────────────────────────
  const parsedTime = parseTimeEntryCommand(message, projects);
  if (parsedTime) {
    return {
      text: `${parsedTime.confirmMessage}\n\n${parsedTime.confidence === "low" ? "⚠️ Couldn't match project exactly. " : ""}Say "yes" to confirm or "cancel" to start over.`,
      taskContext: {
        taskType: "time_entry",
        currentStep: 1,
        totalSteps: 1,
        awaitingConfirmation: true,
        data: {
          hours: parsedTime.hours,
          date: parsedTime.date,
          projectName: parsedTime.projectName,
          projectId: parsedTime.projectId,
          activity: parsedTime.activity,
        },
      },
    };
  }

  // ── Natural language expense ─────────────────────────────────────────────
  const parsedExpense = parseExpenseCommand(message, projects);
  if (parsedExpense) {
    return {
      text: `${parsedExpense.confirmMessage}\n\n${parsedExpense.confidence === "low" ? "⚠️ No project matched. " : ""}Say "yes" to confirm.`,
      taskContext: {
        taskType: "expense",
        currentStep: 1,
        totalSteps: 1,
        awaitingConfirmation: true,
        data: {
          amount: parsedExpense.amount,
          description: parsedExpense.description,
          projectName: parsedExpense.projectName,
          projectId: parsedExpense.projectId,
          category: parsedExpense.category,
        },
      },
    };
  }

  // ── Walk me through time entry ───────────────────────────────────────────
  if (
    /walk.*through.*time|guide.*time|help.*log.*time|log.*time.*today|log.*hours|walk.*through.*log|how.*log.*hours|enter.*time/i.test(
      msg,
    )
  ) {
    const projList = projects
      .filter((p) => p.status === "active")
      .slice(0, 8)
      .map((p) => p.name);
    return {
      text: `I'll walk you through logging time step by step.\n\nWhich project was this for?`,
      taskContext: {
        taskType: "time_entry",
        currentStep: 1,
        totalSteps: 5,
        awaitingConfirmation: false,
        data: { awaitingStep: "project" },
      },
      actions: projList.slice(0, 4).map((name) => ({ label: name })),
    };
  }

  // ── PTO request ──────────────────────────────────────────────────────────
  if (
    /request.*pto|submit.*pto|need.*pto|take.*time.*off|request.*time.*off|pto.*request/i.test(
      msg,
    )
  ) {
    return {
      text: "I'll help you submit a PTO request. What type of time off is this?",
      taskContext: {
        taskType: "pto_request",
        currentStep: 1,
        totalSteps: 4,
        awaitingConfirmation: false,
        data: { awaitingStep: "type" },
      },
      actions: ["Vacation", "Sick", "Personal", "Bereavement", "Other"].map(
        (t) => ({ label: t }),
      ),
    };
  }

  // ── Walk me through approvals ────────────────────────────────────────────
  if (
    /walk.*through.*approval|review.*approval|pending.*approval|approval.*walk|go.*through.*approval/i.test(
      msg,
    )
  ) {
    const canApproveExpenses = [
      "admin",
      "principal",
      "project_manager",
      "finance",
    ].includes(userRole);
    const canApprovePTO = [
      "admin",
      "principal",
      "project_manager",
      "hr_admin",
      "hr",
    ].includes(userRole);
    const canApprove = canApproveExpenses || canApprovePTO;
    if (!canApprove)
      return {
        text: "Approval permissions are for Project Managers, Principals, Admins, Finance (expenses), and HR Admins (PTO).",
        actions: [{ label: "Dashboard", href: "/dashboard" }],
      };
    const pendingExp = canApproveExpenses
      ? expenses.filter(
          (e) => e.status === "Submitted" || e.status === "ManagerApproved",
        )
      : [];
    const pendingPTOItems = canApprovePTO
      ? ptoRequests.filter((r) => r.status === "Submitted")
      : [];
    if (pendingExp.length === 0 && pendingPTOItems.length === 0)
      return {
        text: "Your approval queue is clear — nothing waiting right now! 🎉",
        actions: [{ label: "Dashboard", href: "/dashboard" }],
      };
    const approvalItems = [
      ...pendingExp.slice(0, 5).map((e) => {
        const emp = employees.find((em) => em.id === e.employeeId);
        return {
          id: e.id,
          type: "expense" as const,
          label: `**${emp?.name ?? e.employeeName ?? "team member"}** — Expense $${(e.amount ?? 0).toLocaleString()} for ${e.description ?? "expense"}`,
          employeeName: emp?.name ?? e.employeeName ?? "Employee",
          employeeEmail: emp?.email ?? `${e.employeeId}@firm.com`,
          employeeId: e.employeeId,
        };
      }),
      ...pendingPTOItems.slice(0, 3).map((r) => {
        const emp = employees.find((em) => em.id === r.employeeId);
        return {
          id: r.id,
          type: "pto" as const,
          label: `**${emp?.name ?? r.employeeName ?? "team member"}** — PTO ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`,
          employeeName: emp?.name ?? r.employeeName ?? "Employee",
          employeeEmail: emp?.email ?? `${r.employeeId}@firm.com`,
          employeeId: r.employeeId,
        };
      }),
    ];
    const firstItem = approvalItems[0];
    return {
      text: `Let's go through them. First up (1 of ${approvalItems.length}):\n\n${firstItem?.label ?? ""}\n\n**Approve**, **decline**, or **skip**?`,
      actions: [
        { label: "Approve" },
        { label: "Decline" },
        { label: "Skip for now" },
      ],
      taskContext: {
        taskType: "approval_walk",
        currentStep: 1,
        totalSteps: approvalItems.length,
        data: {
          approvalItems,
          currentIndex: 0,
          approved: 0,
          declined: 0,
          skipped: 0,
        },
        awaitingConfirmation: false,
      },
    };
  }

  // ── Show pending approvals ───────────────────────────────────────────────
  if (
    /show.*approval|pending.*approval|what.*approval|approval.*waiting/i.test(
      msg,
    )
  ) {
    const canApprove = ["admin", "principal", "project_manager"].includes(
      userRole,
    );
    if (!canApprove)
      return {
        text: "Approval permissions are for Project Managers, Principals, and Admins.",
      };
    const pendingExp = expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    );
    const pendingPTOItems = ptoRequests.filter((r) => r.status === "Submitted");
    if (pendingExp.length === 0 && pendingPTOItems.length === 0)
      return {
        text: "Your approval queue is clear — nothing waiting right now! 🎉",
        actions: [
          { label: "Expenses", href: "/expenses" },
          { label: "PTO", href: "/pto" },
        ],
      };
    const parts: string[] = [];
    if (pendingExp.length > 0)
      parts.push(
        `**${pendingExp.length} expense${pendingExp.length > 1 ? "s" : ""} awaiting approval:**\n${pendingExp
          .slice(0, 3)
          .map(
            (e) =>
              `• **${employees.find((em) => em.id === e.employeeId)?.name ?? "team member"}** — $${(e.amount ?? 0).toLocaleString()}`,
          )
          .join("\n")}`,
      );
    if (pendingPTOItems.length > 0)
      parts.push(
        `**${pendingPTOItems.length} PTO request${pendingPTOItems.length > 1 ? "s" : ""}:**\n${pendingPTOItems
          .slice(0, 2)
          .map(
            (r) =>
              `• **${employees.find((em) => em.id === r.employeeId)?.name ?? "team member"}** — ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`,
          )
          .join("\n")}`,
      );
    return {
      text: `${parts.join("\n\n")}\n\nWant me to walk you through them one by one?`,
      actions: [
        { label: "Walk me through them" },
        { label: "Review Expenses", href: "/expenses" },
        { label: "Review PTO", href: "/pto" },
      ],
      taskContext: {
        taskType: "generic",
        currentStep: 1,
        totalSteps: 1,
        data: { context: "approval_walkthrough" },
        awaitingConfirmation: true,
        pendingQuestion: "walk_approvals",
      },
    };
  }

  // ── Team overview (MUST be before resource/capacity handler to avoid collision) ──
  // This is a STATUS QUERY showing team structure — never starts a log-time walk.
  // Matches: "show me the team overview", "team overview", "show team structure", etc.
  if (
    /\bteam\s+overview\b|\bshow.*team.*(?:overview|structure|status|summary)\b|^team\s+status\b|^show\s+team\b/i.test(
      msg.trim(),
    )
  ) {
    const lines: string[] = [
      `Your team has **${employees.length} member${employees.length !== 1 ? "s" : ""}**:\n`,
    ];
    const allocByUser: Record<string, number> = {};
    for (const a of allocations) {
      allocByUser[a.userId] =
        (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
    }
    for (const emp of employees.slice(0, 10)) {
      const assigned = allocations
        .filter((a) => a.userId === emp.id)
        .map((a) => projects.find((p) => p.id === a.projectId)?.name ?? "")
        .filter(Boolean)
        .slice(0, 2)
        .join(", ");
      const hrs = allocByUser[emp.id] ?? 0;
      const cap = emp.weeklyHours ?? 40;
      const pct = Math.round((hrs / cap) * 100);
      lines.push(
        `👤 **${emp.name}** (${emp.role.replace(/_/g, " ")}) — ${pct}% utilised${assigned ? `, on: ${assigned}` : ", not assigned"}`,
      );
    }
    return {
      text: lines.join("\n"),
      actions: [
        { label: "Who hasn't logged time this week?" },
        { label: "Resource Planning", href: "/resources" },
        { label: "Assign a team member" },
      ],
    };
  }

  // ── Who hasn't logged time (MUST be before greetings to prevent log-time walk collision) ──
  // This is a STATUS QUERY not a workflow action — return a list of names, never start a log-time walk.
  if (
    /who hasn.?t logged|missing time|team time|time sheet status|who.?s missing time|haven.?t submitted time|who.*missing.*time|time.*not.*submitted/i.test(
      msg,
    )
  ) {
    const now = new Date();
    const dayOfWeek = now.getDay() === 0 ? 7 : now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dayOfWeek - 1));
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    const usersWithTime = new Set(
      timeEntries
        .filter((te) => {
          const d = new Date(te.date);
          return d >= monday && d <= sunday;
        })
        .map((te) => te.userId),
    );
    const missing = employees.filter((e) => !usersWithTime.has(e.id));
    if (missing.length === 0) {
      return {
        text: `All ${employees.length} team members have logged time this week! Everyone's up to date.`,
        actions: [{ label: "View Time Entries", href: "/time-entry" }],
      };
    }
    const names = missing
      .slice(0, 8)
      .map((e) => `• **${e.name}**`)
      .join("\n");
    const extra =
      missing.length > 8 ? `\n...and ${missing.length - 8} more` : "";
    return {
      text: `**${missing.length} team member${missing.length > 1 ? "s haven't" : " hasn't"} logged time this week:**\n\n${names}${extra}\n\nWant me to list their project assignments so you can follow up?`,
      actions: [
        { label: "Time Entry", href: "/time-entry" },
        { label: "Team", href: "/team" },
      ],
    };
  }

  // ── Greetings ────────────────────────────────────────────────────────────
  if (/^(hi|hello|hey|good (morning|afternoon|evening))/i.test(msg)) {
    const snapshot = buildFirmHealthSnapshot(
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    );
    const urgencies: string[] = [];
    if (snapshot.overBudgetProjects > 0)
      urgencies.push(
        `${snapshot.overBudgetProjects} project${snapshot.overBudgetProjects > 1 ? "s need" : " needs"} budget attention`,
      );
    if (snapshot.pendingExpenses > 0)
      urgencies.push(
        `${snapshot.pendingExpenses} expense${snapshot.pendingExpenses > 1 ? "s are" : " is"} waiting for approval`,
      );
    const urgencyText =
      urgencies.length > 0
        ? ` I'm seeing ${urgencies.join(" and ")} right now.`
        : " Everything looks fairly calm right now.";
    return {
      text: `Hey ${userName}!${urgencyText} What can I help you with today?`,
      actions: [
        { label: "What needs attention?" },
        { label: "Log time for today" },
      ],
    };
  }

  // ── Firm health ──────────────────────────────────────────────────────────
  if (
    /firm health|how.*firm|firm.*doing|firm.*performing|health check|give.*briefing|briefing/i.test(
      msg,
    )
  ) {
    const snapshot = buildFirmHealthSnapshot(
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    );
    const pendingExpCount = expenses.filter(
      (e) => e.status === "Submitted" || e.status === "ManagerApproved",
    ).length;
    const pendingPTOCount = ptoRequests.filter(
      (r) => r.status === "Submitted",
    ).length;
    const parts: string[] = [snapshot.narrative, ""];
    parts.push("**📊 Firm Snapshot:**");
    parts.push(
      `- **${snapshot.activeProjects} active projects**${snapshot.overBudgetProjects > 0 ? ` — ⚠️ ${snapshot.overBudgetProjects} over budget` : " — all within budget"}`,
    );
    parts.push(
      `- **${snapshot.totalEmployees} team members**${snapshot.overAllocated > 0 ? ` — ⚠️ ${snapshot.overAllocated} over-allocated` : " — allocation balanced"}`,
    );
    parts.push(
      `- **${snapshot.billableHoursThisWeek}h** billable hours logged this week`,
    );
    if (pendingExpCount > 0)
      parts.push(
        `- ⏳ **${pendingExpCount} expense approval${pendingExpCount > 1 ? "s" : ""}** waiting`,
      );
    if (pendingPTOCount > 0)
      parts.push(
        `- ⏳ **${pendingPTOCount} PTO request${pendingPTOCount > 1 ? "s" : ""}** pending`,
      );
    const chips: ActionSuggestion[] = [];
    if (snapshot.overBudgetProjects > 0)
      chips.push({ label: "Show overbudget projects" });
    if (snapshot.overAllocated > 0)
      chips.push({ label: "Show resource conflicts" });
    if (pendingExpCount + pendingPTOCount > 0)
      chips.push({ label: "Walk me through my pending approvals" });
    chips.push({ label: "Run a firm scenario" });
    return {
      text: parts.join("\n"),
      actions: chips,
    };
  }

  // ── My schedule / assignments ─────────────────────────────────────────────
  if (
    /my schedule|my assignment|what.*working on|my projects|show.*my.*project|what.*project.*on/i.test(
      msg,
    )
  ) {
    const userAllocs = allocations.filter((a) => a.userId === _userId);
    if (userAllocs.length === 0) {
      return {
        text: "You don't have any active project assignments right now. Ask your PM to assign you to a project, or they can do it through Cara.",
        actions: [{ label: "What needs attention?" }],
      };
    }
    const lines: string[] = ["Here's what you're currently assigned to:\n"];
    for (const alloc of userAllocs.slice(0, 5)) {
      const proj = projects.find((p) => p.id === alloc.projectId);
      if (proj) {
        lines.push(
          `📁 **${proj.name}** — ${alloc.weeklyCapHours ?? 0}h/week${proj.endDate ? ` until ${proj.endDate}` : ""}`,
        );
      }
    }
    const chips: ActionSuggestion[] = userAllocs.slice(0, 3).map((a) => {
      const proj = projects.find((p) => p.id === a.projectId);
      return { label: `Log time to ${proj?.name ?? "project"}` };
    });
    chips.push({ label: "Request time off" });
    return {
      text: lines.join("\n"),
      actions: chips,
    };
  }

  // ── What needs attention ─────────────────────────────────────────────────
  if (
    /attention|priorit|focus|important|critical|urgent|first today|do first|what.*needs/i.test(
      msg,
    )
  ) {
    const alerts = getTopAlerts(userRole, {
      projects,
      employees,
      allocations,
      expenses,
      ptoRequests,
      timeEntries,
      scenarios,
    });
    if (alerts.length === 0) {
      const snapshot = buildFirmHealthSnapshot(
        projects,
        employees,
        allocations,
        expenses,
        ptoRequests,
        timeEntries,
        scenarios,
      );
      return {
        text: `Good news — nothing critically urgent right now. Your **${snapshot.activeProjects} active projects** are running.\n\nThis is a great time to review your Scenario Builder drafts or check Analytics.`,
        actions: [{ label: "Scenario Builder", href: "/scenario" }],
      };
    }
    const items = alerts.map(
      (a, i) => `${i + 1}. ${a.message}${a.detail ? ` — ${a.detail}` : ""}`,
    );
    return {
      text: `Here's what I'd prioritise right now, ${userName}:\n\n${items.join("\n\n")}\n\nWant me to walk you through any of these?`,
      actions: alerts
        .filter((a) => a.route)
        .slice(0, 3)
        .map((a) => ({ label: a.actionLabel ?? "View", href: a.route })),
    };
  }

  // ── Budget / project health ──────────────────────────────────────────────
  if (/budget|project health|over budget|burn rate/i.test(msg)) {
    const summaries = summarizeProjectHealth(projects);
    const critical = summaries.filter((s) => s.status === "critical");
    const warning = summaries.filter((s) => s.status === "warning");
    if (critical.length === 0 && warning.length === 0)
      return {
        text: `All **${summaries.filter((s) => s.status === "on_track").length} active projects** are within budget.`,
        actions: [
          { label: "View Projects", href: "/projects" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
      };
    const lines = [...critical, ...warning].map(
      (s) =>
        `**${s.name}** — ${s.budgetPct}% budget used ($${s.spent.toLocaleString()} of $${s.budget.toLocaleString()})${s.overBudgetBy ? ` — **$${s.overBudgetBy.toLocaleString()} over**` : ""}`,
    );
    return {
      text: `**${critical.length + warning.length} project${critical.length + warning.length > 1 ? "s" : ""} with budget pressure:**\n\n${lines.join("\n")}\n\nFor each: check which phase is burning fastest.`,
      actions: [
        { label: "View Projects", href: "/projects" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
    };
  }

  // ── Resource / allocation ────────────────────────────────────────────────
  if (
    /resource|allocat|available|capacity|who can|who is|staffing|bandwidth/i.test(
      msg,
    )
  ) {
    const conflicts = analyzeResourceConflicts(
      employees,
      allocations,
      projects,
    );
    const allocByUser: Record<string, number> = {};
    for (const a of allocations) {
      allocByUser[a.userId] =
        (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
    }
    const under = employees
      .filter((e) => (allocByUser[e.id] ?? 0) < (e.weeklyHours ?? 40) * 0.5)
      .slice(0, 3);
    const lines: string[] = [];
    if (conflicts.length > 0) {
      lines.push("**Over-allocated (need relief):**");
      for (const c of conflicts.slice(0, 3))
        lines.push(
          `• **${c.name}** — ${c.utilizationPct}% utilised, ${c.allocatedHours - c.capacityHours}h over`,
        );
    }
    if (under.length > 0) {
      lines.push("\n**Available capacity:**");
      for (const e of under)
        lines.push(
          `• **${e.name}** — ${(e.weeklyHours ?? 40) - (allocByUser[e.id] ?? 0)}h/week available`,
        );
    }
    if (lines.length === 0)
      return {
        text: `Your team looks well-matched to current demand. No conflicts detected across ${employees.length} team members.`,
        actions: [{ label: "Resource Planning", href: "/resources" }],
      };
    return {
      text: `Here's the resource picture:\n\n${lines.join("\n")}`,
      actions: [
        { label: "Resource Planning", href: "/resources" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
    };
  }

  // ── Scenario ─────────────────────────────────────────────────────────────
  if (/scenario|what.?if|model|forecast|simulate/i.test(msg)) {
    if (scenarios.length === 0)
      return {
        text: "You don't have any scenarios yet. The Scenario Builder lets you model what-if changes safely. Want me to walk you through creating your first one?",
        actions: [
          { label: "Walk me through creating a scenario" },
          { label: "Scenario Builder", href: "/scenario" },
        ],
      };
    return {
      text: `You have **${scenarios.length} scenario${scenarios.length > 1 ? "s" : ""} saved**. Want to create a new one, walk through analysing one, or compare two?`,
      actions: [
        { label: "Create new scenario" },
        { label: "Open Scenario Builder", href: "/scenario" },
      ],
    };
  }

  // ── Fallback ─────────────────────────────────────────────────────────────
  return classifyFallback(msg, userName, projects, employees, allocations);
}

// ── Fallback response ─────────────────────────────────────────────────────────

function classifyFallback(
  msg: string,
  _userName: string,
  projects: ReturnType<typeof useProjectsStore>["data"],
  employees: ReturnType<typeof useEmployeesStore>["data"],
  allocations: ReturnType<typeof useAllocationsStore>["data"],
): ResponsePayload {
  const words = msg.split(/\s+/).filter((w) => w.length > 2);
  const mentionsProject = projects.find((p) =>
    words.some(
      (w) =>
        p.name.toLowerCase().includes(w) ||
        w.includes(p.name.toLowerCase().split(" ")[0]),
    ),
  );
  if (mentionsProject) {
    const pct =
      mentionsProject.budget > 0
        ? Math.round((mentionsProject.spent / mentionsProject.budget) * 100)
        : 0;
    const assigned = allocations
      .filter((a) => a.projectId === mentionsProject.id)
      .map((a) => employees.find((e) => e.id === a.userId)?.name ?? "")
      .filter(Boolean)
      .slice(0, 4)
      .join(", ");
    const budgetText =
      mentionsProject.budget > 0
        ? `At **${pct}% of its $${mentionsProject.budget.toLocaleString()} budget**.`
        : "No budget set yet.";
    return {
      text: `**${mentionsProject.name}** — ${mentionsProject.status}. ${budgetText}${assigned ? ` Assigned: ${assigned}.` : " No allocations yet."}\n\nWant me to check conflicts, run a budget analysis, or model a what-if scenario?`,
      actions: [
        { label: "View Projects", href: "/projects" },
        { label: "Scenario Builder", href: "/scenario" },
      ],
    };
  }
  const mentionsEmployee = employees.find((e) =>
    words.some((w) => e.name.toLowerCase().includes(w)),
  );
  if (mentionsEmployee) {
    const allocByUser: Record<string, number> = {};
    for (const a of allocations) {
      allocByUser[a.userId] =
        (allocByUser[a.userId] ?? 0) + (a.weeklyCapHours ?? 0);
    }
    const total = allocByUser[mentionsEmployee.id] ?? 0;
    const cap = mentionsEmployee.weeklyHours ?? 40;
    const pct = Math.round((total / cap) * 100);
    return {
      text: `**${mentionsEmployee.name}** is at **${pct}% utilisation** — ${total}h of ${cap}h/week.\n\n${pct > 90 ? "⚠️ Over 90% — burnout risk." : pct < 50 ? `${cap - total}h/week available.` : "Utilisation looks healthy."}`,
      actions: [{ label: "Resource Planning", href: "/resources" }],
    };
  }
  return {
    text: "I didn't quite catch that. For example:\n\n• **Check on a project or budget?**\n• **Log time or submit an expense?**\n• **Understand resource allocation?**\n• **Create or analyse a scenario?**\n\nJust say what you need.",
    actions: [
      { label: "What needs attention?" },
      { label: "Log time for today" },
    ],
  };
}

// ── Pending question continuation ─────────────────────────────────────────────

function continuePendingQuestion(
  pendingQuestion: string,
  _contextData: Record<string, unknown>,
  employees: ReturnType<typeof useEmployeesStore>["data"],
  expenses: ReturnType<typeof useExpensesStore>["data"],
  ptoRequests: ReturnType<typeof usePTOStore>["data"],
): ResponsePayload {
  switch (pendingQuestion) {
    case "walk_approvals": {
      const pendingExp = expenses.filter(
        (e) => e.status === "Submitted" || e.status === "ManagerApproved",
      );
      const pendingPTOItems = ptoRequests.filter(
        (r) => r.status === "Submitted",
      );
      const approvalItems = [
        ...pendingExp.slice(0, 5).map((e) => {
          const emp = employees.find((em) => em.id === e.employeeId);
          return {
            id: e.id,
            type: "expense" as const,
            label: `**${emp?.name ?? e.employeeName ?? "team member"}** — Expense $${(e.amount ?? 0).toLocaleString()} for ${e.description ?? "expense"}`,
            employeeName: emp?.name ?? e.employeeName ?? "Employee",
            employeeEmail: emp?.email ?? `${e.employeeId}@firm.com`,
            employeeId: e.employeeId,
          };
        }),
        ...pendingPTOItems.slice(0, 3).map((r) => {
          const emp = employees.find((em) => em.id === r.employeeId);
          return {
            id: r.id,
            type: "pto" as const,
            label: `**${emp?.name ?? r.employeeName ?? "team member"}** — PTO ${r.startDate ?? "?"} to ${r.endDate ?? "?"}`,
            employeeName: emp?.name ?? r.employeeName ?? "Employee",
            employeeEmail: emp?.email ?? `${r.employeeId}@firm.com`,
            employeeId: r.employeeId,
          };
        }),
      ];
      if (approvalItems.length === 0)
        return {
          text: "Your approval queue is empty! 🎉",
          actions: [{ label: "Dashboard", href: "/dashboard" }],
        };
      const first = approvalItems[0];
      return {
        text: `Let's go through them. First up (1 of ${approvalItems.length}):\n\n${first?.label ?? ""}\n\n**Approve**, **decline**, or **skip**?`,
        actions: [
          { label: "Approve" },
          { label: "Decline" },
          { label: "Skip for now" },
        ],
        taskContext: {
          taskType: "approval_walk",
          currentStep: 1,
          totalSteps: approvalItems.length,
          data: {
            approvalItems,
            currentIndex: 0,
            approved: 0,
            declined: 0,
            skipped: 0,
          },
          awaitingConfirmation: false,
        },
      };
    }
    default:
      return {
        text: "Sure — what would you like to do? I can walk you through any part of the app.",
        actions: [{ label: "What needs attention?" }, { label: "Log time" }],
      };
  }
}
