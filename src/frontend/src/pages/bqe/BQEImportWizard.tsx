// ─────────────────────────────────────────────────────────────────────────────
// BQE Import Wizard — 5-step animated data ingestion UI
// Isolated from existing Scenario Builder — bqe/ namespace only
// ─────────────────────────────────────────────────────────────────────────────

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Database,
  Eye,
  FlaskConical,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useRef, useState } from "react";
import {
  CSV_TEMPLATES,
  autoMapHeaders,
  generateSnapshotId,
  parseActivitiesCSV,
  parseActualsCSV,
  parseAllocationsCSV,
  parseProjectsCSV,
  parseResourcesCSV,
} from "./bqeCsvParser";
import { DEMO_BQE_DATA_MART } from "./bqeDemoData";
import type {
  BQEActivity,
  BQEActual,
  BQEAllocation,
  BQEDataMart,
  BQEImportDomain,
  BQEProject,
  BQEResource,
  BQEValidationError,
} from "./bqeTypes";

// ── Inline BQE hooks (lightweight, no external store required) ────────────────

function useBQERollback() {
  const [snapshot, setSnapshot] = useState<BQEDataMart | null>(null);
  const saveSnapshot = useCallback((mart: BQEDataMart) => {
    setSnapshot(mart);
  }, []);
  return { snapshot, saveSnapshot };
}

function useBQEDataMart() {
  const [mart, setMart] = useState<BQEDataMart | null>(null);
  const commit = useCallback((newMart: BQEDataMart) => {
    setMart(newMart);
    try {
      localStorage.setItem("bqe_data_mart", JSON.stringify(newMart));
    } catch {
      // localStorage may not be available — silently ignore
    }
  }, []);
  return { mart, commit };
}

function useBQEImportHistory() {
  const log = useCallback(
    (snapshotId: string, counts: Record<string, number>) => {
      try {
        const history = JSON.parse(
          localStorage.getItem("bqe_import_history") ?? "[]",
        ) as Array<{
          snapshotId: string;
          counts: Record<string, number>;
          at: string;
        }>;
        history.unshift({ snapshotId, counts, at: new Date().toISOString() });
        localStorage.setItem(
          "bqe_import_history",
          JSON.stringify(history.slice(0, 10)),
        );
      } catch {
        // localStorage may not be available
      }
    },
    [],
  );
  return { log };
}

// ── Types local to this file ──────────────────────────────────────────────────

interface DomainUpload {
  domain: BQEImportDomain;
  label: string;
  description: string;
  required: boolean;
  file: File | null;
  csvText: string;
  headers: string[];
  // columnIndex → internalField
  mapping: Record<string, string>;
  rowCount: number;
  expanded: boolean;
}

interface ParsedData {
  resources: BQEResource[];
  activities: BQEActivity[];
  allocations: BQEAllocation[];
  actuals: BQEActual[];
  projects: BQEProject[];
  errors: BQEValidationError[];
}

// ── Step progress labels ──────────────────────────────────────────────────────

const STEP_LABELS = [
  "Welcome",
  "Upload & Map",
  "Validate",
  "Preview",
  "Complete",
];

const DOMAIN_ORDER: BQEImportDomain[] = [
  "resources",
  "activities",
  "allocations",
  "actuals",
  "projects",
];

const DOMAIN_META: Record<
  BQEImportDomain,
  { label: string; description: string; required: boolean; fields: string[] }
> = {
  resources: {
    label: "Resources",
    description: "Employees, roles, rates, and skill sets",
    required: true,
    fields: [
      "employeeId",
      "name",
      "role",
      "skills",
      "standardHoursPerWeek",
      "costRate",
      "billRate",
      "calendar",
    ],
  },
  activities: {
    label: "Activities",
    description: "Activity codes, skill tags, and billing rates",
    required: false,
    fields: [
      "activityId",
      "name",
      "skillTags",
      "costRate",
      "billRate",
      "minHours",
    ],
  },
  allocations: {
    label: "Allocations",
    description: "Project-activity-resource-time allocations (P-A-R-T model)",
    required: true,
    fields: [
      "allocationId",
      "projectId",
      "activityId",
      "resourceId",
      "startDate",
      "endDate",
      "allocatedHours",
      "remainingHours",
    ],
  },
  actuals: {
    label: "Time Actuals",
    description: "Logged time entries (billable and non-billable)",
    required: false,
    fields: [
      "timeEntryId",
      "resourceId",
      "projectId",
      "activityId",
      "date",
      "hoursLogged",
      "billable",
    ],
  },
  projects: {
    label: "Projects",
    description: "Project metadata, budgets, and task structure",
    required: true,
    fields: [
      "projectId",
      "name",
      "totalBudget",
      "laborBudget",
      "expenseBudget",
      "billedToDate",
      "remainingBudget",
    ],
  },
};

// ── Utility ───────────────────────────────────────────────────────────────────

function buildInitialUploads(): Record<BQEImportDomain, DomainUpload> {
  const result = {} as Record<BQEImportDomain, DomainUpload>;
  for (const domain of DOMAIN_ORDER) {
    const meta = DOMAIN_META[domain];
    result[domain] = {
      domain,
      label: meta.label,
      description: meta.description,
      required: meta.required,
      file: null,
      csvText: "",
      headers: [],
      mapping: {},
      rowCount: 0,
      expanded: meta.required,
    };
  }
  return result;
}

function downloadTemplate(domain: BQEImportDomain) {
  const csv = CSV_TEMPLATES[domain];
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bqe_${domain}_template.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function healthColor(pct: number): string {
  if (pct >= 80) return "text-emerald-600";
  if (pct >= 60) return "text-amber-600";
  return "text-red-600";
}

function healthBarColor(pct: number): string {
  if (pct >= 80) return "bg-emerald-500";
  if (pct >= 60) return "bg-amber-500";
  return "bg-red-500";
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface BQEImportWizardProps {
  onComplete: (mart: BQEDataMart) => void;
  onCancel: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// BQEImportWizard — main component
// ─────────────────────────────────────────────────────────────────────────────

export default function BQEImportWizard({
  onComplete,
  onCancel,
}: BQEImportWizardProps) {
  const [step, setStep] = useState(1);
  const [uploads, setUploads] =
    useState<Record<BQEImportDomain, DomainUpload>>(buildInitialUploads);
  const [parsed, setParsed] = useState<ParsedData | null>(null);
  const [skipErrors, setSkipErrors] = useState(false);
  const [finalMart, setFinalMart] = useState<BQEDataMart | null>(null);
  const [snapshotId] = useState(() => generateSnapshotId());
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const { saveSnapshot } = useBQERollback();
  const { commit } = useBQEDataMart();
  const { log } = useBQEImportHistory();

  // ── Step 2: handle file upload per domain ─────────────────────────────────

  const handleFileSelect = useCallback(
    async (domain: BQEImportDomain, file: File) => {
      const text = await file.text();
      const lines = text.split("\n").filter(Boolean);
      const headerLine = lines[0] ?? "";
      const headers = headerLine
        .split(",")
        .map((h) => h.trim().replace(/^"|"$/g, ""));
      const mapping = autoMapHeaders(headers, domain);
      const rowCount = Math.max(0, lines.length - 1);
      setUploads((prev) => ({
        ...prev,
        [domain]: {
          ...prev[domain],
          file,
          csvText: text,
          headers,
          mapping,
          rowCount,
          expanded: true,
        },
      }));
    },
    [],
  );

  const handleMappingChange = useCallback(
    (domain: BQEImportDomain, colIndex: string, field: string) => {
      setUploads((prev) => ({
        ...prev,
        [domain]: {
          ...prev[domain],
          mapping: { ...prev[domain].mapping, [colIndex]: field },
        },
      }));
    },
    [],
  );

  const clearDomain = useCallback((domain: BQEImportDomain) => {
    setUploads((prev) => ({
      ...prev,
      [domain]: {
        ...buildInitialUploads()[domain],
        expanded: prev[domain].expanded,
      },
    }));
  }, []);

  // ── Step 3: parse & validate ──────────────────────────────────────────────

  const runParse = useCallback(() => {
    const allErrors: BQEValidationError[] = [];
    let resources: BQEResource[] = [];
    let activities: BQEActivity[] = [];
    let allocations: BQEAllocation[] = [];
    let actuals: BQEActual[] = [];
    let projects: BQEProject[] = [];

    if (uploads.resources.csvText) {
      const r = parseResourcesCSV(uploads.resources.csvText);
      resources = r.resources;
      allErrors.push(...r.errors);
    }
    if (uploads.activities.csvText) {
      const a = parseActivitiesCSV(uploads.activities.csvText);
      activities = a.activities;
      allErrors.push(...a.errors);
    }
    if (uploads.allocations.csvText) {
      const a = parseAllocationsCSV(uploads.allocations.csvText);
      allocations = a.allocations;
      allErrors.push(...a.errors);
    }
    if (uploads.actuals.csvText) {
      const a = parseActualsCSV(uploads.actuals.csvText);
      actuals = a.actuals;
      allErrors.push(...a.errors);
    }
    if (uploads.projects.csvText) {
      const p = parseProjectsCSV(uploads.projects.csvText);
      projects = p.projects;
      allErrors.push(...p.errors);
    }

    setParsed({
      resources,
      activities,
      allocations,
      actuals,
      projects,
      errors: allErrors,
    });
    setStep(3);
  }, [uploads]);

  // ── Step 4: build mart preview ────────────────────────────────────────────

  const buildMart = useCallback(() => {
    if (!parsed) return;
    const mart: BQEDataMart = {
      resources: parsed.resources,
      activities: parsed.activities,
      allocations: parsed.allocations,
      actuals: parsed.actuals,
      projects: parsed.projects,
      importedAt: new Date().toISOString(),
      snapshotId,
    };
    saveSnapshot(mart);
    setFinalMart(mart);
    setStep(4);
  }, [parsed, snapshotId, saveSnapshot]);

  // ── Step 5: confirm import ────────────────────────────────────────────────

  const confirmImport = useCallback(() => {
    if (!finalMart) return;
    commit(finalMart);
    const counts: Record<string, number> = {
      resources: finalMart.resources.length,
      activities: finalMart.activities.length,
      allocations: finalMart.allocations.length,
      actuals: finalMart.actuals.length,
      projects: finalMart.projects.length,
    };
    log(finalMart.snapshotId, counts);
    setStep(5);
  }, [finalMart, commit, log]);

  // ── Derived validation state ──────────────────────────────────────────────

  const errors = parsed?.errors.filter((e) => e.severity === "error") ?? [];
  const warnings = parsed?.errors.filter((e) => e.severity === "warning") ?? [];
  const totalRows =
    (parsed?.resources.length ?? 0) +
    (parsed?.activities.length ?? 0) +
    (parsed?.allocations.length ?? 0) +
    (parsed?.actuals.length ?? 0) +
    (parsed?.projects.length ?? 0);
  const totalErrorRows = errors.length;
  const healthPct =
    totalRows + totalErrorRows > 0
      ? Math.round((totalRows / (totalRows + totalErrorRows)) * 100)
      : 100;

  const missingRequired = DOMAIN_ORDER.filter(
    (d) => DOMAIN_META[d].required && !uploads[d].csvText,
  );
  const canProceedStep2 = missingRequired.length === 0;
  const canProceedStep3 = skipErrors || errors.length === 0;

  // ── Render ────────────────────────────────────────────────────────────────

  // Cancel confirmation dialog — shown when user clicks cancel mid-wizard
  if (showCancelConfirm) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4">
        <div className="rounded-2xl border border-border bg-card shadow-xl p-8 max-w-sm w-full space-y-5 text-center">
          <div className="inline-flex p-3 rounded-xl bg-destructive/10 border border-destructive/20 mx-auto">
            <XCircle className="w-8 h-8 text-destructive" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-foreground mb-1">
              Cancel this import?
            </h3>
            <p className="text-sm text-muted-foreground">
              Your upload progress will be lost. You can start a new import any
              time.
            </p>
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setShowCancelConfirm(false)}
              className="flex-1"
              data-ocid="bqe_import_cancel_no_button"
            >
              Continue Importing
            </Button>
            <Button
              variant="destructive"
              onClick={onCancel}
              className="flex-1"
              data-ocid="bqe_import_cancel_confirm_button"
            >
              Yes, Cancel
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-background flex flex-col"
      data-ocid="bqe_import_wizard"
    >
      {/* Header */}
      <div className="bg-card border-b border-border px-4 sm:px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
            <Database className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="font-display text-lg font-semibold text-foreground">
              Scenario Data Importer
            </h1>
            <p className="text-xs text-muted-foreground">
              Import, validate, and plan from your firm's data
            </p>
          </div>
        </div>
        {/* Cancel button — always visible on all wizard steps */}
        {step < 5 && (
          <button
            type="button"
            onClick={() => setShowCancelConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/10 border border-transparent hover:border-destructive/20 transition-all"
            aria-label="Cancel import"
            data-ocid="bqe_import_cancel_button"
          >
            <X className="w-4 h-4" />
            Cancel Import
          </button>
        )}
      </div>

      {/* Step progress */}
      <StepProgress current={step} />

      {/* Step content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 max-w-4xl mx-auto w-full">
        {step === 1 && (
          <StepWelcome
            onUpload={() => setStep(2)}
            onDemo={() => onComplete(DEMO_BQE_DATA_MART)}
          />
        )}
        {step === 2 && (
          <StepUpload
            uploads={uploads}
            onFileSelect={handleFileSelect}
            onMappingChange={handleMappingChange}
            onClear={clearDomain}
            onDownloadTemplate={downloadTemplate}
            onBack={() => setStep(1)}
            onNext={runParse}
            canProceed={canProceedStep2}
            missingRequired={missingRequired}
          />
        )}
        {step === 3 && parsed && (
          <StepValidate
            errors={errors}
            warnings={warnings}
            healthPct={healthPct}
            skipErrors={skipErrors}
            onSkipToggle={setSkipErrors}
            onReupload={(d) => {
              clearDomain(d);
              setStep(2);
            }}
            onBack={() => setStep(2)}
            onNext={buildMart}
            canProceed={canProceedStep3}
            totalRows={totalRows}
          />
        )}
        {step === 4 && finalMart && (
          <StepPreview
            mart={finalMart}
            warnings={warnings}
            onBack={() => setStep(3)}
            onConfirm={confirmImport}
          />
        )}
        {step === 5 && finalMart && (
          <StepComplete
            mart={finalMart}
            onOpenPlanner={() => onComplete(finalMart)}
            onImportMore={() => {
              setUploads(buildInitialUploads());
              setParsed(null);
              setFinalMart(null);
              setStep(1);
            }}
          />
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

// ── Step progress indicator ───────────────────────────────────────────────────

function StepProgress({ current }: { current: number }) {
  return (
    <div className="bg-card border-b border-border px-4 sm:px-8 py-3">
      <div className="max-w-4xl mx-auto flex items-center gap-1 sm:gap-2">
        {STEP_LABELS.map((label, idx) => {
          const num = idx + 1;
          const done = num < current;
          const active = num === current;
          return (
            <div
              key={label}
              className="flex items-center gap-1 sm:gap-2 flex-1 min-w-0"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 transition-colors ${
                    done
                      ? "bg-primary text-primary-foreground"
                      : active
                        ? "bg-primary/20 text-primary border-2 border-primary"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {done ? <CheckCircle className="w-4 h-4" /> : num}
                </div>
                <span
                  className={`text-xs truncate hidden sm:block ${active ? "text-foreground font-medium" : "text-muted-foreground"}`}
                >
                  {label}
                </span>
              </div>
              {idx < STEP_LABELS.length - 1 && (
                <div
                  className={`h-0.5 flex-1 mx-1 rounded transition-colors ${done ? "bg-primary" : "bg-border"}`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Step 1 — Welcome ──────────────────────────────────────────────────────────

function StepWelcome({
  onUpload,
  onDemo,
}: {
  onUpload: () => void;
  onDemo: () => void;
}) {
  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="text-center space-y-3 py-4">
        <div className="inline-flex p-4 rounded-2xl bg-primary/10 border border-primary/20 mb-2">
          <Database className="w-10 h-10 text-primary" />
        </div>
        <h2 className="font-display text-3xl font-bold text-foreground">
          Scenario Data Importer
        </h2>
        <p className="text-muted-foreground text-lg max-w-lg mx-auto">
          Import your firm's data and run sophisticated resource-planning
          scenarios — in minutes, not days.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        {/* Upload CSV */}
        <button
          type="button"
          onClick={onUpload}
          data-ocid="bqe_import_upload_button"
          className="group relative text-left rounded-2xl border-2 border-primary/30 bg-card backdrop-blur-sm p-6 hover:border-primary hover:shadow-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        >
          <div className="flex flex-col gap-4">
            <div className="p-3 rounded-xl bg-primary/10 w-fit border border-primary/20 group-hover:bg-primary/20 transition-colors">
              <Upload className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-foreground text-lg mb-1">
                Upload CSV Files
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Import your actual data exports. Supports all 5 domains:
                Resources, Activities, Allocations, Time Actuals, and Projects.
              </p>
            </div>
            <div className="flex items-center gap-2 text-primary font-medium text-sm mt-auto">
              Get started{" "}
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
          <Badge className="absolute top-4 right-4 bg-primary/10 text-primary border-primary/30">
            Recommended
          </Badge>
        </button>

        {/* Demo data */}
        <button
          type="button"
          onClick={onDemo}
          data-ocid="bqe_import_demo_button"
          className="group relative text-left rounded-2xl border-2 border-border bg-card backdrop-blur-sm p-6 hover:border-primary/40 hover:shadow-md transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        >
          <div className="flex flex-col gap-4">
            <div className="p-3 rounded-xl bg-muted w-fit border border-border group-hover:bg-primary/10 transition-colors">
              <FlaskConical className="w-6 h-6 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-foreground text-lg mb-1">
                Load Demo Data
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Instantly load a realistic professional services dataset — 3
                projects, 6 resources, overallocation scenarios ready to
                explore.
              </p>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground text-sm mt-auto group-hover:text-primary transition-colors">
              <Sparkles className="w-4 h-4" /> No setup needed
            </div>
          </div>
        </button>
      </div>

      {/* What's included note */}
      <div className="rounded-xl bg-primary/5 border border-primary/15 p-4">
        <p className="text-sm text-foreground font-medium mb-2">
          What you can import
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {DOMAIN_ORDER.map((d) => (
            <div
              key={d}
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <CheckCircle className="w-3.5 h-3.5 text-primary shrink-0" />
              {DOMAIN_META[d].label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Step 2 — Upload & Map ─────────────────────────────────────────────────────

function StepUpload({
  uploads,
  onFileSelect,
  onMappingChange,
  onClear,
  onDownloadTemplate,
  onBack,
  onNext,
  canProceed,
  missingRequired,
}: {
  uploads: Record<BQEImportDomain, DomainUpload>;
  onFileSelect: (domain: BQEImportDomain, file: File) => Promise<void>;
  onMappingChange: (
    domain: BQEImportDomain,
    colIndex: string,
    field: string,
  ) => void;
  onClear: (domain: BQEImportDomain) => void;
  onDownloadTemplate: (domain: BQEImportDomain) => void;
  onBack: () => void;
  onNext: () => void;
  canProceed: boolean;
  missingRequired: BQEImportDomain[];
}) {
  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div>
        <h2 className="font-display text-2xl font-bold text-foreground mb-1">
          Upload & Map Fields
        </h2>
        <p className="text-muted-foreground text-sm">
          Upload a CSV for each data domain. We'll auto-map your columns — you
          can review and adjust any mapping.
        </p>
      </div>

      <div className="space-y-3">
        {DOMAIN_ORDER.map((domain) => (
          <DomainUploadSection
            key={domain}
            upload={uploads[domain]}
            onFileSelect={(f) => onFileSelect(domain, f)}
            onMappingChange={(col, field) =>
              onMappingChange(domain, col, field)
            }
            onClear={() => onClear(domain)}
            onDownloadTemplate={() => onDownloadTemplate(domain)}
          />
        ))}
      </div>

      {!canProceed && (
        <div
          className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800"
          data-ocid="bqe_import_missing_warning"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />
          <span>
            Required domains missing:{" "}
            <strong>
              {missingRequired.map((d) => DOMAIN_META[d].label).join(", ")}
            </strong>
            . Please upload at least Resources, Allocations, and Projects to
            continue.
          </span>
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button
          variant="outline"
          onClick={onBack}
          data-ocid="bqe_import_back_button"
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Button>
        <Button
          onClick={onNext}
          disabled={!canProceed}
          data-ocid="bqe_import_continue_button"
          className="gap-2"
        >
          Continue <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

function DomainUploadSection({
  upload,
  onFileSelect,
  onMappingChange,
  onClear,
  onDownloadTemplate,
}: {
  upload: DomainUpload;
  onFileSelect: (file: File) => Promise<void>;
  onMappingChange: (colIndex: string, field: string) => void;
  onClear: () => void;
  onDownloadTemplate: () => void;
}) {
  const [expanded, setExpanded] = useState(upload.expanded || !!upload.file);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const meta = DOMAIN_META[upload.domain];

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) onFileSelect(file);
    },
    [onFileSelect],
  );

  return (
    <div
      className={`rounded-xl border bg-card transition-all ${upload.file ? "border-primary/40" : "border-border"}`}
      data-ocid={`bqe_import_domain_${upload.domain}`}
    >
      {/* Domain header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-muted/30 transition-colors rounded-xl"
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-2 h-2 rounded-full ${upload.file ? "bg-primary" : meta.required ? "bg-amber-400" : "bg-border"}`}
          />
          <span className="font-medium text-foreground">{meta.label}</span>
          {meta.required && (
            <Badge
              variant="outline"
              className="text-xs py-0 h-5 border-primary/30 text-primary"
            >
              Required
            </Badge>
          )}
          {upload.file && (
            <Badge className="text-xs py-0 h-5 bg-primary/10 text-primary border-primary/20">
              {upload.rowCount} rows
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {upload.file && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors"
              aria-label={`Clear ${meta.label} upload`}
              data-ocid={`bqe_import_clear_${upload.domain}`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="text-muted-foreground text-sm">
            {expanded ? "▲" : "▼"}
          </span>
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-4 border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">{meta.description}</p>

          {/* Drop zone */}
          {!upload.file ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer block ${
                dragging
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50 hover:bg-muted/30"
              }`}
              aria-label={`Upload ${meta.label} CSV`}
              data-ocid={`bqe_import_dropzone_${upload.domain}`}
            >
              <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-foreground font-medium">
                Drop your {meta.label} CSV here
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                or click to browse — .csv files only
              </p>
              <input
                ref={inputRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onFileSelect(file);
                }}
              />
            </label>
          ) : (
            <div className="flex items-center gap-2 rounded-lg bg-primary/5 border border-primary/20 px-3 py-2">
              <CheckCircle className="w-4 h-4 text-primary shrink-0" />
              <span className="text-sm text-foreground truncate">
                {upload.file.name}
              </span>
              <span className="text-xs text-muted-foreground ml-auto shrink-0">
                {upload.rowCount} rows
              </span>
            </div>
          )}

          {/* Template download */}
          <button
            type="button"
            onClick={onDownloadTemplate}
            className="text-xs text-primary underline-offset-2 hover:underline transition-colors"
            data-ocid={`bqe_import_template_${upload.domain}`}
          >
            Download template CSV
          </button>

          {/* Mapping table */}
          {upload.headers.length > 0 && (
            <div>
              <p className="text-xs font-medium text-foreground mb-2">
                Column mapping
              </p>
              <div className="rounded-lg border border-border overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/50 border-b border-border">
                      <th className="text-left px-3 py-2 text-muted-foreground font-medium">
                        CSV Column
                      </th>
                      <th className="text-left px-3 py-2 text-muted-foreground font-medium">
                        Maps To
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {upload.headers.map((header, idx) => {
                      const col = String(idx);
                      const mapped = upload.mapping[col] ?? "";
                      const isAuto = !!mapped;
                      return (
                        <tr
                          key={`${upload.domain}-col-${col}`}
                          className="border-b border-border last:border-0 hover:bg-muted/20"
                        >
                          <td className="px-3 py-2 font-mono text-foreground">
                            {header}
                            {isAuto && (
                              <Badge className="ml-2 text-[10px] py-0 h-4 bg-primary/10 text-primary border-primary/20">
                                auto
                              </Badge>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={mapped}
                              onChange={(e) =>
                                onMappingChange(col, e.target.value)
                              }
                              className="text-xs border border-input rounded px-2 py-1 bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary w-full"
                            >
                              <option value="">— skip —</option>
                              {meta.fields.map((f) => (
                                <option key={f} value={f}>
                                  {f}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Step 3 — Validate ─────────────────────────────────────────────────────────

function StepValidate({
  errors,
  warnings,
  healthPct,
  skipErrors,
  onSkipToggle,
  onReupload,
  onBack,
  onNext,
  canProceed,
  totalRows,
}: {
  errors: BQEValidationError[];
  warnings: BQEValidationError[];
  healthPct: number;
  skipErrors: boolean;
  onSkipToggle: (v: boolean) => void;
  onReupload: (d: BQEImportDomain) => void;
  onBack: () => void;
  onNext: () => void;
  canProceed: boolean;
  totalRows: number;
}) {
  const errorsByDomain = errors.reduce(
    (acc, e) => {
      if (!acc[e.domain]) acc[e.domain] = [];
      acc[e.domain].push(e);
      return acc;
    },
    {} as Record<string, BQEValidationError[]>,
  );

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div>
        <h2 className="font-display text-2xl font-bold text-foreground mb-1">
          Validate &amp; Review
        </h2>
        <p className="text-muted-foreground text-sm">
          We checked every row. Here's what we found — you're in control of what
          to do next.
        </p>
      </div>

      {/* Health bar */}
      <div
        className="rounded-xl bg-card border border-border p-4 space-y-3"
        data-ocid="bqe_import_health_card"
      >
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">
            Data Health Score
          </span>
          <span
            className={`text-xl font-mono font-bold tabular-nums ${healthColor(healthPct)}`}
          >
            {healthPct}%
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${healthBarColor(healthPct)}`}
            style={{ width: `${healthPct}%` }}
          />
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span>
            <strong className="text-foreground tabular-nums">
              {totalRows}
            </strong>{" "}
            valid rows
          </span>
          {errors.length > 0 && (
            <span className="text-red-600">
              <strong className="tabular-nums">{errors.length}</strong> errors
            </span>
          )}
          {warnings.length > 0 && (
            <span className="text-amber-600">
              <strong className="tabular-nums">{warnings.length}</strong>{" "}
              warnings
            </span>
          )}
        </div>
      </div>

      {/* No issues state */}
      {errors.length === 0 && warnings.length === 0 && (
        <div
          className="flex items-center gap-3 rounded-xl bg-emerald-50 border border-emerald-200 p-4"
          data-ocid="bqe_import_all_clear"
        >
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <p className="text-sm font-medium text-emerald-800">
              Everything looks great!
            </p>
            <p className="text-xs text-emerald-700 mt-0.5">
              All {totalRows} rows passed validation. Ready to import.
            </p>
          </div>
        </div>
      )}

      {/* Errors by domain */}
      {errors.length > 0 && (
        <div className="space-y-3" data-ocid="bqe_import_errors_list">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-foreground">
              A few rows need attention before we can import them
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                Skip errored rows
              </span>
              <Switch
                checked={skipErrors}
                onCheckedChange={onSkipToggle}
                data-ocid="bqe_import_skip_toggle"
              />
            </div>
          </div>

          {Object.entries(errorsByDomain).map(([domain, domainErrors]) => (
            <div
              key={domain}
              className="rounded-xl border border-red-200 bg-red-50/50 overflow-hidden"
              data-ocid={`bqe_import_errors_${domain}`}
            >
              <div className="flex items-center justify-between px-4 py-2 bg-red-50 border-b border-red-200">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600" />
                  <span className="text-sm font-medium text-red-800">
                    {DOMAIN_META[domain as BQEImportDomain]?.label ?? domain}
                  </span>
                  <Badge className="bg-red-100 text-red-700 border-red-300 text-xs">
                    {domainErrors.length} issues
                  </Badge>
                </div>
                <button
                  type="button"
                  onClick={() => onReupload(domain as BQEImportDomain)}
                  className="text-xs text-red-700 underline underline-offset-2 hover:text-red-900 transition-colors"
                  data-ocid={`bqe_import_reupload_${domain}`}
                >
                  Re-upload
                </button>
              </div>
              <div className="divide-y divide-red-100">
                {domainErrors.slice(0, 5).map((err) => (
                  <div
                    key={`err-${domain}-${err.row}-${err.field}`}
                    className="px-4 py-2 flex items-start gap-3 text-xs"
                  >
                    <span className="text-red-500 tabular-nums font-mono shrink-0">
                      Row {err.row}
                    </span>
                    <span className="text-amber-700 font-medium shrink-0">
                      {err.field}
                    </span>
                    <span className="text-red-700">{err.message}</span>
                  </div>
                ))}
                {domainErrors.length > 5 && (
                  <div className="px-4 py-2 text-xs text-red-600">
                    +{domainErrors.length - 5} more issues — re-upload to fix
                    all
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Warnings */}
      {warnings.length > 0 && (
        <div
          className="rounded-xl border border-amber-200 bg-amber-50/50 overflow-hidden"
          data-ocid="bqe_import_warnings_list"
        >
          <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 border-b border-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span className="text-sm font-medium text-amber-800">
              {warnings.length} non-blocking warnings
            </span>
          </div>
          <div className="divide-y divide-amber-100">
            {warnings.slice(0, 5).map((w) => (
              <div
                key={`warn-${w.domain}-${w.row}-${w.field}`}
                className="px-4 py-2 flex items-start gap-3 text-xs"
              >
                <span className="text-amber-500 tabular-nums font-mono shrink-0">
                  Row {w.row}
                </span>
                <span className="text-amber-700 font-medium shrink-0">
                  {w.field}
                </span>
                <span className="text-amber-700">{w.message}</span>
              </div>
            ))}
            {warnings.length > 5 && (
              <div className="px-4 py-2 text-xs text-amber-600">
                +{warnings.length - 5} more warnings — these won't block import
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button
          variant="outline"
          onClick={onBack}
          data-ocid="bqe_validate_back_button"
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Button>
        <Button
          onClick={onNext}
          disabled={!canProceed}
          data-ocid="bqe_validate_proceed_button"
          className="gap-2"
        >
          <Eye className="w-4 h-4" />
          Proceed with {totalRows} valid records
        </Button>
      </div>
    </div>
  );
}

// ── Step 4 — Preview ──────────────────────────────────────────────────────────

function StepPreview({
  mart,
  warnings,
  onBack,
  onConfirm,
}: {
  mart: BQEDataMart;
  warnings: BQEValidationError[];
  onBack: () => void;
  onConfirm: () => void;
}) {
  const counts = [
    { label: "Resources", count: mart.resources.length, domain: "resources" },
    {
      label: "Activities",
      count: mart.activities.length,
      domain: "activities",
    },
    {
      label: "Allocations",
      count: mart.allocations.length,
      domain: "allocations",
    },
    { label: "Time Actuals", count: mart.actuals.length, domain: "actuals" },
    { label: "Projects", count: mart.projects.length, domain: "projects" },
  ];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div>
        <h2 className="font-display text-2xl font-bold text-foreground mb-1">
          Import Preview
        </h2>
        <p className="text-muted-foreground text-sm">
          Review what will be imported. Once confirmed, your data is locked into
          a snapshot — rollback is available if anything looks off.
        </p>
      </div>

      {/* Snapshot ID */}
      <div
        className="flex items-center gap-2 rounded-lg bg-muted/50 border border-border px-4 py-2.5"
        data-ocid="bqe_import_snapshot_id"
      >
        <Database className="w-4 h-4 text-muted-foreground shrink-0" />
        <span className="text-xs text-muted-foreground">Snapshot ID:</span>
        <span className="text-xs font-mono text-foreground">
          {mart.snapshotId}
        </span>
        <Badge className="ml-auto bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
          Rollback protection: Enabled
        </Badge>
      </div>

      {/* Domain count cards */}
      <div
        className="grid grid-cols-2 sm:grid-cols-5 gap-3"
        data-ocid="bqe_import_preview_counts"
      >
        {counts.map(({ label, count, domain }) => (
          <div
            key={domain}
            className="rounded-xl bg-card border border-border p-4 text-center space-y-2"
            data-ocid={`bqe_import_count_${domain}`}
          >
            <div className="flex justify-center">
              <div className="relative">
                <CheckCircle className="w-6 h-6 text-primary animate-pulse" />
              </div>
            </div>
            <div className="font-mono text-2xl font-bold tabular-nums text-foreground">
              {count}
            </div>
            <div className="text-xs text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>

      {/* Warnings reminder */}
      {warnings.length > 0 && (
        <div
          className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3"
          data-ocid="bqe_import_preview_warnings"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="text-xs text-amber-800">
            <strong>{warnings.length} warnings</strong> were noted during
            validation. These don't block import, but review them in the
            Scenario Planner after loading.
          </p>
        </div>
      )}

      {/* Rollback assurance */}
      <div className="rounded-xl bg-primary/5 border border-primary/15 p-4 space-y-2">
        <p className="text-sm font-medium text-foreground">Before we import</p>
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-primary shrink-0" />A snapshot
            of your current data will be saved automatically
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-primary shrink-0" />
            Imported data is stored in its own isolated namespace
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-primary shrink-0" />
            Existing Scenario Builder data is never affected
          </li>
        </ul>
      </div>

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
          data-ocid="bqe_preview_back_button"
        >
          <ArrowLeft className="w-4 h-4" /> Go back
        </button>
        <Button
          onClick={onConfirm}
          size="lg"
          data-ocid="bqe_preview_confirm_button"
          className="gap-2 px-8"
        >
          <CheckCircle className="w-4 h-4" /> Confirm Import
        </Button>
      </div>
    </div>
  );
}

// ── Step 5 — Complete ─────────────────────────────────────────────────────────

function StepComplete({
  mart,
  onOpenPlanner,
  onImportMore,
}: {
  mart: BQEDataMart;
  onOpenPlanner: () => void;
  onImportMore: () => void;
}) {
  return (
    <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500 text-center py-4">
      {/* Animated success circle */}
      <div className="flex justify-center">
        <div className="relative">
          <div className="w-24 h-24 rounded-full bg-primary/10 border-4 border-primary flex items-center justify-center animate-in zoom-in-50 duration-700">
            <CheckCircle className="w-12 h-12 text-primary animate-in zoom-in-50 duration-1000" />
          </div>
          <div className="absolute inset-0 rounded-full border-4 border-primary/30 animate-ping" />
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="font-display text-3xl font-bold text-foreground">
          Import Complete!
        </h2>
        <p className="text-muted-foreground text-lg max-w-md mx-auto">
          Your data is ready. Head to the Scenario Planner to start modeling,
          comparing, and optimizing your resource plan.
        </p>
      </div>

      {/* Summary */}
      <div
        className="rounded-xl bg-card border border-border p-5 text-left max-w-sm mx-auto space-y-3"
        data-ocid="bqe_complete_summary"
      >
        <p className="text-sm font-medium text-foreground">What was imported</p>
        {[
          { label: "Resources", count: mart.resources.length },
          { label: "Activities", count: mart.activities.length },
          { label: "Allocations", count: mart.allocations.length },
          { label: "Time actuals", count: mart.actuals.length },
          { label: "Projects", count: mart.projects.length },
        ].map(({ label, count }) => (
          <div
            key={label}
            className="flex items-center justify-between text-sm"
          >
            <span className="text-muted-foreground">{label}</span>
            <span className="font-mono font-bold tabular-nums text-foreground">
              {count}
            </span>
          </div>
        ))}
        <div className="border-t border-border pt-2 text-xs text-muted-foreground">
          Snapshot: <span className="font-mono">{mart.snapshotId}</span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <Button
          size="lg"
          onClick={onOpenPlanner}
          data-ocid="bqe_complete_open_planner_button"
          className="gap-2 w-full sm:w-auto"
        >
          Open Scenario Planner <ArrowRight className="w-4 h-4" />
        </Button>
        <Button
          variant="outline"
          onClick={onImportMore}
          data-ocid="bqe_complete_import_more_button"
          className="gap-2 w-full sm:w-auto"
        >
          <RotateCcw className="w-4 h-4" /> Import More Data
        </Button>
      </div>
    </div>
  );
}
