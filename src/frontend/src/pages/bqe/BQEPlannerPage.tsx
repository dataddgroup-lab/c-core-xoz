// ─────────────────────────────────────────────────────────────────────────────
// BQE Planner Page — top-level orchestrator for the /bqe-planner route
// Isolated namespace: no imports from existing Scenario Builder
// ─────────────────────────────────────────────────────────────────────────────

import MobileDesktopRequired from "@/components/MobileDesktopRequired";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsMobile } from "@/hooks/use-mobile";
import AppLayout from "@/layouts/AppLayout";
import { useBQEDataMart, useBQEScenarios } from "@/store/bqeStore";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  Database,
  Plus,
  Sliders,
  Upload,
  X,
} from "lucide-react";
import { Sparkles as SparklesIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import BQEImportWizard from "./BQEImportWizard";
import BQEPlannerDashboard from "./BQEPlannerDashboard";
import BQEPlannerGuide, { useBQEPlannerGuide } from "./BQEPlannerGuide";
import BQEScenarioManager from "./BQEScenarioManager";
import BQEScenarioWizard, { useBQEScenarioWizard } from "./BQEScenarioWizard";
import { DEMO_BQE_DATA_MART } from "./bqeDemoData";
import type { BQEDataMart, BQEScenario, BQEScenarioStatus } from "./bqeTypes";

// ── Status badge helper ───────────────────────────────────────────────────────

const STATUS_CLASSES: Record<BQEScenarioStatus, string> = {
  draft:
    "bg-muted text-muted-foreground border border-border text-[10px] px-1.5 py-0.5 rounded-full font-medium",
  active:
    "bg-accent/20 text-accent-foreground border border-accent/30 text-[10px] px-1.5 py-0.5 rounded-full font-medium",
  archived:
    "bg-muted/50 text-muted-foreground/60 border border-border/50 text-[10px] px-1.5 py-0.5 rounded-full font-medium",
};

function StatusBadge({ status }: { status: BQEScenarioStatus }) {
  return <span className={STATUS_CLASSES[status]}>{status}</span>;
}

// ── Main page ─────────────────────────────────────────────────────────────────

type View = "entry" | "import" | "planner";

export default function BQEPlannerPage() {
  const { mart, setMart } = useBQEDataMart();
  const { scenarios, addScenario, updateScenario } = useBQEScenarios();
  const { isOpen: guideOpen, openGuide, closeGuide } = useBQEPlannerGuide();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  // Wizard state for resume chip in topbar
  const activeScenarioId = scenarios[0]?.id ?? "";
  const wizardHook = useBQEScenarioWizard(activeScenarioId);

  // Derive initial view from persisted mart
  const [view, setView] = useState<View>(mart ? "planner" : "entry");
  const [activeScenario, setActiveScenario] = useState<BQEScenario | null>(
    () => (scenarios.length > 0 ? (scenarios[0] ?? null) : null),
  );
  const [showScenarioManager, setShowScenarioManager] = useState(false);
  const [showImportWarning, setShowImportWarning] = useState(false);
  // Highlight section when wizard action fires — briefly pulses a glow border
  const [highlightSection, setHighlightSection] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashHighlight = useCallback((section: string) => {
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    setHighlightSection(section);
    highlightTimerRef.current = setTimeout(
      () => setHighlightSection(null),
      1800,
    );
  }, []);

  // Wizard tab-switch callback ref — BQEPlannerDashboard exposes a setTab imperative handle
  const dashboardTabRef = useRef<((tab: string) => void) | null>(null);

  // When mart becomes available for the first time, switch to planner
  useEffect(() => {
    if (mart && (view === "import" || view === "entry")) {
      setView("planner");
    }
  }, [mart, view]);

  // Sync active scenario if scenarios list changes externally
  useEffect(() => {
    if (activeScenario) {
      const updated = scenarios.find((s) => s.id === activeScenario.id);
      if (updated && updated !== activeScenario) {
        setActiveScenario(updated);
      }
    }
  }, [scenarios, activeScenario]);

  // Escape closes scenario manager
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && showScenarioManager) {
        setShowScenarioManager(false);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showScenarioManager]);

  // ── Demo CSV download helper ─────────────────────────────────────────────

  const downloadDemoCsvFiles = () => {
    const files = [
      { name: "projects.csv", path: "/demo-csv/projects.csv" },
      { name: "consultants.csv", path: "/demo-csv/consultants.csv" },
      { name: "allocations.csv", path: "/demo-csv/allocations.csv" },
      { name: "milestones.csv", path: "/demo-csv/milestones.csv" },
    ];
    for (const { name, path } of files) {
      const link = document.createElement("a");
      link.href = path;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handleLoadDemoData = () => {
    setMart(DEMO_BQE_DATA_MART);
    setView("planner");
  };

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleImportComplete = useCallback(
    (newMart: BQEDataMart) => {
      setMart(newMart);
      setView("planner");
    },
    [setMart],
  );

  const handleImportCancel = useCallback(() => {
    if (mart) {
      setView("planner");
    }
    // else: no-op — user stays on import view
  }, [mart]);

  const handleRequestImportNew = useCallback(() => {
    if (mart) {
      setShowImportWarning(true);
    } else {
      setView("import");
    }
  }, [mart]);

  const handleConfirmImportNew = useCallback(() => {
    setShowImportWarning(false);
    setView("import");
  }, []);

  const handleCreateScenario = useCallback(() => {
    if (!mart) return;
    const now = new Date();
    const dateLabel = now.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const newScenario: BQEScenario = {
      id: `bqe-scenario-${now.getTime()}`,
      name: `New Scenario ${dateLabel}`,
      description: "",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      status: "draft",
      dataMartSnapshot: mart,
      editedAllocations: [...mart.allocations],
      editedResources: [...mart.resources],
      editedTasks: mart.projects.flatMap((p) => p.tasks),
      tags: [],
      notes: "",
    };
    addScenario(newScenario);
    setActiveScenario(newScenario);
  }, [mart, addScenario]);

  const handleScenarioUpdate = useCallback(
    (updated: BQEScenario) => {
      updateScenario(updated.id, updated);
      if (activeScenario && updated.id === activeScenario.id) {
        setActiveScenario(updated);
      }
    },
    [updateScenario, activeScenario],
  );

  // ── Wizard action callbacks ──────────────────────────────────────────────────

  const wizardActions = {
    onShowData: useCallback(() => {
      dashboardTabRef.current?.("overview");
      flashHighlight("overview");
    }, [flashHighlight]),
    onOpenOverview: useCallback(() => {
      dashboardTabRef.current?.("overview");
      flashHighlight("overview");
    }, [flashHighlight]),
    onOpenSkills: useCallback(() => {
      dashboardTabRef.current?.("skills");
      flashHighlight("skills");
    }, [flashHighlight]),
    onOpenWhatIf: useCallback(() => {
      setShowScenarioManager(true);
      flashHighlight("manager");
    }, [flashHighlight]),
    onOpenPlanView: useCallback(() => {
      dashboardTabRef.current?.("overview");
      flashHighlight("overview");
    }, [flashHighlight]),
    onShowRecs: useCallback(() => {
      setShowScenarioManager(true);
      flashHighlight("manager");
    }, [flashHighlight]),
    onOpenExport: useCallback(() => {
      setShowScenarioManager(true);
      flashHighlight("manager");
    }, [flashHighlight]),
  };

  // ── Entry view ───────────────────────────────────────────────────────────────

  if (view === "entry") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="max-w-5xl mx-auto">
            <h1 className="text-2xl font-semibold text-gray-900">
              Scenario Planner
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Model workforce scenarios, optimize allocations, and export
              insights for Power BI
            </p>
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
          <div className="max-w-5xl w-full">
            <div className="text-center mb-10">
              <h2 className="text-3xl font-bold text-gray-900 mb-3">
                Get started with the Scenario Planner
              </h2>
              <p className="text-lg text-gray-500">
                Load sample data for a quick demo, or import your own CSV files
                to start planning.
              </p>
            </div>

            {/* Option cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
              {/* Demo Data Card */}
              <div className="bg-white rounded-2xl shadow-md border border-indigo-100 p-8 flex flex-col hover:shadow-lg transition-shadow cursor-pointer group">
                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center mb-5">
                  <svg
                    className="w-6 h-6 text-indigo-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    />
                  </svg>
                </div>
                <div className="inline-flex mb-3">
                  <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full">
                    Recommended for demos
                  </span>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">
                  Use Demo Data
                </h3>
                <p className="text-gray-500 text-sm flex-1 mb-6">
                  Load pre-built sample data — 2 projects and 5 consultants —
                  and explore the full planning experience instantly. No file
                  uploads needed.
                </p>
                <div className="bg-gray-50 rounded-lg p-3 mb-6 text-xs text-gray-600 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-indigo-400 rounded-full" />
                    Meridian Digital Transformation (6-month engagement)
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-indigo-400 rounded-full" />
                    Apex Financial Audit &amp; Strategy (4-month engagement)
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-indigo-400 rounded-full" />5
                    consultants with split allocations
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLoadDemoData}
                  data-ocid="bqe.entry.load_demo_button"
                  className="w-full py-3 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 transition-colors group-hover:bg-indigo-700"
                >
                  Load Demo Data
                </button>
              </div>

              {/* Upload Card */}
              <div className="bg-white rounded-2xl shadow-md border border-gray-200 p-8 flex flex-col hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 bg-slate-50 rounded-xl flex items-center justify-center mb-5">
                  <svg
                    className="w-6 h-6 text-slate-600"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                    />
                  </svg>
                </div>
                <div className="inline-flex mb-3">
                  <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
                    Import your own data
                  </span>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">
                  Upload Your CSV Files
                </h3>
                <p className="text-gray-500 text-sm flex-1 mb-4">
                  Import your own workforce and project data using 4 CSV
                  templates. Perfect for live client data or custom scenarios.
                </p>
                <div className="bg-gray-50 rounded-lg p-3 mb-4 text-xs text-gray-600 space-y-1">
                  <div className="font-medium text-gray-700 mb-1">
                    Required CSV files:
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full" />
                    projects.csv
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full" />
                    consultants.csv
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full" />
                    allocations.csv
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full" />
                    milestones.csv
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadDemoCsvFiles()}
                  data-ocid="bqe.entry.download_templates_button"
                  className="w-full py-2 text-sm text-indigo-600 font-medium hover:text-indigo-800 transition-colors mb-3 flex items-center justify-center gap-1"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                    />
                  </svg>
                  Download CSV Templates
                </button>
                <button
                  type="button"
                  onClick={() => setView("import")}
                  data-ocid="bqe.entry.start_import_button"
                  className="w-full py-3 bg-white text-gray-700 font-semibold rounded-xl border border-gray-300 hover:border-gray-400 hover:bg-gray-50 transition-colors"
                >
                  Start Import
                </button>
              </div>
            </div>

            {/* How it works strip */}
            <div className="bg-white rounded-2xl border border-gray-100 p-6">
              <div className="text-center text-sm font-semibold text-gray-500 uppercase tracking-wider mb-6">
                How it works
              </div>
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex-1 text-center">
                  <div className="w-10 h-10 bg-indigo-50 text-indigo-600 font-bold rounded-full flex items-center justify-center mx-auto mb-3 text-sm">
                    1
                  </div>
                  <div className="font-semibold text-gray-800 mb-1">
                    Load or Import Data
                  </div>
                  <div className="text-xs text-gray-500">
                    Use demo data or upload your project and consultant CSV
                    files
                  </div>
                </div>
                <div className="hidden md:flex text-gray-300 text-2xl">→</div>
                <div className="flex-1 text-center">
                  <div className="w-10 h-10 bg-indigo-50 text-indigo-600 font-bold rounded-full flex items-center justify-center mx-auto mb-3 text-sm">
                    2
                  </div>
                  <div className="font-semibold text-gray-800 mb-1">
                    Explore &amp; Plan Scenarios
                  </div>
                  <div className="text-xs text-gray-500">
                    View allocations, model what-if changes, and optimize your
                    team
                  </div>
                </div>
                <div className="hidden md:flex text-gray-300 text-2xl">→</div>
                <div className="flex-1 text-center">
                  <div className="w-10 h-10 bg-indigo-50 text-indigo-600 font-bold rounded-full flex items-center justify-center mx-auto mb-3 text-sm">
                    3
                  </div>
                  <div className="font-semibold text-gray-800 mb-1">
                    Export to Power BI
                  </div>
                  <div className="text-xs text-gray-500">
                    Download a structured CSV pack ready for Power BI dashboards
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Import view ──────────────────────────────────────────────────────────────

  if (view === "import") {
    if (isMobile) {
      return (
        <MobileDesktopRequired
          title="Scenario Planner"
          description="The Scenario Planner includes import wizards, heatmaps, and multi-panel planning tools best used on a desktop browser."
          summaryLabel="Saved scenarios"
          summaryValue={scenarios.length}
        >
          <div />
        </MobileDesktopRequired>
      );
    }
    return (
      <div className="h-full flex flex-col bg-background overflow-y-auto">
        {/* Persistent top nav — always visible on import view */}
        <div className="shrink-0 bg-card border-b border-border px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate({ to: "/dashboard" })}
              className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              data-ocid="bqe.import_back_to_dashboard_button"
            >
              <ArrowLeft className="size-3.5" />
              Back to App
            </Button>
            <span className="text-muted-foreground/40 text-xs">|</span>
            <div className="flex items-center gap-2">
              <Database className="size-3.5 text-accent shrink-0" />
              <span className="text-xs font-medium text-foreground">
                Scenario Importer & Planner
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={openGuide}
            className="gap-1.5 text-xs"
            data-ocid="bqe.how_it_works_button"
          >
            <BookOpen className="size-3.5" />
            How It Works
          </Button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-start">
          <BQEImportWizard
            onComplete={handleImportComplete}
            onCancel={handleImportCancel}
          />
        </div>
        <BQEPlannerGuide isOpen={guideOpen} onClose={closeGuide} />
      </div>
    );
  }

  // ── Planner view (mobile guard) ───────────────────────────────────────────────

  if (isMobile) {
    return (
      <MobileDesktopRequired
        title="Scenario Planner"
        description="The Scenario Planner includes heatmaps, multi-panel planning, and Gantt charts best used on a desktop browser."
        summaryLabel="Saved scenarios"
        summaryValue={scenarios.length}
      >
        <div />
      </MobileDesktopRequired>
    );
  }

  // ── Planner view ─────────────────────────────────────────────────────────────

  if (!mart) {
    // Guard: should not reach here without mart, but handle gracefully
    return (
      <div className="h-full flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <Database className="size-10 text-muted-foreground mx-auto" />
          <p className="text-muted-foreground text-sm">No data imported yet.</p>
          <Button
            variant="default"
            size="sm"
            onClick={() => setView("import")}
            data-ocid="bqe.import_button"
          >
            Import Data
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-background relative">
      {/* ── Top bar ─────────────────────────────────────────────────────────── */}
      <div className="shrink-0 h-14 border-b border-border bg-card flex items-center px-4 gap-3 relative">
        {/* Left accent stripe */}
        <div className="absolute left-0 top-0 bottom-0 w-1 bg-accent rounded-r" />

        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: "/dashboard" })}
          className="gap-1.5 text-xs shrink-0 text-muted-foreground hover:text-foreground"
          data-ocid="bqe.back_to_dashboard_button"
        >
          <ArrowLeft className="size-3.5" />
          <span className="hidden sm:inline">Back</span>
        </Button>

        {/* Breadcrumb */}
        <div className="flex items-center gap-2 pl-0">
          <Database className="size-4 text-accent shrink-0" />
          <span className="text-sm font-semibold font-display text-foreground">
            Scenario Planner
          </span>
          <span className="text-muted-foreground/40 text-sm">/</span>
          <span className="text-xs text-muted-foreground truncate max-w-[160px]">
            {mart.snapshotId}
          </span>
        </div>

        <div className="flex-1" />

        {/* Resume wizard chip — shown when wizard was dismissed mid-flow */}
        {activeScenario &&
          wizardHook.isDismissed &&
          !wizardHook.isCompleted && (
            <button
              type="button"
              data-ocid="bqe.wizard.resume_chip"
              onClick={wizardHook.resumeWizard}
              className="flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors shrink-0"
            >
              <SparklesIcon className="size-3.5" />
              Resume Guide · {wizardHook.currentStep}/{7}
            </button>
          )}

        {/* Ask Cara chip — opens Cara AI panel pre-loaded with planner context */}
        <button
          type="button"
          data-ocid="bqe.ask_cara_button"
          onClick={() => {
            // Emit to the skill prompt event bus — Cara panel opens and receives context
            const event = new CustomEvent("cara:skill-prompt", {
              detail: {
                question: mart
                  ? "I'm in the Scenario Planner. What should I focus on? Give me a quick analysis of the current plan — capacity, skill gaps, and your top recommendation."
                  : "I just opened the Scenario Planner. Walk me through the planning process from the start.",
              },
            });
            // Also open the Cara AI panel via layout toggle
            const openEvent = new CustomEvent("cara:open-ai-panel");
            window.dispatchEvent(openEvent);
            window.dispatchEvent(event);
          }}
          className="flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/5 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/15 hover:border-accent/50 transition-colors shrink-0"
        >
          <SparklesIcon className="size-3.5" />
          <span className="hidden sm:inline">Ask Cara</span>
        </button>

        {/* How It Works */}
        <Button
          variant="ghost"
          size="sm"
          onClick={openGuide}
          className="gap-1.5 text-xs shrink-0 text-muted-foreground hover:text-foreground"
          data-ocid="bqe.how_it_works_button"
        >
          <BookOpen className="size-3.5" />
          <span className="hidden sm:inline">How It Works</span>
        </Button>

        {/* Scenario selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs max-w-[180px]"
              data-ocid="bqe.scenario_selector"
            >
              <span className="truncate">
                {activeScenario ? activeScenario.name : "No scenario"}
              </span>
              {activeScenario && <StatusBadge status={activeScenario.status} />}
              <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[220px]">
            {scenarios.length === 0 ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">
                No scenarios yet. Create one below.
              </div>
            ) : (
              scenarios.map((s) => (
                <DropdownMenuItem
                  key={s.id}
                  onClick={() => setActiveScenario(s)}
                  className="flex items-center justify-between gap-2"
                  data-ocid={`bqe.scenario_option.${s.id}`}
                >
                  <span className="truncate text-xs">{s.name}</span>
                  <StatusBadge status={s.status} />
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* New Scenario */}
        <Button
          variant="outline"
          size="sm"
          onClick={handleCreateScenario}
          className="gap-1.5 text-xs shrink-0"
          data-ocid="bqe.new_scenario_button"
        >
          <Plus className="size-3.5" />
          New Scenario
        </Button>

        {/* Manage Scenarios toggle */}
        <Button
          variant={showScenarioManager ? "default" : "outline"}
          size="sm"
          onClick={() => setShowScenarioManager((v) => !v)}
          className="gap-1.5 text-xs shrink-0"
          data-ocid="bqe.manage_scenarios_button"
        >
          <Sliders className="size-3.5" />
          <span className="hidden sm:inline">Manage</span>
        </Button>

        {/* Import New Data */}
        <Button
          variant="ghost"
          size="sm"
          onClick={handleRequestImportNew}
          className="gap-1.5 text-xs shrink-0 text-muted-foreground hover:text-foreground"
          data-ocid="bqe.import_new_button"
        >
          <Upload className="size-3.5" />
          <span className="hidden sm:inline">Import New</span>
        </Button>
      </div>

      {/* ── Content area ────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden relative">
        <div
          className={`h-full transition-all duration-300 ${highlightSection === "overview" || highlightSection === "skills" ? "ring-2 ring-primary/30 ring-inset" : ""}`}
        >
          <BQEPlannerDashboard
            mart={mart}
            scenario={activeScenario}
            onCreateScenario={handleCreateScenario}
            onOpenImporter={handleRequestImportNew}
            onRegisterTabSwitcher={(fn) => {
              dashboardTabRef.current = fn;
            }}
          />
        </div>

        {/* ── Scenario Manager slide-in panel ──────────────────────────────── */}
        <div
          className={[
            "absolute right-0 top-0 h-full w-[480px] max-w-[90vw] bg-card border-l border-border shadow-2xl z-50 transition-all duration-300 ease-out",
            showScenarioManager ? "translate-x-0" : "translate-x-full",
            highlightSection === "manager"
              ? "ring-2 ring-primary/40 ring-inset"
              : "",
          ].join(" ")}
          data-ocid="bqe.scenario_manager_panel"
        >
          {showScenarioManager && (
            <div className="h-full flex flex-col">
              {/* Panel header */}
              <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-border bg-card">
                <div className="flex items-center gap-2">
                  <Sliders className="size-4 text-accent" />
                  <span className="text-sm font-semibold font-display">
                    Scenario Manager
                  </span>
                  {scenarios.length > 0 && (
                    <Badge variant="secondary" className="text-[10px] px-1.5">
                      {scenarios.length}
                    </Badge>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Close scenario manager"
                  onClick={() => setShowScenarioManager(false)}
                  className="flex items-center justify-center size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                  data-ocid="bqe.scenario_manager_close_button"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* BQEScenarioManager content */}
              <div className="flex-1 overflow-hidden">
                <BQEScenarioManager
                  mart={mart}
                  scenario={activeScenario}
                  onScenarioUpdate={handleScenarioUpdate}
                  onClose={() => setShowScenarioManager(false)}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Import-new confirmation dialog ───────────────────────────────────── */}
      <AlertDialog open={showImportWarning} onOpenChange={setShowImportWarning}>
        <AlertDialogContent data-ocid="bqe.import_warning_dialog">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">
              Replace imported data?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will replace your current imported data. Your saved scenarios
              will remain. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-ocid="bqe.import_warning_cancel_button">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmImportNew}
              data-ocid="bqe.import_warning_confirm_button"
            >
              Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── How It Works Guide ───────────────────────────────────────────────── */}
      <BQEPlannerGuide isOpen={guideOpen} onClose={closeGuide} />

      {/* ── Scenario Setup Wizard ────────────────────────────────────────────── */}
      {activeScenario && (
        <BQEScenarioWizard
          scenarioId={activeScenario.id}
          dataMart={mart}
          actions={wizardActions}
        />
      )}
    </div>
  );
}
