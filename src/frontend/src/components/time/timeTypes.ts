// ── Shared types for Time Entry components ────────────────────────────────────

export interface CellData {
  hours: number;
  notes: string;
  isDraft?: boolean;
  /** Backend TimeEntry.id — present once the entry has been persisted to the canister */
  entryId?: string;
  /** Whether this entry has been submitted (locked for editing) */
  submitted?: boolean;
}

export type WeekEntries = Map<string, CellData>;

export interface PendingCell {
  rowId: string;
  dayKey: string;
}

export type CellTint = "none" | "ok" | "warn" | "over";

export type DayStatus = "optimal" | "light" | "heavy" | "empty";

export interface TimerState {
  isRunning: boolean;
  isPaused: boolean;
  projectId: string;
  projectName: string;
  dayKey: string;
  notes: string;
  startedAt: number; // epoch ms
  accumulatedMs: number; // ms before current segment
  pausedAt?: number;
}

export interface HistoryEntry {
  entries: WeekEntries;
  label: string;
}

export interface ParsedEntry {
  hours: number | null;
  projectId: string | null;
  projectName: string | null;
  dayKey: string | null;
  notes: string | null;
  error?: string;
}

export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function formatDateKey(date: Date): string {
  return date.toISOString().split("T")[0];
}

export function formatDayHeader(date: Date, short: string): string {
  return `${short} ${date.getDate()}`;
}

export function getCellKey(rowId: string, dayKey: string): string {
  return `${rowId}:${dayKey}`;
}

export function getRowHours(
  rowId: string,
  dates: Date[],
  entries: WeekEntries,
): number {
  return dates.reduce((sum, date) => {
    const key = getCellKey(rowId, formatDateKey(date));
    return sum + (entries.get(key)?.hours ?? 0);
  }, 0);
}

export function getDayTotal(
  dayKey: string,
  rowIds: string[],
  entries: WeekEntries,
): number {
  return rowIds.reduce((sum, id) => {
    const key = getCellKey(id, dayKey);
    return sum + (entries.get(key)?.hours ?? 0);
  }, 0);
}

export function roundToQuarter(ms: number): number {
  const hours = ms / 3600000;
  return Math.round(hours * 4) / 4;
}

export function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function todayKey(): string {
  return formatDateKey(new Date());
}
