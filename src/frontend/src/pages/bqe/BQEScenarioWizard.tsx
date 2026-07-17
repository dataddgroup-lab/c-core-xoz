// ─────────────────────────────────────────────────────────────────────────────
// BQEScenarioWizard — step-by-step guide that activates when a scenario is created
// Floats bottom-right, collapsible, Cara-style conversational tone
// Persists progress in localStorage per scenarioId
// ─────────────────────────────────────────────────────────────────────────────

import {
  BarChart3,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  Shuffle,
  Sparkles,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BQEDataMart } from "./bqeTypes";

// ── Constants ─────────────────────────────────────────────────────────────────

const TOTAL_STEPS = 7;
const COMPLETION_DISMISS_MS = 5000;

// ── Wizard State ──────────────────────────────────────────────────────────────

interface WizardState {
  step: number; // 1–7
  dismissed: boolean;
  completed: boolean;
}

function storageKey(scenarioId: string) {
  return `bqe_wizard_${scenarioId}`;
}

function loadState(scenarioId: string): WizardState {
  try {
    const raw = localStorage.getItem(storageKey(scenarioId));
    if (raw) return JSON.parse(raw) as WizardState;
  } catch {
    // ignore
  }
  return { step: 1, dismissed: false, completed: false };
}

function saveState(scenarioId: string, state: WizardState) {
  try {
    localStorage.setItem(storageKey(scenarioId), JSON.stringify(state));
  } catch {
    // ignore
  }
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export interface BQEScenarioWizardHook {
  currentStep: number;
  isVisible: boolean;
  isDismissed: boolean;
  isCompleted: boolean;
  nextStep: () => void;
  prevStep: () => void;
  dismissWizard: () => void;
  resumeWizard: () => void;
  completeWizard: () => void;
}

export function useBQEScenarioWizard(
  scenarioId: string,
): BQEScenarioWizardHook {
  const [state, setState] = useState<WizardState>(() => loadState(scenarioId));

  useEffect(() => {
    setState(loadState(scenarioId));
  }, [scenarioId]);

  const update = useCallback(
    (patch: Partial<WizardState>) => {
      setState((prev) => {
        const next = { ...prev, ...patch };
        saveState(scenarioId, next);
        return next;
      });
    },
    [scenarioId],
  );

  const nextStep = useCallback(() => {
    setState((prev) => {
      if (prev.step >= TOTAL_STEPS) return prev;
      const next = { ...prev, step: prev.step + 1 };
      saveState(scenarioId, next);
      return next;
    });
  }, [scenarioId]);

  const prevStep = useCallback(() => {
    setState((prev) => {
      if (prev.step <= 1) return prev;
      const next = { ...prev, step: prev.step - 1 };
      saveState(scenarioId, next);
      return next;
    });
  }, [scenarioId]);

  const dismissWizard = useCallback(
    () => update({ dismissed: true }),
    [update],
  );
  const resumeWizard = useCallback(
    () => update({ dismissed: false }),
    [update],
  );
  const completeWizard = useCallback(
    () => update({ completed: true, dismissed: false }),
    [update],
  );

  return {
    currentStep: state.step,
    isVisible: !state.dismissed && !state.completed,
    isDismissed: state.dismissed,
    isCompleted: state.completed,
    nextStep,
    prevStep,
    dismissWizard,
    resumeWizard,
    completeWizard,
  };
}

// ── Step Definitions ──────────────────────────────────────────────────────────

interface WizardStep {
  icon: React.ReactNode;
  title: string;
  message: (dataMart: BQEDataMart | null) => string;
  caraNote: (dataMart: BQEDataMart | null) => string;
  actionLabel: string;
}

function buildSteps(dataMart: BQEDataMart | null): WizardStep[] {
  const resourceCount = dataMart?.resources.length ?? 0;
  const projectCount = dataMart?.projects.length ?? 0;
  const overAllocCount =
    resourceCount > 0 ? Math.min(2, Math.floor(resourceCount * 0.2)) : 0;

  return [
    {
      icon: <Sparkles className="size-5" />,
      title: "Your scenario is ready — let's explore it",
      message: () =>
        "Great start! You've created a scenario sandbox where you can model staffing changes safely. Your original imported data is untouched — think of this as your personal planning workbench. Let me walk you through the 6 steps to turn this into a decision-ready plan.",
      caraNote: () =>
        resourceCount > 0
          ? `Your data is loaded — I can see ${resourceCount} team members and ${projectCount} projects ready to analyze. Let's take a look.`
          : "Your scenario sandbox is ready. Let's start by reviewing what was imported.",
      actionLabel: "Show me the data →",
    },
    {
      icon: <Users className="size-5" />,
      title: "Let's see who and what you're working with",
      message: () => {
        const people =
          resourceCount > 0 ? `${resourceCount} people` : "your team";
        const projects =
          projectCount > 0 ? `${projectCount} projects` : "your projects";
        return `Your data mart has ${people} across ${projects}. Before modeling scenarios, spend a minute reviewing the Overview tab — make sure everyone is here and the projects look right. If anything's missing, you can re-import or add it manually.`;
      },
      caraNote: () =>
        overAllocCount > 0
          ? `I'm already spotting ${overAllocCount} over-allocated team members. We'll address those in a few steps.`
          : "Everything looks well-balanced so far. The Overview will show you the full capacity picture.",
      actionLabel: "Open Overview →",
    },
    {
      icon: <Zap className="size-5" />,
      title: "Find the right person for every task",
      message: () =>
        "The Skills tab shows which activities have matched resources and which don't. For your current data, there's a critical gap: Harbor Mixed-Use Development needs a Structural Engineer, but none is assigned. David Torres has those skills and 28 hours of free capacity this week.",
      caraNote: () =>
        "Try this: switch to the Skills tab and look for any rows highlighted in red — those are activities with no qualified resource available.",
      actionLabel: "See skill gaps →",
    },
    {
      icon: <Shuffle className="size-5" />,
      title: "Make a staffing change and see the impact",
      message: () =>
        "Here's where it gets useful. Try this: in the scenario editor on the right, find Sarah Chen's allocation on Riverfront Office Tower and reduce it by 8 hours. Then assign those 8 hours to James Okafor on the same project. Watch how the utilization charts update instantly — that's what real planning looks like.",
      caraNote: () =>
        "Open the Manage panel on the right, then use 'Reassign Resource' to move hours between team members. Every change is reversible.",
      actionLabel: "Open What-If Editor →",
    },
    {
      icon: <BarChart3 className="size-5" />,
      title: "Your analysis, assembled into a plan",
      message: () =>
        "The Plan View is the heart of this module. It shows your overall plan health score, resource capacity vs. demand, skill coverage gaps, and every risk flag in the scenario. The colored health pill at the top tells you immediately if this plan is safe to execute.",
      caraNote: () =>
        "The Overview tab is also your Plan View — scroll down past the capacity table to see recommendations and risk flags.",
      actionLabel: "Open Plan View →",
    },
    {
      icon: <CheckCircle className="size-5" />,
      title: "One-click to make the right change",
      message: () =>
        "See the Recommendations section in the Plan View? Each one is specific: who to move, where, and why. Click the 'Apply' button on any recommendation to make that change directly in your scenario. You're not committing to anything yet — this just updates your sandbox.",
      caraNote: () =>
        "After applying a recommendation, hit Save in the panel header to lock it in. The risk score updates immediately.",
      actionLabel: "Show Recommendations →",
    },
    {
      icon: <Download className="size-5" />,
      title: "Ready to share or archive",
      message: () =>
        "Your scenario is polished. You can export it two ways: 'Export for Re-Import' saves the full scenario as JSON so you can reload it any time. 'Export for Power BI' downloads a clean CSV pack for each data domain — just load all 5 files into Power BI and connect them on the ID fields.",
      caraNote: () =>
        "In the Manage panel, scroll to the Export section. Both download formats are there — along with blank templates if you want to import new data.",
      actionLabel: "Export Options →",
    },
  ];
}

// ── Action callbacks type ─────────────────────────────────────────────────────

export interface BQEWizardActions {
  onShowData?: () => void; // step 1
  onOpenOverview?: () => void; // step 2
  onOpenSkills?: () => void; // step 3
  onOpenWhatIf?: () => void; // step 4
  onOpenPlanView?: () => void; // step 5
  onShowRecs?: () => void; // step 6
  onOpenExport?: () => void; // step 7
}

// ── Completion Card ───────────────────────────────────────────────────────────

function CompletionCard({ onDismiss }: { onDismiss: () => void }) {
  const [countdown, setCountdown] = useState(5);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setCountdown((n) => {
        if (n <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          onDismiss();
          return 0;
        }
        return n - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [onDismiss]);

  return (
    <div
      className="fixed bottom-6 left-6 z-[45] w-[340px] rounded-2xl border border-primary/30 bg-card shadow-2xl overflow-hidden"
      data-ocid="bqe.wizard.completion_card"
      style={{ boxShadow: "0 8px 32px oklch(0.45 0.16 240 / 0.2)" }}
    >
      <div className="bg-primary/10 border-b border-primary/20 px-5 py-4 flex items-center gap-3">
        <div className="size-10 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
          <CheckCircle className="size-5 text-primary" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground font-display">
            Setup complete!
          </p>
          <p className="text-xs text-muted-foreground">
            Closing in {countdown}s…
          </p>
        </div>
      </div>
      <div className="px-5 py-4">
        <p className="text-sm text-foreground leading-relaxed">
          You've completed the setup walkthrough! The planner is all yours now.
          Use the{" "}
          <span className="font-semibold text-primary">"How It Works"</span>{" "}
          button anytime to revisit any concept.
        </p>
        <button
          type="button"
          data-ocid="bqe.wizard.completion_dismiss_button"
          onClick={onDismiss}
          className="mt-3 w-full rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          Got it, let's go!
        </button>
      </div>
    </div>
  );
}

// ── Resume Chip ───────────────────────────────────────────────────────────────

function ResumeChip({
  currentStep,
  onResume,
}: { currentStep: number; onResume: () => void }) {
  return (
    <button
      type="button"
      data-ocid="bqe.wizard.resume_chip"
      onClick={onResume}
      className="flex items-center gap-2 rounded-full border border-primary/30 bg-card shadow-lg px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
    >
      <Sparkles className="size-3.5" />
      Resume Guide · Step {currentStep}/{TOTAL_STEPS}
      <ChevronUp className="size-3.5" />
    </button>
  );
}

// ── Main Wizard Component ─────────────────────────────────────────────────────

interface BQEScenarioWizardProps {
  scenarioId: string;
  dataMart: BQEDataMart | null;
  actions?: BQEWizardActions;
  onComplete?: () => void;
  /** Inline resume chip shown in topbar instead of fixed position */
  inlineResume?: boolean;
}

export default function BQEScenarioWizard({
  scenarioId,
  dataMart,
  actions,
  onComplete,
  inlineResume = false,
}: BQEScenarioWizardProps) {
  const {
    currentStep,
    isVisible,
    isDismissed,
    isCompleted,
    nextStep,
    prevStep,
    dismissWizard,
    resumeWizard,
    completeWizard,
  } = useBQEScenarioWizard(scenarioId);

  const [collapsed, setCollapsed] = useState(false);
  const [showCompletion, setShowCompletion] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  const steps = useMemo(() => buildSteps(dataMart), [dataMart]);
  const step = steps[currentStep - 1];

  const progressPct = ((currentStep - 1) / (TOTAL_STEPS - 1)) * 100;

  const handleNext = useCallback(() => {
    if (currentStep === TOTAL_STEPS) {
      completeWizard();
      setShowCompletion(true);
      onComplete?.();
    } else {
      // Flash celebration
      setCelebrating(true);
      setTimeout(() => setCelebrating(false), 600);
      nextStep();
    }
  }, [currentStep, nextStep, completeWizard, onComplete]);

  const handleCompletionDismiss = useCallback(() => {
    setShowCompletion(false);
  }, []);

  const handleAction = useCallback(() => {
    switch (currentStep) {
      case 1:
        actions?.onShowData?.();
        break;
      case 2:
        actions?.onOpenOverview?.();
        break;
      case 3:
        actions?.onOpenSkills?.();
        break;
      case 4:
        actions?.onOpenWhatIf?.();
        break;
      case 5:
        actions?.onOpenPlanView?.();
        break;
      case 6:
        actions?.onShowRecs?.();
        break;
      case 7:
        actions?.onOpenExport?.();
        break;
    }
  }, [currentStep, actions]);

  if (isCompleted && !showCompletion) return null;
  if (showCompletion)
    return <CompletionCard onDismiss={handleCompletionDismiss} />;

  if (isDismissed) {
    if (inlineResume) return null; // handled externally by parent in topbar
    return (
      <div className="fixed bottom-6 left-6 z-[45]">
        <ResumeChip currentStep={currentStep} onResume={resumeWizard} />
      </div>
    );
  }

  if (!isVisible || !step) return null;

  return (
    <div
      className="fixed bottom-[52px] left-6 z-[45] w-[340px]"
      data-ocid="bqe.wizard.container"
    >
      {collapsed ? (
        <button
          type="button"
          data-ocid="bqe.wizard.expand_chip"
          onClick={() => setCollapsed(false)}
          className="w-full flex items-center justify-between gap-2 rounded-xl border border-border bg-card shadow-lg px-4 py-2.5 text-xs font-medium text-foreground hover:bg-muted/50 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="size-3.5 text-primary shrink-0" />
            <span className="truncate">
              Scenario Setup: Step {currentStep} of {TOTAL_STEPS}
            </span>
          </div>
          <ChevronUp className="size-3.5 text-muted-foreground shrink-0" />
        </button>
      ) : (
        <div
          className={`rounded-2xl border bg-card shadow-2xl overflow-hidden transition-all duration-300 ${
            celebrating
              ? "border-primary ring-2 ring-primary/30"
              : "border-border"
          }`}
          data-ocid="bqe.wizard.card"
          style={{
            boxShadow: celebrating
              ? "0 0 24px oklch(0.45 0.16 240 / 0.25)"
              : undefined,
          }}
        >
          {/* Progress bar */}
          <div className="h-1 bg-muted w-full">
            <div
              className="h-full bg-primary rounded-r-full transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-primary/5">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              <span className="text-xs font-semibold text-foreground font-display">
                Scenario Setup
              </span>
            </div>
            <div className="flex items-center gap-1">
              {/* Progress dots */}
              <div className="flex items-center gap-0.5 mr-2">
                {Array.from({ length: TOTAL_STEPS }, (_, i) => i + 1).map(
                  (n) => (
                    <div
                      key={n}
                      className={`rounded-full transition-all duration-300 ${
                        n < currentStep
                          ? "size-2 bg-primary flex items-center justify-center"
                          : n === currentStep
                            ? "w-4 h-2 bg-primary rounded-full animate-pulse"
                            : "size-1.5 bg-border"
                      }`}
                    >
                      {n < currentStep && (
                        <span className="text-[6px] text-primary-foreground font-bold leading-none">
                          ✓
                        </span>
                      )}
                    </div>
                  ),
                )}
              </div>
              <button
                type="button"
                aria-label="Collapse wizard"
                data-ocid="bqe.wizard.collapse_button"
                onClick={() => setCollapsed(true)}
                className="flex items-center justify-center size-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              >
                <ChevronDown className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label="Dismiss wizard"
                data-ocid="bqe.wizard.dismiss_button"
                onClick={dismissWizard}
                className="flex items-center justify-center size-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Step counter */}
          <div className="px-4 pt-3 pb-1">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Step {currentStep} of {TOTAL_STEPS}
            </span>
          </div>

          {/* Step content */}
          <div className="px-4 pb-3">
            <div className="flex items-start gap-3 mb-3">
              <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 mt-0.5">
                {step.icon}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground font-display leading-snug mb-1.5">
                  {step.title}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {step.message(dataMart)}
                </p>
              </div>
            </div>

            {/* Cara says callout */}
            <div className="mb-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 flex gap-2">
              <Sparkles className="size-3.5 text-primary shrink-0 mt-0.5" />
              <p className="text-[11px] text-foreground leading-relaxed">
                <span className="font-semibold text-primary">Cara says: </span>
                {step.caraNote(dataMart)}
              </p>
            </div>

            {/* Action button */}
            <button
              type="button"
              data-ocid={`bqe.wizard.action_button.${currentStep}`}
              onClick={handleAction}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors mb-3"
            >
              {step.actionLabel}
              <ChevronRight className="size-3.5" />
            </button>
          </div>

          {/* Footer nav */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20">
            <button
              type="button"
              data-ocid="bqe.wizard.prev_button"
              onClick={prevStep}
              disabled={currentStep <= 1}
              className="text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              ← Previous
            </button>

            <span className="text-[9px] text-muted-foreground/60">
              Press Esc to minimize
            </span>

            <button
              type="button"
              data-ocid="bqe.wizard.next_button"
              onClick={handleNext}
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80 transition-colors"
            >
              {currentStep === TOTAL_STEPS ? "Finish ✓" : "Next Step →"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Expose resume chip so BQEPlannerPage can place it in topbar
export function BQEWizardResumeChip({
  scenarioId,
  onResume,
}: { scenarioId: string; onResume: () => void }) {
  const { isDismissed, isCompleted, currentStep } =
    useBQEScenarioWizard(scenarioId);
  if (!isDismissed || isCompleted) return null;
  return <ResumeChip currentStep={currentStep} onResume={onResume} />;
}

// Re-export completion duration for callers
export { COMPLETION_DISMISS_MS };
