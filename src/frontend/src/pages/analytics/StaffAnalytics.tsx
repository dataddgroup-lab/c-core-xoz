import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  DEMO_ALLOCATIONS,
  useExpenses,
  usePTOBalance,
  usePTORequests,
  useTimeEntries,
} from "@/hooks/useBackend";
import { isWithinInterval, parseISO, startOfMonth } from "date-fns";
import { CalendarRange, Clock, FolderOpen, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import {
  C,
  ChartCardHeader,
  ChartTooltip,
  DEMO_EFFICIENCY_TREND,
  KpiCard,
  PALETTE,
  StatusBadge,
  TICK,
  fmtH,
} from "./AnalyticsShared";

export function StaffAnalytics({ userId }: { userId: string }) {
  const { data: timeEntries } = useTimeEntries(userId);
  const { data: ptoBalance } = usePTOBalance(userId);
  const { data: expenses } = useExpenses(userId, "staff");
  const { data: ptoRequests } = usePTORequests(userId, "staff");

  const myAllocations = useMemo(
    () => DEMO_ALLOCATIONS.filter((a) => a.userId === userId),
    [userId],
  );

  const projectBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of timeEntries ?? []) {
      map[e.projectName] = (map[e.projectName] ?? 0) + e.hours;
    }
    return Object.entries(map).map(([name, hours]) => ({ name, hours }));
  }, [timeEntries]);

  const hoursThisMonth = (timeEntries ?? [])
    .filter((e) => {
      try {
        return isWithinInterval(parseISO(e.date), {
          start: startOfMonth(new Date()),
          end: new Date(),
        });
      } catch {
        return true;
      }
    })
    .reduce((s, e) => s + e.hours, 0);

  const pendingExpenses = (expenses ?? []).filter(
    (e) => e.status === "Submitted" || e.status === "Draft",
  ).length;

  const donutData =
    projectBreakdown.length > 0
      ? projectBreakdown
      : [
          { name: "Civic Center", hours: 35 },
          { name: "Harbor District", hours: 18 },
          { name: "Administrative", hours: 6 },
        ];

  const billabilityPct = Math.round(
    ((timeEntries ?? []).reduce((s, e) => s + e.billableHours, 0) /
      Math.max(
        (timeEntries ?? []).reduce((s, e) => s + e.hours, 0),
        1,
      )) *
      100,
  );

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Staff KPIs — 2 cols mobile, 4 cols desktop */}
      <motion.div
        className="grid grid-cols-2 md:grid-cols-4 gap-3"
        initial="hidden"
        animate="show"
        variants={{
          show: { transition: { staggerChildren: 0.08 } },
          hidden: {},
        }}
      >
        {[
          {
            label: "Hours This Month",
            value: fmtH(hoursThisMonth),
            sub: "billable + non-billable",
            icon: <Clock className="size-4 text-accent" />,
            trend: 6,
            accent: true,
          },
          {
            label: "PTO Balance",
            value: `${ptoBalance?.remainingDays ?? 9}d`,
            sub: `${ptoBalance?.usedDays ?? 5} used of ${ptoBalance?.annualAllotment ?? 15}`,
            icon: <CalendarRange className="size-4 text-muted-foreground" />,
          },
          {
            label: "Expenses Pending",
            value: String(pendingExpenses),
            sub: "awaiting approval",
            icon: <Clock className="size-4 text-muted-foreground" />,
            warn: pendingExpenses > 0,
          },
          {
            label: "Projects Assigned",
            value: String(myAllocations.length),
            sub: "active allocations",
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
            <KpiCard {...kpi} shimmer />
          </motion.div>
        ))}
      </motion.div>

      {/* Billability + Efficiency row — 1 col mobile, then col-span on desktop */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
        >
          <Card className="bg-card/80 backdrop-blur-sm border-border/50">
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Billability"
                subtitle="% of hours billable this period"
              />
            </CardHeader>
            <CardContent className="pt-3">
              <div className="flex flex-col items-center gap-3">
                <div className="relative size-24">
                  <svg
                    viewBox="0 0 36 36"
                    className="size-full -rotate-90"
                    aria-label="Billability gauge"
                  >
                    <title>Billability</title>
                    <circle
                      cx="18"
                      cy="18"
                      r="15.9"
                      fill="none"
                      stroke={`${C.teal}22`}
                      strokeWidth="3.8"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15.9"
                      fill="none"
                      stroke={C.teal}
                      strokeWidth="3.8"
                      strokeDasharray={`${billabilityPct} 100`}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-bold font-display text-foreground tabular-nums">
                      {billabilityPct}%
                    </span>
                  </div>
                </div>
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">
                    Target:{" "}
                    <span className="text-foreground font-medium">80%</span>
                  </p>
                  {billabilityPct >= 80 ? (
                    <div className="flex items-center gap-1 justify-center mt-1">
                      <Sparkles className="size-3 text-success" />
                      <span className="text-[11px] text-success font-medium">
                        On track
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-warning font-medium">
                      Below target
                    </span>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          className="md:col-span-2"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <Card className="bg-card/80 backdrop-blur-sm border-border/50">
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Efficiency Trend"
                subtitle="Billable ÷ total hours over 6 months"
              />
            </CardHeader>
            <CardContent className="pt-2">
              <ResponsiveContainer width="100%" height={120}>
                <AreaChart
                  data={DEMO_EFFICIENCY_TREND}
                  margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="grad-staff-eff"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor={C.teal} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={C.teal} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="month"
                    tick={TICK}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip fmt={(v) => `${v}%`} />} />
                  <Area
                    type="monotone"
                    dataKey="eff"
                    name="Efficiency"
                    stroke={C.teal}
                    fill="url(#grad-staff-eff)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive
                    animationDuration={1000}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Time Distribution Donut + Project Allocations — 1 col mobile, 2 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.25 }}
        >
          <Card
            data-ocid="chart-time-distribution"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="My Time Distribution"
                subtitle="Hours split across projects this period"
              />
            </CardHeader>
            <CardContent className="pt-2">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={donutData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={3}
                    dataKey="hours"
                    nameKey="name"
                    isAnimationActive
                    animationDuration={900}
                  >
                    {donutData.map((d, i) => (
                      <Cell key={d.name} fill={PALETTE[i % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={<ChartTooltip fmt={(v) => fmtH(v as number)} />}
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
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <Card
            data-ocid="table-my-allocations"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader title="My Project Allocations" />
            </CardHeader>
            <CardContent className="p-0 pt-2">
              {myAllocations.length === 0 ? (
                <div className="flex items-center justify-center py-8">
                  <p className="text-xs text-muted-foreground">
                    No allocations for this period
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-[280px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">
                          Project
                        </th>
                        <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                          Alloc.
                        </th>
                        <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                          Used
                        </th>
                        <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                          %
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {myAllocations.map((a) => {
                        const used = Math.round(a.allocatedHours * 0.6);
                        const pct = Math.round((used / a.allocatedHours) * 100);
                        return (
                          <tr
                            key={a.id}
                            className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                          >
                            <td className="px-4 py-2.5 text-foreground">
                              {a.projectId.replace("proj-", "P")}
                            </td>
                            <td className="px-4 py-2.5 text-right text-muted-foreground tabular-nums">
                              {a.allocatedHours}h
                            </td>
                            <td className="px-4 py-2.5 text-right text-foreground tabular-nums">
                              {used}h
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <div className="w-10 h-1 rounded-full bg-muted overflow-hidden">
                                  <motion.div
                                    className="h-full rounded-full"
                                    style={{
                                      background:
                                        pct >= 90
                                          ? C.red
                                          : pct >= 75
                                            ? C.amber
                                            : C.teal,
                                    }}
                                    initial={{ width: 0 }}
                                    animate={{ width: `${pct}%` }}
                                    transition={{ duration: 0.8, delay: 0.4 }}
                                  />
                                </div>
                                <span className="font-semibold text-foreground tabular-nums">
                                  {pct}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* PTO + Expenses — 1 col mobile, 2 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.35 }}
        >
          <Card
            data-ocid="card-my-pto"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader title="My PTO Requests" />
            </CardHeader>
            <CardContent className="space-y-0 p-0 pt-2">
              {(ptoRequests ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground p-4">
                  No PTO requests yet
                </p>
              ) : (
                (ptoRequests ?? []).slice(0, 5).map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between px-4 py-2.5 border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                  >
                    <div className="min-w-0 flex-1 mr-2">
                      <p className="text-xs font-medium text-foreground">
                        {r.ptoType}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {r.startDate} → {r.endDate}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <Card
            data-ocid="card-my-expenses"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader title="My Recent Expenses" />
            </CardHeader>
            <CardContent className="space-y-0 p-0 pt-2">
              {(expenses ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground p-4">
                  No expenses submitted yet
                </p>
              ) : (
                (expenses ?? []).slice(0, 5).map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between px-4 py-2.5 border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                  >
                    <div className="min-w-0 flex-1 mr-2">
                      <p className="text-xs font-medium text-foreground truncate">
                        {e.description}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {e.category}
                      </p>
                    </div>
                    <StatusBadge status={e.status} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
