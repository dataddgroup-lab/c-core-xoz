import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Info,
  Lightbulb,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

type HintType = "info" | "tip" | "warning" | "success";

interface TourStep {
  title: string;
  description: string;
  action?: string;
  targetRoute?: string;
}

interface Tour {
  id: string;
  title: string;
  subtitle: string;
  role: UserRole | "all";
  icon: string;
  steps: TourStep[];
}

interface PageHint {
  id: string;
  trigger: string;
  message: string;
  type: HintType;
  dismissible: boolean;
  action?: { label: string; href: string };
}

interface GuidanceState {
  isOpen: boolean;
  activeTourId: string | null;
  currentStep: number;
  completedTours: string[];
  dismissedHints: string[];
}

interface GuidanceContextValue {
  state: GuidanceState;
  openPanel: () => void;
  closePanel: () => void;
  startTour: (tourId: string) => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  completeTour: () => void;
  dismissHint: (hintId: string) => void;
  resetAllGuidance: () => void;
  activePageHints: PageHint[];
  availableTours: Tour[];
  activeTour: Tour | null;
}

// ─── Tours Data ───────────────────────────────────────────────────────────────

const TOURS: Tour[] = [
  {
    id: "staff-onboarding",
    title: "Your Workspace",
    subtitle: "5-minute walkthrough for staff",
    role: "staff",
    icon: "👋",
    steps: [
      {
        title: "Welcome to your workspace",
        description:
          "You're looking at your dashboard. This shows your project workload, hours this week, and quick links. Let's walk through your key tools so you can hit the ground running.",
      },
      {
        title: "Log your time",
        description:
          "The Time Entry grid is your most-used screen. You'll see every project you're assigned to laid out like a weekly calendar — click any cell to log hours. Notes are required for every entry so the team knows what you worked on.",
        action: "Go to Time Entry",
        targetRoute: "/time-entry",
      },
      {
        title: "Understand your budget",
        description:
          "The sidebar in the time entry grid shows your budget status per project. Green means you're on track, amber means you're approaching your limit, and red means you've exceeded your allocated hours. Talk to your manager before you go over.",
      },
      {
        title: "Non-project time",
        description:
          "Administrative, Training, and other non-project tasks appear at the bottom of your time grid. Log these just like project time — it helps finance understand true utilization and ensures your timesheet is complete.",
      },
      {
        title: "Expenses and PTO",
        description:
          "Submit expenses from the Expenses tab (they route through a 3-step approval: you → your manager → finance). Request PTO from the PTO tab. Your manager gets notified automatically at each step.",
        action: "View Expenses",
        targetRoute: "/expenses",
      },
    ],
  },
  {
    id: "admin-onboarding",
    title: "Admin Command Center",
    subtitle: "6-step setup guide for admins",
    role: "admin",
    icon: "⚡",
    steps: [
      {
        title: "Your command center",
        description:
          "As an admin, your dashboard shows team utilization, budget health across all projects, and items at risk. Everything you need to run the firm is one click away from the sidebar.",
      },
      {
        title: "Set up resource allocation",
        description:
          "Go to Resources → Allocation Grid. For each project, assign team members and set their allocated hours from the project's contract budget. This creates the guardrails staff work within — they can't exceed their allocation without triggering a warning.",
        action: "Go to Resources",
        targetRoute: "/resources",
      },
      {
        title: "Monitor budget health",
        description:
          "In Resources → Project Budgets, you can see which projects are on track and which are at risk. Red means over budget, amber means approaching the limit. Drill down to see exactly which team member is driving the overrun.",
      },
      {
        title: "Review team utilization",
        description:
          "Resources → Team Utilization shows you who's overallocated and who has capacity. Overallocated staff show in red. You can adjust allocations directly from this view or reassign work to balance the team.",
        action: "Team Utilization",
        targetRoute: "/resources",
      },
      {
        title: "Approve requests",
        description:
          "Expense requests from your team route to you for the first approval step. PTO requests also come to you. Check the Expenses and PTO tabs for pending items — your team is waiting on your action.",
        action: "Review Expenses",
        targetRoute: "/expenses",
      },
      {
        title: "Settings and firm setup",
        description:
          "Configure your time categories, team member roles, billing rates, and firm-wide settings in the Settings tab. Set up your project contract types and fee structures here before creating new projects.",
        action: "Go to Settings",
        targetRoute: "/settings",
      },
    ],
  },
  {
    id: "pm-onboarding",
    title: "Project Manager Guide",
    subtitle: "5-step guide for project managers",
    role: "project_manager",
    icon: "📋",
    steps: [
      {
        title: "Your project overview",
        description:
          "Your dashboard shows your active projects with budget utilization and team workload at a glance. The health indicators update in real time as your team logs hours. Let's walk through what you'll use every day.",
      },
      {
        title: "Manage project allocations",
        description:
          "In Resources, you can see how contract hours are allocated to your team members across each project. If a project is trending over budget, you can adjust allocations or flag it to admin before it becomes a problem.",
        action: "View Resources",
        targetRoute: "/resources",
      },
      {
        title: "Track time entries",
        description:
          "Your team's time entries flow into the Analytics tab where you can see hours by project and by person. Drill down to see individual entries, filter by date range, and export for client reporting.",
        action: "Open Analytics",
        targetRoute: "/analytics",
      },
      {
        title: "Expense approvals",
        description:
          "When staff submit expenses, they come to you first for approval. You can approve or reject from the Expenses tab with a comment. Your finance team handles the final recording and reimbursement step.",
        action: "Review Expenses",
        targetRoute: "/expenses",
      },
      {
        title: "Watch for warnings",
        description:
          "Budget warnings appear on your dashboard automatically. If a project shows 'warning' or 'critical', investigate in the Resources tab right away — catching overruns early saves client relationships and firm profitability.",
        action: "Check Resources",
        targetRoute: "/resources",
      },
    ],
  },
];

// ─── Page Hints Data ──────────────────────────────────────────────────────────

const PAGE_HINTS: Record<string, PageHint[]> = {
  "/resources": [
    {
      id: "resources-no-allocations",
      trigger: "first-visit",
      message:
        "No allocations set yet? Click 'Add Allocation' to assign contract hours from a project to a team member. This is the first step in budget planning — without allocations, staff have no guardrails.",
      type: "info",
      dismissible: true,
      action: { label: "Learn how →", href: "/resources" },
    },
    {
      id: "resources-budget-health",
      trigger: "always",
      message:
        "Projects showing red are over their contract budget. Drill into Project Budgets to see which team member is driving the overrun. Early action prevents scope creep from becoming a billing dispute.",
      type: "warning",
      dismissible: true,
    },
  ],
  "/time-entry": [
    {
      id: "time-entry-first-visit",
      trigger: "first-visit",
      message:
        "Click any cell to log hours for that project on that day. Hours over your weekly cap show in red — talk to your manager to adjust your allocation if needed. Every cell with hours requires a note before saving.",
      type: "tip",
      dismissible: true,
    },
    {
      id: "time-entry-notes-required",
      trigger: "always",
      message:
        "Notes are mandatory for every time entry. Be specific — 'Worked on project' won't satisfy a client audit. Try 'SD-level design review with structural team, reviewed 3 load cases.'",
      type: "info",
      dismissible: true,
    },
  ],
  "/expenses": [
    {
      id: "expenses-approval-flow",
      trigger: "always",
      message:
        "Submitted expenses follow a 3-step flow: you submit → your manager approves → finance records and reimburses. You'll see the current status update automatically. Rejected expenses show the reason so you can resubmit correctly.",
      type: "info",
      dismissible: true,
    },
    {
      id: "expenses-manager-pending",
      trigger: "manager-role",
      message:
        "You have expenses pending your approval. Review each one and approve or reject with a comment. Your team is waiting — timely approvals keep morale and cash flow healthy.",
      type: "warning",
      dismissible: false,
    },
  ],
  "/analytics": [
    {
      id: "analytics-drill-down",
      trigger: "first-visit",
      message:
        "This dashboard shows revenue and hours by project and person in real time. Use the date range filters to compare periods or isolate a billing cycle. Click any chart bar to drill down into individual entries.",
      type: "tip",
      dismissible: true,
    },
  ],
  "/pto": [
    {
      id: "pto-request-flow",
      trigger: "first-visit",
      message:
        "Submit a PTO request and your manager is notified automatically. Approved time off syncs with the team calendar so everyone can plan around it. Your current balance is shown at the top of this page.",
      type: "info",
      dismissible: true,
    },
  ],
  "/projects": [
    {
      id: "projects-create-first",
      trigger: "first-visit",
      message:
        "Projects are the foundation of everything — time, expenses, budgets, and invoices all link to a project. Use 'New Project' to set up the contract type, fee, and assign your team before work begins.",
      type: "tip",
      dismissible: true,
    },
  ],
  "/dashboard": [
    {
      id: "dashboard-welcome",
      trigger: "first-visit",
      message:
        "This is your command center. The cards at the top show your most important numbers at a glance. The guidance panel (this one) is always available via the '?' button in the bottom-right if you need a walkthrough.",
      type: "success",
      dismissible: true,
    },
  ],
};

// ─── Local Storage Helpers ────────────────────────────────────────────────────

const LS_KEY = "c-core-guidance-state";

function loadPersistedState(): Pick<
  GuidanceState,
  "completedTours" | "dismissedHints"
> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return { completedTours: [], dismissedHints: [] };
    return JSON.parse(raw);
  } catch {
    return { completedTours: [], dismissedHints: [] };
  }
}

function savePersistedState(
  data: Pick<GuidanceState, "completedTours" | "dismissedHints">,
) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

// ─── Context ──────────────────────────────────────────────────────────────────

const GuidanceContext = createContext<GuidanceContextValue | null>(null);

export function GuidanceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;

  const persisted = useMemo(() => loadPersistedState(), []);

  const [state, setState] = useState<GuidanceState>({
    isOpen: false,
    activeTourId: null,
    currentStep: 0,
    completedTours: persisted.completedTours,
    dismissedHints: persisted.dismissedHints,
  });

  // Persist whenever completedTours or dismissedHints change
  useEffect(() => {
    savePersistedState({
      completedTours: state.completedTours,
      dismissedHints: state.dismissedHints,
    });
  }, [state.completedTours, state.dismissedHints]);

  const availableTours = useMemo(() => {
    if (!user) return [];
    return TOURS.filter((t) => t.role === "all" || t.role === user.role);
  }, [user]);

  const activeTour = useMemo(() => {
    if (!state.activeTourId) return null;
    return TOURS.find((t) => t.id === state.activeTourId) ?? null;
  }, [state.activeTourId]);

  const activePageHints = useMemo(() => {
    const hints = PAGE_HINTS[currentPath] ?? [];
    return hints.filter((h) => !state.dismissedHints.includes(h.id));
  }, [currentPath, state.dismissedHints]);

  const openPanel = useCallback(
    () => setState((s) => ({ ...s, isOpen: true })),
    [],
  );

  const closePanel = useCallback(
    () =>
      setState((s) => ({
        ...s,
        isOpen: false,
        activeTourId: null,
        currentStep: 0,
      })),
    [],
  );

  const startTour = useCallback((tourId: string) => {
    setState((s) => ({
      ...s,
      isOpen: false,
      activeTourId: tourId,
      currentStep: 0,
    }));
  }, []);

  const nextStep = useCallback(() => {
    setState((s) => {
      const tour = TOURS.find((t) => t.id === s.activeTourId);
      if (!tour) return s;
      if (s.currentStep >= tour.steps.length - 1) {
        // Last step — complete the tour
        return {
          ...s,
          activeTourId: null,
          currentStep: 0,
          completedTours: s.completedTours.includes(s.activeTourId ?? "")
            ? s.completedTours
            : [...s.completedTours, s.activeTourId ?? ""],
        };
      }
      return { ...s, currentStep: s.currentStep + 1 };
    });
  }, []);

  const prevStep = useCallback(() => {
    setState((s) => ({ ...s, currentStep: Math.max(0, s.currentStep - 1) }));
  }, []);

  const skipTour = useCallback(() => {
    setState((s) => ({ ...s, activeTourId: null, currentStep: 0 }));
  }, []);

  const completeTour = useCallback(() => {
    setState((s) => ({
      ...s,
      activeTourId: null,
      currentStep: 0,
      completedTours: s.completedTours.includes(s.activeTourId ?? "")
        ? s.completedTours
        : [...s.completedTours, s.activeTourId ?? ""],
    }));
  }, []);

  const dismissHint = useCallback((hintId: string) => {
    setState((s) => ({
      ...s,
      dismissedHints: [...s.dismissedHints, hintId],
    }));
  }, []);

  const resetAllGuidance = useCallback(() => {
    setState((s) => ({
      ...s,
      completedTours: [],
      dismissedHints: [],
      activeTourId: null,
      currentStep: 0,
    }));
  }, []);

  return (
    <GuidanceContext.Provider
      value={{
        state,
        openPanel,
        closePanel,
        startTour,
        nextStep,
        prevStep,
        skipTour,
        completeTour,
        dismissHint,
        resetAllGuidance,
        activePageHints,
        availableTours,
        activeTour,
      }}
    >
      {children}
    </GuidanceContext.Provider>
  );
}

export function useGuidance(): GuidanceContextValue {
  const ctx = useContext(GuidanceContext);
  if (!ctx) throw new Error("useGuidance must be used within GuidanceProvider");
  return ctx;
}

// ─── Hint Icon ────────────────────────────────────────────────────────────────

function HintIcon({ type }: { type: HintType }) {
  const map = {
    info: <Info className="size-3.5 text-accent shrink-0 mt-0.5" />,
    tip: <Lightbulb className="size-3.5 text-warning shrink-0 mt-0.5" />,
    warning: (
      <AlertTriangle className="size-3.5 text-destructive shrink-0 mt-0.5" />
    ),
    success: <CheckCircle2 className="size-3.5 text-success shrink-0 mt-0.5" />,
  };
  return map[type];
}

function hintBorderClass(type: HintType): string {
  return {
    info: "border-accent/20 bg-accent/5",
    tip: "border-warning/20 bg-warning/5",
    warning: "border-destructive/20 bg-destructive/5",
    success: "border-success/20 bg-success/5",
  }[type];
}

// ─── Tour Player (floating overlay card) ─────────────────────────────────────

function TourPlayer() {
  const { state, activeTour, nextStep, prevStep, skipTour } = useGuidance();
  const navigate = useNavigate();

  if (!activeTour) return null;

  const step = activeTour.steps[state.currentStep];
  const isFirst = state.currentStep === 0;
  const isLast = state.currentStep === activeTour.steps.length - 1;
  const progressPct = ((state.currentStep + 1) / activeTour.steps.length) * 100;

  const handleAction = () => {
    if (step.targetRoute) {
      navigate({ to: step.targetRoute as "/" });
    }
    nextStep();
  };

  return (
    <AnimatePresence>
      <motion.div
        key={`tour-step-${state.currentStep}`}
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
        className="fixed bottom-20 left-6 z-[45] w-80 guidance-overlay shadow-2xl"
        aria-label={`Tour step ${state.currentStep + 1} of ${activeTour.steps.length}`}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-4 pt-4 pb-3 border-b border-accent/10">
          <div className="flex items-center gap-2">
            <span className="text-base">{activeTour.icon}</span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-accent/60">
                Step {state.currentStep + 1} of {activeTour.steps.length}
              </p>
              <p className="text-sm font-semibold text-foreground leading-tight">
                {step.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={skipTour}
            aria-label="Skip tour"
            className="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded"
          >
            <X className="size-3.5" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="h-0.5 bg-muted/30">
          <motion.div
            className="h-full bg-accent"
            initial={{
              width: `${(state.currentStep / activeTour.steps.length) * 100}%`,
            }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>

        {/* Body */}
        <div className="px-4 py-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            {step.description}
          </p>
        </div>

        {/* Actions */}
        <div className="px-4 pb-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={prevStep}
            disabled={isFirst}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="size-3" />
            Back
          </button>

          <div className="flex items-center gap-2">
            {step.action && step.targetRoute ? (
              <button
                type="button"
                onClick={handleAction}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-accent/10 text-accent border border-accent/20 hover:bg-accent/20 transition-colors"
              >
                {step.action}
                <ArrowRight className="size-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={nextStep}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-accent text-accent-foreground hover:bg-accent/90 transition-colors"
              >
                {isLast ? "Finish" : "Next"}
                {!isLast && <ChevronRight className="size-3" />}
              </button>
            )}
            {step.action && (
              <button
                type="button"
                onClick={nextStep}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Skip
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

// ─── Guidance Panel ───────────────────────────────────────────────────────────

function GuidancePanel() {
  const {
    state,
    closePanel,
    startTour,
    dismissHint,
    resetAllGuidance,
    activePageHints,
    availableTours,
  } = useGuidance();

  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;
  const pageName =
    currentPath.replace("/", "").replace("-", " ") || "dashboard";

  return (
    <AnimatePresence>
      {state.isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-40 bg-background/20 backdrop-blur-sm"
            onClick={closePanel}
            aria-hidden="true"
          />

          {/* Panel */}
          <motion.aside
            key="panel"
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className="fixed right-0 top-0 bottom-0 z-40 w-80 flex flex-col bg-card border-l border-border shadow-2xl"
            aria-label="Help and Guidance"
            aria-modal="true"
          >
            {/* Panel header */}
            <div className="flex items-center justify-between px-4 py-4 border-b border-border bg-card">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center justify-center size-7 rounded-lg bg-accent/20 border border-accent/30">
                  <Sparkles className="size-3.5 text-accent" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Help & Guidance
                  </h2>
                  <p className="text-[10px] text-muted-foreground capitalize">
                    {pageName} page
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePanel}
                aria-label="Close guidance panel"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto">
              {/* Page hints */}
              {activePageHints.length > 0 && (
                <div className="px-4 py-4 border-b border-border/50">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2.5">
                    On this page
                  </p>
                  <div className="space-y-2">
                    {activePageHints.map((hint) => (
                      <div
                        key={hint.id}
                        className={`rounded-lg border p-3 ${hintBorderClass(hint.type)}`}
                      >
                        <div className="flex items-start gap-2">
                          <HintIcon type={hint.type} />
                          <p className="text-xs text-foreground/80 leading-relaxed flex-1">
                            {hint.message}
                          </p>
                          {hint.dismissible && (
                            <button
                              type="button"
                              onClick={() => dismissHint(hint.id)}
                              aria-label="Dismiss hint"
                              className="text-muted-foreground hover:text-foreground transition-colors shrink-0 p-0.5"
                            >
                              <X className="size-3" />
                            </button>
                          )}
                        </div>
                        {hint.action && (
                          <a
                            href={hint.action.href}
                            className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:text-accent/80 transition-colors"
                          >
                            {hint.action.label}
                            <ArrowRight className="size-2.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Available Tours */}
              <div className="px-4 py-4">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2.5">
                  Guided tours
                </p>
                <div className="space-y-2">
                  {availableTours.map((tour) => {
                    const isCompleted = state.completedTours.includes(tour.id);
                    return (
                      <div
                        key={tour.id}
                        className="rounded-lg border border-border/50 bg-muted/10 p-3 hover:bg-muted/20 transition-colors"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="text-lg leading-none mt-0.5">
                            {tour.icon}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-medium text-foreground truncate">
                                {tour.title}
                              </p>
                              {isCompleted && (
                                <CheckCircle2 className="size-3.5 text-success shrink-0" />
                              )}
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              {tour.subtitle}
                            </p>
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              {tour.steps.length} steps
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => startTour(tour.id)}
                          data-ocid={`btn-start-tour-${tour.id}`}
                          className={[
                            "mt-2.5 w-full flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-md border transition-colors",
                            isCompleted
                              ? "border-border/40 text-muted-foreground hover:text-foreground hover:border-border"
                              : "border-accent/30 bg-accent/10 text-accent hover:bg-accent/20",
                          ].join(" ")}
                        >
                          <BookOpen className="size-3" />
                          {isCompleted ? "Replay tour" : "Start tour"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-border bg-muted/10">
              <button
                type="button"
                onClick={resetAllGuidance}
                data-ocid="btn-reset-guidance"
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors w-full justify-center py-1.5 rounded-lg hover:bg-muted/30"
              >
                <RotateCcw className="size-3" />
                Restart all guidance
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

// ─── Guidance Overlays (TourPlayer + GuidancePanel) ──────────────────────────
// Rendered once at layout root — no button trigger here.

export function GuidanceOverlays() {
  return (
    <>
      <TourPlayer />
      <GuidancePanel />
    </>
  );
}

// ─── Header Help Button ───────────────────────────────────────────────────────
// A compact circular icon button for the top header bar.

export function GuidanceButton() {
  const { openPanel, activePageHints } = useGuidance();
  const hasHints = activePageHints.length > 0;

  return (
    <div className="relative" title="Help & Guidance">
      <button
        type="button"
        onClick={openPanel}
        aria-label="Help and Guidance"
        data-ocid="btn-guidance-open"
        className="relative flex items-center justify-center size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
      >
        <HelpCircle className="size-3.5" />
        {/* Dot indicator when there are page hints */}
        {hasHints && (
          <span className="absolute top-0.5 right-0.5 size-2 rounded-full bg-warning border border-background" />
        )}
      </button>
    </div>
  );
}
