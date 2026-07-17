// ─────────────────────────────────────────────────────────────────────────────
// BQE Planner Dashboard — KPI cards + 5 analysis tabs
// Uses bqeEngine functions and bqeTypes only (isolated namespace)
// ─────────────────────────────────────────────────────────────────────────────

import {
  Activity,
  AlertTriangle,
  BarChart2,
  Grid,
  Plus,
  Target,
  TrendingUp,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  buildCapacityDemandCurve,
  buildGanttData,
  buildHeatmapData,
  buildSkillCoverageMap,
  computeAllCapacities,
} from "./bqeEngine";
import type { BQEDataMart, BQEScenario } from "./bqeTypes";

// ── Color constants — hex only (Recharts does NOT support oklch) ──────────────

const C = {
  green: "#22c55e",
  greenDark: "#16a34a",
  greenMid: "#4ade80",
  greenLight: "#86efac",
  amber: "#f59e0b",
  amberLight: "#fcd34d",
  red: "#ef4444",
  redLight: "#fca5a5",
  blue: "#3b82f6",
  purple: "#a855f7",
  teal: "#14b8a6",
  gray: "#6b7280",
  grayLight: "#d1d5db",
  gridLine: "rgba(107,114,128,0.2)",
  tooltipBg: "#1a1d23",
  // Project colors (green shades + accents)
  proj: ["#22c55e", "#16a34a", "#4ade80", "#14b8a6", "#86efac"],
} as const;

// ── Props ─────────────────────────────────────────────────────────────────────

interface BQEPlannerDashboardProps {
  mart: BQEDataMart;
  scenario: BQEScenario | null;
  onCreateScenario: () => void;
  onOpenImporter: () => void;
  onRegisterTabSwitcher?: (switchTab: (tab: string) => void) => void;
}

// ── Types ─────────────────────────────────────────────────────────────────────

type PeriodOption = "4" | "8" | "12";
type TabId = "overview" | "gantt" | "heatmap" | "capacity" | "skills";

// ── Helpers ───────────────────────────────────────────────────────────────────

function getPeriodDates(weeks: PeriodOption): { start: string; end: string } {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + Number.parseInt(weeks) * 7);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function fmt(n: number, decimals = 1): string {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function pct(n: number): string {
  return `${fmt(n, 1)}%`;
}

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: "overview", label: "Overview", icon: <Users size={15} /> },
  { id: "gantt", label: "Gantt", icon: <BarChart2 size={15} /> },
  { id: "heatmap", label: "Heatmap", icon: <Grid size={15} /> },
  { id: "capacity", label: "Capacity", icon: <Activity size={15} /> },
  { id: "skills", label: "Skills", icon: <Zap size={15} /> },
];

// ── Section header ─────────────────────────────────────────────────────────────

function SectionHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <div className="w-1 h-8 rounded-full bg-gradient-to-b from-primary to-primary/30 shrink-0" />
      <div>
        <h3 className="text-sm font-bold text-foreground font-display">
          {title}
        </h3>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
    </div>
  );
}

// ── KPI Card ──────────────────────────────────────────────────────────────────

function KpiCard({
  icon,
  label,
  value,
  sub,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
  danger?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border bg-card p-4 shadow-sm flex gap-3 items-start transition-all hover:shadow-md ${
        danger ? "border-destructive/40 bg-destructive/5" : "border-border"
      }`}
    >
      <div
        className={`mt-0.5 rounded-lg p-2 ${danger ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
          {label}
        </p>
        <p
          className={`text-2xl font-display font-bold tabular-nums ${danger ? "text-destructive" : "text-foreground"}`}
        >
          {value}
        </p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

// ── Custom Tooltip wrapper ─────────────────────────────────────────────────────

function ChartTooltipBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card shadow-lg p-3 text-sm min-w-44">
      {children}
    </div>
  );
}

// ── Overview Tab ──────────────────────────────────────────────────────────────

function OverviewTab({
  mart,
  period,
  onPeriodChange,
}: {
  mart: BQEDataMart;
  period: PeriodOption;
  onPeriodChange: (p: PeriodOption) => void;
}) {
  const { start, end } = getPeriodDates(period);
  const capacities = useMemo(
    () => computeAllCapacities(mart, start, end),
    [mart, start, end],
  );

  function statusPill(util: number, over: boolean) {
    if (over || util > 100)
      return (
        <span className="rounded-full px-2 py-0.5 text-xs font-semibold bg-destructive/10 text-destructive border border-destructive/20">
          Over-Allocated
        </span>
      );
    if (util > 80)
      return (
        <span className="rounded-full px-2 py-0.5 text-xs font-semibold bg-warning/10 text-warning border border-warning/20">
          Near Capacity
        </span>
      );
    return (
      <span className="rounded-full px-2 py-0.5 text-xs font-semibold bg-success/10 text-success border border-success/20">
        Available
      </span>
    );
  }

  // Build chart data for resource utilization bar chart
  const chartData = capacities.map((c) => ({
    name: c.resourceName.split(" ")[0], // first name only for chart
    utilization: Math.round(c.utilizationPct),
    over: c.overAllocated,
  }));

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Resource Capacity Overview"
        sub={`Next ${period} weeks — utilization, over-allocation, and available capacity`}
      />

      {/* Period toggle */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-sm text-muted-foreground">
          Analysis window:{" "}
          <strong className="text-foreground">next {period} weeks</strong>
        </p>
        <fieldset className="flex rounded-lg border border-border overflow-hidden text-xs font-medium">
          <legend className="sr-only">Period selector</legend>
          {(["4", "8", "12"] as PeriodOption[]).map((p) => (
            <button
              key={p}
              type="button"
              data-ocid={`bqe.period_${p}.toggle`}
              onClick={() => onPeriodChange(p)}
              className={`px-3 py-1.5 transition-colors ${period === p ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-muted"}`}
            >
              {p}W
            </button>
          ))}
        </fieldset>
      </div>

      {/* Utilization bar chart */}
      {chartData.length > 0 && (
        <div className="rounded-xl border border-border bg-card shadow-sm p-4">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
            Utilization % by Resource
          </p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={chartData}
              margin={{ top: 4, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={C.gridLine}
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: C.gray }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: C.gray }}
                tickLine={false}
                axisLine={false}
                unit="%"
                domain={[0, 120]}
              />
              <Tooltip
                cursor={{ fill: "rgba(107,114,128,0.08)" }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const val = payload[0]?.value as number;
                  return (
                    <ChartTooltipBox>
                      <p className="font-semibold text-foreground mb-1">
                        {label}
                      </p>
                      <p
                        className={
                          val > 100 ? "text-destructive" : "text-success"
                        }
                      >
                        Utilization:{" "}
                        <span className="font-mono font-bold">{val}%</span>
                      </p>
                    </ChartTooltipBox>
                  );
                }}
              />
              <ReferenceLine
                y={100}
                stroke={C.red}
                strokeDasharray="4 2"
                strokeWidth={1.5}
                label={{
                  value: "100%",
                  position: "right",
                  fontSize: 10,
                  fill: C.red,
                }}
              />
              <Bar dataKey="utilization" radius={[4, 4, 0, 0]} maxBarSize={40}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={
                      entry.over
                        ? C.red
                        : entry.utilization > 80
                          ? C.amber
                          : C.green
                    }
                    fillOpacity={0.85}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm inline-block"
                style={{ background: C.green }}
              />
              Available (&lt;80%)
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm inline-block"
                style={{ background: C.amber }}
              />
              Near Capacity (80–100%)
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm inline-block"
                style={{ background: C.red }}
              />
              Over-Allocated (&gt;100%)
            </span>
          </div>
        </div>
      )}

      {/* Detailed table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="text-left px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                Resource
              </th>
              <th className="text-left px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                Role
              </th>
              <th className="text-right px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                Std Hrs/Wk
              </th>
              <th className="text-right px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                PTO Hrs
              </th>
              <th className="text-right px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                Allocated
              </th>
              <th className="text-right px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                Available
              </th>
              <th className="text-right px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                Utilization
              </th>
              <th className="text-center px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {capacities.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-8 text-center text-sm text-muted-foreground"
                >
                  No capacity data available for this period.
                </td>
              </tr>
            ) : (
              capacities.map((c) => {
                const resource = mart.resources.find(
                  (r) => r.employeeId === c.resourceId,
                );
                return (
                  <tr
                    key={c.resourceId}
                    data-ocid={`bqe.overview.row.${c.resourceId}`}
                    className="border-b border-border/60 hover:bg-muted/30 transition-colors"
                  >
                    <td className="px-4 py-3 font-medium text-foreground">
                      {c.resourceName}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {resource?.role ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-mono text-foreground">
                      {fmt(resource?.standardHoursPerWeek ?? 0, 0)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-mono text-muted-foreground">
                      {fmt(c.ptoHours, 1)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-mono text-foreground">
                      {fmt(c.allocatedHours, 1)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right tabular-nums font-mono font-semibold ${c.overAllocated ? "text-destructive" : "text-success"}`}
                    >
                      {fmt(c.availableCapacity, 1)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full ${c.overAllocated ? "bg-destructive" : c.utilizationPct > 80 ? "bg-warning" : "bg-success"}`}
                            style={{
                              width: `${Math.min(c.utilizationPct, 100)}%`,
                            }}
                          />
                        </div>
                        <span
                          className={`tabular-nums font-mono font-bold text-xs ${c.overAllocated ? "text-destructive" : c.utilizationPct > 80 ? "text-warning" : "text-success"}`}
                        >
                          {pct(c.utilizationPct)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {statusPill(c.utilizationPct, c.overAllocated)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Gantt Tab ─────────────────────────────────────────────────────────────────

const BAR_HEIGHT = 28;

function GanttTab({ mart }: { mart: BQEDataMart }) {
  const [filterResource, setFilterResource] = useState<string>("all");

  const filterIds = filterResource === "all" ? undefined : [filterResource];
  const rows = useMemo(
    () => buildGanttData(mart, filterIds),
    [mart, filterIds],
  );

  const allDates = rows.flatMap((r) => [
    new Date(r.startDate).getTime(),
    new Date(r.endDate).getTime(),
  ]);
  const minDate = allDates.length ? Math.min(...allDates) : Date.now();
  const maxDate = allDates.length
    ? Math.max(...allDates)
    : Date.now() + 86400000 * 60;
  const totalMs = maxDate - minDate || 1;

  function toPercent(date: string) {
    return ((new Date(date).getTime() - minDate) / totalMs) * 100;
  }
  function widthPercent(start: string, end: string) {
    const w = toPercent(end) - toPercent(start);
    return Math.max(w, 1.5); // minimum 1.5% so bars are always visible
  }

  // Monthly labels for the Gantt header
  const monthLabels: { label: string; pct: number }[] = [];
  const cursor = new Date(minDate);
  cursor.setDate(1); // start of month
  while (cursor.getTime() <= maxDate) {
    const pctPos = ((cursor.getTime() - minDate) / totalMs) * 100;
    monthLabels.push({
      label: cursor.toLocaleDateString("en-US", {
        month: "short",
        year: "2-digit",
      }),
      pct: Math.max(pctPos, 0),
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }

  // Color legend by project
  const projectColors = mart.projects.map((p, i) => ({
    name: p.name,
    color: ["#22c55e", "#16a34a", "#4ade80", "#14b8a6", "#86efac"][i % 5],
  }));

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Project Timeline"
        sub="Task and phase scheduling across all projects and resources — hover bars for details"
      />
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label
            htmlFor="gantt-resource-filter"
            className="text-sm text-muted-foreground font-medium"
          >
            Filter:
          </label>
          <select
            id="gantt-resource-filter"
            data-ocid="bqe.gantt.resource_filter.select"
            value={filterResource}
            onChange={(e) => setFilterResource(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="all">All Resources</option>
            {mart.resources.map((r) => (
              <option key={r.employeeId} value={r.employeeId}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        {/* Color legend */}
        <div className="flex items-center gap-3 flex-wrap">
          {projectColors.map((p) => (
            <span
              key={p.name}
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <span
                className="w-3 h-3 rounded-sm inline-block"
                style={{ background: p.color }}
              />
              {p.name.split(" ").slice(0, 2).join(" ")}
            </span>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div
          data-ocid="bqe.gantt.empty_state"
          className="flex flex-col items-center justify-center h-48 text-muted-foreground text-sm"
        >
          No tasks match the selected filter.
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
          {/* Month header */}
          <div className="relative h-8 border-b border-border bg-muted/40 overflow-hidden ml-52">
            {monthLabels.map((ml) => (
              <span
                key={`mo-${ml.label}-${ml.pct.toFixed(0)}`}
                className="absolute text-xs font-semibold text-muted-foreground top-2 whitespace-nowrap"
                style={{ left: `${ml.pct.toFixed(1)}%` }}
              >
                {ml.label}
              </span>
            ))}
          </div>

          <div
            className="overflow-y-auto"
            style={{
              maxHeight: `${Math.min(rows.length * BAR_HEIGHT + 16, 520)}px`,
            }}
          >
            {rows.map((row) => (
              <div
                key={row.id}
                data-ocid={`bqe.gantt.row.${row.id}`}
                className="flex items-center hover:bg-muted/20 transition-colors"
                style={{ height: `${BAR_HEIGHT}px` }}
              >
                <div
                  className={`shrink-0 w-52 px-3 text-xs truncate ${row.type === "project" ? "font-bold text-foreground" : row.type === "phase" ? "font-semibold text-foreground/80" : "text-muted-foreground"}`}
                  title={row.label}
                  style={{
                    paddingLeft:
                      row.type === "task"
                        ? "24px"
                        : row.type === "phase"
                          ? "16px"
                          : "12px",
                  }}
                >
                  {row.label.trim()}
                </div>
                <div className="relative flex-1 h-5 mr-3 overflow-hidden">
                  {/* Today marker */}
                  <div
                    className="absolute inset-y-0 w-px bg-primary/50 z-10"
                    style={{
                      left: `${toPercent(new Date().toISOString().slice(0, 10)).toFixed(1)}%`,
                    }}
                  />
                  <div
                    className="absolute h-full rounded-sm opacity-85 transition-all cursor-default"
                    style={{
                      left: `${toPercent(row.startDate).toFixed(1)}%`,
                      width: `${widthPercent(row.startDate, row.endDate).toFixed(1)}%`,
                      backgroundColor: row.color,
                    }}
                    title={`${row.label.trim()}: ${row.startDate} → ${row.endDate} (${row.progress}% complete)`}
                  >
                    {/* Progress fill */}
                    <div
                      className="absolute inset-y-0 left-0 rounded-sm"
                      style={{
                        width: `${row.progress}%`,
                        backgroundColor: "rgba(255,255,255,0.3)",
                      }}
                    />
                    {row.progress > 15 && (
                      <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white drop-shadow">
                        {row.progress}%
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Today line label */}
          <div className="px-3 py-2 border-t border-border bg-muted/20 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="w-4 h-px bg-primary/50 inline-block" />
            Today:{" "}
            {new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Heatmap Tab ───────────────────────────────────────────────────────────────

function HeatmapTab({ mart }: { mart: BQEDataMart }) {
  const data = useMemo(() => buildHeatmapData(mart, 10), [mart]);

  if (data.length === 0 || data[0]?.length === 0) {
    return (
      <div
        data-ocid="bqe.heatmap.empty_state"
        className="flex flex-col items-center justify-center h-48 text-muted-foreground text-sm"
      >
        No resource data available.
      </div>
    );
  }

  const weekLabels = data[0]?.map((c) => c.weekLabel) ?? [];

  function cellBg(util: number): string {
    if (util === 0) return "rgba(107,114,128,0.12)";
    if (util > 100) return "rgba(239,68,68,0.75)";
    if (util >= 80) return "rgba(245,158,11,0.7)";
    if (util >= 50) return "rgba(34,197,94,0.65)";
    return "rgba(34,197,94,0.35)";
  }

  function cellTextColor(util: number): string {
    if (util === 0) return "text-muted-foreground";
    if (util > 100) return "text-white";
    if (util >= 80) return "text-foreground";
    return "text-white";
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Utilization Heatmap"
        sub="Weekly resource load per person — green=healthy, amber=near limit, red=over-allocated"
      />
      <div className="overflow-x-auto">
        <div className="min-w-max">
          {/* Week headers */}
          <div className="flex mb-1.5">
            <div className="w-44 shrink-0" />
            {weekLabels.map((wl) => (
              <div
                key={wl}
                className="w-20 text-center text-xs font-semibold text-muted-foreground px-1"
              >
                {wl}
              </div>
            ))}
          </div>

          {/* Resource rows */}
          {data.map((row, ri) => {
            const resource = mart.resources[ri];
            if (!resource) return null;
            return (
              <div
                key={resource.employeeId}
                data-ocid={`bqe.heatmap.row.${resource.employeeId}`}
                className="flex items-center mb-1.5 gap-1"
              >
                <div className="w-44 shrink-0 pr-2">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {resource.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {resource.role}
                  </p>
                </div>

                {row.map((cell) => (
                  <div
                    key={`${cell.resourceId}-${cell.weekStart}`}
                    title={`${cell.resourceName} — ${cell.weekLabel}\nAllocated: ${cell.allocatedHours}h of ${cell.availableHours + cell.allocatedHours}h available\nUtilization: ${cell.utilization}%`}
                    className={`w-20 h-12 rounded-lg flex flex-col items-center justify-center text-xs font-bold tabular-nums transition-all hover:scale-105 hover:shadow-md hover:z-10 cursor-default ${cellTextColor(cell.utilization)}`}
                    style={{ background: cellBg(cell.utilization) }}
                  >
                    <span className="text-sm leading-tight">
                      {cell.utilization > 0 ? `${cell.utilization}%` : "—"}
                    </span>
                    {cell.utilization > 0 && (
                      <span className="text-[10px] opacity-80">
                        {cell.allocatedHours}h
                      </span>
                    )}
                  </div>
                ))}
              </div>
            );
          })}

          {/* Legend */}
          <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1.5">
              <span
                className="w-4 h-4 rounded"
                style={{
                  background: "rgba(107,114,128,0.12)",
                  border: "1px solid rgba(107,114,128,0.2)",
                }}
              />
              No allocation
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-4 h-4 rounded"
                style={{ background: "rgba(34,197,94,0.35)" }}
              />
              &lt;50% light load
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-4 h-4 rounded"
                style={{ background: "rgba(34,197,94,0.65)" }}
              />
              50–79% healthy
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-4 h-4 rounded"
                style={{ background: "rgba(245,158,11,0.7)" }}
              />
              80–100% near limit
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-4 h-4 rounded"
                style={{ background: "rgba(239,68,68,0.75)" }}
              />
              &gt;100% over-allocated
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Capacity Tab ──────────────────────────────────────────────────────────────

interface TooltipEntry {
  value: number;
  name: string;
  color: string;
}

function CapacityTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const cap = payload.find((p) => p.name === "Capacity")?.value ?? 0;
  const dem = payload.find((p) => p.name === "Demand")?.value ?? 0;
  const sur = cap - dem;
  return (
    <ChartTooltipBox>
      <p className="font-semibold text-foreground mb-2">{label}</p>
      <p className="text-muted-foreground text-xs">
        Capacity:{" "}
        <span className="text-success font-mono font-bold">{fmt(cap, 0)}h</span>
      </p>
      <p className="text-muted-foreground text-xs">
        Demand:{" "}
        <span className="text-warning font-mono font-bold">{fmt(dem, 0)}h</span>
      </p>
      <p
        className={`mt-1.5 font-semibold text-xs ${sur >= 0 ? "text-success" : "text-destructive"}`}
      >
        {sur >= 0 ? "Surplus" : "Deficit"}:{" "}
        <span className="font-mono">{fmt(Math.abs(sur), 0)}h</span>
      </p>
    </ChartTooltipBox>
  );
}

function CapacityTab({ mart }: { mart: BQEDataMart }) {
  const curve = useMemo(() => buildCapacityDemandCurve(mart, 12), [mart]);
  const deficitWeeks = curve.filter((p) => p.surplus < 0);
  const maxVal = Math.max(
    ...curve.map((p) => Math.max(p.totalCapacity, p.totalDemand)),
    1,
  );

  const resourceCapData = useMemo(() => {
    const { start, end } = getPeriodDates("12");
    return computeAllCapacities(mart, start, end).map((c) => ({
      name: c.resourceName.split(" ")[0],
      capacity: Math.round((c.allocatedHours + c.availableCapacity) / 12),
      demand: Math.round(c.allocatedHours / 12),
      over: c.overAllocated,
    }));
  }, [mart]);

  if (curve.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-muted-foreground text-sm">
        No capacity data available for the next 12 weeks.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Capacity vs Demand"
        sub="12-week projection — green area shows total team capacity, amber shows allocated demand"
      />

      <div className="rounded-xl border border-border bg-card shadow-sm p-4">
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart
            data={curve}
            margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="capGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={C.green} stopOpacity={0.35} />
                <stop offset="95%" stopColor={C.green} stopOpacity={0.05} />
              </linearGradient>
              <linearGradient id="demGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={C.amber} stopOpacity={0.45} />
                <stop offset="95%" stopColor={C.amber} stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={C.gridLine} />
            <XAxis
              dataKey="weekLabel"
              tick={{ fontSize: 11, fill: C.gray }}
              tickLine={false}
              axisLine={false}
              interval={1}
            />
            <YAxis
              tick={{ fontSize: 11, fill: C.gray }}
              tickLine={false}
              axisLine={false}
              unit="h"
              domain={[0, Math.ceil(maxVal * 1.1)]}
            />
            <Tooltip content={<CapacityTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
              formatter={(value) => (
                <span style={{ color: C.gray, fontSize: 12 }}>{value}</span>
              )}
            />
            <ReferenceLine
              y={0}
              stroke={C.gray}
              strokeWidth={1}
              strokeOpacity={0.5}
            />
            <Area
              type="monotone"
              dataKey="totalCapacity"
              name="Capacity"
              stroke={C.green}
              strokeWidth={2.5}
              fill="url(#capGrad)"
              dot={false}
              activeDot={{
                r: 5,
                fill: C.green,
                stroke: "white",
                strokeWidth: 2,
              }}
            />
            <Area
              type="monotone"
              dataKey="totalDemand"
              name="Demand"
              stroke={C.amber}
              strokeWidth={2.5}
              fill="url(#demGrad)"
              dot={false}
              activeDot={{
                r: 5,
                fill: C.amber,
                stroke: "white",
                strokeWidth: 2,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Per-resource capacity bar chart */}
      <div className="rounded-xl border border-border bg-card shadow-sm p-4">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
          Weekly Capacity vs Demand by Resource (avg over 12 weeks)
        </p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart
            data={resourceCapData}
            margin={{ top: 4, right: 8, left: -16, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={C.gridLine}
              vertical={false}
            />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: C.gray }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: C.gray }}
              tickLine={false}
              axisLine={false}
              unit="h"
            />
            <Tooltip
              cursor={{ fill: "rgba(107,114,128,0.08)" }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const cap = (payload[0]?.value ?? 0) as number;
                const dem = (payload[1]?.value ?? 0) as number;
                return (
                  <ChartTooltipBox>
                    <p className="font-semibold text-foreground mb-1">
                      {label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Capacity/wk:{" "}
                      <span className="font-mono font-bold text-success">
                        {cap}h
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Demand/wk:{" "}
                      <span className="font-mono font-bold text-warning">
                        {dem}h
                      </span>
                    </p>
                  </ChartTooltipBox>
                );
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
              formatter={(value) => (
                <span style={{ color: C.gray, fontSize: 11 }}>{value}</span>
              )}
            />
            <Bar
              dataKey="capacity"
              name="Capacity/wk"
              fill={C.green}
              fillOpacity={0.4}
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
            />
            <Bar
              dataKey="demand"
              name="Demand/wk"
              fill={C.amber}
              fillOpacity={0.85}
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <p className="text-sm text-muted-foreground mb-1 font-medium">
            Deficit Weeks
          </p>
          <p
            className={`text-3xl font-display font-bold tabular-nums ${deficitWeeks.length > 0 ? "text-destructive" : "text-success"}`}
          >
            {deficitWeeks.length}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            out of {curve.length} projected weeks
          </p>
        </div>

        {deficitWeeks.length > 0 && (
          <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 shadow-sm">
            <p className="text-sm font-semibold text-destructive mb-2">
              Weeks in Deficit
            </p>
            <ul className="space-y-1">
              {deficitWeeks.slice(0, 5).map((w) => (
                <li
                  key={w.weekStart}
                  className="text-xs text-destructive flex items-center justify-between"
                >
                  <span>{w.weekLabel}</span>
                  <span className="font-mono font-bold">
                    {fmt(Math.abs(w.surplus), 0)}h short
                  </span>
                </li>
              ))}
              {deficitWeeks.length > 5 && (
                <li className="text-xs text-muted-foreground">
                  +{deficitWeeks.length - 5} more weeks
                </li>
              )}
            </ul>
          </div>
        )}

        {deficitWeeks.length === 0 && (
          <div className="rounded-xl border border-success/20 bg-success/5 p-4 shadow-sm flex items-center gap-3">
            <div className="size-8 rounded-full bg-success/20 flex items-center justify-center shrink-0">
              <TrendingUp size={16} className="text-success" />
            </div>
            <div>
              <p className="text-sm font-semibold text-success">
                Fully Staffed
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                No capacity gaps in the next 12 weeks
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Skills Tab ────────────────────────────────────────────────────────────────

function SkillsTab({ mart }: { mart: BQEDataMart }) {
  const rows = useMemo(() => buildSkillCoverageMap(mart), [mart]);

  const fullyCovered = rows.filter((r) => r.fullyCoveredBy.length > 0).length;
  const gapCount = rows.filter(
    (r) => r.fullyCoveredBy.length === 0 && r.requiredSkills.length > 0,
  ).length;

  // Chart data: each activity as a row with supply (fully covered) vs demand (total resources)
  const chartData = rows.map((r) => ({
    name:
      r.activityName.length > 20
        ? `${r.activityName.slice(0, 18)}…`
        : r.activityName,
    fullName: r.activityName,
    supply: r.fullyCoveredBy.length,
    partial: r.partiallyCoveredBy.length,
    gap:
      mart.resources.length -
      r.fullyCoveredBy.length -
      r.partiallyCoveredBy.length,
    coveragePct: r.coveragePct,
    isGap: r.fullyCoveredBy.length === 0 && r.requiredSkills.length > 0,
  }));

  function coverageBarColor(coverage: number) {
    if (coverage === 0) return "bg-destructive";
    if (coverage < 60) return "bg-warning";
    return "bg-success";
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Skill Coverage Map"
        sub="Which activities have qualified resources — red rows indicate staffing gaps that need immediate attention"
      />

      {/* Summary cards */}
      <div className="flex flex-wrap gap-4">
        <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
          <span className="text-xs text-muted-foreground uppercase tracking-wide block mb-0.5">
            Fully Covered
          </span>
          <span className="text-2xl font-display font-bold text-success tabular-nums">
            {fullyCovered}
          </span>
          <span className="text-xs text-muted-foreground ml-1">
            / {rows.length} activities
          </span>
        </div>
        <div
          className={`rounded-xl border px-4 py-3 shadow-sm ${gapCount > 0 ? "border-destructive/30 bg-destructive/5" : "border-border bg-card"}`}
        >
          <span className="text-xs text-muted-foreground uppercase tracking-wide block mb-0.5">
            Skill Gaps
          </span>
          <span
            className={`text-2xl font-display font-bold tabular-nums ${gapCount > 0 ? "text-destructive" : "text-success"}`}
          >
            {gapCount}
          </span>
          <span className="text-xs text-muted-foreground ml-1">activities</span>
        </div>
      </div>

      {/* Horizontal bar chart: resource coverage per activity */}
      {chartData.length > 0 && (
        <div className="rounded-xl border border-border bg-card shadow-sm p-4">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
            Resources per Activity (Fully Covered / Partial / Gap)
          </p>
          <ResponsiveContainer
            width="100%"
            height={Math.max(chartData.length * 36, 180)}
          >
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 2, right: 40, left: 8, bottom: 2 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={C.gridLine}
                horizontal={false}
              />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: C.gray }}
                tickLine={false}
                axisLine={false}
                domain={[0, mart.resources.length]}
                label={{
                  value: "# Resources",
                  position: "insideBottomRight",
                  offset: -4,
                  fontSize: 10,
                  fill: C.gray,
                }}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 11, fill: C.gray }}
                tickLine={false}
                axisLine={false}
                width={120}
              />
              <Tooltip
                cursor={{ fill: "rgba(107,114,128,0.08)" }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const row = chartData.find((r) => r.name === label);
                  return (
                    <ChartTooltipBox>
                      <p className="font-semibold text-foreground mb-1">
                        {row?.fullName ?? label}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Fully covered:{" "}
                        <span className="font-mono font-bold text-success">
                          {row?.supply ?? 0}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Partial match:{" "}
                        <span className="font-mono font-bold text-warning">
                          {row?.partial ?? 0}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        No match:{" "}
                        <span className="font-mono font-bold text-destructive">
                          {row?.gap ?? 0}
                        </span>
                      </p>
                      <p className="text-xs mt-1 font-semibold text-foreground">
                        Coverage: {row?.coveragePct.toFixed(0)}%
                      </p>
                    </ChartTooltipBox>
                  );
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
                formatter={(value) => (
                  <span style={{ color: C.gray, fontSize: 11 }}>{value}</span>
                )}
              />
              <Bar
                dataKey="supply"
                name="Fully Covered"
                stackId="a"
                fill={C.green}
                fillOpacity={0.85}
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="partial"
                name="Partial Match"
                stackId="a"
                fill={C.amber}
                fillOpacity={0.8}
              />
              <Bar
                dataKey="gap"
                name="No Match"
                stackId="a"
                fill={C.red}
                fillOpacity={0.7}
                radius={[0, 3, 3, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Detailed table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="text-left px-4 py-3 font-semibold text-foreground">
                Activity
              </th>
              <th className="text-left px-4 py-3 font-semibold text-foreground">
                Required Skills
              </th>
              <th className="text-left px-4 py-3 font-semibold text-foreground">
                Fully Covered By
              </th>
              <th className="text-left px-4 py-3 font-semibold text-foreground">
                Partial Match
              </th>
              <th className="text-left px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                Coverage
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-sm text-muted-foreground"
                >
                  No activities found in the data mart.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const isGap =
                  row.fullyCoveredBy.length === 0 &&
                  row.requiredSkills.length > 0;
                return (
                  <tr
                    key={row.activityId}
                    data-ocid={`bqe.skills.row.${row.activityId}`}
                    className={`border-b border-border/60 hover:bg-muted/20 transition-colors ${isGap ? "bg-destructive/5" : ""}`}
                  >
                    <td
                      className={`px-4 py-3 font-medium ${isGap ? "text-destructive" : "text-foreground"}`}
                    >
                      <div className="flex items-center gap-2">
                        {row.activityName}
                        {isGap && (
                          <span className="text-[10px] rounded-full px-1.5 py-0.5 bg-destructive/10 text-destructive border border-destructive/20">
                            Gap
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {row.requiredSkills.length === 0 ? (
                          <span className="text-xs text-muted-foreground italic">
                            None
                          </span>
                        ) : (
                          row.requiredSkills.map((s) => (
                            <span
                              key={s}
                              className="rounded-full px-2 py-0.5 text-xs bg-secondary text-secondary-foreground border border-border"
                            >
                              {s}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-success">
                      {row.fullyCoveredBy.length > 0
                        ? row.fullyCoveredBy.join(", ")
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-warning">
                      {row.partiallyCoveredBy.length > 0
                        ? row.partiallyCoveredBy.join(", ")
                        : "—"}
                    </td>
                    <td className="px-4 py-3 min-w-[120px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${coverageBarColor(row.coveragePct)}`}
                            style={{ width: `${row.coveragePct}%` }}
                          />
                        </div>
                        <span
                          className={`text-xs font-mono font-bold tabular-nums w-10 text-right ${row.coveragePct === 0 ? "text-destructive" : row.coveragePct < 60 ? "text-warning" : "text-success"}`}
                        >
                          {pct(row.coveragePct)}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Tab content with fade transition ──────────────────────────────────────────

function TabContent({
  activeTab,
  children,
}: { activeTab: string; children: React.ReactNode }) {
  const [displayedTab, setDisplayedTab] = useState(activeTab);
  const [fading, setFading] = useState(false);
  const contentRef = useRef<React.ReactNode>(children);

  useEffect(() => {
    if (activeTab !== displayedTab) {
      setFading(true);
      const timer = setTimeout(() => {
        contentRef.current = children;
        setDisplayedTab(activeTab);
        setFading(false);
      }, 120);
      return () => clearTimeout(timer);
    }
    contentRef.current = children;
  }, [activeTab, displayedTab, children]);

  return (
    <div
      className="transition-opacity duration-150"
      style={{ opacity: fading ? 0 : 1 }}
    >
      {fading ? contentRef.current : children}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function BQEPlannerDashboard({
  mart,
  scenario,
  onCreateScenario,
  onOpenImporter,
  onRegisterTabSwitcher,
}: BQEPlannerDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [period, setPeriod] = useState<PeriodOption>("8");

  useEffect(() => {
    if (onRegisterTabSwitcher) {
      onRegisterTabSwitcher((tab: string) => {
        if (
          ["overview", "gantt", "heatmap", "capacity", "skills"].includes(tab)
        ) {
          setActiveTab(tab as TabId);
        }
      });
    }
  }, [onRegisterTabSwitcher]);

  const { start, end } = getPeriodDates(period);
  const capacities = useMemo(
    () => computeAllCapacities(mart, start, end),
    [mart, start, end],
  );

  const overAllocated = capacities.filter((c) => c.overAllocated).length;
  const totalAllocatedHours = capacities.reduce(
    (s, c) => s + c.allocatedHours,
    0,
  );
  const avgUtil =
    capacities.length > 0
      ? capacities.reduce((s, c) => s + c.utilizationPct, 0) / capacities.length
      : 0;

  const skillRows = useMemo(() => buildSkillCoverageMap(mart), [mart]);
  const unmatchedActivities = skillRows.filter(
    (r) => r.fullyCoveredBy.length === 0 && r.requiredSkills.length > 0,
  ).length;

  if (mart.resources.length === 0) {
    return (
      <div
        data-ocid="bqe.dashboard.empty_state"
        className="flex flex-col items-center justify-center h-full min-h-[400px] gap-6 text-center px-8"
      >
        <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center">
          <BarChart2 size={36} className="text-primary" />
        </div>
        <div>
          <h3 className="text-xl font-display font-bold text-foreground mb-2">
            No Data Loaded
          </h3>
          <p className="text-muted-foreground text-sm max-w-sm">
            Import your firm's data to unlock capacity planning, skill coverage
            analysis, and scenario modeling.
          </p>
        </div>
        <button
          type="button"
          data-ocid="bqe.dashboard.import_cta.button"
          onClick={onOpenImporter}
          className="flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors shadow-sm"
        >
          <Upload size={16} />
          Import Data
        </button>
      </div>
    );
  }

  return (
    <div
      data-ocid="bqe.dashboard.page"
      className="flex flex-col h-full min-h-0 p-6"
    >
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
        <div>
          <h2 className="text-xl font-display font-bold text-foreground">
            Scenario Planner
          </h2>
          {scenario && (
            <p className="text-sm text-muted-foreground mt-0.5">
              Scenario:{" "}
              <span className="font-semibold text-primary">
                {scenario.name}
              </span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            data-ocid="bqe.dashboard.import_data.button"
            onClick={onOpenImporter}
            className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors"
          >
            <Upload size={14} />
            Import New Data
          </button>
          <button
            type="button"
            data-ocid="bqe.dashboard.new_scenario.button"
            onClick={onCreateScenario}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm"
          >
            <Plus size={14} />
            New Scenario
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <KpiCard
          icon={<Users size={18} />}
          label="Total Resources"
          value={mart.resources.length}
          sub={`${mart.projects.length} active projects`}
        />
        <KpiCard
          icon={<AlertTriangle size={18} />}
          label="Over-Allocated"
          value={overAllocated}
          sub={`of ${capacities.length} resources (${period}W)`}
          danger={overAllocated > 0}
        />
        <KpiCard
          icon={<TrendingUp size={18} />}
          label="Avg Utilization"
          value={pct(avgUtil)}
          sub={`${fmt(totalAllocatedHours, 0)}h total allocated`}
        />
        <KpiCard
          icon={<Target size={18} />}
          label="Skill Gaps"
          value={unmatchedActivities}
          sub={`of ${skillRows.length} activities`}
          danger={unmatchedActivities > 0}
        />
      </div>

      {/* Tabs */}
      <div
        className="flex border-b border-border mb-4 overflow-x-auto"
        role="tablist"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            data-ocid={`bqe.tab.${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
              activeTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content with fade transition */}
      <div className="flex-1 min-h-0 overflow-y-auto pb-4">
        <TabContent activeTab={activeTab}>
          {activeTab === "overview" && (
            <OverviewTab
              mart={mart}
              period={period}
              onPeriodChange={setPeriod}
            />
          )}
          {activeTab === "gantt" && <GanttTab mart={mart} />}
          {activeTab === "heatmap" && <HeatmapTab mart={mart} />}
          {activeTab === "capacity" && <CapacityTab mart={mart} />}
          {activeTab === "skills" && <SkillsTab mart={mart} />}
        </TabContent>
      </div>

      {/* Footer meta */}
      <div className="mt-2 pt-3 border-t border-border flex items-center gap-4 flex-wrap text-xs text-muted-foreground">
        <span>
          Snapshot:{" "}
          <span className="font-mono">{mart.snapshotId.slice(0, 28)}…</span>
        </span>
        <span>
          Imported:{" "}
          {new Date(mart.importedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
        <span>
          {mart.resources.length} resources · {mart.allocations.length}{" "}
          allocations · {mart.actuals.length} actuals
        </span>
      </div>
    </div>
  );
}
