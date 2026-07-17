import ProjectLink from "@/components/ProjectLink";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  DEMO_ALLOCATIONS,
  useFirmFinancials,
  useProjects,
  useTimeEntries,
  useUsers,
} from "@/hooks/useBackend";
import { differenceInDays, parseISO } from "date-fns";
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  DollarSign,
  FolderOpen,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Funnel,
  FunnelChart,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import {
  C,
  COMPOSITE_SCORE,
  ChartCardHeader,
  ChartEmpty,
  ChartSkeleton,
  ChartTooltip,
  type ChartType,
  DEMO_CASH_FLOW,
  DEMO_EFFICIENCY_TREND,
  DEMO_MONTHLY_REVENUE,
  DEMO_MONTHLY_REVENUE_PRIOR,
  DEMO_PERF_SCORE,
  DEMO_PIPELINE_STAGES,
  DEMO_WEEKLY_UTIL,
  type DrillRow,
  DrillSheet,
  type DrillState,
  GradientDefs,
  KpiCard,
  PALETTE,
  StatusBadge,
  TICK,
  TrendBadge,
  fmtH,
  fmtK,
  fmtPct,
  fmtUSD,
  toCsv,
} from "./AnalyticsShared";

void DEMO_ALLOCATIONS;
void Sparkles;
void Target;
void Users;
void fmtH;
void PALETTE;

// ── Performance Score Card ────────────────────────────────────────────────────
function PerformanceScoreCard({ loading }: { loading: boolean }) {
  return (
    <Card className="bg-card/80 backdrop-blur-sm border-border/50 overflow-hidden">
      <CardHeader className="pb-0">
        <ChartCardHeader
          title="Performance Score"
          subtitle="Composite firm health metric"
        />
      </CardHeader>
      <CardContent className="pt-2">
        {loading ? (
          <ChartSkeleton height={160} />
        ) : (
          <div className="flex items-center gap-4 md:gap-6">
            <div className="relative size-24 md:size-28 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <RadialBarChart
                  cx="50%"
                  cy="50%"
                  innerRadius="55%"
                  outerRadius="90%"
                  startAngle={90}
                  endAngle={-270}
                  data={[{ value: COMPOSITE_SCORE, fill: C.teal }]}
                >
                  <RadialBar
                    dataKey="value"
                    cornerRadius={4}
                    background={{ fill: C.grid }}
                    isAnimationActive
                    animationDuration={1200}
                  />
                </RadialBarChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-bold font-display text-foreground tabular-nums">
                  {COMPOSITE_SCORE}
                </span>
                <span className="text-[9px] text-muted-foreground uppercase tracking-wider">
                  /100
                </span>
              </div>
            </div>
            <div className="flex-1 min-w-0 space-y-2.5">
              {DEMO_PERF_SCORE.map((d) => (
                <div key={d.name} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground truncate mr-2">
                      {d.name}
                    </span>
                    <span className="font-semibold text-foreground tabular-nums shrink-0">
                      {d.value}%
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-1000"
                      style={{ width: `${d.value}%`, background: d.fill }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Revenue Forecast Card ─────────────────────────────────────────────────────
function RevenueForecastCard({ loading }: { loading: boolean }) {
  const projectedRevenue = 334000;
  return (
    <Card className="bg-card/80 backdrop-blur-sm border-border/50">
      <CardHeader className="pb-0">
        <ChartCardHeader
          title="Revenue Forecast"
          subtitle="Projected this month vs. target"
        />
      </CardHeader>
      <CardContent className="pt-2">
        {loading ? (
          <ChartSkeleton height={160} />
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-2xl md:text-3xl font-bold font-display text-foreground tabular-nums">
                {fmtUSD(projectedRevenue)}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <TrendBadge value={12} />
                <span className="text-xs text-muted-foreground">
                  vs. last month
                </span>
              </div>
            </div>
            <div className="space-y-2">
              {[
                { label: "Recognized", val: 295000, pct: 88 },
                { label: "In Progress", val: 39000, pct: 12 },
              ].map((r) => (
                <div key={r.label} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">{r.label}</span>
                    <span className="font-semibold text-foreground">
                      {fmtUSD(r.val)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <motion.div
                      className="h-full rounded-full"
                      style={{
                        background: r.label === "Recognized" ? C.teal : C.blue,
                      }}
                      initial={{ width: 0 }}
                      animate={{ width: `${r.pct}%` }}
                      transition={{ duration: 1, delay: 0.3 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Efficiency Sparkline ──────────────────────────────────────────────────────
function EfficiencyTrendCard({ loading }: { loading: boolean }) {
  return (
    <Card className="bg-card/80 backdrop-blur-sm border-border/50">
      <CardHeader className="pb-0">
        <ChartCardHeader
          title="Efficiency Trend"
          subtitle="Billable ÷ total hours (6 months)"
        />
      </CardHeader>
      <CardContent className="pt-2">
        {loading ? (
          <ChartSkeleton height={100} />
        ) : (
          <div className="space-y-2">
            <div className="flex items-end justify-between">
              <p className="text-2xl font-bold font-display text-foreground tabular-nums">
                85%
              </p>
              <TrendBadge value={7} />
            </div>
            <ResponsiveContainer width="100%" height={80}>
              <AreaChart
                data={DEMO_EFFICIENCY_TREND}
                margin={{ top: 4, right: 0, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="grad-eff" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={C.teal} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={C.teal} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="eff"
                  stroke={C.teal}
                  fill="url(#grad-eff)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive
                  animationDuration={1000}
                />
                <XAxis
                  dataKey="month"
                  tick={{ ...TICK, fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PRINCIPAL ANALYTICS
// ═══════════════════════════════════════════════════════════════════════════════

export function PrincipalAnalytics({ loading }: { loading: boolean }) {
  const { data: projects } = useProjects();
  const { data: users } = useUsers();
  const { data: timeEntries } = useTimeEntries();
  const firmFin = useFirmFinancials();

  const [drill, setDrill] = useState<DrillState | null>(null);
  const [revChartType, setRevChartType] = useState<ChartType>("area");
  const [cashChartType, setCashChartType] = useState<ChartType>("area");
  const [showCompareTrend, setShowCompareTrend] = useState(false);
  const [showCompareCash, setShowCompareCash] = useState(false);

  const totalRevenue = firmFin.totalRevenue;
  const activeCount = (projects ?? []).filter(
    (p) => p.status === "active",
  ).length;
  const firmUtil = 82;

  const topPerformers = useMemo(() => {
    if (!users || !timeEntries) return [];
    const map: Record<string, number> = {};
    for (const e of timeEntries) {
      map[e.userName] = (map[e.userName] ?? 0) + e.billableHours;
    }
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, hours], i) => ({
        rank: i + 1,
        name,
        hours,
        trend: [8, 5, 12, -3, 4][i],
      }));
  }, [users, timeEntries]);

  const riskProjects = useMemo(() => {
    if (!projects) return [];
    return projects
      .filter(
        (p) =>
          p.status === "active" && p.budget > 0 && p.spent / p.budget >= 0.8,
      )
      .map((p) => ({
        id: p.id,
        name: p.name,
        pctConsumed: Math.round((p.spent / p.budget) * 100),
        daysRemaining: differenceInDays(parseISO(p.endDate), new Date()),
        status:
          p.spent / p.budget >= 0.95
            ? ("critical" as const)
            : ("warning" as const),
      }));
  }, [projects]);

  const revenueByProject = useMemo(() => {
    if (!projects) return [];
    return projects
      .filter((p) => p.status !== "archived")
      .map((p) => ({
        name: p.name.split(" ").slice(0, 2).join(" "),
        revenue: p.spent,
        client: p.clientName,
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [projects]);

  const _revAvg = useMemo(() => {
    const totals = DEMO_MONTHLY_REVENUE.map(
      (d) => d.civic + d.harbor + d.ridgeline + d.sunset + d.meridian,
    );
    return totals.reduce((s, v) => s + v, 0) / totals.length;
  }, []);
  void _revAvg;

  const revTrendData = useMemo(() => {
    return DEMO_MONTHLY_REVENUE.map((d) => {
      const total = d.civic + d.harbor + d.ridgeline + d.sunset + d.meridian;
      const prior = DEMO_MONTHLY_REVENUE_PRIOR.find((p) => p.month === d.month);
      const priorTotal = prior
        ? prior.civic +
          prior.harbor +
          prior.ridgeline +
          prior.sunset +
          prior.meridian
        : null;
      return { ...d, total, priorTotal };
    });
  }, []);

  const openRevenueDrill = useCallback(
    (entry: { name: string; revenue: number; client: string }) => {
      setDrill({
        open: true,
        title: `Revenue: ${entry.name}`,
        rows: [
          {
            project: entry.name,
            client: entry.client,
            revenue: entry.revenue,
            ytd: Math.round(entry.revenue * 1.24),
          },
        ],
        cols: [
          { key: "project", label: "Project" },
          { key: "client", label: "Client" },
          { key: "revenue", label: "Revenue", fmt: (v) => fmtUSD(v as number) },
          { key: "ytd", label: "YTD Total", fmt: (v) => fmtUSD(v as number) },
        ],
        link: "Projects",
      });
    },
    [],
  );

  // ── Revenue trend chart (switcher) ────────────────────────────────────────
  function RevTrendChart() {
    const commonProps = {
      data: revTrendData,
      margin: { top: 4, right: 8, left: 8, bottom: 4 },
    };
    const projects5 = [
      {
        key: "ridgeline",
        name: "Ridgeline Campus",
        color: C.purple,
        grad: "url(#grad-purple)",
      },
      {
        key: "harbor",
        name: "Harbor District",
        color: C.blue,
        grad: "url(#grad-blue)",
      },
      {
        key: "civic",
        name: "Civic Center",
        color: C.teal,
        grad: "url(#grad-teal)",
      },
      {
        key: "sunset",
        name: "Sunset Elementary",
        color: C.amber,
        grad: "url(#grad-amber)",
      },
      {
        key: "meridian",
        name: "Meridian Tower",
        color: C.green,
        grad: "url(#grad-green)",
      },
    ];
    const xAxis = (
      <XAxis dataKey="month" tick={TICK} axisLine={false} tickLine={false} />
    );
    const yAxis = (
      <YAxis
        tick={TICK}
        axisLine={false}
        tickLine={false}
        tickFormatter={fmtK}
        width={44}
      />
    );
    const legend = (
      <Legend
        wrapperStyle={{ fontSize: 11 }}
        verticalAlign="bottom"
        formatter={(v) => (
          <span style={{ color: C.muted, fontFamily: "DM Sans" }}>{v}</span>
        )}
      />
    );

    if (revChartType === "bar") {
      return (
        <BarChart {...commonProps}>
          <GradientDefs />
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={C.grid}
            vertical={false}
          />
          {xAxis}
          {yAxis}
          <ChartTooltip />
          {legend}
          {projects5.map((p) => (
            <Bar
              key={p.key}
              dataKey={p.key}
              name={p.name}
              fill={p.color}
              stackId="a"
              radius={[0, 0, 0, 0]}
              isAnimationActive
              animationDuration={800}
            />
          ))}
          {showCompareTrend && (
            <Line
              type="monotone"
              dataKey="priorTotal"
              name="Prior Period"
              stroke={C.muted}
              strokeDasharray="4 4"
              dot={false}
              strokeWidth={1.5}
            />
          )}
        </BarChart>
      );
    }
    if (revChartType === "line") {
      return (
        <LineChart {...commonProps}>
          <GradientDefs />
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={C.grid}
            vertical={false}
          />
          {xAxis}
          {yAxis}
          <ChartTooltip />
          {legend}
          {projects5.map((p) => (
            <Line
              key={p.key}
              type="monotone"
              dataKey={p.key}
              name={p.name}
              stroke={p.color}
              strokeWidth={2}
              dot={false}
              isAnimationActive
              animationDuration={800}
            />
          ))}
          {showCompareTrend && (
            <Line
              type="monotone"
              dataKey="priorTotal"
              name="Prior Period"
              stroke={C.muted}
              strokeDasharray="4 4"
              dot={false}
              strokeWidth={1.5}
            />
          )}
        </LineChart>
      );
    }
    return (
      <AreaChart {...commonProps}>
        <GradientDefs />
        <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
        {xAxis}
        {yAxis}
        <ChartTooltip />
        {legend}
        {projects5.map((p) => (
          <Area
            key={p.key}
            type="monotone"
            dataKey={p.key}
            name={p.name}
            stackId="1"
            fill={p.grad}
            stroke={p.color}
            strokeWidth={1.5}
            isAnimationActive
            animationDuration={800}
            strokeDasharray={p.key === "meridian" ? "5 3" : undefined}
            fillOpacity={p.key === "meridian" ? 0.3 : 1}
          />
        ))}
        {showCompareTrend && (
          <Line
            type="monotone"
            dataKey="priorTotal"
            name="Prior Period"
            stroke={C.muted}
            strokeDasharray="4 4"
            dot={false}
            strokeWidth={1.5}
          />
        )}
      </AreaChart>
    );
  }

  // ── Cash Flow chart ───────────────────────────────────────────────────────
  function CashFlowChart() {
    const commonProps = {
      data: DEMO_CASH_FLOW,
      margin: { top: 4, right: 8, left: 8, bottom: 4 },
    };
    const legend = (
      <Legend
        wrapperStyle={{ fontSize: 11 }}
        verticalAlign="bottom"
        formatter={(v) => (
          <span style={{ color: C.muted, fontFamily: "DM Sans" }}>{v}</span>
        )}
      />
    );
    if (cashChartType === "bar") {
      return (
        <BarChart {...commonProps}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={C.grid}
            vertical={false}
          />
          <XAxis
            dataKey="day"
            tick={{ ...TICK, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            interval={2}
          />
          <YAxis
            tick={TICK}
            axisLine={false}
            tickLine={false}
            tickFormatter={fmtK}
            width={44}
          />
          <ChartTooltip />
          {legend}
          <Bar
            dataKey="forecast"
            name="Forecast"
            fill={`${C.teal}88`}
            isAnimationActive
            animationDuration={800}
          />
          <Bar
            dataKey="invoiced"
            name="Invoiced"
            fill={`${C.blue}88`}
            isAnimationActive
            animationDuration={800}
          />
          {showCompareCash && (
            <Bar
              dataKey="actual"
              name="Actual"
              fill={C.tealBright}
              isAnimationActive
              animationDuration={800}
            />
          )}
        </BarChart>
      );
    }
    return (
      <ComposedChart {...commonProps}>
        <defs>
          <linearGradient id="grad-cf-teal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={C.teal} stopOpacity={0.25} />
            <stop offset="95%" stopColor={C.teal} stopOpacity={0} />
          </linearGradient>
          <linearGradient id="grad-cf-blue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={C.blue} stopOpacity={0.25} />
            <stop offset="95%" stopColor={C.blue} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={C.grid} vertical={false} />
        <XAxis
          dataKey="day"
          tick={{ ...TICK, fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          interval={2}
        />
        <YAxis
          tick={TICK}
          axisLine={false}
          tickLine={false}
          tickFormatter={fmtK}
          width={44}
        />
        <ChartTooltip />
        {legend}
        <Area
          type="monotone"
          dataKey="forecast"
          name="Forecast"
          fill="url(#grad-cf-teal)"
          stroke={C.teal}
          strokeWidth={2}
          strokeDasharray="5 3"
          dot={false}
        />
        <Area
          type="monotone"
          dataKey="invoiced"
          name="Invoiced"
          fill="url(#grad-cf-blue)"
          stroke={C.blue}
          strokeWidth={2}
          dot={false}
        />
        {showCompareCash && (
          <Line
            type="monotone"
            dataKey="actual"
            name="Actual"
            stroke={C.tealBright}
            strokeWidth={3}
            dot={{ fill: C.tealBright, r: 3 }}
            connectNulls={false}
          />
        )}
      </ComposedChart>
    );
  }

  const hasRevData = revenueByProject.length > 0;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* KPI Strip — 2 cols mobile, 5 cols desktop */}
      <motion.div
        className="grid grid-cols-2 md:grid-cols-5 gap-3"
        initial="hidden"
        animate="show"
        variants={{
          show: { transition: { staggerChildren: 0.07 } },
          hidden: {},
        }}
      >
        {[
          {
            label: "Revenue MTD",
            value: fmtUSD(totalRevenue),
            icon: <DollarSign className="size-4 text-accent" />,
            trend: 8,
            accent: true,
          },
          {
            label: "Hours Logged",
            value: `${(timeEntries ?? []).reduce((s, e) => s + e.hours, 0)}h`,
            sub: "billable + non-billable",
            icon: <Clock className="size-4 text-muted-foreground" />,
            trend: 5,
          },
          {
            label: "Firm Utilization",
            value: fmtPct(firmUtil),
            sub: "billable / capacity",
            icon: <Activity className="size-4 text-muted-foreground" />,
            trend: 3,
          },
          {
            label: "Net Margin",
            value: fmtPct(
              Math.round((firmFin.netIncome / (totalRevenue || 1)) * 100),
            ),
            sub: "after recorded expenses",
            icon: <TrendingUp className="size-4 text-muted-foreground" />,
            trend: -2,
          },
          {
            label: "Active Projects",
            value: String(activeCount),
            sub: "currently running",
            icon: <FolderOpen className="size-4 text-muted-foreground" />,
          },
        ].map((kpi) => (
          <motion.div
            key={kpi.label}
            variants={{
              hidden: { opacity: 0, y: 16 },
              show: { opacity: 1, y: 0 },
            }}
            transition={{ duration: 0.4 }}
          >
            <KpiCard {...kpi} loading={loading} shimmer />
          </motion.div>
        ))}
      </motion.div>

      {/* Second row: Performance Score + Revenue Forecast + Efficiency — 1 col mobile, 3 col desktop */}
      <motion.div
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        <PerformanceScoreCard loading={loading} />
        <RevenueForecastCard loading={loading} />
        <EfficiencyTrendCard loading={loading} />
      </motion.div>

      {/* Revenue by Project + Cash Flow — 1 col mobile, 2 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <Card
            data-ocid="chart-revenue-by-project"
            className="bg-card/80 backdrop-blur-sm border-border/50 hover:-translate-y-0.5 transition-all duration-200"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Revenue by Project"
                subtitle={hasRevData ? "Click a bar to drill down" : undefined}
                onExport={() =>
                  toCsv(
                    ["Project", "Revenue"],
                    revenueByProject.map((r) => [r.name, r.revenue]),
                  )
                }
              />
            </CardHeader>
            <CardContent className="pt-2">
              {loading ? (
                <ChartSkeleton />
              ) : hasRevData ? (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart
                    data={revenueByProject}
                    layout="vertical"
                    margin={{ top: 4, right: 8, left: 8, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient
                        id="grad-rev-bar"
                        x1="0"
                        y1="0"
                        x2="1"
                        y2="0"
                      >
                        <stop offset="5%" stopColor={C.teal} stopOpacity={1} />
                        <stop
                          offset="95%"
                          stopColor={C.blue}
                          stopOpacity={0.8}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={C.grid}
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={fmtK}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      width={80}
                    />
                    <ChartTooltip />
                    <Bar
                      dataKey="revenue"
                      name="Revenue"
                      fill="url(#grad-rev-bar)"
                      radius={[0, 6, 6, 0]}
                      maxBarSize={24}
                      cursor="pointer"
                      isAnimationActive
                      animationDuration={800}
                      onClick={(entry) =>
                        openRevenueDrill(entry as (typeof revenueByProject)[0])
                      }
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <ChartEmpty />
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.35 }}
        >
          <Card
            data-ocid="chart-cash-flow"
            className="bg-card/80 backdrop-blur-sm border-border/50 hover:-translate-y-0.5 transition-all duration-200"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Cash Flow Forecast (90 days)"
                subtitle="Actual vs. forecast projection"
                chartType={cashChartType}
                onChartTypeChange={setCashChartType}
                showCompare={showCompareCash}
                onToggleCompare={() => setShowCompareCash((p) => !p)}
                onExport={() =>
                  toCsv(
                    ["Day", "Forecast", "Invoiced"],
                    DEMO_CASH_FLOW.map((d) => [d.day, d.forecast, d.invoiced]),
                  )
                }
              />
            </CardHeader>
            <CardContent className="pt-2">
              {loading ? (
                <ChartSkeleton />
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <CashFlowChart />
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Monthly Revenue Trend (full width) */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      >
        <Card
          data-ocid="chart-monthly-revenue-trend"
          className="bg-card/80 backdrop-blur-sm border-border/50"
        >
          <CardHeader className="pb-0">
            <ChartCardHeader
              title="Monthly Revenue by Project — 6 months + 4-month forecast"
              subtitle="Dotted segments = projected"
              chartType={revChartType}
              onChartTypeChange={setRevChartType}
              showCompare={showCompareTrend}
              onToggleCompare={() => setShowCompareTrend((p) => !p)}
              onExport={() =>
                toCsv(
                  [
                    "Month",
                    "Civic",
                    "Harbor",
                    "Ridgeline",
                    "Sunset",
                    "Meridian",
                  ],
                  DEMO_MONTHLY_REVENUE.map((d) => [
                    d.month,
                    d.civic,
                    d.harbor,
                    d.ridgeline,
                    d.sunset,
                    d.meridian,
                  ]),
                )
              }
            />
          </CardHeader>
          <CardContent className="pt-2">
            {loading ? (
              <ChartSkeleton height={260} />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <RevTrendChart />
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Utilization Heatmap + Pipeline — 1 col mobile, col-span layout desktop */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
        <motion.div
          className="md:col-span-2"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.45 }}
        >
          <Card
            data-ocid="chart-utilization-heatmap"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Staff Utilization Heatmap"
                subtitle="Weekly billable % per team member (last 8 weeks)"
                onExport={() =>
                  toCsv(
                    ["Week", "Alexandra", "Marcus", "Sofia"],
                    DEMO_WEEKLY_UTIL.map((w) => [
                      w.week,
                      w.alexandra,
                      w.marcus,
                      w.sofia,
                    ]),
                  )
                }
              />
            </CardHeader>
            <CardContent className="pt-2">
              {loading ? (
                <ChartSkeleton height={180} />
              ) : (
                <div className="space-y-2.5 overflow-x-auto">
                  <div className="flex items-center gap-1 ml-24 md:ml-28 min-w-max">
                    {DEMO_WEEKLY_UTIL.map((w) => (
                      <div
                        key={w.week}
                        className="w-10 md:flex-1 text-center text-[10px] text-muted-foreground"
                      >
                        {w.week}
                      </div>
                    ))}
                  </div>
                  {[
                    { key: "alexandra" as const, name: "Alexandra Reid" },
                    { key: "marcus" as const, name: "Marcus Chen" },
                    { key: "sofia" as const, name: "Sofia Alvarez" },
                  ].map(({ key, name }, rowIdx) => (
                    <motion.div
                      key={key}
                      className="flex items-center gap-1 min-w-max"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 * rowIdx + 0.5 }}
                    >
                      <span className="text-xs text-muted-foreground w-24 md:w-28 truncate shrink-0">
                        {name}
                      </span>
                      {DEMO_WEEKLY_UTIL.map((w) => {
                        const val = w[key];
                        const bg =
                          val >= 90
                            ? C.tealBright
                            : val >= 75
                              ? C.teal
                              : val >= 60
                                ? C.amber
                                : C.red;
                        return (
                          <div
                            key={w.week}
                            className="w-10 md:flex-1 rounded text-center text-[10px] font-semibold py-1.5 transition-smooth cursor-default hover:scale-105"
                            style={{
                              backgroundColor: `${bg}33`,
                              color: bg,
                              border: `1px solid ${bg}44`,
                            }}
                            title={`${name} — ${w.week}: ${val}%`}
                          >
                            {val}%
                          </div>
                        );
                      })}
                    </motion.div>
                  ))}
                  <div className="flex items-center gap-3 pt-1 flex-wrap">
                    {[
                      { label: "90%+", color: C.tealBright },
                      { label: "75–89%", color: C.teal },
                      { label: "60–74%", color: C.amber },
                      { label: "<60%", color: C.red },
                    ].map((l) => (
                      <div key={l.label} className="flex items-center gap-1">
                        <span
                          className="size-2 rounded-sm"
                          style={{
                            backgroundColor: `${l.color}55`,
                            border: `1px solid ${l.color}88`,
                          }}
                        />
                        <span className="text-[10px] text-muted-foreground">
                          {l.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
        >
          <Card
            data-ocid="chart-pipeline-health"
            className="bg-card/80 backdrop-blur-sm border-border/50 h-full"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Pipeline Health"
                subtitle="Project stage funnel"
              />
            </CardHeader>
            <CardContent className="pt-2">
              {loading ? (
                <ChartSkeleton height={200} />
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={200}>
                    <FunnelChart>
                      <ChartTooltip />
                      <Funnel
                        dataKey="value"
                        data={DEMO_PIPELINE_STAGES}
                        isAnimationActive
                        animationDuration={900}
                      >
                        <LabelList
                          position="center"
                          fill={C.fg}
                          fontSize={11}
                          fontFamily="DM Sans"
                          dataKey="name"
                        />
                      </Funnel>
                    </FunnelChart>
                  </ResponsiveContainer>
                  <div className="space-y-2 mt-2">
                    {DEMO_PIPELINE_STAGES.map((s) => (
                      <div
                        key={s.name}
                        className="flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2 rounded-full"
                            style={{ background: s.fill }}
                          />
                          <span className="text-muted-foreground">
                            {s.name}
                          </span>
                        </div>
                        <span className="font-semibold text-foreground tabular-nums">
                          {s.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Top Performers + Risk Projects — 1 col mobile, 2 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.55 }}
        >
          <Card
            data-ocid="card-top-performers"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Top Performers"
                subtitle="Billable hours this period"
              />
              <div className="flex items-center gap-1 mb-0.5">
                <Zap className="size-3.5 text-accent" />
                <span className="text-[10px] text-accent font-medium">
                  Live ranking
                </span>
              </div>
            </CardHeader>
            <CardContent className="pt-2 space-y-2.5">
              {topPerformers.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">
                  No time entries in this period
                </p>
              ) : (
                topPerformers.map((p, i) => (
                  <motion.div
                    key={p.name}
                    className="flex items-center gap-3 p-2.5 rounded-lg bg-muted/20 hover:bg-muted/40 transition-colors"
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.08 + 0.6 }}
                  >
                    <span className="size-6 rounded-full bg-accent/20 text-accent text-[10px] font-bold flex items-center justify-center shrink-0">
                      #{p.rank}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">
                        {p.name}
                      </p>
                      <div className="w-full h-1 rounded-full bg-muted mt-1 overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{
                            background: `linear-gradient(90deg, ${C.teal}, ${C.blue})`,
                          }}
                          initial={{ width: 0 }}
                          animate={{ width: `${(p.hours / 30) * 100}%` }}
                          transition={{ duration: 0.8, delay: i * 0.1 + 0.7 }}
                        />
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-foreground tabular-nums">
                        {p.hours}h
                      </p>
                      <TrendBadge value={p.trend} suffix="%" />
                    </div>
                  </motion.div>
                ))
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.6 }}
        >
          <Card
            data-ocid="card-risk-projects"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Budget Risk Projects"
                subtitle="Projects with >80% budget consumed"
              />
              <div className="flex items-center gap-1 mb-0.5">
                <AlertTriangle className="size-3.5 text-warning" />
                <span className="text-[10px] text-warning font-medium">
                  Needs attention
                </span>
              </div>
            </CardHeader>
            <CardContent className="pt-2 space-y-2.5">
              {riskProjects.length === 0 ? (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-success/10 border border-success/20">
                  <CheckCircle className="size-4 text-success" />
                  <p className="text-xs text-success">
                    All projects within budget thresholds
                  </p>
                </div>
              ) : (
                riskProjects.map((p) => (
                  <div
                    key={p.name}
                    className="p-2.5 rounded-lg border border-border bg-muted/20 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0 mr-2">
                        <ProjectLink
                          projectId={p.id}
                          projectName={p.name}
                          className="text-xs font-medium"
                        />
                      </div>
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-smooth"
                          style={{
                            width: `${p.pctConsumed}%`,
                            background:
                              p.status === "critical" ? C.red : C.amber,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-foreground shrink-0">
                        {p.pctConsumed}%
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {p.daysRemaining}d left
                      </span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Drill Sheet */}
      {drill && (
        <DrillSheet
          open={drill.open}
          onClose={() => setDrill(null)}
          title={drill.title}
          subtitle={drill.subtitle}
          rows={drill.rows as DrillRow[]}
          columns={drill.cols}
          moduleLink={drill.link}
        />
      )}
    </div>
  );
}
