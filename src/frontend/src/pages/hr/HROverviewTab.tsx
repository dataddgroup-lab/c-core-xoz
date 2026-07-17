import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getEmployeeDisplay } from "@/constants/employees";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import type { EmployeeHRProfile } from "@/contexts/HRContext";
import { useHR } from "@/contexts/HRContext";
import { cn } from "@/lib/utils";
import { usePTOStore } from "@/store/appStore";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  FileWarning,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useMemo } from "react";

const HR_ENTITY_TYPES = new Set([
  "pto_policy",
  "pto_ledger",
  "employee_hr_profile",
  "compensation",
  "compliance_doc",
  "performance_note",
  "onboarding_task",
]);

function KPICard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendLabel,
  accent,
  delay,
}: {
  title: string;
  value: number | string;
  subtitle?: string;
  icon: React.ElementType;
  trend?: "up" | "down" | "neutral";
  trendLabel?: string;
  accent?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: delay ?? 0 }}
    >
      <Card className="bg-card border-border hover:border-accent/40 transition-colors duration-200">
        <CardContent className="p-4 md:p-5">
          <div className="flex items-start justify-between mb-3">
            <div
              className={cn(
                "size-9 md:size-10 rounded-xl flex items-center justify-center",
                accent ?? "bg-primary/10",
              )}
            >
              <Icon
                className={cn(
                  "size-4 md:size-5",
                  accent ? "text-inherit" : "text-primary",
                )}
              />
            </div>
            {trend && trendLabel && (
              <div
                className={cn(
                  "flex items-center gap-1 text-xs font-medium",
                  trend === "up"
                    ? "text-success"
                    : trend === "down"
                      ? "text-destructive"
                      : "text-muted-foreground",
                )}
              >
                {trend === "up" ? (
                  <TrendingUp className="size-3" />
                ) : trend === "down" ? (
                  <TrendingDown className="size-3" />
                ) : null}
                {trendLabel}
              </div>
            )}
          </div>
          <div className="text-2xl md:text-3xl font-bold text-foreground font-display kpi-value mb-1">
            {value}
          </div>
          <div className="text-sm font-medium text-foreground/80">{title}</div>
          {subtitle && (
            <div className="text-xs text-muted-foreground mt-0.5">
              {subtitle}
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

export function HROverviewTab({
  onGoToCompliance,
}: {
  onGoToCompliance: () => void;
}) {
  const { employeeProfiles, getExpiringDocuments, onboardingChecklists } =
    useHR();
  const { getRecentEntries } = useAudit();
  const { user } = useAuth();
  const ptoStore = usePTOStore();

  const isAdmin = user?.role === "admin";

  const visibleProfiles: EmployeeHRProfile[] = isAdmin
    ? employeeProfiles
    : employeeProfiles.filter(
        (ep) => ep.managerId === user?.id || ep.userId === user?.id,
      );

  // Collect the userIds visible to this role for PTO scoping
  const visibleUserIds = useMemo(
    () => new Set(visibleProfiles.map((p) => p.userId)),
    [visibleProfiles],
  );

  const active = visibleProfiles.filter(
    (p) => p.employmentStatus === "active",
  ).length;
  const onLeave = visibleProfiles.filter(
    (p) => p.employmentStatus === "on_leave",
  ).length;
  const offboarding = visibleProfiles.filter(
    (p) => p.employmentStatus === "offboarding",
  ).length;
  const total = visibleProfiles.length;

  const avgBalance =
    visibleProfiles.length > 0
      ? Math.round(
          visibleProfiles.reduce((s, p) => s + p.currentPTOBalance, 0) /
            visibleProfiles.length,
        )
      : 0;

  const lowBalance = visibleProfiles.filter(
    (p) => p.currentPTOBalance < 20,
  ).length;
  const totalGrantedThisMonth = 0;

  const expiring30 = getExpiringDocuments(30);
  const expiring60 = getExpiringDocuments(60);

  const visibleChecklists = isAdmin
    ? onboardingChecklists
    : onboardingChecklists.filter((cl) =>
        visibleProfiles.some((p) => p.id === cl.employeeId),
      );

  const obInProgress = visibleChecklists.filter(
    (cl) => cl.completionPct < 100,
  ).length;
  const avgCompletion =
    visibleChecklists.length > 0
      ? Math.round(
          visibleChecklists.reduce((s, cl) => s + cl.completionPct, 0) /
            visibleChecklists.length,
        )
      : 0;
  const overdueTasks = visibleChecklists
    .flatMap((cl) => cl.tasks)
    .filter(
      (t) =>
        t.status !== "completed" &&
        t.dueDate &&
        new Date(t.dueDate) < new Date(),
    ).length;

  // ── Real upcoming PTO from store — scoped by role ─────────────────────────
  const upcomingPTO = useMemo(() => {
    const now = new Date();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + 14);

    return ptoStore.data
      .filter((req) => {
        if (req.status !== "Approved") return false;
        if (!visibleUserIds.has(req.employeeId)) return false;
        const start = new Date(req.startDate);
        return start >= now && start <= cutoff;
      })
      .sort(
        (a, b) =>
          new Date(a.startDate).getTime() - new Date(b.startDate).getTime(),
      )
      .map((req) => {
        const start = new Date(req.startDate);
        const end = new Date(req.endDate);
        const days =
          Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) +
          1;
        const info = getEmployeeDisplay(req.employeeId);
        return {
          id: req.id,
          name: info.name,
          employeeId: req.employeeId,
          startDate: start.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          endDate: end.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          days,
          hours: days * 8,
          ptoType: req.ptoType,
          notes: req.notes,
        };
      });
  }, [ptoStore.data, visibleUserIds]);

  // ── Recently approved PTO (past 30 days) ─────────────────────────────────
  const recentlyApproved = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    return ptoStore.data
      .filter((req) => {
        if (req.status !== "Approved") return false;
        if (!visibleUserIds.has(req.employeeId)) return false;
        const resolvedAt = req.resolvedAt ? Number(req.resolvedAt) : null;
        if (!resolvedAt) return false;
        return new Date(resolvedAt) >= cutoff;
      })
      .sort((a, b) => Number(b.resolvedAt ?? 0) - Number(a.resolvedAt ?? 0))
      .slice(0, 3)
      .map((req) => {
        const info = getEmployeeDisplay(req.employeeId);
        return {
          id: req.id,
          name: info.name,
          ptoType: req.ptoType,
          startDate: req.startDate,
          endDate: req.endDate,
          approvedBy: req.managerName ?? "Manager",
        };
      });
  }, [ptoStore.data, visibleUserIds]);

  const hrAuditEntries = getRecentEntries(50)
    .filter((e) => HR_ENTITY_TYPES.has(e.entityType))
    .slice(0, 10);

  return (
    <div className="space-y-4 md:space-y-6 p-4 md:p-6">
      {/* Role-aware snapshot context */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/40 border border-border/50">
        <div className="size-2 rounded-full bg-success animate-pulse shrink-0" />
        <p className="text-xs text-muted-foreground font-medium">
          {isAdmin
            ? `Firm-wide HR snapshot as of ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
            : `HR snapshot for your team as of ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`}
        </p>
      </div>

      {/* KPI Row — 1 col on mobile, 2 on sm, 4 on lg */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <KPICard
          title="Total Employees"
          value={total}
          subtitle={`${active} active`}
          icon={Users}
          trend="up"
          trendLabel="+2 this month"
          accent="bg-primary/10 text-primary"
          delay={0}
        />
        <KPICard
          title="Active"
          value={active}
          subtitle="Currently working"
          icon={CheckCircle2}
          accent="bg-success/15 text-success"
          delay={0.05}
        />
        <KPICard
          title="On Leave"
          value={onLeave}
          subtitle={offboarding > 0 ? `${offboarding} offboarding` : undefined}
          icon={Clock}
          trend="neutral"
          accent="bg-warning/15 text-warning"
          delay={0.1}
        />
        <KPICard
          title="Offboarding"
          value={offboarding}
          subtitle="In transition"
          icon={ArrowDown}
          accent="bg-destructive/10 text-destructive"
          delay={0.15}
        />
      </div>

      {/* Middle Row: PTO + Compliance + Onboarding — 1 col mobile, 3 col lg */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 md:gap-4">
        {/* PTO Snapshot */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
        >
          <Card className="bg-card border-border h-full">
            <CardHeader className="pb-3 px-4 md:px-6">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Calendar className="size-4 text-accent" />
                PTO Snapshot
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 px-4 md:px-6">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  Avg balance
                </span>
                <span className="text-2xl font-bold text-foreground font-display kpi-value">
                  {avgBalance}h
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Balance utilization</span>
                  <span>{Math.round((1 - avgBalance / 160) * 100)}% used</span>
                </div>
                <Progress
                  value={Math.round((1 - avgBalance / 160) * 100)}
                  className="h-2"
                />
              </div>
              {lowBalance > 0 && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-destructive/8 border border-destructive/15">
                  <AlertTriangle className="size-4 text-destructive shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-destructive">
                      {lowBalance} employee{lowBalance !== 1 ? "s" : ""} below
                      20h
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Consider granting hours from the Employees tab
                    </p>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  Granted this month
                </span>
                <span className="font-semibold text-foreground">
                  {totalGrantedThisMonth}h
                </span>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Compliance Alerts */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.25 }}
        >
          <Card className="bg-card border-border h-full">
            <CardHeader className="pb-3 px-4 md:px-6">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <FileWarning className="size-4 text-warning" />
                Compliance Alerts
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 px-4 md:px-6">
              {expiring30.length > 0 && (
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-destructive/8 border border-destructive/15">
                  <div className="flex items-center gap-2">
                    <div className="size-2 rounded-full bg-destructive animate-pulse" />
                    <span className="text-sm text-foreground">
                      Expiring in 30 days
                    </span>
                  </div>
                  <Badge className="bg-destructive/15 text-destructive border-destructive/25 text-xs">
                    {expiring30.length}
                  </Badge>
                </div>
              )}
              {expiring60.length > expiring30.length && (
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-warning/8 border border-warning/15">
                  <div className="flex items-center gap-2">
                    <div className="size-2 rounded-full bg-warning" />
                    <span className="text-sm text-foreground">
                      Expiring in 60 days
                    </span>
                  </div>
                  <Badge className="bg-warning/15 text-warning border-warning/25 text-xs">
                    {expiring60.length - expiring30.length}
                  </Badge>
                </div>
              )}
              {expiring30.length === 0 && expiring60.length === 0 && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-success/8 border border-success/15">
                  <CheckCircle2 className="size-4 text-success" />
                  <span className="text-sm text-success">
                    All documents current
                  </span>
                </div>
              )}
              <Button
                size="sm"
                variant="outline"
                className="w-full text-xs border-border hover:bg-muted min-h-[44px]"
                onClick={onGoToCompliance}
                data-ocid="btn-go-compliance"
              >
                View Compliance Tab
              </Button>
            </CardContent>
          </Card>
        </motion.div>

        {/* Onboarding Pipeline */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
        >
          <Card className="bg-card border-border h-full">
            <CardHeader className="pb-3 px-4 md:px-6">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <ArrowUp className="size-4 text-accent" />
                Onboarding Pipeline
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 px-4 md:px-6">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  In progress
                </span>
                <span className="text-xl font-bold font-display text-foreground">
                  {obInProgress}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Avg completion</span>
                  <span className="font-medium text-foreground">
                    {avgCompletion}%
                  </span>
                </div>
                <Progress value={avgCompletion} className="h-2" />
              </div>
              {overdueTasks > 0 && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-warning/8 border border-warning/15">
                  <AlertTriangle className="size-4 text-warning shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-warning">
                      {overdueTasks} overdue task{overdueTasks !== 1 ? "s" : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Needs attention
                    </p>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">All checklists</span>
                <span className="font-semibold text-foreground">
                  {visibleChecklists.length}
                </span>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Bottom Row: Upcoming PTO + Approved PTO + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
        {/* Upcoming Approved PTO — next 14 days, from real store */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.35 }}
        >
          <Card className="bg-card border-border">
            <CardHeader className="pb-3 px-4 md:px-6">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Calendar className="size-4 text-primary" />
                Upcoming PTO — Next 14 Days
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 md:px-6">
              {upcomingPTO.length === 0 ? (
                <p
                  className="text-sm text-muted-foreground text-center py-6"
                  data-ocid="upcoming-pto-empty"
                >
                  No approved PTO scheduled in the next 14 days
                </p>
              ) : (
                <div className="space-y-2" data-ocid="upcoming-pto-list">
                  {upcomingPTO.map((pto, idx) => (
                    <div
                      key={pto.id}
                      className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border/50"
                      data-ocid={`upcoming-pto-item.${idx + 1}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="size-8 rounded-full bg-primary/15 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                          {pto.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {pto.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {pto.startDate}
                            {pto.days > 1 ? ` – ${pto.endDate}` : ""} ·{" "}
                            {pto.days} day{pto.days !== 1 ? "s" : ""}
                          </p>
                        </div>
                      </div>
                      <Badge className="bg-accent/15 text-accent border-accent/25 text-xs shrink-0 ml-2">
                        {String(pto.ptoType ?? "PTO").replace(/_/g, " ")}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Recently Approved PTO + Recent HR Activity stacked */}
        <div className="space-y-3 md:space-y-4">
          {/* Recently approved PTO */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.38 }}
          >
            <Card className="bg-card border-border">
              <CardHeader className="pb-3 px-4 md:px-6">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <CalendarCheck2 className="size-4 text-success" />
                  Recently Approved PTO
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 md:px-6">
                {recentlyApproved.length === 0 ? (
                  <p
                    className="text-sm text-muted-foreground text-center py-4"
                    data-ocid="recent-approved-pto-empty"
                  >
                    No PTO approved in the last 30 days
                  </p>
                ) : (
                  <div
                    className="space-y-2"
                    data-ocid="recent-approved-pto-list"
                  >
                    {recentlyApproved.map((req, idx) => {
                      const start = new Date(req.startDate);
                      const end = new Date(req.endDate);
                      const days =
                        Math.ceil(
                          (end.getTime() - start.getTime()) /
                            (1000 * 60 * 60 * 24),
                        ) + 1;
                      return (
                        <div
                          key={req.id}
                          className="flex items-center justify-between p-2.5 rounded-lg bg-success/5 border border-success/15"
                          data-ocid={`recent-approved-pto-item.${idx + 1}`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CalendarCheck2 className="size-3.5 text-success shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-foreground truncate">
                                {req.name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {start.toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                })}
                                {days > 1
                                  ? ` – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                                  : ""}{" "}
                                · {days}d
                              </p>
                            </div>
                          </div>
                          <span className="text-xs text-success font-medium shrink-0 ml-2">
                            Approved
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {/* Recent HR Activity */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.4 }}
          >
            <Card className="bg-card border-border">
              <CardHeader className="pb-3 px-4 md:px-6">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Clock className="size-4 text-muted-foreground" />
                  Recent HR Activity
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 md:px-6">
                {hrAuditEntries.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    No recent HR activity recorded
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {hrAuditEntries.map((entry) => {
                      const actionColor: Record<string, string> = {
                        created: "text-accent",
                        updated: "text-muted-foreground",
                        approved: "text-success",
                        rejected: "text-destructive",
                        archived: "text-destructive",
                      };
                      return (
                        <div
                          key={entry.id}
                          className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-muted/30 transition-colors"
                        >
                          <div className="size-7 rounded-full bg-muted flex items-center justify-center text-xs font-bold text-muted-foreground shrink-0 mt-0.5">
                            {entry.actor.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-foreground">
                              <span className="font-medium">
                                {entry.actor.name}
                              </span>{" "}
                              <span
                                className={
                                  actionColor[entry.action] ??
                                  "text-muted-foreground"
                                }
                              >
                                {entry.action}
                              </span>{" "}
                              <span className="text-muted-foreground truncate">
                                {entry.entityName}
                              </span>
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {new Date(entry.timestamp).toLocaleDateString(
                                "en-US",
                                {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
