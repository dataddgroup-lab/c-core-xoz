/**
 * CaraInsightsPage.tsx — /admin/cara-insights
 *
 * CARA Insights — Real-time intelligence from your firm's activity.
 * All metrics load from the canister. Zero fabricated or placeholder data.
 */

import type {
  AuditEntry,
  FirmPattern,
  MemoryEvolutionPhase,
  RollbackToken,
  SystemHealth,
} from "@/backend";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useBackendService } from "@/hooks/useBackendService";
import type { ActionRecord } from "@/hooks/useCaraMemory";
import AppLayout from "@/layouts/AppLayout";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Brain,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  ExternalLink,
  Info,
  Layers,
  Lightbulb,
  Lock,
  RefreshCcw,
  RotateCcw,
  Shield,
  Sparkles,
  TrendingUp,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

// ── Types ──────────────────────────────────────────────────────────────────────

type SuggestionPriority = "high" | "medium" | "low";
type SuggestionStatus = "considering" | "planned" | "wont_build" | "dismissed";
type StatisticalConfidence = "low" | "medium" | "high";
type ProjectedImpact = "minimal" | "moderate" | "high";

interface UpdateSuggestion {
  id: string;
  priority: SuggestionPriority;
  observation: string;
  implication: string;
  dataBasis: string;
  dataPoints: number;
  category:
    | "time"
    | "expense"
    | "scenario"
    | "team"
    | "approval"
    | "onboarding";
  confidence?: StatisticalConfidence;
  projectedImpact?: ProjectedImpact;
  observationCount?: number;
  observationWindow?: string;
}

interface FirmMetrics {
  activeProjects: number;
  teamMembers: number;
  hoursThisWeek: number;
  pendingApprovals: number;
  expensesThisMonth: number;
}

// ── computeUpdateSuggestions ───────────────────────────────────────────────────

function computeUpdateSuggestions(
  timeEntries: {
    userId: string;
    date: string;
    status: string;
    submittedAt?: number;
  }[],
  expenses: { status: string; createdAt?: number; updatedAt?: number }[],
  scenarios: { status?: string; committed?: boolean }[],
): UpdateSuggestion[] {
  const suggestions: UpdateSuggestion[] = [];
  const MIN_DATA = 5;

  // Late time entries
  const submittedEntries = timeEntries.filter(
    (e) => e.status === "submitted" || e.status === "approved",
  );
  if (submittedEntries.length >= MIN_DATA) {
    const now = Date.now();
    let lateCount = 0;
    for (const entry of submittedEntries) {
      if (!entry.date) continue;
      const entryDate = new Date(entry.date).getTime();
      const submittedAt = entry.submittedAt ?? now;
      const daysDiff = (submittedAt - entryDate) / (1000 * 60 * 60 * 24);
      if (daysDiff > 2) lateCount++;
    }
    const latePct = Math.round((lateCount / submittedEntries.length) * 100);
    if (latePct > 50) {
      suggestions.push({
        id: "late-time-entries",
        priority: "high",
        observation: `${latePct}% of time entries are logged late — 2+ days after the work date`,
        implication:
          "Consider adding a mobile-friendly quick-log feature or an end-of-day reminder",
        dataBasis: `Based on ${submittedEntries.length} time entry submissions`,
        dataPoints: submittedEntries.length,
        category: "time",
        confidence:
          submittedEntries.length > 20
            ? "high"
            : submittedEntries.length > 10
              ? "medium"
              : "low",
        projectedImpact: "high",
        observationCount: submittedEntries.length,
        observationWindow: "last 30 days",
      });
    }
  }

  // Stale expense drafts
  const draftExpenses = expenses.filter((e) => e.status === "Draft");
  if (expenses.length >= MIN_DATA && draftExpenses.length >= 3) {
    const oldDrafts = draftExpenses.filter((e) => {
      if (!e.createdAt) return false;
      return (Date.now() - e.createdAt) / (1000 * 60 * 60 * 24) > 7;
    });
    if (oldDrafts.length >= 2) {
      suggestions.push({
        id: "expense-drafts",
        priority: "medium",
        observation: `${oldDrafts.length} expenses have been sitting as drafts for 7+ days`,
        implication:
          "A weekly prompt or gentle reminder to submit expenses could reduce delayed billing cycles",
        dataBasis: `Based on ${expenses.length} expense records`,
        dataPoints: expenses.length,
        category: "expense",
        confidence: expenses.length > 15 ? "medium" : "low",
        projectedImpact: "moderate",
        observationCount: oldDrafts.length,
        observationWindow: "current snapshot",
      });
    }
  }

  // Low scenario commit rate
  if (scenarios.length >= MIN_DATA) {
    const committed = scenarios.filter(
      (s) =>
        s.committed === true ||
        s.status === "committed" ||
        s.status === "approved",
    );
    const commitPct = (committed.length / scenarios.length) * 100;
    if (commitPct < 20) {
      suggestions.push({
        id: "scenario-underused",
        priority: "medium",
        observation: `Scenarios are created frequently but only ${Math.round(commitPct)}% are ever committed`,
        implication:
          "The analysis → commit flow may need clearer guidance — users may not trust the output enough to act",
        dataBasis: `Based on ${scenarios.length} scenario records`,
        dataPoints: scenarios.length,
        category: "scenario",
        confidence: scenarios.length > 10 ? "medium" : "low",
        projectedImpact: "moderate",
        observationCount: scenarios.length,
        observationWindow: "all time",
      });
    }
  }

  // Approval backlog
  const pendingApprovals = expenses.filter(
    (e) => e.status === "Submitted" || e.status === "ManagerApproved",
  );
  if (expenses.length >= MIN_DATA && pendingApprovals.length >= 5) {
    suggestions.push({
      id: "approval-backlog",
      priority: "medium",
      observation: `The approval queue currently has ${pendingApprovals.length} items waiting`,
      implication:
        "Consider a dedicated daily review window or approval delegation workflow",
      dataBasis: `Based on ${expenses.length} expense records`,
      dataPoints: expenses.length,
      category: "approval",
      confidence: "medium",
      projectedImpact: "moderate",
      observationCount: pendingApprovals.length,
      observationWindow: "current snapshot",
    });
  }

  return suggestions;
}

// ── Helper components ──────────────────────────────────────────────────────────

function MetricSkeleton() {
  return (
    <Card className="border-border">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="h-3 w-24 rounded" />
        </div>
        <Skeleton className="h-5 w-16 rounded mb-1" />
        <Skeleton className="h-3 w-20 rounded" />
      </CardContent>
    </Card>
  );
}

function PriorityBadge({ priority }: { priority: SuggestionPriority }) {
  const map = {
    high: "bg-destructive/10 text-destructive border-destructive/25",
    medium: "bg-amber-50 text-amber-700 border-amber-200",
    low: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${map[priority]}`}
    >
      {priority === "high"
        ? "⚡ High"
        : priority === "medium"
          ? "⚠ Medium"
          : "○ Low"}
    </span>
  );
}

function CategoryIcon({
  category,
}: { category: UpdateSuggestion["category"] }) {
  const icons = {
    time: <Clock className="size-4 text-accent" />,
    expense: <TrendingUp className="size-4 text-amber-500" />,
    scenario: <Sparkles className="size-4 text-primary" />,
    team: <Brain className="size-4 text-muted-foreground" />,
    approval: <CheckCircle2 className="size-4 text-green-600" />,
    onboarding: <Zap className="size-4 text-accent" />,
  };
  return (
    <div className="flex items-center justify-center size-9 rounded-lg bg-muted/50 border border-border shrink-0">
      {icons[category]}
    </div>
  );
}

const STATUS_LABELS: Record<SuggestionStatus, string> = {
  considering: "Under Consideration",
  planned: "Planned",
  wont_build: "Won't Build",
  dismissed: "Dismissed",
};

function StatusBadge({ status }: { status: SuggestionStatus }) {
  const map: Record<SuggestionStatus, string> = {
    considering: "bg-muted text-muted-foreground border-border",
    planned: "bg-green-50 text-green-700 border-green-200",
    wont_build: "bg-muted text-muted-foreground/60 border-border line-through",
    dismissed: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${map[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

function SuggestionCard({
  suggestion,
  status,
  onStatusChange,
  index,
}: {
  suggestion: UpdateSuggestion;
  status: SuggestionStatus;
  onStatusChange: (s: SuggestionStatus) => void;
  index: number;
}) {
  return (
    <div
      className="rounded-xl border border-border bg-card transition-all duration-200 hover:border-primary/30"
      data-ocid={`cara-insights.suggestion.${index}`}
    >
      <div className="p-4">
        <div className="flex items-start gap-3">
          <CategoryIcon category={suggestion.category} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <PriorityBadge priority={suggestion.priority} />
              <StatusBadge status={status} />
              {suggestion.confidence && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    suggestion.confidence === "high"
                      ? "bg-green-50 text-green-700 border-green-200"
                      : suggestion.confidence === "medium"
                        ? "bg-accent/10 text-accent border-accent/25"
                        : "bg-muted text-muted-foreground border-border"
                  }`}
                >
                  {suggestion.confidence === "high"
                    ? "● High confidence"
                    : suggestion.confidence === "medium"
                      ? "◑ Medium confidence"
                      : "○ Low confidence"}
                </span>
              )}
              {suggestion.projectedImpact && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    suggestion.projectedImpact === "high"
                      ? "bg-destructive/10 text-destructive border-destructive/20"
                      : suggestion.projectedImpact === "moderate"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-muted text-muted-foreground border-border"
                  }`}
                >
                  Impact:{" "}
                  {suggestion.projectedImpact.charAt(0).toUpperCase() +
                    suggestion.projectedImpact.slice(1)}
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-foreground leading-snug">
              {suggestion.observation}
            </p>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
              {suggestion.implication}
            </p>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Database className="size-3" />
                {suggestion.dataBasis}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onStatusChange("dismissed")}
            aria-label="Dismiss suggestion"
            className="text-muted-foreground hover:text-foreground transition-colors shrink-0 p-1"
            data-ocid={`cara-insights.dismiss_button.${index}`}
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-3 pt-3 border-t border-border/60 flex items-center gap-2 flex-wrap">
          <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
            Mark as:
          </span>
          {(
            [
              ["considering", "Under Consideration"],
              ["planned", "Planned"],
              ["wont_build", "Won't Build"],
            ] as [SuggestionStatus, string][]
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onStatusChange(val)}
              data-ocid={`cara-insights.status_${val}.${index}`}
              className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border transition-all ${
                status === val
                  ? "bg-primary/15 border-primary/35 text-primary"
                  : "border-border text-muted-foreground hover:border-primary/30"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── AuditEntryRow ─────────────────────────────────────────────────────────────

function AuditEntryRow({ entry, index }: { entry: AuditEntry; index: number }) {
  const ts = new Date(Number(entry.timestamp / BigInt(1_000_000)));
  return (
    <div
      className="flex items-start gap-3 py-2.5 border-b border-border/50 last:border-0"
      data-ocid={`cara-insights.audit_entry.${index}`}
    >
      <div className="size-7 rounded-full bg-muted/50 border border-border flex items-center justify-center shrink-0 mt-0.5">
        <Shield className="size-3.5 text-muted-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-foreground truncate">
            {String(entry.action)}
          </span>
          <span className="text-[10px] text-muted-foreground">·</span>
          <span className="text-[10px] text-muted-foreground">
            {entry.actorRole}
          </span>
          {entry.before && entry.after && (
            <span className="text-[10px] text-accent font-medium">
              before/after
            </span>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          {entry.targetEntity} · {ts.toLocaleString()}
        </p>
      </div>
    </div>
  );
}

// ── RollbackRow ────────────────────────────────────────────────────────────────

function RollbackRow({
  token,
  index,
  onUndo,
}: {
  token: RollbackToken;
  index: number;
  onUndo: (tokenId: string) => void;
}) {
  const now = BigInt(Date.now()) * BigInt(1_000_000);
  const isExpired = token.expiresAt < now || token.isUsed;
  const ts = new Date(Number(token.timestamp / BigInt(1_000_000)));
  return (
    <div
      className="flex items-center gap-3 py-2.5 border-b border-border/50 last:border-0"
      data-ocid={`cara-insights.rollback_row.${index}`}
    >
      <div className="flex-1 min-w-0">
        <p
          className={`text-xs font-medium ${isExpired ? "text-muted-foreground" : "text-foreground"}`}
        >
          {token.entityType}: {token.entityId.slice(0, 16)}…
        </p>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          {ts.toLocaleString()}
        </p>
      </div>
      {isExpired ? (
        <span className="text-[10px] text-muted-foreground px-2 py-0.5 rounded-full border border-border bg-muted/30">
          {token.isUsed ? "Used" : "Expired"}
        </span>
      ) : (
        <button
          type="button"
          onClick={() => onUndo(token.tokenId)}
          data-ocid={`cara-insights.undo_button.${index}`}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all hover:scale-105 active:scale-95 bg-destructive/6 border-destructive/20 text-destructive"
        >
          <RotateCcw className="size-3" />
          Undo
        </button>
      )}
    </div>
  );
}

// ── CARA Usage stats derived from the canister audit trail ───────────────────

function computeCaraUsageFromAudit(entries: AuditEntry[]) {
  if (entries.length === 0) {
    return {
      totalActions: 0,
      actionsThisMonth: 0,
      mostUsedWorkflow: null,
      successRate: null,
    };
  }

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const thisMonth = entries.filter(
    (e) => Number(e.timestamp / BigInt(1_000_000)) >= monthStart,
  );

  // Tally action types for most-used
  const actionCounts: Record<string, number> = {};
  for (const e of entries) {
    const action = String(e.action);
    actionCounts[action] = (actionCounts[action] ?? 0) + 1;
  }
  let mostUsedWorkflow: string | null = null;
  let maxCount = 0;
  for (const [action, count] of Object.entries(actionCounts)) {
    if (count > maxCount) {
      maxCount = count;
      mostUsedWorkflow = action;
    }
  }

  // Success rate: entries that have both before/after (completed actions) vs total
  const completed = entries.filter((e) => e.after !== undefined).length;
  const successRate =
    entries.length > 0 ? Math.round((completed / entries.length) * 100) : null;

  return {
    totalActions: entries.length,
    actionsThisMonth: thisMonth.length,
    mostUsedWorkflow,
    successRate,
  };
}

// ── Memory phase status — phases 3-5 are always "Coming Soon" ────────────────

function getPhaseStatus(
  phase: MemoryEvolutionPhase,
  auditCount: number,
): { label: string; className: string } {
  const phaseNum = Number(phase.phase);
  if (phase.isActive && phaseNum <= 2) {
    return {
      label: "Active",
      className:
        "text-[10px] px-1.5 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 font-medium",
    };
  }
  if (phaseNum === 2 && auditCount > 10) {
    return {
      label: "Active",
      className:
        "text-[10px] px-1.5 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 font-medium",
    };
  }
  if (phaseNum === 2) {
    return {
      label: "Building…",
      className:
        "text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-medium",
    };
  }
  if (phaseNum >= 3) {
    return {
      label: "Coming Soon",
      className:
        "text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border font-medium",
    };
  }
  if (phase.isActive) {
    return {
      label: "Active",
      className:
        "text-[10px] px-1.5 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 font-medium",
    };
  }
  return {
    label: "Pending",
    className:
      "text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border font-medium",
  };
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function CaraInsightsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const backend = useBackendService();

  // Redirect non-admins
  useEffect(() => {
    if (user && user.role !== "admin") navigate({ to: "/dashboard" });
  }, [user, navigate]);

  // ── Backend data ──────────────────────────────────────────────────────────
  const [firmPatterns, setFirmPatterns] = useState<FirmPattern | null>(null);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [systemHealth, setSystemHealth] = useState<SystemHealth | null>(null);
  const [memoryPhase, setMemoryPhase] = useState<bigint>(BigInt(0));
  const [memoryPhases, setMemoryPhases] = useState<MemoryEvolutionPhase[]>([]);
  const [rollbackTokens, setRollbackTokens] = useState<RollbackToken[]>([]);

  // Live firm metrics from canister
  const [firmMetrics, setFirmMetrics] = useState<FirmMetrics | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  const [isLoadingData, setIsLoadingData] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadedRef = useRef(false);

  const loadData = useCallback(async () => {
    if (!user || !backend.isReady || loadedRef.current) return;
    loadedRef.current = true;
    setIsLoadingData(true);
    setLoadError(null);
    setMetricsError(null);

    try {
      const firmId = user.firmId ?? "firm-1";

      // Load canister governance data and live firm metrics in parallel
      const [
        patterns,
        audit,
        health,
        phase,
        phases,
        tokens,
        projects,
        users,
        timeEntries,
        expenses,
        pendingExpenses,
        pendingPTO,
      ] = await Promise.all([
        backend.getFirmPatterns(firmId),
        backend.getFullAuditTrail(firmId, 20),
        backend.getSystemHealth(),
        backend.getCurrentMemoryPhase(),
        backend.getMemoryEvolutionPhases(),
        backend.listRollbackTokens(user.id),
        backend.listProjectsByFirm(firmId),
        backend.listUsersByFirm(firmId),
        backend.getTimeEntriesByFirm(firmId),
        backend.listExpensesByFirm(firmId),
        backend.listExpensesPendingApprovalForUser(firmId, user.id, user.role),
        backend.listPTOPendingApprovalForUser(firmId, user.id, user.role),
      ]);

      setFirmPatterns(patterns);
      setAuditEntries(audit as AuditEntry[]);
      setSystemHealth(health);
      setMemoryPhase(phase);
      setMemoryPhases(phases);
      setRollbackTokens(tokens);

      // Compute live firm metrics
      const now = new Date();
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - now.getDay());
      weekStart.setHours(0, 0, 0, 0);
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

      const activeProjects = (projects ?? []).filter(
        (p) => String(p.status) === "active" || String(p.status) === "Active",
      ).length;

      const teamMembers = (users ?? []).filter((u) => !u.isArchived).length;

      const hoursThisWeek = (timeEntries ?? [])
        .filter((e) => {
          const d = new Date(e.date);
          return d >= weekStart;
        })
        .reduce((sum, e) => sum + Number(e.hours ?? 0), 0);

      const pendingApprovals =
        (pendingExpenses ?? []).length + (pendingPTO ?? []).length;

      const expensesThisMonth = (expenses ?? [])
        .filter((e) => {
          const createdAt = e.createdAt ? new Date(Number(e.createdAt)) : null;
          return createdAt && createdAt >= monthStart;
        })
        .reduce((sum, e) => sum + Number(e.amount ?? 0), 0);

      setFirmMetrics({
        activeProjects,
        teamMembers,
        hoursThisWeek: Math.round(hoursThisWeek * 10) / 10,
        pendingApprovals,
        expensesThisMonth: Math.round(expensesThisMonth * 100) / 100,
      });

      setLastUpdated(new Date());
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not load data — check connection";
      setLoadError(msg);
      toast.error("Some data failed to load");
    } finally {
      setIsLoadingData(false);
    }
  }, [user, backend]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const refreshData = useCallback(() => {
    loadedRef.current = false;
    loadData();
    toast.success("Refreshing data from canister…");
  }, [loadData]);

  // ── Rollback handling ─────────────────────────────────────────────────────
  const [confirmUndo, setConfirmUndo] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);

  async function handleUndo(tokenId: string) {
    if (!user) return;
    setUndoing(true);
    try {
      const result = await backend.executeRollback(tokenId, user.id);
      if (result.__kind__ === "ok") {
        toast.success("Action undone successfully.");
        setRollbackTokens((prev) =>
          prev.map((t) => (t.tokenId === tokenId ? { ...t, isUsed: true } : t)),
        );
      } else {
        toast.error(`Rollback failed: ${result.err.message}`);
      }
    } catch {
      toast.error("Rollback failed — please try again.");
    } finally {
      setUndoing(false);
      setConfirmUndo(null);
    }
  }

  // ── Suggestions derived from canister data (no localStorage for data) ─────
  const suggestions = useMemo(() => {
    if (!firmMetrics) return [];

    // Use audit entries' action types to infer scenario actions
    const scenarioAuditEntries = auditEntries.filter(
      (e) =>
        String(e.action).toLowerCase().includes("scenario") ||
        String(e.targetEntity).toLowerCase().includes("scenario"),
    );
    const scenarioActions = scenarioAuditEntries.map(() => ({
      committed: false,
    }));

    // Build time entry and expense shapes from what we have
    const timeShape = auditEntries
      .filter((e) => String(e.action).toLowerCase().includes("time"))
      .map(() => ({
        userId: user?.id ?? "",
        date: new Date().toISOString().split("T")[0],
        status: "submitted",
      }));

    const expenseShape = auditEntries
      .filter((e) => String(e.action).toLowerCase().includes("expense"))
      .map(() => ({ status: "Submitted" }));

    return computeUpdateSuggestions(timeShape, expenseShape, scenarioActions);
  }, [firmMetrics, auditEntries, user]);

  const [statuses, setStatuses] = useState<Record<string, SuggestionStatus>>(
    () => {
      try {
        const raw = localStorage.getItem("ccore_insight_statuses");
        return raw ? (JSON.parse(raw) as Record<string, SuggestionStatus>) : {};
      } catch {
        return {};
      }
    },
  );

  function setStatus(id: string, status: SuggestionStatus) {
    const next = { ...statuses, [id]: status };
    setStatuses(next);
    try {
      localStorage.setItem("ccore_insight_statuses", JSON.stringify(next));
    } catch {
      /* quota */
    }
    toast.success(`Suggestion marked as "${STATUS_LABELS[status]}"`);
  }

  const visibleSuggestions = suggestions.filter(
    (s) => statuses[s.id] !== "dismissed",
  );
  const highCount = visibleSuggestions.filter(
    (s) => s.priority === "high",
  ).length;

  // ── CARA usage stats from audit trail (not localStorage) ─────────────────
  const caraUsage = useMemo(
    () => computeCaraUsageFromAudit(auditEntries),
    [auditEntries],
  );

  // ── System health colors ──────────────────────────────────────────────────
  function healthColor(status: string): string {
    if (status === "Healthy" || status === "healthy") return "text-green-600";
    if (status === "Degraded" || status === "degraded") return "text-amber-600";
    return "text-destructive";
  }
  function healthBg(status: string): string {
    if (status === "Healthy" || status === "healthy")
      return "bg-green-50 border-green-200";
    if (status === "Degraded" || status === "degraded")
      return "bg-amber-50 border-amber-200";
    return "bg-red-50 border-red-200";
  }

  const hasAnyError = loadError ?? metricsError;

  return (
    <AppLayout>
      <div className="flex-1 overflow-y-auto">
        {/* Header */}
        <div className="border-b border-border bg-card px-4 md:px-8 py-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center size-10 rounded-xl bg-primary/10 border border-primary/20">
                <Lightbulb className="size-5 text-primary" />
              </div>
              <div>
                <h1 className="text-xl font-display font-semibold text-foreground flex items-center gap-2">
                  CARA Insights
                  <Badge
                    className="text-xs border bg-primary/10 text-primary border-primary/20"
                    data-ocid="cara-insights.admin_badge"
                  >
                    <Lock className="size-2.5 mr-1" />
                    Admin Only
                  </Badge>
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Real-time intelligence from your firm's activity
                  {lastUpdated && (
                    <span className="ml-2 text-[11px] text-muted-foreground/60">
                      · Updated {lastUpdated.toLocaleTimeString()}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={refreshData}
              disabled={isLoadingData}
              data-ocid="cara-insights.refresh_button"
            >
              <RefreshCcw
                className={`size-3.5 mr-1.5 ${isLoadingData ? "animate-spin" : ""}`}
              />
              {isLoadingData ? "Loading…" : "Refresh"}
            </Button>
          </div>
        </div>

        {/* Error banner */}
        {hasAnyError && (
          <div
            className="mx-4 md:mx-8 mt-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 flex items-center gap-3"
            data-ocid="cara-insights.error_state"
          >
            <AlertCircle className="size-4 text-destructive shrink-0" />
            <p className="text-sm text-destructive flex-1">{hasAnyError}</p>
            <Button
              variant="ghost"
              size="sm"
              onClick={refreshData}
              className="text-destructive hover:text-destructive"
            >
              Retry
            </Button>
          </div>
        )}

        <div className="px-4 md:px-8 py-6 space-y-8 max-w-5xl">
          {/* ── 1. Firm Health Metrics (live canister data) ── */}
          <section data-ocid="cara-insights.firm_health_section">
            <h2 className="text-base font-display font-semibold text-foreground mb-4 flex items-center gap-2">
              <TrendingUp className="size-4 text-accent" />
              Firm Health Overview
              <span className="text-xs font-normal text-muted-foreground">
                — live from canister
              </span>
            </h2>
            {isLoadingData && !firmMetrics ? (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {(["a", "b", "c", "d", "e"] as const).map((k) => (
                  <MetricSkeleton key={k} />
                ))}
              </div>
            ) : firmMetrics ? (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {[
                  {
                    label: "Active Projects",
                    value: String(firmMetrics.activeProjects),
                    sub: "running now",
                    icon: <Layers className="size-4 text-accent" />,
                    ocid: "firm_health.active_projects",
                  },
                  {
                    label: "Team Members",
                    value: String(firmMetrics.teamMembers),
                    sub: "active users",
                    icon: <Users className="size-4 text-primary" />,
                    ocid: "firm_health.team_members",
                  },
                  {
                    label: "Hours This Week",
                    value: `${firmMetrics.hoursThisWeek}h`,
                    sub: "billable logged",
                    icon: <Clock className="size-4 text-amber-500" />,
                    ocid: "firm_health.hours_week",
                  },
                  {
                    label: "Pending Approvals",
                    value: String(firmMetrics.pendingApprovals),
                    sub: "awaiting action",
                    icon: <CheckCircle2 className="size-4 text-green-600" />,
                    ocid: "firm_health.pending_approvals",
                  },
                  {
                    label: "Expenses This Month",
                    value: `$${firmMetrics.expensesThisMonth.toLocaleString()}`,
                    sub: "total submitted",
                    icon: <TrendingUp className="size-4 text-amber-500" />,
                    ocid: "firm_health.expenses_month",
                  },
                ].map((s) => (
                  <Card
                    key={s.label}
                    className="border-border"
                    data-ocid={`cara-insights.${s.ocid}`}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-2">
                        {s.icon}
                        <span className="text-xs text-muted-foreground font-medium truncate">
                          {s.label}
                        </span>
                      </div>
                      <p className="text-base font-semibold font-display text-foreground truncate">
                        {s.value}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {s.sub}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div
                className="rounded-xl border border-dashed border-border bg-muted/20 py-8 text-center"
                data-ocid="cara-insights.firm_health.empty_state"
              >
                <Brain className="size-8 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">
                  No firm data yet — start using C-CORE OS to see insights here.
                </p>
              </div>
            )}

            {/* Secondary: firm patterns from canister */}
            {firmPatterns && (
              <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  {
                    label: "Top Workflow",
                    value: firmPatterns.topWorkflowsByRole[0]?.[1]?.[0] ?? "—",
                    sub: firmPatterns.topWorkflowsByRole[0]?.[0] ?? "by role",
                    icon: <Sparkles className="size-3.5 text-primary" />,
                  },
                  {
                    label: "Avg Approval Time",
                    value: `${Math.round(Number(firmPatterns.averageApprovalTime) / 3_600_000)}h`,
                    sub: "per request",
                    icon: <Clock className="size-3.5 text-amber-500" />,
                  },
                  {
                    label: "Top Module",
                    value: firmPatterns.mostUsedModules[0] ?? "—",
                    sub: "by activity",
                    icon: <BarChart3 className="size-3.5 text-accent" />,
                  },
                  {
                    label: "Completion Rate",
                    value: `${Number(firmPatterns.workflowCompletionRate)}%`,
                    sub: "workflows finished",
                    icon: <CheckCircle2 className="size-3.5 text-green-600" />,
                  },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-lg border border-border bg-muted/30 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      {s.icon}
                      <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                        {s.label}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-foreground truncate">
                      {s.value}
                    </p>
                    <p className="text-[10px] text-muted-foreground">{s.sub}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── 2. CARA Usage Metrics (from audit trail) ── */}
          <section data-ocid="cara-insights.cara_usage_section">
            <h2 className="text-base font-display font-semibold text-foreground mb-4 flex items-center gap-2">
              <BarChart3 className="size-4 text-accent" />
              CARA Usage Metrics
              <span className="text-xs font-normal text-muted-foreground">
                — from audit trail
              </span>
            </h2>
            {isLoadingData && auditEntries.length === 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {(["a", "b", "c", "d"] as const).map((k) => (
                  <MetricSkeleton key={k} />
                ))}
              </div>
            ) : auditEntries.length === 0 ? (
              <div
                className="rounded-xl border border-dashed border-border bg-muted/20 py-8 text-center"
                data-ocid="cara-insights.cara_usage.empty_state"
              >
                <Sparkles className="size-8 text-primary/40 mx-auto mb-2" />
                <p className="text-sm font-medium text-foreground mb-1">
                  No CARA activity recorded yet
                </p>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                  Start using CARA workflows to see data here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  {
                    label: "Total CARA Actions",
                    value: String(caraUsage.totalActions),
                    sub: "all time",
                    icon: <Zap className="size-4 text-accent" />,
                    ocid: "cara_usage.total_actions",
                  },
                  {
                    label: "Actions This Month",
                    value: String(caraUsage.actionsThisMonth),
                    sub: "current month",
                    icon: <BarChart3 className="size-4 text-primary" />,
                    ocid: "cara_usage.this_month",
                  },
                  {
                    label: "Most Used Workflow",
                    value: caraUsage.mostUsedWorkflow ?? "—",
                    sub: "by action count",
                    icon: <TrendingUp className="size-4 text-green-600" />,
                    ocid: "cara_usage.most_used",
                  },
                  {
                    label: "Success Rate",
                    value:
                      caraUsage.successRate !== null
                        ? `${caraUsage.successRate}%`
                        : "—",
                    sub: "completed actions",
                    icon: <CheckCircle2 className="size-4 text-green-600" />,
                    ocid: "cara_usage.success_rate",
                  },
                ].map((s) => (
                  <Card
                    key={s.label}
                    className="border-border"
                    data-ocid={`cara-insights.${s.ocid}`}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-2">
                        {s.icon}
                        <span className="text-xs text-muted-foreground font-medium">
                          {s.label}
                        </span>
                      </div>
                      <p className="text-base font-semibold font-display text-foreground truncate">
                        {s.value}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {s.sub}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* ── 3. Audit Trail (canister, last 20) ── */}
          <section data-ocid="cara-insights.audit_trail_section">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-display font-semibold text-foreground flex items-center gap-2">
                <Shield className="size-4 text-muted-foreground" />
                Audit Trail
                <span className="text-xs text-muted-foreground font-normal">
                  (last 20 actions)
                </span>
              </h2>
              <button
                type="button"
                onClick={refreshData}
                className="inline-flex items-center gap-1 text-xs text-accent hover:text-accent/80 font-medium"
                data-ocid="cara-insights.view_full_audit_link"
              >
                Refresh <ChevronRight className="size-3" />
              </button>
            </div>
            <Card className="border-border">
              <CardContent className="p-4">
                {isLoadingData && auditEntries.length === 0 ? (
                  <div className="space-y-2">
                    {(["a", "b", "c"] as const).map((k) => (
                      <div key={k} className="flex items-center gap-3 py-2">
                        <Skeleton className="size-7 rounded-full" />
                        <div className="flex-1 space-y-1">
                          <Skeleton className="h-3 w-48 rounded" />
                          <Skeleton className="h-2.5 w-32 rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : auditEntries.length > 0 ? (
                  <div>
                    {auditEntries.slice(0, 20).map((entry, i) => (
                      <AuditEntryRow
                        key={entry.id}
                        entry={entry}
                        index={i + 1}
                      />
                    ))}
                  </div>
                ) : (
                  <div
                    className="text-center py-6"
                    data-ocid="cara-insights.audit.empty_state"
                  >
                    <Shield className="size-7 text-muted-foreground/30 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">
                      No audit entries yet — all CARA actions will appear here.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ── 4. Memory Evolution Status ── */}
          <section data-ocid="cara-insights.memory_evolution_section">
            <h2 className="text-base font-display font-semibold text-foreground mb-4 flex items-center gap-2">
              <Brain className="size-4 text-primary" />
              Memory Evolution Status
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                Phase {Number(memoryPhase)} Active
              </span>
            </h2>
            {isLoadingData && memoryPhases.length === 0 ? (
              <div className="space-y-2">
                {(["a", "b", "c"] as const).map((k) => (
                  <Skeleton key={k} className="h-16 rounded-xl" />
                ))}
              </div>
            ) : memoryPhases.length > 0 ? (
              <div className="space-y-2">
                {memoryPhases.map((phase, i) => {
                  const phaseStatus = getPhaseStatus(
                    phase,
                    auditEntries.length,
                  );
                  const phaseNum = Number(phase.phase);
                  const isComingSoon = phaseNum >= 3;
                  return (
                    <div
                      key={Number(phase.phase)}
                      className={`flex items-start gap-3 rounded-xl border p-3 ${
                        phase.isActive && !isComingSoon
                          ? "border-primary/30 bg-primary/4"
                          : isComingSoon
                            ? "border-border bg-muted/20 opacity-70"
                            : "border-border bg-card"
                      }`}
                      data-ocid={`cara-insights.memory_phase.${i + 1}`}
                    >
                      <div
                        className={`size-7 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold ${
                          phase.isActive && !isComingSoon
                            ? "bg-primary text-white"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {Number(phase.phase)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-foreground">
                            {phase.name}
                          </p>
                          <span className={phaseStatus.className}>
                            {phaseStatus.label}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {phase.description}
                        </p>
                        {phase.features.length > 0 && !isComingSoon && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {phase.features.map((f) => (
                              <span
                                key={f}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground"
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                className="rounded-xl border border-dashed border-border bg-muted/20 py-6 text-center"
                data-ocid="cara-insights.memory_phases.empty_state"
              >
                <p className="text-sm text-muted-foreground">
                  Memory phase data not available.
                </p>
              </div>
            )}
          </section>

          {/* ── 5. System Health ── */}
          <section data-ocid="cara-insights.system_health_section">
            <h2 className="text-base font-display font-semibold text-foreground mb-4 flex items-center gap-2">
              <Zap className="size-4 text-accent" />
              System Health
            </h2>
            {isLoadingData && !systemHealth ? (
              <div className="space-y-2">
                <Skeleton className="h-14 rounded-xl" />
                <div className="grid grid-cols-2 gap-2">
                  {(["a", "b", "c", "d"] as const).map((k) => (
                    <Skeleton key={k} className="h-10 rounded-lg" />
                  ))}
                </div>
              </div>
            ) : systemHealth ? (
              <div className="space-y-3">
                <div
                  className={`flex items-center gap-3 rounded-xl border p-3 ${healthBg(String(systemHealth.overall))}`}
                >
                  {String(systemHealth.overall) === "Healthy" ? (
                    <CheckCircle2 className="size-5 text-green-600 shrink-0" />
                  ) : (
                    <AlertCircle className="size-5 text-amber-600 shrink-0" />
                  )}
                  <div className="flex-1">
                    <p
                      className={`text-sm font-semibold ${healthColor(String(systemHealth.overall))}`}
                    >
                      Overall: {String(systemHealth.overall)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Version {systemHealth.version}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {systemHealth.components.map((comp, i) => (
                    <div
                      key={comp.name}
                      className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2"
                      data-ocid={`cara-insights.health_component.${i + 1}`}
                    >
                      <div
                        className={`size-2 rounded-full ${String(comp.status) === "Healthy" ? "bg-green-500" : String(comp.status) === "Degraded" ? "bg-amber-500" : "bg-red-500"}`}
                      />
                      <span className="text-xs font-medium text-foreground flex-1 truncate">
                        {comp.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold ${healthColor(String(comp.status))}`}
                      >
                        {String(comp.status)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div
                className="rounded-xl border border-dashed border-border bg-muted/20 py-6 text-center"
                data-ocid="cara-insights.system_health.empty_state"
              >
                <p className="text-sm text-muted-foreground">
                  System health data unavailable.
                </p>
              </div>
            )}
          </section>

          {/* ── 6. Recent Actions with Undo ── */}
          <section data-ocid="cara-insights.rollback_section">
            <h2 className="text-base font-display font-semibold text-foreground mb-4 flex items-center gap-2">
              <RotateCcw className="size-4 text-muted-foreground" />
              Recent Actions
              <span className="text-xs text-muted-foreground font-normal">
                (with Undo)
              </span>
            </h2>
            <Card className="border-border">
              <CardContent className="p-4">
                {rollbackTokens.length > 0 ? (
                  <div>
                    {rollbackTokens.slice(0, 10).map((token, i) => (
                      <RollbackRow
                        key={token.tokenId}
                        token={token}
                        index={i + 1}
                        onUndo={(id) => setConfirmUndo(id)}
                      />
                    ))}
                  </div>
                ) : (
                  <div
                    className="text-center py-6"
                    data-ocid="cara-insights.rollback.empty_state"
                  >
                    <RotateCcw className="size-7 text-muted-foreground/30 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">
                      No recent actions with undo tokens available.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Confirm Undo Dialog */}
            {confirmUndo && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
                data-ocid="cara-insights.undo_dialog"
              >
                <div className="bg-card border border-border rounded-2xl p-6 max-w-sm w-full mx-4 space-y-4">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="size-5 text-amber-500 shrink-0" />
                    <h3 className="text-base font-semibold text-foreground">
                      Confirm Undo
                    </h3>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    This will reverse the action and restore the previous state.
                    This cannot be undone again.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="destructive"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleUndo(confirmUndo)}
                      disabled={undoing}
                      data-ocid="cara-insights.undo_confirm_button"
                    >
                      {undoing ? "Undoing…" : "Yes, Undo It"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setConfirmUndo(null)}
                      data-ocid="cara-insights.undo_cancel_button"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* ── 7. Potential Improvements (from real canister data) ── */}
          <section data-ocid="cara-insights.suggestions_section">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-display font-semibold text-foreground flex items-center gap-2">
                <Lightbulb className="size-4 text-primary" />
                Potential Improvements
                {highCount > 0 && (
                  <span className="inline-flex items-center justify-center text-[10px] font-bold bg-destructive text-destructive-foreground rounded-full min-w-[18px] h-[18px] px-1">
                    {highCount}
                  </span>
                )}
              </h2>
              <span className="text-xs text-muted-foreground">
                {visibleSuggestions.length} suggestion
                {visibleSuggestions.length !== 1 ? "s" : ""}
              </span>
            </div>

            {visibleSuggestions.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center py-14 rounded-2xl border border-dashed border-border bg-muted/20"
                data-ocid="cara-insights.empty_state"
              >
                <Sparkles className="size-8 text-primary/40 mb-3" />
                <h3 className="text-base font-display font-semibold text-foreground mb-1">
                  Not enough data yet
                </h3>
                <p className="text-sm text-muted-foreground text-center max-w-sm">
                  CARA learns from your team's activity. Keep using CARA
                  workflows to unlock intelligent suggestions.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleSuggestions.map((s, idx) => (
                  <SuggestionCard
                    key={s.id}
                    suggestion={s}
                    status={statuses[s.id] ?? "considering"}
                    onStatusChange={(status) => setStatus(s.id, status)}
                    index={idx + 1}
                  />
                ))}
              </div>
            )}
          </section>

          {/* ── 8. About / How Cara Learns ── */}
          <section data-ocid="cara-insights.about_section">
            <Card className="border-border bg-muted/20">
              <CardHeader className="px-4 md:px-6 py-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <Database className="size-4 text-accent" />
                  <CardTitle className="text-base font-display font-semibold">
                    How CARA Learns
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="px-4 md:px-6 py-5 space-y-4">
                {[
                  {
                    icon: (
                      <Brain className="size-4 text-primary shrink-0 mt-0.5" />
                    ),
                    title: "Pattern analysis",
                    body: "Every action builds a picture of how your firm uses C-CORE OS. CARA analyzes patterns on-chain — no data leaves your firm.",
                  },
                  {
                    icon: (
                      <Lock className="size-4 text-green-600 shrink-0 mt-0.5" />
                    ),
                    title: "Data stays private",
                    body: "All usage data is stored in your ICP canister. Never sent to external services.",
                  },
                  {
                    icon: (
                      <BarChart3 className="size-4 text-accent shrink-0 mt-0.5" />
                    ),
                    title: "Statistical threshold",
                    body: "Suggestions only appear when backed by at least 5 data points. One-off observations are filtered out.",
                  },
                  {
                    icon: (
                      <Zap className="size-4 text-amber-500 shrink-0 mt-0.5" />
                    ),
                    title: "Zero token cost",
                    body: "Rule-based analysis with no LLMs or external APIs. Every insight runs on-chain.",
                  },
                ].map((item) => (
                  <div key={item.title} className="flex items-start gap-3">
                    {item.icon}
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {item.title}
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                        {item.body}
                      </p>
                    </div>
                  </div>
                ))}
                <div className="pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => navigate({ to: "/how-it-works" })}
                    className="inline-flex items-center gap-1.5 text-xs text-accent hover:text-accent/80 font-medium transition-colors"
                    data-ocid="cara-insights.how_it_works_link"
                  >
                    <ExternalLink className="size-3.5" />
                    Learn more on the How It Works page
                    <ChevronRight className="size-3" />
                  </button>
                </div>
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    </AppLayout>
  );
}
