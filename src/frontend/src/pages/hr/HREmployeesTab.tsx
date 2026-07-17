import { AuditTimeline } from "@/components/AuditTimeline";
import { EntityContextBadge } from "@/components/EntityContextBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { getEmployeeDisplay } from "@/constants/employees";
import { useAuth } from "@/contexts/AuthContext";
import type {
  EmployeeHRProfile,
  PTOLedgerEntryType,
  PerformanceCategory,
} from "@/contexts/HRContext";
import { useHR } from "@/contexts/HRContext";
import type { TimeEntry as StoreTimeEntry } from "@/hooks/useBackend";
import { useBackendService } from "@/hooks/useBackendService";
import type {
  Expense as BackendExpense,
  TimeEntry as BackendTimeEntry,
} from "@/hooks/useBackendService";
import { cn } from "@/lib/utils";
import { AdminEditModal, PMEditModal } from "@/pages/hr/HREditModals";
import {
  useExpensesStore,
  usePTOStore,
  useProjectsStore,
  useTimeEntriesStore,
} from "@/store/appStore";
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  DollarSign,
  FileText,
  FolderOpen,
  History,
  Plus,
  Search,
  Shield,
  TrendingDown,
  TrendingUp,
  UserCircle,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

// ─── Employee List Panel ────────────────────────────────────────────────────────

const STATUS_BADGE: Record<string, string> = {
  active: "bg-success/15 text-success border-success/25",
  on_leave: "bg-warning/15 text-warning border-warning/25",
  offboarding: "bg-destructive/10 text-destructive border-destructive/20",
  terminated: "bg-muted text-muted-foreground border-border",
};

const LEDGER_TYPE_BADGE: Record<PTOLedgerEntryType, string> = {
  accrual: "bg-success/15 text-success border-success/25",
  request: "bg-primary/15 text-primary border-primary/25",
  manager_grant: "bg-accent/15 text-accent border-accent/25",
  adjustment: "bg-warning/15 text-warning border-warning/25",
  carryover: "bg-muted text-muted-foreground border-border",
};

const PERF_BADGE: Record<PerformanceCategory, string> = {
  positive: "bg-success/15 text-success border-success/25",
  constructive: "bg-warning/15 text-warning border-warning/25",
  disciplinary: "bg-destructive/10 text-destructive border-destructive/20",
  general: "bg-muted text-muted-foreground border-border",
};

function EmployeeAvatar({
  name,
  size = "md",
}: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
  const sizeClass =
    size === "sm"
      ? "size-8 text-xs"
      : size === "lg"
        ? "size-12 text-base"
        : "size-10 text-sm";
  const colors = [
    "bg-primary/20 text-primary",
    "bg-accent/20 text-accent",
    "bg-success/20 text-success",
    "bg-warning/20 text-warning",
  ];
  const colorIdx =
    (name.charCodeAt(0) + (name.charCodeAt(1) || 0)) % colors.length;
  return (
    <div
      className={cn(
        "rounded-full flex items-center justify-center font-bold shrink-0",
        sizeClass,
        colors[colorIdx],
      )}
    >
      {initials}
    </div>
  );
}

// ─── Approved PTO Sub-Tab ────────────────────────────────────────────────────────

const PTO_TYPE_LABELS: Record<string, string> = {
  Vacation: "Vacation",
  SickLeave: "Sick Leave",
  PersonalDay: "Personal Day",
  Other: "Other",
};

function ApprovedPTOTab({ employee }: { employee: EmployeeHRProfile }) {
  const ptoStore = usePTOStore();
  const { policies } = useHR();
  const backendService = useBackendService();
  const { user } = useAuth();

  // Sync approved PTO from backend using firm-wide list filtered to this employee
  const { addItem: ptoAdd, updateItem: ptoUpdate, data: ptoData } = ptoStore;
  const firmId = user?.firmId ?? "firm-1";
  const employeeUserId = employee.userId;
  const { listPTOByFirm } = backendService;

  useEffect(() => {
    let cancelled = false;
    const ptoIds = new Set(ptoData.map((r) => r.id));

    listPTOByFirm(firmId)
      .then((all) => {
        if (cancelled) return;
        const forEmployee = (all as (typeof ptoData)[number][]).filter(
          (r) => r.employeeId === employeeUserId && r.status === "Approved",
        );
        for (const req of forEmployee) {
          if (ptoIds.has(req.id)) {
            ptoUpdate(req.id, req as Partial<(typeof ptoData)[number]>);
          } else {
            ptoAdd(req);
          }
        }
      })
      .catch(() => {
        /* silently use cached store */
      });

    return () => {
      cancelled = true;
    };
  }, [employeeUserId, firmId, listPTOByFirm, ptoAdd, ptoUpdate, ptoData]);

  // Match by userId since PTORequest.employeeId stores the user's userId
  const approvedRequests = ptoStore.data.filter(
    (r) => r.employeeId === employee.userId && r.status === "Approved",
  );

  const currentYear = new Date().getFullYear();
  const approvedThisYear = approvedRequests.filter((r) => {
    const year = new Date(r.startDate).getFullYear();
    return year === currentYear;
  });

  // Calculate total approved days this year
  const approvedDaysThisYear = approvedThisYear.reduce((sum, r) => {
    const start = new Date(r.startDate);
    const end = new Date(r.endDate);
    const diffMs = end.getTime() - start.getTime();
    const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24)) + 1;
    return sum + days;
  }, 0);

  const policy = policies.find((p) => p.id === employee.ptoPolicy);
  const remainingDays = Math.round(employee.currentPTOBalance / 8);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 pb-1 border-b border-border">
        <CalendarCheck2 className="size-4 text-accent" />
        <h4 className="text-sm font-semibold text-foreground">Approved PTO</h4>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-4 rounded-xl bg-success/8 border border-success/20 text-center">
          <div className="text-3xl font-bold font-display text-success kpi-value">
            {approvedDaysThisYear}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Days Approved {currentYear}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-primary/8 border border-primary/20 text-center">
          <div className="text-3xl font-bold font-display text-primary kpi-value">
            {remainingDays}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Days Remaining
          </div>
        </div>
      </div>

      {policy && (
        <div className="p-3 rounded-lg bg-muted/30 border border-border/50 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">
            Policy:{" "}
            <span className="text-foreground font-medium">{policy.name}</span>
          </span>
          <span className="text-muted-foreground">
            Annual allotment:{" "}
            <span className="text-foreground font-medium">
              {policy.annualAllotmentHours}h
            </span>
          </span>
        </div>
      )}

      {/* Approved requests list */}
      {approvedRequests.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center py-12 text-center"
          data-ocid="approved-pto-empty"
        >
          <CalendarCheck2 className="size-10 text-muted-foreground mb-3" />
          <p className="text-sm font-medium text-foreground">
            No approved PTO yet
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Approved requests will appear here once processed
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {approvedRequests
            .sort(
              (a, b) =>
                new Date(b.startDate).getTime() -
                new Date(a.startDate).getTime(),
            )
            .map((req) => {
              const start = new Date(req.startDate);
              const end = new Date(req.endDate);
              const days =
                Math.ceil(
                  (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
                ) + 1;
              const sameDay = req.startDate === req.endDate;
              return (
                <div
                  key={req.id}
                  className="flex items-start gap-3 p-3.5 rounded-lg border bg-success/5 border-success/15"
                >
                  <CalendarCheck2 className="size-4 text-success shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-foreground">
                        {sameDay
                          ? start.toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })
                          : `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}
                      </span>
                      <Badge className="text-xs bg-success/15 text-success border-success/25">
                        {PTO_TYPE_LABELS[req.ptoType] ?? req.ptoType}
                      </Badge>
                      <span className="text-xs font-semibold text-success ml-auto shrink-0">
                        {days} {days === 1 ? "day" : "days"}
                      </span>
                    </div>
                    {req.notes && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {req.notes}
                      </p>
                    )}
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      {req.managerName && (
                        <span>Approved by {req.managerName}</span>
                      )}
                      {req.resolvedAt && (
                        <>
                          <span>·</span>
                          <span>
                            {new Date(
                              Number(req.resolvedAt),
                            ).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}

// ─── PTO Ledger Sub-Tab ─────────────────────────────────────────────────────────

function PTOLedgerTab({ employee }: { employee: EmployeeHRProfile }) {
  const {
    getLedgerForEmployee,
    grantPTOHours,
    adjustPTOBalance,
    policies,
    assignPolicyToEmployee,
  } = useHR();
  const { user } = useAuth();

  const [showGrantModal, setShowGrantModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [grantHours, setGrantHours] = useState("");
  const [grantReason, setGrantReason] = useState("");
  const [adjustHours, setAdjustHours] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  const entries = getLedgerForEmployee(employee.id);
  const policy = policies.find((p) => p.id === employee.ptoPolicy);
  const canManage = user?.role === "admin" || user?.role === "project_manager";
  const isAdmin = user?.role === "admin";

  const monthlyAccrual =
    policy?.accrualMethod === "per_pay_period" ? policy.accrualRateHours : 0;
  const remainingMonths = 12 - new Date().getMonth();
  const projectedBalance =
    employee.currentPTOBalance + monthlyAccrual * remainingMonths;

  // Resolve employee display name from master map
  const empInfo = getEmployeeDisplay(employee.userId);
  const employeeName = empInfo.name;
  const employeeTitle = empInfo.title;

  function handleGrant() {
    const h = Number.parseFloat(grantHours);
    if (!h || !grantReason.trim()) return;
    grantPTOHours(employee.id, h, grantReason, user?.name ?? "Unknown");
    setGrantHours("");
    setGrantReason("");
    setShowGrantModal(false);
  }

  function handleAdjust() {
    const h = Number.parseFloat(adjustHours);
    if (!h || !adjustReason.trim()) return;
    adjustPTOBalance(employee.id, h, adjustReason, user?.name ?? "Unknown");
    setAdjustHours("");
    setAdjustReason("");
    setShowAdjustModal(false);
  }

  return (
    <div className="space-y-5">
      {/* Section header with employee context */}
      <div className="flex items-center gap-2 pb-1 border-b border-border">
        <Calendar className="size-4 text-accent" />
        <h4 className="text-sm font-semibold text-foreground">
          {employeeName.split(" ")[0]}&apos;s PTO Ledger
        </h4>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-primary/8 border border-primary/20 text-center">
          <div className="text-3xl font-bold font-display text-primary kpi-value">
            {employee.currentPTOBalance.toFixed(0)}h
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Current Balance
          </div>
        </div>
        <div className="p-4 rounded-xl bg-success/8 border border-success/20 text-center">
          <div className="text-2xl font-bold font-display text-success kpi-value">
            +{employee.ytdAccrued.toFixed(0)}h
          </div>
          <div className="text-xs text-muted-foreground mt-1">YTD Accrued</div>
        </div>
        <div className="p-4 rounded-xl bg-destructive/8 border border-destructive/20 text-center">
          <div className="text-2xl font-bold font-display text-destructive kpi-value">
            -{employee.ytdUsed}h
          </div>
          <div className="text-xs text-muted-foreground mt-1">YTD Used</div>
        </div>
        <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
          <div className="text-2xl font-bold font-display text-foreground kpi-value">
            {projectedBalance.toFixed(0)}h
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Projected Year-End
          </div>
        </div>
      </div>

      {/* Policy + Actions */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">Policy:</span>
          <Badge className="bg-muted text-foreground border-border text-xs">
            {policy?.name ?? "No Policy"}
          </Badge>
          {canManage && (
            <Select
              value={employee.ptoPolicy}
              onValueChange={(v) => assignPolicyToEmployee(employee.id, v)}
            >
              <SelectTrigger
                className="h-7 text-xs w-auto border-dashed"
                data-ocid="select-change-policy"
              >
                <SelectValue placeholder="Change Policy" />
              </SelectTrigger>
              <SelectContent>
                {policies.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="text-xs">
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs border-accent/40 text-accent hover:bg-accent/10"
              onClick={() => setShowGrantModal(true)}
              data-ocid="btn-grant-pto"
            >
              <Plus className="size-3 mr-1" />
              Grant Hours
            </Button>
          )}
          {isAdmin && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => setShowAdjustModal(true)}
              data-ocid="btn-adjust-balance"
            >
              Adjust Balance
            </Button>
          )}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-lg border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50 border-b border-border">
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Date
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Type
                </th>
                <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Hours
                </th>
                <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Balance After
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  Description
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                  By
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-b border-border/50 last:border-0 hover:bg-muted/20 transition-colors"
                >
                  <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(entry.date).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge
                      className={cn(
                        "text-xs border",
                        LEDGER_TYPE_BADGE[entry.type],
                      )}
                    >
                      {entry.type.replace("_", " ")}
                    </Badge>
                  </td>
                  <td
                    className={cn(
                      "px-4 py-2.5 text-xs text-right font-mono font-semibold",
                      entry.hours >= 0 ? "text-success" : "text-destructive",
                    )}
                  >
                    {entry.hours >= 0 ? "+" : ""}
                    {entry.hours}h
                  </td>
                  <td className="px-4 py-2.5 text-xs text-right font-mono text-foreground">
                    {entry.balanceAfter.toFixed(1)}h
                  </td>
                  <td className="px-4 py-2.5 text-xs text-foreground/80 max-w-xs truncate">
                    {entry.description}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {entry.grantedBy ?? "—"}
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-muted-foreground"
                  >
                    No ledger entries yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grant Modal */}
      <Dialog open={showGrantModal} onOpenChange={setShowGrantModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Grant PTO Hours</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Employee context badge */}
            <EntityContextBadge
              name={employeeName}
              role={employeeTitle}
              subtitle={`Current balance: ${employee.currentPTOBalance.toFixed(0)}h`}
              size="md"
            />
            <div className="space-y-1.5">
              <Label htmlFor="grant-hours-input">Hours to Grant</Label>
              <Input
                id="grant-hours-input"
                type="number"
                min="0.5"
                step="0.5"
                placeholder="e.g. 8"
                value={grantHours}
                onChange={(e) => setGrantHours(e.target.value)}
                data-ocid="input-grant-hours"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="grant-reason-input">Reason</Label>
              <Textarea
                id="grant-reason-input"
                placeholder="Reason for PTO grant (required)"
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                rows={3}
                data-ocid="input-grant-reason"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowGrantModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleGrant}
              disabled={!grantHours || !grantReason.trim()}
              data-ocid="btn-grant-confirm"
            >
              Grant Hours to {employeeName.split(" ")[0]}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Adjust Modal */}
      <Dialog open={showAdjustModal} onOpenChange={setShowAdjustModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Adjust PTO Balance</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Employee context badge */}
            <EntityContextBadge
              name={employeeName}
              role={employeeTitle}
              subtitle={`Current balance: ${employee.currentPTOBalance.toFixed(0)}h`}
              size="md"
            />
            <div className="p-3 rounded-lg bg-warning/8 border border-warning/20 text-xs text-warning">
              Use positive values to add hours, negative values to deduct.
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adjust-hours-input">Hours (+/-)</Label>
              <Input
                id="adjust-hours-input"
                type="number"
                step="0.5"
                placeholder="e.g. +8 or -4"
                value={adjustHours}
                onChange={(e) => setAdjustHours(e.target.value)}
                data-ocid="input-adjust-hours"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adjust-reason-input">Reason</Label>
              <Textarea
                id="adjust-reason-input"
                placeholder="Reason for balance adjustment (required)"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                rows={3}
                data-ocid="input-adjust-reason"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAdjustModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAdjust}
              disabled={!adjustHours || !adjustReason.trim()}
              data-ocid="btn-adjust-confirm"
            >
              Apply Adjustment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Compensation Sub-Tab ────────────────────────────────────────────────────────

function CompensationTab({ employee }: { employee: EmployeeHRProfile }) {
  const { addCompensationRecord } = useHR();
  const { user } = useAuth();
  const [showAddModal, setShowAddModal] = useState(false);
  const [rate, setRate] = useState("");
  const [rateType, setRateType] = useState<"hourly" | "salary" | "contract">(
    "hourly",
  );
  const [effectiveDate, setEffectiveDate] = useState("");
  const [reason, setReason] = useState("");

  const isAdmin = user?.role === "admin";
  const history = [...employee.compensationHistory].sort(
    (a, b) =>
      new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime(),
  );
  const latest = history[0];

  const empInfo = getEmployeeDisplay(employee.userId);
  const employeeName = empInfo.name;

  function handleAdd() {
    const r = Number.parseFloat(rate);
    if (!r || !effectiveDate || !reason.trim()) return;
    addCompensationRecord({
      employeeId: employee.id,
      rateType,
      rate: r,
      effectiveDate,
      reason,
      approvedBy: user?.name ?? "Unknown",
    });
    setRate("");
    setEffectiveDate("");
    setReason("");
    setShowAddModal(false);
  }

  return (
    <div className="space-y-5">
      {/* Section context label */}
      <div className="flex items-center gap-2 pb-1 border-b border-border">
        <CreditCard className="size-4 text-accent" />
        <h4 className="text-sm font-semibold text-foreground">
          {employeeName.split(" ")[0]}&apos;s Compensation
        </h4>
      </div>

      {/* Current Rate Hero */}
      {latest && (
        <div className="p-5 rounded-xl bg-card border border-border">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-muted-foreground uppercase tracking-wider">
              Current Compensation
            </span>
            <Badge className="bg-success/15 text-success border-success/25 text-xs">
              Active
            </Badge>
          </div>
          <div className="text-4xl font-bold font-display text-foreground mt-2 kpi-value">
            {latest.rateType === "hourly"
              ? `$${latest.rate}/hr`
              : latest.rateType === "salary"
                ? `$${latest.rate.toLocaleString()}/yr`
                : `$${latest.rate}/hr contract`}
          </div>
          <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
            <span className="capitalize">{latest.rateType}</span>
            <span>·</span>
            <span>
              Effective{" "}
              {new Date(latest.effectiveDate).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </div>
        </div>
      )}

      {/* Actions */}
      {isAdmin && (
        <div className="flex justify-end">
          <Button
            size="sm"
            onClick={() => setShowAddModal(true)}
            className="text-xs"
            data-ocid="btn-add-compensation"
          >
            <Plus className="size-3 mr-1" />
            Add Compensation Change
          </Button>
        </div>
      )}

      {/* History Table */}
      <div className="rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50 border-b border-border">
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                Effective Date
              </th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                Rate
              </th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                Type
              </th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                Reason
              </th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                Approved By
              </th>
            </tr>
          </thead>
          <tbody>
            {history.map((rec, idx) => (
              <tr
                key={rec.id}
                className="border-b border-border/50 last:border-0 hover:bg-muted/20"
              >
                <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                  {new Date(rec.effectiveDate).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </td>
                <td className="px-4 py-2.5 text-xs font-mono font-semibold text-foreground">
                  <div className="flex items-center gap-1.5">
                    {idx === 0 ? (
                      <TrendingUp className="size-3 text-success" />
                    ) : idx > 0 && rec.rate < history[idx - 1].rate ? (
                      <TrendingDown className="size-3 text-destructive" />
                    ) : null}
                    {rec.rateType === "hourly"
                      ? `$${rec.rate}/hr`
                      : rec.rateType === "salary"
                        ? `$${rec.rate.toLocaleString()}/yr`
                        : `$${rec.rate}/hr`}
                  </div>
                </td>
                <td className="px-4 py-2.5 text-xs capitalize text-muted-foreground">
                  {rec.rateType}
                </td>
                <td className="px-4 py-2.5 text-xs text-foreground/80 max-w-xs truncate">
                  {rec.reason}
                </td>
                <td className="px-4 py-2.5 text-xs text-muted-foreground">
                  {rec.approvedBy}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Compensation Change</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="comp-rate-type-select">Rate Type</Label>
              <Select
                value={rateType}
                onValueChange={(v) => setRateType(v as typeof rateType)}
              >
                <SelectTrigger id="comp-rate-type-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hourly">Hourly</SelectItem>
                  <SelectItem value="salary">Annual Salary</SelectItem>
                  <SelectItem value="contract">Contract Rate</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="comp-rate-input">Rate ($)</Label>
              <Input
                id="comp-rate-input"
                type="number"
                placeholder={rateType === "salary" ? "e.g. 120000" : "e.g. 95"}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                data-ocid="input-comp-rate"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="comp-effective-date">Effective Date</Label>
              <Input
                id="comp-effective-date"
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                data-ocid="input-comp-date"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="comp-reason-input">Reason</Label>
              <Textarea
                id="comp-reason-input"
                placeholder="Reason for compensation change"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                data-ocid="input-comp-reason"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAdd}
              disabled={!rate || !effectiveDate || !reason.trim()}
              data-ocid="btn-comp-confirm"
            >
              Save Change
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Onboarding Sub-Tab ──────────────────────────────────────────────────────────

function OnboardingTab({ employee }: { employee: EmployeeHRProfile }) {
  const { onboardingChecklists, completeChecklistTask } = useHR();
  const { user } = useAuth();

  const checklist = onboardingChecklists.find(
    (cl) => cl.id === employee.onboardingChecklistId,
  );
  if (!checklist) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <BookOpen className="size-12 text-muted-foreground mb-3" />
        <p className="text-sm font-medium text-foreground">
          No onboarding checklist assigned
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          Create an onboarding checklist for this employee
        </p>
      </div>
    );
  }

  const statusColor: Record<string, string> = {
    completed: "text-success",
    in_progress: "text-warning",
    todo: "text-muted-foreground",
  };

  return (
    <div className="space-y-5">
      {/* Progress Ring + Header */}
      <div className="flex items-center gap-5 p-5 rounded-xl bg-card border border-border">
        <div className="relative size-20 shrink-0">
          <svg
            viewBox="0 0 80 80"
            className="size-20 -rotate-90"
            aria-label={`${checklist.completionPct}% complete`}
            role="img"
          >
            <circle
              cx="40"
              cy="40"
              r="32"
              fill="none"
              stroke="var(--border)"
              strokeWidth="8"
            />
            <circle
              cx="40"
              cy="40"
              r="32"
              fill="none"
              stroke="oklch(var(--accent))"
              strokeWidth="8"
              strokeDasharray={`${(checklist.completionPct / 100) * 201} 201`}
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-sm font-bold text-foreground font-display">
              {checklist.completionPct}%
            </span>
          </div>
        </div>
        <div>
          <h3 className="font-semibold text-foreground">
            {checklist.templateName}
          </h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            {checklist.tasks.filter((t) => t.status === "completed").length} of{" "}
            {checklist.tasks.length} tasks complete
          </p>
          <Progress
            value={checklist.completionPct}
            className="h-1.5 mt-2 w-40"
          />
        </div>
      </div>

      {/* Task List */}
      <div className="space-y-2">
        {checklist.tasks.map((task) => {
          const isComplete = task.status === "completed";
          const isOverdue =
            !isComplete && task.dueDate && new Date(task.dueDate) < new Date();
          return (
            <div
              key={task.id}
              className={cn(
                "flex items-start gap-3 p-3.5 rounded-lg border transition-colors",
                isComplete
                  ? "bg-success/5 border-success/15"
                  : isOverdue
                    ? "bg-destructive/5 border-destructive/15"
                    : "bg-muted/30 border-border/50 hover:bg-muted/50",
              )}
            >
              <button
                type="button"
                className={cn(
                  "size-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors",
                  isComplete
                    ? "bg-success border-success text-white"
                    : "border-border bg-background hover:border-success",
                )}
                onClick={() => {
                  if (!isComplete) {
                    completeChecklistTask(
                      checklist.id,
                      task.id,
                      user?.name ?? "Unknown",
                    );
                  }
                }}
                data-ocid={`btn-task-complete-${task.id}`}
                title={isComplete ? "Completed" : "Mark as complete"}
              >
                {isComplete && (
                  <svg
                    viewBox="0 0 12 12"
                    className="size-3 fill-current"
                    aria-hidden="true"
                  >
                    <path
                      d="M10 3L5 8.5 2 5.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={cn(
                      "text-sm font-medium",
                      isComplete
                        ? "line-through text-muted-foreground"
                        : "text-foreground",
                    )}
                  >
                    {task.title}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge className="text-xs bg-muted text-muted-foreground border-border capitalize">
                      {task.assignedTo}
                    </Badge>
                    {isOverdue && (
                      <Badge className="text-xs bg-destructive/10 text-destructive border-destructive/20">
                        Overdue
                      </Badge>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {task.description}
                </p>
                <div
                  className={cn(
                    "flex items-center gap-3 mt-1.5 text-xs",
                    statusColor[task.status] ?? "text-muted-foreground",
                  )}
                >
                  <span className="capitalize">
                    {task.status.replace("_", " ")}
                  </span>
                  {task.dueDate && (
                    <>
                      <span>·</span>
                      <span>
                        Due{" "}
                        {new Date(task.dueDate).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </>
                  )}
                  {task.completedBy && (
                    <>
                      <span>·</span>
                      <span>Completed by {task.completedBy}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Performance Sub-Tab ─────────────────────────────────────────────────────────

function PerformanceTab({ employee }: { employee: EmployeeHRProfile }) {
  const { performanceNotes, addPerformanceNote } = useHR();
  const { user } = useAuth();

  const [showAddModal, setShowAddModal] = useState(false);
  const [category, setCategory] = useState<PerformanceCategory>("positive");
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<"manager_only" | "hr_visible">(
    "manager_only",
  );

  const canView = user?.role === "admin" || user?.role === "project_manager";
  const canAdd = user?.role === "admin" || user?.role === "project_manager";

  const notes = performanceNotes
    .filter((n) => n.employeeId === employee.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  function handleAdd() {
    if (!content.trim()) return;
    addPerformanceNote({
      employeeId: employee.id,
      authorId: user?.id ?? "unknown",
      authorName: user?.name ?? "Unknown",
      date: new Date().toISOString().slice(0, 10),
      category,
      content,
      visibility,
    });
    setContent("");
    setCategory("positive");
    setVisibility("manager_only");
    setShowAddModal(false);
  }

  if (!canView) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Shield className="size-12 text-muted-foreground mb-3" />
        <p className="text-sm font-medium text-foreground">
          Performance notes are manager-visible only
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {canAdd && (
        <div className="flex justify-end">
          <Button
            size="sm"
            onClick={() => setShowAddModal(true)}
            className="text-xs"
            data-ocid="btn-add-perf-note"
          >
            <Plus className="size-3 mr-1" />
            Add Note
          </Button>
        </div>
      )}

      {notes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <BookOpen className="size-12 text-muted-foreground mb-3" />
          <p className="text-sm font-medium text-foreground">
            No performance notes yet
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Add a note to start tracking performance
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <Card key={note.id} className="bg-card border-border">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2.5">
                    <Badge
                      className={cn(
                        "text-xs border capitalize",
                        PERF_BADGE[note.category],
                      )}
                    >
                      {note.category}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {note.visibility === "hr_visible"
                        ? "HR Visible"
                        : "Manager Only"}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(note.date).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </span>
                </div>
                <p className="text-sm text-foreground leading-relaxed">
                  {note.content}
                </p>
                <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>by {note.authorName}</span>
                  {note.reviewCycleId && (
                    <>
                      <span>·</span>
                      <span className="text-accent">{note.reviewCycleId}</span>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Performance Note</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="perf-category-select">Category</Label>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as PerformanceCategory)}
              >
                <SelectTrigger id="perf-category-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="positive">Positive</SelectItem>
                  <SelectItem value="constructive">Constructive</SelectItem>
                  <SelectItem value="disciplinary">Disciplinary</SelectItem>
                  <SelectItem value="general">General</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="perf-content-textarea">Note</Label>
              <Textarea
                id="perf-content-textarea"
                placeholder="Write your performance note here..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={4}
                data-ocid="input-perf-content"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="perf-visibility-select">Visibility</Label>
              <Select
                value={visibility}
                onValueChange={(v) => setVisibility(v as typeof visibility)}
              >
                <SelectTrigger id="perf-visibility-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manager_only">Manager Only</SelectItem>
                  <SelectItem value="hr_visible">HR Visible</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAdd}
              disabled={!content.trim()}
              data-ocid="btn-perf-confirm"
            >
              Save Note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Compliance Sub-Tab ──────────────────────────────────────────────────────────

function ComplianceTab({ employee }: { employee: EmployeeHRProfile }) {
  const { complianceDocuments, addComplianceDoc } = useHR();
  const { user } = useAuth();

  const [showAddModal, setShowAddModal] = useState(false);
  const [docType, setDocType] = useState<
    | "w4"
    | "i9"
    | "nda"
    | "certification"
    | "contract"
    | "handbook_ack"
    | "other"
  >("certification");
  const [fileName, setFileName] = useState("");
  const [expiryDate, setExpiryDate] = useState("");

  const canManage = user?.role === "admin" || user?.role === "project_manager";
  const docs = complianceDocuments.filter((d) => d.employeeId === employee.id);

  const statusStyle: Record<string, string> = {
    active: "bg-success/15 text-success border-success/25",
    expiring_soon: "bg-warning/15 text-warning border-warning/25",
    expired: "bg-destructive/10 text-destructive border-destructive/20",
  };

  function handleAdd() {
    if (!fileName.trim()) return;
    addComplianceDoc({
      employeeId: employee.id,
      docType,
      fileName,
      uploadedBy: user?.name ?? "Unknown",
      uploadedAt: new Date().toISOString(),
      expiryDate: expiryDate || undefined,
      expiryAlertDays: 30,
    });
    setFileName("");
    setExpiryDate("");
    setDocType("certification");
    setShowAddModal(false);
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button
            size="sm"
            onClick={() => setShowAddModal(true)}
            className="text-xs"
            data-ocid="btn-add-compliance-doc"
          >
            <Plus className="size-3 mr-1" />
            Upload Document
          </Button>
        </div>
      )}

      {docs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FileText className="size-12 text-muted-foreground mb-3" />
          <p className="text-sm font-medium text-foreground">
            No compliance documents
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Upload W-4, I-9, certifications, and more
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {docs.map((doc) => {
            const isExpired = doc.status === "expired";
            const isExpiringSoon = doc.status === "expiring_soon";
            return (
              <div
                key={doc.id}
                className={cn(
                  "flex items-center justify-between p-3.5 rounded-lg border",
                  isExpired
                    ? "bg-destructive/5 border-destructive/20"
                    : isExpiringSoon
                      ? "bg-warning/5 border-warning/20"
                      : "bg-muted/30 border-border/50",
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText
                    className={cn(
                      "size-5 shrink-0",
                      isExpired
                        ? "text-destructive"
                        : isExpiringSoon
                          ? "text-warning"
                          : "text-muted-foreground",
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {doc.fileName}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                      <span className="uppercase">
                        {doc.docType.replace("_", " ")}
                      </span>
                      <span>·</span>
                      <span>
                        Uploaded{" "}
                        {new Date(doc.uploadedAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                      {doc.expiryDate && (
                        <>
                          <span>·</span>
                          <span
                            className={
                              isExpired
                                ? "text-destructive font-medium"
                                : isExpiringSoon
                                  ? "text-warning font-medium"
                                  : ""
                            }
                          >
                            Expires{" "}
                            {new Date(doc.expiryDate).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            )}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    className={cn("text-xs border", statusStyle[doc.status])}
                  >
                    {doc.status.replace("_", " ")}
                  </Badge>
                  {(isExpired || isExpiringSoon) && (
                    <AlertTriangle
                      className={cn(
                        "size-4",
                        isExpired ? "text-destructive" : "text-warning",
                      )}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Upload Compliance Document</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="doc-type-select">Document Type</Label>
              <Select
                value={docType}
                onValueChange={(v) => setDocType(v as typeof docType)}
              >
                <SelectTrigger id="doc-type-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="w4">W-4</SelectItem>
                  <SelectItem value="i9">I-9</SelectItem>
                  <SelectItem value="nda">NDA</SelectItem>
                  <SelectItem value="certification">Certification</SelectItem>
                  <SelectItem value="contract">Contract</SelectItem>
                  <SelectItem value="handbook_ack">
                    Handbook Acknowledgment
                  </SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-filename-input">File Name</Label>
              <Input
                id="doc-filename-input"
                placeholder="e.g. John_Doe_I9_2025.pdf"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                data-ocid="input-doc-filename"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-expiry-input">Expiry Date (optional)</Label>
              <Input
                id="doc-expiry-input"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                data-ocid="input-doc-expiry"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAdd}
              disabled={!fileName.trim()}
              data-ocid="btn-doc-confirm"
            >
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Employee Time Entries Modal ────────────────────────────────────────────────

function EmployeeTimeEntriesModal({
  employee,
  open,
  onClose,
}: {
  employee: EmployeeHRProfile;
  open: boolean;
  onClose: () => void;
}) {
  const backendService = useBackendService();
  const timeEntriesStore = useTimeEntriesStore();
  const empInfo = getEmployeeDisplay(employee.userId);
  const employeeUserId = employee.userId;
  const employeeName = empInfo.name;
  const cachedData = timeEntriesStore.data;

  const [entries, setEntries] = useState<(BackendTimeEntry | StoreTimeEntry)[]>(
    [],
  );
  const [loading, setLoading] = useState(false);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    try {
      const backendEntries =
        await backendService.getTimeEntriesByUser(employeeUserId);
      if (backendEntries.length > 0) {
        setEntries(backendEntries as BackendTimeEntry[]);
      } else {
        const cached = cachedData.filter(
          (e) =>
            e.userId === employeeUserId ||
            (e as StoreTimeEntry).userName === employeeName,
        );
        setEntries(cached);
      }
    } catch {
      const cached = cachedData.filter(
        (e) =>
          e.userId === employeeUserId ||
          (e as StoreTimeEntry).userName === employeeName,
      );
      setEntries(cached);
    } finally {
      setLoading(false);
    }
  }, [backendService, employeeUserId, employeeName, cachedData]);

  useEffect(() => {
    if (open) fetchEntries();
  }, [open, fetchEntries]);

  const totalHours = entries.reduce((sum, e) => sum + e.hours, 0);
  const billableHours = entries
    .filter((e) => {
      const be = e as BackendTimeEntry;
      const se = e as StoreTimeEntry;
      return typeof be.billable === "boolean"
        ? be.billable
        : se.billableHours > 0;
    })
    .reduce((sum, e) => sum + e.hours, 0);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="size-4 text-primary" />
            Time Entries — {empInfo.name}
          </DialogTitle>
        </DialogHeader>

        <div className="flex gap-4 mb-1">
          <div className="flex-1 p-3 rounded-lg bg-muted/40 text-center">
            <div className="text-xl font-bold font-display text-foreground">
              {totalHours.toFixed(1)}h
            </div>
            <div className="text-xs text-muted-foreground">Total Hours</div>
          </div>
          <div className="flex-1 p-3 rounded-lg bg-primary/8 border border-primary/20 text-center">
            <div className="text-xl font-bold font-display text-primary">
              {billableHours.toFixed(1)}h
            </div>
            <div className="text-xs text-muted-foreground">Billable</div>
          </div>
          <div className="flex-1 p-3 rounded-lg bg-muted/40 text-center">
            <div className="text-xl font-bold font-display text-foreground">
              {entries.length}
            </div>
            <div className="text-xs text-muted-foreground">Entries</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto rounded-lg border border-border">
          {loading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-md" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-16 text-center"
              data-ocid="time-entries-empty"
            >
              <Clock className="size-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-foreground">
                No time entries found
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                No entries logged for {empInfo.name}
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/50 border-b border-border sticky top-0">
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Date
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Project
                  </th>
                  <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Hours
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Status
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Notes
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...entries]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((entry) => {
                    const be = entry as BackendTimeEntry;
                    const se = entry as StoreTimeEntry;
                    const notes = be.description || se.notes || "—";
                    const projectDisplay =
                      be.projectId || se.projectName || se.projectId || "—";
                    const statusVal = be.status || se.status || "draft";
                    return (
                      <tr
                        key={entry.id}
                        className="border-b border-border/50 last:border-0 hover:bg-muted/20"
                      >
                        <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                          {be.date || se.date}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-foreground max-w-[140px] truncate">
                          {projectDisplay}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-right font-mono font-semibold text-foreground">
                          {entry.hours}h
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            className={cn(
                              "text-xs border",
                              statusVal === "approved"
                                ? "bg-success/15 text-success border-success/25"
                                : statusVal === "submitted"
                                  ? "bg-primary/15 text-primary border-primary/25"
                                  : "bg-muted text-muted-foreground border-border",
                            )}
                          >
                            {statusVal}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-[180px] truncate">
                          {notes}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="btn-close-time-entries"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Employee Expenses Modal ────────────────────────────────────────────────────

function EmployeeExpensesModal({
  employee,
  open,
  onClose,
}: {
  employee: EmployeeHRProfile;
  open: boolean;
  onClose: () => void;
}) {
  const backendService = useBackendService();
  const expensesStore = useExpensesStore();
  const { user } = useAuth();
  const empInfo = getEmployeeDisplay(employee.userId);
  const employeeUserId = employee.userId;
  const employeeName = empInfo.name;
  const firmId = user?.firmId ?? "firm-1";
  const cachedData = expensesStore.data;

  const [expenses, setExpenses] = useState<BackendExpense[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const all = await backendService.listExpensesByFirm(firmId);
      const filtered = all.filter(
        (e) =>
          e.employeeId === employeeUserId || e.employeeName === employeeName,
      );
      if (filtered.length > 0) {
        setExpenses(filtered as BackendExpense[]);
      } else {
        const cached = cachedData.filter(
          (e) =>
            e.employeeId === employeeUserId || e.employeeName === employeeName,
        );
        setExpenses(cached as unknown as BackendExpense[]);
      }
    } catch {
      const cached = cachedData.filter(
        (e) =>
          e.employeeId === employeeUserId || e.employeeName === employeeName,
      );
      setExpenses(cached as unknown as BackendExpense[]);
    } finally {
      setLoading(false);
    }
  }, [backendService, firmId, employeeUserId, employeeName, cachedData]);

  useEffect(() => {
    if (open) fetchExpenses();
  }, [open, fetchExpenses]);

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DollarSign className="size-4 text-primary" />
            Expenses — {empInfo.name}
          </DialogTitle>
        </DialogHeader>

        <div className="flex gap-4 mb-1">
          <div className="flex-1 p-3 rounded-lg bg-muted/40 text-center">
            <div className="text-xl font-bold font-display text-foreground">
              {expenses.length}
            </div>
            <div className="text-xs text-muted-foreground">Total Expenses</div>
          </div>
          <div className="flex-1 p-3 rounded-lg bg-primary/8 border border-primary/20 text-center">
            <div className="text-xl font-bold font-display text-primary">
              ${totalAmount.toFixed(2)}
            </div>
            <div className="text-xs text-muted-foreground">Total Amount</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto rounded-lg border border-border">
          {loading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-md" />
              ))}
            </div>
          ) : expenses.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-16 text-center"
              data-ocid="expenses-empty"
            >
              <DollarSign className="size-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-foreground">
                No expenses found
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                No expenses recorded for {empInfo.name}
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/50 border-b border-border sticky top-0">
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Date
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Category
                  </th>
                  <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Amount
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Status
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Description
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...expenses]
                  .sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
                  .map((exp) => {
                    const be = exp as BackendExpense;
                    const dateDisplay = be.createdAt
                      ? new Date(
                          Number(be.createdAt) / 1_000_000,
                        ).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "—";
                    const categoryDisplay = String(be.category ?? "—")
                      .toLowerCase()
                      .replace(/_/g, " ");
                    const statusDisplay = String(be.status ?? "Draft");
                    return (
                      <tr
                        key={exp.id}
                        className="border-b border-border/50 last:border-0 hover:bg-muted/20"
                      >
                        <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                          {dateDisplay}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-foreground capitalize">
                          {categoryDisplay}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-right font-mono font-semibold text-foreground">
                          ${exp.amount.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            className={cn(
                              "text-xs border",
                              statusDisplay === "Approved" ||
                                statusDisplay === "approved"
                                ? "bg-success/15 text-success border-success/25"
                                : statusDisplay === "Submitted" ||
                                    statusDisplay === "submitted"
                                  ? "bg-primary/15 text-primary border-primary/25"
                                  : "bg-muted text-muted-foreground border-border",
                            )}
                          >
                            {statusDisplay}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-[180px] truncate">
                          {exp.description || "—"}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="btn-close-expenses"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Employee Projects Modal ────────────────────────────────────────────────────

function EmployeeProjectsModal({
  employee,
  open,
  onClose,
}: {
  employee: EmployeeHRProfile;
  open: boolean;
  onClose: () => void;
}) {
  const projectsStore = useProjectsStore();
  const empInfo = getEmployeeDisplay(employee.userId);

  // Find projects where this employee has allocations (stored in projects or allocations)
  // Use projectsStore and filter by any allocation referencing this userId
  const employeeProjects = projectsStore.data.filter((p) => {
    // Check if project has allocations for this employee
    const allocs = (p as unknown as { allocations?: { userId: string }[] })
      .allocations;
    if (allocs) {
      return allocs.some((a) => a.userId === employee.userId);
    }
    // Fallback: check projectManagerId or if employee is in team
    return (
      (p as unknown as { projectManagerId?: string }).projectManagerId ===
        employee.userId || p.managerId === employee.userId
    );
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Briefcase className="size-4 text-primary" />
            Projects — {empInfo.name}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto rounded-lg border border-border">
          {employeeProjects.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-16 text-center"
              data-ocid="projects-empty"
            >
              <Briefcase className="size-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-foreground">
                No project assignments found
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {empInfo.name} has no projects with tracked allocations
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/50">
              {employeeProjects.map((project) => (
                <div key={project.id} className="p-4 hover:bg-muted/20">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {project.name}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {project.clientName}
                      </p>
                    </div>
                    <Badge
                      className={cn(
                        "text-xs border shrink-0",
                        project.status === "active"
                          ? "bg-success/15 text-success border-success/25"
                          : "bg-muted text-muted-foreground border-border",
                      )}
                    >
                      {project.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="btn-close-projects"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Employee PTO Modal ────────────────────────────────────────────────────────

function EmployeePTOModal({
  employee,
  open,
  onClose,
}: {
  employee: EmployeeHRProfile;
  open: boolean;
  onClose: () => void;
}) {
  const backendService = useBackendService();
  const ptoStore = usePTOStore();
  const { user } = useAuth();
  const empInfo = getEmployeeDisplay(employee.userId);
  const employeeUserId = employee.userId;
  const firmId = user?.firmId ?? "firm-1";

  const [requests, setRequests] = useState<
    ReturnType<typeof usePTOStore>["data"]
  >([]);
  const [loading, setLoading] = useState(false);

  const fetchPTO = useCallback(async () => {
    setLoading(true);
    try {
      const all = await backendService.listPTOByFirm(firmId);
      const filtered = all.filter((r) => r.employeeId === employeeUserId);
      if (filtered.length > 0) {
        setRequests(filtered as ReturnType<typeof usePTOStore>["data"]);
      } else {
        setRequests(
          ptoStore.data.filter((r) => r.employeeId === employeeUserId),
        );
      }
    } catch {
      setRequests(ptoStore.data.filter((r) => r.employeeId === employeeUserId));
    } finally {
      setLoading(false);
    }
  }, [backendService, firmId, employeeUserId, ptoStore.data]);

  useEffect(() => {
    if (open) fetchPTO();
  }, [open, fetchPTO]);

  const statusBadge: Record<string, string> = {
    Submitted: "bg-primary/15 text-primary border-primary/25",
    Approved: "bg-success/15 text-success border-success/25",
    Rejected: "bg-destructive/10 text-destructive border-destructive/20",
    Draft: "bg-muted text-muted-foreground border-border",
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="size-4 text-primary" />
            PTO History — {empInfo.name}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto rounded-lg border border-border">
          {loading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-md" />
              ))}
            </div>
          ) : requests.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center py-16 text-center"
              data-ocid="pto-history-empty"
            >
              <Calendar className="size-10 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-foreground">
                No PTO records found
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                No PTO requests recorded for {empInfo.name}
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/50 border-b border-border sticky top-0">
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Dates
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Type
                  </th>
                  <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Days
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Status
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    Notes
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...requests]
                  .sort((a, b) => b.startDate.localeCompare(a.startDate))
                  .map((req) => {
                    const start = new Date(req.startDate);
                    const end = new Date(req.endDate);
                    const days =
                      (req as { days?: number }).days ??
                      Math.ceil((end.getTime() - start.getTime()) / 86400000) +
                        1;
                    const sameDay = req.startDate === req.endDate;
                    const statusStr = String(req.status);
                    return (
                      <tr
                        key={req.id}
                        className="border-b border-border/50 last:border-0 hover:bg-muted/20"
                      >
                        <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                          {sameDay
                            ? start.toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })
                            : `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-foreground capitalize">
                          {String(req.ptoType)
                            .replace(/([A-Z])/g, " $1")
                            .trim()}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-right font-mono font-semibold text-foreground">
                          {days}d
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            className={cn(
                              "text-xs border",
                              statusBadge[statusStr] ??
                                "bg-muted text-muted-foreground border-border",
                            )}
                          >
                            {statusStr}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-[160px] truncate">
                          {req.notes || "—"}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="btn-close-pto-history"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Employee Detail Panel ───────────────────────────────────────────────────────

function EmployeeDetailPanel({
  employee,
  onClose,
}: {
  employee: EmployeeHRProfile;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState("profile");
  const [showEditModal, setShowEditModal] = useState(false);
  const [showTimeEntriesModal, setShowTimeEntriesModal] = useState(false);
  const [showExpensesModal, setShowExpensesModal] = useState(false);
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showPTOModal, setShowPTOModal] = useState(false);

  const empInfo = getEmployeeDisplay(employee.userId);
  const employeeName = empInfo.name;
  const employeeTitle = empInfo.title;

  const role = user?.role;
  const isAdmin = role === "admin";
  const isPrincipal = role === "principal";
  const isPM = role === "project_manager";
  const isHR = role === "hr";
  const isStaff = role === "staff";

  // Who can open the edit modal and with what kind
  const canAdminEdit = isAdmin || isPrincipal || isHR;
  const canPMEdit = isPM;
  const canEdit = canAdminEdit || canPMEdit;
  // Staff sees only their own profile with no edit
  const isOwnProfile = user?.id === employee.userId;

  const showEdit = canEdit && (!isStaff || isOwnProfile);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col h-full bg-card border-l border-border"
    >
      {/* Role-scoped edit modals */}
      {canAdminEdit && (
        <AdminEditModal
          employee={employee}
          open={showEditModal && canAdminEdit}
          onClose={() => setShowEditModal(false)}
        />
      )}
      {canPMEdit && (
        <PMEditModal
          employee={employee}
          open={showEditModal && canPMEdit}
          onClose={() => setShowEditModal(false)}
        />
      )}

      {/* Scoped data modals */}
      <EmployeeTimeEntriesModal
        employee={employee}
        open={showTimeEntriesModal}
        onClose={() => setShowTimeEntriesModal(false)}
      />
      <EmployeeExpensesModal
        employee={employee}
        open={showExpensesModal}
        onClose={() => setShowExpensesModal(false)}
      />
      <EmployeeProjectsModal
        employee={employee}
        open={showProjectsModal}
        onClose={() => setShowProjectsModal(false)}
      />
      <EmployeePTOModal
        employee={employee}
        open={showPTOModal}
        onClose={() => setShowPTOModal(false)}
      />

      {/* Header */}
      <div className="p-5 border-b border-border bg-card">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <EmployeeAvatar name={employeeName} size="lg" />
            <div>
              <h3 className="font-semibold text-foreground text-lg leading-tight">
                {employeeName}
              </h3>
              <p className="text-sm text-muted-foreground">{employeeTitle}</p>
              <div className="flex items-center gap-2 mt-1">
                <Badge
                  className={cn(
                    "text-xs border",
                    STATUS_BADGE[employee.employmentStatus],
                  )}
                >
                  {employee.employmentStatus.replace("_", " ")}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {employee.employeeId}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {showEdit && (
              <Button
                size="sm"
                variant="outline"
                className="text-xs h-8"
                data-ocid="btn-edit-employee"
                aria-label={`Edit ${employeeName}'s profile`}
                onClick={() => setShowEditModal(true)}
              >
                {canPMEdit
                  ? `Manage ${employeeName.split(" ")[0]}`
                  : `Edit ${employeeName.split(" ")[0]}`}
              </Button>
            )}
            <button
              type="button"
              className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              onClick={onClose}
              data-ocid="btn-close-employee-panel"
              aria-label="Close employee panel"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </div>

        {/* Quick stats */}
        <div className="grid grid-cols-3 gap-2">
          <div className="text-center p-2 rounded-lg bg-muted/40">
            <div className="text-lg font-bold font-display text-foreground">
              {employee.currentPTOBalance.toFixed(0)}h
            </div>
            <div className="text-xs text-muted-foreground">PTO Balance</div>
          </div>
          <div className="text-center p-2 rounded-lg bg-muted/40">
            <div className="text-lg font-bold font-display text-foreground">
              {employee.ytdUsed}h
            </div>
            <div className="text-xs text-muted-foreground">YTD Used</div>
          </div>
          <div className="text-center p-2 rounded-lg bg-muted/40">
            <div className="text-lg font-bold font-display text-foreground">
              {employee.department.split(" ")[0]}
            </div>
            <div className="text-xs text-muted-foreground">Dept</div>
          </div>
        </div>

        {/* Quick action buttons — scoped to this employee */}
        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={() => setShowTimeEntriesModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted/50 border border-border text-xs text-foreground hover:bg-muted transition-colors min-h-[36px]"
            data-ocid={`btn-employee-view-time-${employee.id}`}
          >
            <Clock className="size-3.5" /> View Time Entries
          </button>
          <button
            type="button"
            onClick={() => setShowExpensesModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted/50 border border-border text-xs text-foreground hover:bg-muted transition-colors min-h-[36px]"
            data-ocid={`btn-employee-view-expenses-${employee.id}`}
          >
            <DollarSign className="size-3.5" /> View Expenses
          </button>
          <button
            type="button"
            onClick={() => setShowProjectsModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent/10 border border-accent/20 text-xs text-accent hover:bg-accent/20 transition-colors min-h-[36px]"
            data-ocid={`btn-employee-view-projects-${employee.id}`}
          >
            <FolderOpen className="size-3.5" /> View Projects
          </button>
          <button
            type="button"
            onClick={() => setShowPTOModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success/10 border border-success/20 text-xs text-success hover:bg-success/20 transition-colors min-h-[36px]"
            data-ocid={`btn-employee-view-pto-${employee.id}`}
          >
            <Calendar className="size-3.5" /> View PTO History
          </button>
        </div>
      </div>

      {/* Sub-tabs — scrollable on mobile */}
      <Tabs
        value={activeSubTab}
        onValueChange={setActiveSubTab}
        className="flex flex-col flex-1 min-h-0"
      >
        <div className="border-b border-border bg-muted/20 px-2">
          <div
            className="overflow-x-auto"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            <TabsList className="h-10 bg-transparent gap-0 p-0 flex-nowrap w-max min-w-full">
              {[
                { id: "profile", label: "Profile", icon: UserCircle },
                {
                  id: "approved_pto",
                  label: "Approved PTO",
                  icon: CalendarCheck2,
                },
                { id: "pto", label: "PTO Ledger", icon: Calendar },
                { id: "comp", label: "Comp", icon: CreditCard },
                { id: "onboarding", label: "Onboarding", icon: CheckCircle2 },
                { id: "performance", label: "Perf", icon: TrendingUp },
                { id: "compliance", label: "Docs", icon: Shield },
                { id: "audit", label: "Audit", icon: History },
              ].map(({ id, label, icon: Icon }) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="text-xs px-3 h-10 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary whitespace-nowrap shrink-0"
                  data-ocid={`tab-employee-${id}`}
                >
                  <Icon className="size-3 mr-1" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <TabsContent value="profile" className="mt-0">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">
                    Hire Date
                  </p>
                  <p className="text-sm font-medium text-foreground">
                    {new Date(employee.hireDate).toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">
                    Department
                  </p>
                  <p className="text-sm font-medium text-foreground">
                    {employee.department}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">
                    Cost Center
                  </p>
                  <p className="text-sm font-medium text-foreground">
                    {employee.costCenter}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Manager</p>
                  <p className="text-sm font-medium text-foreground">
                    {employee.managerId
                      ? getEmployeeDisplay(employee.managerId).name
                      : "—"}
                  </p>
                </div>
              </div>
              <Separator />
              <div>
                <p className="text-xs text-muted-foreground mb-2 font-semibold uppercase tracking-wider">
                  Emergency Contact
                </p>
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-foreground">
                    {employee.emergencyContact.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {employee.emergencyContact.relationship}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {employee.emergencyContact.phone}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {employee.emergencyContact.email}
                  </p>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="approved_pto" className="mt-0">
            <ApprovedPTOTab employee={employee} />
          </TabsContent>

          <TabsContent value="pto" className="mt-0">
            <PTOLedgerTab employee={employee} />
          </TabsContent>

          <TabsContent value="comp" className="mt-0">
            <CompensationTab employee={employee} />
          </TabsContent>

          <TabsContent value="onboarding" className="mt-0">
            <OnboardingTab employee={employee} />
          </TabsContent>

          <TabsContent value="performance" className="mt-0">
            <PerformanceTab employee={employee} />
          </TabsContent>

          <TabsContent value="compliance" className="mt-0">
            <ComplianceTab employee={employee} />
          </TabsContent>

          <TabsContent value="audit" className="mt-0">
            <AuditTimeline
              entityType="employee_hr_profile"
              entityId={employee.id}
              title="Employee Change History"
              maxHeight="500px"
            />
          </TabsContent>
        </div>
      </Tabs>
    </motion.div>
  );
}

// ─── Main Employees Tab ──────────────────────────────────────────────────────────

export function HREmployeesTab() {
  const { employeeProfiles, addEmployeeProfile } = useHR();
  const { user } = useAuth();

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add employee form state
  const [newName, setNewName] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDept, setNewDept] = useState("");
  const [newHireDate, setNewHireDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [newStatus, setNewStatus] =
    useState<EmployeeHRProfile["employmentStatus"]>("active");

  const isAdmin = user?.role === "admin";
  const isPM = user?.role === "project_manager";

  function handleAddEmployee() {
    if (!newTitle || !newDept) return;
    const newId = `user-${Date.now()}`;
    const employeeId = `EMP-${String(employeeProfiles.length + 1).padStart(4, "0")}`;
    addEmployeeProfile({
      userId: newId,
      employeeId,
      hireDate: newHireDate,
      employmentStatus: newStatus,
      jobTitle: newTitle,
      department: newDept,
      managerId: user?.id ?? "user-1",
      costCenter: "CC-100",
      ptoPolicy: "policy-standard",
      currentPTOBalance: 120,
      ytdAccrued: 0,
      ytdUsed: 0,
      carryOverHours: 0,
      compensationHistory: [],
      emergencyContact: { name: "", relationship: "", phone: "", email: "" },
    });
    setNewName("");
    setNewTitle("");
    setNewDept("");
    setNewHireDate(new Date().toISOString().slice(0, 10));
    setNewStatus("active");
    setShowAddModal(false);
    toast.success("Employee added successfully.");
  }

  const visibleProfiles = isAdmin
    ? employeeProfiles
    : isPM
      ? employeeProfiles.filter(
          (ep) => ep.managerId === user?.id || ep.userId === user?.id,
        )
      : employeeProfiles.filter((ep) => ep.userId === user?.id);

  const filtered = visibleProfiles.filter((ep) => {
    if (!search) return true;
    const info = getEmployeeDisplay(ep.userId);
    const name = info.name;
    return (
      name.toLowerCase().includes(search.toLowerCase()) ||
      ep.jobTitle.toLowerCase().includes(search.toLowerCase()) ||
      ep.department.toLowerCase().includes(search.toLowerCase())
    );
  });

  const selected = filtered.find((ep) => ep.id === selectedId) ?? null;

  return (
    <div
      className="flex flex-col md:flex-row h-full min-h-[600px]"
      data-ocid="employees-tab"
    >
      {/* Add Employee Modal */}
      {(isAdmin || isPM) && (
        <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Add New Employee</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-emp-name">Full Name</Label>
                <Input
                  id="new-emp-name"
                  placeholder="e.g. Jordan Lee"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  data-ocid="input-new-emp-name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-emp-title">Job Title</Label>
                <Input
                  id="new-emp-title"
                  placeholder="e.g. Senior Architect"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  data-ocid="input-new-emp-title"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-emp-dept">Department</Label>
                <Input
                  id="new-emp-dept"
                  placeholder="e.g. Structural Engineering"
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  data-ocid="input-new-emp-dept"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-emp-hire">Hire Date</Label>
                <Input
                  id="new-emp-hire"
                  type="date"
                  value={newHireDate}
                  onChange={(e) => setNewHireDate(e.target.value)}
                  data-ocid="input-new-emp-hire-date"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-emp-status">Status</Label>
                <Select
                  value={newStatus}
                  onValueChange={(v) =>
                    setNewStatus(v as EmployeeHRProfile["employmentStatus"])
                  }
                >
                  <SelectTrigger
                    id="new-emp-status"
                    data-ocid="select-new-emp-status"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="on_leave">On Leave</SelectItem>
                    <SelectItem value="offboarding">Offboarding</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowAddModal(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleAddEmployee}
                disabled={!newTitle || !newDept}
                data-ocid="btn-confirm-add-employee"
              >
                Add Employee
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Left: Employee List */}
      <div
        className={cn(
          "flex flex-col border-b md:border-b-0 md:border-r border-border bg-background",
          selected ? "hidden md:flex md:w-80 md:shrink-0" : "flex-1",
        )}
      >
        {/* Search */}
        <div className="p-4 border-b border-border">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              placeholder="Search employees..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
              data-ocid="input-employee-search"
            />
          </div>
          <div className="flex items-center justify-between mt-2">
            <span className="text-xs text-muted-foreground">
              {filtered.length} employee{filtered.length !== 1 ? "s" : ""}
            </span>
            {(isAdmin || isPM) && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1.5"
                onClick={() => setShowAddModal(true)}
                data-ocid="btn-add-employee"
              >
                <Plus className="size-3" /> Add Employee
              </Button>
            )}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {filtered.map((ep) => {
            const info = getEmployeeDisplay(ep.userId);
            const name = info.name;
            const isSelected = ep.id === selectedId;
            const isLowBalance = ep.currentPTOBalance < 20;
            return (
              <button
                type="button"
                key={ep.id}
                className={cn(
                  "w-full flex items-center gap-3 p-4 border-b border-border/50 hover:bg-muted/40 transition-colors text-left",
                  isSelected && "bg-primary/8 border-l-2 border-l-primary",
                )}
                onClick={() => setSelectedId(isSelected ? null : ep.id)}
                data-ocid={`btn-employee-${ep.id}`}
              >
                <EmployeeAvatar name={name} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-semibold text-foreground truncate">
                      {name}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {ep.jobTitle} · {ep.department}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge
                      className={cn(
                        "text-xs border py-0 px-1.5",
                        STATUS_BADGE[ep.employmentStatus],
                      )}
                    >
                      {ep.employmentStatus.replace("_", " ")}
                    </Badge>
                    <span
                      className={cn(
                        "text-xs font-medium",
                        isLowBalance
                          ? "text-destructive"
                          : "text-muted-foreground",
                      )}
                    >
                      {ep.currentPTOBalance.toFixed(0)}h PTO
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className={cn(
                    "size-4 text-muted-foreground shrink-0 transition-transform",
                    isSelected && "rotate-180",
                  )}
                />
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div
              className="flex flex-col items-center justify-center py-16 text-center px-6"
              data-ocid="employees-empty"
            >
              <Users className="size-12 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-foreground">
                No employees found
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Try a different search
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right: Detail Panel — full screen on mobile when selected */}
      {selected && (
        <div className="flex-1 overflow-hidden">
          <EmployeeDetailPanel
            employee={selected}
            onClose={() => setSelectedId(null)}
          />
        </div>
      )}

      {!selected && (
        <div className="hidden lg:flex flex-1 items-center justify-center text-center bg-muted/10">
          <div>
            <UserCircle className="size-16 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm font-medium text-muted-foreground">
              Select an employee to view details
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export { EmployeeAvatar, STATUS_BADGE };
