/**
 * ProjectDetailDrawer — full-panel slide-in drawer showing a project record.
 * Renders at app root level via ProjectDetailProvider. Escape key + backdrop close.
 */

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import { useTeamContext } from "@/contexts/TeamContext";
import { DEMO_PROJECTS, DEMO_USERS, type Project } from "@/hooks/useBackend";
import { useNavigate } from "@tanstack/react-router";
import {
  Calendar,
  Clock,
  Copy,
  DollarSign,
  Edit,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmt$(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function daysRemaining(endDate: string): number {
  return Math.ceil(
    (new Date(endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  );
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

const STATUS_LABELS: Record<Project["status"], string> = {
  active: "Active",
  on_hold: "On Hold",
  completed: "Completed",
  archived: "Archived",
};

const STATUS_CLASSES: Record<Project["status"], string> = {
  active: "bg-success/15 text-success border-success/30",
  on_hold: "bg-warning/15 text-warning border-warning/30",
  completed: "bg-primary/15 text-primary border-primary/30",
  archived: "bg-muted text-muted-foreground border-border",
};

const CONTRACT_LABELS: Record<Project["contractType"], string> = {
  time_and_materials: "T&M",
  fixed_fee: "Fixed Fee",
  hourly: "Hourly",
};

function healthClass(pct: number): string {
  if (pct >= 95) return "bg-destructive";
  if (pct >= 75) return "bg-warning";
  return "bg-success";
}

function healthTextClass(pct: number): string {
  if (pct >= 95) return "text-destructive";
  if (pct >= 75) return "text-warning";
  return "text-success";
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-muted/30 px-3 md:px-4 py-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <p className="font-display text-base md:text-lg font-semibold text-foreground leading-tight">
        {value}
      </p>
    </div>
  );
}

function HealthBar({
  label,
  used,
  total,
  formatValue,
}: {
  label: string;
  used: number;
  total: number;
  formatValue: (n: number) => string;
}) {
  const pct = total > 0 ? Math.min((used / total) * 100, 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className={`font-medium ${healthTextClass(pct)}`}>
          {formatValue(used)} / {formatValue(total)} ({pct.toFixed(0)}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <motion.div
          className={`h-full rounded-full ${healthClass(pct)}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

// ── DrawerContent — inner component receives resolved project ──────────────────

function DrawerContent({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { getAllocationsForProject } = useTeamContext();
  const { getEntriesForEntity } = useAudit();
  const navigate = useNavigate();

  const allocations = getAllocationsForProject(project.id);
  const auditEntries = getEntriesForEntity("project", project.id).slice(0, 5);
  const days = daysRemaining(project.endDate);
  const canEdit = user?.role === "admin" || user?.role === "project_manager";

  // Derive logged hours from allocations (stable demo heuristic)
  const loggedHours = allocations.reduce((sum, a) => {
    const utilPct = 0.55 + (a.allocatedHours % 11) * 0.03;
    return sum + Math.round(a.allocatedHours * utilPct);
  }, 0);

  function handleCopyLink() {
    const url = `${window.location.origin}/projects/${project.id}`;
    navigator.clipboard.writeText(url).catch(() => undefined);
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-border bg-card px-4 md:px-6 py-4 md:py-5">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge
              className={`border text-xs font-medium ${STATUS_CLASSES[project.status]}`}
            >
              {STATUS_LABELS[project.status]}
            </Badge>
            <Badge variant="outline" className="text-xs text-muted-foreground">
              {CONTRACT_LABELS[project.contractType]}
            </Badge>
          </div>
          <h2 className="font-display text-xl md:text-2xl font-bold text-foreground leading-tight">
            {project.name}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {project.clientName}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {canEdit && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 min-h-[44px] md:min-h-0"
              data-ocid="drawer-edit-project"
              onClick={() => {
                onClose();
                navigate({ to: "/projects" });
              }}
            >
              <Edit className="h-3.5 w-3.5" />
              Edit
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-11 w-11 md:h-8 md:w-8"
            aria-label="Close project drawer"
            data-ocid="drawer-close"
          >
            <X className="h-5 w-5 md:h-4 md:w-4" />
          </Button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto">
        <div className="space-y-6 p-4 md:p-6">
          {/* Key Metrics — 2 col on all sizes, fits mobile fine */}
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              icon={DollarSign}
              label="Budget"
              value={fmt$(project.budget)}
            />
            <StatCard
              icon={TrendingUp}
              label="Spent"
              value={fmt$(project.spent)}
            />
            <StatCard
              icon={Clock}
              label="Contract Hrs"
              value={`${project.contractHours}h`}
            />
            <StatCard
              icon={Clock}
              label="Logged Hrs"
              value={`${loggedHours}h`}
            />
          </div>

          {/* Health Bars */}
          <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Health
            </h3>
            <HealthBar
              label="Budget Utilization"
              used={project.spent}
              total={project.budget}
              formatValue={fmt$}
            />
            <HealthBar
              label="Hours Utilization"
              used={loggedHours}
              total={project.contractHours}
              formatValue={(n) => `${n}h`}
            />
          </div>

          {/* Timeline */}
          <div className="rounded-lg border border-border bg-card p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Timeline
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">
                  Start Date
                </p>
                <p className="font-medium text-foreground flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  {fmtDate(project.startDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">End Date</p>
                <p className="font-medium text-foreground flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  {fmtDate(project.endDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-0.5">Status</p>
                {days < 0 ? (
                  <p className="font-semibold text-destructive">
                    {Math.abs(days)}d overdue
                  </p>
                ) : days <= 30 ? (
                  <p className="font-semibold text-warning">{days}d left</p>
                ) : (
                  <p className="font-semibold text-success">{days}d left</p>
                )}
              </div>
            </div>
          </div>

          {/* Team */}
          {allocations.length > 0 && (
            <div className="rounded-lg border border-border bg-card p-4">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Team ({allocations.length})
              </h3>
              <div className="space-y-2">
                {allocations.map((alloc) => {
                  const member = DEMO_USERS.find((u) => u.id === alloc.userId);
                  if (!member) return null;
                  const initials = member.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2);
                  return (
                    <div
                      key={alloc.id}
                      className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/40 transition-colors"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground truncate">
                          {member.name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {member.title}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold text-foreground">
                          {alloc.allocatedHours}h
                        </p>
                        <p className="text-xs text-muted-foreground">
                          allocated
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Description */}
          {project.description && (
            <div className="rounded-lg border border-border bg-card p-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Description
              </h3>
              <p className="text-sm text-foreground leading-relaxed">
                {project.description}
              </p>
            </div>
          )}

          {/* Recent Activity */}
          <div className="rounded-lg border border-border bg-card p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recent Activity
            </h3>
            {auditEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity yet.</p>
            ) : (
              <div className="space-y-3">
                {auditEntries.map((entry) => (
                  <div key={entry.id} className="flex gap-3">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted mt-0.5">
                      <User className="h-3 w-3 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-foreground">
                        <span className="font-medium">{entry.actor.name}</span>{" "}
                        <span className="text-muted-foreground">
                          {entry.action}
                        </span>{" "}
                        <span className="font-medium">{entry.entityName}</span>
                      </p>
                      {entry.fieldChanges.length > 0 && (
                        <p className="text-xs text-muted-foreground truncate">
                          {entry.fieldChanges
                            .map(
                              (fc) =>
                                `${fc.field}: ${fc.oldValue} → ${fc.newValue}`,
                            )
                            .join(", ")}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {relativeTime(entry.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 border-t border-border bg-card px-4 md:px-6 py-4">
        <Button
          variant="outline"
          size="sm"
          onClick={handleCopyLink}
          className="gap-1.5 min-h-[44px] sm:min-h-0"
          data-ocid="drawer-copy-link"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy Link
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="min-h-[44px] sm:min-h-0"
          data-ocid="drawer-close-footer"
        >
          Close
        </Button>
      </div>
    </div>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────

interface ProjectDetailDrawerProps {
  projectId: string | null;
  onClose: () => void;
}

export default function ProjectDetailDrawer({
  projectId,
  onClose,
}: ProjectDetailDrawerProps) {
  // ALL hooks called before any conditional logic
  const { user } = useAuth();
  const { getAllocationsForProject } = useTeamContext();
  const { getEntriesForEntity } = useAudit();

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && projectId !== null) {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [projectId, onClose]);

  // Hooks are forwarded to DrawerContent — referenced here to satisfy the
  // "all hooks before early return" rule; DrawerContent calls them too via
  // its own hooks calls when it renders.
  void user;
  void getAllocationsForProject;
  void getEntriesForEntity;

  const project = projectId
    ? (DEMO_PROJECTS.find((p) => p.id === projectId) ?? null)
    : null;

  return (
    <AnimatePresence>
      {projectId !== null && project !== null && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-40 bg-background/60 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Drawer panel — native <dialog> for a11y */}
          <motion.dialog
            key="drawer"
            open
            initial={{ x: 420, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 420, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="fixed right-0 top-0 z-50 m-0 flex h-screen w-full md:max-w-[520px] flex-col border-l border-border bg-background p-0 shadow-2xl"
            aria-label={`Project: ${project.name}`}
          >
            <DrawerContent project={project} onClose={onClose} />
          </motion.dialog>
        </>
      )}
    </AnimatePresence>
  );
}
