/**
 * ScenarioBriefingModal — personalized login-time briefing for users
 * impacted by an applied scenario. Shows role-scoped changes.
 * Uses app CSS variable-based colors (no hardcoded navy/cyan/hex).
 */

import { useAgent } from "@/components/IntelligentGuideAgent";
import type { UserRole } from "@/contexts/AuthContext";
import {
  Calendar,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  FolderOpen,
  TrendingUp,
  Users,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface UserSpecificChange {
  type: "allocation" | "project" | "budget" | "staffing";
  icon: string;
  description: string;
}

export interface BriefingData {
  id: string;
  scenarioName: string;
  appliedBy: string;
  appliedAt: string;
  changes: UserSpecificChange[];
  dismissed: boolean;
  dontShowAgain: boolean;
  userId: string;
  userRole: UserRole;
}

export interface ScenarioBriefingModalProps {
  briefings: BriefingData[];
  onDismiss: (id: string) => void;
  onDontShowAgain: (id: string) => void;
}

// ── Change type icon map ───────────────────────────────────────────────────────

function ChangeIcon({ type }: { type: UserSpecificChange["type"] }) {
  const cls = "size-5 shrink-0";
  switch (type) {
    case "allocation":
      return <Clock className={`${cls} text-primary`} />;
    case "project":
      return <FolderOpen className={`${cls} text-primary`} />;
    case "budget":
      return <DollarSign className={`${cls} text-success`} />;
    case "staffing":
      return <Users className={`${cls} text-warning`} />;
  }
}

// ── Action item icon map ───────────────────────────────────────────────────────

const ICON_MAP: Record<string, React.ReactNode> = {
  clock: <Clock className="size-4" />,
  calendar: <Calendar className="size-4" />,
  trending_up: <TrendingUp className="size-4" />,
  users: <Users className="size-4" />,
  folder: <FolderOpen className="size-4" />,
  zap: <Zap className="size-4" />,
  check: <CheckCircle className="size-4" />,
};

function ActionIcon({ icon }: { icon: string }) {
  return (
    <span className="text-primary">
      {ICON_MAP[icon] ?? <Zap className="size-4" />}
    </span>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

// ── Next Actions section ───────────────────────────────────────────────────────

function NextActionsSection() {
  const { nextActions } = useAgent();
  const top3 = nextActions.slice(0, 3);

  return (
    <div className="px-6 py-4 border-t border-border">
      <div className="flex items-center gap-2 mb-3">
        <TrendingUp className="size-4 text-primary shrink-0" />
        <span className="text-xs font-bold text-foreground uppercase tracking-wider">
          What to do next
        </span>
      </div>

      {top3.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <CheckCircle className="size-4 text-success shrink-0" />
          You're all set to get started!
        </div>
      ) : (
        <div className="space-y-2">
          {top3.map((action, i) => (
            <motion.div
              key={action.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="flex items-start gap-3 rounded-lg border border-primary/20 bg-primary/5 p-3"
            >
              <div className="size-7 rounded-md bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                <ActionIcon icon={action.icon} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground leading-tight truncate">
                  {action.label}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-2">
                  {action.description}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main Modal ────────────────────────────────────────────────────────────────

export default function ScenarioBriefingModal({
  briefings,
  onDismiss,
  onDontShowAgain,
}: ScenarioBriefingModalProps) {
  const [index, setIndex] = useState(0);

  // Filter to only pending briefings
  const pending = briefings.filter((b) => !b.dismissed && !b.dontShowAgain);
  const briefing = pending[index];

  if (!briefing) return null;

  const total = pending.length;
  const hasNext = index < total - 1;
  const hasPrev = index > 0;
  const greeting = getGreeting();

  return (
    <div
      className="fixed inset-0 z-[400] flex items-center justify-center p-4"
      data-ocid="scenario-briefing.dialog"
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
        onClick={() => onDismiss(briefing.id)}
      />

      {/* Modal card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full rounded-2xl overflow-hidden bg-card/95 backdrop-blur-lg border border-border shadow-2xl"
        style={{ maxWidth: "min(90vw, 520px)" }}
      >
        {/* Top primary accent bar */}
        <div className="h-1 shrink-0 bg-primary rounded-t-2xl" />

        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-border">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              {/* Greeting */}
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
                {greeting} —
              </div>
              <h2 className="text-lg font-bold text-foreground leading-tight">
                Here's what changed while you were away
              </h2>
              <p className="text-sm text-muted-foreground mt-1.5">
                A new scenario was applied by{" "}
                <span className="font-semibold text-foreground">
                  {briefing.appliedBy}
                </span>{" "}
                on {formatDate(briefing.appliedAt)}
              </p>
              {/* Scenario badge */}
              <div className="inline-flex items-center gap-2 mt-3 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/30">
                <Zap className="size-3.5 text-primary" />
                <span className="text-sm font-semibold text-primary">
                  {briefing.scenarioName}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(briefing.id)}
              data-ocid="scenario-briefing.close_button"
              className="shrink-0 size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Dismiss briefing"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Changes list */}
        <div className="px-6 py-4 space-y-2.5 max-h-56 overflow-y-auto">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-widest mb-2">
            Changes That Affect You
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={briefing.id}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              className="space-y-2.5"
            >
              {briefing.changes.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No specific changes for your role.
                </p>
              ) : (
                briefing.changes.map((change, i) => (
                  <motion.div
                    key={`${change.type}-${i}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06 }}
                    className="flex items-start gap-3 p-3 rounded-xl bg-muted border border-border"
                  >
                    <div className="size-8 rounded-lg bg-card border border-border flex items-center justify-center shrink-0 mt-0.5">
                      <ChangeIcon type={change.type} />
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">
                      {change.description}
                    </p>
                  </motion.div>
                ))
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Next Actions section — data-aware, agent-powered */}
        <NextActionsSection />

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border">
          {/* Multi-briefing navigation */}
          {total > 1 && (
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => setIndex((i) => i - 1)}
                disabled={!hasPrev}
                data-ocid="scenario-briefing.prev_button"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="size-3.5" />
                Previous
              </button>
              <span className="text-xs text-muted-foreground num">
                {index + 1} of {total}
              </span>
              <button
                type="button"
                onClick={() => setIndex((i) => i + 1)}
                disabled={!hasNext}
                data-ocid="scenario-briefing.next_button"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Next
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-3">
            {/* Dismiss — reappears next login */}
            <button
              type="button"
              onClick={() => onDismiss(briefing.id)}
              data-ocid="scenario-briefing.dismiss_button"
              className="flex-1 py-2 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors text-sm font-medium"
            >
              Dismiss
            </button>
            {/* Got it — never show again */}
            <button
              type="button"
              onClick={() => onDontShowAgain(briefing.id)}
              data-ocid="scenario-briefing.dont_show_again_button"
              className="flex-1 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold transition-opacity hover:opacity-90"
            >
              Got it, don't show again
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
