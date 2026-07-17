// ── Shared analytics types, formatters, colors, and utility components ─────────
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useNavigate } from "@tanstack/react-router";
import {
  BarChart2,
  FolderOpen,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";

// ── Color palette using CSS vars ─────────────────────────────────────────────
export const C = {
  teal: "oklch(var(--chart-5))",
  tealDim: "oklch(0.42 0.09 180)",
  tealBright: "oklch(0.72 0.14 180)",
  blue: "oklch(var(--chart-1))",
  blueDim: "oklch(0.45 0.12 240)",
  purple: "oklch(var(--chart-3))",
  amber: "oklch(var(--warning))",
  red: "oklch(var(--destructive))",
  green: "oklch(var(--success))",
  grid: "oklch(0.82 0.005 240)",
  muted: "oklch(0.45 0.01 240)",
  fg: "oklch(0.15 0.01 240)",
  card: "oklch(0.22 0.01 240)",
};

export const PALETTE = [
  C.teal,
  C.blue,
  C.purple,
  C.amber,
  C.green,
  C.tealBright,
  C.blueDim,
];

export const TICK = {
  fill: "oklch(0.35 0.01 240)",
  fontSize: 11,
  fontFamily: "Geist Mono, ui-monospace, monospace",
  fontWeight: 600,
  letterSpacing: "-0.025em",
};

// ── Formatters ────────────────────────────────────────────────────────────────
export const fmtUSD = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);

export const fmtK = (n: number) => {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`;
  return `$${n}`;
};

export const fmtH = (n: number) => `${Math.round(n)}h`;
export const fmtPct = (n: number) => `${Math.round(n)}%`;

// ── CSV export helper ─────────────────────────────────────────────────────────
export function toCsv(headers: string[], rows: (string | number)[][]): void {
  const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ccore-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast.success("Exported as CSV");
}

// ── Types ─────────────────────────────────────────────────────────────────────
export type ChartType = "bar" | "line" | "area";

export interface DrillRow {
  _rowKey?: string;
  [key: string]: string | number | undefined;
}

export interface DrillState {
  open: boolean;
  title: string;
  subtitle?: string;
  rows: DrillRow[];
  cols: { key: string; label: string; fmt?: (v: number | string) => string }[];
  link?: string;
}

// ── TrendBadge ────────────────────────────────────────────────────────────────
export function TrendBadge({
  value,
  suffix = "%",
}: { value: number; suffix?: string }) {
  const positive = value >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-semibold num ${positive ? "text-success" : "text-destructive"}`}
    >
      {positive ? (
        <TrendingUp className="size-3" />
      ) : (
        <TrendingDown className="size-3" />
      )}
      {positive ? "+" : ""}
      {value}
      {suffix}
    </span>
  );
}

// ── KpiCard ───────────────────────────────────────────────────────────────────
export function KpiCard({
  label,
  value,
  sub,
  icon,
  trend,
  loading,
  accent,
  warn,
  shimmer,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
  trend?: number;
  loading?: boolean;
  accent?: boolean;
  warn?: boolean;
  shimmer?: boolean;
}) {
  return (
    <div
      data-ocid={`kpi-${label.toLowerCase().replace(/\s+/g, "-")}`}
      className={`relative overflow-hidden rounded-xl border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg group
        ${accent ? "border-accent/30 bg-accent/5" : warn ? "border-warning/30 bg-warning/5" : "border-border bg-card/80 backdrop-blur-sm"}
        ${shimmer ? "before:absolute before:inset-0 before:bg-gradient-to-r before:from-transparent before:via-white/[0.04] before:to-transparent before:translate-x-[-200%] before:animate-[shimmer_2.5s_infinite] before:z-0" : ""}
      `}
    >
      <div className="relative z-10 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1">
              {label}
            </p>
            {loading ? (
              <Skeleton className="h-7 w-24 mb-1" />
            ) : (
              <p className="text-xl font-bold text-foreground leading-none kpi-value">
                {value}
              </p>
            )}
            {sub && (
              <p className="text-[11px] text-muted-foreground mt-1 truncate">
                {sub}
              </p>
            )}
            {trend !== undefined && !loading && (
              <div className="mt-1.5">
                <TrendBadge value={trend} />
              </div>
            )}
          </div>
          <div
            className={`p-2 rounded-lg shrink-0 mt-0.5 transition-transform duration-200 group-hover:scale-110
              ${accent ? "bg-accent/20" : warn ? "bg-warning/20" : "bg-muted"}`}
          >
            {icon}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Chart card header with actions ────────────────────────────────────────────
export function ChartCardHeader({
  title,
  subtitle,
  chartType,
  onChartTypeChange,
  showCompare,
  onToggleCompare,
  onExport,
  onDrillHint,
}: {
  title: string;
  subtitle?: string;
  chartType?: ChartType;
  onChartTypeChange?: (t: ChartType) => void;
  showCompare?: boolean;
  onToggleCompare?: () => void;
  onExport?: () => void;
  onDrillHint?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 pb-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground leading-tight">
          {title}
        </p>
        {subtitle && (
          <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p>
        )}
        {onDrillHint && (
          <p className="text-[10px] text-muted-foreground mt-0.5 italic">
            {onDrillHint}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {chartType && onChartTypeChange && (
          <div className="flex items-center bg-muted rounded-md p-0.5">
            {(["bar", "line", "area"] as ChartType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChartTypeChange(t)}
                className={`px-2 py-0.5 text-[10px] font-medium rounded transition-colors capitalize
                  ${chartType === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        {onToggleCompare && (
          <Button
            variant={showCompare ? "default" : "outline"}
            size="sm"
            className="h-6 px-2 text-[10px]"
            onClick={onToggleCompare}
          >
            vs. Prior
          </Button>
        )}
        {onExport && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
            onClick={onExport}
            title="Export CSV"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              role="img"
              aria-label="Export"
            >
              <title>Export</title>
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
            </svg>
          </Button>
        )}
      </div>
    </div>
  );
}

// ── Custom Recharts tooltip ───────────────────────────────────────────────────
export function ChartTooltip({
  active,
  payload,
  label,
  fmt,
  showCompare,
  comparePct,
}: {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    fill?: string;
    color?: string;
    stroke?: string;
  }>;
  label?: string;
  fmt?: (v: number, n: string) => string;
  showCompare?: boolean;
  comparePct?: number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-xl border border-border bg-card shadow-xl px-3.5 py-3 text-xs max-w-[260px]"
      style={{ backdropFilter: "blur(12px)" }}
    >
      {label && (
        <p className="font-semibold text-foreground mb-2 border-b border-border/60 pb-1.5 font-display tracking-tight">
          {label}
        </p>
      )}
      {payload.map((p) => (
        <div
          key={`${p.name}-${p.value}`}
          className="flex items-center justify-between gap-5 py-0.5"
        >
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block size-2 rounded-full shrink-0"
              style={{ background: p.fill ?? p.color ?? p.stroke ?? C.teal }}
            />
            <span className="text-muted-foreground">{p.name}</span>
          </div>
          <span className="font-bold text-foreground tabular-nums currency">
            {fmt ? fmt(p.value, p.name) : p.value}
          </span>
        </div>
      ))}
      {showCompare && comparePct !== undefined && (
        <div className="mt-2 pt-2 border-t border-border/50">
          <span
            className={`text-[10px] font-semibold pct ${comparePct >= 0 ? "text-success" : "text-destructive"}`}
          >
            {comparePct >= 0 ? "+" : ""}
            {comparePct}% vs. prior period
          </span>
        </div>
      )}
    </div>
  );
}

// ── Anomaly dot ───────────────────────────────────────────────────────────────
export function AnomalyDot(props: {
  cx?: number;
  cy?: number;
  value?: number;
  avg?: number;
}) {
  const { cx, cy, value, avg } = props;
  if (!cx || !cy || !value || !avg) return null;
  const isAnomaly = Math.abs(value - avg) / avg > 0.25;
  if (!isAnomaly) return null;
  return (
    <g>
      <circle cx={cx} cy={cy} r={5} fill={C.red} stroke="none" opacity={0.9} />
      <circle cx={cx} cy={cy} r={9} fill={C.red} stroke="none" opacity={0.2} />
    </g>
  );
}

// ── StatusBadge ───────────────────────────────────────────────────────────────
export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Paid: "bg-success/15 text-success border-success/30",
    Pending: "bg-warning/10 text-warning border-warning/30",
    Overdue: "bg-destructive/10 text-destructive border-destructive/30",
    "on-track": "bg-success/15 text-success border-success/30",
    warning: "bg-warning/10 text-warning border-warning/30",
    critical: "bg-destructive/10 text-destructive border-destructive/30",
    Submitted: "bg-accent/10 text-accent border-accent/30",
    Approved: "bg-success/15 text-success border-success/30",
    ManagerApproved: "bg-success/15 text-success border-success/30",
    Rejected: "bg-destructive/10 text-destructive border-destructive/30",
    Draft: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-all duration-300 ${map[status] ?? "bg-muted text-muted-foreground border-border"}`}
    >
      {status}
    </span>
  );
}

// ── Drill-down sheet ──────────────────────────────────────────────────────────
export function DrillSheet({
  open,
  onClose,
  title,
  subtitle,
  rows,
  columns,
  moduleLink,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  rows: DrillRow[];
  columns: {
    key: string;
    label: string;
    fmt?: (v: number | string) => string;
  }[];
  moduleLink?: string;
}) {
  const navigate = useNavigate();

  function handleModuleLink(link: string) {
    // If link looks like a route path, navigate directly
    if (link.startsWith("/")) {
      navigate({ to: link as "/" });
      onClose();
      return;
    }
    // Otherwise map by keywords
    const lower = link.toLowerCase();
    if (
      lower.includes("billing") ||
      lower.includes("invoice") ||
      lower.includes("ar")
    ) {
      navigate({ to: "/billing" });
    } else if (
      lower.includes("resource") ||
      lower.includes("utiliz") ||
      lower.includes("alloc")
    ) {
      navigate({ to: "/resources" });
    } else if (lower.includes("project") || lower.includes("budget")) {
      navigate({ to: "/projects" });
    } else if (lower.includes("time") || lower.includes("hour")) {
      navigate({ to: "/time-entry" });
    } else if (
      lower.includes("hr") ||
      lower.includes("employee") ||
      lower.includes("pto")
    ) {
      navigate({ to: "/hr" });
    } else if (lower.includes("expense")) {
      navigate({ to: "/expenses" });
    } else if (
      lower.includes("accounting") ||
      lower.includes("cash") ||
      lower.includes("finance")
    ) {
      navigate({ to: "/accounting" });
    } else if (lower.includes("scenario")) {
      navigate({ to: "/scenario" });
    } else {
      navigate({ to: "/dashboard" });
    }
    onClose();
  }
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-[540px] bg-card border-border overflow-y-auto">
        <SheetHeader className="pb-4 border-b border-border">
          <div className="flex items-start justify-between">
            <div>
              <SheetTitle className="font-display text-foreground text-base">
                {title}
              </SheetTitle>
              {subtitle && (
                <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground p-1 transition-colors"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
        </SheetHeader>
        <div className="pt-4 space-y-3">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
              <BarChart2 className="size-10 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No records found</p>
              <p className="text-xs text-muted-foreground">
                Try adjusting the date range
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-border overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/40 border-b border-border">
                      {columns.map((c) => (
                        <th
                          key={c.key}
                          className="px-3 py-2 text-left font-medium text-muted-foreground"
                        >
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, rowIdx) => (
                      <tr
                        key={
                          row._rowKey ??
                          `row-${rowIdx}-${String(Object.values(row)[0])}`
                        }
                        className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                      >
                        {columns.map((c) => (
                          <td key={c.key} className="px-3 py-2 text-foreground">
                            {c.fmt
                              ? c.fmt(row[c.key] as number)
                              : String(row[c.key] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {moduleLink && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full gap-2 text-xs"
                  onClick={() => handleModuleLink(moduleLink)}
                >
                  <FolderOpen className="size-3.5" />
                  View in {moduleLink}
                </Button>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── Empty chart state ─────────────────────────────────────────────────────────
export function ChartEmpty({
  message = "No data for selected period",
}: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-[220px] gap-3">
      <svg
        viewBox="0 0 64 64"
        className="size-12 text-muted-foreground"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        role="img"
        aria-label="No data"
      >
        <title>No data</title>
        <rect x="8" y="32" width="12" height="24" rx="2" />
        <rect x="26" y="20" width="12" height="36" rx="2" />
        <rect x="44" y="12" width="12" height="44" rx="2" />
        <line x1="4" y1="58" x2="60" y2="58" />
        <line x1="32" y1="4" x2="32" y2="10" strokeDasharray="3 3" />
        <circle cx="32" cy="14" r="4" />
        <line x1="30" y1="12" x2="34" y2="16" />
        <line x1="34" y1="12" x2="30" y2="16" />
      </svg>
      <p className="text-xs text-muted-foreground">{message}</p>
    </div>
  );
}

// ── Skeleton rows for loading states ──────────────────────────────────────────
export function ChartSkeleton({ height = 220 }: { height?: number }) {
  return (
    <div
      className="w-full rounded-lg shimmer skeleton-chart"
      style={{ height }}
    />
  );
}

// ── KPI Skeleton card ─────────────────────────────────────────────────────────
export function KPISkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card/80 p-4 space-y-2">
      <div className="shimmer skeleton-text w-24" />
      <div className="shimmer h-7 w-20" />
      <div className="shimmer skeleton-text w-32" />
    </div>
  );
}

// ── Analytics page skeleton ───────────────────────────────────────────────────
export function AnalyticsSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="grid grid-cols-4 gap-3">
        {["a", "b", "c", "d"].map((k) => (
          <KPISkeleton key={k} />
        ))}
      </div>
      <div className="shimmer skeleton-chart" />
    </div>
  );
}

// ── Chart container with shimmer overlay ──────────────────────────────────────
export function ChartContainer({
  isLoading,
  children,
  height = 220,
}: {
  isLoading: boolean;
  children: React.ReactNode;
  height?: number;
}) {
  if (isLoading) return <ChartSkeleton height={height} />;
  return <div className="animate-fade-in-up relative">{children}</div>;
}

// ── Gradient defs for SVG fills ───────────────────────────────────────────────
export function GradientDefs() {
  return (
    <defs>
      <linearGradient id="grad-teal" x1="0" y1="0" x2="0" y2="1">
        <stop offset="5%" stopColor={C.teal} stopOpacity={0.4} />
        <stop offset="95%" stopColor={C.teal} stopOpacity={0.02} />
      </linearGradient>
      <linearGradient id="grad-blue" x1="0" y1="0" x2="0" y2="1">
        <stop offset="5%" stopColor={C.blue} stopOpacity={0.4} />
        <stop offset="95%" stopColor={C.blue} stopOpacity={0.02} />
      </linearGradient>
      <linearGradient id="grad-purple" x1="0" y1="0" x2="0" y2="1">
        <stop offset="5%" stopColor={C.purple} stopOpacity={0.4} />
        <stop offset="95%" stopColor={C.purple} stopOpacity={0.02} />
      </linearGradient>
      <linearGradient id="grad-amber" x1="0" y1="0" x2="0" y2="1">
        <stop offset="5%" stopColor={C.amber} stopOpacity={0.4} />
        <stop offset="95%" stopColor={C.amber} stopOpacity={0.02} />
      </linearGradient>
      <linearGradient id="grad-green" x1="0" y1="0" x2="0" y2="1">
        <stop offset="5%" stopColor={C.green} stopOpacity={0.4} />
        <stop offset="95%" stopColor={C.green} stopOpacity={0.02} />
      </linearGradient>
    </defs>
  );
}

// ── Demo data ─────────────────────────────────────────────────────────────────
import { addDays, format } from "date-fns";

export const DEMO_MONTHLY_REVENUE = [
  {
    month: "Nov",
    civic: 42000,
    harbor: 68000,
    ridgeline: 95000,
    sunset: 8000,
    meridian: 12000,
  },
  {
    month: "Dec",
    civic: 38000,
    harbor: 72000,
    ridgeline: 102000,
    sunset: 4000,
    meridian: 18000,
  },
  {
    month: "Jan",
    civic: 51000,
    harbor: 85000,
    ridgeline: 115000,
    sunset: 0,
    meridian: 5000,
  },
  {
    month: "Feb",
    civic: 47000,
    harbor: 91000,
    ridgeline: 128000,
    sunset: 12000,
    meridian: 0,
  },
  {
    month: "Mar",
    civic: 55000,
    harbor: 78000,
    ridgeline: 142000,
    sunset: 18000,
    meridian: 0,
  },
  {
    month: "Apr",
    civic: 62000,
    harbor: 95000,
    ridgeline: 155000,
    sunset: 22000,
    meridian: 0,
  },
  // Forecast next 4 months
  {
    month: "May*",
    civic: 68000,
    harbor: 102000,
    ridgeline: 168000,
    sunset: 25000,
    meridian: 0,
    forecast: true,
  },
  {
    month: "Jun*",
    civic: 71000,
    harbor: 98000,
    ridgeline: 175000,
    sunset: 20000,
    meridian: 8000,
    forecast: true,
  },
  {
    month: "Jul*",
    civic: 65000,
    harbor: 110000,
    ridgeline: 182000,
    sunset: 15000,
    meridian: 12000,
    forecast: true,
  },
  {
    month: "Aug*",
    civic: 74000,
    harbor: 115000,
    ridgeline: 190000,
    sunset: 18000,
    meridian: 15000,
    forecast: true,
  },
];

export const DEMO_MONTHLY_REVENUE_PRIOR = [
  {
    month: "Nov",
    civic: 36000,
    harbor: 61000,
    ridgeline: 84000,
    sunset: 7200,
    meridian: 10800,
  },
  {
    month: "Dec",
    civic: 32300,
    harbor: 64800,
    ridgeline: 91800,
    sunset: 3600,
    meridian: 16200,
  },
  {
    month: "Jan",
    civic: 45900,
    harbor: 76500,
    ridgeline: 103500,
    sunset: 0,
    meridian: 4500,
  },
  {
    month: "Feb",
    civic: 42300,
    harbor: 81900,
    ridgeline: 115200,
    sunset: 10800,
    meridian: 0,
  },
  {
    month: "Mar",
    civic: 49500,
    harbor: 70200,
    ridgeline: 127800,
    sunset: 16200,
    meridian: 0,
  },
  {
    month: "Apr",
    civic: 55800,
    harbor: 85500,
    ridgeline: 139500,
    sunset: 19800,
    meridian: 0,
  },
];

export const DEMO_CASH_FLOW = Array.from({ length: 13 }, (_, i) => ({
  day: format(addDays(new Date(), i * 7 - 14), "MMM d"),
  actual: i < 3 ? 180000 + Math.random() * 40000 : null,
  forecast: 180000 + i * 8500 + Math.sin(i) * 12000,
  invoiced: 195000 + i * 9200,
}));

export const DEMO_WEEKLY_UTIL = [
  { week: "W46", alexandra: 72, marcus: 88, sofia: 95 },
  { week: "W47", alexandra: 68, marcus: 91, sofia: 88 },
  { week: "W48", alexandra: 78, marcus: 85, sofia: 92 },
  { week: "W49", alexandra: 65, marcus: 78, sofia: 97 },
  { week: "W50", alexandra: 82, marcus: 94, sofia: 85 },
  { week: "W51", alexandra: 75, marcus: 88, sofia: 90 },
  { week: "W52", alexandra: 70, marcus: 82, sofia: 78 },
  { week: "W1", alexandra: 85, marcus: 96, sofia: 93 },
];

export const DEMO_AR_AGING = [
  { bucket: "Current", amount: 142000, count: 4 },
  { bucket: "1–30 days", amount: 68500, count: 2 },
  { bucket: "31–60 days", amount: 29800, count: 1 },
  { bucket: "61–90 days", amount: 12400, count: 1 },
  { bucket: "90+ days", amount: 4200, count: 1 },
];

export const DEMO_WIP = [
  {
    project: "Civic Center Renovation",
    unbilledHours: 47.5,
    rate: 185,
    wip: 8787,
  },
  {
    project: "Harbor District Mixed-Use",
    unbilledHours: 32.0,
    rate: 195,
    wip: 6240,
  },
  {
    project: "Ridgeline Corporate Campus",
    unbilledHours: 84.0,
    rate: 165,
    wip: 13860,
  },
  { project: "Sunset Elementary", unbilledHours: 18.5, rate: 175, wip: 3237 },
];

export const DEMO_PIPELINE_STAGES = [
  { name: "Proposals", value: 5, fill: C.blue },
  { name: "Active Projects", value: 4, fill: C.teal },
  { name: "Invoicing", value: 3, fill: C.amber },
  { name: "Closed", value: 12, fill: C.green },
];

export const DEMO_REVENUE_RECOGNITION = [
  { month: "Nov", recognized: 198000, deferred: 45000 },
  { month: "Dec", recognized: 215000, deferred: 38000 },
  { month: "Jan", recognized: 252000, deferred: 52000 },
  { month: "Feb", recognized: 238000, deferred: 42000 },
  { month: "Mar", recognized: 275000, deferred: 58000 },
  { month: "Apr", recognized: 295000, deferred: 62000 },
];

export const DEMO_INVOICE_PIPELINE = [
  {
    id: "INV-2026-041",
    project: "Ridgeline Corporate Campus",
    amount: 52800,
    dueDate: "2026-04-20",
    status: "Overdue",
    daysOverdue: 8,
  },
  {
    id: "INV-2026-042",
    project: "Civic Center Renovation",
    amount: 28400,
    dueDate: "2026-04-30",
    status: "Pending",
    daysOverdue: 0,
  },
  {
    id: "INV-2026-043",
    project: "Harbor District Mixed-Use",
    amount: 41200,
    dueDate: "2026-05-05",
    status: "Pending",
    daysOverdue: 0,
  },
  {
    id: "INV-2026-040",
    project: "Sunset Elementary School",
    amount: 15600,
    dueDate: "2026-04-15",
    status: "Paid",
    daysOverdue: 0,
  },
  {
    id: "INV-2026-039",
    project: "Ridgeline Corporate Campus",
    amount: 65000,
    dueDate: "2026-04-05",
    status: "Overdue",
    daysOverdue: 23,
  },
];

export const DEMO_TEAM_AVAIL = [
  {
    name: "Sofia Alvarez",
    title: "Sr. Architect",
    w1: 8,
    w2: 12,
    w3: 20,
    w4: 16,
    ptoWeeks: [2],
  },
  {
    name: "Marcus Chen",
    title: "Project Manager",
    w1: 15,
    w2: 15,
    w3: 10,
    w4: 15,
    ptoWeeks: [],
  },
  {
    name: "James Okafor",
    title: "Architect",
    w1: 20,
    w2: 20,
    w3: 20,
    w4: 12,
    ptoWeeks: [],
  },
  {
    name: "Priya Sharma",
    title: "Designer",
    w1: 10,
    w2: 10,
    w3: 15,
    w4: 20,
    ptoWeeks: [],
  },
];

export const DEMO_CLIENT_BILLING = [
  {
    project: "Civic Center Renovation",
    client: "City of Westlake",
    pendingAmount: 28400,
    invoicesOut: 1,
    lastBilled: "2026-03-15",
  },
  {
    project: "Harbor District Mixed-Use",
    client: "Portside Development LLC",
    pendingAmount: 41200,
    invoicesOut: 1,
    lastBilled: "2026-03-28",
  },
  {
    project: "Ridgeline Corporate Campus",
    client: "Apex Technologies",
    pendingAmount: 117800,
    invoicesOut: 2,
    lastBilled: "2026-04-02",
  },
];

export const DEMO_PROJECT_IDS: Record<string, string> = {
  "Civic Center Renovation": "proj-1",
  "Harbor District Mixed-Use": "proj-2",
  "Ridgeline Corporate Campus": "proj-3",
  "Sunset Elementary School": "proj-4",
  "Sunset Elementary": "proj-4",
  "Meridian Tower Feasibility": "proj-5",
};

// ── Efficiency trend sparkline data ──────────────────────────────────────────
export const DEMO_EFFICIENCY_TREND = [
  { month: "Nov", eff: 74 },
  { month: "Dec", eff: 71 },
  { month: "Jan", eff: 78 },
  { month: "Feb", eff: 82 },
  { month: "Mar", eff: 79 },
  { month: "Apr", eff: 85 },
];

// ── Performance score composite data ─────────────────────────────────────────
export const DEMO_PERF_SCORE = [
  { name: "Utilization", value: 82, fill: C.teal },
  { name: "On-Time", value: 76, fill: C.blue },
  { name: "Budget Adherence", value: 88, fill: C.green },
];

export const COMPOSITE_SCORE = Math.round(
  DEMO_PERF_SCORE.reduce((s, d) => s + d.value, 0) / DEMO_PERF_SCORE.length,
);
