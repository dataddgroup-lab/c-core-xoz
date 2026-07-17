// TimerWidget — floating timer modal + persistent header indicator
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Project } from "@/hooks/useBackend";
import { Pause, Play, Square, Timer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  formatDateKey,
  formatElapsed,
  roundToQuarter,
  todayKey,
} from "./timeTypes";
import type { TimerState } from "./timeTypes";

interface TimerModalProps {
  projects: Project[];
  weekDates: Date[];
  timerState: TimerState | null;
  onStart: (
    projectId: string,
    projectName: string,
    dayKey: string,
    notes: string,
  ) => void;
  onStop: () => void;
  onPause: () => void;
  onResume: () => void;
  onClose: () => void;
  elapsed: number; // ms
}

export function TimerModal({
  projects,
  weekDates,
  timerState,
  onStart,
  onStop,
  onPause,
  onResume,
  onClose,
  elapsed,
}: TimerModalProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(
    timerState?.projectId ?? "",
  );
  const [selectedDay, setSelectedDay] = useState(
    timerState?.dayKey ?? todayKey(),
  );
  const [notes, setNotes] = useState(timerState?.notes ?? "");

  const isRunning = timerState?.isRunning ?? false;
  const isPaused = timerState?.isPaused ?? false;

  function handleStart() {
    const proj = projects.find((p) => p.id === selectedProjectId);
    if (!proj) return;
    onStart(selectedProjectId, proj.name, selectedDay, notes);
  }

  function handleStopAndClose() {
    onStop();
    onClose();
  }

  const dayOptions = weekDates.map((d) => ({
    key: formatDateKey(d),
    label: d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }),
  }));

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-background/60 backdrop-blur-sm">
      <div
        className="w-full max-w-sm rounded-2xl border border-border bg-card shadow-2xl p-6 space-y-4 mx-4"
        aria-label="Timer"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Timer className="size-5 text-accent" />
            <h2 className="font-display font-semibold text-foreground">
              Timer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-8 rounded-full flex items-center justify-center hover:bg-muted/30 text-muted-foreground"
            aria-label="Close timer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Elapsed display */}
        <div className="text-center py-4">
          <span
            className={`font-mono text-4xl font-bold tracking-wider ${
              isRunning && !isPaused ? "text-accent" : "text-muted-foreground"
            }`}
          >
            {formatElapsed(elapsed)}
          </span>
          {isPaused && <p className="text-xs text-warning mt-1">Paused</p>}
        </div>

        {!isRunning && !isPaused && (
          <>
            <div>
              <label
                htmlFor="timer-project-select"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block"
              >
                Project
              </label>
              <select
                id="timer-project-select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                data-ocid="timer-project-select"
              >
                <option value="">Select a project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="timer-day-select"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block"
              >
                Day
              </label>
              <select
                id="timer-day-select"
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                data-ocid="timer-day-select"
              >
                {dayOptions.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="timer-notes-input"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block"
              >
                Notes (optional)
              </label>
              <Textarea
                id="timer-notes-input"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="What are you working on?"
                className="text-sm resize-none text-foreground"
                data-ocid="timer-notes-input"
              />
            </div>

            <Button
              className="w-full"
              onClick={handleStart}
              disabled={!selectedProjectId}
              data-ocid="timer-start-btn"
            >
              <Play className="size-4 mr-2" />
              Start Timer
            </Button>
          </>
        )}

        {(isRunning || isPaused) && (
          <>
            <div className="rounded-lg bg-muted/20 p-3 space-y-1">
              <p className="text-xs text-muted-foreground">Project</p>
              <p className="text-sm font-medium text-foreground">
                {timerState?.projectName}
              </p>
            </div>

            <label
              htmlFor="timer-notes-running"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block"
            >
              Notes
            </label>
            <Textarea
              id="timer-notes-running"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes..."
              className="text-sm resize-none text-foreground"
              data-ocid="timer-notes-running"
            />

            <div className="flex gap-2">
              {!isPaused ? (
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={onPause}
                  data-ocid="timer-pause-btn"
                >
                  <Pause className="size-4 mr-1.5" />
                  Pause
                </Button>
              ) : (
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={onResume}
                  data-ocid="timer-resume-btn"
                >
                  <Play className="size-4 mr-1.5" />
                  Resume
                </Button>
              )}
              <Button
                className="flex-1 bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                onClick={handleStopAndClose}
                data-ocid="timer-stop-btn"
              >
                <Square className="size-4 mr-1.5" />
                Stop ({roundToQuarter(elapsed)}h)
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Compact inline indicator shown in toolbar when timer is running
interface TimerIndicatorProps {
  elapsed: number;
  projectName: string;
  onStop: () => void;
  onOpen: () => void;
}

export function TimerIndicator({
  elapsed,
  projectName,
  onStop,
  onOpen,
}: TimerIndicatorProps) {
  return (
    <div
      className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/15 border border-accent/40 text-accent text-xs font-medium"
      data-ocid="timer-indicator"
    >
      <span className="size-1.5 rounded-full bg-accent animate-pulse" />
      <button
        type="button"
        onClick={onOpen}
        className="flex items-center gap-1.5 hover:text-accent/80 transition-colors"
        aria-label="Open timer"
      >
        <span className="font-mono">{formatElapsed(elapsed)}</span>
        <span className="text-accent/70 truncate max-w-[120px]">
          {projectName}
        </span>
      </button>
      <button
        type="button"
        onClick={onStop}
        className="ml-1 hover:text-destructive transition-colors"
        aria-label="Stop timer"
      >
        <Square className="size-3" />
      </button>
    </div>
  );
}

// Custom hook for timer logic
export function useTimer() {
  const [timerState, setTimerState] = useState<TimerState | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (timerState?.isRunning && !timerState.isPaused) {
      intervalRef.current = setInterval(() => {
        const now = Date.now();
        setElapsed(timerState.accumulatedMs + (now - timerState.startedAt));
      }, 1000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [timerState]);

  function startTimer(
    projectId: string,
    projectName: string,
    dayKey: string,
    notes: string,
  ) {
    const state: TimerState = {
      isRunning: true,
      isPaused: false,
      projectId,
      projectName,
      dayKey,
      notes,
      startedAt: Date.now(),
      accumulatedMs: 0,
    };
    setTimerState(state);
    setElapsed(0);
  }

  function pauseTimer() {
    if (!timerState?.isRunning || timerState.isPaused) return;
    const now = Date.now();
    const acc = timerState.accumulatedMs + (now - timerState.startedAt);
    setTimerState((prev) =>
      prev
        ? { ...prev, isPaused: true, pausedAt: now, accumulatedMs: acc }
        : null,
    );
    setElapsed(acc);
  }

  function resumeTimer() {
    if (!timerState?.isPaused) return;
    setTimerState((prev) =>
      prev ? { ...prev, isPaused: false, startedAt: Date.now() } : null,
    );
  }

  function stopTimer() {
    if (!timerState)
      return {
        hours: 0,
        projectId: "",
        projectName: "",
        dayKey: "",
        notes: "",
      };
    const hours = roundToQuarter(elapsed);
    const result = {
      hours,
      projectId: timerState.projectId,
      projectName: timerState.projectName,
      dayKey: timerState.dayKey,
      notes: timerState.notes,
    };
    setTimerState(null);
    setElapsed(0);
    return result;
  }

  return {
    timerState,
    elapsed,
    startTimer,
    pauseTimer,
    resumeTimer,
    stopTimer,
  };
}
