/**
 * OnboardingTaskList — expandable task checklist for an OnboardingAssignment.
 * Renders each AssignedTask with a checkbox, due date, status badge, and progress bar.
 * On checkbox click → calls completeOnboardingTask on the real backend.
 */

import { createActor } from "@/backend";
import type { AssignedTask, OnboardingAssignment } from "@/backend";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { useActor } from "@caffeineai/core-infrastructure";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface OnboardingTaskListProps {
  assignment: OnboardingAssignment;
  currentUserId: string;
  currentRole: string;
  onTaskCompleted?: (updated: OnboardingAssignment) => void;
}

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

function isOverdue(dueDate: string, status: string): boolean {
  if (status === "completed") return false;
  return new Date(dueDate) < new Date();
}

export function OnboardingTaskList({
  assignment,
  currentUserId,
  currentRole,
  onTaskCompleted,
}: OnboardingTaskListProps) {
  const { actor, isFetching } = useActor(createActor);
  const [completing, setCompleting] = useState<string | null>(null);

  const tasks: AssignedTask[] = assignment.tasks ?? [];
  const completed = tasks.filter((t) => t.status === "completed").length;
  const total = tasks.length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  async function handleToggle(task: AssignedTask) {
    if (task.status === "completed") return; // can't un-complete
    if (!actor || isFetching) return;
    setCompleting(task.id);
    try {
      const result = await actor.completeOnboardingTask(
        assignment.id,
        task.id,
        currentUserId,
        currentRole,
      );
      if (result.__kind__ === "err") {
        toast.error(`Failed to complete task: ${result.err}`);
      } else {
        toast.success(`"${task.title}" marked complete`);
        onTaskCompleted?.(result.ok);
      }
    } catch {
      toast.error("Could not update task. Please try again.");
    } finally {
      setCompleting(null);
    }
  }

  return (
    <div className="space-y-3 py-2" data-ocid="onboarding.task_list">
      {/* Progress header */}
      <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
        <span className="font-medium text-foreground">
          {completed} / {total} tasks complete
        </span>
        <span className="font-semibold text-primary">{pct}%</span>
      </div>
      <Progress value={pct} className="h-1.5 mb-3" />

      {tasks.length === 0 && (
        <p className="text-xs text-muted-foreground italic py-2">
          No tasks assigned to this onboarding.
        </p>
      )}

      {tasks.map((task, idx) => {
        const overdue = isOverdue(task.dueDate, task.status);
        const isDone = task.status === "completed";
        const isLoading = completing === task.id;

        return (
          <div
            key={task.id}
            data-ocid={`onboarding.task.${idx + 1}`}
            className={cn(
              "flex items-start gap-3 p-3 rounded-lg border transition-colors",
              isDone
                ? "border-success/20 bg-success/5"
                : overdue
                  ? "border-destructive/20 bg-destructive/5"
                  : "border-border bg-card hover:bg-muted/30",
            )}
          >
            {/* Checkbox */}
            <button
              type="button"
              disabled={isDone || isLoading || !actor}
              onClick={() => handleToggle(task)}
              className={cn(
                "mt-0.5 shrink-0 size-5 rounded-full flex items-center justify-center transition-colors",
                isDone
                  ? "text-success cursor-default"
                  : "text-muted-foreground hover:text-primary cursor-pointer",
              )}
              aria-label={isDone ? "Completed" : `Complete "${task.title}"`}
              data-ocid={`onboarding.task_checkbox.${idx + 1}`}
            >
              {isLoading ? (
                <Loader2 className="size-4 animate-spin text-primary" />
              ) : isDone ? (
                <CheckCircle2 className="size-5" />
              ) : (
                <Circle className="size-5" />
              )}
            </button>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <p
                  className={cn(
                    "text-sm font-medium leading-tight",
                    isDone
                      ? "line-through text-muted-foreground"
                      : "text-foreground",
                  )}
                >
                  {task.title}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  {overdue && !isDone && (
                    <Badge className="bg-destructive/10 text-destructive border-destructive/20 text-xs py-0 px-1.5">
                      <AlertTriangle className="size-2.5 mr-0.5" />
                      Overdue
                    </Badge>
                  )}
                  {isDone && (
                    <Badge className="bg-success/10 text-success border-success/20 text-xs py-0 px-1.5">
                      Done
                    </Badge>
                  )}
                </div>
              </div>

              {task.description && (
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                  {task.description}
                </p>
              )}

              <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="size-3" />
                  Due {formatDate(task.dueDate)}
                </span>
                {isDone && task.completedBy && (
                  <span className="text-xs text-muted-foreground">
                    Completed by {task.completedBy}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
