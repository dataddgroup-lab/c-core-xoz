// DayView — day view tab with pre-populated editable inputs and lock support
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type {
  Project,
  ResourceAllocation,
  TimeCategory,
} from "@/hooks/useBackend";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Minus,
  Plus,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DAY_LABELS, formatDateKey, getCellKey } from "./timeTypes";
import type { CellData, WeekEntries } from "./timeTypes";

interface DayViewProps {
  dates: Date[];
  entries: WeekEntries;
  projects: Project[];
  categories: TimeCategory[];
  allocationByProject: Map<string, ResourceAllocation>;
  isWeekLocked: boolean;
  onSave: (rowId: string, dayKey: string, data: CellData) => void;
}

export function DayView({
  dates,
  entries,
  projects,
  categories,
  allocationByProject,
  isWeekLocked,
  onSave,
}: DayViewProps) {
  const [selectedIdx, setSelectedIdx] = useState(() => {
    const todayStr = formatDateKey(new Date());
    const idx = dates.findIndex((d) => formatDateKey(d) === todayStr);
    return idx >= 0 ? idx : 0;
  });

  // Touch swipe support
  const touchStartX = useRef<number | null>(null);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const diff = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(diff) > 50) {
      if (diff < 0 && selectedIdx < 6) setSelectedIdx((i) => i + 1);
      if (diff > 0 && selectedIdx > 0) setSelectedIdx((i) => i - 1);
    }
    touchStartX.current = null;
  }

  const selectedDate = dates[selectedIdx];
  const dayKey = formatDateKey(selectedDate);
  const isToday = formatDateKey(new Date()) === dayKey;

  const allRows = [
    ...projects.map((p) => ({
      id: p.id,
      name: p.name,
      isCategory: false,
      color: "#06b6d4",
    })),
    ...categories
      .filter((c) => c.isActive)
      .map((c) => ({
        id: c.id,
        name: c.name,
        isCategory: true,
        color: c.color,
      })),
  ];

  // Compute total hours for the selected day
  const dayTotal = allRows.reduce(
    (sum, row) => sum + (entries.get(getCellKey(row.id, dayKey))?.hours ?? 0),
    0,
  );

  return (
    <div
      className="flex flex-col h-full"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Day picker strip */}
      <div className="flex items-center gap-2 px-3 md:px-4 py-3 border-b border-border bg-card shrink-0">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedIdx((i) => Math.max(0, i - 1))}
          disabled={selectedIdx === 0}
          aria-label="Previous day"
          className="min-w-[44px] min-h-[44px] shrink-0"
          data-ocid="dayview-prev-day"
        >
          <ChevronLeft className="size-4" />
        </Button>

        <div className="flex-1 flex gap-1 overflow-x-auto scrollbar-hide">
          {dates.map((d, i) => {
            const dk = formatDateKey(d);
            const isActive = i === selectedIdx;
            const isTod = formatDateKey(new Date()) === dk;
            const dayRowTotal = allRows.reduce(
              (sum, row) =>
                sum + (entries.get(getCellKey(row.id, dk))?.hours ?? 0),
              0,
            );
            return (
              <button
                key={dk}
                type="button"
                onClick={() => setSelectedIdx(i)}
                data-ocid={`dayview-day-btn-${i}`}
                className={`flex flex-col items-center px-2.5 py-1.5 rounded-lg min-w-[44px] min-h-[44px] transition-colors text-xs font-medium shrink-0 ${
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : isTod
                      ? "bg-accent/20 text-accent"
                      : "text-muted-foreground hover:bg-muted/20"
                }`}
              >
                <span className="md:hidden">{DAY_LABELS[i].slice(0, 2)}</span>
                <span className="hidden md:inline">{DAY_LABELS[i]}</span>
                <span className="text-[10px] opacity-70">{d.getDate()}</span>
                {dayRowTotal > 0 && (
                  <span className="text-[9px] font-bold">{dayRowTotal}h</span>
                )}
              </button>
            );
          })}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedIdx((i) => Math.min(6, i + 1))}
          disabled={selectedIdx === 6}
          aria-label="Next day"
          className="min-w-[44px] min-h-[44px] shrink-0"
          data-ocid="dayview-next-day"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>

      {/* Sticky day summary header */}
      <div className="px-3 md:px-4 py-3 border-b border-border bg-card/80 backdrop-blur-sm shrink-0 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-sm md:text-base font-semibold text-foreground leading-tight">
            {selectedDate.toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </h2>
          {isToday && (
            <Badge
              variant="outline"
              className="border-accent/50 text-accent text-[10px] shrink-0"
            >
              Today
            </Badge>
          )}
          {isWeekLocked && (
            <Badge
              variant="outline"
              className="border-muted-foreground/40 text-muted-foreground text-[10px] shrink-0 gap-1"
            >
              <Lock className="size-2.5" />
              Week Locked
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Clock className="size-3.5 text-muted-foreground" />
          <span
            className={`text-sm font-bold num ${dayTotal > 0 ? "text-foreground" : "text-muted-foreground"}`}
          >
            {dayTotal > 0 ? `${dayTotal}h` : "0h"}
          </span>
          <span className="text-xs text-muted-foreground">logged</span>
        </div>
      </div>

      {/* Cards */}
      <div
        className="flex-1 overflow-y-auto p-3 md:p-4 space-y-3 pb-safe"
        data-ocid="dayview-cards"
      >
        {allRows.length === 0 && (
          <p
            className="text-sm text-muted-foreground text-center py-10"
            data-ocid="dayview-empty"
          >
            No projects or categories available.
          </p>
        )}

        {allRows.map((row) => (
          <DayViewCard
            key={`${row.id}-${dayKey}`}
            rowId={row.id}
            name={row.name}
            color={row.color}
            isCategory={row.isCategory}
            dayKey={dayKey}
            data={entries.get(getCellKey(row.id, dayKey))}
            allocation={allocationByProject.get(row.id)}
            isLocked={isWeekLocked}
            onSave={onSave}
          />
        ))}
      </div>
    </div>
  );
}

interface DayViewCardProps {
  rowId: string;
  name: string;
  color: string;
  isCategory: boolean;
  dayKey: string;
  data: CellData | undefined;
  allocation: ResourceAllocation | undefined;
  isLocked: boolean;
  onSave: (rowId: string, dayKey: string, data: CellData) => void;
}

function DayViewCard({
  rowId,
  name,
  color,
  isCategory,
  dayKey,
  data,
  allocation,
  isLocked,
  onSave,
}: DayViewCardProps) {
  // Initialize from current saved data (re-initializes when dayKey changes via key prop)
  const [hours, setHours] = useState<string>(
    data?.hours != null && data.hours > 0 ? String(data.hours) : "",
  );
  const [notes, setNotes] = useState(data?.notes ?? "");
  const [notesError, setNotesError] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Sync local state when external data changes (e.g. quick-entry bar updates)
  const prevDataRef = useRef(data);
  useEffect(() => {
    if (prevDataRef.current !== data && !isDirty) {
      setHours(data?.hours != null && data.hours > 0 ? String(data.hours) : "");
      setNotes(data?.notes ?? "");
    }
    prevDataRef.current = data;
  }, [data, isDirty]);

  const numericHours = Number.parseFloat(hours) || 0;

  function changeHours(delta: number) {
    if (isLocked) return;
    const next = Math.max(0, Math.round((numericHours + delta) * 4) / 4);
    setHours(next === 0 ? "" : String(next));
    setIsDirty(true);
    setSaveSuccess(false);
  }

  function handleHoursChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (isLocked) return;
    setHours(e.target.value);
    setIsDirty(true);
    setSaveSuccess(false);
  }

  function handleNotesChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    if (isLocked) return;
    setNotes(e.target.value);
    setIsDirty(true);
    setSaveSuccess(false);
    if (e.target.value.trim()) setNotesError(false);
  }

  function handleSave() {
    const h = numericHours;
    if (h > 0 && !notes.trim()) {
      setNotesError(true);
      return;
    }
    onSave(rowId, dayKey, { hours: h, notes: notes.trim() });
    setIsDirty(false);
    setNotesError(false);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  }

  const pct = allocation
    ? Math.min(100, (numericHours / allocation.weeklyCapHours) * 100)
    : null;
  const isOver = allocation ? numericHours > allocation.weeklyCapHours : false;
  const hasValue = numericHours > 0 || notes.trim().length > 0;

  // Visual state
  const cardBorderClass = isLocked
    ? "border-border/40"
    : isDirty
      ? "border-accent/60 shadow-[0_0_0_1px_hsl(var(--accent)/0.2)]"
      : hasValue
        ? "border-accent/30"
        : "border-border/50";

  const cardBgClass = isLocked ? "bg-card/60" : "bg-card";

  return (
    <div
      className={`rounded-xl border ${cardBorderClass} ${cardBgClass} p-4 space-y-3 transition-all duration-200`}
      data-ocid={`day-card-${rowId}`}
    >
      {/* Card header */}
      <div className="flex items-center gap-2.5">
        <span
          className={`size-3 rounded-full shrink-0 ${isLocked ? "opacity-50" : ""}`}
          style={{ background: color }}
        />
        <span
          className={`text-sm font-medium flex-1 min-w-0 break-words ${isLocked ? "text-muted-foreground" : "text-foreground"}`}
        >
          {name}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {isOver && !isLocked && (
            <Badge
              variant="outline"
              className="text-destructive border-destructive/40 text-[10px]"
            >
              Over Cap
            </Badge>
          )}
          {!isCategory && allocation && (
            <span className="text-[10px] text-muted-foreground">
              {allocation.weeklyCapHours}h/wk
            </span>
          )}
          {isLocked && <Lock className="size-3.5 text-muted-foreground/60" />}
        </div>
      </div>

      {/* Hours input: number field + stepper */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => changeHours(-0.25)}
          disabled={isLocked || numericHours <= 0}
          className="size-11 md:size-9 rounded-full border border-border flex items-center justify-center hover:bg-muted/20 active:bg-muted/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
          aria-label="Decrease 0.25h"
          data-ocid={`day-dec-${rowId}`}
        >
          <Minus className="size-4" />
        </button>

        <div className="flex-1 flex flex-col items-center gap-0.5">
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={24}
            step={0.25}
            value={hours}
            onChange={handleHoursChange}
            disabled={isLocked}
            placeholder="0"
            className={`w-full text-center text-2xl font-bold bg-transparent border-none outline-none focus:ring-0 transition-colors
              ${isLocked ? "text-muted-foreground cursor-not-allowed" : "text-foreground"}
              [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
            aria-label={`Hours for ${name}`}
            data-ocid={`day-hours-${rowId}`}
          />
          <span className="text-xs text-muted-foreground">hours</span>
        </div>

        <button
          type="button"
          onClick={() => changeHours(0.25)}
          disabled={isLocked}
          className="size-11 md:size-9 rounded-full border border-border flex items-center justify-center hover:bg-muted/20 active:bg-muted/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
          aria-label="Increase 0.25h"
          data-ocid={`day-inc-${rowId}`}
        >
          <Plus className="size-4" />
        </button>
      </div>

      {/* Budget progress bar */}
      {pct !== null && (
        <div className="h-1.5 rounded-full bg-muted/30 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${isOver ? "bg-destructive" : pct > 80 ? "bg-warning" : "bg-success"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {/* Notes field */}
      <div>
        <Textarea
          rows={isLocked ? 2 : 3}
          value={notes}
          onChange={handleNotesChange}
          disabled={isLocked}
          placeholder={
            isLocked
              ? "No notes"
              : "What did you work on? (required when hours > 0)"
          }
          className={`text-sm resize-none transition-colors
            ${isLocked ? "text-muted-foreground bg-muted/20 cursor-not-allowed border-border/30" : "text-foreground placeholder:text-muted-foreground"}
            ${notesError ? "border-destructive ring-1 ring-destructive" : ""}
          `}
          data-ocid={`day-notes-${rowId}`}
        />
        {notesError && (
          <p className="text-xs text-destructive mt-1">
            Notes are required when hours &gt; 0
          </p>
        )}
      </div>

      {/* Action row */}
      {!isLocked && (
        <div className="flex items-center gap-2">
          {saveSuccess ? (
            <div
              className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg bg-success/10 border border-success/30 text-success text-sm font-medium transition-all"
              data-ocid={`day-save-success-${rowId}`}
            >
              <CheckCircle2 className="size-4" />
              Saved
            </div>
          ) : (
            <Button
              size="sm"
              className={`w-full h-11 md:h-9 text-sm transition-all ${
                isDirty
                  ? "bg-accent text-accent-foreground hover:bg-accent/90 shadow-sm"
                  : "opacity-70"
              }`}
              onClick={handleSave}
              disabled={!isDirty && !hasValue}
              data-ocid={`day-save-${rowId}`}
            >
              {isDirty ? "Save Changes" : "Save"}
            </Button>
          )}
        </div>
      )}

      {/* Locked state message */}
      {isLocked && hasValue && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground/70 pt-0.5">
          <Lock className="size-3" />
          <span>Entry locked — week is submitted</span>
        </div>
      )}
    </div>
  );
}
