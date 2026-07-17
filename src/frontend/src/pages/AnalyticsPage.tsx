import MobileDesktopRequired from "@/components/MobileDesktopRequired";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useProjects } from "@/hooks/useBackend";
import AppLayout from "@/layouts/AppLayout";
import { useNavigate } from "@tanstack/react-router";
import {
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  subMonths,
} from "date-fns";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  CalendarRange,
  DollarSign,
  Download,
  RefreshCw,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AnalyticsSkeleton, fmtUSD, toCsv } from "./analytics/AnalyticsShared";
import { FinanceAnalytics } from "./analytics/FinanceAnalytics";
import { PrincipalAnalytics } from "./analytics/PrincipalAnalytics";
import { ProjectManagerAnalytics } from "./analytics/ProjectManagerAnalytics";
import { StaffAnalytics } from "./analytics/StaffAnalytics";
import { HRAnalyticsTab } from "./hr/HRAnalyticsTab";

// ── Types ─────────────────────────────────────────────────────────────────────
type DatePreset = { label: string; start: string; end: string };
type SavedView = { name: string; preset: string; savedAt: string };

const STORAGE_KEY = "ccore-analytics-saved-views";

// ── Date presets ──────────────────────────────────────────────────────────────
function buildPresets(): DatePreset[] {
  const now = new Date();
  return [
    {
      label: "This Month",
      start: format(startOfMonth(now), "yyyy-MM-dd"),
      end: format(endOfMonth(now), "yyyy-MM-dd"),
    },
    {
      label: "Last Month",
      start: format(startOfMonth(subMonths(now, 1)), "yyyy-MM-dd"),
      end: format(endOfMonth(subMonths(now, 1)), "yyyy-MM-dd"),
    },
    {
      label: "Last 3 Months",
      start: format(startOfMonth(subMonths(now, 2)), "yyyy-MM-dd"),
      end: format(endOfMonth(now), "yyyy-MM-dd"),
    },
    {
      label: "This Year",
      start: format(startOfMonth(subMonths(now, 11)), "yyyy-MM-dd"),
      end: format(endOfMonth(now), "yyyy-MM-dd"),
    },
  ];
}

// ── Live KPI counter ──────────────────────────────────────────────────────────
function LivePulse() {
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setPulse((p) => !p), 4000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="relative flex size-2">
      <AnimatePresence>
        {pulse && (
          <motion.span
            key="ping"
            className="absolute inline-flex size-full rounded-full bg-success/60"
            initial={{ opacity: 0.8, scale: 1 }}
            animate={{ opacity: 0, scale: 2.5 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
          />
        )}
      </AnimatePresence>
      <span className="relative inline-flex size-2 rounded-full bg-success" />
    </span>
  );
}

// ── Anomaly Callouts ──────────────────────────────────────────────────────────
type AnomalyCallout = {
  id: string;
  severity: "warning" | "critical";
  headline: string;
  detail: string;
  action: string;
};

const DEMO_ANOMALIES: AnomalyCallout[] = [
  {
    id: "anomaly-1",
    severity: "critical",
    headline: "Burn rate spiked 40% this week",
    detail:
      "Ridgeline Campus exceeded projected hours by 38% — $22,400 over forecast.",
    action: "Review allocation",
  },
  {
    id: "anomaly-2",
    severity: "warning",
    headline: "2 invoices 60+ days overdue",
    detail:
      "INV-2026-039 and INV-2026-037 total $117,200 and have not been collected.",
    action: "View invoices",
  },
  {
    id: "anomaly-3",
    severity: "warning",
    headline: "Sofia Alvarez approaching over-allocation",
    detail:
      "Utilization at 97% this week — PTO scheduled next week will create coverage gap.",
    action: "Plan coverage",
  },
];

function AnomalyCallouts() {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [dismissAll, setDismissAll] = useState(false);
  const navigate = useNavigate();

  function handleAction(actionLabel: string) {
    const lower = actionLabel.toLowerCase();
    if (
      lower.includes("ar") ||
      lower.includes("invoice") ||
      lower.includes("billing")
    ) {
      navigate({ to: "/billing" });
    } else if (
      lower.includes("resource") ||
      lower.includes("utiliz") ||
      lower.includes("alloc") ||
      lower.includes("coverage")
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
    } else if (lower.includes("scenario")) {
      navigate({ to: "/scenario" });
    } else if (
      lower.includes("accounting") ||
      lower.includes("cash") ||
      lower.includes("revenue") ||
      lower.includes("breakdown")
    ) {
      navigate({ to: "/accounting" });
    } else {
      navigate({ to: "/dashboard" });
    }
  }

  const visible = dismissAll
    ? []
    : DEMO_ANOMALIES.filter((a) => !dismissed.has(a.id));

  if (visible.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-2"
      data-ocid="anomaly-callouts"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <AlertCircle className="size-3.5 text-warning" />
          <span className="text-xs font-semibold text-foreground">
            {visible.length} Active Alert{visible.length !== 1 ? "s" : ""}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDismissAll(true)}
          className="text-[10px] text-muted-foreground hover:text-foreground transition-colors"
        >
          Dismiss all
        </button>
      </div>

      <div className="space-y-2">
        <AnimatePresence>
          {visible.map((a, i) => (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, x: -16, height: 0 }}
              animate={{ opacity: 1, x: 0, height: "auto" }}
              exit={{ opacity: 0, x: 16, height: 0 }}
              transition={{ duration: 0.3, delay: i * 0.07 }}
              className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${
                a.severity === "critical"
                  ? "border-destructive/30 bg-destructive/5"
                  : "border-warning/30 bg-warning/5"
              }`}
            >
              <div className="shrink-0 mt-0.5">
                {a.severity === "critical" ? (
                  <AlertCircle className="size-4 text-destructive" />
                ) : (
                  <AlertTriangle className="size-4 text-warning" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p
                  className={`text-xs font-semibold ${a.severity === "critical" ? "text-destructive" : "text-warning"}`}
                >
                  {a.headline}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                  {a.detail}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  className={`text-[11px] font-medium flex items-center gap-1 transition-colors ${
                    a.severity === "critical"
                      ? "text-destructive hover:text-destructive/80"
                      : "text-warning hover:text-warning/80"
                  }`}
                  onClick={() => handleAction(a.action)}
                  data-ocid={`anomaly-action-${a.id}`}
                >
                  {a.action} <ArrowRight className="size-3" />
                </button>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  onClick={() => setDismissed((s) => new Set([...s, a.id]))}
                  aria-label="Dismiss alert"
                  data-ocid={`anomaly-dismiss-${a.id}`}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

// ── Role-Specific Insight Cards ───────────────────────────────────────────────
type InsightCard = {
  id: string;
  icon: React.ReactNode;
  headline: string;
  action: string;
  gradient: string;
  iconBg: string;
};

function buildInsights(role: string, userName?: string): InsightCard[] {
  if (role === "admin") {
    return [
      {
        id: "ins-a1",
        icon: <AlertCircle className="size-4 text-destructive" />,
        headline: "3 invoices are 60+ days overdue — $117,200 at risk",
        action: "View AR aging",
        gradient: "from-destructive/8 to-destructive/3",
        iconBg: "bg-destructive/10",
      },
      {
        id: "ins-a2",
        icon: <TrendingUp className="size-4 text-warning" />,
        headline: "Firm utilization at 82% — approaching optimal ceiling",
        action: "Open resource planning",
        gradient: "from-warning/8 to-warning/3",
        iconBg: "bg-warning/10",
      },
      {
        id: "ins-a3",
        icon: <Sparkles className="size-4 text-success" />,
        headline: "Revenue up 12% MoM — Ridgeline Campus driving growth",
        action: "View breakdown",
        gradient: "from-success/8 to-success/3",
        iconBg: "bg-success/10",
      },
    ];
  }
  if (role === "project_manager") {
    return [
      {
        id: "ins-pm1",
        icon: <AlertTriangle className="size-4 text-warning" />,
        headline:
          "Ridgeline Campus is burning 18% over projected rate this week",
        action: "Adjust allocations",
        gradient: "from-warning/8 to-warning/3",
        iconBg: "bg-warning/10",
      },
      {
        id: "ins-pm2",
        icon: <Zap className="size-4 text-accent" />,
        headline:
          "Harbor District Mixed-Use is on track — 2 weeks ahead of schedule",
        action: "Review timeline",
        gradient: "from-accent/8 to-accent/3",
        iconBg: "bg-accent/10",
      },
      {
        id: "ins-pm3",
        icon: <DollarSign className="size-4 text-success" />,
        headline: "2 invoices pending approval — $69,600 ready to bill",
        action: "Send invoices",
        gradient: "from-success/8 to-success/3",
        iconBg: "bg-success/10",
      },
    ];
  }
  // Staff
  const name = userName?.split(" ")[0] ?? "You";
  return [
    {
      id: "ins-s1",
      icon: <CalendarRange className="size-4 text-accent" />,
      headline: `${name} logged 34h this week — 6h remaining to hit target`,
      action: "Log time",
      gradient: "from-accent/8 to-accent/3",
      iconBg: "bg-accent/10",
    },
    {
      id: "ins-s2",
      icon: <TrendingUp className="size-4 text-success" />,
      headline: "Billability at 85% — above the firm average of 79%",
      action: "View breakdown",
      gradient: "from-success/8 to-success/3",
      iconBg: "bg-success/10",
    },
    {
      id: "ins-s3",
      icon: <AlertTriangle className="size-4 text-warning" />,
      headline: "2 expense reports pending approval — oldest is 8 days old",
      action: "Check expenses",
      gradient: "from-warning/8 to-warning/3",
      iconBg: "bg-warning/10",
    },
  ];
}

function InsightCards({ role, userName }: { role: string; userName?: string }) {
  const cards = buildInsights(role, userName);
  const navigate = useNavigate();

  function handleAction(actionLabel: string) {
    const lower = actionLabel.toLowerCase();
    if (
      lower.includes("ar") ||
      lower.includes("invoice") ||
      lower.includes("billing")
    ) {
      navigate({ to: "/billing" });
    } else if (
      lower.includes("resource") ||
      lower.includes("utiliz") ||
      lower.includes("alloc") ||
      lower.includes("coverage")
    ) {
      navigate({ to: "/resources" });
    } else if (
      lower.includes("project") ||
      lower.includes("budget") ||
      lower.includes("timeline") ||
      lower.includes("allocation")
    ) {
      navigate({ to: "/projects" });
    } else if (
      lower.includes("time") ||
      lower.includes("hour") ||
      lower.includes("log time")
    ) {
      navigate({ to: "/time-entry" });
    } else if (
      lower.includes("hr") ||
      lower.includes("employee") ||
      lower.includes("pto")
    ) {
      navigate({ to: "/hr" });
    } else if (lower.includes("expense")) {
      navigate({ to: "/expenses" });
    } else if (lower.includes("scenario")) {
      navigate({ to: "/scenario" });
    } else if (
      lower.includes("accounting") ||
      lower.includes("cash") ||
      lower.includes("revenue") ||
      lower.includes("breakdown")
    ) {
      navigate({ to: "/accounting" });
    } else {
      navigate({ to: "/dashboard" });
    }
  }
  return (
    <motion.div
      className="grid grid-cols-1 md:grid-cols-3 gap-3"
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: 0.09 } }, hidden: {} }}
      data-ocid="insight-cards"
    >
      {cards.map((card) => (
        <motion.div
          key={card.id}
          variants={{
            hidden: { opacity: 0, y: 14 },
            show: { opacity: 1, y: 0 },
          }}
          transition={{ duration: 0.4 }}
          className={`relative overflow-hidden rounded-xl border border-border/50 bg-gradient-to-br ${card.gradient} p-4 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 cursor-pointer group`}
          onClick={() => handleAction(card.action)}
          data-ocid={`insight-${card.id}`}
        >
          <div className="flex items-start gap-3">
            <div className={`p-2 rounded-lg shrink-0 ${card.iconBg}`}>
              {card.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground leading-snug">
                {card.headline}
              </p>
              <button
                type="button"
                className="mt-1.5 text-[11px] text-accent font-medium flex items-center gap-1 group-hover:gap-1.5 transition-all"
              >
                {card.action} <ArrowRight className="size-3" />
              </button>
            </div>
          </div>
        </motion.div>
      ))}
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const { user } = useAuth();
  const presets = useMemo(() => buildPresets(), []);
  const [activePreset, setActivePreset] = useState("Last 3 Months");
  const [dateRange, setDateRange] = useState<DatePreset>(
    () => presets.find((p) => p.label === "Last 3 Months") ?? presets[0],
  );
  const [lastRefreshed, setLastRefreshed] = useState(new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savedViews, setSavedViews] = useState<SavedView[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem(STORAGE_KEY) ?? "[]",
      ) as SavedView[];
    } catch {
      return [];
    }
  });
  const [showSavedDropdown, setShowSavedDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { data: projects, isLoading } = useProjects();

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally re-run on activePreset
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(t);
  }, [activePreset]);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setShowSavedDropdown(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      setLastRefreshed(new Date());
      toast.success("Analytics refreshed");
    }, 800);
  }, []);

  const handleExport = useCallback(() => {
    toCsv(
      ["Metric", "Value"],
      [
        [
          "Total Revenue",
          fmtUSD((projects ?? []).reduce((s, p) => s + p.spent, 0)),
        ],
        [
          "Active Projects",
          String((projects ?? []).filter((p) => p.status === "active").length),
        ],
        ["Firm Utilization", "82%"],
        ["Date Range", `${dateRange.start} to ${dateRange.end}`],
      ],
    );
  }, [projects, dateRange]);

  const handleSaveView = useCallback(() => {
    const name = window.prompt("Name this view:");
    if (!name) return;
    const view: SavedView = {
      name,
      preset: activePreset,
      savedAt: new Date().toISOString(),
    };
    const updated = [...savedViews, view];
    setSavedViews(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    toast.success(`View "${name}" saved`);
  }, [activePreset, savedViews]);

  const handleLoadView = useCallback(
    (view: SavedView) => {
      const found = presets.find((p) => p.label === view.preset);
      if (found) {
        setActivePreset(found.label);
        setDateRange(found);
        toast.success(`Loaded "${view.name}"`);
      }
      setShowSavedDropdown(false);
    },
    [presets],
  );

  const isAdmin = user?.role === "admin";
  const isPrincipal = user?.role === "principal";
  const isPM = user?.role === "project_manager";
  const isStaff = user?.role === "staff";
  const isFinance = user?.role === "finance";
  const isHR = user?.role === "hr";
  const roleKey = isAdmin
    ? "admin"
    : isPrincipal
      ? "principal"
      : isPM
        ? "project_manager"
        : isFinance
          ? "finance"
          : isHR
            ? "hr"
            : "staff";

  return (
    <AppLayout>
      <MobileDesktopRequired
        title="Analytics & Intelligence"
        description="Charts, tables, and financial dashboards render best on a larger screen. Open the app on your desktop for the full analytics experience."
        summaryLabel="Active projects"
        summaryValue={
          (projects ?? []).filter((p) => p.status === "active").length
        }
      >
        <div className="flex-1 overflow-y-auto">
          {/* ── Header ──────────────────────────────────────────────────────── */}
          <div className="border-b border-border bg-card px-4 md:px-8 py-4 md:py-5 sticky top-0 z-20">
            {/* Title row */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg md:text-xl font-display font-semibold text-foreground">
                    Analytics &amp; Intelligence
                  </h1>
                  <LivePulse />
                  <Badge className="text-[10px] h-5 px-2 bg-success/15 text-success border border-success/30 gap-1 hidden md:inline-flex">
                    <span className="size-1.5 rounded-full bg-success inline-block" />
                    Live Demo
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 hidden md:block">
                  {isAdmin && "Firm-wide insights — Admin view"}
                  {isPrincipal && "Firm-wide insights — Principal view"}
                  {isPM && "Project performance — Manager view"}
                  {isStaff && "Personal stats — Staff view"}
                  {isFinance && "Financial analytics — Finance view"}
                  {isHR && "People analytics — HR view"}
                  <span className="mx-1 text-muted-foreground">·</span>
                  Updated {format(lastRefreshed, "h:mm a")}
                </p>
              </div>

              {/* Desktop action buttons */}
              <div className="hidden md:flex items-center gap-2 flex-wrap">
                <div className="relative" ref={dropdownRef}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs h-8"
                    onClick={handleSaveView}
                    data-ocid="btn-save-view"
                  >
                    <BookmarkPlus className="size-3.5" /> Save View
                  </Button>
                  {savedViews.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-xs h-8 ml-1"
                      onClick={() => setShowSavedDropdown((p) => !p)}
                      data-ocid="btn-load-saved-views"
                    >
                      {savedViews.length} saved
                    </Button>
                  )}
                  <AnimatePresence>
                    {showSavedDropdown && (
                      <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 top-10 z-50 min-w-[200px] rounded-xl border border-border bg-card shadow-2xl p-1.5"
                      >
                        {savedViews.map((v) => (
                          <button
                            key={`${v.name}-${v.savedAt}`}
                            type="button"
                            className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted/50 text-xs text-foreground transition-colors"
                            onClick={() => handleLoadView(v)}
                          >
                            <p className="font-medium">{v.name}</p>
                            <p className="text-muted-foreground text-[10px]">
                              {v.preset} · saved{" "}
                              {format(new Date(v.savedAt), "MMM d")}
                            </p>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs h-8"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  data-ocid="btn-refresh-analytics"
                >
                  <RefreshCw
                    className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
                  />
                  Refresh
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs h-8"
                  onClick={handleExport}
                  data-ocid="btn-export-analytics"
                >
                  <Download className="size-3.5" /> Export CSV
                </Button>
              </div>

              {/* Mobile: icon-only buttons */}
              <div className="flex md:hidden items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  aria-label="Refresh analytics"
                >
                  <RefreshCw
                    className={`size-4 ${refreshing ? "animate-spin" : ""}`}
                  />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  onClick={handleExport}
                  aria-label="Export CSV"
                >
                  <Download className="size-4" />
                </Button>
              </div>
            </div>

            {/* Date preset tabs */}
            <div className="overflow-x-auto -mx-1 px-1">
              <div
                className="flex items-center gap-1 bg-muted rounded-lg p-1 w-max min-w-full"
                data-ocid="date-range-filter"
              >
                <CalendarRange className="size-3.5 text-muted-foreground mx-1 shrink-0" />
                {presets.map((p) => (
                  <Button
                    key={p.label}
                    variant={activePreset === p.label ? "default" : "ghost"}
                    size="sm"
                    className={`h-7 px-2.5 text-[11px] font-medium transition-smooth whitespace-nowrap shrink-0 ${
                      activePreset === p.label
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    onClick={() => {
                      setActivePreset(p.label);
                      setDateRange(p);
                    }}
                    data-ocid={`filter-${p.label.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="px-4 md:px-8 py-4 md:py-6 space-y-5 md:space-y-6">
            {/* Date context bar */}
            <motion.div
              className="flex items-center gap-2 flex-wrap"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              key={activePreset}
            >
              <div className="size-1.5 rounded-full bg-accent shrink-0" />
              <span className="text-xs text-muted-foreground">
                Showing{" "}
                <span className="font-medium text-foreground">
                  {dateRange.label}
                </span>
                :{" "}
                <span className="text-foreground">
                  {format(parseISO(dateRange.start), "MMM d, yyyy")}
                </span>
                {" to "}
                <span className="text-foreground">
                  {format(parseISO(dateRange.end), "MMM d, yyyy")}
                </span>
              </span>
              {(loading || isLoading) && (
                <Badge
                  variant="outline"
                  className="text-[10px] h-4 px-1.5 text-muted-foreground animate-pulse"
                >
                  Loading…
                </Badge>
              )}
            </motion.div>

            {/* ── Anomaly Callouts (admin/principal/PM only) ── */}
            {!loading && (isAdmin || isPrincipal || isPM) && (
              <AnomalyCallouts />
            )}

            {/* ── Role-Specific Insight Cards ── */}
            {!loading && (isAdmin || isPrincipal || isPM || isStaff) && (
              <InsightCards role={roleKey} userName={user?.name} />
            )}

            {/* ── ADMIN: Principal + Finance Tabs ── */}
            {isAdmin && (
              <Tabs defaultValue="principal" data-ocid="analytics-role-tabs">
                <div className="overflow-x-auto -mx-1 px-1">
                  <TabsList className="bg-muted h-9 w-max min-w-full">
                    <TabsTrigger
                      value="principal"
                      className="text-xs gap-1.5 data-[state=active]:bg-card whitespace-nowrap"
                    >
                      <TrendingUp className="size-3.5" /> Principal Overview
                    </TabsTrigger>
                    <TabsTrigger
                      value="finance"
                      className="text-xs gap-1.5 data-[state=active]:bg-card whitespace-nowrap"
                    >
                      <DollarSign className="size-3.5" /> Finance &amp; Billing
                    </TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent value="principal" className="mt-4 md:mt-6">
                  {loading ? (
                    <AnalyticsSkeleton />
                  ) : (
                    <PrincipalAnalytics loading={loading} />
                  )}
                </TabsContent>
                <TabsContent value="finance" className="mt-4 md:mt-6">
                  {loading ? <AnalyticsSkeleton /> : <FinanceAnalytics />}
                </TabsContent>
              </Tabs>
            )}

            {/* ── PRINCIPAL: same breadth as admin ── */}
            {isPrincipal && (
              <Tabs defaultValue="principal" data-ocid="analytics-role-tabs">
                <div className="overflow-x-auto -mx-1 px-1">
                  <TabsList className="bg-muted h-9 w-max min-w-full">
                    <TabsTrigger
                      value="principal"
                      className="text-xs gap-1.5 data-[state=active]:bg-card whitespace-nowrap"
                    >
                      <TrendingUp className="size-3.5" /> Principal Overview
                    </TabsTrigger>
                    <TabsTrigger
                      value="finance"
                      className="text-xs gap-1.5 data-[state=active]:bg-card whitespace-nowrap"
                    >
                      <DollarSign className="size-3.5" /> Finance &amp; Billing
                    </TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent value="principal" className="mt-4 md:mt-6">
                  {loading ? (
                    <AnalyticsSkeleton />
                  ) : (
                    <PrincipalAnalytics loading={loading} />
                  )}
                </TabsContent>
                <TabsContent value="finance" className="mt-4 md:mt-6">
                  {loading ? <AnalyticsSkeleton /> : <FinanceAnalytics />}
                </TabsContent>
              </Tabs>
            )}

            {/* ── PROJECT MANAGER ── */}
            {isPM &&
              user &&
              (loading ? (
                <AnalyticsSkeleton />
              ) : (
                <ProjectManagerAnalytics userId={user.id} />
              ))}

            {/* ── STAFF ── */}
            {isStaff &&
              user &&
              (loading ? (
                <AnalyticsSkeleton />
              ) : (
                <StaffAnalytics userId={user.id} />
              ))}

            {/* ── FINANCE ── */}
            {isFinance &&
              (loading ? <AnalyticsSkeleton /> : <FinanceAnalytics />)}

            {/* ── HR ── */}
            {isHR && (loading ? <AnalyticsSkeleton /> : <HRAnalyticsTab />)}

            {/* Footer */}
            <div className="text-center py-4 text-xs text-muted-foreground border-t border-border mt-8">
              © {new Date().getFullYear()}. Built with love using{" "}
              <a
                href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(typeof window !== "undefined" ? window.location.hostname : "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline"
              >
                caffeine.ai
              </a>
            </div>
          </div>
        </div>
      </MobileDesktopRequired>
    </AppLayout>
  );
}
