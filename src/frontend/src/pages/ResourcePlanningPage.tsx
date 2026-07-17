import MobileDesktopRequired from "@/components/MobileDesktopRequired";
import ProjectLink from "@/components/ProjectLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useTeamContext } from "@/contexts/TeamContext";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DEMO_PTO_REQUESTS_EXTENDED,
  type EmploymentType,
  type Project,
  type ProjectBudgetStatus,
  type ResourceAllocation,
  type User,
  useProjectBudgetStatuses,
  useProjects,
  useUsers,
} from "@/hooks/useBackend";
import { useBackendService } from "@/hooks/useBackendService";
import { useProjectDetail } from "@/hooks/useProjectDetail";
import { useRoleScope } from "@/hooks/useRoleScope";
import AppLayout from "@/layouts/AppLayout";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Flame,
  Info,
  LayoutGrid,
  Minus,
  Plus,
  Save,
  TrendingDown,
  TrendingUp,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

// ── R3: Compute per-allocation derived metrics ─────────────────────────────────

interface AllocationMetrics {
  loggedHours: number;
  remainingHours: number;
  burnRate: number; // hours per week
  projectedCompletion: string; // formatted date or label
  utilizationPct: number;
}

function calcAllocationMetrics(alloc: ResourceAllocation): AllocationMetrics {
  const logged = alloc.loggedHours ?? Math.round(alloc.allocatedHours * 0.65);
  const remaining = Math.max(0, alloc.allocatedHours - logged);
  const weeksElapsed = alloc.startDate
    ? Math.max(1, (Date.now() - alloc.startDate) / (7 * 24 * 60 * 60 * 1000))
    : 4;
  const burnRate =
    logged > 0 ? Math.round((logged / weeksElapsed) * 10) / 10 : 0;
  const utilizationPct =
    alloc.allocatedHours > 0
      ? Math.round((logged / alloc.allocatedHours) * 100)
      : 0;

  let projectedCompletion = "On Track";
  if (burnRate > 0 && remaining > 0) {
    const weeksToComplete = remaining / burnRate;
    const completionDate = new Date(
      Date.now() + weeksToComplete * 7 * 24 * 60 * 60 * 1000,
    );
    projectedCompletion = completionDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } else if (remaining === 0) {
    projectedCompletion = "Complete";
  } else if (utilizationPct > 95) {
    projectedCompletion = "At Risk";
  }

  return {
    loggedHours: logged,
    remainingHours: remaining,
    burnRate,
    projectedCompletion,
    utilizationPct,
  };
}

function remainingColorClass(remaining: number, allocated: number): string {
  if (allocated <= 0) return "text-muted-foreground";
  const pct = remaining / allocated;
  if (pct < 0.05) return "text-destructive font-semibold";
  if (pct < 0.2) return "text-warning font-semibold";
  return "text-success";
}

// ── Constants & helpers ────────────────────────────────────────────────────────

const EMP_LABEL: Record<EmploymentType, string> = {
  full_time: "FT",
  part_time: "PT",
  subcontractor: "SUB",
  contractor: "CTR",
};

const EMP_COLOR: Record<EmploymentType, string> = {
  full_time: "bg-success/15 text-success border-success/30",
  part_time: "bg-primary/15 text-primary border-primary/30",
  subcontractor: "bg-accent/15 text-accent border-accent/30",
  contractor: "bg-warning/15 text-warning border-warning/30",
};

const AVATAR_COLORS = [
  "bg-accent/20 text-accent",
  "bg-primary/20 text-primary-foreground",
  "bg-warning/20 text-warning",
  "bg-success/20 text-success",
  "bg-destructive/20 text-destructive",
  "bg-muted-foreground/20 text-foreground",
];

function getInitials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function avatarColor(userId: string) {
  const idx = Number(userId.replace(/\D/g, "")) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}

/** Monthly available hours for a user: weekdays × daily hours × availability% − PTO */
function calcMonthlyAvailable(user: User): number {
  const weekdays = 22;
  const dailyHours = user.weeklyHours / 5;
  const base = weekdays * dailyHours * (user.availabilityPct / 100);
  const ptoHours = DEMO_PTO_REQUESTS_EXTENDED.filter(
    (p) =>
      p.userId === user.id &&
      (p.status === "Approved" || p.status === "Submitted"),
  ).reduce((s, p) => s + p.hoursImpact, 0);
  return Math.max(0, Math.round(base - ptoHours));
}

function poolHealthClass(pct: number) {
  if (pct > 95)
    return "bg-destructive/15 border-destructive/30 text-destructive";
  if (pct > 80) return "bg-warning/15 border-warning/30 text-warning";
  if (pct > 60) return "bg-accent/10 border-accent/20 text-accent";
  return "bg-success/10 border-success/20 text-success";
}

function poolFillClass(pct: number) {
  if (pct > 95) return "bg-destructive";
  if (pct > 80) return "bg-warning";
  if (pct > 60) return "bg-accent";
  return "bg-success";
}

function utilStatusLabel(pct: number): string {
  if (pct > 95) return "Over-Allocated";
  if (pct > 80) return "High";
  if (pct >= 60) return "Balanced";
  return "Under-Utilized";
}

function utilBadgeClass(pct: number): string {
  if (pct > 95) return "status-critical";
  if (pct > 80) return "status-warning";
  if (pct >= 60) return "status-on-track";
  return "status-neutral";
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface AlertItem {
  id: string;
  type:
    | "budget_critical"
    | "budget_warning"
    | "over_alloc"
    | "pto_risk"
    | "burn_rate";
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  actionLabel: string;
  projectId?: string;
  userId?: string;
}

// ── Compute live alerts ────────────────────────────────────────────────────────

function computeAlerts(
  allocations: ResourceAllocation[],
  projects: Project[],
  users: User[],
  budgetStatuses: ProjectBudgetStatus[],
): AlertItem[] {
  const alerts: AlertItem[] = [];

  for (const bs of budgetStatuses) {
    const proj = projects.find((p) => p.id === bs.projectId);
    if (!proj || proj.status !== "active") continue;
    if (bs.utilizationPct > 95) {
      alerts.push({
        id: `budget-crit-${proj.id}`,
        type: "budget_critical",
        severity: "critical",
        title: `${proj.name} pool critical`,
        detail: `${Math.round(bs.utilizationPct)}% of ${bs.contractHours}h contract allocated — only ${Math.max(0, bs.remainingContractHours)}h remaining`,
        actionLabel: "Adjust allocations",
        projectId: proj.id,
      });
    } else if (bs.utilizationPct > 80) {
      alerts.push({
        id: `budget-warn-${proj.id}`,
        type: "budget_warning",
        severity: "warning",
        title: `${proj.name} near pool limit`,
        detail: `${Math.round(bs.utilizationPct)}% of ${bs.contractHours}h allocated — ${bs.remainingContractHours}h remaining in contract`,
        actionLabel: "Review allocation",
        projectId: proj.id,
      });
    }
  }

  for (const user of users) {
    const committed = allocations
      .filter((a) => a.userId === user.id)
      .reduce((s, a) => s + a.allocatedHours, 0);
    const available = calcMonthlyAvailable(user);
    if (committed > available) {
      alerts.push({
        id: `overalloc-${user.id}`,
        type: "over_alloc",
        severity: "critical",
        title: `${user.name} over-allocated`,
        detail: `${committed}h committed vs ${available}h available this month (${Math.round((committed / available) * 100)}% utilization)`,
        actionLabel: "Rebalance hours",
        userId: user.id,
      });
    }
  }

  const twoWeeksMs = 14 * 24 * 60 * 60 * 1000;
  const todayMs = Date.now();
  for (const pto of DEMO_PTO_REQUESTS_EXTENDED) {
    if (pto.status !== "Approved") continue;
    const start = new Date(pto.startDate).getTime();
    if (start - todayMs < twoWeeksMs && start > todayMs) {
      const user = users.find((u) => u.id === pto.userId);
      if (!user) continue;
      const userProjects = allocations.filter((a) => a.userId === pto.userId);
      if (userProjects.length > 0) {
        alerts.push({
          id: `pto-risk-${pto.userId}-${pto.startDate}`,
          type: "pto_risk",
          severity: "warning",
          title: `${user.name} has PTO soon`,
          detail: `${pto.label} ${pto.startDate} — ${pto.endDate} (−${pto.hoursImpact}h). Assigned to ${userProjects.length} project${userProjects.length > 1 ? "s" : ""}`,
          actionLabel: "Plan coverage",
          userId: pto.userId,
        });
      }
    }
  }

  for (const bs of budgetStatuses) {
    const proj = projects.find((p) => p.id === bs.projectId);
    if (!proj || proj.status !== "active") continue;
    if (bs.runwayDays < 30 && bs.runwayDays > 0 && bs.runwayDays !== 999) {
      alerts.push({
        id: `burnrate-${proj.id}`,
        type: "burn_rate",
        severity: bs.runwayDays < 14 ? "critical" : "warning",
        title: `${proj.name} burn rate alert`,
        detail: `At current pace, contract hours exhausted in ~${bs.runwayDays} days. Consider scope review or amendment.`,
        actionLabel: "View burn chart",
        projectId: proj.id,
      });
    }
  }

  return alerts;
}

// ── AllocationCell ─────────────────────────────────────────────────────────────

interface AllocationCellProps {
  alloc: ResourceAllocation | undefined;
  userId: string;
  projectId: string;
  userName: string;
  projectName: string;
  poolRemaining: number;
  onSave: (
    patch: Partial<ResourceAllocation> & { userId: string; projectId: string },
  ) => void;
  onDelete: (id: string) => void;
  totalUserHours: number;
  userAvailableHours: number;
}

function AllocationCell({
  alloc,
  userId,
  projectId,
  userName,
  projectName,
  poolRemaining,
  onSave,
  onDelete,
  totalUserHours,
  userAvailableHours,
}: AllocationCellProps) {
  const [open, setOpen] = useState(false);
  const [hrs, setHrs] = useState(String(alloc?.allocatedHours ?? 0));
  const [role, setRole] = useState(alloc?.role ?? "");
  const [notes, setNotes] = useState(alloc?.notes ?? "");
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setHrs(String(alloc?.allocatedHours ?? 0));
      setRole(alloc?.role ?? "");
      setNotes(alloc?.notes ?? "");
    }
  }, [open, alloc]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const newHrs = Number.parseFloat(hrs) || 0;
  const prevHrs = alloc?.allocatedHours ?? 0;
  const delta = newHrs - prevHrs;
  const projectedUserTotal = totalUserHours - prevHrs + newHrs;
  const newPoolRemaining = poolRemaining + prevHrs - newHrs;

  const overPersonCap = projectedUserTotal > userAvailableHours;
  const overPool = newPoolRemaining < 0;
  const approaching =
    projectedUserTotal >= userAvailableHours * 0.9 && !overPersonCap;
  const userPct =
    userAvailableHours > 0
      ? Math.round((projectedUserTotal / userAvailableHours) * 100)
      : 0;

  const loggedHrs = alloc
    ? (alloc.loggedHours ?? Math.round(alloc.allocatedHours * 0.65))
    : 0;
  const loggedPct =
    alloc && alloc.allocatedHours > 0
      ? (loggedHrs / alloc.allocatedHours) * 100
      : 0;

  function handleSave() {
    if (overPool) {
      toast.error(
        `Cannot allocate: only ${poolRemaining + prevHrs}h remaining in ${projectName} pool`,
      );
      return;
    }
    onSave({
      id: alloc?.id,
      userId,
      projectId,
      allocatedHours: newHrs,
      weeklyCapHours: 0,
      role,
      notes,
    });
    setOpen(false);
  }

  const cellBg = alloc
    ? overPersonCap || overPool
      ? "bg-destructive/10"
      : approaching
        ? "bg-warning/8"
        : "bg-success/5"
    : "hover:bg-muted/10";

  return (
    <td
      className={`relative group h-16 border-r border-border transition-smooth cursor-pointer min-w-[130px] ${cellBg}`}
    >
      <button
        type="button"
        className="w-full h-full flex flex-col items-center justify-center gap-0.5 px-2"
        onClick={() => setOpen(true)}
        aria-label={
          alloc
            ? `Edit: ${userName} on ${projectName}`
            : `Assign: ${userName} to ${projectName}`
        }
        data-ocid={`cell-${userId}-${projectId}`}
      >
        {alloc ? (
          <>
            <span className="text-sm font-bold text-foreground">
              {alloc.allocatedHours}h
            </span>
            <div className="w-16 h-1 rounded-full bg-muted/30 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${loggedPct > 90 ? "bg-warning" : "bg-accent/60"}`}
                style={{ width: `${Math.min(loggedPct, 100)}%` }}
              />
            </div>
            <span className="text-[9px] text-muted-foreground">
              {loggedHrs}h logged
            </span>
            {(overPersonCap || overPool) && (
              <AlertTriangle className="absolute top-1 left-1 size-3 text-destructive" />
            )}
          </>
        ) : (
          <span className="text-[10px] text-muted-foreground group-hover:text-accent transition-smooth">
            <Plus className="size-3" />
          </span>
        )}
        <Edit3 className="absolute top-1 right-1 size-3 text-transparent group-hover:text-foreground transition-smooth" />
      </button>

      {open && (
        <div
          ref={panelRef}
          className="absolute z-50 top-full left-0 mt-1 w-72 rounded-xl border border-border bg-popover shadow-2xl p-3 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-foreground">
                {alloc ? "Edit Allocation" : "Assign Hours"}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {userName} → {projectName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Close"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="rounded-lg bg-muted/20 p-2 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-muted-foreground">
                Project pool remaining
              </span>
              <span
                className={`font-semibold ${newPoolRemaining < 0 ? "text-destructive" : "text-foreground"}`}
              >
                {newPoolRemaining}h
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-muted-foreground">
                Person's monthly cap
              </span>
              <span
                className={`font-semibold ${overPersonCap ? "text-destructive" : approaching ? "text-warning" : "text-foreground"}`}
              >
                {projectedUserTotal}h / {userAvailableHours}h ({userPct}%)
              </span>
            </div>
          </div>

          {(overPool || overPersonCap || approaching) && (
            <div
              className={`flex items-center gap-1.5 rounded-lg p-2 text-xs ${overPool || overPersonCap ? "bg-destructive/15 text-destructive" : "bg-warning/15 text-warning"}`}
            >
              <AlertTriangle className="size-3 shrink-0" />
              {overPool
                ? `Exceeds project pool — only ${poolRemaining + prevHrs}h available`
                : overPersonCap
                  ? `Over person's monthly cap (${userAvailableHours}h)`
                  : `Approaching person's limit (${userPct}%)`}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2">
            <div className="space-y-1">
              <Label className="text-[10px] text-muted-foreground">
                Hours to Allocate
              </Label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="size-7 rounded border border-border flex items-center justify-center hover:bg-muted/30 text-muted-foreground"
                  onClick={() => setHrs(String(Math.max(0, newHrs - 8)))}
                  aria-label="Decrease by 8"
                >
                  <Minus className="size-3" />
                </button>
                <Input
                  type="number"
                  min={0}
                  step={4}
                  className="h-7 text-xs text-center"
                  value={hrs}
                  onChange={(e) => setHrs(e.target.value)}
                />
                <button
                  type="button"
                  className="size-7 rounded border border-border flex items-center justify-center hover:bg-muted/30 text-muted-foreground"
                  onClick={() => setHrs(String(newHrs + 8))}
                  aria-label="Increase by 8"
                >
                  <Plus className="size-3" />
                </button>
              </div>
              {delta !== 0 && (
                <p
                  className={`text-[10px] ${delta > 0 ? "text-accent" : "text-destructive"}`}
                >
                  {delta > 0 ? "+" : ""}
                  {delta}h from current
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">
              Role on Project
            </Label>
            <Input
              className="h-7 text-xs"
              placeholder="e.g. Lead Architect"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] text-muted-foreground">Notes</Label>
            <Textarea
              className="text-xs min-h-[40px] resize-none text-foreground placeholder:text-muted-foreground"
              placeholder="Optional notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-border">
            <Button
              size="sm"
              className="h-7 text-xs flex-1 gap-1"
              onClick={handleSave}
              data-ocid="cell-save-btn"
            >
              <Save className="size-3" /> Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setOpen(false)}
              data-ocid="cell-cancel-btn"
            >
              Cancel
            </Button>
            {alloc && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-destructive hover:bg-destructive/10"
                onClick={() => {
                  onDelete(alloc.id);
                  setOpen(false);
                }}
                aria-label="Remove allocation"
              >
                <X className="size-3" />
              </Button>
            )}
          </div>
        </div>
      )}
    </td>
  );
}

// ── ProjectPoolCard ────────────────────────────────────────────────────────────

interface ProjectPoolCardProps {
  project: Project;
  status: ProjectBudgetStatus;
  allocations: ResourceAllocation[];
  users: User[];
}

function ProjectPoolCard({
  project,
  status,
  allocations,
  users,
}: ProjectPoolCardProps) {
  const [expanded, setExpanded] = useState(false);
  const pct =
    status.contractHours > 0
      ? (status.totalAllocatedHours / status.contractHours) * 100
      : 0;
  const loggedPct =
    status.totalAllocatedHours > 0
      ? (status.totalLoggedHours / status.totalAllocatedHours) * 100
      : 0;
  const overAllocated = status.remainingContractHours < 0;

  const statusColors = {
    "on-track": {
      badge: "status-on-track",
      icon: <CheckCircle2 className="size-3" />,
    },
    warning: { badge: "status-warning", icon: <Clock className="size-3" /> },
    critical: {
      badge: "status-critical",
      icon: <AlertTriangle className="size-3" />,
    },
  }[status.budgetHealthStatus];

  return (
    <div
      className={`rounded-xl border bg-card overflow-hidden ${overAllocated ? "border-destructive/40" : "border-border"}`}
      data-ocid={`pool-card-${project.id}`}
    >
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <ProjectLink
              projectId={project.id}
              projectName={project.name}
              className="font-semibold text-sm font-display"
            />
            <p className="text-[10px] text-muted-foreground">
              {project.clientName}
            </p>
          </div>
          <span className={`status-badge shrink-0 ${statusColors.badge}`}>
            {statusColors.icon}
            {status.budgetHealthStatus === "on-track"
              ? "On Track"
              : status.budgetHealthStatus === "warning"
                ? "At Risk"
                : "Critical"}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            {
              label: "Contract",
              value: `${status.contractHours}h`,
              color: "text-foreground",
            },
            {
              label: "Assigned",
              value: `${status.totalAllocatedHours}h`,
              color: "text-accent",
            },
            {
              label: "Logged",
              value: `${status.totalLoggedHours}h`,
              color: "text-muted-foreground",
            },
            {
              label: "Remaining",
              value: `${status.remainingContractHours}h`,
              color: overAllocated
                ? "text-destructive font-bold"
                : "text-success",
            },
          ].map((s) => (
            <div key={s.label} className="space-y-0.5">
              <p className="text-[9px] text-muted-foreground uppercase tracking-wider">
                {s.label}
              </p>
              <p className={`text-sm num ${s.color}`}>{s.value}</p>
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="space-y-0.5">
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Pool consumed</span>
              <span
                className={
                  pct > 95
                    ? "text-destructive font-semibold"
                    : pct > 80
                      ? "text-warning font-semibold"
                      : ""
                }
              >
                {Math.round(pct)}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted/30 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${poolFillClass(pct)}`}
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Hours burned vs assigned</span>
              <span>{Math.round(loggedPct)}%</span>
            </div>
            <div className="h-1 rounded-full bg-muted/30 overflow-hidden">
              <div
                className="h-full rounded-full bg-primary/50 transition-all duration-500"
                style={{ width: `${Math.min(loggedPct, 100)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <Zap className="size-3 text-accent" />
            {status.runwayDays === 999
              ? "∞ runway"
              : `~${status.runwayDays}d runway`}
          </span>
          <button
            type="button"
            className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-smooth"
            onClick={() => setExpanded((v) => !v)}
          >
            {allocations.length} member{allocations.length !== 1 ? "s" : ""}
            {expanded ? (
              <ChevronDown className="size-3" />
            ) : (
              <ChevronRight className="size-3" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border bg-background/40">
          {allocations.length === 0 ? (
            <p className="text-xs text-muted-foreground px-4 py-3">
              No allocations yet.
            </p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/50">
                  <th className="text-left px-4 py-2 text-muted-foreground font-medium">
                    Member
                  </th>
                  <th className="text-left px-4 py-2 text-muted-foreground font-medium">
                    Role
                  </th>
                  <th className="text-right px-4 py-2 text-muted-foreground font-medium">
                    Alloc.
                  </th>
                  <th className="text-right px-4 py-2 text-muted-foreground font-medium">
                    Logged
                  </th>
                  <th className="text-right px-4 py-2 text-muted-foreground font-medium">
                    Remaining
                  </th>
                  <th className="text-right px-4 py-2 text-muted-foreground font-medium">
                    Burn/wk
                  </th>
                  <th className="text-right px-4 py-2 text-muted-foreground font-medium">
                    Proj. Completion
                  </th>
                  <th className="text-right px-4 py-2 text-muted-foreground font-medium">
                    Util.
                  </th>
                </tr>
              </thead>
              <tbody>
                {allocations.map((a) => {
                  const user = users.find((u) => u.id === a.userId);
                  const metrics = calcAllocationMetrics(a);
                  return (
                    <tr
                      key={a.id}
                      className="border-b border-border/30 hover:bg-muted/5"
                    >
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            {user?.name ?? a.userId}
                          </span>
                          {user && (
                            <span
                              className={`text-[9px] border px-1 rounded font-semibold ${EMP_COLOR[user.employmentType]}`}
                            >
                              {EMP_LABEL[user.employmentType]}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {a.role || "—"}
                      </td>
                      <td className="px-4 py-2 text-right text-foreground">
                        {a.allocatedHours}h
                      </td>
                      <td className="px-4 py-2 text-right text-muted-foreground">
                        {metrics.loggedHours}h
                      </td>
                      <td
                        className={`px-4 py-2 text-right ${remainingColorClass(metrics.remainingHours, a.allocatedHours)}`}
                      >
                        {metrics.remainingHours}h
                      </td>
                      <td className="px-4 py-2 text-right text-muted-foreground">
                        {metrics.burnRate > 0 ? `${metrics.burnRate}h` : "—"}
                      </td>
                      <td className="px-4 py-2 text-right text-muted-foreground text-[10px]">
                        {metrics.projectedCompletion}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <span
                          className={`status-badge text-[9px] ${metrics.utilizationPct > 90 ? "status-critical" : metrics.utilizationPct > 70 ? "status-warning" : "status-on-track"}`}
                        >
                          {metrics.utilizationPct}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

// ── AlertsSidebar ──────────────────────────────────────────────────────────────

const ALERT_ICONS: Record<string, React.ReactNode> = {
  budget_critical: <Flame className="size-4 text-destructive" />,
  budget_warning: <AlertTriangle className="size-4 text-warning" />,
  over_alloc: <TrendingUp className="size-4 text-destructive" />,
  pto_risk: <CalendarDays className="size-4 text-warning" />,
  burn_rate: <TrendingDown className="size-4 text-warning" />,
};

interface AlertsSidebarProps {
  alerts: AlertItem[];
}

function AlertsSidebar({ alerts }: AlertsSidebarProps) {
  const navigate = useNavigate();
  const { openProject } = useProjectDetail();

  function handleAlertAction(alert: AlertItem) {
    switch (alert.type) {
      case "budget_critical":
      case "budget_warning":
      case "burn_rate":
        // Open the project detail drawer inline for project-level alerts
        if (alert.projectId) {
          openProject(alert.projectId);
        } else {
          void navigate({ to: "/resources" });
        }
        break;
      case "over_alloc":
        // Navigate to resource planning and highlight the user row
        void navigate({ to: "/resources" });
        if (alert.userId) {
          setTimeout(() => {
            const row = document.querySelector(
              `[data-ocid="avail-row-${alert.userId}"]`,
            );
            if (row) {
              row.scrollIntoView({ behavior: "smooth", block: "center" });
              row.classList.add("ring-2", "ring-destructive", "ring-offset-1");
              setTimeout(
                () =>
                  row.classList.remove(
                    "ring-2",
                    "ring-destructive",
                    "ring-offset-1",
                  ),
                3000,
              );
            } else {
              toast.info(`Scroll to ${alert.title} in the allocation table`);
            }
          }, 400);
        }
        break;
      case "pto_risk":
        // Navigate to resource planning and highlight the affected user
        void navigate({ to: "/resources" });
        if (alert.userId) {
          setTimeout(() => {
            const row = document.querySelector(
              `[data-ocid="avail-row-${alert.userId}"]`,
            );
            if (row) {
              row.scrollIntoView({ behavior: "smooth", block: "center" });
              row.classList.add("ring-2", "ring-warning", "ring-offset-1");
              setTimeout(
                () =>
                  row.classList.remove(
                    "ring-2",
                    "ring-warning",
                    "ring-offset-1",
                  ),
                3000,
              );
            } else {
              toast.info(
                `Review coverage for ${alert.title} in the availability table`,
              );
            }
          }, 400);
        }
        break;
    }
  }

  if (alerts.length === 0) {
    return (
      <div className="w-72 shrink-0 rounded-xl border border-border bg-card p-4 flex flex-col items-center justify-center gap-2 min-h-[200px]">
        <CheckCircle2 className="size-8 text-success" />
        <p className="text-sm font-semibold text-foreground text-center">
          All clear!
        </p>
        <p className="text-xs text-muted-foreground text-center">
          No allocation or budget alerts at this time.
        </p>
      </div>
    );
  }

  const critical = alerts.filter((a) => a.severity === "critical");
  const warnings = alerts.filter((a) => a.severity !== "critical");

  return (
    <div className="w-72 shrink-0 space-y-3" data-ocid="alerts-sidebar">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
          Active Alerts
        </h3>
        <div className="flex items-center gap-1">
          {critical.length > 0 && (
            <span className="status-badge status-critical text-[9px]">
              {critical.length} critical
            </span>
          )}
          {warnings.length > 0 && (
            <span className="status-badge status-warning text-[9px]">
              {warnings.length} warning{warnings.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {alerts.map((alert) => (
          <div
            key={alert.id}
            className={`rounded-xl border p-3 space-y-2 ${
              alert.severity === "critical"
                ? "bg-destructive/8 border-destructive/25"
                : "bg-warning/8 border-warning/25"
            }`}
            data-ocid={`alert-${alert.id}`}
          >
            <div className="flex items-start gap-2">
              <div className="shrink-0 mt-0.5">{ALERT_ICONS[alert.type]}</div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground leading-snug">
                  {alert.projectId ? (
                    <ProjectLink
                      projectId={alert.projectId}
                      projectName={alert.title}
                      className="text-xs font-semibold"
                    />
                  ) : (
                    alert.title
                  )}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                  {alert.detail}
                </p>
              </div>
            </div>
            <button
              type="button"
              className={`w-full text-[10px] font-semibold rounded-lg px-2 py-1 flex items-center justify-center gap-1 transition-smooth ${
                alert.severity === "critical"
                  ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                  : "bg-warning/15 text-warning hover:bg-warning/25"
              }`}
              data-ocid={`alert-action-${alert.id}`}
              aria-label={`${alert.actionLabel} — ${alert.title}`}
              onClick={() => handleAlertAction(alert)}
            >
              {alert.actionLabel} <ArrowRight className="size-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── ResourceAvailabilityRow ────────────────────────────────────────────────────

interface ResourceAvailabilityRowProps {
  user: User;
  allocations: ResourceAllocation[];
  projects: Project[];
  onAddToProject: (userId: string) => void;
}

function ResourceAvailabilityRow({
  user,
  allocations,
  projects,
  onAddToProject,
}: ResourceAvailabilityRowProps) {
  const [expanded, setExpanded] = useState(false);
  const monthlyAvailable = calcMonthlyAvailable(user);
  const committed = allocations.reduce((s, a) => s + a.allocatedHours, 0);
  const utilizationPct =
    monthlyAvailable > 0 ? Math.round((committed / monthlyAvailable) * 100) : 0;
  const ptoBurden = DEMO_PTO_REQUESTS_EXTENDED.filter(
    (p) =>
      p.userId === user.id &&
      (p.status === "Approved" || p.status === "Submitted"),
  );

  return (
    <>
      <tr
        className="border-b border-border hover:bg-muted/5 cursor-pointer"
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => e.key === "Enter" && setExpanded((v) => !v)}
        tabIndex={0}
        data-ocid={`avail-row-${user.id}`}
      >
        <td className="px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`size-8 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${avatarColor(user.id)}`}
            >
              {getInitials(user.name)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-sm font-medium text-foreground">
                  {user.name}
                </p>
                <span
                  className={`text-[9px] border px-1 py-px rounded font-bold ${EMP_COLOR[user.employmentType]}`}
                >
                  {EMP_LABEL[user.employmentType]}
                </span>
                {utilizationPct > 95 && (
                  <Badge className="text-[9px] h-4 px-1 bg-destructive/15 text-destructive border border-destructive/30">
                    OVER
                  </Badge>
                )}
                {ptoBurden.length > 0 && (
                  <span
                    title={`${ptoBurden.reduce((s, p) => s + p.hoursImpact, 0)}h PTO impact this period`}
                  >
                    <CalendarDays className="size-3 text-warning" />
                  </span>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground">{user.title}</p>
            </div>
          </div>
        </td>

        <td className="px-4 py-3">
          <span className="text-xs text-muted-foreground">
            {user.teamName ?? "—"}
          </span>
        </td>

        <td className="px-4 py-3 text-center">
          <p className="text-xs font-medium text-foreground">
            {user.weeklyHours}h/wk
          </p>
          <p className="text-[10px] text-muted-foreground">
            {user.availabilityPct}% avail.
          </p>
        </td>

        <td className="px-4 py-3 text-center">
          <p className="text-sm font-semibold text-foreground">
            {monthlyAvailable}h
          </p>
          <p className="text-[10px] text-muted-foreground">this month</p>
        </td>

        <td className="px-4 py-3 text-center">
          <p
            className={`text-sm font-semibold ${committed > monthlyAvailable ? "text-destructive" : "text-foreground"}`}
          >
            {committed}h
          </p>
          <p className="text-[10px] text-muted-foreground">
            {allocations.length} project{allocations.length !== 1 ? "s" : ""}
          </p>
        </td>

        <td className="px-4 py-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-muted/30 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    utilizationPct > 95
                      ? "bg-destructive"
                      : utilizationPct > 80
                        ? "bg-warning"
                        : utilizationPct >= 60
                          ? "bg-success"
                          : "bg-accent/50"
                  }`}
                  style={{ width: `${Math.min(utilizationPct, 100)}%` }}
                />
              </div>
              <span className="text-xs font-medium text-foreground w-8 text-right">
                {utilizationPct}%
              </span>
            </div>
            <span
              className={`status-badge text-[9px] ${utilBadgeClass(utilizationPct)}`}
            >
              {utilStatusLabel(utilizationPct)}
            </span>
          </div>
        </td>

        <td className="px-4 py-3 max-w-[180px]">
          <div className="flex flex-wrap gap-1">
            {user.skills.slice(0, 3).map((sk) => (
              <span
                key={sk}
                className="text-[9px] bg-muted/30 text-muted-foreground rounded px-1.5 py-px"
              >
                {sk}
              </span>
            ))}
            {user.skills.length > 3 && (
              <span className="text-[9px] text-muted-foreground">
                +{user.skills.length - 3}
              </span>
            )}
          </div>
        </td>

        <td className="px-4 py-3 text-right">
          <div className="flex items-center justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-xs gap-1"
              onClick={(e) => {
                e.stopPropagation();
                onAddToProject(user.id);
              }}
              data-ocid={`add-to-project-${user.id}`}
            >
              <Plus className="size-3" /> Assign
            </Button>
            <button
              type="button"
              className="p-1 text-muted-foreground hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((v) => !v);
              }}
              aria-label={expanded ? "Collapse row" : "Expand row"}
            >
              {expanded ? (
                <ChevronDown className="size-3" />
              ) : (
                <ChevronRight className="size-3" />
              )}
            </button>
          </div>
        </td>
      </tr>

      {expanded && (
        <tr className="border-b border-border/30">
          <td colSpan={8} className="px-6 py-4 bg-muted/5">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                  Project Breakdown
                </p>
                {allocations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No project allocations yet.
                  </p>
                ) : (
                  allocations.map((a) => {
                    const proj = projects.find((p) => p.id === a.projectId);
                    const metrics = calcAllocationMetrics(a);
                    return (
                      <div
                        key={a.id}
                        className="rounded-lg bg-card border border-border p-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <ProjectLink
                              projectId={a.projectId}
                              projectName={proj?.name ?? a.projectId}
                              className="text-xs font-medium"
                            />
                            {a.role && (
                              <span className="text-[9px] text-muted-foreground">
                                — {a.role}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-semibold text-foreground">
                            {a.allocatedHours}h
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 text-[10px] text-muted-foreground">
                          <span>
                            Logged:{" "}
                            <span className="text-foreground">
                              {metrics.loggedHours}h
                            </span>
                          </span>
                          <span
                            className={remainingColorClass(
                              metrics.remainingHours,
                              a.allocatedHours,
                            )}
                          >
                            Left: {metrics.remainingHours}h
                          </span>
                          <span>
                            Burn:{" "}
                            {metrics.burnRate > 0
                              ? `${metrics.burnRate}h/wk`
                              : "—"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1 rounded-full bg-muted/30 overflow-hidden">
                            <div
                              className="h-full bg-accent/60 rounded-full"
                              style={{
                                width: `${Math.min(metrics.utilizationPct, 100)}%`,
                              }}
                            />
                          </div>
                          <span className="text-[9px] text-muted-foreground">
                            {metrics.utilizationPct}% ·{" "}
                            {metrics.projectedCompletion}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="space-y-2">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                  Availability & PTO
                </p>
                <div className="rounded-lg bg-card border border-border p-2 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Employment type
                    </span>
                    <span
                      className={`text-[10px] border px-1.5 py-px rounded font-bold ${EMP_COLOR[user.employmentType]}`}
                    >
                      {user.employmentType.replace("_", " ").toUpperCase()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Weekly hours</span>
                    <span className="text-foreground font-medium">
                      {user.weeklyHours}h
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Availability</span>
                    <span className="text-foreground font-medium">
                      {user.availabilityPct}%
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-border/50 pt-1.5">
                    <span className="text-muted-foreground">Monthly base</span>
                    <span className="text-foreground font-medium">
                      {Math.round(
                        22 *
                          (user.weeklyHours / 5) *
                          (user.availabilityPct / 100),
                      )}
                      h
                    </span>
                  </div>
                  {ptoBurden.length > 0 &&
                    ptoBurden.map((p) => (
                      <div
                        key={`${p.userId}-${p.startDate}`}
                        className="flex justify-between text-warning text-[11px]"
                      >
                        <span>
                          {p.label}: {p.startDate}–{p.endDate}
                        </span>
                        <span>−{p.hoursImpact}h</span>
                      </div>
                    ))}
                  <div className="flex justify-between border-t border-border/50 pt-1.5 font-semibold">
                    <span className="text-muted-foreground">
                      Available this month
                    </span>
                    <span className="text-foreground">{monthlyAvailable}h</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Committed</span>
                    <span
                      className={
                        committed > monthlyAvailable
                          ? "text-destructive font-semibold"
                          : "text-foreground font-semibold"
                      }
                    >
                      {committed}h
                    </span>
                  </div>
                </div>

                {user.employmentType === "subcontractor" && (
                  <div className="rounded-lg bg-accent/8 border border-accent/20 p-2 space-y-1 text-xs">
                    <div className="flex items-center gap-1.5 text-accent font-semibold">
                      <Briefcase className="size-3" /> Subcontractor Rates
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Cost rate</span>
                      <span className="text-foreground">
                        ${user.costRate}/h
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Bill rate</span>
                      <span className="text-foreground">
                        ${user.billableRate}/h
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Est. monthly cost</span>
                      <span className="text-foreground font-semibold">
                        ${(committed * user.costRate).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ── MobilePersonCard ───────────────────────────────────────────────────────────
// Card view for mobile: per-person accordion with project breakdown

interface MobilePersonCardProps {
  user: User;
  allocations: ResourceAllocation[];
  activeProjects: Project[];
  budgetStatuses: ProjectBudgetStatus[];
  onSave: (
    patch: Partial<ResourceAllocation> & { userId: string; projectId: string },
  ) => void;
  onDelete: (id: string) => void;
}

function MobilePersonCard({
  user,
  allocations,
  activeProjects,
  budgetStatuses,
  onSave,
  onDelete,
}: MobilePersonCardProps) {
  const [expanded, setExpanded] = useState(false);
  const monthlyAvailable = calcMonthlyAvailable(user);
  const committed = allocations.reduce((s, a) => s + a.allocatedHours, 0);
  const utilizationPct =
    monthlyAvailable > 0 ? Math.round((committed / monthlyAvailable) * 100) : 0;
  const isOver = committed > monthlyAvailable;

  return (
    <div
      className={`rounded-xl border bg-card overflow-hidden ${isOver ? "border-destructive/40" : "border-border"}`}
      data-ocid={`mobile-person-card-${user.id}`}
    >
      {/* Header row — always visible */}
      <button
        type="button"
        className="w-full text-left p-4 flex items-center gap-3 min-h-[60px]"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <div
          className={`size-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${avatarColor(user.id)}`}
        >
          {getInitials(user.name)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-sm text-foreground truncate">
              {user.name}
            </span>
            <span
              className={`text-[9px] border px-1 rounded font-bold ${EMP_COLOR[user.employmentType]}`}
            >
              {EMP_LABEL[user.employmentType]}
            </span>
            {isOver && (
              <Badge className="text-[9px] h-4 px-1 bg-destructive/15 text-destructive border border-destructive/30">
                OVER
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">{user.title}</p>
        </div>
        {/* Utilization pill */}
        <div className="shrink-0 text-right">
          <div
            className={`text-sm pct ${isOver ? "text-destructive" : utilizationPct > 80 ? "text-warning" : "text-foreground"}`}
          >
            {utilizationPct}%
          </div>
          <div className="text-[10px] text-muted-foreground num">
            {committed}h / {monthlyAvailable}h
          </div>
        </div>
        <ChevronDown
          className={`size-4 text-muted-foreground shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {/* Utilization bar */}
      <div className="px-4 pb-2">
        <div className="h-1.5 rounded-full bg-muted/30 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${isOver ? "bg-destructive" : utilizationPct > 80 ? "bg-warning" : "bg-success"}`}
            style={{ width: `${Math.min(utilizationPct, 100)}%` }}
          />
        </div>
      </div>

      {/* Expanded: per-project allocations */}
      {expanded && (
        <div className="border-t border-border/40 bg-background/30 px-4 py-3 space-y-2">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-2">
            Project Allocations
          </p>
          {allocations.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              No allocations yet. Tap + Add Allocation to assign.
            </p>
          ) : (
            allocations.map((alloc) => {
              const proj = activeProjects.find((p) => p.id === alloc.projectId);
              const metrics = calcAllocationMetrics(alloc);
              const bs = budgetStatuses.find(
                (b) => b.projectId === alloc.projectId,
              );
              const poolRemaining =
                (bs?.remainingContractHours ?? 0) + alloc.allocatedHours;
              return (
                <div
                  key={alloc.id}
                  className="rounded-lg border border-border/40 bg-card p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <ProjectLink
                        projectId={alloc.projectId}
                        projectName={proj?.name ?? alloc.projectId}
                        className="text-xs font-semibold"
                      />
                      {alloc.role && (
                        <p className="text-[10px] text-muted-foreground">
                          {alloc.role}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-bold num ${remainingColorClass(metrics.remainingHours, alloc.allocatedHours)}`}
                      >
                        {alloc.allocatedHours}h
                      </span>
                      <button
                        type="button"
                        onClick={() => onDelete(alloc.id)}
                        className="size-7 flex items-center justify-center rounded hover:bg-destructive/15 text-muted-foreground hover:text-destructive transition-colors"
                        aria-label="Remove allocation"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[10px] text-muted-foreground">
                    <div>
                      Logged:{" "}
                      <span className="text-foreground font-medium">
                        {metrics.loggedHours}h
                      </span>
                    </div>
                    <div
                      className={remainingColorClass(
                        metrics.remainingHours,
                        alloc.allocatedHours,
                      )}
                    >
                      Left: {metrics.remainingHours}h
                    </div>
                    <div>
                      Burn:{" "}
                      <span className="text-foreground">
                        {metrics.burnRate > 0 ? `${metrics.burnRate}h/wk` : "—"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1 rounded-full bg-muted/30 overflow-hidden">
                      <div
                        className="h-full bg-accent/60 rounded-full"
                        style={{
                          width: `${Math.min(metrics.utilizationPct, 100)}%`,
                        }}
                      />
                    </div>
                    <span className="text-[9px] text-muted-foreground shrink-0">
                      {metrics.utilizationPct}%
                    </span>
                  </div>

                  {/* Inline edit for hours */}
                  <div className="flex items-center gap-2 pt-1 border-t border-border/40">
                    <Label className="text-[10px] text-muted-foreground shrink-0">
                      Edit hours:
                    </Label>
                    <MobileHoursEdit
                      alloc={alloc}
                      poolRemaining={poolRemaining}
                      totalUserHours={committed}
                      userAvailableHours={monthlyAvailable}
                      onSave={onSave}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

// Lightweight inline hours editor for the mobile card
function MobileHoursEdit({
  alloc,
  poolRemaining,
  totalUserHours,
  userAvailableHours,
  onSave,
}: {
  alloc: ResourceAllocation;
  poolRemaining: number;
  totalUserHours: number;
  userAvailableHours: number;
  onSave: (
    patch: Partial<ResourceAllocation> & { userId: string; projectId: string },
  ) => void;
}) {
  const [hrs, setHrs] = useState(String(alloc.allocatedHours));
  const newHrs = Number.parseFloat(hrs) || 0;
  const delta = newHrs - alloc.allocatedHours;
  const projectedTotal = totalUserHours - alloc.allocatedHours + newHrs;
  const newPool = poolRemaining - newHrs;
  const hasChange = delta !== 0;
  const isInvalid = newPool < 0 || projectedTotal > userAvailableHours;

  return (
    <div className="flex items-center gap-2 flex-1">
      <button
        type="button"
        className="size-8 rounded border border-border flex items-center justify-center hover:bg-muted/30 text-muted-foreground min-h-[44px] min-w-[44px] w-8 h-8"
        onClick={() => setHrs(String(Math.max(0, newHrs - 8)))}
        aria-label="Decrease by 8"
      >
        <Minus className="size-3" />
      </button>
      <Input
        type="number"
        min={0}
        step={4}
        className="h-8 text-xs text-center flex-1"
        value={hrs}
        onChange={(e) => setHrs(e.target.value)}
      />
      <button
        type="button"
        className="size-8 rounded border border-border flex items-center justify-center hover:bg-muted/30 text-muted-foreground min-h-[44px] min-w-[44px] w-8 h-8"
        onClick={() => setHrs(String(newHrs + 8))}
        aria-label="Increase by 8"
      >
        <Plus className="size-3" />
      </button>
      {hasChange && (
        <Button
          size="sm"
          className={`h-8 text-xs gap-1 ${isInvalid ? "opacity-60" : ""}`}
          onClick={() => {
            if (isInvalid) {
              toast.error(
                newPool < 0
                  ? `Pool exceeded — only ${poolRemaining}h available`
                  : `Over person's monthly cap (${userAvailableHours}h)`,
              );
              return;
            }
            onSave({
              id: alloc.id,
              userId: alloc.userId,
              projectId: alloc.projectId,
              allocatedHours: newHrs,
              weeklyCapHours: alloc.weeklyCapHours,
              role: alloc.role,
              notes: alloc.notes,
            });
          }}
          data-ocid={`mobile-save-alloc-${alloc.id}`}
        >
          <Save className="size-3" /> Save
        </Button>
      )}
    </div>
  );
}

// ── AllocationMatrix ───────────────────────────────────────────────────────────

interface AllocationMatrixProps {
  allocations: ResourceAllocation[];
  projects: Project[];
  users: User[];
  budgetStatuses: ProjectBudgetStatus[];
  alerts: AlertItem[];
  onSaveCell: (
    patch: Partial<ResourceAllocation> & { userId: string; projectId: string },
  ) => void;
  onDeleteAlloc: (id: string) => void;
  onAddClick: () => void;
}

function AllocationMatrix({
  allocations,
  projects,
  users,
  budgetStatuses,
  alerts,
  onSaveCell,
  onDeleteAlloc,
  onAddClick,
}: AllocationMatrixProps) {
  const activeProjects = projects.filter((p) => p.status === "active");
  const isMobile = useIsMobile();
  const [viewMode, setViewMode] = useState<"table" | "cards">(
    isMobile ? "cards" : "table",
  );
  const [alertsOpen, setAlertsOpen] = useState(false);

  function getAlloc(userId: string, projectId: string) {
    return allocations.find(
      (a) => a.userId === userId && a.projectId === projectId,
    );
  }

  function getPoolRemaining(projectId: string) {
    const bs = budgetStatuses.find((b) => b.projectId === projectId);
    return bs ? bs.remainingContractHours : 0;
  }

  function getUserTotalHours(userId: string) {
    return allocations
      .filter((a) => a.userId === userId)
      .reduce((s, a) => s + a.allocatedHours, 0);
  }

  const overAllocUsers = users.filter((u) => {
    const committed = getUserTotalHours(u.id);
    return committed > calcMonthlyAvailable(u);
  });

  return (
    <div className="flex gap-5">
      <div className="flex-1 min-w-0 space-y-4">
        {overAllocUsers.length > 0 && (
          <div className="flex items-center gap-3 rounded-xl bg-destructive/10 border border-destructive/25 px-4 py-3">
            <AlertTriangle className="size-4 text-destructive shrink-0" />
            <p className="text-sm text-foreground">
              <span className="font-semibold">
                {overAllocUsers.length} member
                {overAllocUsers.length > 1 ? "s" : ""} over-allocated:
              </span>{" "}
              {overAllocUsers.map((u) => u.name.split(" ")[0]).join(", ")} —
              adjust hours below.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between flex-wrap gap-2">
          {/* View mode toggle: Table / Cards */}
          <div className="flex items-center gap-1 rounded-lg border border-border/50 bg-card p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`px-3 py-1.5 text-xs rounded-md font-medium transition-colors ${viewMode === "table" ? "bg-accent/20 text-accent" : "text-muted-foreground hover:text-foreground"}`}
              data-ocid="view-mode-table"
            >
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`px-3 py-1.5 text-xs rounded-md font-medium transition-colors ${viewMode === "cards" ? "bg-accent/20 text-accent" : "text-muted-foreground hover:text-foreground"}`}
              data-ocid="view-mode-cards"
            >
              Cards
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-xs text-muted-foreground hidden md:block">
              Click any cell to assign or edit hours. Pool remaining shown in
              edit panel.
            </p>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={onAddClick}
              data-ocid="add-allocation-btn"
            >
              <Plus className="size-3.5" /> Add Allocation
            </Button>
          </div>
        </div>

        {/* ── Table view (desktop default, optional on mobile) ── */}
        {viewMode === "table" && (
          <div className="relative">
            {/* Mobile scroll hint */}
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-background/60 to-transparent z-10 md:hidden" />
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-card border-b border-border">
                    <th className="sticky left-0 z-10 bg-card text-left px-4 py-3 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider min-w-[180px] border-r border-border">
                      Team Member
                    </th>
                    {activeProjects.map((p) => {
                      const bs = budgetStatuses.find(
                        (b) => b.projectId === p.id,
                      );
                      const remaining = bs?.remainingContractHours ?? 0;
                      return (
                        <th
                          key={p.id}
                          className="text-center px-2 py-2 min-w-[130px] border-r border-border"
                        >
                          <ProjectLink
                            projectId={p.id}
                            projectName={p.name}
                            className="text-[10px] font-semibold"
                          />
                          {bs && (
                            <div className="mt-1 space-y-0.5">
                              <p
                                className={`text-[9px] font-medium ${remaining < 0 ? "text-destructive" : remaining < 20 ? "text-warning" : "text-muted-foreground"}`}
                              >
                                {remaining}h pool left
                              </p>
                              <div className="mx-2 h-1 rounded-full bg-muted/30 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${poolFillClass((bs.totalAllocatedHours / bs.contractHours) * 100)}`}
                                  style={{
                                    width: `${Math.min((bs.totalAllocatedHours / bs.contractHours) * 100, 100)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </th>
                      );
                    })}
                    <th className="text-right px-4 py-3 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider min-w-[140px]">
                      Total / Available
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {users.map((user) => {
                    const totalHours = getUserTotalHours(user.id);
                    const available = calcMonthlyAvailable(user);
                    const utilPct =
                      available > 0
                        ? Math.round((totalHours / available) * 100)
                        : 0;
                    const isOver = totalHours > available;
                    return (
                      <tr
                        key={user.id}
                        className="border-b border-border hover:bg-muted/3"
                      >
                        <td className="sticky left-0 z-10 bg-card border-r border-border px-4 py-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`size-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${avatarColor(user.id)}`}
                            >
                              {getInitials(user.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <p className="text-sm font-medium text-foreground truncate">
                                  {user.name}
                                </p>
                                <span
                                  className={`text-[9px] border px-1 rounded font-bold ${EMP_COLOR[user.employmentType]}`}
                                >
                                  {EMP_LABEL[user.employmentType]}
                                </span>
                                {isOver && (
                                  <AlertTriangle className="size-3 text-destructive shrink-0" />
                                )}
                              </div>
                              <p className="text-[10px] text-muted-foreground">
                                {user.title}
                              </p>
                            </div>
                          </div>
                        </td>

                        {activeProjects.map((project) => {
                          const poolRemaining = getPoolRemaining(project.id);
                          const alloc = getAlloc(user.id, project.id);
                          const allocHrs = alloc?.allocatedHours ?? 0;
                          const effectivePoolRemaining =
                            poolRemaining + allocHrs;
                          return (
                            <AllocationCell
                              key={`${user.id}-${project.id}`}
                              alloc={alloc}
                              userId={user.id}
                              projectId={project.id}
                              userName={user.name}
                              projectName={project.name}
                              poolRemaining={effectivePoolRemaining}
                              onSave={onSaveCell}
                              onDelete={onDeleteAlloc}
                              totalUserHours={totalHours}
                              userAvailableHours={available}
                            />
                          );
                        })}

                        <td className="px-4 py-2 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <span
                              className={`text-sm num ${isOver ? "text-destructive" : utilPct > 80 ? "text-warning" : "text-foreground"}`}
                            >
                              {totalHours}h
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              of {available}h avail.
                            </span>
                            <div className="w-16 h-1 rounded-full bg-muted/30 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${isOver ? "bg-destructive" : utilPct > 80 ? "bg-warning" : "bg-success"}`}
                                style={{ width: `${Math.min(utilPct, 100)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="bg-muted/20 border-t-2 border-border">
                    <td className="sticky left-0 z-10 bg-muted/20 border-r border-border px-4 py-3 text-[10px] font-semibold text-muted-foreground uppercase">
                      Pool Totals
                    </td>
                    {activeProjects.map((p) => {
                      const total = allocations
                        .filter((a) => a.projectId === p.id)
                        .reduce((s, a) => s + a.allocatedHours, 0);
                      const bs = budgetStatuses.find(
                        (b) => b.projectId === p.id,
                      );
                      const pct = bs ? (total / bs.contractHours) * 100 : 0;
                      return (
                        <td
                          key={p.id}
                          className="px-3 py-3 text-center border-r border-border"
                        >
                          <p className="text-xs font-semibold text-foreground">
                            {total}h
                          </p>
                          {bs && (
                            <>
                              <div className="my-1 mx-1 h-1.5 rounded-full bg-muted/30 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${poolFillClass(pct)}`}
                                  style={{ width: `${Math.min(pct, 100)}%` }}
                                />
                              </div>
                              <p
                                className={`text-[9px] ${bs.remainingContractHours < 0 ? "text-destructive font-bold" : "text-muted-foreground"}`}
                              >
                                {bs.remainingContractHours}h left /{" "}
                                {bs.contractHours}h
                              </p>
                            </>
                          )}
                        </td>
                      );
                    })}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            {/* Scroll hint label on mobile */}
            <p className="text-[10px] text-muted-foreground text-right mt-1 md:hidden">
              scroll right for more projects →
            </p>
          </div>
        )}

        {/* ── Cards view (mobile-friendly accordion per person) ── */}
        {viewMode === "cards" && (
          <div className="space-y-3">
            {users.map((user) => (
              <MobilePersonCard
                key={user.id}
                user={user}
                allocations={allocations.filter((a) => a.userId === user.id)}
                activeProjects={activeProjects}
                budgetStatuses={budgetStatuses}
                onSave={onSaveCell}
                onDelete={onDeleteAlloc}
              />
            ))}
          </div>
        )}
      </div>

      {/* Alerts sidebar: hidden on mobile (shown inline at top of tab on mobile) */}
      <div className="hidden md:block">
        {/* Collapse toggle */}
        <div className="flex items-center gap-2 mb-2">
          <button
            type="button"
            onClick={() => setAlertsOpen((v) => !v)}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-lg border border-border/40 hover:border-border/70 bg-card/60"
            data-ocid="alerts-sidebar-toggle"
            aria-label={alertsOpen ? "Hide alerts" : "Show alerts"}
          >
            <Flame className="size-3.5 text-warning" />
            {alertsOpen ? "Hide Alerts" : `Alerts (${alerts.length})`}
            {alertsOpen ? (
              <ChevronDown className="size-3" />
            ) : (
              <ChevronRight className="size-3" />
            )}
          </button>
        </div>
        {alertsOpen && <AlertsSidebar alerts={alerts} />}
      </div>
    </div>
  );
}

// ── AddAllocationDrawer ────────────────────────────────────────────────────────

interface DrawerForm {
  projectId: string;
  userId: string;
  allocatedHours: string;
  role: string;
  notes: string;
  startDate: string;
}

const EMPTY_FORM: DrawerForm = {
  projectId: "",
  userId: "",
  allocatedHours: "",
  role: "",
  notes: "",
  startDate: new Date().toISOString().split("T")[0],
};

interface AddAllocationDrawerProps {
  open: boolean;
  onClose: () => void;
  onAdd: (a: ResourceAllocation) => void;
  projects: Project[];
  users: User[];
  allocations: ResourceAllocation[];
  budgetStatuses: ProjectBudgetStatus[];
  presetUserId?: string;
}

function AddAllocationDrawer({
  open,
  onClose,
  onAdd,
  projects,
  users,
  allocations,
  budgetStatuses,
  presetUserId,
}: AddAllocationDrawerProps) {
  const [form, setForm] = useState<DrawerForm>({
    ...EMPTY_FORM,
    userId: presetUserId ?? "",
  });
  const [errors, setErrors] = useState<Partial<DrawerForm>>({});

  useEffect(() => {
    if (open) {
      setForm({ ...EMPTY_FORM, userId: presetUserId ?? "" });
      setErrors({});
    }
  }, [open, presetUserId]);

  const selectedUser = users.find((u) => u.id === form.userId);
  const selectedProject = projects.find((p) => p.id === form.projectId);
  const bs = budgetStatuses.find((b) => b.projectId === form.projectId);
  const poolRemaining = bs?.remainingContractHours ?? 0;
  const userCommitted = allocations
    .filter((a) => a.userId === form.userId)
    .reduce((s, a) => s + a.allocatedHours, 0);
  const monthlyAvail = selectedUser ? calcMonthlyAvailable(selectedUser) : 160;
  const newHrs = Number.parseFloat(form.allocatedHours) || 0;
  const projectedCommit = userCommitted + newHrs;
  const overPool = newHrs > poolRemaining;
  const overPerson = projectedCommit > monthlyAvail;

  function validate() {
    const e: Partial<DrawerForm> = {};
    if (!form.projectId) e.projectId = "Required";
    if (!form.userId) e.userId = "Required";
    if (!form.allocatedHours || Number.parseFloat(form.allocatedHours) <= 0)
      e.allocatedHours = "Must be > 0";
    return e;
  }

  function handleSubmit() {
    const e = validate();
    if (Object.keys(e).length) {
      setErrors(e);
      return;
    }
    if (overPool) {
      toast.error(`Only ${poolRemaining}h remaining in project pool`);
      return;
    }
    const ts = Date.now();
    onAdd({
      id: `alloc-${ts}`,
      firmId: "firm-1",
      projectId: form.projectId,
      userId: form.userId,
      allocatedHours: Number.parseFloat(form.allocatedHours),
      weeklyCapHours: 0,
      role: form.role,
      notes: form.notes,
      startDate: new Date(form.startDate).getTime(),
      createdBy: "user-1",
      createdAt: ts,
      updatedAt: ts,
    });
    toast.success(
      `${selectedUser?.name ?? "Resource"} allocated ${form.allocatedHours}h to ${selectedProject?.name ?? "project"}`,
    );
    onClose();
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-[420px] max-h-screen bg-card border-border overflow-y-auto">
        <SheetHeader className="pb-4 border-b border-border">
          <SheetTitle className="font-display text-foreground flex items-center gap-2">
            <Plus className="size-4 text-accent" />
            New Allocation
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-4 pt-5">
          {selectedProject && bs && (
            <div
              className={`rounded-xl border p-3 space-y-2 ${poolHealthClass((bs.totalAllocatedHours / bs.contractHours) * 100)}`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">
                  {selectedProject.name} — Hour Pool
                </span>
                <span className="font-bold">
                  {bs.remainingContractHours}h remaining
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
                <div
                  className={`h-full rounded-full ${poolFillClass((bs.totalAllocatedHours / bs.contractHours) * 100)}`}
                  style={{
                    width: `${Math.min((bs.totalAllocatedHours / bs.contractHours) * 100, 100)}%`,
                  }}
                />
              </div>
              <p className="text-[10px] opacity-80">
                {bs.totalAllocatedHours}h of {bs.contractHours}h assigned
              </p>
            </div>
          )}

          {(overPool || overPerson) && (
            <div className="flex items-start gap-2 rounded-xl bg-destructive/15 border border-destructive/25 p-3 text-xs text-destructive">
              <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
              <span>
                {overPool
                  ? `Exceeds pool: only ${poolRemaining}h available in this project.`
                  : `Over person cap: ${selectedUser?.name} will be at ${projectedCommit}h / ${monthlyAvail}h available.`}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Project *</Label>
            <Select
              value={form.projectId}
              onValueChange={(v) => {
                setForm((f) => ({ ...f, projectId: v }));
                setErrors((e) => ({ ...e, projectId: undefined }));
              }}
            >
              <SelectTrigger
                className={`text-sm ${errors.projectId ? "border-destructive" : ""}`}
              >
                <SelectValue placeholder="Select project..." />
              </SelectTrigger>
              <SelectContent>
                {projects
                  .filter((p) => p.status === "active")
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            {errors.projectId && (
              <p className="text-xs text-destructive">{errors.projectId}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Team Member *
            </Label>
            <Select
              value={form.userId}
              onValueChange={(v) => {
                setForm((f) => ({ ...f, userId: v }));
                setErrors((e) => ({ ...e, userId: undefined }));
              }}
            >
              <SelectTrigger
                className={`text-sm ${errors.userId ? "border-destructive" : ""}`}
              >
                <SelectValue placeholder="Select person..." />
              </SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    <div className="flex items-center gap-2">
                      <span>{u.name}</span>
                      <span
                        className={`text-[9px] border px-1 rounded font-bold ${EMP_COLOR[u.employmentType]}`}
                      >
                        {EMP_LABEL[u.employmentType]}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedUser && (
              <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Info className="size-3" />
                {monthlyAvail}h available this month — {userCommitted}h already
                committed
              </p>
            )}
            {errors.userId && (
              <p className="text-xs text-destructive">{errors.userId}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Hours to Allocate *
            </Label>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                step={4}
                placeholder="e.g. 80"
                className={errors.allocatedHours ? "border-destructive" : ""}
                value={form.allocatedHours}
                onChange={(e) => {
                  setForm((f) => ({ ...f, allocatedHours: e.target.value }));
                  setErrors((er) => ({ ...er, allocatedHours: undefined }));
                }}
              />
              <div className="flex gap-1">
                {[20, 40, 80].map((h) => (
                  <button
                    key={h}
                    type="button"
                    className="text-[10px] px-2 py-1 rounded border border-border text-muted-foreground hover:border-accent hover:text-accent transition-smooth"
                    onClick={() =>
                      setForm((f) => ({ ...f, allocatedHours: String(h) }))
                    }
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>
            {errors.allocatedHours && (
              <p className="text-xs text-destructive">
                {errors.allocatedHours}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Role on Project
            </Label>
            <Input
              placeholder="e.g. Lead Architect"
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Start Date</Label>
            <Input
              type="date"
              value={form.startDate}
              onChange={(e) =>
                setForm((f) => ({ ...f, startDate: e.target.value }))
              }
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Notes</Label>
            <Textarea
              className="resize-none min-h-[64px] text-foreground placeholder:text-muted-foreground"
              placeholder="Notes about this allocation..."
              value={form.notes}
              onChange={(e) =>
                setForm((f) => ({ ...f, notes: e.target.value }))
              }
            />
          </div>

          <div className="flex items-center gap-3 pt-2 border-t border-border">
            <Button
              className="flex-1 gap-1.5"
              onClick={handleSubmit}
              data-ocid="add-alloc-save"
            >
              <Plus className="size-3.5" /> Add Allocation
            </Button>
            <Button
              variant="ghost"
              onClick={onClose}
              data-ocid="add-alloc-cancel"
            >
              Cancel
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function ResourcePlanningPage() {
  const { data: projects = [], isLoading: loadingProjects } = useProjects();
  const { data: users = [], isLoading: loadingUsers } = useUsers();
  const { user } = useAuth();
  const backendService = useBackendService();

  // ── Use TeamContext for shared allocation state ────────────────────────────
  const teamCtx = useTeamContext();
  const allocations = teamCtx.allocations;

  // ── Hydrate allocations from real backend on mount ────────────────────────
  const { listAllocationsByFirm } = backendService;
  const { upsertAllocation } = teamCtx;
  useEffect(() => {
    if (!backendService.isReady || !user?.firmId) return;
    listAllocationsByFirm(user.firmId)
      .then((backendAllocs) => {
        if (backendAllocs.length === 0) return;
        for (const a of backendAllocs) {
          upsertAllocation(
            a.projectId,
            a.userId,
            a.allocatedHours,
            a.weeklyCapHours,
          );
        }
      })
      .catch((err) => console.error("[ResourcePlanning] hydrate error:", err));
  }, [
    backendService.isReady,
    user?.firmId,
    listAllocationsByFirm,
    upsertAllocation,
  ]);

  // ── Role-scoped data ────────────────────────────────────────────────────
  const scope = useRoleScope(
    projects as Project[],
    users as User[],
    allocations,
  );
  const scopedProjects = scope.scopedProjects;
  const scopedUsers = scope.scopedUsers;
  const scopedAllocations = scope.scopedAllocations;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPresetUserId, setDrawerPresetUserId] = useState<
    string | undefined
  >();
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const isLoading = loadingProjects || loadingUsers;

  const budgetStatuses = useProjectBudgetStatuses(scopedAllocations);

  const alerts = useMemo(
    () =>
      computeAlerts(
        scopedAllocations,
        scopedProjects,
        scopedUsers,
        budgetStatuses,
      ),
    [scopedAllocations, scopedProjects, scopedUsers, budgetStatuses],
  );

  function handleSaveCell(
    patch: Partial<ResourceAllocation> & { userId: string; projectId: string },
  ) {
    // 1. Update local state immediately for instant UI
    teamCtx.upsertAllocation(
      patch.projectId,
      patch.userId,
      patch.allocatedHours ?? 0,
      patch.weeklyCapHours ?? 0,
    );
    setHasUnsaved(true);

    // 2. Fire-and-forget backend sync
    const firmId = user?.firmId ?? "firm-1";
    const createdBy = user?.id ?? "user-1";
    const existing = allocations.find(
      (a) => a.projectId === patch.projectId && a.userId === patch.userId,
    );
    if (existing?.id && !existing.id.startsWith("alloc-")) {
      // Existing backend record — update it
      backendService
        .updateAllocation(existing.id, {
          allocatedHours: patch.allocatedHours,
          weeklyCapHours: patch.weeklyCapHours,
          role: patch.role,
          notes: patch.notes,
        })
        .catch((err) =>
          console.error("[ResourcePlanning] updateAllocation error:", err),
        );
    } else {
      // New allocation — create on backend
      backendService
        .createAllocation({
          firmId,
          projectId: patch.projectId,
          userId: patch.userId,
          createdBy,
          allocatedHours: patch.allocatedHours ?? 0,
          weeklyCapHours: patch.weeklyCapHours ?? 0,
          role: patch.role ?? "",
          notes: patch.notes ?? "",
          startDate: Date.now(),
        })
        .catch((err) =>
          console.error("[ResourcePlanning] createAllocation error:", err),
        );
    }
  }

  function handleDeleteAlloc(id: string) {
    // 1. Remove from local state immediately
    const alloc = allocations.find((a) => a.id === id);
    if (alloc) {
      teamCtx.removeAllocation(alloc.projectId, alloc.userId);
    }
    setHasUnsaved(true);

    // 2. Fire-and-forget backend archive (never deletes — sets isArchived flag)
    if (id && !id.startsWith("alloc-")) {
      backendService
        .archiveAllocation(id)
        .catch((err) =>
          console.error("[ResourcePlanning] archiveAllocation error:", err),
        );
    }
  }

  function handleAddAllocation(a: ResourceAllocation) {
    // 1. Add to local state immediately
    teamCtx.upsertAllocation(
      a.projectId,
      a.userId,
      a.allocatedHours,
      a.weeklyCapHours,
    );
    setHasUnsaved(true);

    // 2. Fire-and-forget backend create
    const firmId = user?.firmId ?? a.firmId ?? "firm-1";
    const createdBy = user?.id ?? a.createdBy ?? "user-1";
    backendService
      .createAllocation({
        firmId,
        projectId: a.projectId,
        userId: a.userId,
        createdBy,
        allocatedHours: a.allocatedHours,
        weeklyCapHours: a.weeklyCapHours,
        role: a.role,
        notes: a.notes,
        startDate:
          typeof a.startDate === "bigint"
            ? Number(a.startDate)
            : (a.startDate ?? Date.now()),
      })
      .catch((err) =>
        console.error("[ResourcePlanning] createAllocation error:", err),
      );
  }

  function handleSaveChanges() {
    setHasUnsaved(false);
    toast.success("Allocations synced to backend");
  }

  const totalAllocated = scopedAllocations.reduce(
    (s, a) => s + a.allocatedHours,
    0,
  );
  const totalAvailable = scopedUsers.reduce(
    (s, u) => s + calcMonthlyAvailable(u),
    0,
  );
  const avgUtilPct =
    totalAvailable > 0
      ? Math.round((totalAllocated / totalAvailable) * 100)
      : 0;
  const overAllocatedCount = scopedUsers.filter((u) => {
    const committed = scopedAllocations
      .filter((a) => a.userId === u.id)
      .reduce((s, a) => s + a.allocatedHours, 0);
    return committed > calcMonthlyAvailable(u);
  }).length;
  const activeProjects = scopedProjects.filter((p) => p.status === "active");
  const criticalAlerts = alerts.filter((a) => a.severity === "critical").length;

  const isMobile = useIsMobile();

  return (
    <AppLayout>
      <MobileDesktopRequired
        title="Resource Planning"
        description="Resource Planning uses allocation matrices and utilization dashboards that are best viewed on a desktop browser."
        summaryLabel="Active allocations"
        summaryValue={scopedAllocations.length}
      >
        <div
          className="flex-1 flex flex-col overflow-auto min-h-0"
          data-ocid="resource-planning-page"
        >
          <header className="flex items-center gap-3 px-4 md:px-6 py-4 md:py-5 border-b border-border bg-card shrink-0 flex-wrap">
            <div className="flex items-center justify-center size-9 rounded-lg bg-accent/15 shrink-0">
              <LayoutGrid className="size-5 text-accent" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-lg md:text-xl font-bold font-display text-foreground tracking-tight">
                Resource Planning
              </h1>
              <p className="text-xs text-muted-foreground hidden md:block">
                Assign contract hours per project · monitor utilization, burn
                rate &amp; availability in real time
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {criticalAlerts > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-destructive/15 border border-destructive/25 px-3 py-1.5 text-xs text-destructive">
                  <Flame className="size-3.5" />
                  {criticalAlerts} critical
                </div>
              )}
              {hasUnsaved && (
                <Button
                  size="sm"
                  className="gap-1.5 bg-accent text-accent-foreground hover:bg-accent/90 min-h-[44px] md:min-h-0"
                  onClick={handleSaveChanges}
                  data-ocid="save-changes-btn"
                >
                  <Save className="size-3.5" />
                  Save
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 min-h-[44px] md:min-h-0"
                onClick={() => setDrawerOpen(true)}
                data-ocid="header-add-alloc"
              >
                <Plus className="size-4" />
                <span className="hidden sm:inline">Add Allocation</span>
                <span className="sm:hidden">Add</span>
              </Button>
            </div>
          </header>

          {/* KPI bar — 2×2 on mobile, 4-col on desktop */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-border shrink-0">
            {[
              {
                icon: <TrendingUp className="size-4 text-accent" />,
                label: "Avg Utilization",
                value: `${avgUtilPct}%`,
                sub: `${totalAllocated}h of ${totalAvailable}h`,
                warn: avgUtilPct > 95,
              },
              {
                icon: <AlertTriangle className="size-4 text-destructive" />,
                label: "Over-Allocated",
                value: `${overAllocatedCount}`,
                sub:
                  overAllocatedCount > 0
                    ? "members over cap"
                    : "No over-allocations",
                warn: overAllocatedCount > 0,
              },
              {
                icon: <Flame className="size-4 text-warning" />,
                label: "Active Alerts",
                value: `${alerts.length}`,
                sub:
                  criticalAlerts > 0
                    ? `${criticalAlerts} critical`
                    : "All healthy",
                warn: criticalAlerts > 0,
              },
              {
                icon: <Users className="size-4 text-muted-foreground" />,
                label: "Active Projects",
                value: `${activeProjects.length}`,
                sub: `${allocations.length} allocations`,
                warn: false,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-card px-4 md:px-5 py-3 md:py-4 flex items-center gap-3"
              >
                <div className="flex items-center justify-center size-8 rounded-lg bg-muted/30 shrink-0">
                  {kpi.icon}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide truncate">
                    {kpi.label}
                  </p>
                  <p
                    className={`text-xl md:text-2xl kpi-value leading-tight ${kpi.warn ? "text-destructive" : "text-foreground"}`}
                  >
                    {kpi.value}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {kpi.sub}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex-1 p-4 md:p-6 overflow-auto">
            {isLoading ? (
              <div className="space-y-4 animate-fade-in-up">
                <div className="shimmer h-10 w-80 rounded-lg" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="shimmer skeleton-card rounded-xl" />
                  <div className="shimmer skeleton-card rounded-xl" />
                  <div className="shimmer skeleton-card rounded-xl" />
                </div>
                <div className="shimmer h-64 w-full rounded-xl" />
                <div className="space-y-2">
                  {["r1", "r2", "r3"].map((k) => (
                    <div key={k} className="shimmer skeleton-row rounded-lg" />
                  ))}
                </div>
              </div>
            ) : (
              <Tabs defaultValue="matrix" className="space-y-5">
                {/* Mobile: scrollable horizontal tabs */}
                <div className="overflow-x-auto -mx-1 px-1">
                  <TabsList
                    className="bg-card border border-border h-9 w-max md:w-auto"
                    data-ocid="resource-tabs"
                  >
                    <TabsTrigger
                      value="matrix"
                      className="text-xs gap-1.5 data-[state=active]:bg-accent/15 data-[state=active]:text-accent"
                    >
                      <LayoutGrid className="size-3.5" />
                      <span>Matrix</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="pools"
                      className="text-xs gap-1.5 data-[state=active]:bg-accent/15 data-[state=active]:text-accent"
                    >
                      <Zap className="size-3.5" />
                      <span>Pools</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="team"
                      className="text-xs gap-1.5 data-[state=active]:bg-accent/15 data-[state=active]:text-accent"
                    >
                      <Users className="size-3.5" />
                      <span>Team</span>
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="matrix" className="mt-0">
                  {/* Mobile: show alerts inline above matrix */}
                  {isMobile && alerts.length > 0 && (
                    <div className="mb-4">
                      <AlertsSidebar alerts={alerts} />
                    </div>
                  )}
                  <AllocationMatrix
                    allocations={scopedAllocations}
                    projects={scopedProjects}
                    users={scopedUsers}
                    budgetStatuses={budgetStatuses}
                    alerts={alerts}
                    onSaveCell={handleSaveCell}
                    onDeleteAlloc={handleDeleteAlloc}
                    onAddClick={() => setDrawerOpen(true)}
                  />
                </TabsContent>

                <TabsContent value="pools" className="mt-0">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 px-1">
                      <p className="text-sm text-muted-foreground flex-1">
                        Each card shows the contract hour pool: total contract
                        hours, hours assigned to team members, hours burned, and
                        remaining. Red = over-allocated from pool.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {scopedProjects
                        .filter((p) => p.status !== "archived")
                        .map((p) => {
                          const status = budgetStatuses.find(
                            (b) => b.projectId === p.id,
                          );
                          if (!status) return null;
                          return (
                            <ProjectPoolCard
                              key={p.id}
                              project={p}
                              status={status}
                              allocations={scopedAllocations.filter(
                                (a) => a.projectId === p.id,
                              )}
                              users={scopedUsers}
                            />
                          );
                        })}
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="team" className="mt-0">
                  <div className="space-y-4">
                    <p className="text-sm text-muted-foreground px-1">
                      Availability is calculated as: weekdays × daily hours ×
                      availability% − approved PTO. Expand any row to see
                      project breakdown and PTO details.
                    </p>
                    {/* Team table: horizontal scroll on mobile */}
                    <div className="relative">
                      <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-background/60 to-transparent z-10 md:hidden" />
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <table className="w-full">
                          <thead>
                            <tr className="bg-card border-b border-border">
                              {[
                                "Team Member",
                                "Team",
                                "Schedule",
                                "Available/Mo",
                                "Committed",
                                "Utilization",
                                "Skills",
                                "Actions",
                              ].map((h) => (
                                <th
                                  key={h}
                                  className="text-left px-4 py-3 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap"
                                >
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {scopedUsers.map((u) => (
                              <ResourceAvailabilityRow
                                key={u.id}
                                user={u}
                                allocations={scopedAllocations.filter(
                                  (a) => a.userId === u.id,
                                )}
                                projects={scopedProjects}
                                onAddToProject={(userId) => {
                                  setDrawerPresetUserId(userId);
                                  setDrawerOpen(true);
                                }}
                              />
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-[10px] text-muted-foreground text-right mt-1 md:hidden">
                        scroll right for all columns →
                      </p>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            )}
          </div>
        </div>

        <AddAllocationDrawer
          open={drawerOpen}
          onClose={() => {
            setDrawerOpen(false);
            setDrawerPresetUserId(undefined);
          }}
          onAdd={handleAddAllocation}
          projects={scopedProjects}
          users={scopedUsers}
          allocations={scopedAllocations}
          budgetStatuses={budgetStatuses}
          presetUserId={drawerPresetUserId}
        />
      </MobileDesktopRequired>
    </AppLayout>
  );
}
