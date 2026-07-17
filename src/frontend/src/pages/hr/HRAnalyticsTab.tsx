import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useHR } from "@/contexts/HRContext";
import { cn } from "@/lib/utils";
import { motion } from "motion/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// OKLCH-derived colors (matching design tokens via css vars)
const CHART_COLORS = [
  "oklch(0.62 0.18 240)", // primary-like
  "oklch(0.68 0.14 180)", // accent-like
  "oklch(0.52 0.15 142)", // success-like
  "oklch(0.62 0.18 70)", // warning-like
  "oklch(0.55 0.22 25)", // destructive-like
];

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin/Owner",
  project_manager: "Project Manager",
  staff: "Staff",
};

const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  on_leave: "On Leave",
  offboarding: "Offboarding",
  terminated: "Terminated",
};

const EMP_TYPE_LABELS: Record<string, string> = {
  full_time: "Full-Time",
  part_time: "Part-Time",
  contractor: "Contractor",
  subcontractor: "Subcontractor",
};

type TooltipProps = {
  active?: boolean;
  payload?: Array<{ value: number; name?: string; color?: string }>;
  label?: string;
};

function CustomTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-card border border-border rounded-lg px-3 py-2 shadow-lg text-xs">
      {label && <p className="font-semibold text-foreground mb-1">{label}</p>}
      {payload.map((p) => (
        <p key={p.name ?? "value"} className="text-muted-foreground">
          {p.name ? `${p.name}: ` : ""}
          <span className="text-foreground font-medium">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

export function HRAnalyticsTab() {
  const { getHRAnalytics, policies, employeeProfiles } = useHR();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const analytics = getHRAnalytics();

  // Headcount by role
  const headcountRoleData = Object.entries(analytics.headcountByRole)
    .filter(([, v]) => v > 0)
    .map(([role, count]) => ({ name: ROLE_LABELS[role] ?? role, count }));

  // Headcount by status (kept for potential future use)
  const _headcountStatusData = Object.entries(analytics.headcountByStatus)
    .filter(([, v]) => v > 0)
    .map(([status, count]) => ({
      name: STATUS_LABELS[status] ?? status,
      count,
    }));

  // PTO balance distribution bands
  const ptoBands = [
    { band: "0–20h", min: 0, max: 20 },
    { band: "21–40h", min: 21, max: 40 },
    { band: "41–80h", min: 41, max: 80 },
    { band: "80h+", min: 81, max: Number.POSITIVE_INFINITY },
  ];
  const ptoDistData = ptoBands.map(({ band, min, max }) => ({
    band,
    count: employeeProfiles.filter(
      (ep) => ep.currentPTOBalance >= min && ep.currentPTOBalance <= max,
    ).length,
  }));

  // PTO risk — employees near carry-over limit at year end
  const today = new Date();
  const remainingMonths = 12 - today.getMonth();
  const riskData = employeeProfiles.map((ep) => {
    const policy = policies.find((p) => p.id === ep.ptoPolicy);
    const accrual =
      policy?.accrualMethod === "per_pay_period"
        ? (policy.accrualRateHours ?? 0) * remainingMonths
        : 0;
    const projectedBalance = ep.currentPTOBalance + accrual;
    const carryOverMax = policy?.carryOverMaxHours ?? 0;
    const atRisk = carryOverMax > 0 && projectedBalance > carryOverMax;
    return {
      name:
        {
          "emp-user-1": "Alexandra",
          "emp-user-2": "Marcus",
          "emp-user-3": "Sofia",
        }[ep.id] ?? ep.id,
      projected: Math.round(projectedBalance),
      limit: carryOverMax,
      atRisk,
    };
  });

  // Employment type distribution
  const empTypeData = Object.entries(EMP_TYPE_LABELS).map(([type, label]) => ({
    name: label,
    count: 0, // demo — all full_time
    fill: CHART_COLORS[
      Object.keys(EMP_TYPE_LABELS).indexOf(type) % CHART_COLORS.length
    ],
  }));
  // Fix: assign actual counts from profiles via policy
  const fullTimeCount = employeeProfiles.filter((ep) => {
    const policy = policies.find((p) => p.id === ep.ptoPolicy);
    return policy?.employmentTypes.includes("full_time");
  }).length;
  empTypeData[0].count = fullTimeCount;

  const pieData = headcountRoleData.map((d, i) => ({
    ...d,
    fill: CHART_COLORS[i % CHART_COLORS.length],
  }));

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-lg font-semibold text-foreground">HR Analytics</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Workforce insights · {employeeProfiles.length} employees
        </p>
      </div>

      {/* Row 1: Headcount Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Headcount by Role */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Headcount by Role
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={headcountRoleData}
                  margin={{ top: 4, right: 16, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="oklch(0.32 0.01 240 / 0.4)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "oklch(0.6 0.01 240)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "oklch(0.6 0.01 240)" }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Employees" radius={[6, 6, 0, 0]}>
                    {headcountRoleData.map((entry) => (
                      <Cell
                        key={`role-${entry.name}`}
                        fill={
                          CHART_COLORS[
                            headcountRoleData.indexOf(entry) %
                              CHART_COLORS.length
                          ]
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>

        {/* Headcount by Status (Pie) */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.07 }}
        >
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Employment Status Mix
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <ResponsiveContainer width="60%" height={180}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {pieData.map((entry) => (
                        <Cell key={`pie-${entry.name}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 flex-1">
                  {pieData.map((d) => (
                    <div key={d.name} className="flex items-center gap-2">
                      <div
                        className="size-2.5 rounded-full shrink-0"
                        style={{ background: d.fill }}
                      />
                      <span className="text-xs text-muted-foreground flex-1">
                        {d.name}
                      </span>
                      <span className="text-xs font-semibold text-foreground">
                        {d.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Row 2: PTO Distribution + Risk */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* PTO Distribution Histogram */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.14 }}
        >
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                PTO Balance Distribution
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={ptoDistData}
                  margin={{ top: 4, right: 16, left: 0, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="oklch(0.32 0.01 240 / 0.4)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="band"
                    tick={{ fontSize: 11, fill: "oklch(0.6 0.01 240)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "oklch(0.6 0.01 240)" }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Employees" radius={[6, 6, 0, 0]}>
                    {ptoDistData.map((entry) => (
                      <Cell
                        key={`pto-dist-${entry.band}`}
                        fill={
                          entry.band === "0–20h"
                            ? "oklch(0.55 0.22 25)"
                            : entry.band === "21–40h"
                              ? "oklch(0.62 0.18 70)"
                              : "oklch(0.52 0.15 142)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>

        {/* PTO Risk Heatmap */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.21 }}
        >
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Year-End PTO Risk
                <span className="text-xs text-muted-foreground font-normal ml-2">
                  ({remainingMonths} months remaining)
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {riskData.map((d) => (
                  <div key={d.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        {d.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">
                          {d.projected}h projected
                        </span>
                        {d.atRisk && (
                          <span className="text-warning font-semibold">
                            → {d.limit}h limit
                          </span>
                        )}
                        {d.atRisk && (
                          <span className="px-1.5 py-0.5 rounded text-xs bg-warning/15 text-warning border border-warning/25">
                            At Risk
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="relative h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          d.atRisk
                            ? "bg-warning"
                            : d.projected > 40
                              ? "bg-success"
                              : "bg-primary",
                        )}
                        style={{
                          width: `${Math.min(100, (d.projected / 160) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Row 3: Compensation (Admin only) + Onboarding */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Compensation (admin only) */}
        {isAdmin && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.28 }}
          >
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">
                  Compensation Overview
                  <span className="text-xs font-normal text-muted-foreground ml-2">
                    (Admin only)
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-primary/8 border border-primary/20 text-center">
                    <div className="text-2xl font-bold font-display text-primary kpi-value">
                      $
                      {(
                        analytics.compensationTotals.totalAnnualPayroll / 1000
                      ).toFixed(0)}
                      K
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Est. Annual Payroll
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-accent/8 border border-accent/20 text-center">
                    <div className="text-2xl font-bold font-display text-accent kpi-value">
                      ${analytics.compensationTotals.avgHourlyRate.toFixed(0)}
                      /hr
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Avg Hourly Rate
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground text-center">
                  Based on latest compensation records. Salary annualized at
                  2,080 hrs/year.
                </p>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Onboarding Completion */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.35 }}
        >
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Onboarding Completion
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-lg bg-muted/40">
                  <div className="text-2xl font-bold font-display text-foreground">
                    {analytics.onboardingProgress.total}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Total Tasks
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-success/8 border border-success/20">
                  <div className="text-2xl font-bold font-display text-success">
                    {analytics.onboardingProgress.complete}
                  </div>
                  <div className="text-xs text-muted-foreground">Complete</div>
                </div>
                <div className="p-3 rounded-lg bg-warning/8 border border-warning/20">
                  <div className="text-2xl font-bold font-display text-warning">
                    {analytics.onboardingProgress.inProgress}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    In Progress
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Overall completion rate</span>
                  <span className="font-medium text-foreground">
                    {analytics.onboardingProgress.total > 0
                      ? Math.round(
                          (analytics.onboardingProgress.complete /
                            analytics.onboardingProgress.total) *
                            100,
                        )
                      : 0}
                    %
                  </span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-success transition-all duration-500"
                    style={{
                      width: `${analytics.onboardingProgress.total > 0 ? (analytics.onboardingProgress.complete / analytics.onboardingProgress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
