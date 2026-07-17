// QuickEntryBar — smart single-line entry bar above the weekly grid
// On mobile: renders as a sticky bottom sheet
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Project } from "@/hooks/useBackend";
import { AlertCircle, Plus, Search, X } from "lucide-react";
import { useRef, useState } from "react";
import type { ParsedEntry } from "./timeTypes";
import { formatDateKey } from "./timeTypes";

// Day name → date offset from Monday
const DAY_MAP: Record<string, number> = {
  monday: 0,
  mon: 0,
  tuesday: 1,
  tue: 1,
  wednesday: 2,
  wed: 2,
  thursday: 3,
  thu: 3,
  friday: 4,
  fri: 4,
  saturday: 5,
  sat: 5,
  sunday: 6,
  sun: 6,
};

function getWeekDayKey(offset: number, weekDates: Date[]): string {
  return formatDateKey(weekDates[Math.max(0, Math.min(6, offset))]);
}

function fuzzyMatch(query: string, name: string): boolean {
  const q = query.toLowerCase().replace(/\s+/g, "");
  const n = name.toLowerCase().replace(/\s+/g, "");
  if (n.includes(q)) return true;
  const initials = name
    .split(" ")
    .map((w) => w[0]?.toLowerCase() ?? "")
    .join("");
  return initials.includes(q);
}

function parseEntry(
  input: string,
  projects: Project[],
  weekDates: Date[],
): ParsedEntry {
  const text = input.trim();
  if (!text)
    return {
      hours: null,
      projectId: null,
      projectName: null,
      dayKey: null,
      notes: null,
    };

  const hoursMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:h(?:rs?|ours?)?)/i);
  const hours = hoursMatch ? Number.parseFloat(hoursMatch[1]) : null;

  const notesMatch = text.match(/(?:—|--|notes?:)\s*(.+)$/i);
  const notes = notesMatch ? notesMatch[1].trim() : null;

  let dayKey: string | null = null;
  const today = new Date();
  const todayStr = formatDateKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayStr = formatDateKey(yesterday);

  const dayMatch = text.match(
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|today|yesterday)\b/i,
  );
  if (dayMatch) {
    const d = dayMatch[1].toLowerCase();
    if (d === "today") dayKey = todayStr;
    else if (d === "yesterday") dayKey = yesterdayStr;
    else if (DAY_MAP[d] !== undefined)
      dayKey = getWeekDayKey(DAY_MAP[d], weekDates);
  }
  if (!dayKey) dayKey = todayStr;

  const remaining = text
    .replace(/(\d+(?:\.\d+)?)\s*(?:h(?:rs?|ours?)?)/i, "")
    .replace(/(?:—|--|notes?:)\s*.+$/i, "")
    .replace(
      /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|today|yesterday)\b/i,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();

  const matched = projects.find((p) => fuzzyMatch(remaining, p.name));
  const projectId = matched?.id ?? null;
  const projectName = matched?.name ?? null;

  if (!hours) {
    return {
      hours: null,
      projectId,
      projectName,
      dayKey,
      notes,
      error: "Couldn't parse hours — try '2h Project Alpha Monday'",
    };
  }
  if (!projectId && remaining.length > 0) {
    return {
      hours,
      projectId: null,
      projectName: remaining,
      dayKey,
      notes,
      error: `No project found matching "${remaining}"`,
    };
  }

  return { hours, projectId, projectName, dayKey, notes };
}

interface QuickEntryBarProps {
  projects: Project[];
  weekDates: Date[];
  onAdd: (parsed: ParsedEntry) => void;
}

// ── Mobile bottom-sheet quick entry ───────────────────────────────────────────

function MobileQuickEntry({
  projects,
  onAdd,
}: {
  projects: Project[];
  onAdd: (p: ParsedEntry) => void;
}) {
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [hours, setHours] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleAdd() {
    const h = Number.parseFloat(hours);
    if (!projectId || !h) {
      setError("Select a project and enter hours.");
      return;
    }
    const proj = projects.find((p) => p.id === projectId);
    const dayKey = formatDateKey(new Date());
    onAdd({
      hours: h,
      projectId,
      projectName: proj?.name ?? null,
      dayKey,
      notes: notes || null,
    });
    setProjectId("");
    setHours("");
    setNotes("");
    setError(null);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-0 left-0 right-0 z-40 flex items-center gap-3 px-4 py-3 bg-card border-t border-border shadow-lg"
        style={{
          paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))",
        }}
        data-ocid="mobile-quick-entry-trigger"
        aria-label="Quick add time entry"
      >
        <div className="size-9 rounded-full bg-accent flex items-center justify-center shrink-0">
          <Plus className="size-4 text-accent-foreground" />
        </div>
        <span className="text-sm text-muted-foreground flex-1 text-left">
          Quick add time entry…
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[45] flex flex-col justify-end">
          <button
            type="button"
            className="absolute inset-0 bg-background/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-label="Close"
          />
          <div
            className="relative bg-card rounded-t-2xl border-t border-border p-5 space-y-4"
            style={{
              paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))",
            }}
          >
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-semibold text-foreground">
                Quick Add Entry
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="size-9 rounded-full flex items-center justify-center hover:bg-muted/30"
                aria-label="Close"
              >
                <X className="size-4 text-muted-foreground" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mqe-project"
                className="text-xs font-medium text-muted-foreground uppercase tracking-wider"
              >
                Project
              </label>
              <select
                id="mqe-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                data-ocid="mobile-quick-project"
              >
                <option value="">Select project…</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mqe-hours"
                className="text-xs font-medium text-muted-foreground uppercase tracking-wider"
              >
                Hours
              </label>
              <input
                id="mqe-hours"
                type="number"
                inputMode="decimal"
                min={0.25}
                max={24}
                step={0.25}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="e.g. 2.5"
                className="w-full rounded-lg border border-input bg-background px-3 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                data-ocid="mobile-quick-hours"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mqe-notes"
                className="text-xs font-medium text-muted-foreground uppercase tracking-wider"
              >
                Notes (optional)
              </label>
              <textarea
                id="mqe-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="What did you work on?"
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring placeholder:text-muted-foreground"
                data-ocid="mobile-quick-notes"
              />
            </div>

            {error && (
              <p className="text-xs text-destructive flex items-center gap-1.5">
                <AlertCircle className="size-3 shrink-0" />
                {error}
              </p>
            )}

            <Button
              onClick={handleAdd}
              className="w-full h-12 text-sm"
              data-ocid="mobile-quick-add-btn"
            >
              <Plus className="size-4 mr-2" />
              Add Entry
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

// ── Desktop quick entry bar ───────────────────────────────────────────────────

export function QuickEntryBar({
  projects,
  weekDates,
  onAdd,
}: QuickEntryBarProps) {
  const isMobile = useIsMobile();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Project[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (isMobile) {
    return <MobileQuickEntry projects={projects} onAdd={onAdd} />;
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value;
    setValue(v);
    setError(null);

    const noHours = v
      .replace(/(\d+(?:\.\d+)?)\s*(?:h(?:rs?|ours?)?)/gi, "")
      .trim();
    if (noHours.length >= 2) {
      const matches = projects
        .filter((p) =>
          fuzzyMatch(noHours.split(/[—\-]|notes?:/i)[0].trim(), p.name),
        )
        .slice(0, 5);
      setSuggestions(matches);
      setShowSuggestions(matches.length > 0);
    } else {
      setShowSuggestions(false);
    }
  }

  function handleAdd() {
    const parsed = parseEntry(value, projects, weekDates);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    onAdd(parsed);
    setValue("");
    setError(null);
    setShowSuggestions(false);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAdd();
    }
    if (e.key === "Escape") {
      setShowSuggestions(false);
      setValue("");
      setError(null);
    }
  }

  function insertSuggestion(proj: Project) {
    const hoursMatch = value.match(/(\d+(?:\.\d+)?)\s*(?:h(?:rs?|ours?)?)/i);
    const notesMatch = value.match(/(—|--|notes?:.*$)/i);
    const newVal = [
      hoursMatch ? hoursMatch[0] : "",
      proj.name,
      notesMatch ? notesMatch[0] : "",
    ]
      .filter(Boolean)
      .join(" ");
    setValue(newVal);
    setShowSuggestions(false);
    inputRef.current?.focus();
  }

  return (
    <div className="px-4 py-2.5 border-b border-border bg-card/80 backdrop-blur-sm shrink-0">
      <div className="relative flex items-center gap-2 max-w-4xl">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            placeholder="Quick add: 2.5h Civic Center Monday — reviewed structural drawings"
            className="w-full pl-10 pr-4 py-2 rounded-full border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/60 focus:border-accent transition-all"
            data-ocid="quick-entry-input"
          />

          {showSuggestions && (
            <div className="absolute top-full left-0 right-0 mt-1 rounded-lg border border-border bg-popover shadow-xl z-50 overflow-hidden">
              {suggestions.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onMouseDown={() => insertSuggestion(proj)}
                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-accent/10 flex items-center gap-2 border-b border-border/50 last:border-0"
                >
                  <span className="size-2 rounded-full bg-accent shrink-0" />
                  <span className="text-foreground">{proj.name}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {proj.clientName}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <Button
          size="sm"
          onClick={handleAdd}
          className="rounded-full px-4 shrink-0"
          data-ocid="quick-entry-add-btn"
        >
          <Plus className="size-3.5 mr-1" />
          Add
        </Button>
      </div>

      {error && (
        <p className="mt-1.5 text-xs text-destructive flex items-center gap-1.5 pl-3">
          <AlertCircle className="size-3 shrink-0" />
          {error}
        </p>
      )}

      <p className="mt-1 text-[10px] text-muted-foreground pl-3">
        Format:{" "}
        <span className="font-mono">2h Project Name Monday — notes here</span>
      </p>
    </div>
  );
}
