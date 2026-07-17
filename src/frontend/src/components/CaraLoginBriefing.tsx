/**
 * CaraLoginBriefing.tsx
 * Phase 5 — Post-Login Personalised Cara Briefing
 *
 * Glassmorphism card that appears once per session after login with a warm,
 * data-aware, personalised nudge. Greeting format: "Hey [FirstName]! [nudge]."
 *
 * TIMING: Shows 1 second after mount (giving stores time to load).
 * Session-once guard lives here — not in the hook — so it fires correctly
 * after content is available, not before stores are loaded.
 *
 * Primary action:
 * - Opens Cara AI panel with the right context pre-loaded
 * - Fires cara:set-task-context so "yes" fires the right reconciliation flow
 * - Navigation-only actions route directly to the relevant page
 *
 * Auto-dismisses after 15 seconds with a visible countdown bar.
 * Glassmorphism styling with green accent glow. Never overlaps content.
 */

import { useAuth } from "@/contexts/AuthContext";
import type {
  BriefingResult,
  FirmHealthSnapshot,
  NudgeActionType,
} from "@/hooks/useCaraMemory";
import {
  markBriefingShown,
  wasBriefingShownThisSession,
} from "@/hooks/useCaraMemory";
import { useRouter } from "@tanstack/react-router";
import { BarChart3, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

// ── Constants ─────────────────────────────────────────────────────────────────

/** Delay (ms) after mount before the briefing slides in — lets stores load */
const SHOW_DELAY_MS = 1000;
/** How long the briefing stays before auto-dismissing */
const AUTO_DISMISS_MS = 15000;

// ── Helpers ───────────────────────────────────────────────────────────────────

function getSkillPromptForAction(
  actionType: NudgeActionType,
  nudgeMessage: string,
): string {
  switch (actionType) {
    case "walk_time":
      return "Help me catch up my missing time entries — walk me through it";
    case "walk_expense":
      return "Help me submit my draft expenses — walk me through it";
    case "walk_pto":
      return "Help me request PTO — walk me through it";
    case "go_to_approvals":
      return "What needs my approval right now? Go through them one at a time";
    case "go_to_projects":
      return nudgeMessage;
    case "go_to_analytics":
      return "Show me the firm health overview and what needs attention most";
    default:
      return nudgeMessage;
  }
}

function getTaskContextForAction(
  actionType: NudgeActionType,
): Record<string, unknown> | null {
  switch (actionType) {
    case "walk_time":
      return {
        taskType: "reconcile_time",
        currentStep: 0,
        totalSteps: 1,
        data: {
          missingDates: [],
          currentDayIndex: 0,
          completedDays: [],
          awaitingStep: "project",
        },
        pendingQuestion: "initiate_time_catchup",
      };
    case "walk_expense":
      return {
        taskType: "reconcile_expense",
        currentStep: 0,
        totalSteps: 1,
        data: { draftExpenseIds: [], currentIndex: 0, awaitingStep: "choice" },
        pendingQuestion: "initiate_expense_submit",
      };
    case "go_to_approvals":
      return {
        taskType: "reconcile_approvals",
        currentStep: 0,
        totalSteps: 1,
        data: { approvalItems: [], currentIndex: 0, awaitingStep: "choice" },
        pendingQuestion: "initiate_approval_review",
      };
    default:
      return null;
  }
}

// ── FirmHealthCard (Phase 5) ──────────────────────────────────────────────────

function FirmHealthCard({
  snapshot,
  onViewAnalytics,
}: {
  snapshot: FirmHealthSnapshot;
  onViewAnalytics: () => void;
}) {
  const healthColor =
    snapshot.overallHealth === "green"
      ? "text-emerald-600 dark:text-emerald-400"
      : snapshot.overallHealth === "yellow"
        ? "text-amber-600 dark:text-amber-400"
        : "text-destructive";
  const healthBg =
    snapshot.overallHealth === "green"
      ? "bg-emerald-500/8 border-emerald-500/20"
      : snapshot.overallHealth === "yellow"
        ? "bg-amber-500/8 border-amber-500/20"
        : "bg-destructive/8 border-destructive/20";
  const healthEmoji =
    snapshot.overallHealth === "green"
      ? "🟢"
      : snapshot.overallHealth === "yellow"
        ? "🟡"
        : "🔴";

  const riskItems: string[] = [];
  if (snapshot.projectsAtRisk.length > 0) {
    const p = snapshot.projectsAtRisk[0]!;
    riskItems.push(`${p.name} — ${p.budgetUsedPct}% of budget`);
  }
  if (snapshot.overAllocatedPeople.length > 0) {
    const p = snapshot.overAllocatedPeople[0]!;
    riskItems.push(
      `${p.name} over-allocated by ${p.allocatedHours - p.capacityHours}h`,
    );
  }
  if (snapshot.pendingApprovalsTotal > 0) {
    riskItems.push(`${snapshot.pendingApprovalsTotal} approvals waiting`);
  }

  return (
    <div
      className={`mx-4 mb-3 rounded-xl border p-2.5 ${healthBg}`}
      data-ocid="cara-login-briefing.firm_health_card"
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <BarChart3 className="size-3 text-muted-foreground shrink-0" />
          <span className="text-[10px] font-semibold text-foreground uppercase tracking-wide">
            Firm Health
          </span>
        </div>
        <span className={`text-[11px] font-bold tabular-nums ${healthColor}`}>
          {healthEmoji} {snapshot.healthScore}/100
        </span>
      </div>
      {riskItems.length > 0 && (
        <ul className="space-y-0.5 mb-1.5">
          {riskItems.slice(0, 3).map((item) => (
            <li
              key={item}
              className="text-[10px] text-muted-foreground/80 flex items-start gap-1"
            >
              <span className="shrink-0">·</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={onViewAnalytics}
        data-ocid="cara-login-briefing.view_analytics_link"
        className="text-[10px] font-semibold text-accent hover:text-accent/80 transition-colors"
      >
        View full dashboard →
      </button>
    </div>
  );
}

// ── Bold formatter ────────────────────────────────────────────────────────────

function BoldText({ text }: { text: string }) {
  const parts = text.split("**");
  return (
    <>
      {parts.map((part, i) => {
        const keyStr = `${i}-${part.slice(0, 8)}`;
        return i % 2 === 0 ? (
          <span key={keyStr}>{part}</span>
        ) : (
          <strong key={keyStr} className="font-semibold text-foreground">
            {part}
          </strong>
        );
      })}
    </>
  );
}

// ── Dispatch helper ───────────────────────────────────────────────────────────

function dispatchActionEvents(
  actionType: NudgeActionType,
  nudgeMessage: string,
): void {
  window.dispatchEvent(new CustomEvent("cara:open-ai-panel"));
  const taskCtx = getTaskContextForAction(actionType);
  setTimeout(() => {
    window.dispatchEvent(
      new CustomEvent("cara:skill-prompt", {
        detail: { question: getSkillPromptForAction(actionType, nudgeMessage) },
      }),
    );
    if (taskCtx) {
      window.dispatchEvent(
        new CustomEvent("cara:set-task-context", {
          detail: { taskContext: taskCtx },
        }),
      );
    }
  }, 350);
}

// ── Main component ────────────────────────────────────────────────────────────

interface CaraLoginBriefingProps {
  briefing: BriefingResult;
}

export default function CaraLoginBriefing({
  briefing,
}: CaraLoginBriefingProps) {
  const { user } = useAuth();
  const router = useRouter();

  /**
   * visible: controls AnimatePresence exit animation
   * readyToShow: set to true after SHOW_DELAY_MS — prevents showing
   *              before stores have had a chance to load
   * alreadyShownRef: persists across re-renders; set the first time we
   *                  show so re-renders from store updates don't re-show
   */
  const [visible, setVisible] = useState(false);
  const [readyToShow, setReadyToShow] = useState(false);
  const [progressPct, setProgressPct] = useState(100);
  const startRef = useRef<number>(Date.now());
  const rafRef = useRef<number | null>(null);
  const shownOnceRef = useRef(false);

  // After 1 second, flip readyToShow so briefing can appear
  useEffect(() => {
    const t = setTimeout(() => setReadyToShow(true), SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  // When ready and content available, show (once per session)
  useEffect(() => {
    if (!readyToShow) return;
    if (!user) return;
    if (shownOnceRef.current) return;
    if (wasBriefingShownThisSession(user.id)) return;
    // hasContent: briefing has a real nudge to show
    if (!briefing.hasContent && !briefing.shouldShow) return;
    // Don't show if still loading and no local content
    if (briefing.isLoading && !briefing.primaryNudge) return;

    shownOnceRef.current = true;
    setVisible(true);
    startRef.current = Date.now();
  }, [
    readyToShow,
    user,
    briefing.hasContent,
    briefing.shouldShow,
    briefing.isLoading,
    briefing.primaryNudge,
  ]);

  // Animate countdown bar — only when visible
  useEffect(() => {
    if (!visible) return;

    function tick() {
      const elapsed = Date.now() - startRef.current;
      const remaining = Math.max(0, 100 - (elapsed / AUTO_DISMISS_MS) * 100);
      setProgressPct(remaining);
      if (remaining > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        handleDismiss();
      }
    }

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    if (user) markBriefingShown(user.id);
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
  }, [user]);

  const handlePrimaryAction = useCallback(() => {
    if (!briefing.primaryNudge) return;
    handleDismiss();

    const { actionType, routeHint } = briefing.primaryNudge;

    if (actionType === "go_to_projects" || actionType === "go_to_analytics") {
      router.navigate({
        to: routeHint as Parameters<typeof router.navigate>[0]["to"],
      });
      return;
    }

    dispatchActionEvents(actionType, briefing.primaryNudge.message);
  }, [briefing.primaryNudge, handleDismiss, router]);

  const handleSecondaryAction = useCallback(
    (nudge: BriefingResult["secondaryNudges"][number]) => {
      handleDismiss();
      if (
        nudge.actionType === "go_to_projects" ||
        nudge.actionType === "go_to_analytics"
      ) {
        router.navigate({
          to: nudge.routeHint as Parameters<typeof router.navigate>[0]["to"],
        });
        return;
      }
      dispatchActionEvents(nudge.actionType, nudge.message);
    },
    [handleDismiss, router],
  );

  const handleViewAnalytics = useCallback(() => {
    handleDismiss();
    router.navigate({ to: "/analytics" });
  }, [handleDismiss, router]);

  // Don't render anything if there's no nudge to show
  if (!briefing.primaryNudge) return null;

  // Build "Hey [FirstName]!" greeting
  const heyGreeting = briefing.greeting.replace(
    /^Good (morning|afternoon|evening),\s*/i,
    "Hey ",
  );

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="cara-login-briefing"
          initial={{ x: "110%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "110%", opacity: 0 }}
          transition={{ type: "spring", damping: 26, stiffness: 260 }}
          className="fixed top-14 right-4 z-50 w-[340px] max-w-[calc(100vw-2rem)]"
          data-ocid="cara-login-briefing.card"
          aria-label="Cara personalised briefing"
          style={{
            maxHeight: "min(440px, calc(100vh - 80px))",
            overflow: "hidden",
          }}
        >
          {/* Outer glow ring */}
          <div
            className="absolute -inset-px rounded-[17px] pointer-events-none"
            style={{
              background:
                "linear-gradient(135deg, oklch(var(--accent)/0.3) 0%, transparent 50%, oklch(var(--accent)/0.15) 100%)",
            }}
            aria-hidden="true"
          />

          {/* Card */}
          <div
            className="relative overflow-hidden rounded-2xl border border-accent/30 flex flex-col"
            style={{
              maxHeight: "min(440px, calc(100vh - 80px))",
              background: "oklch(var(--card)/0.95)",
              backdropFilter: "blur(20px) saturate(1.4)",
              WebkitBackdropFilter: "blur(20px) saturate(1.4)",
            }}
          >
            {/* Decorative gradient top edge */}
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-accent/20 via-accent to-accent/20 pointer-events-none" />

            {/* Cara pulse glow (top-right corner decoration) */}
            <div
              className="absolute top-2 right-10 size-16 rounded-full pointer-events-none"
              style={{
                background:
                  "radial-gradient(circle, oklch(var(--accent)/0.12) 0%, transparent 70%)",
                animation: "pulse 3s ease-in-out infinite",
              }}
              aria-hidden="true"
            />

            {/* Scrollable content */}
            <div className="overflow-y-auto flex-1">
              {/* Header */}
              <div className="flex items-start gap-3 px-4 pt-4 pb-3">
                {/* Cara icon with glow */}
                <div className="relative flex items-center justify-center size-9 rounded-xl bg-accent/20 border border-accent/30 shrink-0 mt-0.5">
                  <Sparkles className="size-4 text-accent" />
                  <span
                    className="absolute inset-0 rounded-xl pointer-events-none"
                    style={{
                      boxShadow: "0 0 12px 2px oklch(var(--accent)/0.25)",
                    }}
                    aria-hidden="true"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-foreground leading-snug">
                    {heyGreeting}! 👋
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                    {briefing.contextSummary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Dismiss briefing"
                  data-ocid="cara-login-briefing.close_button"
                  className="flex items-center justify-center size-6 rounded-lg text-muted-foreground/60 hover:text-foreground hover:bg-muted/60 transition-colors shrink-0 mt-0.5"
                >
                  <X className="size-3.5" />
                </button>
              </div>

              {/* Primary nudge */}
              {briefing.primaryNudge && (
                <div className="px-4 pb-3">
                  <div
                    className="rounded-xl p-3 border border-accent/20"
                    style={{
                      background: "oklch(var(--accent)/0.07)",
                    }}
                    data-ocid="cara-login-briefing.primary_nudge"
                  >
                    <p className="text-[12px] text-foreground/90 leading-snug mb-3 font-medium">
                      <BoldText text={briefing.primaryNudge.message} />
                    </p>
                    <button
                      type="button"
                      onClick={handlePrimaryAction}
                      data-ocid="cara-login-briefing.primary_button"
                      className="w-full text-[11px] font-bold py-2.5 rounded-lg bg-accent text-accent-foreground hover:bg-accent/90 active:scale-[0.98] transition-all duration-150 shadow-sm"
                    >
                      {briefing.primaryNudge.actionLabel}
                    </button>
                  </div>
                </div>
              )}

              {/* Firm health card — admin/principal only */}
              {briefing.firmSnapshot && (
                <FirmHealthCard
                  snapshot={briefing.firmSnapshot}
                  onViewAnalytics={handleViewAnalytics}
                />
              )}

              {/* Secondary nudges as chips */}
              {briefing.secondaryNudges.length > 0 && (
                <div className="px-4 pb-3 flex flex-wrap gap-1.5">
                  {briefing.secondaryNudges.map((nudge) => (
                    <button
                      key={nudge.actionType}
                      type="button"
                      onClick={() => handleSecondaryAction(nudge)}
                      data-ocid={`cara-login-briefing.secondary_chip.${nudge.actionType}`}
                      className="text-[10px] font-medium px-2.5 py-1.5 rounded-full border border-border/60 bg-muted/40 text-muted-foreground hover:text-accent hover:border-accent/30 hover:bg-accent/8 transition-all duration-150"
                    >
                      {nudge.actionLabel}
                    </button>
                  ))}
                </div>
              )}

              {/* Footer */}
              <div className="px-4 pb-3 flex items-center justify-between">
                <p className="text-[9px] text-muted-foreground/50 flex items-center gap-1">
                  <span className="inline-block size-1.5 rounded-full bg-accent/60" />
                  Cara — on-chain AI, zero cost
                </p>
                <button
                  type="button"
                  onClick={() => window.open("/how-it-works", "_blank")}
                  data-ocid="cara-login-briefing.learn_how_link"
                  className="text-[9px] text-accent/60 hover:text-accent transition-colors"
                >
                  Learn how →
                </button>
              </div>
            </div>

            {/* Auto-dismiss countdown bar */}
            <div className="h-[3px] bg-muted/20 overflow-hidden shrink-0">
              <div
                className="h-full transition-none"
                style={{
                  width: `${progressPct}%`,
                  background:
                    "linear-gradient(90deg, oklch(var(--accent)/0.4), oklch(var(--accent)/0.8))",
                }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
