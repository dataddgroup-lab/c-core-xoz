import EntityContextBadge from "@/components/EntityContextBadge";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useTeamContext } from "@/contexts/TeamContext";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DEMO_USERS,
  type PTOBalance,
  type PTORequest,
  usePTOBalance,
} from "@/hooks/useBackend";
import { useBackendService } from "@/hooks/useBackendService";
import { PTOType } from "@/hooks/useBackendService";
import { useRoleScope } from "@/hooks/useRoleScope";
import AppLayout from "@/layouts/AppLayout";
import { usePTOStore } from "@/store/appStore";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  PalmtreeIcon,
  Plus,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

// ── Types & constants ────────────────────────────────────────────────────────

type PTOTab = "calendar" | "list" | "approval";
type PtoType = PTORequest["ptoType"];
type PtoStatus = PTORequest["status"];

const PTO_TYPE_LABELS: Record<PtoType, string> = {
  Vacation: "Vacation",
  SickLeave: "Sick Leave",
  PersonalDay: "Personal Day",
  Other: "Other",
};

const STATUS_CONFIG: Record<
  PtoStatus,
  { label: string; cls: string; icon: React.ReactNode }
> = {
  Submitted: {
    label: "Pending",
    cls: "bg-amber-500/10 text-amber-400 border-amber-500/30",
    icon: <Clock className="size-3" />,
  },
  Approved: {
    label: "Approved",
    cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    icon: <CheckCircle2 className="size-3" />,
  },
  Rejected: {
    label: "Rejected",
    cls: "bg-destructive/10 text-destructive border-destructive/30",
    icon: <XCircle className="size-3" />,
  },
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function calcBusinessDays(start: string, end: string): number {
  if (!start || !end) return 0;
  const s = new Date(start);
  const e = new Date(end);
  if (e < s) return 0;
  let days = 0;
  const cur = new Date(s);
  while (cur <= e) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) days++;
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

function formatDate(iso: string) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${MONTHS[Number.parseInt(m) - 1].slice(0, 3)} ${Number.parseInt(d)}, ${y}`;
}

function formatTimestamp(ts: bigint): string {
  const ms = Number(ts);
  const date = new Date(ms > 1e15 ? ms / 1e6 : ms);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function dateInRange(dateStr: string, start: string, end: string): boolean {
  return dateStr >= start && dateStr <= end;
}

function toYMD(date: Date): string {
  return date.toISOString().split("T")[0];
}

// ── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: PtoStatus }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <Badge
      className={`text-xs border flex items-center gap-1 w-fit transition-all duration-300 ${cfg.cls}`}
    >
      {cfg.icon}
      {cfg.label}
    </Badge>
  );
}

// ── PTO Balance Card ─────────────────────────────────────────────────────────

function BalanceCard({
  balance,
  isLoading,
  employeeFirstName,
}: {
  balance: PTOBalance | undefined;
  isLoading: boolean;
  employeeFirstName?: string;
}) {
  const used = balance?.usedDays ?? 0;
  const allotment = balance?.annualAllotment ?? 15;
  const pending = balance?.pendingDays ?? 0;
  const remaining = balance?.remainingDays ?? allotment;
  const usedPct = Math.min(
    100,
    Math.round(((used + pending) / allotment) * 100),
  );

  const stats = [
    {
      label: "Annual Allotment",
      value: `${allotment}`,
      sub: "days / year",
      color: "text-foreground",
    },
    {
      label: "Used",
      value: `${used}`,
      sub: "days taken",
      color: "text-foreground",
    },
    {
      label: "Pending",
      value: `${pending}`,
      sub: "awaiting approval",
      color: "text-amber-400",
    },
    {
      label: "Remaining",
      value: `${remaining}`,
      sub: "days available",
      color: "text-accent",
    },
  ];

  const barColor =
    usedPct > 80
      ? "oklch(0.55 0.22 25)"
      : usedPct > 50
        ? "oklch(0.75 0.18 70)"
        : "oklch(0.58 0.12 180)";

  return (
    <Card className="border-border bg-card" data-ocid="pto-balance-card">
      <CardContent className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <PalmtreeIcon className="size-4 text-accent" />
          <h2 className="text-sm font-semibold text-foreground">
            PTO Balance{employeeFirstName ? ` — ${employeeFirstName}` : ""} —{" "}
            {new Date().getFullYear()}
          </h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 mb-4">
          {stats.map((s) => (
            <div key={s.label}>
              <p className="text-xs text-muted-foreground mb-0.5 uppercase tracking-wider">
                {s.label}
              </p>
              {isLoading ? (
                <div className="shimmer h-7 w-14 mt-1 rounded" />
              ) : (
                <p className={`text-2xl kpi-value ${s.color}`}>{s.value}</p>
              )}
              <p className="text-xs text-muted-foreground">{s.sub}</p>
            </div>
          ))}
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span>
              {used + pending} of {allotment} days used or pending
            </span>
            <span>{usedPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${usedPct}%`, background: barColor }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Calendar View ────────────────────────────────────────────────────────────

function CalendarView({ requests }: { requests: PTORequest[] }) {
  const today = new Date();
  const [viewDate, setViewDate] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const calDays: (Date | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => new Date(year, month, i + 1),
    ),
  ];
  const todayStr = toYMD(today);

  function getRequestsForDay(dayStr: string) {
    return requests.filter((r) => dateInRange(dayStr, r.startDate, r.endDate));
  }

  function dayBlockClass(status: PtoStatus) {
    if (status === "Approved")
      return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
    if (status === "Submitted")
      return "bg-amber-500/20 text-amber-300 border-amber-500/30";
    return "bg-destructive/15 text-destructive/80 border-destructive/30 line-through";
  }

  return (
    <div className="space-y-3" data-ocid="pto-calendar">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground font-display">
          {MONTHS[month]} {year}
        </h3>
        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            onClick={() => setViewDate(new Date(year, month - 1, 1))}
            data-ocid="btn-cal-prev"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-7 px-3"
            onClick={() =>
              setViewDate(new Date(today.getFullYear(), today.getMonth(), 1))
            }
            data-ocid="btn-cal-today"
          >
            Today
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            onClick={() => setViewDate(new Date(year, month + 1, 1))}
            data-ocid="btn-cal-next"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((d) => (
          <div
            key={d}
            className="text-center text-xs font-semibold text-muted-foreground py-1"
          >
            <span className="hidden md:inline">{d}</span>
            <span className="md:hidden">{d.slice(0, 2)}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {calDays.map((day, i) => {
          if (!day)
            return (
              <div
                key={`empty-${i}-${month}-${year}`}
                className="min-h-[72px]"
              />
            );
          const dayStr = toYMD(day);
          const isToday = dayStr === todayStr;
          const dayRequests = getRequestsForDay(dayStr);
          return (
            <div
              key={dayStr}
              className={[
                "min-h-[40px] md:min-h-[72px] rounded-lg p-1 md:p-1.5 border transition-colors",
                isToday
                  ? "border-accent bg-accent/10"
                  : "border-border bg-card/40 hover:bg-card/70",
              ].join(" ")}
              data-ocid={`cal-day-${dayStr}`}
            >
              <span
                className={[
                  "text-xs font-medium",
                  isToday ? "text-accent font-bold" : "text-muted-foreground",
                ].join(" ")}
              >
                {day.getDate()}
              </span>
              <div className="mt-1 space-y-0.5">
                {dayRequests.map((r) => (
                  <div
                    key={r.id}
                    title={`${r.employeeName} — ${PTO_TYPE_LABELS[r.ptoType]}`}
                    className={`text-[10px] px-1 py-0.5 rounded border truncate leading-tight ${dayBlockClass(r.status)}`}
                  >
                    {r.employeeName.split(" ")[0]}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-4 pt-1">
        {[
          { label: "Approved", cls: "bg-emerald-500/20 border-emerald-500/30" },
          { label: "Pending", cls: "bg-amber-500/20 border-amber-500/30" },
          { label: "Rejected", cls: "bg-destructive/15 border-destructive/30" },
        ].map(({ label, cls }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div className={`size-3 rounded border ${cls}`} />
            <span className="text-xs text-muted-foreground">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Request List ─────────────────────────────────────────────────────────────

function RequestList({
  requests,
  onSelect,
}: { requests: PTORequest[]; onSelect: (r: PTORequest) => void }) {
  const isMobile = useIsMobile();

  if (requests.length === 0) {
    return (
      <div
        className="flex flex-col items-center py-12 text-center"
        data-ocid="pto-list-empty"
      >
        <CalendarDays className="size-10 text-muted-foreground mb-3" />
        <p className="font-semibold text-foreground mb-1">
          No PTO requests yet
        </p>
        <p className="text-sm text-muted-foreground">
          Submit a request using the button above.
        </p>
      </div>
    );
  }

  // Mobile: card list
  if (isMobile) {
    return (
      <div className="space-y-2" data-ocid="pto-request-list-mobile">
        {requests.map((r, idx) => {
          const days = calcBusinessDays(r.startDate, r.endDate);
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelect(r)}
              className="w-full text-left rounded-xl border border-border bg-card p-4 space-y-2 hover:bg-muted/20 active:bg-muted/40 transition-colors animate-fade-in-up"
              style={{ animationDelay: `${idx * 40}ms` }}
              data-ocid={`pto-row-${r.id}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {PTO_TYPE_LABELS[r.ptoType]}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {formatDate(r.startDate)}
                    {r.startDate !== r.endDate && ` → ${formatDate(r.endDate)}`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-foreground">{days}d</p>
                  <p className="text-[11px] text-muted-foreground">
                    business days
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={r.status} />
                {(r.selectedApproverName ?? r.managerName) && (
                  <span className="text-xs text-muted-foreground truncate">
                    {r.selectedApproverName ?? r.managerName}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  // Desktop: table
  return (
    <div className="overflow-auto" data-ocid="pto-request-table">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            {[
              "Date Range",
              "Type",
              "Days",
              "Status",
              "Approver",
              "Resolved",
            ].map((h) => (
              <th
                key={h}
                className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {requests.map((r, idx) => {
            const days = calcBusinessDays(r.startDate, r.endDate);
            return (
              <tr
                key={r.id}
                className="border-b border-border hover:bg-muted/40 cursor-pointer transition-colors animate-fade-in-up"
                style={{ animationDelay: `${idx * 40}ms` }}
                onClick={() => onSelect(r)}
                onKeyDown={(e) => e.key === "Enter" && onSelect(r)}
                tabIndex={0}
                data-ocid={`pto-row-${r.id}`}
              >
                <td className="px-4 py-3 text-sm text-foreground whitespace-nowrap">
                  {formatDate(r.startDate)}
                  {r.startDate !== r.endDate && (
                    <span className="text-muted-foreground">
                      {" "}
                      → {formatDate(r.endDate)}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-foreground">
                  {PTO_TYPE_LABELS[r.ptoType]}
                </td>
                <td className="px-4 py-3 text-sm text-foreground font-medium">
                  {days}d
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={r.status} />
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground">
                  {r.selectedApproverName ?? r.managerName ?? "—"}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground">
                  {r.resolvedAt ? formatTimestamp(r.resolvedAt) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Approval Queue ────────────────────────────────────────────────────────────

function ApprovalQueue({
  requests,
  onSelect,
}: { requests: PTORequest[]; onSelect: (r: PTORequest) => void }) {
  const isMobile = useIsMobile();
  const pending = requests.filter((r) => r.status === "Submitted");
  if (pending.length === 0) {
    return (
      <div
        className="flex flex-col items-center py-12 text-center"
        data-ocid="approval-queue-empty"
      >
        <CheckCircle2 className="size-10 text-emerald-400/40 mb-3" />
        <p className="font-semibold text-foreground mb-1">All caught up!</p>
        <p className="text-sm text-muted-foreground">
          No pending PTO requests require your attention.
        </p>
      </div>
    );
  }

  // Mobile: card list
  if (isMobile) {
    return (
      <div className="space-y-2" data-ocid="approval-queue-mobile">
        {pending.map((r) => {
          const days = calcBusinessDays(r.startDate, r.endDate);
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelect(r)}
              className="w-full text-left rounded-xl border border-border bg-card p-4 space-y-2 hover:bg-muted/20 active:bg-muted/40 transition-colors"
              data-ocid={`approval-row-${r.id}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {r.employeeName}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {PTO_TYPE_LABELS[r.ptoType]} · {days} day
                    {days !== 1 ? "s" : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <StatusBadge status={r.status} />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {formatTimestamp(r.createdAt)}
                  </p>
                </div>
              </div>
              <p className="text-xs text-foreground">
                {formatDate(r.startDate)}
                {r.startDate !== r.endDate && ` → ${formatDate(r.endDate)}`}
              </p>
              {r.notes && (
                <p className="text-xs text-muted-foreground italic truncate">
                  "{r.notes}"
                </p>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // Desktop: table
  return (
    <div className="overflow-auto" data-ocid="approval-queue-table">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            {[
              "Employee",
              "Date Range",
              "Type",
              "Days",
              "Submitted",
              "Notes",
            ].map((h) => (
              <th
                key={h}
                className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pending.map((r) => {
            const days = calcBusinessDays(r.startDate, r.endDate);
            return (
              <tr
                key={r.id}
                className="border-b border-border hover:bg-muted/40 cursor-pointer transition-colors"
                onClick={() => onSelect(r)}
                onKeyDown={(e) => e.key === "Enter" && onSelect(r)}
                tabIndex={0}
                data-ocid={`approval-row-${r.id}`}
              >
                <td className="px-4 py-3">
                  <p className="text-sm font-medium text-foreground">
                    {r.employeeName}
                  </p>
                </td>
                <td className="px-4 py-3 text-sm text-foreground whitespace-nowrap">
                  {formatDate(r.startDate)}
                  {r.startDate !== r.endDate && (
                    <span className="text-muted-foreground">
                      {" "}
                      → {formatDate(r.endDate)}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-foreground">
                  {PTO_TYPE_LABELS[r.ptoType]}
                </td>
                <td className="px-4 py-3 text-sm font-medium text-foreground">
                  {days}d
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
                  {formatTimestamp(r.createdAt)}
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground max-w-[160px] truncate">
                  {r.notes ?? "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Detail Dialog ─────────────────────────────────────────────────────────────

interface DetailDialogProps {
  request: PTORequest | null;
  isManager: boolean;
  isOwner: boolean;
  onClose: () => void;
  onApprove: (id: string, notes: string) => void;
  onReject: (id: string, notes: string) => void;
  onCancel: (id: string) => void;
}

function DetailDialog({
  request,
  isManager,
  isOwner,
  onClose,
  onApprove,
  onReject,
  onCancel,
}: DetailDialogProps) {
  const [actionNotes, setActionNotes] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!request) return null;
  const days = calcBusinessDays(request.startDate, request.endDate);
  const timeline: Array<{
    label: string;
    ts: bigint;
    actor: string;
    notes?: string;
  }> = [
    {
      label: "Submitted",
      ts: request.createdAt,
      actor: request.employeeName,
      notes: request.notes,
    },
  ];
  if (request.resolvedAt) {
    timeline.push({
      label: request.status === "Approved" ? "Approved" : "Rejected",
      ts: request.resolvedAt,
      actor: request.managerName ?? "Manager",
      notes: request.managerNotes,
    });
  }

  return (
    <>
      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this PTO request?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove your pending PTO request. This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Request</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                onCancel(request.id);
                toast.success("PTO request cancelled.");
                onClose();
              }}
            >
              Cancel Request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open onOpenChange={onClose}>
        <DialogContent
          className="max-w-lg max-h-[85vh] overflow-y-auto"
          data-ocid="pto-detail-dialog"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              PTO Request Details
              <StatusBadge status={request.status} />
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-5 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              {[
                { label: "Employee", value: request.employeeName },
                { label: "Type", value: PTO_TYPE_LABELS[request.ptoType] },
                { label: "Start Date", value: formatDate(request.startDate) },
                { label: "End Date", value: formatDate(request.endDate) },
                {
                  label: "Business Days",
                  value: `${days} day${days !== 1 ? "s" : ""}`,
                },
                {
                  label: "Approver",
                  value:
                    request.selectedApproverName ??
                    request.managerName ??
                    "Pending",
                },
              ].map(({ label, value }) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-0.5">
                    {label}
                  </p>
                  <p className="text-sm font-medium text-foreground">{value}</p>
                </div>
              ))}
            </div>

            {request.notes && (
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
                  Notes
                </p>
                <p className="text-sm text-foreground bg-muted/50 rounded-lg px-3 py-2">
                  {request.notes}
                </p>
              </div>
            )}

            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">
                Timeline
              </p>
              <div className="space-y-3">
                {timeline.map((t, idx) => (
                  <div
                    key={`${t.label}-${String(t.ts)}`}
                    className="flex gap-3"
                  >
                    <div className="flex flex-col items-center">
                      <div
                        className={`size-2 rounded-full mt-1.5 ${t.label === "Approved" ? "bg-emerald-400" : t.label === "Rejected" ? "bg-destructive" : "bg-accent"}`}
                      />
                      {idx < timeline.length - 1 && (
                        <div className="w-px flex-1 bg-border mt-1 min-h-[16px]" />
                      )}
                    </div>
                    <div className="pb-2">
                      <p className="text-sm font-medium text-foreground">
                        {t.label}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t.actor} · {formatTimestamp(t.ts)}
                      </p>
                      {t.notes && (
                        <p className="text-xs text-muted-foreground mt-0.5 italic">
                          &ldquo;{t.notes}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {isManager && request.status === "Submitted" && (
              <div className="border-t border-border pt-4 space-y-3">
                <p className="text-sm font-semibold text-foreground">
                  Manager Action
                </p>
                <div>
                  <Label htmlFor="manager-notes" className="text-xs">
                    Notes (optional)
                  </Label>
                  <Textarea
                    id="manager-notes"
                    placeholder="Add context for approval or rejection…"
                    rows={2}
                    className="mt-1"
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    data-ocid="input-manager-notes"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white min-h-[44px] sm:min-h-0"
                    onClick={() => {
                      onApprove(request.id, actionNotes);
                      toast.success("PTO approved.");
                      setActionNotes("");
                    }}
                    data-ocid="btn-approve-pto"
                  >
                    <CheckCircle2 className="size-4 mr-2" /> Approve
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1 min-h-[44px] sm:min-h-0"
                    onClick={() => {
                      onReject(request.id, actionNotes);
                      toast.error("PTO request rejected.");
                      setActionNotes("");
                    }}
                    data-ocid="btn-reject-pto"
                  >
                    <XCircle className="size-4 mr-2" /> Reject
                  </Button>
                </div>
              </div>
            )}

            {isOwner && !isManager && request.status === "Submitted" && (
              <div className="border-t border-border pt-4">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                  onClick={() => setConfirmCancel(true)}
                  data-ocid="btn-cancel-pto"
                >
                  <XCircle className="size-3.5 mr-1.5" /> Cancel This Request
                </Button>
              </div>
            )}
          </div>
          <DialogFooter className="shrink-0 pt-2">
            <Button
              variant="outline"
              onClick={onClose}
              data-ocid="btn-detail-close"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── New Request Form Modal ────────────────────────────────────────────────────

interface NewRequestForm {
  startDate: string;
  endDate: string;
  ptoType: PtoType;
  notes: string;
  selectedApproverId: string;
  selectedApproverName: string;
  selectedApproverEmail: string;
}

interface NewRequestDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (form: NewRequestForm) => void;
}

function NewRequestDialog({ open, onClose, onSubmit }: NewRequestDialogProps) {
  const today = new Date().toISOString().split("T")[0];

  // Eligible approvers: project_manager, admin, hr
  const approvers = DEMO_USERS.filter(
    (u) =>
      u.role === "project_manager" || u.role === "admin" || u.role === "hr",
  );

  const [form, setForm] = useState<NewRequestForm>({
    startDate: today,
    endDate: today,
    ptoType: "Vacation",
    notes: "",
    selectedApproverId: "",
    selectedApproverName: "",
    selectedApproverEmail: "",
  });

  const days = calcBusinessDays(form.startDate, form.endDate);
  const canSubmit =
    !!form.startDate &&
    !!form.endDate &&
    days >= 1 &&
    !!form.selectedApproverId;

  function handleApproverChange(userId: string) {
    const u = approvers.find((a) => a.id === userId);
    setForm((f) => ({
      ...f,
      selectedApproverId: userId,
      selectedApproverName: u?.name ?? "",
      selectedApproverEmail: u?.email ?? "",
    }));
  }

  function handleSubmit() {
    if (!canSubmit) return;
    onSubmit(form);
    setForm({
      startDate: today,
      endDate: today,
      ptoType: "Vacation",
      notes: "",
      selectedApproverId: "",
      selectedApproverName: "",
      selectedApproverEmail: "",
    });
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent
        className="max-w-lg max-h-[85vh] flex flex-col"
        data-ocid="modal-new-pto"
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>Request PTO</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="pto-start">Start Date</Label>
              <Input
                id="pto-start"
                type="date"
                value={form.startDate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, startDate: e.target.value }))
                }
                data-ocid="input-pto-start"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pto-end">End Date</Label>
              <Input
                id="pto-end"
                type="date"
                min={form.startDate}
                value={form.endDate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, endDate: e.target.value }))
                }
                data-ocid="input-pto-end"
              />
            </div>
          </div>

          {form.startDate && form.endDate && days > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-accent/10 border border-accent/20">
              <CalendarDays className="size-4 text-accent shrink-0" />
              <p className="text-sm text-accent font-medium">
                {days} business day{days !== 1 ? "s" : ""} requested
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pto-type">PTO Type</Label>
            <select
              id="pto-type"
              value={form.ptoType}
              onChange={(e) =>
                setForm((f) => ({ ...f, ptoType: e.target.value as PtoType }))
              }
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              data-ocid="select-pto-type"
            >
              {(Object.keys(PTO_TYPE_LABELS) as PtoType[]).map((t) => (
                <option key={t} value={t}>
                  {PTO_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          {/* R1: Approver Selection */}
          <div className="space-y-1.5">
            <Label htmlFor="pto-approver" className="flex items-center gap-1.5">
              <UserCheck className="size-3.5 text-accent" />
              Approver <span className="text-destructive">*</span>
            </Label>
            <select
              id="pto-approver"
              value={form.selectedApproverId}
              onChange={(e) => handleApproverChange(e.target.value)}
              className={`w-full rounded-md border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-ring ${!form.selectedApproverId ? "border-amber-500/50" : "border-input"}`}
              data-ocid="select-pto-approver"
            >
              <option value="">Select who approves this request…</option>
              {approvers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.title}
                </option>
              ))}
            </select>
            {!form.selectedApproverId && (
              <p className="text-xs text-amber-500">
                An approver is required to submit this request.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pto-notes">Notes</Label>
            <Textarea
              id="pto-notes"
              placeholder="Optional — add context for your approver…"
              rows={3}
              value={form.notes}
              onChange={(e) =>
                setForm((f) => ({ ...f, notes: e.target.value }))
              }
              data-ocid="input-pto-notes"
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="btn-new-pto-cancel"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit}
            data-ocid="btn-new-pto-submit"
          >
            Submit Request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function PTOPage() {
  const { user } = useAuth();
  const scope = useRoleScope();
  const teamCtx = useTeamContext();
  const isManager =
    (user?.role as string) === "admin" ||
    (user?.role as string) === "project_manager" ||
    (user?.role as string) === "hr";

  // Admin can drill into a specific employee's PTO via viewingEmployeeId state
  // In production this would come from a URL param; here we simulate it
  const [viewingEmployeeId, setViewingEmployeeId] = useState<string | null>(
    null,
  );

  // Derive the employee we're viewing (if admin viewing someone else)
  const viewingEmployee =
    viewingEmployeeId && viewingEmployeeId !== user?.id
      ? (DEMO_USERS.find((u) => u.id === viewingEmployeeId) ?? null)
      : null;
  const isViewingOther = !!viewingEmployee;
  const effectiveUserId = viewingEmployeeId ?? user?.id;

  const { data: balance, isLoading: balLoading } =
    usePTOBalance(effectiveUserId);

  const [activeTab, setActiveTab] = useState<PTOTab>("calendar");
  const [newRequestOpen, setNewRequestOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<PTORequest | null>(
    null,
  );
  const ptoStore = usePTOStore();
  const backendService = useBackendService();
  const [cancelledIds, setCancelledIds] = useState<Set<string>>(new Set());

  // R8: Role-scoped requests
  const requests = useMemo(() => {
    const filtered = ptoStore.data.filter((r) => !cancelledIds.has(r.id));
    if (user?.role === "admin") return filtered;
    if (user?.role === "project_manager") {
      return filtered.filter(
        (r) => r.employeeId === user.id || scope.isMyTeamMember(r.employeeId),
      );
    }
    return filtered.filter((r) => r.employeeId === user?.id);
  }, [ptoStore.data, cancelledIds, user?.role, user?.id, scope]);

  const myRequests = useMemo(
    () =>
      isManager ? requests.filter((r) => r.employeeId === user?.id) : requests,
    [requests, isManager, user?.id],
  );

  // R8: Approval queue — only show requests assigned to this approver (or admin sees all)
  const approvalQueue = useMemo(() => {
    const pending = requests.filter((r) => r.status === "Submitted");
    if (user?.role === "admin") return pending;
    return pending.filter(
      (r) => r.selectedApproverId === user?.id || !r.selectedApproverId,
    );
  }, [requests, user?.role, user?.id]);

  const tabs: { id: PTOTab; label: string; badge?: number }[] = [
    {
      id: "calendar",
      label: isViewingOther
        ? `${viewingEmployee?.name.split(" ")[0]}'s Calendar`
        : "Calendar View",
    },
    {
      id: "list",
      label: isViewingOther
        ? `${viewingEmployee?.name.split(" ")[0]}'s Requests`
        : "My Requests",
    },
    ...(isManager
      ? [
          {
            id: "approval" as PTOTab,
            label: "Approval Queue",
            badge: approvalQueue.length,
          },
        ]
      : []),
  ];

  async function handleNewRequest(form: NewRequestForm) {
    const newReq: PTORequest = {
      id: `pto-${Date.now()}`,
      employeeId: user?.id ?? "user-3",
      employeeName: user?.name ?? "You",
      startDate: form.startDate,
      endDate: form.endDate,
      ptoType: form.ptoType,
      status: "Submitted",
      notes: form.notes || undefined,
      createdAt: BigInt(Date.now()),
      selectedApproverId: form.selectedApproverId,
      selectedApproverName: form.selectedApproverName,
      selectedApproverEmail: form.selectedApproverEmail,
    };
    // BACKEND-FIRST: await canister write before updating local state
    try {
      await backendService.submitPTORequest(
        {
          id: newReq.id,
          firmId: user?.firmId ?? "firm-1",
          employeeId: newReq.employeeId,
          employeeName: newReq.employeeName,
          startDate: newReq.startDate,
          endDate: newReq.endDate,
          days: calcBusinessDays(newReq.startDate, newReq.endDate) || 1,
          ptoType: (newReq.ptoType as unknown as PTOType) ?? PTOType.Vacation,
          notes: newReq.notes,
        },
        newReq.selectedApproverEmail ?? "manager@firm.com",
        newReq.selectedApproverName ?? "Manager",
      );
      ptoStore.addItem(newReq);
      setNewRequestOpen(false);
      toast.success(`PTO request submitted to ${form.selectedApproverName}.`);
    } catch (err) {
      console.warn("[backend] submitPTORequest failed:", err);
      toast.error("Could not submit PTO request. Please try again.");
    }
  }

  async function handleApprove(id: string, notes: string) {
    const req = ptoStore.data.find((r) => r.id === id);
    if (!req) return;
    try {
      // Await backend confirmation before updating local state
      await backendService.approvePTO(
        id,
        user?.id ?? "user-1",
        user?.name ?? "Manager",
        notes || null,
        `${req.employeeId}@firm.com`,
        req.employeeName,
      );
      ptoStore.updateItem(id, {
        status: "Approved",
        managerId: user?.id,
        managerName: user?.name,
        managerNotes: notes || undefined,
        resolvedAt: BigInt(Date.now()),
      });
      // R5: update availability after PTO approval
      const approvedDays = calcBusinessDays(req.startDate, req.endDate);
      teamCtx.updateUserAvailability(req.employeeId, approvedDays);
      setSelectedRequest(null);
      toast.success("PTO request approved.");
    } catch (err) {
      console.warn("[backend] approvePTO failed:", err);
      toast.error("Could not approve PTO request. Please try again.");
    }
  }

  async function handleReject(id: string, notes: string) {
    const req = ptoStore.data.find((r) => r.id === id);
    if (!req) return;
    try {
      // Await backend confirmation before updating local state
      await backendService.rejectPTO(
        id,
        user?.id ?? "user-1",
        user?.name ?? "Manager",
        notes || null,
        `${req.employeeId}@firm.com`,
        req.employeeName,
      );
      ptoStore.updateItem(id, {
        status: "Rejected",
        managerId: user?.id,
        managerName: user?.name,
        managerNotes: notes || undefined,
        resolvedAt: BigInt(Date.now()),
      });
      setSelectedRequest(null);
      toast.error("PTO request rejected.");
    } catch (err) {
      console.warn("[backend] rejectPTO failed:", err);
      toast.error("Could not reject PTO request. Please try again.");
    }
  }

  function handleCancel(id: string) {
    setCancelledIds((prev) => new Set([...prev, id]));
    ptoStore.removeItem(id);
    setSelectedRequest(null);
    toast.success("PTO request cancelled.");
  }

  return (
    <AppLayout>
      <ErrorBoundary>
        <NewRequestDialog
          open={newRequestOpen}
          onClose={() => setNewRequestOpen(false)}
          onSubmit={handleNewRequest}
        />
        <DetailDialog
          request={selectedRequest}
          isManager={
            isManager &&
            (user?.role === "admin" ||
              !selectedRequest?.selectedApproverId ||
              selectedRequest?.selectedApproverId === user?.id)
          }
          isOwner={selectedRequest?.employeeId === user?.id}
          onClose={() => setSelectedRequest(null)}
          onApprove={handleApprove}
          onReject={handleReject}
          onCancel={handleCancel}
        />

        <div className="flex-1 overflow-y-auto">
          {/* Admin context banner — shown when an admin is viewing another employee's PTO */}
          {isViewingOther && viewingEmployee && (
            <div
              className="bg-blue-50 border-b border-blue-200 px-4 md:px-8 py-3"
              data-ocid="pto-admin-context-banner"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="size-7 rounded-full bg-blue-200 flex items-center justify-center text-blue-700 font-bold text-xs shrink-0">
                    {viewingEmployee.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-blue-900">
                      Viewing PTO for: {viewingEmployee.name}
                    </p>
                    <p className="text-xs text-blue-600">
                      {viewingEmployee.title}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-blue-300 text-blue-700 hover:bg-blue-100 text-xs"
                  onClick={() => setViewingEmployeeId(null)}
                  data-ocid="btn-back-my-pto"
                >
                  <ArrowLeft className="size-3.5 mr-1" />
                  Back to My PTO
                </Button>
              </div>
            </div>
          )}

          <div className="border-b border-border bg-card px-4 md:px-8 py-4 md:py-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-lg md:text-xl font-display font-semibold text-foreground">
                  {isViewingOther
                    ? `${viewingEmployee?.name.split(" ")[0]}'s PTO`
                    : "PTO Management"}
                </h1>
                <p className="text-xs md:text-sm text-muted-foreground mt-0.5 hidden sm:block">
                  {isViewingOther
                    ? `Admin view — managing PTO on behalf of ${viewingEmployee?.name}`
                    : "Request, track, and approve paid time off"}
                </p>
              </div>
              <Button
                onClick={() => setNewRequestOpen(true)}
                data-ocid="btn-new-pto"
                className="shrink-0"
              >
                <Plus className="size-4 mr-2" />
                <span className="hidden sm:inline">Request </span>PTO
              </Button>
            </div>
          </div>

          <div className="px-4 md:px-8 py-4 md:py-6 space-y-4 md:space-y-6">
            <BalanceCard
              balance={balance}
              isLoading={balLoading}
              employeeFirstName={
                isViewingOther
                  ? viewingEmployee?.name.split(" ")[0]
                  : user?.name?.split(" ")[0]
              }
            />

            <Card className="border-border bg-card" data-ocid="pto-tabs-card">
              <div className="border-b border-border overflow-x-auto">
                <nav
                  className="flex gap-0 px-3 md:px-4 pt-1"
                  data-ocid="pto-tab-nav"
                >
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      data-ocid={`tab-${tab.id}`}
                      className={[
                        "relative flex items-center gap-2 px-3 md:px-4 py-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0",
                        activeTab === tab.id
                          ? "text-accent border-b-2 border-accent -mb-px"
                          : "text-muted-foreground hover:text-foreground",
                      ].join(" ")}
                    >
                      {tab.label}
                      {tab.badge !== undefined && tab.badge > 0 && (
                        <span className="inline-flex items-center justify-center size-5 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold border border-amber-500/30">
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  ))}
                </nav>
              </div>

              <CardContent className="p-3 md:p-5">
                {activeTab === "calendar" && (
                  <CalendarView requests={requests} />
                )}
                {activeTab === "list" && (
                  <RequestList
                    requests={myRequests}
                    onSelect={setSelectedRequest}
                  />
                )}
                {activeTab === "approval" && isManager && (
                  <ApprovalQueue
                    requests={approvalQueue}
                    onSelect={setSelectedRequest}
                  />
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </ErrorBoundary>
    </AppLayout>
  );
}
