import { ArchiveDialog } from "@/components/ArchiveDialog";
import { AuditTimeline } from "@/components/AuditTimeline";
import EmptyState from "@/components/EmptyState";
import { ErrorBoundary } from "@/components/ErrorBoundary";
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
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useArchive } from "@/contexts/ArchiveContext";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import { useProjects, useUsers } from "@/hooks/useBackend";
import type { Project, User } from "@/hooks/useBackend";
import { useBackendService } from "@/hooks/useBackendService";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import { useRoleScope } from "@/hooks/useRoleScope";
import AppLayout from "@/layouts/AppLayout";
import { useProjectsStore } from "@/store/appStore";
import { useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  DollarSign,
  FolderKanban,
  FolderOpen,
  History,
  Info,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

// ── Helpers ────────────────────────────────────────────────────────────────────

const STATUS_STYLES: Record<string, string> = {
  active: "bg-success/10 text-success border-success/20",
  on_hold: "bg-warning/10 text-warning border-warning/20",
  completed: "bg-muted text-muted-foreground border-border",
  archived: "bg-muted/60 text-muted-foreground/60 border-border/50",
  inactive: "bg-muted text-muted-foreground/70 border-border",
};

const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  on_hold: "On Hold",
  completed: "Completed",
  archived: "Archived",
  inactive: "Inactive",
};

const CONTRACT_LABELS: Record<string, string> = {
  time_and_materials: "T&M",
  fixed_fee: "Fixed Fee",
  hourly: "Hourly",
};

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

const AVATAR_COLORS = [
  "bg-accent/20 text-accent",
  "bg-primary/20 text-primary",
  "bg-secondary/20 text-secondary-foreground",
  "bg-warning/20 text-warning",
  "bg-success/20 text-success",
  "bg-destructive/20 text-destructive",
];

function avatarColor(id: string) {
  const n = id.charCodeAt(id.length - 1) % AVATAR_COLORS.length;
  return AVATAR_COLORS[n];
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface ProjectWithMembers extends Project {
  memberIds?: string[];
  loggedHours?: number;
}

// ── ProjectCard (desktop grid) ─────────────────────────────────────────────────

interface ProjectCardProps {
  project: ProjectWithMembers;
  allUsers: User[];
  canEdit: boolean;
  canDelete: boolean;
  showFinancials: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onView: () => void;
}

function ProjectCard({
  project,
  allUsers,
  canEdit,
  canDelete,
  showFinancials,
  onEdit,
  onDelete,
  onView,
}: ProjectCardProps) {
  const pct = Math.round((project.spent / project.budget) * 100);
  const overBudget = pct > 100;
  const nearBudget = pct > 80;

  const contractHours = project.contractHours ?? 200;
  const loggedHours =
    project.loggedHours ??
    Math.round(contractHours * (project.spent / project.budget));
  const hoursPct = Math.min(
    Math.round((loggedHours / contractHours) * 100),
    100,
  );
  const hoursOver = loggedHours > contractHours;
  const hoursNear = hoursPct > 80;

  const memberIds = project.memberIds ?? [];
  const members = allUsers.filter((u) => memberIds.includes(u.id));
  const manager = allUsers.find((u) => u.id === project.managerId);
  const visibleMembers = members.slice(0, 4);
  const extraMembers = Math.max(0, members.length - 4);

  return (
    <Card
      className="hover:shadow-lg transition-smooth group border-border bg-card"
      data-ocid={`project-card-${project.id}`}
    >
      <CardContent className="p-5">
        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0 mr-2">
            <button
              type="button"
              onClick={onView}
              className="font-semibold text-foreground text-sm group-hover:text-accent transition-colors truncate block w-full text-left hover:underline"
              data-ocid={`btn-view-project-${project.id}`}
            >
              {project.name}
            </button>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">
              {project.clientName}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Badge
              className={`text-xs border ${STATUS_STYLES[project.status] ?? STATUS_STYLES.inactive}`}
            >
              {STATUS_LABELS[project.status] ?? project.status}
            </Badge>
            {canEdit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                className="p-1 rounded text-muted-foreground hover:text-accent hover:bg-accent/10 transition-colors"
                aria-label={`Edit ${project.name}`}
                data-ocid={`btn-edit-project-${project.id}`}
              >
                <Pencil className="size-3.5" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                className="p-1 rounded text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10 transition-colors"
                aria-label={`Archive ${project.name}`}
                data-ocid={`btn-archive-project-${project.id}`}
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Manager */}
        {manager && (
          <div className="flex items-center gap-1.5 mb-3">
            <span
              className={`size-5 rounded-full text-[10px] font-semibold flex items-center justify-center shrink-0 ${avatarColor(manager.id)}`}
            >
              {initials(manager.name)}
            </span>
            <span className="text-xs text-muted-foreground truncate">
              {manager.name}
            </span>
            <span className="text-xs text-muted-foreground">· PM</span>
          </div>
        )}

        {/* Budget progress */}
        <div className="space-y-1.5 mb-3">
          {showFinancials ? (
            <>
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <DollarSign className="size-3" />
                  Budget
                </span>
                <span
                  className={`text-xs font-semibold ${overBudget ? "text-destructive" : nearBudget ? "text-warning" : "text-foreground"}`}
                >
                  {pct}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full transition-smooth ${overBudget ? "bg-destructive" : nearBudget ? "bg-warning" : "bg-accent"}`}
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span className="currency">{fmt(project.spent)} spent</span>
                <span className="currency">{fmt(project.budget)}</span>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-muted/30">
              <span className="text-xs text-muted-foreground">
                Budget details restricted
              </span>
            </div>
          )}
        </div>

        {/* Hours progress */}
        <div className="space-y-1.5 mb-4">
          <div className="flex justify-between items-center">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Clock className="size-3" />
              Hours
            </span>
            <span
              className={`text-xs font-semibold num ${hoursOver ? "text-destructive" : hoursNear ? "text-warning" : "text-muted-foreground"}`}
            >
              {loggedHours} / {contractHours}h
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-smooth ${hoursOver ? "bg-destructive" : hoursNear ? "bg-warning" : "bg-accent/60"}`}
              style={{ width: `${hoursPct}%` }}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-border flex items-center justify-between">
          <div className="flex items-center -space-x-1.5">
            {visibleMembers.map((m) => (
              <span
                key={m.id}
                title={m.name}
                className={`size-6 rounded-full text-[10px] font-semibold flex items-center justify-center ring-2 ring-card ${avatarColor(m.id)}`}
              >
                {initials(m.name)}
              </span>
            ))}
            {extraMembers > 0 && (
              <span className="size-6 rounded-full text-[10px] font-semibold flex items-center justify-center ring-2 ring-card bg-muted text-muted-foreground">
                +{extraMembers}
              </span>
            )}
            {members.length === 0 && (
              <span className="text-xs text-muted-foreground italic">
                No team
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
              {CONTRACT_LABELS[project.contractType] ?? "—"}
            </span>
            <span className="text-xs text-muted-foreground">
              {project.endDate ? project.endDate : "—"}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── MobileProjectCard — mobile card-list item ──────────────────────────────────

function MobileProjectCard({
  project,
  allUsers,
  canEdit,
  canDelete,
  showFinancials,
  onEdit,
  onDelete,
  onView,
}: ProjectCardProps) {
  const pct = Math.round((project.spent / project.budget) * 100);
  const overBudget = pct > 100;
  const nearBudget = pct > 80;
  const manager = allUsers.find((u) => u.id === project.managerId);

  return (
    <button
      type="button"
      onClick={onView}
      className="w-full text-left bg-card border border-border rounded-xl p-4 space-y-3 hover:shadow-md transition-all active:scale-[0.99]"
      data-ocid={`mobile-project-card-${project.id}`}
    >
      {/* Top row: name + badge */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-foreground text-sm leading-snug truncate">
            {project.name}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            {project.clientName}
            {manager ? ` · ${manager.name}` : ""}
          </p>
        </div>
        <Badge
          className={`text-xs border shrink-0 ${STATUS_STYLES[project.status] ?? STATUS_STYLES.inactive}`}
        >
          {STATUS_LABELS[project.status] ?? project.status}
        </Badge>
      </div>

      {/* Budget progress bar */}
      {showFinancials ? (
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Budget</span>
            <span
              className={`font-semibold currency ${overBudget ? "text-destructive" : nearBudget ? "text-warning" : "text-foreground"}`}
            >
              {fmt(project.spent)} / {fmt(project.budget)}
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full ${overBudget ? "bg-destructive" : nearBudget ? "bg-warning" : "bg-accent"}`}
              style={{ width: `${Math.min(pct, 100)}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-muted/30">
          <span className="text-xs text-muted-foreground">
            Budget details restricted
          </span>
        </div>
      )}

      {/* Dates + contract type row */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-1">
          <CalendarDays className="size-3 shrink-0" />
          <span>
            {project.startDate || "—"} → {project.endDate || "—"}
          </span>
        </div>
        <span className="px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
          {CONTRACT_LABELS[project.contractType] ?? "—"}
        </span>
      </div>

      {/* Action row for edit/archive */}
      {(canEdit || canDelete) && (
        <div
          className="flex items-center gap-2 pt-1 border-t border-border"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {canEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted/50 text-xs text-foreground hover:bg-muted min-h-[36px]"
              aria-label={`Edit ${project.name}`}
            >
              <Pencil className="size-3.5" />
              Edit
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted/50 text-xs text-muted-foreground hover:bg-warning/10 hover:text-warning min-h-[36px]"
              aria-label={`Archive ${project.name}`}
            >
              <Trash2 className="size-3.5" />
              Archive
            </button>
          )}
        </div>
      )}
    </button>
  );
}

// ── EditProjectModal ───────────────────────────────────────────────────────────

interface EditProjectModalProps {
  project: ProjectWithMembers;
  allUsers: User[];
  open: boolean;
  onClose: () => void;
  onSave: (updated: ProjectWithMembers, oldProject: ProjectWithMembers) => void;
}

function EditProjectModal({
  project,
  allUsers,
  open,
  onClose,
  onSave,
}: EditProjectModalProps) {
  const managers = allUsers.filter(
    (u) => u.role === "admin" || u.role === "project_manager",
  );

  const [form, setForm] = useState<{
    name: string;
    clientName: string;
    status: string;
    contractHours: string;
    budget: string;
    startDate: string;
    endDate: string;
    managerId: string;
    memberIds: string[];
  }>({
    name: project.name,
    clientName: project.clientName,
    status: project.status,
    contractHours: String(project.contractHours ?? 200),
    budget: String(project.budget),
    startDate: project.startDate,
    endDate: project.endDate ?? "",
    managerId: project.managerId,
    memberIds: project.memberIds ?? [],
  });

  const [saving, setSaving] = useState(false);

  function toggleMember(userId: string) {
    setForm((f) => ({
      ...f,
      memberIds: f.memberIds.includes(userId)
        ? f.memberIds.filter((id) => id !== userId)
        : [...f.memberIds, userId],
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name || !form.clientName) {
      toast.error("Project name and client name are required.");
      return;
    }
    setSaving(true);
    await new Promise((r) => setTimeout(r, 350));
    onSave(
      {
        ...project,
        name: form.name,
        clientName: form.clientName,
        status: form.status as Project["status"],
        contractHours: Number(form.contractHours) || 0,
        budget: Number(form.budget) || 0,
        startDate: form.startDate,
        endDate: form.endDate,
        managerId: form.managerId,
        memberIds: form.memberIds,
      },
      project,
    );
    setSaving(false);
  }

  const selectedMembers = allUsers.filter((u) => form.memberIds.includes(u.id));

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent
        className="sm:max-w-2xl max-h-[90vh] overflow-y-auto"
        data-ocid="dialog-edit-project"
      >
        <DialogHeader>
          <DialogTitle className="font-display">Edit Project</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-2">
            {/* Name + Client */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ep-name">Project Name *</Label>
                <Input
                  id="ep-name"
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  data-ocid="input-ep-name"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-client">Client Name *</Label>
                <Input
                  id="ep-client"
                  value={form.clientName}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, clientName: e.target.value }))
                  }
                  data-ocid="input-ep-client"
                  required
                />
              </div>
            </div>

            {/* Status + Contract Hours */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}
                >
                  <SelectTrigger data-ocid="select-ep-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="on_hold">On Hold</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-hours">Contract Hours</Label>
                <Input
                  id="ep-hours"
                  type="number"
                  min="0"
                  step="10"
                  value={form.contractHours}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, contractHours: e.target.value }))
                  }
                  data-ocid="input-ep-hours"
                />
              </div>
            </div>

            {/* Budget + Manager */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ep-budget">Budget ($)</Label>
                <Input
                  id="ep-budget"
                  type="number"
                  min="0"
                  step="1000"
                  value={form.budget}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, budget: e.target.value }))
                  }
                  data-ocid="input-ep-budget"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Project Manager</Label>
                <Select
                  value={form.managerId}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, managerId: v }))
                  }
                >
                  <SelectTrigger data-ocid="select-ep-manager">
                    <SelectValue placeholder="Select manager" />
                  </SelectTrigger>
                  <SelectContent>
                    {managers.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name} — {u.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ep-start">Start Date</Label>
                <Input
                  id="ep-start"
                  type="date"
                  value={form.startDate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, startDate: e.target.value }))
                  }
                  data-ocid="input-ep-start"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ep-end">End Date</Label>
                <Input
                  id="ep-end"
                  type="date"
                  value={form.endDate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, endDate: e.target.value }))
                  }
                  data-ocid="input-ep-end"
                />
              </div>
            </div>

            {/* Team Members */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Users className="size-3.5" />
                Team Members
              </Label>

              {selectedMembers.length > 0 && (
                <div className="flex flex-wrap gap-2 p-2 rounded-lg bg-muted/40 border border-border min-h-[40px]">
                  {selectedMembers.map((m) => (
                    <span
                      key={m.id}
                      className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-card border border-border text-xs"
                    >
                      <span
                        className={`size-4 rounded-full text-[9px] font-semibold flex items-center justify-center ${avatarColor(m.id)}`}
                      >
                        {initials(m.name)}
                      </span>
                      {m.name}
                      <button
                        type="button"
                        onClick={() => toggleMember(m.id)}
                        className="ml-0.5 text-muted-foreground hover:text-destructive transition-colors"
                        aria-label={`Remove ${m.name}`}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {allUsers.map((u) => {
                  const selected = form.memberIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleMember(u.id)}
                      data-ocid={`toggle-member-${u.id}`}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs text-left transition-colors min-h-[44px] ${
                        selected
                          ? "border-accent bg-accent/10 text-accent"
                          : "border-border bg-card text-muted-foreground hover:border-accent/50 hover:text-foreground"
                      }`}
                    >
                      <span
                        className={`size-6 rounded-full text-[10px] font-semibold flex items-center justify-center shrink-0 ${avatarColor(u.id)}`}
                      >
                        {initials(u.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium truncate text-foreground">
                          {u.name}
                        </div>
                        <div className="text-muted-foreground/70 truncate">
                          {u.title}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <Separator className="my-4" />
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="w-full sm:w-auto"
              data-ocid="btn-ep-cancel"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto"
              data-ocid="btn-ep-save"
            >
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── ViewDetailsPanel ───────────────────────────────────────────────────────────

type DetailTab = "overview" | "activity";

interface ViewDetailsPanelProps {
  project: ProjectWithMembers;
  allUsers: User[];
  open: boolean;
  showFinancials: boolean;
  onClose: () => void;
}

function ViewDetailsPanel({
  project,
  allUsers,
  open,
  showFinancials,
  onClose,
}: ViewDetailsPanelProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");

  if (!open) return null;

  const manager = allUsers.find((u) => u.id === project.managerId);
  const members = allUsers.filter((u) =>
    (project.memberIds ?? []).includes(u.id),
  );
  const contractHours = project.contractHours ?? 200;
  const loggedHours =
    project.loggedHours ??
    Math.round(contractHours * (project.spent / project.budget));
  const hoursPct = Math.min(
    Math.round((loggedHours / contractHours) * 100),
    100,
  );
  const hoursOver = loggedHours > contractHours;
  const hoursNear = hoursPct > 80;
  const budgetPct = Math.round((project.spent / project.budget) * 100);
  const budgetOver = budgetPct > 100;
  const budgetNear = budgetPct > 80;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg" data-ocid="dialog-view-project">
        <DialogHeader>
          <div className="flex items-start justify-between">
            <div>
              <DialogTitle className="font-display text-lg">
                {project.name}
              </DialogTitle>
              <p className="text-sm text-muted-foreground mt-0.5">
                {project.clientName}
              </p>
            </div>
            <Badge
              className={`text-xs border ml-3 mt-0.5 ${STATUS_STYLES[project.status] ?? STATUS_STYLES.inactive}`}
            >
              {STATUS_LABELS[project.status] ?? project.status}
            </Badge>
          </div>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex items-center gap-0 border-b border-border -mt-1">
          {(["overview", "activity"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              data-ocid={`project-detail-tab-${tab}`}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 -mb-px transition-colors min-h-[44px] ${
                activeTab === tab
                  ? "border-accent text-accent"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab === "overview" ? (
                <Info className="size-3.5" />
              ) : (
                <History className="size-3.5" />
              )}
              {tab === "overview" ? "Overview" : "Activity"}
            </button>
          ))}
        </div>

        {activeTab === "overview" && (
          <div className="space-y-5 py-2">
            {project.description && (
              <p className="text-sm text-muted-foreground leading-relaxed">
                {project.description}
              </p>
            )}

            <Separator />

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-0.5">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Building2 className="size-3" />
                  Contract Type
                </span>
                <span className="text-sm font-medium text-foreground">
                  {CONTRACT_LABELS[project.contractType] ?? "—"}
                </span>
              </div>
              <div className="space-y-0.5">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Users className="size-3" />
                  Project Manager
                </span>
                <span className="text-sm font-medium text-foreground">
                  {manager?.name ?? "—"}
                </span>
              </div>
              <div className="space-y-0.5">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <CalendarDays className="size-3" />
                  Start Date
                </span>
                <span className="text-sm font-medium text-foreground">
                  {project.startDate || "—"}
                </span>
              </div>
              <div className="space-y-0.5">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <CalendarDays className="size-3" />
                  End Date
                </span>
                <span className="text-sm font-medium text-foreground">
                  {project.endDate || "—"}
                </span>
              </div>
            </div>

            <Separator />

            {showFinancials ? (
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <DollarSign className="size-3" />
                    Budget Burn
                  </span>
                  <span
                    className={`text-xs font-semibold ${budgetOver ? "text-destructive" : budgetNear ? "text-warning" : "text-foreground"}`}
                  >
                    {budgetPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full ${budgetOver ? "bg-destructive" : budgetNear ? "bg-warning" : "bg-accent"}`}
                    style={{ width: `${Math.min(budgetPct, 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{fmt(project.spent)} spent</span>
                  <span>{fmt(project.budget)} budget</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/30">
                <span className="text-xs text-muted-foreground">
                  Financial details are restricted
                </span>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Clock className="size-3" />
                  Hours Burn
                </span>
                <span
                  className={`text-xs font-semibold ${hoursOver ? "text-destructive" : hoursNear ? "text-warning" : "text-foreground"}`}
                >
                  {loggedHours} / {contractHours}h
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full ${hoursOver ? "bg-destructive" : hoursNear ? "bg-warning" : "bg-accent/60"}`}
                  style={{ width: `${hoursPct}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{loggedHours}h logged</span>
                <span>
                  {Math.max(0, contractHours - loggedHours)}h remaining
                </span>
              </div>
            </div>

            <Separator />

            <div>
              <span className="text-xs font-medium text-muted-foreground block mb-2.5 flex items-center gap-1">
                <Users className="size-3" />
                Team ({members.length})
              </span>
              {members.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  No team members assigned.
                </p>
              ) : (
                <div className="space-y-2">
                  {members.map((m) => (
                    <div key={m.id} className="flex items-center gap-2.5">
                      <span
                        className={`size-7 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 ${avatarColor(m.id)}`}
                      >
                        {initials(m.name)}
                      </span>
                      <div>
                        <div className="text-sm font-medium text-foreground">
                          {m.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {m.title}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "activity" && (
          <div className="py-2">
            <AuditTimeline
              entityType="project"
              entityId={project.id}
              title="Project Activity"
              maxHeight="380px"
              showFilters={true}
            />
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            className="w-full sm:w-auto"
            data-ocid="btn-vp-close"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

interface NewProjectForm {
  name: string;
  clientName: string;
  projectType: string;
  contractType: string;
  budget: string;
  startDate: string;
  managerId: string;
}

const EMPTY_FORM: NewProjectForm = {
  name: "",
  clientName: "",
  projectType: "",
  contractType: "",
  budget: "",
  startDate: "",
  managerId: "",
};

function augmentProject(p: Project): ProjectWithMembers {
  const memberMap: Record<string, string[]> = {
    "proj-1": ["user-2", "user-3"],
    "proj-2": ["user-1", "user-3"],
    "proj-3": ["user-2", "user-3"],
    "proj-4": ["user-2"],
    "proj-5": ["user-1"],
  };
  const hoursMap: Record<string, number> = {
    "proj-1": 500,
    "proj-2": 1200,
    "proj-3": 2800,
    "proj-4": 320,
    "proj-5": 80,
  };
  return {
    ...p,
    memberIds: memberMap[p.id] ?? [],
    contractHours: hoursMap[p.id] ?? 200,
    loggedHours: hoursMap[p.id]
      ? Math.round(hoursMap[p.id] * (p.spent / p.budget))
      : 0,
  };
}

function diffProject(
  oldP: ProjectWithMembers,
  newP: ProjectWithMembers,
): Array<{ field: string; oldValue: string | null; newValue: string | null }> {
  const checks: Array<{
    field: string;
    get: (p: ProjectWithMembers) => string;
  }> = [
    { field: "Name", get: (p) => p.name },
    { field: "Client", get: (p) => p.clientName },
    { field: "Status", get: (p) => STATUS_LABELS[p.status] ?? p.status },
    { field: "Contract Hours", get: (p) => `${p.contractHours ?? 200}h` },
    { field: "Budget", get: (p) => fmt(p.budget) },
    { field: "Start Date", get: (p) => p.startDate || "—" },
    { field: "End Date", get: (p) => p.endDate || "—" },
    { field: "Manager ID", get: (p) => p.managerId },
  ];

  return checks
    .filter((c) => c.get(oldP) !== c.get(newP))
    .map((c) => ({
      field: c.field,
      oldValue: c.get(oldP),
      newValue: c.get(newP),
    }));
}

export default function ProjectsPage() {
  const projectsStore = useProjectsStore();
  const backendService = useBackendService();
  const { data: rawProjectsQuery } = useProjects();
  // Use store data if available (persisted), else fall back to query data
  const rawProjects =
    projectsStore.data.length > 0
      ? projectsStore.data
      : (rawProjectsQuery ?? []);
  const isLoading = false;
  const isError = false;
  const { data: allUsers = [] } = useUsers();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { logAction, logUpdate } = useAudit();
  const { archiveRecord, archivedIds } = useArchive();
  const scope = useRoleScope(rawProjects, allUsers);
  const { canViewFinancials } = useRoleGuard();
  const showFinancials = canViewFinancials();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editProject, setEditProject] = useState<ProjectWithMembers | null>(
    null,
  );
  const [archiveProject, setArchiveProject] =
    useState<ProjectWithMembers | null>(null);
  const [viewProject, setViewProject] = useState<ProjectWithMembers | null>(
    null,
  );
  const [form, setForm] = useState<NewProjectForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const excludedIds = archivedIds("project");
  // Role-scoped: admin sees all, PM sees their projects, staff sees assigned only
  const projects: ProjectWithMembers[] = scope.scopedProjects
    .filter((p) => !excludedIds.has(p.id))
    .map(augmentProject);
  const managers = allUsers.filter(
    (u) => u.role === "admin" || u.role === "project_manager",
  );

  const filtered = projects.filter((p) => {
    const matchSearch =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.clientName.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === "all" || p.status === filter;
    return matchSearch && matchFilter;
  });

  const activeCount = projects.filter((p) => p.status === "active").length;
  const totalBudget = projects
    .filter((p) => p.status === "active")
    .reduce((s, p) => s + p.budget, 0);

  function canEdit(project: ProjectWithMembers) {
    if (!user) return false;
    if (user.role === "admin") return true;
    if (user.role === "project_manager" && project.managerId === user.id)
      return true;
    return false;
  }

  function canDelete() {
    return user?.role === "admin";
  }

  function handleFieldChange(field: keyof NewProjectForm, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  const actor = user
    ? { id: user.id, name: user.name, role: user.role }
    : { id: "unknown", name: "Unknown", role: "staff" };
  const firmId = user?.firmId ?? "firm-1";

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name || !form.clientName || !form.contractType || !form.budget) {
      toast.error("Please fill in all required fields.");
      return;
    }
    setSaving(true);
    await new Promise((r) => setTimeout(r, 400));

    const newProject: ProjectWithMembers = {
      id: `proj-${Date.now()}`,
      name: form.name,
      clientName: form.clientName,
      status: "active",
      contractType:
        (form.contractType as Project["contractType"]) || "time_and_materials",
      budget: Number.parseFloat(form.budget) || 0,
      spent: 0,
      startDate: form.startDate || new Date().toISOString().split("T")[0],
      endDate: "",
      managerId: form.managerId || user?.id || "user-1",
      firmId: user?.firmId || "firm-1",
      description: `${form.projectType || "Professional Services"} project for ${form.clientName}.`,
      memberIds: [],
      contractHours: 200,
      isArchived: false,
      loggedHours: 0,
    };

    queryClient.setQueryData<Project[]>(["projects"], (old) => [
      ...(old ?? []),
      newProject,
    ]);
    projectsStore.addItem(newProject);

    // Persist to backend canister (fire and forget — localStorage is the instant UI layer)
    backendService
      .createProject({
        id: newProject.id,
        name: newProject.name,
        clientName: newProject.clientName,
        status: newProject.status,
        budget: newProject.budget,
        startDate: newProject.startDate,
        endDate: newProject.endDate || "",
        managerId: newProject.managerId,
        firmId: newProject.firmId,
        contractHours: newProject.contractHours ?? 200,
        isArchived: false,
        createdAt: BigInt(Date.now()) * BigInt(1_000_000),
      })
      .catch((err) => console.warn("[backend] createProject failed:", err));

    logAction(
      "project",
      newProject.id,
      newProject.name,
      "created",
      actor,
      firmId,
    );

    setSaving(false);
    setCreateOpen(false);
    setForm(EMPTY_FORM);
    toast.success(`Project "${newProject.name}" created successfully.`);
  }

  async function handleSaveEdit(
    updated: ProjectWithMembers,
    oldProject: ProjectWithMembers,
  ) {
    // Optimistic update
    const prevQueryData = queryClient.getQueryData<Project[]>(["projects"]);
    queryClient.setQueryData<Project[]>(["projects"], (old) =>
      (old ?? []).map((p) => (p.id === updated.id ? updated : p)),
    );
    projectsStore.updateItem(updated.id, updated);

    try {
      // Persist to backend canister — await before showing success
      await backendService.updateProject({
        id: updated.id,
        name: updated.name,
        clientName: updated.clientName,
        status: updated.status,
        budget: updated.budget,
        startDate: updated.startDate,
        endDate: updated.endDate || "",
        managerId: updated.managerId,
        firmId: updated.firmId,
        contractHours: updated.contractHours ?? 200,
        isArchived: updated.isArchived ?? false,
        createdAt: BigInt(Date.now()) * BigInt(1_000_000),
      });

      const changes = diffProject(oldProject, updated);
      if (changes.length > 0) {
        logUpdate("project", updated.id, updated.name, changes, actor, firmId);
      }

      if (viewProject?.id === updated.id) {
        setViewProject(updated);
      }

      setEditProject(null);
      toast.success("Project updated.");
    } catch (err) {
      console.warn("[backend] updateProject failed:", err);
      // Rollback optimistic update
      if (prevQueryData) {
        queryClient.setQueryData<Project[]>(["projects"], prevQueryData);
      }
      projectsStore.updateItem(oldProject.id, oldProject);
      toast.error("Could not save project. Please try again.");
    }
  }

  function handleConfirmArchive(reason?: string) {
    if (!archiveProject || !user) return;
    const actor = { id: user.id, name: user.name, role: user.role };
    archiveRecord(
      "project",
      archiveProject.id,
      archiveProject.name,
      archiveProject as unknown as Record<string, unknown>,
      actor,
      user.firmId,
      reason,
    );
    logAction(
      "project",
      archiveProject.id,
      archiveProject.name,
      "archived",
      actor,
      user.firmId,
      reason,
    );
    queryClient.setQueryData<Project[]>(["projects"], (old) =>
      (old ?? []).filter((p) => p.id !== archiveProject.id),
    );
    projectsStore.removeItem(archiveProject.id);

    // Archive on backend (sets isArchived — never deletes)
    backendService
      .archiveProject(archiveProject.id)
      .catch((err) => console.warn("[backend] archiveProject failed:", err));
    toast.success(`Project "${archiveProject.name}" archived.`);
    setArchiveProject(null);
  }

  return (
    <AppLayout>
      <ErrorBoundary>
        <div className="flex-1 overflow-y-auto">
          {/* Header — stacks on mobile */}
          <div className="border-b border-border bg-card px-4 md:px-8 py-4 md:py-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-xl font-display font-semibold text-foreground">
                  Projects
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {activeCount} active project{activeCount !== 1 ? "s" : ""}
                  {showFinancials && ` · ${fmt(totalBudget)} total contracted`}
                </p>
              </div>
              {(user?.role === "admin" || user?.role === "project_manager") && (
                <Button
                  onClick={() => setCreateOpen(true)}
                  className="w-full sm:w-auto"
                  data-ocid="btn-new-project"
                >
                  <Plus className="size-4 mr-2" />
                  New Project
                </Button>
              )}
            </div>
          </div>

          <div className="px-4 md:px-8 py-6 space-y-5">
            {/* Filters — mobile: stacked with collapsible filters; desktop: row */}
            <div className="space-y-3 md:space-y-0">
              {/* Search + mobile filter toggle */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    placeholder="Search projects…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                    data-ocid="input-project-search"
                  />
                </div>
                {/* Mobile filter toggle button */}
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  className="md:hidden flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-sm text-foreground min-h-[44px]"
                  aria-label="Toggle filters"
                  data-ocid="btn-mobile-filter-toggle"
                >
                  <SlidersHorizontal className="size-4" />
                  {filtersOpen ? (
                    <ChevronUp className="size-3.5" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                </button>
              </div>

              {/* Filter buttons — always visible on desktop, collapsible on mobile */}
              <div
                className={`${filtersOpen ? "flex" : "hidden"} md:flex flex-wrap gap-1`}
              >
                {(["all", "active", "on_hold", "completed"] as const).map(
                  (s) => (
                    <Button
                      key={s}
                      variant={filter === s ? "default" : "outline"}
                      size="sm"
                      onClick={() => setFilter(s)}
                      data-ocid={`filter-${s}`}
                      className="capitalize text-xs min-h-[36px]"
                    >
                      {s === "on_hold"
                        ? "On Hold"
                        : s === "all"
                          ? "All"
                          : STATUS_LABELS[s]}
                    </Button>
                  ),
                )}
              </div>
            </div>

            {/* Content */}
            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-72" />
                ))}
              </div>
            ) : isError ? (
              <div
                className="flex flex-col items-center justify-center py-20 text-center"
                data-ocid="projects.error_state"
              >
                <FolderKanban className="size-12 text-destructive/30 mb-4" />
                <h3 className="font-semibold text-foreground mb-1">
                  Failed to load projects
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Something went wrong while loading your projects.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.location.reload()}
                  data-ocid="projects.retry_button"
                >
                  Retry
                </Button>
              </div>
            ) : filtered.length === 0 ? (
              projects.length === 0 &&
              (user?.role === "admin" || user?.role === "project_manager") ? (
                <EmptyState
                  icon={<FolderOpen />}
                  title="No projects yet"
                  description="Create your first project to start tracking budgets, timelines, and team assignments."
                  action={{
                    label: "Create Project",
                    onClick: () => setCreateOpen(true),
                  }}
                  iconColor="accent"
                  data-ocid="projects-empty"
                />
              ) : (
                <EmptyState
                  icon={<FolderKanban />}
                  title={
                    projects.length === 0
                      ? "No projects yet"
                      : "No projects found"
                  }
                  description={
                    projects.length === 0
                      ? "No projects have been assigned to you yet."
                      : "Try adjusting your search or filters."
                  }
                  action={
                    projects.length > 0
                      ? {
                          label: "Clear filters",
                          onClick: () => {
                            setSearch("");
                            setFilter("all");
                          },
                        }
                      : undefined
                  }
                  iconColor="primary"
                  data-ocid="projects-empty"
                />
              )
            ) : (
              <>
                {/* Desktop: grid of ProjectCards */}
                <div
                  className="hidden md:grid md:grid-cols-2 xl:grid-cols-3 gap-5"
                  data-ocid="projects-grid"
                >
                  {filtered.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      allUsers={allUsers}
                      canEdit={canEdit(project)}
                      canDelete={canDelete()}
                      showFinancials={showFinancials}
                      onEdit={() => setEditProject(project)}
                      onDelete={() => setArchiveProject(project)}
                      onView={() => setViewProject(project)}
                    />
                  ))}
                </div>

                {/* Mobile: card-based list */}
                <div
                  className="md:hidden space-y-3"
                  data-ocid="projects-mobile-list"
                >
                  {filtered.map((project) => (
                    <MobileProjectCard
                      key={project.id}
                      project={project}
                      allUsers={allUsers}
                      canEdit={canEdit(project)}
                      canDelete={canDelete()}
                      showFinancials={showFinancials}
                      onEdit={() => setEditProject(project)}
                      onDelete={() => setArchiveProject(project)}
                      onView={() => setViewProject(project)}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Summary bar */}
            {!isLoading && filtered.length > 0 && (
              <div className="flex flex-wrap items-center gap-4 md:gap-6 pt-2 text-xs text-muted-foreground border-t border-border">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="size-3.5" />
                  <span>
                    {filtered.length} project{filtered.length !== 1 ? "s" : ""}{" "}
                    shown
                  </span>
                </div>
                {showFinancials && (
                  <>
                    <span>
                      Total budget:{" "}
                      <strong className="text-foreground currency">
                        {fmt(filtered.reduce((s, p) => s + p.budget, 0))}
                      </strong>
                    </span>
                    <span>
                      Total spent:{" "}
                      <strong className="text-foreground currency">
                        {fmt(filtered.reduce((s, p) => s + p.spent, 0))}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Create Project Dialog ── */}
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent
            className="sm:max-w-lg max-h-[85vh] flex flex-col"
            data-ocid="dialog-new-project"
          >
            <DialogHeader className="shrink-0">
              <DialogTitle className="font-display">New Project</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={handleCreateSubmit}
              className="flex flex-col flex-1 overflow-hidden"
            >
              <div className="grid gap-4 py-4 overflow-y-auto flex-1 px-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="proj-name">Project Name *</Label>
                    <Input
                      id="proj-name"
                      placeholder="Riverside Office Tower"
                      value={form.name}
                      onChange={(e) =>
                        handleFieldChange("name", e.target.value)
                      }
                      data-ocid="input-proj-name"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="proj-client">Client Name *</Label>
                    <Input
                      id="proj-client"
                      placeholder="Acme Development LLC"
                      value={form.clientName}
                      onChange={(e) =>
                        handleFieldChange("clientName", e.target.value)
                      }
                      data-ocid="input-proj-client"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Project Type</Label>
                    <Select
                      value={form.projectType}
                      onValueChange={(v) => handleFieldChange("projectType", v)}
                    >
                      <SelectTrigger data-ocid="select-proj-type">
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          "Professional Services",
                          "Strategy & Advisory",
                          "Research & Development",
                          "Implementation & Delivery",
                          "Regulatory & Compliance",
                          "Consulting",
                          "Other",
                        ].map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Contract Type *</Label>
                    <Select
                      value={form.contractType}
                      onValueChange={(v) =>
                        handleFieldChange("contractType", v)
                      }
                    >
                      <SelectTrigger data-ocid="select-contract-type">
                        <SelectValue placeholder="Select contract" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="time_and_materials">
                          Time &amp; Materials
                        </SelectItem>
                        <SelectItem value="fixed_fee">Fixed Fee</SelectItem>
                        <SelectItem value="hourly">Hourly Rate</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="proj-budget">Budget ($) *</Label>
                    <Input
                      id="proj-budget"
                      type="number"
                      min="0"
                      step="1000"
                      placeholder="250000"
                      value={form.budget}
                      onChange={(e) =>
                        handleFieldChange("budget", e.target.value)
                      }
                      data-ocid="input-proj-budget"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="proj-start">Start Date</Label>
                    <Input
                      id="proj-start"
                      type="date"
                      value={form.startDate}
                      onChange={(e) =>
                        handleFieldChange("startDate", e.target.value)
                      }
                      data-ocid="input-proj-start"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Project Manager</Label>
                  <Select
                    value={form.managerId}
                    onValueChange={(v) => handleFieldChange("managerId", v)}
                  >
                    <SelectTrigger data-ocid="select-proj-manager">
                      <SelectValue placeholder="Assign a manager" />
                    </SelectTrigger>
                    <SelectContent>
                      {managers.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name} — {u.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter className="flex-col sm:flex-row gap-2 pt-3 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCreateOpen(false);
                    setForm(EMPTY_FORM);
                  }}
                  className="w-full sm:w-auto"
                  data-ocid="btn-cancel-project"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto"
                  data-ocid="btn-save-project"
                >
                  {saving ? "Creating…" : "Create Project"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ── Edit Dialog ── */}
        {editProject && (
          <EditProjectModal
            project={editProject}
            allUsers={allUsers}
            open={!!editProject}
            onClose={() => setEditProject(null)}
            onSave={handleSaveEdit}
          />
        )}

        {/* ── Archive Confirmation ── */}
        <ArchiveDialog
          open={!!archiveProject}
          onOpenChange={(v) => {
            if (!v) setArchiveProject(null);
          }}
          entityName={archiveProject?.name ?? ""}
          entityType="project"
          onConfirm={handleConfirmArchive}
        />

        {/* ── View Details ── */}
        {viewProject && (
          <ViewDetailsPanel
            project={viewProject}
            allUsers={allUsers}
            open={!!viewProject}
            showFinancials={showFinancials}
            onClose={() => setViewProject(null)}
          />
        )}
      </ErrorBoundary>
    </AppLayout>
  );
}
