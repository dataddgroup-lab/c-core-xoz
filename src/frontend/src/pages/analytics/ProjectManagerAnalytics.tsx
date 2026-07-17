import ProjectLink from "@/components/ProjectLink";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  DEMO_ALLOCATIONS,
  useProjects,
  useTimeEntries,
} from "@/hooks/useBackend";
import { Activity, Clock, FolderOpen, Target, Users } from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  C,
  ChartCardHeader,
  ChartSkeleton,
  ChartTooltip,
  DEMO_CLIENT_BILLING,
  DEMO_PROJECT_IDS,
  DEMO_TEAM_AVAIL,
  DrillSheet,
  type DrillState,
  KpiCard,
  StatusBadge,
  TICK,
  fmtH,
  fmtK,
  fmtUSD,
  toCsv,
} from "./AnalyticsShared";

void fmtK;

export function ProjectManagerAnalytics({ userId }: { userId: string }) {
  const { data: projects } = useProjects();
  const { data: timeEntries } = useTimeEntries();
  const [drill, setDrill] = useState<DrillState | null>(null);
  const [drillProject, setDrillProject] = useState<string | null>(null);

  const myProjects = useMemo(
    () => (projects ?? []).filter((p) => p.managerId === userId),
    [projects, userId],
  );

  const totalAllocated = DEMO_ALLOCATIONS.filter((a) =>
    myProjects.some((p) => p.id === a.projectId),
  ).reduce((s, a) => s + a.allocatedHours, 0);
  const totalUsed = Math.round(totalAllocated * 0.65);
  const totalRemaining = totalAllocated - totalUsed;
  const teamSize = new Set(
    DEMO_ALLOCATIONS.filter((a) =>
      myProjects.some((p) => p.id === a.projectId),
    ).map((a) => a.userId),
  ).size;

  const burnRateData = myProjects.map((p) => {
    const allocated = DEMO_ALLOCATIONS.filter(
      (a) => a.projectId === p.id,
    ).reduce((s, a) => s + a.allocatedHours, 0);
    const used = Math.round(allocated * 0.65);
    const remaining = Math.max(0, allocated - used);
    const contract = Math.round(p.budget / 180);
    return {
      project: p.name.split(" ").slice(0, 2).join(" "),
      allocated,
      used,
      remaining,
      contract,
    };
  });

  const budgetVariance = myProjects.map((p) => {
    const allocs = DEMO_ALLOCATIONS.filter((a) => a.projectId === p.id);
    const allocated = allocs.reduce((s, a) => s + a.allocatedHours, 0);
    const contractHours = Math.round(p.budget / 180);
    const used = Math.round(allocated * 0.65);
    const varianceH = contractHours - used;
    const variancePct =
      contractHours > 0 ? Math.round((varianceH / contractHours) * 100) : 0;
    const status: "critical" | "warning" | "on-track" =
      variancePct < -5 ? "critical" : variancePct < 10 ? "warning" : "on-track";
    return {
      id: p.id,
      project: p.name,
      client: p.clientName,
      contractHours,
      allocated,
      used,
      varianceH,
      variancePct,
      status,
    };
  });

  const drillEntries = useMemo(() => {
    if (!drillProject || !timeEntries) return [];
    return timeEntries
      .filter((e) => {
        const proj = myProjects.find(
          (p) =>
            p.name.split(" ").slice(0, 2).join(" ") === drillProject ||
            p.name === drillProject,
        );
        return proj && e.projectId === proj.id;
      })
      .map((e) => ({
        date: e.date,
        user: e.userName,
        activity: e.activity,
        hours: e.hours,
        billable: e.billableHours,
        notes: e.notes,
      }));
  }, [drillProject, timeEntries, myProjects]);

  return (
    <div className="space-y-4 md:space-y-6">
      {/* PM KPI Strip — 2 cols mobile, 5 cols desktop */}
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
            label: "Allocated Hours",
            value: fmtH(totalAllocated),
            sub: "across my projects",
            icon: <Target className="size-4 text-accent" />,
            trend: 4,
            accent: true,
          },
          {
            label: "Hours Used",
            value: fmtH(totalUsed),
            sub: "logged this period",
            icon: <Clock className="size-4 text-muted-foreground" />,
          },
          {
            label: "Hours Remaining",
            value: fmtH(totalRemaining),
            sub: "still available",
            icon: <Activity className="size-4 text-muted-foreground" />,
          },
          {
            label: "Team Size",
            value: String(teamSize),
            sub: "active members",
            icon: <Users className="size-4 text-muted-foreground" />,
          },
          {
            label: "Active Projects",
            value: String(myProjects.length),
            sub: "under my management",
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

      {/* Burn Rate + Team Availability — 1 col mobile, 2 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <Card
            data-ocid="chart-burn-rate"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Burn Rate by Project"
                subtitle="Click a bar to see underlying entries"
                onExport={() =>
                  toCsv(
                    ["Project", "Used", "Remaining", "Contract"],
                    burnRateData.map((d) => [
                      d.project,
                      d.used,
                      d.remaining,
                      d.contract,
                    ]),
                  )
                }
              />
            </CardHeader>
            <CardContent className="pt-2">
              {burnRateData.length === 0 ? (
                <ChartSkeleton />
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart
                    data={burnRateData}
                    margin={{ top: 4, right: 8, left: 8, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient
                        id="grad-burn-used"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor={C.teal} stopOpacity={1} />
                        <stop
                          offset="100%"
                          stopColor={C.teal}
                          stopOpacity={0.7}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={C.grid}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="project"
                      tick={{ ...TICK, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={TICK}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={fmtH}
                      width={44}
                    />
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
                    <Bar
                      dataKey="used"
                      name="Used"
                      stackId="a"
                      fill="url(#grad-burn-used)"
                      cursor="pointer"
                      isAnimationActive
                      animationDuration={800}
                      onClick={(e) =>
                        setDrillProject((e as { project: string }).project)
                      }
                    />
                    <Bar
                      dataKey="remaining"
                      name="Remaining"
                      stackId="a"
                      fill={`${C.tealDim}66`}
                      radius={[4, 4, 0, 0]}
                      cursor="pointer"
                      isAnimationActive
                      animationDuration={800}
                      onClick={(e) =>
                        setDrillProject((e as { project: string }).project)
                      }
                    />
                    <Bar
                      dataKey="contract"
                      name="Contract"
                      fill="transparent"
                      stroke={C.amber}
                      strokeWidth={1.5}
                      strokeDasharray="4 2"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.25 }}
        >
          <Card
            data-ocid="card-team-availability"
            className="bg-card/80 backdrop-blur-sm border-border/50"
          >
            <CardHeader className="pb-0">
              <ChartCardHeader
                title="Team Availability (Next 4 Weeks)"
                subtitle="Available hours accounting for PTO"
              />
            </CardHeader>
            <CardContent className="pt-2 space-y-3">
              {DEMO_TEAM_AVAIL.map((m, idx) => (
                <motion.div
                  key={m.name}
                  className="space-y-1.5"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.07 + 0.3 }}
                >
                  <div className="flex items-center justify-between">
                    <div className="min-w-0 flex-1 mr-2">
                      <p className="text-xs font-medium text-foreground truncate">
                        {m.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {m.title}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums shrink-0">
                      {m.w1 + m.w2 + m.w3 + m.w4}h
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {([m.w1, m.w2, m.w3, m.w4] as const).map((h, weekNum) => (
                      <div
                        key={`w${weekNum + 1}`}
                        className="flex-1 rounded text-center py-1.5 text-[10px] font-semibold transition-smooth"
                        style={{
                          backgroundColor: m.ptoWeeks.includes(weekNum + 1)
                            ? `${C.amber}22`
                            : h >= 16
                              ? `${C.teal}22`
                              : `${C.blue}22`,
                          color: m.ptoWeeks.includes(weekNum + 1)
                            ? C.amber
                            : h >= 16
                              ? C.teal
                              : C.blue,
                          border: `1px solid ${m.ptoWeeks.includes(weekNum + 1) ? `${C.amber}44` : h >= 16 ? `${C.teal}44` : `${C.blue}44`}`,
                        }}
                      >
                        {m.ptoWeeks.includes(weekNum + 1) ? "PTO" : `${h}h`}
                      </div>
                    ))}
                  </div>
                </motion.div>
              ))}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Budget Variance Table — horizontal scroll on mobile */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.35 }}
      >
        <Card
          data-ocid="table-budget-variance"
          className="bg-card/80 backdrop-blur-sm border-border/50"
        >
          <CardHeader className="pb-0">
            <ChartCardHeader
              title="Budget Variance by Project"
              onExport={() =>
                toCsv(
                  [
                    "Project",
                    "Contract h",
                    "Allocated",
                    "Used",
                    "Variance",
                    "Status",
                  ],
                  budgetVariance.map((r) => [
                    r.project,
                    r.contractHours,
                    r.allocated,
                    r.used,
                    r.varianceH,
                    r.status,
                  ]),
                )
              }
            />
          </CardHeader>
          <CardContent className="p-0 pt-2">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[500px]">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">
                      Project
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                      Contract h
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                      Allocated
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                      Used
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                      Variance
                    </th>
                    <th className="px-4 py-2.5 text-center font-medium text-muted-foreground">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {budgetVariance.map((r) => (
                    <tr
                      key={r.project}
                      className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors cursor-pointer"
                      onKeyDown={(e) =>
                        e.key === "Enter" &&
                        setDrill({ open: true, title: "", rows: [], cols: [] })
                      }
                      onClick={() =>
                        setDrill({
                          open: true,
                          title: `Budget Detail: ${r.project}`,
                          rows: [
                            {
                              project: r.project,
                              client: r.client,
                              contract: r.contractHours,
                              allocated: r.allocated,
                              used: r.used,
                              variance: r.varianceH,
                            },
                          ],
                          cols: [
                            { key: "project", label: "Project" },
                            { key: "client", label: "Client" },
                            { key: "contract", label: "Contract h" },
                            { key: "allocated", label: "Allocated h" },
                            { key: "used", label: "Used h" },
                            { key: "variance", label: "Variance h" },
                          ],
                          link: "Resource Planning",
                        })
                      }
                    >
                      <td className="px-4 py-2.5">
                        <ProjectLink
                          projectId={r.id}
                          projectName={r.project}
                          className="text-xs font-medium"
                        />
                        <p className="text-[10px] text-muted-foreground">
                          {r.client}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground tabular-nums">
                        {r.contractHours}h
                      </td>
                      <td className="px-4 py-2.5 text-right text-foreground tabular-nums">
                        {r.allocated}h
                      </td>
                      <td className="px-4 py-2.5 text-right text-foreground tabular-nums">
                        {r.used}h
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        <span
                          className={
                            r.varianceH >= 0
                              ? "text-success"
                              : "text-destructive"
                          }
                        >
                          {r.varianceH >= 0 ? "+" : ""}
                          {r.varianceH}h ({r.variancePct >= 0 ? "+" : ""}
                          {r.variancePct}%)
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Client Billing Status — horizontal scroll on mobile */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      >
        <Card
          data-ocid="table-client-billing"
          className="bg-card/80 backdrop-blur-sm border-border/50"
        >
          <CardHeader className="pb-0">
            <ChartCardHeader
              title="Client Billing Status"
              subtitle="Pending invoices by project"
              onExport={() =>
                toCsv(
                  [
                    "Project",
                    "Client",
                    "Pending Amount",
                    "Invoices Out",
                    "Last Billed",
                  ],
                  DEMO_CLIENT_BILLING.map((r) => [
                    r.project,
                    r.client,
                    r.pendingAmount,
                    r.invoicesOut,
                    r.lastBilled,
                  ]),
                )
              }
            />
          </CardHeader>
          <CardContent className="p-0 pt-2">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[400px]">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">
                      Project
                    </th>
                    <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">
                      Client
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">
                      Pending
                    </th>
                    <th className="px-4 py-2.5 text-center font-medium text-muted-foreground">
                      Invoices
                    </th>
                    <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">
                      Last Billed
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {DEMO_CLIENT_BILLING.map((r) => {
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
                              className="text-xs font-medium"
                            />
                          ) : (
                            <span className="font-medium text-foreground">
                              {r.project}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground truncate max-w-[120px]">
                          {r.client}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-foreground tabular-nums">
                          {fmtUSD(r.pendingAmount)}
                        </td>
                        <td className="px-4 py-2.5 text-center text-foreground tabular-nums">
                          {r.invoicesOut}
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          {r.lastBilled}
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

      {/* Drill Sheets */}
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
      <DrillSheet
        open={!!drillProject}
        onClose={() => setDrillProject(null)}
        title={`Time Entries — ${drillProject}`}
        subtitle="Individual records for this project"
        rows={drillEntries}
        columns={[
          { key: "date", label: "Date" },
          { key: "user", label: "Team Member" },
          { key: "activity", label: "Activity" },
          {
            key: "billable",
            label: "Billable h",
            fmt: (v) => fmtH(v as number),
          },
          { key: "notes", label: "Notes" },
        ]}
        moduleLink="Time Entry"
      />
    </div>
  );
}
