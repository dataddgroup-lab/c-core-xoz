/**
 * HROnboardingTab — replaces the static placeholder.
 *
 * Two sections:
 *  1. Templates — CRUD for reusable onboarding templates (Admin/HR/Principal only)
 *  2. Active Onboarding — firm-wide assignment table with expandable task checklists
 *
 * All data comes from the real backend canister.
 */

import { createActor } from "@/backend";
import type { OnboardingAssignment, OnboardingTemplate } from "@/backend";
import { ApplyTemplateModal } from "@/components/hr/ApplyTemplateModal";
import { OnboardingTaskList } from "@/components/hr/OnboardingTaskList";
import { OnboardingTemplateModal } from "@/components/hr/OnboardingTemplateModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { useActor } from "@caffeineai/core-infrastructure";
import {
  AlertTriangle,
  Archive,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Edit,
  Loader2,
  Plus,
  UserCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

// ── Role helpers ───────────────────────────────────────────────────────────────

type AssignmentStatus = "in_progress" | "completed" | "all";

function canManageOnboarding(role: string): boolean {
  return ["admin", "principal", "hr"].includes(role);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getProgress(assignment: OnboardingAssignment): {
  done: number;
  total: number;
  pct: number;
} {
  const total = assignment.tasks.length;
  const done = assignment.tasks.filter((t) => t.status === "completed").length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return { done, total, pct };
}

function hasOverdue(assignment: OnboardingAssignment): boolean {
  const now = new Date();
  return assignment.tasks.some(
    (t) => t.status !== "completed" && new Date(t.dueDate) < now,
  );
}

function statusFromAssignment(assignment: OnboardingAssignment): string {
  const { pct } = getProgress(assignment);
  if (pct === 100) return "completed";
  return assignment.status ?? "in_progress";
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

// ── TemplateCard ──────────────────────────────────────────────────────────────

function TemplateCard({
  template,
  canManage,
  onEdit,
  onArchive,
  archiving,
}: {
  template: OnboardingTemplate;
  canManage: boolean;
  onEdit: (t: OnboardingTemplate) => void;
  onArchive: (id: string) => void;
  archiving: string | null;
}) {
  return (
    <Card
      className="border-border hover:shadow-sm transition-shadow"
      data-ocid={`onboarding.template_card.${template.id}`}
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground truncate">
              {template.name}
            </p>
            {template.description && (
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                {template.description}
              </p>
            )}
          </div>
          <Badge
            variant="secondary"
            className="shrink-0 text-xs bg-primary/8 text-primary border-primary/20"
          >
            {template.taskTemplates.length} task
            {template.taskTemplates.length !== 1 ? "s" : ""}
          </Badge>
        </div>

        {template.taskTemplates.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {Array.from(
              new Set(template.taskTemplates.map((t) => t.category)),
            ).map((cat) => (
              <Badge
                key={cat}
                className="text-xs py-0 px-1.5 bg-muted text-muted-foreground border-border"
              >
                {cat}
              </Badge>
            ))}
          </div>
        )}

        {canManage && (
          <div className="flex items-center gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 h-7 text-xs"
              onClick={() => onEdit(template)}
              data-ocid={`onboarding.edit_template_button.${template.id}`}
            >
              <Edit className="size-3" />
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 h-7 text-xs text-muted-foreground hover:text-destructive"
              onClick={() => onArchive(template.id)}
              disabled={archiving === template.id}
              data-ocid={`onboarding.archive_template_button.${template.id}`}
            >
              {archiving === template.id ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Archive className="size-3" />
              )}
              Archive
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── AssignmentRow ─────────────────────────────────────────────────────────────

function AssignmentRow({
  assignment,
  templates,
  currentUserId,
  currentRole,
  expanded,
  onToggle,
  onTaskCompleted,
  idx,
}: {
  assignment: OnboardingAssignment;
  templates: OnboardingTemplate[];
  currentUserId: string;
  currentRole: string;
  expanded: boolean;
  onToggle: () => void;
  onTaskCompleted: (updated: OnboardingAssignment) => void;
  idx: number;
}) {
  const { done, total, pct } = getProgress(assignment);
  const overdue = hasOverdue(assignment);
  const isDone = pct === 100;
  const templateName =
    templates.find((t) => t.id === assignment.templateId)?.name ??
    assignment.templateId;

  return (
    <div
      data-ocid={`onboarding.assignment_row.${idx + 1}`}
      className="border-b border-border last:border-0"
    >
      {/* Row header */}
      <button
        type="button"
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors text-left"
        onClick={onToggle}
        data-ocid={`onboarding.assignment_expand.${idx + 1}`}
      >
        {/* Avatar */}
        <div className="size-8 rounded-full bg-primary/15 flex items-center justify-center text-xs font-bold text-primary shrink-0">
          {assignment.employeeName
            .split(" ")
            .map((n) => n[0])
            .join("")
            .slice(0, 2)}
        </div>

        {/* Name + template */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground truncate">
              {assignment.employeeName}
            </span>
            {overdue && !isDone && (
              <Badge className="bg-destructive/10 text-destructive border-destructive/20 text-xs py-0 px-1.5">
                <AlertTriangle className="size-2.5 mr-0.5" />
                Overdue tasks
              </Badge>
            )}
            {isDone && (
              <Badge className="bg-success/10 text-success border-success/20 text-xs py-0 px-1.5">
                Complete
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate">
            {templateName}
          </p>
        </div>

        {/* Start date */}
        <div className="hidden sm:block text-xs text-muted-foreground shrink-0 w-24 text-right">
          {formatDate(assignment.startDate)}
        </div>

        {/* Progress */}
        <div className="hidden md:flex items-center gap-2 shrink-0 w-36">
          <Progress value={pct} className="h-1.5 flex-1" />
          <span className="text-xs text-muted-foreground w-14 text-right">
            {done}/{total} tasks
          </span>
        </div>

        {/* Chevron */}
        <div className="shrink-0 text-muted-foreground ml-1">
          {expanded ? (
            <ChevronUp className="size-4" />
          ) : (
            <ChevronDown className="size-4" />
          )}
        </div>
      </button>

      {/* Expanded task list */}
      {expanded && (
        <div className="px-4 pb-4 bg-muted/10">
          {/* Mobile progress */}
          <div className="flex items-center gap-2 mb-3 md:hidden">
            <Progress value={pct} className="h-1.5 flex-1" />
            <span className="text-xs text-muted-foreground">
              {done}/{total} tasks
            </span>
          </div>
          <OnboardingTaskList
            assignment={assignment}
            currentUserId={currentUserId}
            currentRole={currentRole}
            onTaskCompleted={onTaskCompleted}
          />
        </div>
      )}
    </div>
  );
}

// ── HROnboardingTab ───────────────────────────────────────────────────────────

export function HROnboardingTab() {
  const { actor, isFetching } = useActor(createActor);
  const { user } = useAuth();

  const firmId = user?.firmId ?? "firm-1";
  const currentUserId = user?.id ?? "";
  const currentRole = user?.role ?? "staff";
  const canManage = canManageOnboarding(currentRole);

  // ── State ──────────────────────────────────────────────────────────────────
  const [templates, setTemplates] = useState<OnboardingTemplate[]>([]);
  const [assignments, setAssignments] = useState<OnboardingAssignment[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [loadingAssignments, setLoadingAssignments] = useState(true);
  const [archiving, setArchiving] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<AssignmentStatus>("all");
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] =
    useState<OnboardingTemplate | null>(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);

  // ── Load data ──────────────────────────────────────────────────────────────
  const loadTemplates = useCallback(async () => {
    if (!actor || isFetching) return;
    setLoadingTemplates(true);
    try {
      const result = await actor.listOnboardingTemplates(firmId);
      setTemplates(result.filter((t) => !t.isArchived));
    } catch {
      toast.error("Could not load onboarding templates.");
    } finally {
      setLoadingTemplates(false);
    }
  }, [actor, isFetching, firmId]);

  const loadAssignments = useCallback(async () => {
    if (!actor || isFetching) return;
    setLoadingAssignments(true);
    try {
      const result = await actor.listOnboardingAssignmentsByFirm(firmId);
      setAssignments(result);
    } catch {
      toast.error("Could not load onboarding assignments.");
    } finally {
      setLoadingAssignments(false);
    }
  }, [actor, isFetching, firmId]);

  useEffect(() => {
    if (actor && !isFetching) {
      loadTemplates();
      loadAssignments();
    }
  }, [actor, isFetching, loadTemplates, loadAssignments]);

  // ── Actions ────────────────────────────────────────────────────────────────
  async function handleArchiveTemplate(id: string) {
    if (!actor || isFetching) return;
    setArchiving(id);
    try {
      const result = await actor.archiveOnboardingTemplate(id, currentRole);
      if (result.__kind__ === "err") {
        toast.error(`Could not archive template: ${result.err}`);
      } else {
        toast.success("Template archived");
        setTemplates((prev) => prev.filter((t) => t.id !== id));
      }
    } catch {
      toast.error("Failed to archive template.");
    } finally {
      setArchiving(null);
    }
  }

  function handleTemplateSaved(t: OnboardingTemplate) {
    setTemplates((prev) => {
      const idx = prev.findIndex((x) => x.id === t.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = t;
        return copy;
      }
      return [t, ...prev];
    });
  }

  function handleAssignmentCreated(a: OnboardingAssignment) {
    setAssignments((prev) => [a, ...prev]);
  }

  function handleTaskCompleted(updated: OnboardingAssignment) {
    setAssignments((prev) =>
      prev.map((a) => (a.id === updated.id ? updated : a)),
    );
  }

  // ── Filter ─────────────────────────────────────────────────────────────────
  const filteredAssignments = assignments.filter((a) => {
    const st = statusFromAssignment(a);
    if (statusFilter === "all") return true;
    if (statusFilter === "completed") return st === "completed";
    return st !== "completed";
  });

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="p-4 md:p-6 space-y-6" data-ocid="onboarding.tab">
      <Tabs defaultValue="assignments">
        <TabsList className="h-9">
          <TabsTrigger value="assignments" className="gap-1.5 text-xs">
            <ClipboardList className="size-3.5" />
            Active Onboarding
            {assignments.length > 0 && (
              <Badge className="ml-1 h-4 min-w-4 px-1 text-[10px] bg-primary/15 text-primary border-primary/20">
                {assignments.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="templates" className="gap-1.5 text-xs">
            <BookOpen className="size-3.5" />
            Templates
            {templates.length > 0 && (
              <Badge className="ml-1 h-4 min-w-4 px-1 text-[10px] bg-muted text-muted-foreground border-border">
                {templates.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ── Active Onboarding ─────────────────────────────────────────── */}
        <TabsContent value="assignments" className="mt-4 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Active Onboarding
              </h3>
              <p className="text-xs text-muted-foreground">
                {
                  assignments.filter(
                    (a) => statusFromAssignment(a) !== "completed",
                  ).length
                }{" "}
                in progress ·{" "}
                {
                  assignments.filter(
                    (a) => statusFromAssignment(a) === "completed",
                  ).length
                }{" "}
                complete
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {/* Status filter */}
              <div className="flex gap-1">
                {(
                  ["all", "in_progress", "completed"] as AssignmentStatus[]
                ).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                      statusFilter === s
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80",
                    )}
                    data-ocid={`onboarding.status_filter.${s}`}
                  >
                    {s === "all"
                      ? "All"
                      : s === "in_progress"
                        ? "In Progress"
                        : "Completed"}
                  </button>
                ))}
              </div>
              {canManage && (
                <Button
                  size="sm"
                  className="gap-1.5 h-8 text-xs"
                  onClick={() => setApplyModalOpen(true)}
                  data-ocid="onboarding.assign_template_button"
                >
                  <UserCheck className="size-3.5" />
                  Assign Template
                </Button>
              )}
            </div>
          </div>

          {loadingAssignments ? (
            <div className="space-y-2">
              {[1, 2, 3].map((k) => (
                <Skeleton key={k} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : filteredAssignments.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-16 text-center"
              data-ocid="onboarding.assignments_empty_state"
            >
              <ClipboardList className="size-10 text-muted-foreground/25 mb-3" />
              <p className="text-sm font-medium text-foreground mb-1">
                {statusFilter === "all"
                  ? "No onboarding assignments yet"
                  : statusFilter === "completed"
                    ? "No completed onboardings"
                    : "No active onboardings"}
              </p>
              {statusFilter === "all" && canManage && (
                <p className="text-xs text-muted-foreground mb-4">
                  Assign a template to start onboarding an employee.
                </p>
              )}
              {statusFilter === "all" && canManage && (
                <Button
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setApplyModalOpen(true)}
                  data-ocid="onboarding.empty_assign_button"
                >
                  <UserCheck className="size-3.5" />
                  Assign Template
                </Button>
              )}
            </div>
          ) : (
            <Card className="border-border divide-y divide-border overflow-hidden">
              {filteredAssignments.map((assignment, idx) => (
                <AssignmentRow
                  key={assignment.id}
                  assignment={assignment}
                  templates={templates}
                  currentUserId={currentUserId}
                  currentRole={currentRole}
                  expanded={expandedId === assignment.id}
                  onToggle={() =>
                    setExpandedId((prev) =>
                      prev === assignment.id ? null : assignment.id,
                    )
                  }
                  onTaskCompleted={handleTaskCompleted}
                  idx={idx}
                />
              ))}
            </Card>
          )}
        </TabsContent>

        {/* ── Templates ────────────────────────────────────────────────────── */}
        <TabsContent value="templates" className="mt-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Onboarding Templates
              </h3>
              <p className="text-xs text-muted-foreground">
                Reusable checklists for new hires
              </p>
            </div>
            {canManage && (
              <Button
                size="sm"
                className="gap-1.5 h-8 text-xs"
                onClick={() => {
                  setEditingTemplate(null);
                  setTemplateModalOpen(true);
                }}
                data-ocid="onboarding.create_template_button"
              >
                <Plus className="size-3.5" />
                Create Template
              </Button>
            )}
          </div>

          {loadingTemplates ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((k) => (
                <Skeleton key={k} className="h-36 w-full rounded-xl" />
              ))}
            </div>
          ) : templates.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-16 text-center"
              data-ocid="onboarding.templates_empty_state"
            >
              <BookOpen className="size-10 text-muted-foreground/25 mb-3" />
              <p className="text-sm font-medium text-foreground mb-1">
                No templates yet
              </p>
              <p className="text-xs text-muted-foreground mb-4">
                Create your first onboarding template to get started.
              </p>
              {canManage && (
                <Button
                  size="sm"
                  className="gap-1.5"
                  onClick={() => {
                    setEditingTemplate(null);
                    setTemplateModalOpen(true);
                  }}
                  data-ocid="onboarding.empty_create_template_button"
                >
                  <Plus className="size-3.5" />
                  Create Template
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {templates.map((tpl) => (
                <TemplateCard
                  key={tpl.id}
                  template={tpl}
                  canManage={canManage}
                  onEdit={(t) => {
                    setEditingTemplate(t);
                    setTemplateModalOpen(true);
                  }}
                  onArchive={handleArchiveTemplate}
                  archiving={archiving}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ── Modals ─────────────────────────────────────────────────────────── */}
      <OnboardingTemplateModal
        open={templateModalOpen}
        onClose={() => {
          setTemplateModalOpen(false);
          setEditingTemplate(null);
        }}
        firmId={firmId}
        createdBy={currentUserId}
        template={editingTemplate}
        onSaved={handleTemplateSaved}
      />

      <ApplyTemplateModal
        open={applyModalOpen}
        onClose={() => setApplyModalOpen(false)}
        firmId={firmId}
        assignedBy={currentUserId}
        templates={templates}
        onAssigned={handleAssignmentCreated}
      />
    </div>
  );
}
