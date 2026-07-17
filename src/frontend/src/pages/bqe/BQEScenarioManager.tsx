// ─────────────────────────────────────────────────────────────────────────────
// BQE Scenario Manager — right-side panel for what-if scenario editing
// Isolated namespace, uses bqeEngine + bqeTypes only
// ─────────────────────────────────────────────────────────────────────────────

import {
  Archive,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Edit2,
  FileJson,
  LayoutList,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Table,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyWhatIfChange,
  compareScenarios,
  computeScenarioRiskScore,
  undoWhatIfChange,
} from "./bqeEngine";
import type { BQEScenarioComparison, BQEScenarioState } from "./bqeEngine";
import type {
  BQEDataMart,
  BQEScenario,
  BQEScenarioStatus,
  BQEWhatIfChange,
  BQEWhatIfChangeType,
} from "./bqeTypes";

// ── Props ─────────────────────────────────────────────────────────────────────

interface BQEScenarioManagerProps {
  mart: BQEDataMart;
  scenario: BQEScenario | null;
  onScenarioUpdate: (scenario: BQEScenario) => void;
  onClose: () => void;
}

// ── Toast ─────────────────────────────────────────────────────────────────────

type ToastKind = "save" | "export";

interface BQEToast {
  id: number;
  kind: ToastKind;
  message: string;
}

function BQEToastContainer({
  toasts,
  onDismiss,
}: { toasts: BQEToast[]; onDismiss: (id: number) => void }) {
  return (
    <div className="fixed top-4 right-4 z-[99999] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          data-ocid="bqe.scenario_manager.toast"
          className="flex items-center gap-2.5 rounded-xl border border-primary/30 bg-card shadow-xl px-4 py-3 text-sm font-medium text-foreground pointer-events-auto animate-in slide-in-from-top-2 fade-in duration-300 min-w-[260px]"
          style={{ boxShadow: "0 4px 24px oklch(0.45 0.16 240 / 0.18)" }}
        >
          <div className="size-7 rounded-full bg-primary/10 border border-primary/25 flex items-center justify-center shrink-0">
            {t.kind === "save" ? (
              <Check className="size-3.5 text-primary" />
            ) : (
              <Download className="size-3.5 text-primary" />
            )}
          </div>
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-muted-foreground hover:text-foreground transition-colors ml-1"
            aria-label="Dismiss notification"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

function useBQEToast() {
  const [toasts, setToasts] = useState<BQEToast[]>([]);
  const counterRef = useRef(0);

  const show = useCallback((message: string, kind: ToastKind = "save") => {
    const id = ++counterRef.current;
    setToasts((prev) => [...prev, { id, kind, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { toasts, show, dismiss };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function isoNow() {
  return new Date().toISOString();
}

function scenarioToState(scenario: BQEScenario): BQEScenarioState {
  return {
    resources: scenario.editedResources.length
      ? scenario.editedResources
      : scenario.dataMartSnapshot.resources,
    allocations: scenario.editedAllocations.length
      ? scenario.editedAllocations
      : scenario.dataMartSnapshot.allocations,
    tasks: scenario.editedTasks.length
      ? scenario.editedTasks
      : scenario.dataMartSnapshot.projects.flatMap((p) => p.tasks),
    changes: [],
  };
}

function martToState(mart: BQEDataMart): BQEScenarioState {
  return {
    resources: mart.resources,
    allocations: mart.allocations,
    tasks: mart.projects.flatMap((p) => p.tasks),
    changes: [],
  };
}

function changeTypeIcon(type: BQEWhatIfChangeType) {
  const cls = "shrink-0";
  switch (type) {
    case "shift_allocation":
      return <ArrowRight size={14} className={cls} />;
    case "reassign_resource":
      return <Users size={14} className={cls} />;
    case "change_skill":
      return <Sparkles size={14} className={cls} />;
    case "add_task":
      return <Plus size={14} className={cls} />;
    case "remove_task":
      return <X size={14} className={cls} />;
  }
}

function statusColor(status: BQEScenarioStatus) {
  switch (status) {
    case "active":
      return "bg-success/10 text-success border-success/20";
    case "archived":
      return "bg-muted text-muted-foreground border-border";
    default:
      return "bg-primary/10 text-primary border-primary/20";
  }
}

// ── CSV Export ────────────────────────────────────────────────────────────────

function downloadBlob(content: string, filename: string, mime = "text/csv") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(headers: string[], rows: string[][]): string {
  const escapeCsv = (v: string) =>
    v.includes(",") || v.includes('"') || v.includes("\n")
      ? `"${v.replace(/"/g, '""')}"`
      : v;
  return [headers, ...rows].map((r) => r.map(escapeCsv).join(",")).join("\n");
}

function exportMartToCsvFiles(mart: BQEDataMart, scenarioName: string) {
  const slug = scenarioName.replace(/\s+/g, "_").toLowerCase();

  downloadBlob(
    toCsv(
      [
        "employeeId",
        "name",
        "role",
        "skills",
        "standardHoursPerWeek",
        "costRate",
        "billRate",
        "calendar",
      ],
      mart.resources.map((r) => [
        r.employeeId,
        r.name,
        r.role,
        r.skills.join(";"),
        String(r.standardHoursPerWeek),
        String(r.costRate),
        String(r.billRate),
        r.calendar,
      ]),
    ),
    `${slug}_resources.csv`,
  );

  downloadBlob(
    toCsv(
      ["activityId", "name", "skillTags", "costRate", "billRate", "minHours"],
      mart.activities.map((a) => [
        a.activityId,
        a.name,
        a.skillTags.join(";"),
        String(a.costRate),
        String(a.billRate),
        String(a.minHours),
      ]),
    ),
    `${slug}_activities.csv`,
  );

  downloadBlob(
    toCsv(
      [
        "allocationId",
        "projectId",
        "activityId",
        "resourceId",
        "startDate",
        "endDate",
        "allocatedHours",
        "remainingHours",
      ],
      mart.allocations.map((a) => [
        a.allocationId,
        a.projectId,
        a.activityId,
        a.resourceId,
        a.startDate,
        a.endDate,
        String(a.allocatedHours),
        String(a.remainingHours),
      ]),
    ),
    `${slug}_allocations.csv`,
  );

  downloadBlob(
    toCsv(
      [
        "timeEntryId",
        "resourceId",
        "projectId",
        "activityId",
        "date",
        "hoursLogged",
        "billable",
      ],
      mart.actuals.map((a) => [
        a.timeEntryId,
        a.resourceId,
        a.projectId,
        a.activityId,
        a.date,
        String(a.hoursLogged),
        String(a.billable),
      ]),
    ),
    `${slug}_actuals.csv`,
  );

  const taskRows: string[][] = [];
  for (const p of mart.projects) {
    for (const t of p.tasks) {
      taskRows.push([
        p.projectId,
        p.name,
        t.taskId,
        t.name,
        t.phaseId,
        t.assignedResourceId,
        String(t.estimatedHours),
        String(t.actualHours),
        t.startDate,
        t.endDate,
        t.status,
      ]);
    }
  }
  downloadBlob(
    toCsv(
      [
        "projectId",
        "projectName",
        "taskId",
        "taskName",
        "phaseId",
        "assignedResourceId",
        "estimatedHours",
        "actualHours",
        "startDate",
        "endDate",
        "status",
      ],
      taskRows,
    ),
    `${slug}_projects_tasks.csv`,
  );
}

function downloadTemplateCsvs() {
  const templates: [string, string[], string[][]][] = [
    [
      "template_resources.csv",
      [
        "employeeId",
        "name",
        "role",
        "skills",
        "standardHoursPerWeek",
        "costRate",
        "billRate",
        "calendar",
      ],
      [
        [
          "EMP001",
          "Jane Smith",
          "Architect",
          "Revit;BIM",
          "40",
          "95",
          "185",
          "US Standard",
        ],
      ],
    ],
    [
      "template_activities.csv",
      ["activityId", "name", "skillTags", "costRate", "billRate", "minHours"],
      [["ACT001", "Schematic Design", "Revit;BIM", "95", "185", "8"]],
    ],
    [
      "template_allocations.csv",
      [
        "allocationId",
        "projectId",
        "activityId",
        "resourceId",
        "startDate",
        "endDate",
        "allocatedHours",
        "remainingHours",
      ],
      [
        [
          "ALLOC001",
          "PROJ001",
          "ACT001",
          "EMP001",
          "2025-06-01",
          "2025-08-31",
          "320",
          "160",
        ],
      ],
    ],
    [
      "template_actuals.csv",
      [
        "timeEntryId",
        "resourceId",
        "projectId",
        "activityId",
        "date",
        "hoursLogged",
        "billable",
      ],
      [["TE001", "EMP001", "PROJ001", "ACT001", "2025-06-15", "8", "true"]],
    ],
    [
      "template_projects_tasks.csv",
      [
        "projectId",
        "projectName",
        "taskId",
        "taskName",
        "phaseId",
        "assignedResourceId",
        "estimatedHours",
        "actualHours",
        "startDate",
        "endDate",
        "status",
      ],
      [
        [
          "PROJ001",
          "City Hall Renovation",
          "TASK001",
          "Site Survey",
          "PHASE001",
          "EMP001",
          "40",
          "20",
          "2025-06-01",
          "2025-06-15",
          "in_progress",
        ],
      ],
    ],
  ];
  for (const [filename, headers, rows] of templates) {
    downloadBlob(toCsv(headers, rows), filename);
  }
}

// ── Comparison Panel ──────────────────────────────────────────────────────────

function ComparisonPanel({
  comparison,
}: { comparison: BQEScenarioComparison }) {
  const riskColor =
    comparison.riskScore < 30
      ? "text-success"
      : comparison.riskScore < 60
        ? "text-warning"
        : "text-destructive";

  const utilDelta = comparison.utilizationDelta;
  const overDelta =
    comparison.overAllocatedAfter - comparison.overAllocatedBefore;
  const skillDelta =
    comparison.skillCoverageAfter - comparison.skillCoverageBefore;

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-border bg-muted/30 p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-foreground uppercase tracking-wide">
            Risk Score
          </span>
          <ShieldAlert size={14} className={riskColor} />
        </div>
        <div className="flex items-center gap-3">
          <div className="flex-1 h-3 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${comparison.riskScore < 30 ? "bg-success" : comparison.riskScore < 60 ? "bg-warning" : "bg-destructive"}`}
              style={{ width: `${comparison.riskScore}%` }}
            />
          </div>
          <span
            className={`text-xl font-display font-bold tabular-nums ${riskColor}`}
          >
            {comparison.riskScore}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-border bg-card p-2 text-center">
          <p className="text-[10px] text-muted-foreground mb-0.5">
            Utilization
          </p>
          <p
            className={`text-sm font-bold tabular-nums flex items-center justify-center gap-0.5 ${utilDelta > 0 ? "text-warning" : "text-success"}`}
          >
            {utilDelta > 0 ? (
              <TrendingUp size={12} />
            ) : (
              <TrendingDown size={12} />
            )}
            {Math.abs(utilDelta).toFixed(1)}%
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-2 text-center">
          <p className="text-[10px] text-muted-foreground mb-0.5">Over-alloc</p>
          <p
            className={`text-sm font-bold tabular-nums ${overDelta > 0 ? "text-destructive" : overDelta < 0 ? "text-success" : "text-muted-foreground"}`}
          >
            {overDelta > 0 ? `+${overDelta}` : overDelta}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-2 text-center">
          <p className="text-[10px] text-muted-foreground mb-0.5">Skills</p>
          <p
            className={`text-sm font-bold tabular-nums ${skillDelta > 0 ? "text-success" : skillDelta < 0 ? "text-destructive" : "text-muted-foreground"}`}
          >
            {skillDelta > 0
              ? `+${skillDelta.toFixed(1)}%`
              : `${skillDelta.toFixed(1)}%`}
          </p>
        </div>
      </div>

      {comparison.recommendations.length > 0 && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-1.5">
          <p className="text-xs font-semibold text-primary uppercase tracking-wide">
            Recommendations
          </p>
          <ul className="space-y-1">
            {comparison.recommendations.slice(0, 3).map((rec) => (
              <li key={rec} className="text-xs text-foreground flex gap-1.5">
                <span className="text-primary mt-0.5 shrink-0">•</span>
                {rec}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Power BI Guide ────────────────────────────────────────────────────────────

function PowerBiGuide() {
  return (
    <div className="rounded-xl border border-border bg-muted/20 p-3 text-xs text-muted-foreground space-y-2">
      <p className="font-semibold text-foreground text-sm">
        Power BI Data Model
      </p>
      <p>Connect the 5 CSV tables using these relationship keys:</p>
      <pre className="font-mono text-[11px] bg-muted rounded-lg p-2 overflow-x-auto leading-relaxed whitespace-pre">
        {`resources (employeeId)
    └─ allocations (resourceId → employeeId)
    └─ actuals (resourceId → employeeId)

activities (activityId)
    └─ allocations (activityId → activityId)
    └─ actuals (activityId → activityId)

projects_tasks (projectId)
    └─ allocations (projectId → projectId)
    └─ actuals (projectId → projectId)`}
      </pre>
      <p>
        Use <span className="font-mono text-foreground">allocationId</span> as
        the primary key for the allocations table.
      </p>
    </div>
  );
}

// ── Action Cards ──────────────────────────────────────────────────────────────

function ShiftAllocationCard({
  mart,
  onApply,
}: { mart: BQEDataMart; onApply: (change: BQEWhatIfChange) => void }) {
  const [allocId, setAllocId] = useState("");
  const [delta, setDelta] = useState(0);

  function handleApply() {
    if (!allocId) return;
    const alloc = mart.allocations.find((a) => a.allocationId === allocId);
    if (!alloc) return;
    const s = new Date(alloc.startDate);
    const e = new Date(alloc.endDate);
    s.setDate(s.getDate() + delta);
    e.setDate(e.getDate() + delta);
    onApply({
      changeType: "shift_allocation",
      entityId: allocId,
      before: { startDate: alloc.startDate, endDate: alloc.endDate },
      after: {
        startDate: s.toISOString().slice(0, 10),
        endDate: e.toISOString().slice(0, 10),
        deltaDays: delta,
      },
      description: `Shift allocation ${allocId} by ${delta > 0 ? "+" : ""}${delta} days`,
    });
    setAllocId("");
    setDelta(0);
  }

  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-3">
      <p className="text-xs font-semibold text-foreground uppercase tracking-wide flex items-center gap-1.5">
        <ArrowRight size={13} className="text-primary" />
        Shift Allocation
      </p>
      <div className="space-y-2">
        <label
          htmlFor="shift-alloc-select"
          className="text-xs text-muted-foreground block"
        >
          Allocation
        </label>
        <select
          id="shift-alloc-select"
          data-ocid="bqe.shift_allocation.select"
          value={allocId}
          onChange={(e) => setAllocId(e.target.value)}
          className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="">Select allocation…</option>
          {mart.allocations.map((a) => {
            const res = mart.resources.find(
              (r) => r.employeeId === a.resourceId,
            );
            const proj = mart.projects.find((p) => p.projectId === a.projectId);
            return (
              <option key={a.allocationId} value={a.allocationId}>
                {res?.name ?? a.resourceId} — {proj?.name ?? a.projectId} (
                {a.startDate})
              </option>
            );
          })}
        </select>
        <label
          htmlFor="shift-delta-range"
          className="text-xs text-muted-foreground block"
        >
          Shift by:{" "}
          <span className="font-semibold text-foreground">
            {delta > 0 ? `+${delta}` : delta} days
          </span>
        </label>
        <input
          id="shift-delta-range"
          data-ocid="bqe.shift_allocation.delta.input"
          type="range"
          min={-30}
          max={30}
          value={delta}
          onChange={(e) => setDelta(Number.parseInt(e.target.value))}
          className="w-full accent-primary"
        />
      </div>
      <button
        type="button"
        data-ocid="bqe.shift_allocation.apply.button"
        disabled={!allocId}
        onClick={handleApply}
        className="w-full rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Apply Shift
      </button>
    </div>
  );
}

function ReassignResourceCard({
  mart,
  onApply,
}: { mart: BQEDataMart; onApply: (change: BQEWhatIfChange) => void }) {
  const [allocId, setAllocId] = useState("");
  const [newResourceId, setNewResourceId] = useState("");

  const currentAlloc = mart.allocations.find((a) => a.allocationId === allocId);
  const currentRes = mart.resources.find(
    (r) => r.employeeId === currentAlloc?.resourceId,
  );
  const newRes = mart.resources.find((r) => r.employeeId === newResourceId);

  function handleApply() {
    if (!allocId || !newResourceId || !currentAlloc) return;
    onApply({
      changeType: "reassign_resource",
      entityId: allocId,
      before: { resourceId: currentAlloc.resourceId },
      after: { resourceId: newResourceId },
      description: `Reassign ${currentRes?.name ?? currentAlloc.resourceId} → ${newRes?.name ?? newResourceId}`,
    });
    setAllocId("");
    setNewResourceId("");
  }

  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-3">
      <p className="text-xs font-semibold text-foreground uppercase tracking-wide flex items-center gap-1.5">
        <Users size={13} className="text-primary" />
        Reassign Resource
      </p>
      <div className="space-y-2">
        <label
          htmlFor="reassign-alloc-select"
          className="text-xs text-muted-foreground block"
        >
          Allocation
        </label>
        <select
          id="reassign-alloc-select"
          data-ocid="bqe.reassign_resource.alloc.select"
          value={allocId}
          onChange={(e) => setAllocId(e.target.value)}
          className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="">Select allocation…</option>
          {mart.allocations.map((a) => {
            const res = mart.resources.find(
              (r) => r.employeeId === a.resourceId,
            );
            const proj = mart.projects.find((p) => p.projectId === a.projectId);
            return (
              <option key={a.allocationId} value={a.allocationId}>
                {res?.name ?? a.resourceId} — {proj?.name ?? a.projectId}
              </option>
            );
          })}
        </select>
        {currentRes && (
          <p className="text-[10px] text-muted-foreground">
            Current:{" "}
            <span className="text-foreground font-medium">
              {currentRes.name}
            </span>{" "}
            ({currentRes.role})
          </p>
        )}
        <label
          htmlFor="reassign-new-resource-select"
          className="text-xs text-muted-foreground block"
        >
          New Resource
        </label>
        <select
          id="reassign-new-resource-select"
          data-ocid="bqe.reassign_resource.new_resource.select"
          value={newResourceId}
          onChange={(e) => setNewResourceId(e.target.value)}
          className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="">Select resource…</option>
          {mart.resources
            .filter((r) => r.employeeId !== currentAlloc?.resourceId)
            .map((r) => (
              <option key={r.employeeId} value={r.employeeId}>
                {r.name} ({r.role})
              </option>
            ))}
        </select>
        {newRes && (
          <p className="text-[10px] text-success">
            New: <span className="font-medium">{newRes.name}</span> — Bill rate
            ${newRes.billRate}/h
          </p>
        )}
      </div>
      <button
        type="button"
        data-ocid="bqe.reassign_resource.apply.button"
        disabled={!allocId || !newResourceId}
        onClick={handleApply}
        className="w-full rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Apply Reassignment
      </button>
    </div>
  );
}

function UpdateSkillsCard({
  mart,
  onApply,
}: { mart: BQEDataMart; onApply: (change: BQEWhatIfChange) => void }) {
  const [resourceId, setResourceId] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const resource = mart.resources.find((r) => r.employeeId === resourceId);

  function handleResourceChange(id: string) {
    setResourceId(id);
    const res = mart.resources.find((r) => r.employeeId === id);
    setSkills(res ? [...res.skills] : []);
  }

  function addSkill() {
    const trimmed = newSkill.trim();
    if (trimmed && !skills.includes(trimmed)) setSkills([...skills, trimmed]);
    setNewSkill("");
    inputRef.current?.focus();
  }

  function removeSkill(skill: string) {
    setSkills(skills.filter((s) => s !== skill));
  }

  function handleApply() {
    if (!resourceId || !resource) return;
    onApply({
      changeType: "change_skill",
      entityId: resourceId,
      before: { skills: resource.skills },
      after: { skills },
      description: `Update skills for ${resource.name}: ${skills.join(", ")}`,
    });
  }

  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-3">
      <p className="text-xs font-semibold text-foreground uppercase tracking-wide flex items-center gap-1.5">
        <Sparkles size={13} className="text-primary" />
        Update Skills
      </p>
      <div className="space-y-2">
        <label
          htmlFor="update-skills-resource-select"
          className="text-xs text-muted-foreground block"
        >
          Resource
        </label>
        <select
          id="update-skills-resource-select"
          data-ocid="bqe.update_skills.resource.select"
          value={resourceId}
          onChange={(e) => handleResourceChange(e.target.value)}
          className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="">Select resource…</option>
          {mart.resources.map((r) => (
            <option key={r.employeeId} value={r.employeeId}>
              {r.name}
            </option>
          ))}
        </select>
        {resourceId && (
          <>
            <div className="flex flex-wrap gap-1 min-h-6">
              {skills.map((s) => (
                <span
                  key={s}
                  className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] bg-primary/10 text-primary border border-primary/20"
                >
                  {s}
                  <button
                    type="button"
                    onClick={() => removeSkill(s)}
                    className="hover:text-destructive transition-colors"
                    aria-label={`Remove skill ${s}`}
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-1.5">
              <input
                ref={inputRef}
                data-ocid="bqe.update_skills.add_skill.input"
                type="text"
                placeholder="Add skill (Enter)"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                className="flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <button
                type="button"
                onClick={addSkill}
                className="rounded-lg border border-border bg-card px-2 py-1.5 hover:bg-muted transition-colors"
                aria-label="Add skill"
              >
                <Plus size={12} className="text-foreground" />
              </button>
            </div>
          </>
        )}
      </div>
      <button
        type="button"
        data-ocid="bqe.update_skills.apply.button"
        disabled={!resourceId}
        onClick={handleApply}
        className="w-full rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Apply Skill Update
      </button>
    </div>
  );
}

function AddTaskCard({
  mart,
  onApply,
}: { mart: BQEDataMart; onApply: (change: BQEWhatIfChange) => void }) {
  const [projectId, setProjectId] = useState("");
  const [taskName, setTaskName] = useState("");
  const [estimatedHours, setEstimatedHours] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [assignedResourceId, setAssignedResourceId] = useState("");

  const project = mart.projects.find((p) => p.projectId === projectId);
  const firstPhase = project?.phases[0];

  function handleApply() {
    if (!projectId || !taskName || !startDate || !endDate) return;
    const newTask = {
      taskId: `TASK-${Date.now()}`,
      phaseId: firstPhase?.phaseId ?? "",
      name: taskName,
      assignedResourceId,
      estimatedHours: Number.parseFloat(estimatedHours) || 0,
      actualHours: 0,
      startDate,
      endDate,
      dependencies: [],
      status: "not_started" as const,
    };
    onApply({
      changeType: "add_task",
      entityId: newTask.taskId,
      before: {},
      after: newTask as unknown as Record<string, unknown>,
      description: `Add task "${taskName}" to ${project?.name ?? projectId}`,
    });
    setTaskName("");
    setEstimatedHours("");
    setStartDate("");
    setEndDate("");
    setAssignedResourceId("");
  }

  const valid = projectId && taskName && startDate && endDate;

  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-3">
      <p className="text-xs font-semibold text-foreground uppercase tracking-wide flex items-center gap-1.5">
        <Plus size={13} className="text-primary" />
        Add Task
      </p>
      <div className="space-y-2">
        <label
          htmlFor="add-task-project-select"
          className="text-xs text-muted-foreground block"
        >
          Project
        </label>
        <select
          id="add-task-project-select"
          data-ocid="bqe.add_task.project.select"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="">Select project…</option>
          {mart.projects.map((p) => (
            <option key={p.projectId} value={p.projectId}>
              {p.name}
            </option>
          ))}
        </select>
        <label
          htmlFor="add-task-name-input"
          className="text-xs text-muted-foreground block"
        >
          Task Name
        </label>
        <input
          id="add-task-name-input"
          data-ocid="bqe.add_task.name.input"
          type="text"
          placeholder="e.g. Foundation Review"
          value={taskName}
          onChange={(e) => setTaskName(e.target.value)}
          className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="add-task-hours-input"
              className="text-xs text-muted-foreground block mb-1"
            >
              Est. Hours
            </label>
            <input
              id="add-task-hours-input"
              data-ocid="bqe.add_task.hours.input"
              type="number"
              min={0}
              placeholder="40"
              value={estimatedHours}
              onChange={(e) => setEstimatedHours(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <div>
            <label
              htmlFor="add-task-resource-select"
              className="text-xs text-muted-foreground block mb-1"
            >
              Assign To
            </label>
            <select
              id="add-task-resource-select"
              data-ocid="bqe.add_task.resource.select"
              value={assignedResourceId}
              onChange={(e) => setAssignedResourceId(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="">Unassigned</option>
              {mart.resources.map((r) => (
                <option key={r.employeeId} value={r.employeeId}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="add-task-start-input"
              className="text-xs text-muted-foreground block mb-1"
            >
              Start Date
            </label>
            <input
              id="add-task-start-input"
              data-ocid="bqe.add_task.start_date.input"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          <div>
            <label
              htmlFor="add-task-end-input"
              className="text-xs text-muted-foreground block mb-1"
            >
              End Date
            </label>
            <input
              id="add-task-end-input"
              data-ocid="bqe.add_task.end_date.input"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
        </div>
      </div>
      <button
        type="button"
        data-ocid="bqe.add_task.apply.button"
        disabled={!valid}
        onClick={handleApply}
        className="w-full rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Add Task
      </button>
    </div>
  );
}

// ── Collapsible section ───────────────────────────────────────────────────────

function CollapsibleSection({
  title,
  children,
  defaultOpen = true,
  ocid,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  ocid?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-border">
      <button
        type="button"
        data-ocid={ocid}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-foreground uppercase tracking-wide hover:bg-muted/30 transition-colors"
      >
        <span className="flex items-center gap-2">
          <span className="w-1 h-4 rounded-full bg-primary/60 shrink-0" />
          {title}
        </span>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      {open && <div className="px-4 pb-4 space-y-3">{children}</div>}
    </div>
  );
}

// ── Save Button with states ───────────────────────────────────────────────────

type SaveState = "idle" | "saving" | "saved";

function SaveButton({
  onClick,
  hasUnsaved,
}: { onClick: () => void; hasUnsaved: boolean }) {
  const [state, setState] = useState<SaveState>("idle");

  function handleClick() {
    if (state !== "idle") return;
    setState("saving");
    onClick();
    setTimeout(() => {
      setState("saved");
      setTimeout(() => setState("idle"), 2000);
    }, 500);
  }

  return (
    <button
      type="button"
      data-ocid="bqe.scenario_manager.save.button"
      onClick={handleClick}
      disabled={state === "saving"}
      className={`relative flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all duration-300 ${
        state === "saved"
          ? "bg-success/15 text-success border border-success/30"
          : hasUnsaved
            ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30 ring-2 ring-primary/20"
            : "bg-primary text-primary-foreground hover:bg-primary/90"
      }`}
      title="Save scenario"
    >
      {state === "saving" ? (
        <>
          <Loader2 size={11} className="animate-spin" />
          Saving…
        </>
      ) : state === "saved" ? (
        <>
          <Check size={11} />
          Saved!
        </>
      ) : (
        <>
          <Save size={11} />
          {hasUnsaved ? "Save *" : "Save"}
        </>
      )}
    </button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function BQEScenarioManager({
  mart,
  scenario,
  onScenarioUpdate,
  onClose,
}: BQEScenarioManagerProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(scenario?.name ?? "");
  const [comparison, setComparison] = useState<BQEScenarioComparison | null>(
    null,
  );
  const [showPBIGuide, setShowPBIGuide] = useState(false);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const { toasts, show: showToast, dismiss } = useBQEToast();

  const [localState, setLocalState] = useState<BQEScenarioState>(() =>
    scenario ? scenarioToState(scenario) : martToState(mart),
  );

  // Reset local state when scenario changes — track by id only to avoid infinite re-renders
  const scenarioId = scenario?.id ?? null;
  const scenarioRef = useRef(scenario);
  scenarioRef.current = scenario;
  useEffect(() => {
    const s = scenarioRef.current;
    if (s && scenarioId) {
      setLocalState(scenarioToState(s));
      setDraftName(s.name);
      setHasUnsaved(false);
    }
  }, [scenarioId]);

  const riskScore = useMemo(
    () => computeScenarioRiskScore(localState, mart),
    [localState, mart],
  );

  if (!scenario) {
    return (
      <div
        data-ocid="bqe.scenario_manager.no_scenario"
        className="flex flex-col h-full items-center justify-center gap-4 px-6 text-center"
      >
        <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center">
          <LayoutList size={24} className="text-primary" />
        </div>
        <p className="text-sm text-muted-foreground">
          No scenario selected. Create or open a scenario from the planner to
          start modeling.
        </p>
        <button
          type="button"
          data-ocid="bqe.scenario_manager.close.button"
          onClick={onClose}
          className="text-xs text-primary hover:underline"
        >
          Close Panel
        </button>
      </div>
    );
  }

  function applyChange(change: BQEWhatIfChange) {
    const next = applyWhatIfChange(localState, change);
    setLocalState(next);
    setHasUnsaved(true);
  }

  function undoChange(index: number) {
    const next = undoWhatIfChange(localState, index);
    setLocalState(next);
    setHasUnsaved(true);
  }

  const activeScenario = scenario;

  function handleSave() {
    onScenarioUpdate({
      ...activeScenario,
      name: draftName || activeScenario.name,
      editedResources: localState.resources,
      editedAllocations: localState.allocations,
      editedTasks: localState.tasks,
      updatedAt: isoNow(),
    });
    setHasUnsaved(false);
    showToast("Scenario saved successfully", "save");
  }

  function handleArchive() {
    onScenarioUpdate({
      ...activeScenario,
      status: "archived",
      updatedAt: isoNow(),
    });
    showToast("Scenario archived", "save");
  }

  function handleCompare() {
    const baseState = martToState(mart);
    const result = compareScenarios(baseState, localState, mart);
    setComparison(result);
  }

  function handleExportJson() {
    const manifest = {
      version: "1.0",
      exportedAt: isoNow(),
      snapshotId: mart.snapshotId,
      scenario: activeScenario,
      mart,
      whatIfChanges: localState.changes,
    };
    downloadBlob(
      JSON.stringify(manifest, null, 2),
      `${activeScenario.name.replace(/\s+/g, "_")}_scenario.json`,
      "application/json",
    );
    showToast("Export complete — check your downloads folder", "export");
  }

  function handleExportCsv() {
    exportMartToCsvFiles(mart, activeScenario.name);
    showToast("Power BI export complete — 5 CSV files downloaded", "export");
  }

  const nameInputId = "scenario-name-input";

  return (
    <>
      <BQEToastContainer toasts={toasts} onDismiss={dismiss} />
      <div
        data-ocid="bqe.scenario_manager.panel"
        className="flex flex-col h-full bg-card border-l border-border overflow-hidden"
        style={{ width: "480px", minWidth: "320px" }}
      >
        {/* Panel Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {editingName ? (
              <div className="flex items-center gap-1.5 flex-1">
                <label htmlFor={nameInputId} className="sr-only">
                  Scenario name
                </label>
                <input
                  id={nameInputId}
                  data-ocid="bqe.scenario_manager.name.input"
                  type="text"
                  value={draftName}
                  ref={(el) => {
                    if (el) el.focus();
                  }}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    setHasUnsaved(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setEditingName(false);
                    if (e.key === "Escape") {
                      setDraftName(scenario.name);
                      setEditingName(false);
                    }
                  }}
                  className="flex-1 rounded-lg border border-primary px-2 py-1 text-sm font-semibold text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <button
                  type="button"
                  data-ocid="bqe.scenario_manager.name_confirm.button"
                  onClick={() => setEditingName(false)}
                  className="p-1 rounded hover:bg-muted text-success transition-colors"
                  aria-label="Confirm name"
                >
                  <Check size={14} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm font-semibold text-foreground truncate">
                  {draftName || scenario.name}
                </span>
                {hasUnsaved && (
                  <span
                    className="size-1.5 rounded-full bg-warning shrink-0 animate-pulse"
                    title="Unsaved changes"
                  />
                )}
                <button
                  type="button"
                  data-ocid="bqe.scenario_manager.name_edit.button"
                  onClick={() => setEditingName(true)}
                  className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0"
                  aria-label="Edit scenario name"
                >
                  <Edit2 size={12} />
                </button>
              </div>
            )}

            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${statusColor(scenario.status)}`}
            >
              {scenario.status}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-2">
            <SaveButton onClick={handleSave} hasUnsaved={hasUnsaved} />
            <button
              type="button"
              data-ocid="bqe.scenario_manager.archive.button"
              onClick={handleArchive}
              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              title="Archive scenario"
            >
              <Archive size={14} />
            </button>
            <button
              type="button"
              data-ocid="bqe.scenario_manager.close.button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Close panel"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Unsaved changes banner */}
        {hasUnsaved && (
          <div className="shrink-0 flex items-center justify-between px-4 py-2 bg-warning/8 border-b border-warning/20">
            <p className="text-[11px] text-warning font-medium flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-warning inline-block animate-pulse" />
              You have unsaved changes
            </p>
            <button
              type="button"
              className="text-[11px] text-primary font-semibold hover:underline"
              onClick={handleSave}
            >
              Save now
            </button>
          </div>
        )}

        {/* Timestamps */}
        <div className="px-4 py-2 flex gap-4 text-[10px] text-muted-foreground border-b border-border shrink-0">
          <span>
            Created {new Date(scenario.createdAt).toLocaleDateString()}
          </span>
          <span>
            Updated {new Date(scenario.updatedAt).toLocaleDateString()}
          </span>
          <span className="ml-auto">
            Risk:{" "}
            <span
              className={`font-bold tabular-nums ${riskScore < 30 ? "text-success" : riskScore < 60 ? "text-warning" : "text-destructive"}`}
            >
              {riskScore}
            </span>
            /100
          </span>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {/* Changes Panel */}
          <CollapsibleSection
            title={`What-If Changes (${localState.changes.length})`}
            ocid="bqe.scenario_manager.changes_section.toggle"
          >
            {localState.changes.length === 0 ? (
              <div
                data-ocid="bqe.scenario_manager.changes.empty_state"
                className="flex flex-col items-center gap-2 py-4 text-center"
              >
                <div className="size-9 rounded-xl bg-muted/50 flex items-center justify-center">
                  <Sparkles size={16} className="text-muted-foreground" />
                </div>
                <p className="text-xs text-muted-foreground">
                  No changes yet — use the actions below to start modeling
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {localState.changes.map((change, idx) => (
                  <li
                    key={`change-${change.changeType}-${change.entityId}-${idx}`}
                    data-ocid={`bqe.scenario_manager.change.${idx + 1}`}
                    className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2"
                  >
                    <span className="text-primary mt-0.5">
                      {changeTypeIcon(change.changeType)}
                    </span>
                    <p className="flex-1 text-xs text-foreground leading-relaxed">
                      {change.description}
                    </p>
                    <button
                      type="button"
                      data-ocid={`bqe.scenario_manager.undo.${idx + 1}`}
                      onClick={() => undoChange(idx)}
                      className="shrink-0 p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive transition-colors"
                      aria-label="Undo change"
                      title="Undo this change"
                    >
                      <RotateCcw size={11} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CollapsibleSection>

          {/* What-If Actions */}
          <CollapsibleSection
            title="What-If Actions"
            ocid="bqe.scenario_manager.actions_section.toggle"
          >
            <ShiftAllocationCard mart={mart} onApply={applyChange} />
            <ReassignResourceCard mart={mart} onApply={applyChange} />
            <UpdateSkillsCard mart={mart} onApply={applyChange} />
            <AddTaskCard mart={mart} onApply={applyChange} />
          </CollapsibleSection>

          {/* Scenario Comparison */}
          <CollapsibleSection
            title="Scenario Comparison"
            ocid="bqe.scenario_manager.comparison_section.toggle"
            defaultOpen={false}
          >
            <button
              type="button"
              data-ocid="bqe.scenario_manager.compare.button"
              onClick={handleCompare}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
            >
              <TrendingUp size={13} />
              Compare with Base Data
            </button>
            {comparison && <ComparisonPanel comparison={comparison} />}
          </CollapsibleSection>

          {/* Export Actions */}
          <CollapsibleSection
            title="Export"
            ocid="bqe.scenario_manager.export_section.toggle"
            defaultOpen={false}
          >
            <div className="space-y-2">
              <button
                type="button"
                data-ocid="bqe.scenario_manager.export_json.button"
                onClick={handleExportJson}
                className="w-full flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
              >
                <FileJson size={14} className="text-primary shrink-0" />
                <div className="text-left">
                  <p className="font-semibold">Export for Re-Import (JSON)</p>
                  <p className="text-muted-foreground text-[10px] mt-0.5">
                    Full scenario + mart snapshot — reimportable
                  </p>
                </div>
                <Download size={12} className="ml-auto text-muted-foreground" />
              </button>

              <button
                type="button"
                data-ocid="bqe.scenario_manager.export_csv.button"
                onClick={handleExportCsv}
                className="w-full flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
              >
                <Table size={14} className="text-success shrink-0" />
                <div className="text-left">
                  <p className="font-semibold">Export for Power BI (5 CSVs)</p>
                  <p className="text-muted-foreground text-[10px] mt-0.5">
                    Resources, Activities, Allocations, Actuals, Tasks
                  </p>
                </div>
                <Download size={12} className="ml-auto text-muted-foreground" />
              </button>

              <button
                type="button"
                data-ocid="bqe.scenario_manager.export_templates.button"
                onClick={downloadTemplateCsvs}
                className="w-full flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
              >
                <LayoutList
                  size={14}
                  className="text-muted-foreground shrink-0"
                />
                <div className="text-left">
                  <p className="font-semibold">Download Template CSVs</p>
                  <p className="text-muted-foreground text-[10px] mt-0.5">
                    Blank import templates for all 5 domains
                  </p>
                </div>
                <Download size={12} className="ml-auto text-muted-foreground" />
              </button>

              <button
                type="button"
                data-ocid="bqe.scenario_manager.pbi_guide.toggle"
                onClick={() => setShowPBIGuide((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-primary hover:underline"
              >
                Power BI Data Model Guide
                {showPBIGuide ? (
                  <ChevronDown size={12} />
                ) : (
                  <ChevronRight size={12} />
                )}
              </button>
              {showPBIGuide && <PowerBiGuide />}
            </div>
          </CollapsibleSection>
        </div>
      </div>
    </>
  );
}
