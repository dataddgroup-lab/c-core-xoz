import ProjectLink from "@/components/ProjectLink";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useExpenses, useFirmFinancials } from "@/hooks/useBackend";
import {
  Activity,
  AlertTriangle,
  Clock,
  DollarSign,
  Target,
  TrendingUp,
} from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  C,
  ChartCardHeader,
  ChartEmpty,
  ChartSkeleton,
  ChartTooltip,
  DEMO_AR_AGING,
  DEMO_INVOICE_PIPELINE,
  DEMO_PROJECT_IDS,
  DEMO_REVENUE_RECOGNITION,
  DEMO_WIP,
  DrillSheet,
  type DrillState,
  KpiCard,
  StatusBadge,
  TICK,
  fmtK,
  fmtUSD,
  toCsv,
} from "./AnalyticsShared";

void Activity;
void TrendingUp;
void ChartEmpty;
void ChartSkeleton;

export function FinanceAnalytics() {
  const { data: expenses } = useExpenses();
  const firmFin = useFirmFinancials();
  const [drill, setDrill] = useState<DrillState | null>(null);

  const expenseStages = useMemo(() => {
    const list = expenses ?? [];
    return [
      {
        stage: "Submitted",
        count: list.filter((e) => e.status === "Submitted").length,
      },
      {
        stage: "Mgr Approved",
        count: list.filter((e) => e.status === "ManagerApproved").length,
      },
      {
        stage: "Finance Pending",
        count: list.filter((e) => e.status === "ManagerApproved").length,
      },
      {
        stage: "Recorded",
        count: list.filter((e) => e.status === "FinanceRecorded").length,
      },
    ];
  }, [expenses]);

  const totalWIP = DEMO_WIP.reduce((s, r) => s + r.wip, 0);
  const totalAR = DEMO_AR_AGING.reduce((s, r) => s + r.amount, 0);
  const overdueAR = DEMO_AR_AGING.filter((b) => b.bucket !== "Current").reduce(
    (s, b) => s + b.amount,
    0,
  );

  const arColors = [C.teal, C.amber, `${C.red}cc`, C.red, `${C.red}88`];

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Finance KPIs — 2 cols mobile, 4 cols desktop */}
      <motion.div
        className="grid grid-cols-2 md:grid-cols-4 gap-3"
        initial="hidden"
        animate="show"
        variants={{
          show: { transition: { staggerChildren: 0.07 } },
          hidden: {},
        }}
      >
        {[
          {
            label: "Total Revenue",
            value: fmtUSD(firmFin.totalRevenue),
            icon: <DollarSign className="size-4 text-accent" />,
            trend: 8,
            accent: true,
          },
          {
            label: "WIP Value",
            value: fmtUSD(totalWIP),
            sub: "unbilled hours × rate",
            icon: <Clock className="size-4 text-muted-foreground" />,
            trend: 12,
          },
          {
            label: "Total AR",
            value: fmtUSD(totalAR),
            sub: `${fmtUSD(overdueAR)} overdue`,
            icon: <Target className="size-4 text-warning" />,
            trend: -5,
            warn: true,
          },
          {
            label: "Expenses Pending",
            value: String(firmFin.pendingExpenses),
            sub: "awaiting action",
            icon: <AlertTriangle className="size-4 text-warning" />,
            warn: true,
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
            <KpiCard {...kpi} shimmer />
          </motion.div>
        ))}
      </motion.div>

      {/* Revenue Recognition + AR Aging — 1 col mobile, 2 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <Card
            data-ocid="chart-revenue-recognition"
            className="bg-card/80 backdrop-blur-sm border-border/50 hover:-translate-y-0.5 transition-all duration-200"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Revenue Recognition"
                subtitle="Recognized vs. deferred by month"
                onExport={() =>
                  toCsv(
                    ["Month", "Recognized", "Deferred"],
                    DEMO_REVENUE_RECOGNITION.map((d) => [
                      d.month,
                      d.recognized,
                      d.deferred,
                    ]),
                  )
                }
              />
            </CardHeader>
            <CardContent className="pt-2">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={DEMO_REVENUE_RECOGNITION}
                  margin={{ top: 4, right: 8, left: 8, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="grad-rec" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.teal} stopOpacity={1} />
                      <stop
                        offset="100%"
                        stopColor={C.teal}
                        stopOpacity={0.7}
                      />
                    </linearGradient>
                    <linearGradient id="grad-def" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={C.tealDim} stopOpacity={1} />
                      <stop
                        offset="100%"
                        stopColor={C.tealDim}
                        stopOpacity={0.6}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={C.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    tick={TICK}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={TICK}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={fmtK}
                    width={44}
                  />
                  <Tooltip
                    content={<ChartTooltip fmt={(v) => fmtUSD(v as number)} />}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 11 }}
                    verticalAlign="bottom"
                    formatter={(v) => (
                      <span style={{ color: C.muted, fontFamily: "DM Sans" }}>
                        {v}
                      </span>
                    )}
                  />
                  <Bar
                    dataKey="recognized"
                    name="Recognized"
                    fill="url(#grad-rec)"
                    stackId="a"
                    isAnimationActive
                    animationDuration={800}
                  />
                  <Bar
                    dataKey="deferred"
                    name="Deferred"
                    fill="url(#grad-def)"
                    stackId="a"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive
                    animationDuration={800}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.25 }}
        >
          <Card
            data-ocid="chart-ar-aging"
            className="bg-card/80 backdrop-blur-sm border-border/50 hover:-translate-y-0.5 transition-all duration-200"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="AR Aging"
                subtitle="Outstanding invoices by age bucket"
                onExport={() =>
                  toCsv(
                    ["Bucket", "Amount", "Count"],
                    DEMO_AR_AGING.map((d) => [d.bucket, d.amount, d.count]),
                  )
                }
              />
            </CardHeader>
            <CardContent className="pt-2">
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={DEMO_AR_AGING}
                  margin={{ top: 4, right: 8, left: 8, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={C.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="bucket"
                    tick={{ ...TICK, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={TICK}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={fmtK}
                    width={44}
                  />
                  <Tooltip
                    content={<ChartTooltip fmt={(v) => fmtUSD(v as number)} />}
                  />
                  <Bar
                    dataKey="amount"
                    name="Amount"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                    isAnimationActive
                    animationDuration={800}
                    cursor="pointer"
                    onClick={(entry) => {
                      const e = entry as (typeof DEMO_AR_AGING)[0];
                      setDrill({
                        open: true,
                        title: `AR Aging: ${e.bucket}`,
                        subtitle: `${e.count} invoice(s) totaling ${fmtUSD(e.amount)}`,
                        rows: [
                          {
                            bucket: e.bucket,
                            amount: e.amount,
                            count: e.count,
                          },
                        ],
                        cols: [
                          { key: "bucket", label: "Bucket" },
                          {
                            key: "amount",
                            label: "Amount",
                            fmt: (v) => fmtUSD(v as number),
                          },
                          { key: "count", label: "Invoices" },
                        ],
                        link: "Billing",
                      });
                    }}
                  >
                    {DEMO_AR_AGING.map((b, i) => (
                      <Cell key={b.bucket} fill={arColors[i] ?? C.teal} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="mt-3 flex items-center gap-3 px-1 flex-wrap">
                <p className="text-xs text-muted-foreground">
                  Total outstanding:
                </p>
                <p className="text-sm font-bold font-display text-foreground tabular-nums">
                  {fmtUSD(totalAR)}
                </p>
                <p className="text-xs text-destructive font-medium">
                  {fmtUSD(overdueAR)} overdue
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* WIP Table + Invoice Pipeline — 1 col mobile, 2 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <Card
            data-ocid="table-wip"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Work in Progress (WIP)"
                subtitle="Unbilled hours × billing rate"
                onExport={() =>
                  toCsv(
                    ["Project", "Unbilled Hours", "Rate", "WIP Value"],
                    DEMO_WIP.map((r) => [
                      r.project,
                      r.unbilledHours,
                      r.rate,
                      r.wip,
                    ]),
                  )
                }
              />
            </CardHeader>
            <CardContent className="p-0 pt-2">
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-[300px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">
                        Project
                      </th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                        Hours
                      </th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                        Rate
                      </th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                        WIP
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {DEMO_WIP.map((r) => {
                      const projId = DEMO_PROJECT_IDS[r.project];
                      return (
                        <tr
                          key={r.project}
                          className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                        >
                          <td className="px-4 py-2.5 truncate max-w-[140px]">
                            {projId ? (
                              <ProjectLink
                                projectId={projId}
                                projectName={r.project}
                                className="text-xs"
                              />
                            ) : (
                              <span className="text-foreground">
                                {r.project}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right text-foreground tabular-nums">
                            {r.unbilledHours}h
                          </td>
                          <td className="px-4 py-2.5 text-right text-muted-foreground tabular-nums">
                            ${r.rate}/h
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-foreground tabular-nums">
                            {fmtUSD(r.wip)}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-muted/20">
                      <td
                        className="px-4 py-2.5 font-semibold text-foreground"
                        colSpan={3}
                      >
                        Total WIP
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-accent tabular-nums">
                        {fmtUSD(totalWIP)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.35 }}
        >
          <Card
            data-ocid="table-invoice-pipeline"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Invoice Pipeline"
                subtitle="Open and recent invoices"
                onExport={() =>
                  toCsv(
                    ["Invoice", "Amount", "Due Date", "Status"],
                    DEMO_INVOICE_PIPELINE.map((i) => [
                      i.id,
                      i.amount,
                      i.dueDate,
                      i.status,
                    ]),
                  )
                }
              />
            </CardHeader>
            <CardContent className="p-0 pt-2">
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-[300px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-3 py-2.5 text-left font-medium text-muted-foreground">
                        Invoice
                      </th>
                      <th className="px-3 py-2.5 text-right font-medium text-muted-foreground">
                        Amount
                      </th>
                      <th className="px-3 py-2.5 text-left font-medium text-muted-foreground">
                        Due
                      </th>
                      <th className="px-3 py-2.5 text-left font-medium text-muted-foreground">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {DEMO_INVOICE_PIPELINE.map((inv) => {
                      const projId = DEMO_PROJECT_IDS[inv.project];
                      return (
                        <tr
                          key={inv.id}
                          className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                        >
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-foreground">
                              {inv.id}
                            </p>
                            <div className="max-w-[100px]">
                              {projId ? (
                                <ProjectLink
                                  projectId={projId}
                                  projectName={inv.project
                                    .split(" ")
                                    .slice(0, 2)
                                    .join(" ")}
                                  className="text-[10px]"
                                />
                              ) : (
                                <p className="text-[10px] text-muted-foreground truncate">
                                  {inv.project.split(" ").slice(0, 2).join(" ")}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-foreground tabular-nums">
                            {fmtUSD(inv.amount)}
                          </td>
                          <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">
                            {inv.dueDate}
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={inv.status} />
                            {inv.daysOverdue > 0 && (
                              <p className="text-[10px] text-destructive mt-0.5">
                                {inv.daysOverdue}d overdue
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Expense Pipeline — responsive flex wrap on mobile */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      >
        <Card
          data-ocid="card-expense-pipeline"
          className="bg-card/80 backdrop-blur-sm border-border/50"
        >
          <CardHeader className="pb-0">
            <ChartCardHeader
              title="Expense Approval Pipeline"
              subtitle="Real-time flow of expense records"
            />
          </CardHeader>
          <CardContent className="pt-4">
            <div className="flex items-center gap-0 flex-wrap md:flex-nowrap">
              {expenseStages.map((s, i) => (
                <div
                  key={s.stage}
                  className="flex flex-1 min-w-[100px] items-center"
                >
                  <div
                    className={`flex-1 p-3 md:p-4 rounded-xl border text-center transition-all duration-200 hover:scale-[1.02] cursor-default
                      ${s.count > 0 ? "bg-accent/5 border-accent/20" : "bg-muted/10 border-border"}`}
                  >
                    <p
                      className={`text-xl md:text-2xl font-bold font-display tabular-nums ${s.count > 0 ? "text-accent" : "text-foreground"}`}
                    >
                      {s.count}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5 font-medium">
                      {s.stage}
                    </p>
                  </div>
                  {i < expenseStages.length - 1 && (
                    <div className="w-4 md:w-6 flex items-center justify-center shrink-0">
                      <svg
                        className="size-3 md:size-4 text-muted-foreground"
                        viewBox="0 0 16 16"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M5.7 13.7L4.3 12.3l4.3-4.3-4.3-4.3 1.4-1.4 5.7 5.7z" />
                      </svg>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Drill Sheet */}
      {drill && (
        <DrillSheet
          open={drill.open}
          onClose={() => setDrill(null)}
          title={drill.title}
          subtitle={drill.subtitle}
          rows={drill.rows}
          columns={drill.cols}
          moduleLink={drill.link}
        />
      )}
    </div>
  );
}
