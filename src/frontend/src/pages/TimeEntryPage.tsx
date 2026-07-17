import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useTeamContext } from "@/contexts/TeamContext";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DEMO_TIME_CATEGORIES,
  getWeekDates,
  useProjects,
  useTimeCategories,
} from "@/hooks/useBackend";
import type {
  Project,
  ResourceAllocation,
  TimeCategory,
} from "@/hooks/useBackend";
import { useBackendService } from "@/hooks/useBackendService";
import AppLayout from "@/layouts/AppLayout";
import { Wifi } from "lucide-react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Lock,
  RotateCcw,
  RotateCw,
  Save,
  Timer,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import ProjectLink from "@/components/ProjectLink";
import { DayView } from "@/components/time/DayView";
import { QuickEntryBar } from "@/components/time/QuickEntryBar";
import { TeamReview } from "@/components/time/TeamReview";
import {
  TimerIndicator,
  TimerModal,
  useTimer,
} from "@/components/time/TimerWidget";
import type {
  CellData,
  CellTint,
  HistoryEntry,
  ParsedEntry,
  WeekEntries,
} from "@/components/time/timeTypes";
import {
  DAY_LABELS,
  formatDateKey,
  formatDayHeader,
  getCellKey,
  getDayTotal,
  getRowHours,
} from "@/components/time/timeTypes";

// ── Constants ─────────────────────────────────────────────────────────────────

const DRAFT_KEY = "c-core-timeentry-draft";
const MAX_HISTORY = 20;

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatWeekRange(dates: Date[]): string {
  const start = dates[0];
  const end = dates[6];
  return `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

function getDayStatus(total: number): "optimal" | "light" | "heavy" | "empty" {
  if (total === 0) return "empty";
  if (total >= 7 && total <= 8.5) return "optimal";
  if (total >= 5) return "light";
  return "heavy";
}

function getCellTint(
  projectId: string,
  dayKey: string,
  entries: WeekEntries,
  allDates: Date[],
  allocation: ResourceAllocation | undefined,
): CellTint {
  if (!allocation) return "none";
  const cap = allocation.weeklyCapHours;
  const weekTotal = getRowHours(projectId, allDates, entries);
  const cellHours = entries.get(getCellKey(projectId, dayKey))?.hours ?? 0;
  if (cellHours === 0) return "none";
  const pct = weekTotal / cap;
  if (pct <= 0.8) return "ok";
  if (pct <= 1.0) return "warn";
  return "over";
}

function buildInitialEntries(userId: string, dates: Date[]): WeekEntries {
  const map: WeekEntries = new Map();
  if (!dates.length) return map;

  const seedData: Array<{
    rowId: string;
    dayOffset: number;
    hours: number;
    notes: string;
  }> = [];

  if (userId === "user-3") {
    seedData.push(
      {
        rowId: "proj-1",
        dayOffset: 0,
        hours: 6,
        notes:
          "Technical analysis and research for east wing deliverables — coordinated with lead consultant on key findings.",
      },
      {
        rowId: "proj-1",
        dayOffset: 1,
        hours: 4,
        notes:
          "Client review session for solution approach. Incorporated feedback into next iteration.",
      },
      {
        rowId: "proj-2",
        dayOffset: 1,
        hours: 2.5,
        notes:
          "Updated project deliverables for phases 3-5, incorporating stakeholder revisions.",
      },
      {
        rowId: "proj-2",
        dayOffset: 2,
        hours: 5,
        notes:
          "Documentation updates, coordination with technical consultants.",
      },
      {
        rowId: "proj-3",
        dayOffset: 3,
        hours: 3,
        notes: "Strategic concept development, stakeholder alignment review.",
      },
      {
        rowId: "cat-1",
        dayOffset: 0,
        hours: 1,
        notes: "Weekly team standup and project status updates.",
      },
      {
        rowId: "cat-2",
        dayOffset: 4,
        hours: 2,
        notes: "Advanced training session — technical tools and workflows.",
      },
    );
  } else if (userId === "user-2") {
    seedData.push(
      {
        rowId: "proj-1",
        dayOffset: 0,
        hours: 3,
        notes: "Reviewed deliverables and responded to client change requests.",
      },
      {
        rowId: "proj-3",
        dayOffset: 1,
        hours: 4,
        notes: "Weekly client coordination call, milestone schedule review.",
      },
      {
        rowId: "proj-3",
        dayOffset: 2,
        hours: 3.5,
        notes:
          "Budget reconciliation with finance team, change order analysis.",
      },
      {
        rowId: "cat-1",
        dayOffset: 0,
        hours: 1,
        notes: "PM team sync, resource planning updates.",
      },
      {
        rowId: "cat-5",
        dayOffset: 3,
        hours: 2,
        notes:
          "Proposal preparation for Westside Community Center opportunity.",
      },
    );
  } else if (userId === "user-1") {
    seedData.push(
      {
        rowId: "proj-2",
        dayOffset: 0,
        hours: 2,
        notes:
          "Principal QA review of deliverable package, verified compliance and quality standards.",
      },
      {
        rowId: "proj-3",
        dayOffset: 1,
        hours: 1.5,
        notes:
          "Executive client meeting — project status and strategic direction.",
      },
      {
        rowId: "cat-1",
        dayOffset: 0,
        hours: 1.5,
        notes: "Executive leadership team meeting, firm strategy discussion.",
      },
      {
        rowId: "cat-5",
        dayOffset: 2,
        hours: 3,
        notes:
          "RFP response review for downtown mixed-use opportunity, finalist presentation prep.",
      },
    );
  }

  for (const seed of seedData) {
    if (seed.dayOffset >= dates.length) continue;
    const dateKey = formatDateKey(dates[seed.dayOffset]);
    map.set(getCellKey(seed.rowId, dateKey), {
      hours: seed.hours,
      notes: seed.notes,
    });
  }
  return map;
}

// ── BudgetSidebarCard ─────────────────────────────────────────────────────────

function BudgetSidebarCard({
  project,
  allocation,
  weekLoggedHours,
  isHighlighted,
  onClick,
}: {
  project: Project;
  allocation: ResourceAllocation;
  weekLoggedHours: number;
  isHighlighted: boolean;
  onClick: () => void;
}) {
  const cap = allocation.weeklyCapHours;
  const remaining = Math.max(0, cap - weekLoggedHours);
  const pct = cap > 0 ? (weekLoggedHours / cap) * 100 : 0;
  const status = pct > 100 ? "critical" : pct > 80 ? "warning" : "on-track";
  const runwayDays =
    weekLoggedHours > 0
      ? Math.max(
          0,
          Math.round(
            (allocation.allocatedHours - weekLoggedHours) /
              (weekLoggedHours / 5),
          ),
        )
      : null;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left rounded-lg border p-3 transition-all ${
        isHighlighted
          ? "border-accent/60 bg-accent/5 shadow-sm"
          : "border-border hover:border-border/80 hover:bg-muted/10"
      }`}
      data-ocid={`budget-card-${project.id}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <ProjectLink
          projectId={project.id}
          projectName={project.name}
          className="text-xs font-semibold"
        />
        <span
          className={`status-badge shrink-0 ${status === "on-track" ? "status-on-track" : status === "warning" ? "status-warning" : "status-critical"}`}
        >
          {status === "on-track"
            ? "On Track"
            : status === "warning"
              ? "Warning"
              : "Over Cap"}
        </span>
      </div>
      <div className="budget-progress-bar mb-1.5">
        <div
          className={`h-full rounded-full transition-all ${status === "on-track" ? "budget-progress-fill-on-track" : status === "warning" ? "budget-progress-fill-warning" : "budget-progress-fill-critical"}`}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
      <p className="text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground num">
          {weekLoggedHours}h
        </span>{" "}
        of {cap}h weekly cap
        {" · "}
        <span className="text-success font-medium num">
          {remaining}h remaining
        </span>
      </p>
      {runwayDays !== null && (
        <p className="text-[10px] text-muted-foreground/70 italic mt-1">
          Runway: ~{runwayDays} days at current pace
        </p>
      )}
    </button>
  );
}

// ── CellPopover ───────────────────────────────────────────────────────────────

function CellPopover({
  rowId: _r,
  dayKey: _d,
  initial,
  onSave,
  onCancel,
  anchorRef,
}: {
  rowId: string;
  dayKey: string;
  initial: CellData;
  onSave: (data: CellData) => void;
  onCancel: () => void;
  anchorRef: React.RefObject<HTMLTableCellElement | null>;
}) {
  const [hours, setHours] = useState(
    initial.hours === 0 ? "" : String(initial.hours),
  );
  const [notes, setNotes] = useState(initial.notes);
  const [notesError, setNotesError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onCancel();
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [onCancel, anchorRef]);

  function handleSave() {
    const h = Number.parseFloat(hours) || 0;
    if (h > 0 && !notes.trim()) {
      setNotesError(true);
      return;
    }
    onSave({ hours: h, notes: notes.trim() });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    }
    if (e.key === "Escape") onCancel();
  }

  return (
    <dialog
      ref={popoverRef}
      open
      aria-label="Edit time entry"
      className="absolute z-50 top-full left-0 mt-1 w-72 rounded-lg border border-border bg-card shadow-xl p-3 space-y-3 m-0"
    >
      <div>
        <label
          htmlFor="cell-hours-input"
          className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block"
        >
          Hours
        </label>
        <div className="flex gap-1.5">
          {[0.5, 1, 2, 4, 8].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHours(String(h))}
              className={`text-xs px-2 py-1 rounded border transition-colors ${
                hours === String(h)
                  ? "bg-accent text-accent-foreground border-accent"
                  : "border-border text-muted-foreground hover:border-accent/50 hover:text-foreground"
              }`}
            >
              {h}h
            </button>
          ))}
          <input
            ref={inputRef}
            id="cell-hours-input"
            type="number"
            min={0}
            max={24}
            step={0.5}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1 min-w-0 rounded border border-input bg-background px-2 py-1 text-sm text-foreground text-center focus:outline-none focus:ring-1 focus:ring-ring"
            placeholder="0.0"
            data-ocid="cell-hours-input"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="cell-notes-input"
          className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 block"
        >
          Notes
          {notesError && (
            <span className="ml-2 text-destructive normal-case font-normal">
              Required when hours &gt; 0
            </span>
          )}
        </label>
        <Textarea
          id="cell-notes-input"
          rows={3}
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            if (e.target.value.trim()) setNotesError(false);
          }}
          onKeyDown={handleKeyDown}
          placeholder="What did you work on? (required)"
          className={`text-sm resize-none text-foreground placeholder:text-muted-foreground ${notesError ? "border-destructive ring-1 ring-destructive" : ""}`}
          data-ocid="cell-notes-input"
        />
      </div>

      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={handleSave}
          className="flex-1"
          data-ocid="cell-save-btn"
        >
          Save
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onCancel}
          data-ocid="cell-cancel-btn"
        >
          <X className="size-3.5" />
        </Button>
      </div>
    </dialog>
  );
}

// ── ContextMenu ───────────────────────────────────────────────────────────────

interface ContextMenuState {
  x: number;
  y: number;
  rowId: string;
  dayKey: string;
}

function ContextMenu({
  state,
  onClose,
  onFillWeek,
  onClearCell,
  onCopyToTomorrow,
}: {
  state: ContextMenuState;
  onClose: () => void;
  onFillWeek: (rowId: string, dayKey: string) => void;
  onClearCell: (rowId: string, dayKey: string) => void;
  onCopyToTomorrow: (rowId: string, dayKey: string) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node))
        onClose();
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const items = [
    {
      label: "Fill week (Mon–Fri)",
      action: () => {
        onFillWeek(state.rowId, state.dayKey);
        onClose();
      },
    },
    {
      label: "Copy to tomorrow",
      action: () => {
        onCopyToTomorrow(state.rowId, state.dayKey);
        onClose();
      },
    },
    {
      label: "Clear cell",
      action: () => {
        onClearCell(state.rowId, state.dayKey);
        onClose();
      },
      danger: true,
    },
  ];

  return (
    <div
      ref={menuRef}
      className="fixed z-[60] rounded-lg border border-border bg-popover shadow-xl py-1 min-w-[180px]"
      style={{ top: state.y, left: state.x }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={item.action}
          className={`w-full text-left px-4 py-2 text-sm hover:bg-muted/20 transition-colors ${item.danger ? "text-destructive" : "text-foreground"}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

// ── TimeGridCell ──────────────────────────────────────────────────────────────

function TimeGridCell({
  rowId,
  dayKey,
  isActive,
  data,
  ghostData,
  tint,
  isPast,
  isLocked,
  onActivate,
  onSave,
  onCancel,
  onContextMenu,
  isCategory,
}: {
  rowId: string;
  dayKey: string;
  isActive: boolean;
  data: CellData | undefined;
  ghostData: CellData | undefined;
  tint: CellTint;
  isPast: boolean;
  isLocked: boolean;
  onActivate: (rowId: string, dayKey: string) => void;
  onSave: (rowId: string, dayKey: string, data: CellData) => void;
  onCancel: () => void;
  onContextMenu: (e: React.MouseEvent, rowId: string, dayKey: string) => void;
  isCategory: boolean;
}) {
  const cellRef = useRef<HTMLTableCellElement>(null);
  const hasData = data && data.hours > 0;
  const showGhost = !hasData && ghostData && ghostData.hours > 0;
  const showMissingNudge = isPast && !hasData && !isLocked;

  const tintClass = isCategory
    ? hasData
      ? "bg-muted/30"
      : ""
    : tint === "ok"
      ? "bg-success/10"
      : tint === "warn"
        ? "bg-warning/10"
        : tint === "over"
          ? "bg-destructive/10"
          : "";

  return (
    <td
      ref={cellRef}
      className={`relative border-r border-border/50 text-center transition-colors group ${tintClass} ${
        isActive ? "ring-2 ring-inset ring-accent z-20" : ""
      } ${showMissingNudge ? "animate-missing-nudge" : ""}`}
      style={{ minWidth: "88px", height: "52px" }}
      data-ocid={`cell-${rowId}-${dayKey}`}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e, rowId, dayKey);
      }}
    >
      {isLocked && (
        <div className="absolute inset-0 bg-muted/30 flex items-center justify-center z-10 pointer-events-none">
          <Lock className="size-3.5 text-muted-foreground" />
        </div>
      )}

      <button
        type="button"
        className={`absolute inset-0 w-full h-full flex flex-col items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
          isLocked ? "cursor-not-allowed" : "cursor-pointer hover:bg-accent/5"
        }`}
        onClick={() => !isLocked && onActivate(rowId, dayKey)}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isLocked) {
            e.preventDefault();
            onActivate(rowId, dayKey);
          }
        }}
        aria-label={`${rowId} ${dayKey} time entry`}
        disabled={isLocked}
      >
        {hasData ? (
          <div className="flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 w-full">
            <span className="text-sm font-bold text-foreground">
              {data.hours}h
            </span>
            {data.notes && (
              <span className="text-[10px] text-muted-foreground truncate w-full text-center leading-tight">
                {data.notes.slice(0, 18)}
                {data.notes.length > 18 ? "…" : ""}
              </span>
            )}
            {tint === "over" && (
              <AlertTriangle className="size-3 text-destructive absolute top-1 right-1" />
            )}
          </div>
        ) : showGhost ? (
          <div className="flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 w-full opacity-30 hover:opacity-50 transition-opacity">
            <span className="text-sm font-bold text-foreground">
              {ghostData.hours}h
            </span>
            <span className="text-[9px] text-muted-foreground">Last week</span>
          </div>
        ) : (
          <span className="text-muted-foreground text-xs group-hover:text-foreground transition-colors">
            —
          </span>
        )}
      </button>

      {isActive && cellRef.current && (
        <CellPopover
          rowId={rowId}
          dayKey={dayKey}
          initial={data ?? (showGhost ? ghostData! : { hours: 0, notes: "" })}
          onSave={(d) => onSave(rowId, dayKey, d)}
          onCancel={onCancel}
          anchorRef={cellRef}
        />
      )}
    </td>
  );
}

// ── WeeklyGridRow ─────────────────────────────────────────────────────────────

function SectionHeader({
  label,
  colCount,
}: { label: string; colCount: number }) {
  return (
    <tr>
      <td
        colSpan={colCount}
        className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground bg-muted/30 border-b border-border/50"
        style={{
          position: "sticky",
          left: 0,
          zIndex: 5,
        }}
      >
        {label}
      </td>
    </tr>
  );
}

function WeeklyGridRow({
  rowId,
  name,
  color,
  isCategory,
  dates,
  entries,
  lastWeekEntries,
  pendingCell,
  allocation,
  rowTotal,
  isHighlighted,
  isWeekLocked,
  onActivate,
  onSave,
  onCancelCell,
  onRowClick,
  onContextMenu,
}: {
  rowId: string;
  name: string;
  color?: string;
  isCategory: boolean;
  dates: Date[];
  entries: WeekEntries;
  lastWeekEntries: WeekEntries;
  pendingCell: { rowId: string; dayKey: string } | null;
  allocation: ResourceAllocation | undefined;
  rowTotal: number;
  isHighlighted: boolean;
  isWeekLocked: boolean;
  onActivate: (rowId: string, dayKey: string) => void;
  onSave: (rowId: string, dayKey: string, data: CellData) => void;
  onCancelCell: () => void;
  onRowClick: (rowId: string) => void;
  onContextMenu: (e: React.MouseEvent, rowId: string, dayKey: string) => void;
}) {
  const capPct = allocation
    ? (rowTotal / allocation.weeklyCapHours) * 100
    : null;
  const today = formatDateKey(new Date());

  return (
    <tr
      className={`border-b border-border/50 transition-colors ${isHighlighted ? "bg-accent/5" : "hover:bg-muted/10"}`}
      onClick={() => onRowClick(rowId)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onRowClick(rowId);
      }}
      tabIndex={-1}
    >
      <td
        className="px-3 py-0 border-r border-border bg-card"
        style={{
          minWidth: "180px",
          position: "sticky",
          left: 0,
          zIndex: 10,
          boxShadow: "2px 0 4px -1px rgba(0,0,0,0.06)",
        }}
      >
        <div className="flex items-center gap-2 py-2">
          {color && (
            <span
              className="size-2.5 rounded-full shrink-0"
              style={{ background: color }}
            />
          )}
          <div className="min-w-0">
            {isCategory ? (
              <p className="text-sm font-medium text-foreground truncate leading-tight">
                {name}
              </p>
            ) : (
              <ProjectLink
                projectId={rowId}
                projectName={name}
                className="text-sm font-medium"
              />
            )}
            {allocation && (
              <div className="flex items-center gap-1.5 mt-0.5">
                <div className="budget-progress-bar w-16 h-1">
                  <div
                    className={`h-full transition-all rounded-full ${capPct != null && capPct > 100 ? "bg-destructive" : capPct != null && capPct > 80 ? "bg-warning" : "bg-success"}`}
                    style={{ width: `${Math.min(capPct ?? 0, 100)}%` }}
                  />
                </div>
                <span className="text-[10px] text-muted-foreground">
                  {rowTotal}/{allocation.weeklyCapHours}h
                </span>
              </div>
            )}
          </div>
        </div>
      </td>

      {dates.map((date) => {
        const dayKey = formatDateKey(date);
        const cellKey = getCellKey(rowId, dayKey);
        const cellData = entries.get(cellKey);
        const lastWeekKey = getCellKey(rowId, dayKey);
        const ghostData = lastWeekEntries.get(lastWeekKey);
        const isActive =
          pendingCell?.rowId === rowId && pendingCell?.dayKey === dayKey;
        const isPast = dayKey < today;
        const tint = isCategory
          ? "none"
          : getCellTint(rowId, dayKey, entries, dates, allocation);

        return (
          <TimeGridCell
            key={dayKey}
            rowId={rowId}
            dayKey={dayKey}
            isActive={isActive}
            data={cellData}
            ghostData={ghostData}
            tint={tint}
            isPast={isPast}
            isLocked={isWeekLocked}
            onActivate={onActivate}
            onSave={onSave}
            onCancel={onCancelCell}
            onContextMenu={onContextMenu}
            isCategory={isCategory}
          />
        );
      })}

      <td
        className="px-3 text-center border-l border-border/50"
        style={{ minWidth: "80px" }}
      >
        <span
          className={`text-sm font-bold num ${rowTotal > 0 ? "text-foreground" : "text-muted-foreground"}`}
        >
          {rowTotal > 0 ? `${rowTotal}h` : "—"}
        </span>
        {allocation && (
          <p
            className={`text-[10px] mt-0.5 num ${capPct != null && capPct > 100 ? "text-destructive" : capPct != null && capPct > 80 ? "text-warning" : "text-muted-foreground"}`}
          >
            /{allocation.weeklyCapHours}h
          </p>
        )}
      </td>
    </tr>
  );
}

// ── MobileBudgetSummary ───────────────────────────────────────────────────────

function MobileBudgetSummary({
  projects,
  allocationByProject,
  dates,
  activeEntries,
  highlightedRowId,
  setHighlightedRowId,
}: {
  projects: Project[];
  allocationByProject: Map<string, ResourceAllocation>;
  dates: Date[];
  activeEntries: WeekEntries;
  highlightedRowId: string | null;
  setHighlightedRowId: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const allocatedProjects = projects.filter((p) =>
    allocationByProject.has(p.id),
  );
  if (allocatedProjects.length === 0) return null;

  // Compute totals for compact summary row
  const totalLogged = allocatedProjects.reduce(
    (sum, p) => sum + getRowHours(p.id, dates, activeEntries),
    0,
  );
  const totalCap = allocatedProjects.reduce((sum, p) => {
    const a = allocationByProject.get(p.id);
    return sum + (a?.weeklyCapHours ?? 0);
  }, 0);
  const overCount = allocatedProjects.filter((p) => {
    const a = allocationByProject.get(p.id);
    if (!a) return false;
    return getRowHours(p.id, dates, activeEntries) > a.weeklyCapHours;
  }).length;

  return (
    <div className="border-b border-border bg-card/95 shrink-0">
      {/* Compact pill row — always visible */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-2 text-xs"
        data-ocid="mobile-budget-toggle"
      >
        <div className="flex items-center gap-3">
          <Clock className="size-3.5 text-muted-foreground shrink-0" />
          <span className="font-medium text-foreground">
            {totalLogged}h / {totalCap}h
          </span>
          {overCount > 0 && (
            <span className="status-badge status-critical text-[10px]">
              {overCount} over cap
            </span>
          )}
          {overCount === 0 && totalLogged > 0 && (
            <span className="status-badge status-on-track text-[10px]">
              On Track
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground">
            Budget Status
          </span>
          {open ? (
            <ChevronUp className="size-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="size-3.5 text-muted-foreground" />
          )}
        </div>
      </button>
      {open && (
        <div className="px-4 pb-3 space-y-2 border-t border-border/50">
          {allocatedProjects.map((project) => {
            const allocation = allocationByProject.get(project.id);
            if (!allocation) return null;
            return (
              <BudgetSidebarCard
                key={project.id}
                project={project}
                allocation={allocation}
                weekLoggedHours={getRowHours(project.id, dates, activeEntries)}
                isHighlighted={highlightedRowId === project.id}
                onClick={() =>
                  setHighlightedRowId(
                    highlightedRowId === project.id ? null : project.id,
                  )
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

type ViewMode = "week" | "day";

export default function TimeEntryPage() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const userId = user?.id ?? "user-3";
  const firmId = user?.firmId ?? "firm-1";
  const role = user?.role ?? "staff";
  const isManagerOrAdmin = role === "admin" || role === "project_manager";

  const backendService = useBackendService();

  const [weekOffset, setWeekOffset] = useState(0);
  const dates = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  const [weekEntries, setWeekEntries] = useState<WeekEntries>(() => {
    // Try to restore from localStorage draft
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as [string, CellData][];
        return new Map(parsed);
      }
    } catch {
      // fall through to default
    }
    return buildInitialEntries(userId, getWeekDates(0));
  });
  const [pendingCell, setPendingCell] = useState<{
    rowId: string;
    dayKey: string;
  } | null>(null);
  const [highlightedRowId, setHighlightedRowId] = useState<string | null>(null);
  const [copyConfirmOpen, setCopyConfirmOpen] = useState(false);
  // On mobile, default to day view; on desktop, default to week view
  const [viewMode, setViewMode] = useState<ViewMode>(isMobile ? "day" : "week");
  const [showTimerModal, setShowTimerModal] = useState(false);
  const [isWeekLocked, setIsWeekLocked] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [bulkDraft, setBulkDraft] = useState<WeekEntries | null>(null);

  // Undo/redo history
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  // Auto-save state
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const { data: projects = [] } = useProjects();
  const { data: categories = [] } = useTimeCategories();

  // ── Use shared TeamContext allocations so Resource Planning changes propagate ──
  const teamCtx = useTeamContext();
  const userAllocations = teamCtx.getAllocationsForUser(userId);

  const {
    timerState,
    elapsed,
    startTimer,
    pauseTimer,
    resumeTimer,
    stopTimer,
  } = useTimer();

  const userProjectIds = new Set(userAllocations.map((a) => a.projectId));
  const assignedProjects = projects.filter(
    (p) => p.status === "active" && userProjectIds.has(p.id),
  );

  const effectiveAllocations =
    userAllocations.length > 0
      ? userAllocations
      : teamCtx.allocations.filter((a) => a.userId === userId);

  const allocationByProject = new Map(
    effectiveAllocations.map((a) => [a.projectId, a]),
  );

  const effectiveCategories: TimeCategory[] =
    categories.length > 0 ? categories : [...DEMO_TIME_CATEGORIES];
  const activeCategories = effectiveCategories.filter((c) => c.isActive);

  const effectiveProjects =
    assignedProjects.length > 0
      ? assignedProjects
      : projects.filter(
          (p) => p.status === "active" && allocationByProject.has(p.id),
        );

  const allRowIds = [
    ...effectiveProjects.map((p) => p.id),
    ...activeCategories.map((c) => c.id),
  ];

  const colCount = 1 + 7 + 1;

  // Last week entries for ghost values
  const lastWeekDates = useMemo(
    () => getWeekDates(weekOffset - 1),
    [weekOffset],
  );
  const [lastWeekEntries] = useState<WeekEntries>(() =>
    buildInitialEntries(userId, getWeekDates(-1)),
  );

  // ── History helpers ─────────────────────────────────────────────────────────

  function pushHistory(entries: WeekEntries, label: string) {
    setHistory((prev) => {
      const newHistory = prev.slice(0, historyIdx + 1);
      newHistory.push({ entries: new Map(entries), label });
      return newHistory.slice(-MAX_HISTORY);
    });
    setHistoryIdx((prev) => Math.min(prev + 1, MAX_HISTORY - 1));
  }

  function handleUndo() {
    if (historyIdx <= 0) return;
    const entry = history[historyIdx - 1];
    if (entry) {
      setWeekEntries(new Map(entry.entries));
      setHistoryIdx((prev) => prev - 1);
    }
  }

  function handleRedo() {
    if (historyIdx >= history.length - 1) return;
    const entry = history[historyIdx + 1];
    if (entry) {
      setWeekEntries(new Map(entry.entries));
      setHistoryIdx((prev) => prev + 1);
    }
  }

  // Auto-save draft to localStorage every 30s
  useEffect(() => {
    const interval = setInterval(() => {
      try {
        const serialized = JSON.stringify(Array.from(weekEntries.entries()));
        localStorage.setItem(DRAFT_KEY, serialized);
        setLastSaved(new Date());
        setHasUnsaved(false);
      } catch {
        // localStorage unavailable
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [weekEntries]);

  // ── Load from backend on mount (merge with local drafts) ─────────────────
  const { getTimeEntriesByUser, isReady: backendReady } = backendService;
  useEffect(() => {
    if (!backendReady) return;
    getTimeEntriesByUser(userId)
      .then((entries) => {
        if (!entries.length) return;
        setWeekEntries((prev) => {
          const next = new Map(prev);
          for (const entry of entries) {
            const key = getCellKey(entry.projectId, entry.date);
            const existing = next.get(key);
            // Backend wins unless we have a local draft with no entryId (not yet saved)
            if (!existing || existing.entryId) {
              next.set(key, {
                hours: entry.hours,
                notes: entry.description,
                entryId: entry.id,
                submitted:
                  entry.status === "submitted" || entry.status === "approved",
              });
            }
          }
          return next;
        });
      })
      .catch(() => {
        // Network unavailable — keep local drafts
      });
  }, [backendReady, userId, getTimeEntriesByUser]);

  // Keyboard shortcuts (Ctrl+Z / Ctrl+Y)
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "y" || (e.key === "z" && e.shiftKey))
      ) {
        e.preventDefault();
        handleRedo();
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  });

  // ── Cell handlers ─────────────────────────────────────────────────────────

  function handleActivate(rowId: string, dayKey: string) {
    setPendingCell({ rowId, dayKey });
  }

  const handleSave = async (rowId: string, dayKey: string, data: CellData) => {
    pushHistory(weekEntries, `Edit ${rowId} ${dayKey}`);
    const key = getCellKey(rowId, dayKey);

    // Determine if this is a project row (has an allocation) or a time category
    const isProjectRow =
      allocationByProject.has(rowId) ||
      effectiveProjects.some((p) => p.id === rowId);

    // Optimistically update local state + localStorage
    const rollbackEntries = new Map(weekEntries);
    setWeekEntries((prev) => {
      const next = new Map(prev);
      if (data.hours === 0 && !data.notes) next.delete(key);
      else next.set(key, data);
      syncLoggedHoursForProject(rowId, next);
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify(Array.from(next.entries())),
        );
      } catch {}
      return next;
    });
    setPendingCell(null);

    // For time categories (non-project admin time), skip backend call — just save locally
    if (!isProjectRow) {
      setHasUnsaved(false);
      toast.success("Time saved.", { duration: 2000 });
      return;
    }

    // Write to backend — only show success after backend confirms
    try {
      const existingId = weekEntries.get(key)?.entryId;
      let savedEntry: import("@/backend").TimeEntry;

      if (existingId) {
        // Update existing backend entry
        savedEntry = await backendService.updateTimeEntry({
          id: existingId,
          projectId: rowId,
          userId,
          firmId,
          date: dayKey,
          hours: data.hours,
          billable: true,
          description: data.notes,
          status: "draft",
          isArchived: false,
          createdAt: BigInt(Date.now()) * BigInt(1_000_000),
        });
      } else if (data.hours > 0) {
        // Create new backend entry
        savedEntry = await backendService.createTimeEntry({
          projectId: rowId,
          userId,
          firmId,
          date: dayKey,
          hours: data.hours,
          billable: true,
          description: data.notes,
          status: "draft",
        });
      } else {
        // Clearing an entry that was never saved to backend — just local
        setHasUnsaved(false);
        toast.success("Time cleared.", { duration: 2000 });
        return;
      }

      // Backend confirmed — store the entryId for future updates
      setWeekEntries((prev) => {
        const next = new Map(prev);
        const cell = next.get(key);
        if (cell) next.set(key, { ...cell, entryId: savedEntry.id });
        try {
          localStorage.setItem(
            DRAFT_KEY,
            JSON.stringify(Array.from(next.entries())),
          );
        } catch {}
        return next;
      });
      setHasUnsaved(false);
      toast.success("Time saved.", { duration: 2000 });
    } catch (err) {
      // Backend failed — revert optimistic update
      setWeekEntries(rollbackEntries);
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify(Array.from(rollbackEntries.entries())),
        );
      } catch {}
      const msg = err instanceof Error ? err.message : "Save failed";
      toast.error(`Could not save: ${msg}`);
    }
  };

  function syncLoggedHoursForProject(projectId: string, entries: WeekEntries) {
    const total = dates.reduce((sum, d) => {
      const k = getCellKey(projectId, formatDateKey(d));
      return sum + (entries.get(k)?.hours ?? 0);
    }, 0);
    const alloc = allocationByProject.get(projectId);
    if (alloc) {
      const existingLogged =
        alloc.loggedHours ?? Math.round(alloc.allocatedHours * 0.65);
      const prevWeekTotal = dates.reduce((sum, d) => {
        const k = getCellKey(projectId, formatDateKey(d));
        const existing = weekEntries.get(k)?.hours ?? 0;
        return sum + existing;
      }, 0);
      const newTotal = existingLogged - prevWeekTotal + total;
      teamCtx.updateAllocationLoggedHours(
        userId,
        projectId,
        Math.max(0, newTotal),
      );
    }
  }

  function handleCancelCell() {
    setPendingCell(null);
  }

  // ── Quick Entry Bar handler ────────────────────────────────────────────────

  function handleQuickAdd(parsed: ParsedEntry) {
    if (!parsed.projectId || !parsed.hours || !parsed.dayKey) {
      toast.error("Please select a project and enter hours");
      return;
    }
    pushHistory(weekEntries, "Quick add");
    const key = getCellKey(parsed.projectId, parsed.dayKey);
    setWeekEntries((prev) => {
      const next = new Map(prev);
      next.set(key, { hours: parsed.hours!, notes: parsed.notes ?? "" });
      return next;
    });
    setHasUnsaved(true);
    toast.success(`Added ${parsed.hours}h to ${parsed.projectName}`);
  }

  // ── Timer handlers ────────────────────────────────────────────────────────

  function handleTimerStop() {
    const result = stopTimer();
    if (result.hours > 0 && result.projectId) {
      const key = getCellKey(result.projectId, result.dayKey);
      setWeekEntries((prev) => {
        const next = new Map(prev);
        const existing = next.get(key);
        next.set(key, {
          hours: (existing?.hours ?? 0) + result.hours,
          notes: result.notes || existing?.notes || "",
        });
        return next;
      });
      toast.success(
        `Timer stopped — added ${result.hours}h to ${result.projectName}`,
      );
      setHasUnsaved(true);
    }
  }

  // ── Context menu actions ──────────────────────────────────────────────────

  function handleContextMenu(
    e: React.MouseEvent,
    rowId: string,
    dayKey: string,
  ) {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, rowId, dayKey });
  }

  function handleFillWeek(rowId: string, dayKey: string) {
    const sourceData = weekEntries.get(getCellKey(rowId, dayKey));
    if (!sourceData || sourceData.hours === 0) return;
    pushHistory(weekEntries, "Fill week");
    setWeekEntries((prev) => {
      const next = new Map(prev);
      for (const date of dates.slice(0, 5)) {
        const dk = formatDateKey(date);
        if (dk !== dayKey) {
          next.set(getCellKey(rowId, dk), { ...sourceData });
        }
      }
      return next;
    });
    setHasUnsaved(true);
    toast.success("Filled Mon–Fri with same hours");
  }

  function handleClearCell(rowId: string, dayKey: string) {
    pushHistory(weekEntries, "Clear cell");
    setWeekEntries((prev) => {
      const next = new Map(prev);
      next.delete(getCellKey(rowId, dayKey));
      return next;
    });
    setHasUnsaved(true);
  }

  function handleCopyToTomorrow(rowId: string, dayKey: string) {
    const sourceData = weekEntries.get(getCellKey(rowId, dayKey));
    if (!sourceData || sourceData.hours === 0) return;
    const sourceDate = dates.find((d) => formatDateKey(d) === dayKey);
    if (!sourceDate) return;
    const tomorrow = new Date(sourceDate);
    tomorrow.setDate(sourceDate.getDate() + 1);
    const tomorrowKey = formatDateKey(tomorrow);
    pushHistory(weekEntries, "Copy to tomorrow");
    setWeekEntries((prev) => {
      const next = new Map(prev);
      next.set(getCellKey(rowId, tomorrowKey), { ...sourceData });
      return next;
    });
    setHasUnsaved(true);
    toast.success("Copied to tomorrow");
  }

  // ── Bulk actions ──────────────────────────────────────────────────────────

  function handleRepeatLastWeek() {
    const draftEntries = new Map(weekEntries);
    for (const rowId of allRowIds) {
      for (let i = 0; i < 7; i++) {
        const lastKey = getCellKey(rowId, formatDateKey(lastWeekDates[i]));
        const thisKey = getCellKey(rowId, formatDateKey(dates[i]));
        const lastData = lastWeekEntries.get(lastKey);
        if (lastData) {
          draftEntries.set(thisKey, { ...lastData, isDraft: true });
        }
      }
    }
    setBulkDraft(draftEntries);
    setBulkMenuOpen(false);
  }

  function confirmBulkDraft() {
    if (!bulkDraft) return;
    pushHistory(weekEntries, "Repeat last week");
    setWeekEntries(
      new Map(
        Array.from(bulkDraft.entries()).map(([k, v]) => [
          k,
          { hours: v.hours, notes: v.notes },
        ]),
      ),
    );
    setBulkDraft(null);
    setHasUnsaved(true);
    toast.success("Applied last week's hours");
  }

  function clearDrafts() {
    setBulkDraft(null);
  }

  function handleCopyLastWeek() {
    const newEntries = new Map(weekEntries);
    for (const rowId of allRowIds) {
      for (let i = 0; i < 7; i++) {
        const lastKey = getCellKey(rowId, formatDateKey(lastWeekDates[i]));
        const thisKey = getCellKey(rowId, formatDateKey(dates[i]));
        const lastData = lastWeekEntries.get(lastKey);
        if (lastData) newEntries.set(thisKey, { ...lastData });
      }
    }
    pushHistory(weekEntries, "Copy last week");
    setWeekEntries(newEntries);
    setCopyConfirmOpen(false);
    setHasUnsaved(true);
    toast.success("Copied last week's entries");
  }

  // ── Summary stats ─────────────────────────────────────────────────────────

  const activeEntries = bulkDraft ?? weekEntries;

  const weekTotalHours = allRowIds.reduce(
    (sum, id) => sum + getRowHours(id, dates, activeEntries),
    0,
  );

  const totalAllocated = effectiveAllocations.reduce(
    (s, a) => s + a.weeklyCapHours,
    0,
  );
  const utilPct =
    totalAllocated > 0
      ? Math.round((weekTotalHours / totalAllocated) * 100)
      : 0;

  const weekStatus: "on-track" | "behind" | "over" =
    utilPct >= 80 && utilPct <= 105
      ? "on-track"
      : utilPct > 105
        ? "over"
        : "behind";

  const adminSummary = activeCategories
    .map((c) => ({ cat: c, hours: getRowHours(c.id, dates, activeEntries) }))
    .filter((x) => x.hours > 0);

  const lastSavedLabel = lastSaved
    ? `Draft saved ${Math.round((Date.now() - lastSaved.getTime()) / 60000)}m ago`
    : null;

  // ── Effective view mode (force day view on mobile) ───────────────────────

  const effectiveViewMode: ViewMode = isMobile ? "day" : viewMode;

  return (
    <AppLayout>
      <div className="flex-1 flex flex-col overflow-hidden min-h-0">
        {/* Page header */}
        <div className="border-b border-border bg-card px-3 md:px-6 py-3 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {/* Left: title + view tabs (desktop only) */}
            <div className="flex items-center gap-3">
              <h1 className="text-base md:text-lg font-display font-semibold text-foreground">
                Time Entry
              </h1>
              {/* View toggle — desktop only */}
              <div className="hidden md:flex items-center bg-muted/30 rounded-lg p-0.5 gap-0.5">
                {(["week", "day"] as ViewMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors capitalize ${
                      viewMode === mode
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    data-ocid={`view-${mode}`}
                  >
                    {mode} View
                  </button>
                ))}
              </div>
            </div>

            {/* Center: week nav — desktop week view only */}
            {effectiveViewMode === "week" && (
              <div className="hidden md:flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWeekOffset((o) => o - 1)}
                  aria-label="Previous week"
                  data-ocid="btn-prev-week"
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <span className="text-sm font-medium text-foreground min-w-[176px] text-center">
                  {formatWeekRange(dates)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWeekOffset((o) => o + 1)}
                  aria-label="Next week"
                  data-ocid="btn-next-week"
                >
                  <ChevronRight className="size-4" />
                </Button>
                {weekOffset !== 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setWeekOffset(0)}
                    data-ocid="btn-this-week"
                  >
                    Today
                  </Button>
                )}
              </div>
            )}

            {/* Right: actions */}
            <div className="flex items-center gap-1.5">
              {/* Timer indicator */}
              {timerState?.isRunning && (
                <TimerIndicator
                  elapsed={elapsed}
                  projectName={timerState.projectName}
                  onStop={handleTimerStop}
                  onOpen={() => setShowTimerModal(true)}
                />
              )}

              {/* Live Sync indicator — desktop only */}
              <span
                className="hidden sm:flex items-center gap-1.5 text-xs text-success/80 font-medium"
                title="Synced with Resource Planning allocations"
              >
                <Wifi className="size-3" />
                <span className="hidden lg:inline">
                  Synced with resource plan
                </span>
              </span>

              {/* Unsaved indicator */}
              {hasUnsaved && (
                <span className="hidden sm:flex text-xs text-warning items-center gap-1">
                  <span className="size-1.5 rounded-full bg-warning" />
                  <span className="hidden md:inline">Unsaved</span>
                </span>
              )}
              {lastSavedLabel && !hasUnsaved && (
                <span className="hidden md:inline text-xs text-muted-foreground">
                  {lastSavedLabel}
                </span>
              )}

              {/* Undo/redo — desktop only */}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleUndo}
                disabled={historyIdx <= 0}
                aria-label="Undo"
                data-ocid="btn-undo"
                className="hidden md:inline-flex"
              >
                <RotateCcw className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRedo}
                disabled={historyIdx >= history.length - 1}
                aria-label="Redo"
                data-ocid="btn-redo"
                className="hidden md:inline-flex"
              >
                <RotateCw className="size-3.5" />
              </Button>

              {/* Timer button */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowTimerModal(true)}
                data-ocid="btn-start-timer"
                className="min-h-[44px] md:min-h-0"
              >
                <Timer className="size-3.5 md:mr-1.5" />
                <span className="hidden md:inline">Timer</span>
              </Button>

              {/* Bulk actions — desktop only */}
              <div className="relative hidden md:block">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setBulkMenuOpen((v) => !v)}
                  data-ocid="btn-bulk-actions"
                >
                  <Copy className="size-3.5 mr-1.5" />
                  Bulk
                </Button>
                {bulkMenuOpen && (
                  <div className="absolute right-0 top-full mt-1 rounded-lg border border-border bg-popover shadow-xl py-1 min-w-[180px] z-50">
                    {[
                      {
                        label: "Repeat last week",
                        action: handleRepeatLastWeek,
                      },
                      {
                        label: "Copy last week (confirm)",
                        action: () => {
                          setCopyConfirmOpen(true);
                          setBulkMenuOpen(false);
                        },
                      },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={item.action}
                        className="w-full text-left px-4 py-2 text-sm text-foreground hover:bg-muted/20"
                      >
                        {item.label}
                      </button>
                    ))}
                    {bulkDraft && (
                      <button
                        type="button"
                        onClick={clearDrafts}
                        className="w-full text-left px-4 py-2 text-sm text-destructive hover:bg-muted/20"
                      >
                        Clear all drafts
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Lock toggle — desktop only */}
              <Button
                variant={isWeekLocked ? "default" : "outline"}
                size="sm"
                onClick={() => setIsWeekLocked((v) => !v)}
                data-ocid="btn-lock-week"
                className="hidden md:inline-flex"
              >
                <Lock className="size-3.5 md:mr-1.5" />
                <span className="hidden md:inline">
                  {isWeekLocked ? "Locked" : "Lock"}
                </span>
              </Button>

              {/* Submit */}
              <Button
                size="sm"
                onClick={async () => {
                  // Collect all draft entries for the current week that have a backend ID
                  const weekEntryList = Array.from(
                    weekEntries.entries(),
                  ).filter(([, cell]) => cell.entryId && !cell.submitted);

                  let successCount = 0;
                  let failCount = 0;

                  for (const [, cell] of weekEntryList) {
                    if (!cell.entryId) continue;
                    try {
                      const submitted = await backendService.submitTimeEntry({
                        id: cell.entryId,
                        projectId: "",
                        userId,
                        firmId,
                        date: "",
                        hours: cell.hours,
                        billable: true,
                        description: cell.notes,
                        status: "submitted",
                        isArchived: false,
                        createdAt: BigInt(0),
                      });
                      // Mark cell as submitted
                      setWeekEntries((prev) => {
                        const next = new Map(prev);
                        // Find the cell key for this entryId
                        for (const [k, v] of next.entries()) {
                          if (v.entryId === submitted.id) {
                            next.set(k, { ...v, submitted: true });
                          }
                        }
                        return next;
                      });
                      successCount++;
                    } catch {
                      failCount++;
                    }
                  }

                  // Sync logged hours and lock the week
                  for (const [projectId] of allocationByProject) {
                    syncLoggedHoursForProject(projectId, weekEntries);
                  }
                  setIsWeekLocked(true);

                  if (failCount > 0) {
                    toast.error(
                      `Submitted ${successCount} entries. ${failCount} failed — please retry.`,
                    );
                  } else if (successCount > 0) {
                    toast.success(
                      `Timesheet submitted — ${successCount} entries sent for approval!`,
                    );
                  } else {
                    // No backend entries yet — at least lock locally
                    toast.success(
                      "Timesheet locked. Save individual entries first to submit to backend.",
                    );
                  }
                }}
                data-ocid="btn-submit-timesheet"
                className="min-h-[44px] md:min-h-0"
              >
                <Save className="size-3.5 md:mr-1.5" />
                <span className="hidden md:inline">Submit</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Bulk draft confirmation bar */}
        {bulkDraft && (
          <div className="bg-accent/10 border-b border-accent/30 px-4 md:px-6 py-2.5 flex items-center gap-3 shrink-0">
            <Download className="size-4 text-accent shrink-0" />
            <p className="text-sm text-accent flex-1">
              Preview: applying last week's{" "}
              {Array.from(bulkDraft.values()).filter((v) => v.isDraft).length}{" "}
              entries as draft
            </p>
            <Button
              size="sm"
              onClick={confirmBulkDraft}
              className="h-7 text-xs"
              data-ocid="btn-bulk-confirm"
            >
              Confirm
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={clearDrafts}
              className="h-7 text-xs"
              data-ocid="btn-bulk-cancel"
            >
              Cancel
            </Button>
          </div>
        )}

        {/* Copy last week confirm banner */}
        {copyConfirmOpen && (
          <div className="bg-warning/10 border-b border-warning/30 px-4 md:px-6 py-2.5 flex items-center gap-3 shrink-0">
            <AlertTriangle className="size-4 text-warning shrink-0" />
            <p className="text-sm text-warning flex-1">
              This will overwrite existing entries for this week. Continue?
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={handleCopyLastWeek}
              className="border-warning/40 text-warning hover:bg-warning/10"
              data-ocid="btn-copy-confirm"
            >
              Yes, Copy
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCopyConfirmOpen(false)}
              data-ocid="btn-copy-cancel"
            >
              Cancel
            </Button>
          </div>
        )}

        {/* Mobile budget summary — compact collapsible bar ABOVE the grid/day view */}
        {isMobile && (
          <MobileBudgetSummary
            projects={effectiveProjects}
            allocationByProject={allocationByProject}
            dates={dates}
            activeEntries={activeEntries}
            highlightedRowId={highlightedRowId}
            setHighlightedRowId={(id) => setHighlightedRowId(id)}
          />
        )}

        {/* Quick entry bar — desktop week view only; mobile gets sticky bottom bar */}
        {effectiveViewMode === "week" && (
          <QuickEntryBar
            projects={effectiveProjects}
            weekDates={dates}
            onAdd={handleQuickAdd}
          />
        )}

        {/* Main content */}
        {effectiveViewMode === "day" ? (
          <div className="flex-1 flex flex-col overflow-hidden min-h-0">
            <DayView
              dates={dates}
              entries={activeEntries}
              projects={effectiveProjects}
              categories={activeCategories}
              allocationByProject={allocationByProject}
              isWeekLocked={isWeekLocked}
              onSave={handleSave}
            />
          </div>
        ) : (
          <div className="flex-1 flex overflow-hidden min-h-0">
            {/* LEFT: Grid — outer clip container prevents row-label bleed */}
            <div className="flex-1 flex flex-col overflow-hidden min-w-0">
              {/* Scroll container: overflow-auto here enables sticky to work */}
              <div
                className="flex-1 overflow-auto"
                style={
                  { WebkitOverflowScrolling: "touch" } as React.CSSProperties
                }
                data-ocid="time-grid-scroll"
              >
                <table
                  className="border-collapse"
                  style={{
                    minWidth: "100%",
                    tableLayout: "fixed",
                    width: "max-content",
                  }}
                  data-ocid="time-grid-table"
                >
                  <colgroup>
                    <col style={{ minWidth: "180px", width: "220px" }} />
                    {dates.map((d) => (
                      <col
                        key={formatDateKey(d)}
                        style={{ minWidth: "88px", width: "110px" }}
                      />
                    ))}
                    <col style={{ minWidth: "80px", width: "90px" }} />
                  </colgroup>
                  <thead>
                    <tr className="border-b-2 border-border">
                      {/* Corner cell — highest z-index, covers both sticky axes */}
                      <th
                        className="text-left px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-r border-border bg-card"
                        style={{
                          position: "sticky",
                          top: 0,
                          left: 0,
                          zIndex: 40,
                          boxShadow:
                            "2px 2px 0 0 hsl(var(--border)), 0 2px 4px -1px rgba(0,0,0,0.06)",
                        }}
                      >
                        Project / Category
                      </th>
                      {dates.map((date, i) => {
                        const dayKey = formatDateKey(date);
                        const dayTotal = getDayTotal(
                          dayKey,
                          allRowIds,
                          activeEntries,
                        );
                        const status = getDayStatus(dayTotal);
                        const isToday = formatDateKey(new Date()) === dayKey;
                        return (
                          <th
                            key={dayKey}
                            className={`text-center py-3 px-1 text-xs font-semibold uppercase tracking-wider border-r border-border/50 bg-card ${isToday ? "text-accent" : "text-muted-foreground"}`}
                            style={{
                              position: "sticky",
                              top: 0,
                              zIndex: 30,
                              boxShadow: "0 2px 4px -1px rgba(0,0,0,0.06)",
                            }}
                          >
                            <div className="flex flex-col items-center gap-1">
                              <span>
                                {formatDayHeader(date, DAY_LABELS[i])}
                              </span>
                              {dayTotal > 0 && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${status === "optimal" ? "bg-success/15 text-success" : status === "heavy" ? "bg-destructive/15 text-destructive" : "bg-warning/15 text-warning"}`}
                                >
                                  {dayTotal}h
                                </span>
                              )}
                            </div>
                          </th>
                        );
                      })}
                      <th
                        className="text-center px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider border-l border-border/50 bg-card"
                        style={{
                          position: "sticky",
                          top: 0,
                          zIndex: 30,
                          boxShadow: "0 2px 4px -1px rgba(0,0,0,0.06)",
                        }}
                      >
                        Total
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    <SectionHeader label="Projects" colCount={colCount} />
                    {effectiveProjects.length === 0 && (
                      <tr>
                        <td
                          colSpan={colCount}
                          className="px-4 py-6 text-center text-sm text-muted-foreground"
                        >
                          No active project allocations. Contact your manager to
                          be assigned to projects.
                        </td>
                      </tr>
                    )}
                    {effectiveProjects.map((project) => (
                      <WeeklyGridRow
                        key={project.id}
                        rowId={project.id}
                        name={project.name}
                        isCategory={false}
                        dates={dates}
                        entries={activeEntries}
                        lastWeekEntries={lastWeekEntries}
                        pendingCell={pendingCell}
                        allocation={allocationByProject.get(project.id)}
                        rowTotal={getRowHours(project.id, dates, activeEntries)}
                        isHighlighted={highlightedRowId === project.id}
                        isWeekLocked={isWeekLocked}
                        onActivate={handleActivate}
                        onSave={handleSave}
                        onCancelCell={handleCancelCell}
                        onRowClick={(id) =>
                          setHighlightedRowId((prev) =>
                            prev === id ? null : id,
                          )
                        }
                        onContextMenu={handleContextMenu}
                      />
                    ))}

                    <SectionHeader label="Admin Time" colCount={colCount} />
                    {activeCategories.map((cat) => (
                      <WeeklyGridRow
                        key={cat.id}
                        rowId={cat.id}
                        name={cat.name}
                        color={cat.color}
                        isCategory
                        dates={dates}
                        entries={activeEntries}
                        lastWeekEntries={lastWeekEntries}
                        pendingCell={pendingCell}
                        allocation={undefined}
                        rowTotal={getRowHours(cat.id, dates, activeEntries)}
                        isHighlighted={highlightedRowId === cat.id}
                        isWeekLocked={isWeekLocked}
                        onActivate={handleActivate}
                        onSave={handleSave}
                        onCancelCell={handleCancelCell}
                        onRowClick={(id) =>
                          setHighlightedRowId((prev) =>
                            prev === id ? null : id,
                          )
                        }
                        onContextMenu={handleContextMenu}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Weekly summary bar — outside scroll container, always visible */}
              <div className="shrink-0 border-t border-border bg-card px-4 py-3 flex items-center gap-4">
                <Clock className="size-4 text-muted-foreground shrink-0" />
                <p className="text-sm text-muted-foreground flex-1">
                  This week:{" "}
                  <span className="font-bold text-foreground num">
                    {weekTotalHours}h logged
                  </span>
                  {totalAllocated > 0 && (
                    <>
                      {" "}
                      /{" "}
                      <span className="text-muted-foreground num">
                        {totalAllocated}h allocated
                      </span>{" "}
                      —{" "}
                      <span className="font-semibold text-foreground pct">
                        {utilPct}% utilization
                      </span>
                    </>
                  )}
                </p>
                <span
                  className={`status-badge ${weekStatus === "on-track" ? "status-on-track" : weekStatus === "over" ? "status-critical" : "status-warning"}`}
                  data-ocid="weekly-status-badge"
                >
                  {weekStatus === "on-track" ? (
                    <>
                      <TrendingUp className="size-3" /> On Track
                    </>
                  ) : weekStatus === "over" ? (
                    <>
                      <AlertTriangle className="size-3" /> Over Budget
                    </>
                  ) : (
                    <>
                      <TrendingDown className="size-3" /> Behind
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* RIGHT: Budget sidebar — desktop only */}
            <div
              className="hidden md:block border-l border-border bg-card overflow-y-auto shrink-0"
              style={{ width: "260px" }}
              data-ocid="budget-sidebar"
            >
              <div className="p-3 border-b border-border">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Budget Status
                </h2>
              </div>
              <div className="p-3 space-y-2">
                {effectiveProjects.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    No project allocations
                  </p>
                )}
                {effectiveProjects.map((project) => {
                  const allocation = allocationByProject.get(project.id);
                  if (!allocation) return null;
                  return (
                    <BudgetSidebarCard
                      key={project.id}
                      project={project}
                      allocation={allocation}
                      weekLoggedHours={getRowHours(
                        project.id,
                        dates,
                        activeEntries,
                      )}
                      isHighlighted={highlightedRowId === project.id}
                      onClick={() =>
                        setHighlightedRowId((prev) =>
                          prev === project.id ? null : project.id,
                        )
                      }
                    />
                  );
                })}
              </div>

              {adminSummary.length > 0 && (
                <>
                  <div className="px-3 py-2 border-t border-b border-border mt-1">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Admin Time
                    </h2>
                  </div>
                  <div className="p-3 space-y-1.5">
                    {adminSummary.map(({ cat, hours }) => (
                      <div key={cat.id} className="flex items-center gap-2">
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ background: cat.color }}
                        />
                        <span className="text-xs text-foreground flex-1 truncate">
                          {cat.name}
                        </span>
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0"
                        >
                          {hours}h
                        </Badge>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div className="p-3 border-t border-border mt-auto">
                <div className="rounded-lg bg-muted/20 p-2.5 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                    Week Summary
                  </p>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Total logged</span>
                    <span className="font-bold text-foreground">
                      {weekTotalHours}h
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">
                      Weekly capacity
                    </span>
                    <span className="font-medium text-foreground">
                      {totalAllocated}h
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Utilization</span>
                    <span
                      className={`font-bold ${utilPct >= 80 ? "text-success" : utilPct >= 60 ? "text-warning" : "text-destructive"}`}
                    >
                      {utilPct}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Team Review — PM/admin only, below main content in week view, desktop only */}
        {effectiveViewMode === "week" && isManagerOrAdmin && (
          <TeamReview
            dates={dates}
            projects={effectiveProjects}
            allocationByProject={allocationByProject}
            entries={activeEntries}
          />
        )}
      </div>

      {/* Mobile sticky quick-entry bar */}
      {isMobile && (
        <div
          className="fixed bottom-0 left-0 right-0 pb-safe z-40 bg-card/95 backdrop-blur-sm border-t border-border shadow-lg"
          data-ocid="mobile-quick-entry"
        >
          <QuickEntryBar
            projects={effectiveProjects}
            weekDates={dates}
            onAdd={handleQuickAdd}
          />
        </div>
      )}

      {/* Timer Modal */}
      {showTimerModal && (
        <TimerModal
          projects={effectiveProjects}
          weekDates={dates}
          timerState={timerState}
          onStart={startTimer}
          onStop={handleTimerStop}
          onPause={pauseTimer}
          onResume={resumeTimer}
          onClose={() => setShowTimerModal(false)}
          elapsed={elapsed}
        />
      )}

      {/* Context Menu */}
      {contextMenu && (
        <ContextMenu
          state={contextMenu}
          onClose={() => setContextMenu(null)}
          onFillWeek={handleFillWeek}
          onClearCell={handleClearCell}
          onCopyToTomorrow={handleCopyToTomorrow}
        />
      )}
    </AppLayout>
  );
}
