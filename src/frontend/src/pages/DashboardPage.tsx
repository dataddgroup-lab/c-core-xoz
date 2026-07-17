import { ErrorBoundary } from "@/components/ErrorBoundary";
import ProjectLink from "@/components/ProjectLink";
import ScenarioBriefingModal from "@/components/ScenarioBriefingModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  DEMO_ALLOCATIONS,
  DEMO_EXPENSES,
  DEMO_PTO_REQUESTS,
  useAllocationsByUser,
  useFirmFinancials,
  useFirmUtilization,
  usePTOBalance,
  usePTORequests,
  useProjectHealthSummary,
  useProjects,
  useTimeEntries,
  useUsers,
} from "@/hooks/useBackend";
import {
  markBriefingShown,
  useCaraMemory,
  wasBriefingShownThisSession,
} from "@/hooks/useCaraMemory";
import AppLayout from "@/layouts/AppLayout";
import { useBriefingsStore } from "@/store/appStore";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  DollarSign,
  FolderKanban,
  Receipt,
  Sparkles,
  Star,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  Users2,
  X,
  Zap,
} from "lucide-react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function pctFillClass(pct: number) {
  if (pct > 90) return "budget-progress-fill-critical";
  if (pct > 75) return "budget-progress-fill-warning";
  return "budget-progress-fill-on-track";
}

function healthClass(status: "on-track" | "warning" | "critical") {
  if (status === "critical") return "status-critical";
  if (status === "warning") return "status-warning";
  return "status-on-track";
}

function daysUntil(dateStr: string) {
  const diff = new Date(dateStr).getTime() - Date.now();
  return Math.ceil(diff / 86400000);
}

function timeAgo(ms: number) {
  const diff = Date.now() - ms;
  const d = Math.floor(diff / 86400000);
  if (d === 0) return "Today";
  if (d === 1) return "Yesterday";
  return `${d}d ago`;
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

// ── Animated Counter ──────────────────────────────────────────────────────────

function AnimatedNumber({
  value,
  prefix = "",
  suffix = "",
  duration = 1.2,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}) {
  const motionVal = useMotionValue(0);
  const rounded = useTransform(motionVal, (v) =>
    Math.round(v).toLocaleString("en-US"),
  );
  const [display, setDisplay] = useState("0");

  useEffect(() => {
    const controls = animate(motionVal, value, {
      duration,
      ease: "easeOut",
    });
    const unsubscribe = rounded.on("change", (v) => setDisplay(v));
    return () => {
      controls.stop();
      unsubscribe();
    };
  }, [value, duration, motionVal, rounded]);

  return (
    <span className="kpi-value text-2xl md:text-3xl text-foreground">
      {prefix}
      {display}
      {suffix}
    </span>
  );
}

function AnimatedCurrencyNumber({ value }: { value: number }) {
  const motionVal = useMotionValue(0);
  const [display, setDisplay] = useState("$0");

  useEffect(() => {
    const controls = animate(motionVal, value, {
      duration: 1.2,
      ease: "easeOut",
    });
    const unsubscribe = motionVal.on("change", (v) =>
      setDisplay(
        new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        }).format(Math.round(v)),
      ),
    );
    return () => {
      controls.stop();
      unsubscribe();
    };
  }, [value, motionVal]);

  return (
    <span className="kpi-value text-2xl md:text-3xl text-foreground">
      {display}
    </span>
  );
}

// ── Shimmer skeleton strip ────────────────────────────────────────────────────

const SKELETON_KEYS = ["a", "b", "c", "d"];
function SkeletonStrip({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
      {SKELETON_KEYS.slice(0, count).map((k) => (
        <Card key={k}>
          <CardContent className="p-4 md:p-5">
            <Skeleton className="h-4 w-24 mb-2" />
            <Skeleton className="h-7 w-16 mb-1" />
            <Skeleton className="h-3 w-32" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ── WOW KPI Card ──────────────────────────────────────────────────────────────

type KpiAccent =
  | "accent"
  | "success"
  | "warning"
  | "chart-1"
  | "chart-2"
  | "chart-3";

function KpiCard({
  title,
  value,
  valueType = "number",
  sub,
  icon,
  loading,
  trend,
  accentColor = "accent",
  to,
  index = 0,
}: {
  title: string;
  value: number;
  valueType?: "number" | "currency" | "percent";
  sub: string;
  icon: React.ReactNode;
  loading?: boolean;
  trend?: "up" | "down" | "neutral";
  accentColor?: KpiAccent;
  to?: string;
  index?: number;
}) {
  const navigate = useNavigate();
  const borderColorMap: Record<KpiAccent, string> = {
    accent: "border-l-accent",
    success: "border-l-success",
    warning: "border-l-warning",
    "chart-1": "border-l-[hsl(var(--chart-1))]",
    "chart-2": "border-l-[hsl(var(--chart-2))]",
    "chart-3": "border-l-[hsl(var(--chart-3))]",
  };
  const iconBgMap: Record<KpiAccent, string> = {
    accent: "bg-accent/15 text-accent",
    success: "bg-success/15 text-success",
    warning: "bg-warning/15 text-warning",
    "chart-1": "bg-primary/15 text-primary",
    "chart-2": "bg-accent/15 text-accent",
    "chart-3": "bg-success/15 text-success",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.4, ease: "easeOut" }}
      onClick={() => to && navigate({ to })}
      className={`rounded-xl border border-border border-l-4 ${borderColorMap[accentColor]} bg-card/80 backdrop-blur-sm p-5 shadow-card hover:-translate-y-1 hover:shadow-lg transition-all duration-200 ${to ? "cursor-pointer" : ""}`}
      data-ocid={`kpi-${title.toLowerCase().replace(/\s/g, "-")}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-1.5">
            {title}
          </p>
          {loading ? (
            <Skeleton className="h-8 w-28 mb-1" />
          ) : (
            <p className="leading-none mb-1">
              {valueType === "currency" ? (
                <AnimatedCurrencyNumber value={value} />
              ) : valueType === "percent" ? (
                <AnimatedNumber value={value} suffix="%" />
              ) : (
                <AnimatedNumber value={value} />
              )}
            </p>
          )}
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1.5">
            {trend === "up" && (
              <ArrowUpRight className="size-3 text-success shrink-0" />
            )}
            {sub}
          </p>
        </div>
        <div className={`p-2.5 rounded-xl ${iconBgMap[accentColor]} shrink-0`}>
          {icon}
        </div>
      </div>
      {to && (
        <div className="mt-3 flex items-center gap-1 text-xs text-accent font-medium opacity-0 group-hover:opacity-100">
          <ArrowRight className="size-3" />
        </div>
      )}
    </motion.div>
  );
}

// ── Circular Progress Ring ────────────────────────────────────────────────────

function CircularRing({
  pct,
  size = 80,
  stroke = 8,
  color = "var(--accent)",
}: {
  pct: number;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (Math.min(pct, 100) / 100) * circ;

  return (
    <svg
      width={size}
      height={size}
      className="rotate-[-90deg]"
      aria-hidden="true"
    >
      <title>Progress ring</title>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="oklch(var(--muted))"
        strokeWidth={stroke}
      />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: circ - dash }}
        transition={{ duration: 1.4, ease: "easeOut", delay: 0.3 }}
      />
    </svg>
  );
}

// ── Critical Alert Banner ─────────────────────────────────────────────────────

function CriticalAlertsBanner({
  projectsOverBudget,
}: {
  projectsOverBudget: number;
}) {
  const [dismissed, setDismissed] = useState(() => {
    return sessionStorage.getItem("dash-alert-dismissed") === "1";
  });

  if (dismissed || projectsOverBudget === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3 }}
      className="mx-4 md:mx-8 mb-4 flex items-center gap-3 rounded-xl bg-destructive/10 border border-destructive/30 px-4 py-3"
      data-ocid="critical-alert-banner"
    >
      <span className="relative flex size-2.5 shrink-0">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75" />
        <span className="relative inline-flex rounded-full size-2.5 bg-destructive" />
      </span>
      <span className="text-sm text-destructive font-semibold flex-1 min-w-0">
        {projectsOverBudget} project{projectsOverBudget > 1 ? "s" : ""} over 80%
        budget — immediate attention required
      </span>
      <Link
        to="/projects"
        className="text-xs text-destructive underline underline-offset-2 hover:opacity-80 shrink-0 hidden sm:inline"
      >
        Review →
      </Link>
      <button
        type="button"
        aria-label="Dismiss alert"
        onClick={() => {
          setDismissed(true);
          sessionStorage.setItem("dash-alert-dismissed", "1");
        }}
        className="ml-1 text-destructive/70 hover:text-destructive shrink-0 p-1"
      >
        <X className="size-4" />
      </button>
    </motion.div>
  );
}

// SpeedDial removed — FloatingActionButton in AppLayout owns the bottom-right corner exclusively

// ── Role Priority Cards ───────────────────────────────────────────────────────
// Decluttered home screen: 3–4 role-specific action cards + CARA briefing card.
// Appears at the top of every dashboard ABOVE the existing analytics content.

interface PriorityCard {
  id: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badge?: number | string;
  badgeColor?: "red" | "amber" | "green";
  to: string;
  accent?: "accent" | "warning" | "success" | "destructive";
}

function RolePriorityCards({ role, userId }: { role: string; userId: string }) {
  const navigate = useNavigate();
  const firmFinancials = useFirmFinancials();
  const firmUtilization = useFirmUtilization();
  const { data: projects } = useProjects();
  const { data: users } = useUsers();
  const { data: livePTORequests } = usePTORequests(userId, role);

  /** Open CARA overlay and inject a message to start the approval walk */
  function openCaraApprovals() {
    window.dispatchEvent(new CustomEvent("cara:open-ai-panel"));
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("cara:overlay-inject", {
          detail: { question: "Walk me through my pending approvals" },
        }),
      );
    }, 200);
  }

  /** Navigate to the team page (never triggers log-time) */
  function goToTeam() {
    navigate({ to: "/team" });
  }

  const pendingExpenses = firmFinancials.pendingExpenses;
  const pendingPTO = (livePTORequests ?? []).filter(
    (r) => r.status === "Submitted",
  ).length;
  const atRisk = (projects ?? []).filter(
    (p) => p.status === "active" && p.budget > 0 && p.spent / p.budget > 0.8,
  ).length;
  const activeProjectsCount = (projects ?? []).filter(
    (p) => p.status === "active",
  ).length;
  const teamSize = (users ?? []).length;

  const cardsByRole: Record<string, PriorityCard[]> = {
    admin: [
      {
        id: "review-approvals",
        icon: <CheckCircle2 className="size-5" />,
        title: "Review Approvals",
        subtitle:
          pendingExpenses + pendingPTO > 0
            ? `${pendingExpenses + pendingPTO} awaiting action`
            : "All clear",
        badge:
          pendingExpenses + pendingPTO > 0
            ? pendingExpenses + pendingPTO
            : undefined,
        badgeColor: "red",
        to: "/expenses",
        accent: pendingExpenses + pendingPTO > 0 ? "warning" : "accent",
      },
      {
        id: "team-capacity",
        icon: <Users className="size-5" />,
        title: "Team Capacity",
        subtitle: `${firmUtilization.averageUtilization}% avg utilization · ${teamSize} people`,
        to: "/resources",
        accent: "accent",
      },
      {
        id: "project-health",
        icon: <FolderKanban className="size-5" />,
        title: "Project Health",
        subtitle:
          atRisk > 0
            ? `${atRisk} over 80% budget`
            : `${activeProjectsCount} active, all healthy`,
        badge: atRisk > 0 ? atRisk : undefined,
        badgeColor: "red",
        to: "/projects",
        accent: atRisk > 0 ? "warning" : "success",
      },
      {
        id: "firm-health",
        icon: <BarChart3 className="size-5" />,
        title: "Firm Health",
        subtitle: `${fmt(firmFinancials.totalRevenue)} revenue · ${fmt(firmFinancials.netIncome)} net`,
        to: "/analytics",
        accent: "success",
      },
    ],
    principal: [
      {
        id: "firm-health",
        icon: <BarChart3 className="size-5" />,
        title: "Firm Health",
        subtitle: `${fmt(firmFinancials.totalRevenue)} revenue · ${fmt(firmFinancials.netIncome)} net`,
        to: "/analytics",
        accent: "success",
      },
      {
        id: "projects",
        icon: <FolderKanban className="size-5" />,
        title: "Active Projects",
        subtitle: `${activeProjectsCount} projects · ${atRisk} at risk`,
        badge: atRisk > 0 ? atRisk : undefined,
        badgeColor: "amber",
        to: "/projects",
        accent: atRisk > 0 ? "warning" : "accent",
      },
      {
        id: "resources",
        icon: <Users2 className="size-5" />,
        title: "Resource Planning",
        subtitle: `${firmUtilization.averageUtilization}% utilization · ${teamSize} people`,
        to: "/resources",
        accent: "accent",
      },
      {
        id: "scenario",
        icon: <Target className="size-5" />,
        title: "Run a Scenario",
        subtitle: "AI what-if modeling",
        to: "/scenario",
        accent: "accent",
      },
    ],
    project_manager: [
      {
        id: "my-projects",
        icon: <FolderKanban className="size-5" />,
        title: "My Projects",
        subtitle: `${(projects ?? []).filter((p) => p.managerId === userId && p.status === "active").length} active`,
        to: "/projects",
        accent: "accent",
      },
      {
        id: "approvals",
        icon: <CheckCircle2 className="size-5" />,
        title: "Pending Approvals",
        subtitle:
          pendingExpenses + pendingPTO > 0
            ? `${pendingExpenses + pendingPTO} waiting`
            : "All clear",
        badge:
          pendingExpenses + pendingPTO > 0
            ? pendingExpenses + pendingPTO
            : undefined,
        badgeColor: "amber",
        to: "/expenses",
        accent: pendingExpenses + pendingPTO > 0 ? "warning" : "accent",
      },
      {
        id: "team-time",
        icon: <Clock className="size-5" />,
        title: "Team Time",
        subtitle: "Review logged hours",
        to: "/time-entry",
        accent: "accent",
      },
      {
        id: "log-hours",
        icon: <ArrowUpRight className="size-5" />,
        title: "Log My Hours",
        subtitle: "Log time via Cara or form",
        to: "/time-entry",
        accent: "accent",
      },
    ],
    staff: [
      {
        id: "log-time",
        icon: <Clock className="size-5" />,
        title: "Log Time",
        subtitle: "Track hours for today",
        to: "/time-entry",
        accent: "accent",
      },
      {
        id: "request-pto",
        icon: <Calendar className="size-5" />,
        title: "Request PTO",
        subtitle: "Submit time-off request",
        to: "/pto",
        accent: "accent",
      },
      {
        id: "submit-expense",
        icon: <DollarSign className="size-5" />,
        title: "Submit Expense",
        subtitle: "Log an expense claim",
        to: "/expenses",
        accent: "accent",
      },
      {
        id: "my-projects",
        icon: <FolderKanban className="size-5" />,
        title: "My Projects",
        subtitle: `${activeProjectsCount} active`,
        to: "/projects",
        accent: "accent",
      },
    ],
    finance: [
      {
        id: "review-expenses",
        icon: <DollarSign className="size-5" />,
        title: "Review Expenses",
        subtitle:
          pendingExpenses > 0
            ? `${pendingExpenses} pending approval`
            : "All current",
        badge: pendingExpenses > 0 ? pendingExpenses : undefined,
        badgeColor: "red",
        to: "/expenses",
        accent: pendingExpenses > 0 ? "warning" : "accent",
      },
      {
        id: "budget",
        icon: <BarChart3 className="size-5" />,
        title: "Budget Overview",
        subtitle: `${activeProjectsCount} active projects`,
        to: "/accounting",
        accent: "accent",
      },
      {
        id: "time-reports",
        icon: <Clock className="size-5" />,
        title: "Time Reports",
        subtitle: "Billable hours summary",
        to: "/time-entry",
        accent: "accent",
      },
    ],
    hr: [
      {
        id: "pto-requests",
        icon: <Calendar className="size-5" />,
        title: "PTO Requests",
        subtitle:
          pendingPTO > 0 ? `${pendingPTO} pending review` : "All reviewed",
        badge: pendingPTO > 0 ? pendingPTO : undefined,
        badgeColor: "amber",
        to: "/pto",
        accent: pendingPTO > 0 ? "warning" : "accent",
      },
      {
        id: "team-overview",
        icon: <Users className="size-5" />,
        title: "Team Overview",
        subtitle: `${teamSize} team members`,
        to: "/team",
        accent: "accent",
      },
      {
        id: "hr",
        icon: <Users2 className="size-5" />,
        title: "HR Records",
        subtitle: "Employee details",
        to: "/hr",
        accent: "accent",
      },
    ],
  };

  const cards = cardsByRole[role] ?? cardsByRole.staff;

  const accentMap = {
    accent: {
      border: "border-l-accent",
      icon: "bg-accent/15 text-accent",
      badge: "bg-destructive text-destructive-foreground",
    },
    warning: {
      border: "border-l-warning",
      icon: "bg-warning/15 text-warning",
      badge: "bg-warning text-warning-foreground",
    },
    success: {
      border: "border-l-success",
      icon: "bg-success/15 text-success",
      badge: "bg-success text-success-foreground",
    },
    destructive: {
      border: "border-l-destructive",
      icon: "bg-destructive/15 text-destructive",
      badge: "bg-destructive text-destructive-foreground",
    },
  };

  return (
    <div
      className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4"
      data-ocid="dashboard.priority_cards"
    >
      {cards.map((card, i) => {
        const acl = accentMap[card.accent ?? "accent"];
        // Some cards open CARA instead of navigating
        const isApprovalCard =
          card.id === "review-approvals" || card.id === "approvals";
        const isTeamOverviewCard = card.id === "team-overview";
        function handleCardClick() {
          if (isApprovalCard) {
            openCaraApprovals();
          } else if (isTeamOverviewCard) {
            goToTeam();
          } else {
            navigate({
              to: card.to as Parameters<typeof navigate>[0]["to"],
            });
          }
        }
        return (
          <motion.div
            key={card.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.07, duration: 0.35, ease: "easeOut" }}
            onClick={handleCardClick}
            className={`relative rounded-xl border border-border border-l-4 ${acl.border} bg-card/80 backdrop-blur-sm p-4 cursor-pointer hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200 group`}
            data-ocid={`dashboard.priority_card.${card.id}`}
          >
            {card.badge !== undefined && (
              <span
                className={`absolute -top-2 -right-2 min-w-[20px] h-5 rounded-full text-[10px] font-bold flex items-center justify-center px-1.5 shadow-sm ${acl.badge}`}
              >
                {card.badge}
              </span>
            )}
            <div className={`inline-flex p-2 rounded-lg mb-3 ${acl.icon}`}>
              {card.icon}
            </div>
            <p className="text-sm font-semibold text-foreground leading-tight truncate">
              {card.title}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5 leading-snug line-clamp-2">
              {card.subtitle}
            </p>
            <ArrowRight className="size-3 text-muted-foreground group-hover:text-foreground mt-2 transition-colors" />
          </motion.div>
        );
      })}
    </div>
  );
}

// ── Cara Intelligence Banner ──────────────────────────────────────────────────
// Shows proactive, role-specific intelligence on every dashboard visit.

function CaraIntelligenceBanner() {
  const { user } = useAuth();
  const briefing = useCaraMemory();
  const [dismissed, setDismissed] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!user || !briefing.hasContent || briefing.isLoading) return;
    if (wasBriefingShownThisSession(user.id)) return;
    const t = setTimeout(() => {
      setShown(true);
      markBriefingShown(user.id);
    }, 1200);
    return () => clearTimeout(t);
  }, [user, briefing.hasContent, briefing.isLoading]);

  if (!shown || dismissed || !briefing.primaryNudge) return null;

  const nudge = briefing.primaryNudge;
  const urgencyBorderMap = {
    walk_time: "border-accent/40 bg-accent/5",
    walk_expense: "border-warning/40 bg-warning/5",
    go_to_approvals: "border-destructive/35 bg-destructive/5",
    go_to_projects: "border-warning/40 bg-warning/5",
    go_to_analytics: "border-primary/40 bg-primary/5",
    none: "border-border bg-muted/30",
  };
  const cls =
    nudge.actionType in urgencyBorderMap
      ? urgencyBorderMap[nudge.actionType as keyof typeof urgencyBorderMap]
      : "border-border bg-muted/30";

  function handleAction() {
    if (!nudge.routeHint || nudge.routeHint === "") return;
    window.dispatchEvent(
      new CustomEvent("cara:navigate", { detail: { href: nudge.routeHint } }),
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.35 }}
      className={`mx-4 md:mx-8 mb-4 flex items-start gap-3 rounded-xl border px-4 py-3 ${cls}`}
      data-ocid="cara-intelligence-banner"
    >
      <motion.div
        className="shrink-0 mt-0.5 size-7 rounded-full flex items-center justify-center"
        style={{
          background:
            "radial-gradient(circle at 35% 35%, oklch(0.78 0.18 162) 0%, oklch(0.45 0.24 190) 100%)",
        }}
        animate={{ scale: [1, 1.08, 1] }}
        transition={{ duration: 3, repeat: Number.POSITIVE_INFINITY }}
      >
        <Sparkles className="size-3.5 text-white" />
      </motion.div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground leading-snug">
              <span className="text-muted-foreground text-xs font-normal mr-1.5">
                Cara:
              </span>
              {nudge.message}
            </p>
            {briefing.secondaryNudges.length > 0 && (
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                Also: {briefing.secondaryNudges[0]?.message}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Dismiss Cara briefing"
            onClick={() => setDismissed(true)}
            className="shrink-0 p-1 rounded-full text-muted-foreground hover:text-foreground transition-colors"
            data-ocid="cara-intelligence-banner.close_button"
          >
            <X className="size-3.5" />
          </button>
        </div>
        {nudge.actionLabel && nudge.routeHint && (
          <button
            type="button"
            onClick={handleAction}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-accent/80 transition-colors"
            data-ocid="cara-intelligence-banner.action_button"
          >
            {nudge.actionLabel}
            <ArrowRight className="size-3" />
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ── Quick Actions Panel ───────────────────────────────────────────────────────

interface QuickAction {
  label: string;
  sub?: string;
  to: string;
  icon: React.ReactNode;
  badge?: number;
  variant?: "default" | "warning" | "accent";
}

function QuickActionsPanel({ actions }: { actions: QuickAction[] }) {
  return (
    <Card className="bg-card/80 backdrop-blur-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
          <Zap className="size-4 text-accent" />
          Quick Actions
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {actions.map((a) => (
          <Link
            key={a.to + a.label}
            to={a.to}
            className={`flex items-center justify-between p-3 rounded-lg transition-colors group min-h-[44px] ${
              a.variant === "warning"
                ? "bg-warning/10 border border-warning/25 hover:bg-warning/20"
                : "bg-muted/40 hover:bg-muted/70"
            }`}
            data-ocid={`quick-action-${a.label.toLowerCase().replace(/\s+/g, "-")}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-accent shrink-0">{a.icon}</span>
              <div className="min-w-0">
                <p className="text-sm text-foreground font-medium truncate">
                  {a.label}
                </p>
                {a.sub && (
                  <p className="text-xs text-muted-foreground truncate">
                    {a.sub}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {a.badge !== undefined && a.badge > 0 && (
                <Badge
                  variant="destructive"
                  className="h-5 min-w-[20px] text-xs px-1.5"
                >
                  {a.badge}
                </Badge>
              )}
              <ArrowRight className="size-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
            </div>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

// ── Recent Activity feed ──────────────────────────────────────────────────────

function RecentActivity() {
  const { user } = useAuth();
  const canSeeFinancials =
    user?.role === "admin" ||
    user?.role === "principal" ||
    user?.role === "finance" ||
    user?.role === "project_manager";

  const recentExpenses = canSeeFinancials
    ? DEMO_EXPENSES.filter(
        (e) => e.status === "ManagerApproved" || e.status === "FinanceRecorded",
      )
        .slice(0, 3)
        .map((e) => ({
          id: e.id,
          label: `${e.employeeName} — ${e.description}`,
          sub: `$${e.amount.toFixed(2)} · ${e.status === "FinanceRecorded" ? "Finance recorded" : "Manager approved"}`,
          icon: <DollarSign className="size-3.5" />,
          time: timeAgo(Number(e.createdAt / BigInt(1_000_000))),
          color:
            e.status === "FinanceRecorded" ? "text-success" : "text-accent",
        }))
    : [];

  const recentPTO = DEMO_PTO_REQUESTS.filter((r) => r.status === "Approved")
    .slice(0, 2)
    .map((r) => ({
      id: r.id,
      label: `${r.employeeName} — PTO ${r.ptoType}`,
      sub: `${r.startDate} → ${r.endDate} · Approved`,
      icon: <Calendar className="size-3.5" />,
      time: timeAgo(Number(r.createdAt)),
      color: "text-accent",
    }));

  const feed = [...recentExpenses, ...recentPTO].slice(0, 5);

  return (
    <Card className="bg-card/80 backdrop-blur-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold">
            Recent Activity
          </CardTitle>
          <Link
            to="/expenses"
            className="text-xs text-accent hover:underline flex items-center gap-1"
          >
            View all <ArrowRight className="size-3" />
          </Link>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-border" data-ocid="activity-feed">
          {feed.map((item, i) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.6 + i * 0.07, duration: 0.3 }}
              className="flex items-start gap-3 px-5 py-3"
            >
              <span className={`mt-0.5 shrink-0 ${item.color}`}>
                {item.icon}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground truncate">
                  {item.label}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {item.sub}
                </p>
              </div>
              <span className="text-xs text-muted-foreground shrink-0">
                {item.time}
              </span>
            </motion.div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Pipeline Health Chart ─────────────────────────────────────────────────────

const UTILIZATION_DATA = [
  { month: "Jan", utilization: 65 },
  { month: "Feb", utilization: 73 },
  { month: "Mar", utilization: 83 },
  { month: "Apr", utilization: 86 },
  { month: "May", utilization: 77 },
  { month: "Jun", utilization: 81 },
];

// ── Firm Health Score Gauge ───────────────────────────────────────────────────

function FirmHealthGauge({ score }: { score: number }) {
  const color =
    score >= 80
      ? "oklch(var(--success))"
      : score >= 60
        ? "oklch(var(--warning))"
        : "oklch(var(--destructive))";
  const label =
    score >= 80 ? "Excellent" : score >= 60 ? "Healthy" : "Needs Attention";
  const gaugeData = [
    { name: "score", value: score, fill: color },
    { name: "rest", value: 100 - score, fill: "oklch(var(--muted)/0.3)" },
  ];

  return (
    <Card className="bg-card/80 backdrop-blur-sm border-l-4 border-l-accent">
      <CardContent className="pt-4 pb-3 flex items-center gap-4">
        <div className="relative shrink-0">
          <ResponsiveContainer width={88} height={88}>
            <RadialBarChart
              cx="50%"
              cy="50%"
              innerRadius={28}
              outerRadius={42}
              startAngle={200}
              endAngle={-20}
              data={gaugeData}
              barSize={10}
            >
              <RadialBar
                dataKey="value"
                cornerRadius={5}
                background={false}
                isAnimationActive
                animationDuration={1200}
              />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold text-foreground leading-none kpi-value">
              {score}
            </span>
            <span className="text-[10px] text-muted-foreground">/100</span>
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-0.5">
            Firm Health Score
          </p>
          <p className="text-lg font-bold" style={{ color }}>
            {label}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Based on utilization, budget, and revenue
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Today's Alerts row ────────────────────────────────────────────────────────

function TodaysAlerts({
  budgetWarnings,
  overAllocated,
  pendingApprovals,
}: {
  budgetWarnings: number;
  overAllocated: number;
  pendingApprovals: number;
}) {
  const total = budgetWarnings + overAllocated + pendingApprovals;
  if (total === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="grid grid-cols-1 sm:grid-cols-3 gap-3"
    >
      {budgetWarnings > 0 && (
        <Link
          to="/projects"
          className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 hover:bg-destructive/10 transition-colors min-h-[44px]"
          data-ocid="alert-budget-warnings"
        >
          <AlertTriangle className="size-4 text-destructive shrink-0" />
          <div>
            <p className="text-xs font-semibold text-destructive">
              {budgetWarnings} Over 80% Budget
            </p>
            <p className="text-[10px] text-muted-foreground">
              Immediate review needed
            </p>
          </div>
          <ArrowRight className="size-3 text-destructive ml-auto shrink-0" />
        </Link>
      )}
      {overAllocated > 0 && (
        <Link
          to="/resources"
          className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 hover:bg-warning/10 transition-colors min-h-[44px]"
          data-ocid="alert-over-allocated"
        >
          <Users className="size-4 text-warning shrink-0" />
          <div>
            <p className="text-xs font-semibold text-warning">
              {overAllocated} Over-Allocated
            </p>
            <p className="text-[10px] text-muted-foreground">
              Resources at capacity risk
            </p>
          </div>
          <ArrowRight className="size-3 text-warning ml-auto shrink-0" />
        </Link>
      )}
      {pendingApprovals > 0 && (
        <Link
          to="/expenses"
          className="flex items-center gap-3 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 hover:bg-accent/10 transition-colors min-h-[44px]"
          data-ocid="alert-pending-approvals"
        >
          <Clock className="size-4 text-accent shrink-0" />
          <div>
            <p className="text-xs font-semibold text-accent">
              {pendingApprovals} Pending Approvals
            </p>
            <p className="text-[10px] text-muted-foreground">
              Expenses awaiting action
            </p>
          </div>
          <ArrowRight className="size-3 text-accent ml-auto shrink-0" />
        </Link>
      )}
    </motion.div>
  );
}

// ── Admin Dashboard ───────────────────────────────────────────────────────────

function AdminDashboard() {
  const { data: projects, isLoading: projLoading } = useProjects();
  const { data: users, isLoading: usersLoading } = useUsers();
  const { data: allTimeEntries, isLoading: teLoading } = useTimeEntries();
  const firmFinancials = useFirmFinancials();
  const firmUtilization = useFirmUtilization();
  const projectHealth = useProjectHealthSummary();
  const navigate = useNavigate();

  const isLoading = projLoading || usersLoading || teLoading;

  const activeProjects = projects?.filter((p) => p.status === "active") ?? [];

  const userHoursMap: Record<string, number> = {};
  for (const e of allTimeEntries ?? []) {
    userHoursMap[e.userId] = (userHoursMap[e.userId] ?? 0) + e.billableHours;
  }

  const atRiskProjects = activeProjects.filter((p) => {
    const pct = p.budget > 0 ? (p.spent / p.budget) * 100 : 0;
    return pct > 80;
  });

  const totalBillableHours = (allTimeEntries ?? []).reduce(
    (s, e) => s + e.billableHours,
    0,
  );

  // Top performers by allocated hours
  const topPerformers = (users ?? [])
    .map((u) => ({
      user: u,
      hours: DEMO_ALLOCATIONS.filter((a) => a.userId === u.id).reduce(
        (s, a) => s + a.allocatedHours,
        0,
      ),
    }))
    .sort((a, b) => b.hours - a.hours)
    .slice(0, 3);

  // Revenue per project for mini bar chart
  const revenueData = activeProjects.slice(0, 5).map((p) => ({
    name: p.name.split(" ")[0],
    value: p.spent,
    budget: p.budget,
  }));

  // Firm health score: composite from utilization, budget health, and revenue margin
  const utilizationScore = Math.min(firmUtilization.averageUtilization, 100);
  const onTrackRatio =
    activeProjects.length > 0
      ? (activeProjects.filter((p) => p.budget > 0 && p.spent / p.budget < 0.75)
          .length /
          activeProjects.length) *
        100
      : 100;
  const firmHealthScore = Math.round(
    utilizationScore * 0.4 + onTrackRatio * 0.4 + 20,
  );

  if (isLoading) return <SkeletonStrip count={4} />;

  const quickActions: QuickAction[] = [
    {
      label: "Review Pending Expenses",
      sub: `${firmFinancials.pendingExpenses} awaiting action`,
      to: "/expenses",
      icon: <DollarSign className="size-4" />,
      badge: firmFinancials.pendingExpenses,
      variant: firmFinancials.pendingExpenses > 0 ? "warning" : "default",
    },
    {
      label: "Approve PTO Requests",
      sub: `${DEMO_PTO_REQUESTS.filter((r) => r.status === "Submitted").length} submitted`,
      to: "/pto",
      icon: <Calendar className="size-4" />,
      badge: DEMO_PTO_REQUESTS.filter((r) => r.status === "Submitted").length,
    },
    {
      label: "View Firm Utilization",
      sub: `${firmUtilization.averageUtilization}% avg team utilization`,
      to: "/resources",
      icon: <TrendingUp className="size-4" />,
    },
    {
      label: "Analytics",
      sub: "Revenue, margins, and hours",
      to: "/analytics",
      icon: <Target className="size-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Firm Health + Today's Alerts */}
      <div
        className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-fade-in-up"
        style={{ animationDelay: "0ms" }}
      >
        <FirmHealthGauge score={firmHealthScore} />
        <div className="md:col-span-3">
          <TodaysAlerts
            budgetWarnings={atRiskProjects.length}
            overAllocated={firmUtilization.overAllocatedCount}
            pendingApprovals={firmFinancials.pendingExpenses}
          />
        </div>
      </div>

      {/* KPI Cards Row — 1 col mobile, 2 col sm, 4 col desktop */}
      <div
        className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 animate-fade-in-up"
        style={{ animationDelay: "0ms" }}
      >
        <KpiCard
          title="Active Projects"
          value={activeProjects.length}
          sub={`${projectHealth.atRisk} at risk · ${projectHealth.onTrack} on track`}
          icon={<FolderKanban className="size-5" />}
          trend="up"
          accentColor="accent"
          to="/projects"
          index={0}
        />
        <KpiCard
          title="Total Revenue"
          value={firmFinancials.totalRevenue}
          valueType="currency"
          sub={`Net income: ${fmt(firmFinancials.netIncome)}`}
          icon={<DollarSign className="size-5" />}
          trend="up"
          accentColor="success"
          to="/accounting"
          index={1}
        />
        <KpiCard
          title="Team Utilization"
          value={firmUtilization.averageUtilization}
          valueType="percent"
          sub={`${firmUtilization.totalAllocatedHours}h of ${firmUtilization.teamCapacityHours}h capacity`}
          icon={<TrendingUp className="size-5" />}
          accentColor="chart-1"
          to="/resources"
          index={2}
        />
        <KpiCard
          title="Billable Hours"
          value={totalBillableHours}
          sub={`${firmFinancials.pendingExpenses} expenses pending`}
          icon={<Clock className="size-5" />}
          trend="up"
          accentColor="chart-2"
          to="/time-entry"
          index={3}
        />
      </div>

      {/* Main content: projects + charts — 1 col mobile, 3 col desktop */}
      <div
        className="grid grid-cols-1 md:grid-cols-3 gap-5 animate-fade-in-up"
        style={{ animationDelay: "100ms" }}
      >
        {/* Budget Health Table */}
        <div className="md:col-span-2 w-full overflow-hidden">
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    Budget Health — Active Projects
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {activeProjects.length} active · threshold lines at 80% and
                    100%
                  </p>
                </div>
                <Link
                  to="/projects"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  View all <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            {/* Budget health bar chart with reference lines */}
            <div className="px-4 pb-2 w-full overflow-hidden">
              <ResponsiveContainer width="100%" height={90}>
                <BarChart
                  data={activeProjects.slice(0, 5).map((p) => ({
                    name: p.name.split(" ")[0],
                    pct:
                      p.budget > 0 ? Math.round((p.spent / p.budget) * 100) : 0,
                  }))}
                  margin={{ top: 4, right: 8, left: -24, bottom: 0 }}
                  barSize={20}
                >
                  <XAxis
                    dataKey="name"
                    tick={{
                      fontSize: 9,
                      fill: "oklch(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis domain={[0, 110]} hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "oklch(var(--card))",
                      border: "1px solid oklch(var(--border))",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                    formatter={(v: number) => [`${v}%`, "Budget Used"]}
                  />
                  <ReferenceLine
                    y={80}
                    stroke="oklch(var(--warning))"
                    strokeDasharray="3 3"
                    strokeWidth={1.5}
                    label={{
                      value: "80%",
                      position: "right",
                      fontSize: 9,
                      fill: "oklch(var(--warning))",
                    }}
                  />
                  <ReferenceLine
                    y={100}
                    stroke="oklch(var(--destructive))"
                    strokeDasharray="3 3"
                    strokeWidth={1.5}
                    label={{
                      value: "100%",
                      position: "right",
                      fontSize: 9,
                      fill: "oklch(var(--destructive))",
                    }}
                  />
                  <Bar
                    dataKey="pct"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive
                    animationDuration={1000}
                  >
                    {activeProjects.slice(0, 5).map((p) => {
                      const pct = p.budget > 0 ? (p.spent / p.budget) * 100 : 0;
                      return (
                        <Cell
                          key={p.id}
                          fill={
                            pct > 100
                              ? "oklch(var(--destructive))"
                              : pct > 80
                                ? "oklch(var(--warning))"
                                : "oklch(var(--success))"
                          }
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <CardContent className="p-0">
              <div
                className="divide-y divide-border"
                data-ocid="admin-projects-list"
              >
                {activeProjects.slice(0, 5).map((project, i) => {
                  // Budget consumption: spent / budget × 100
                  const budgetPct =
                    project.budget > 0
                      ? Math.round((project.spent / project.budget) * 100)
                      : 0;
                  const healthStatus: "on-track" | "warning" | "critical" =
                    budgetPct > 80
                      ? "critical"
                      : budgetPct > 60
                        ? "warning"
                        : "on-track";
                  const runway = daysUntil(project.endDate);
                  return (
                    <motion.div
                      key={project.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 + i * 0.07, duration: 0.35 }}
                      className="flex items-center gap-3 md:gap-4 px-4 md:px-6 py-3 hover:bg-muted/50 transition-colors"
                      data-ocid={`admin-project-row-${project.id}`}
                    >
                      <div className="flex-1 min-w-0">
                        <ProjectLink
                          projectId={project.id}
                          projectName={project.name}
                          className="text-sm font-medium"
                        />
                        <p className="text-xs text-muted-foreground truncate">
                          {project.clientName}
                        </p>
                      </div>
                      <div className="w-20 md:w-28 shrink-0">
                        <div className="flex justify-between mb-1">
                          <span className="text-xs text-muted-foreground pct">
                            {budgetPct}%
                          </span>
                        </div>
                        <div className="budget-progress-bar">
                          <div
                            className={pctFillClass(budgetPct)}
                            style={{ width: `${Math.min(budgetPct, 100)}%` }}
                          />
                        </div>
                      </div>
                      <span
                        className={`status-badge ${healthClass(healthStatus)} hidden sm:inline-flex`}
                      >
                        {healthStatus === "critical"
                          ? "Critical"
                          : healthStatus === "warning"
                            ? "At Risk"
                            : "On Track"}
                      </span>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-semibold text-foreground currency">
                          {fmt(project.spent)}
                        </p>
                        <p className="text-xs text-muted-foreground currency">
                          of {fmt(project.budget)}
                        </p>
                      </div>
                      {runway < 60 && runway > 0 && (
                        <span className="runway-indicator shrink-0 hidden md:inline-flex">
                          {runway}d left
                        </span>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          {/* Utilization trend chart */}
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <TrendingUp className="size-4 text-accent" />
                Utilization Trend
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-3 w-full overflow-hidden">
              <ResponsiveContainer width="100%" height={100}>
                <AreaChart
                  data={UTILIZATION_DATA}
                  margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="utilGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor="oklch(var(--accent))"
                        stopOpacity={0.4}
                      />
                      <stop
                        offset="95%"
                        stopColor="oklch(var(--accent))"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="month"
                    tick={{
                      fontSize: 10,
                      fill: "oklch(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide domain={[50, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "oklch(var(--card))",
                      border: "1px solid oklch(var(--border))",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                    formatter={(v: number) => [`${v}%`, "Utilization"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="utilization"
                    stroke="oklch(var(--accent))"
                    strokeWidth={2}
                    fill="url(#utilGrad)"
                    isAnimationActive={true}
                    animationDuration={1000}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Financials at a glance */}
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <DollarSign className="size-4 text-success" />
                Financials
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between items-center py-1.5 border-b border-border">
                <span className="text-xs text-muted-foreground">Revenue</span>
                <span className="text-xs font-bold text-foreground currency">
                  {fmt(firmFinancials.totalRevenue)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-border">
                <span className="text-xs text-muted-foreground">
                  Recorded Expenses
                </span>
                <span className="text-xs font-semibold text-destructive currency">
                  −{fmt(firmFinancials.recordedExpenseAmount)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5">
                <span className="text-xs font-semibold text-foreground">
                  Net Income
                </span>
                <span
                  className={`text-sm font-bold currency ${firmFinancials.netIncome >= 0 ? "text-success" : "text-destructive"}`}
                >
                  {fmt(firmFinancials.netIncome)}
                </span>
              </div>
              {firmFinancials.pendingExpenses > 0 && (
                <Link
                  to="/expenses"
                  className="flex items-center justify-between p-2.5 rounded-lg bg-warning/10 border border-warning/25 hover:bg-warning/20 transition-colors mt-1"
                  data-ocid="admin-pending-expenses"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="size-3.5 text-warning" />
                    <span className="text-xs text-foreground">
                      Pending review
                    </span>
                  </div>
                  <Badge variant="destructive" className="text-xs h-5">
                    {firmFinancials.pendingExpenses}
                  </Badge>
                </Link>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 3-column row: Top Performers + Revenue Chart + Budget Alerts — 1 col mobile */}
      <div
        className="grid grid-cols-1 md:grid-cols-3 gap-5 animate-fade-in-up"
        style={{ animationDelay: "200ms" }}
      >
        {/* Top Performers leaderboard */}
        <Card className="bg-card/80 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Zap className="size-4 text-warning" />
                Top Performers
              </CardTitle>
              <Link
                to="/hr"
                className="text-xs text-accent hover:underline flex items-center gap-1"
              >
                View all <ArrowRight className="size-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {topPerformers.map(({ user, hours }, i) => (
              <motion.button
                key={user.id}
                type="button"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + i * 0.1, duration: 0.3 }}
                onClick={() => navigate({ to: "/hr" })}
                className="flex items-center gap-3 w-full text-left hover:bg-muted/30 rounded-lg px-2 py-1 transition-colors -mx-2"
                data-ocid={`top-performer-${user.id}`}
              >
                <div
                  className={`size-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    i === 0
                      ? "bg-warning/20 text-warning"
                      : i === 1
                        ? "bg-muted-foreground/20 text-muted-foreground"
                        : "bg-accent/20 text-accent"
                  }`}
                >
                  {i + 1}
                </div>
                <div className="size-7 rounded-full bg-accent/20 flex items-center justify-center text-xs font-bold text-accent shrink-0">
                  {user.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {user.name.split(" ")[0]}
                  </p>
                  <p className="text-xs text-muted-foreground">{user.title}</p>
                </div>
                <span className="text-xs font-bold text-accent shrink-0">
                  {hours}h
                </span>
              </motion.button>
            ))}
          </CardContent>
        </Card>

        {/* Revenue vs Budget bar chart */}
        <Card className="bg-card/80 backdrop-blur-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <Target className="size-4 text-accent" />
              Pipeline Health
            </CardTitle>
          </CardHeader>
          <CardContent className="pb-3 w-full overflow-hidden">
            <ResponsiveContainer width="100%" height={120}>
              <BarChart
                data={revenueData}
                margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
              >
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 9, fill: "oklch(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "oklch(var(--card))",
                    border: "1px solid oklch(var(--border))",
                    borderRadius: "8px",
                    fontSize: "11px",
                  }}
                  formatter={(v: number) => [fmt(v)]}
                />
                <Bar
                  dataKey="budget"
                  fill="oklch(var(--muted))"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={true}
                  animationDuration={800}
                />
                <Bar
                  dataKey="value"
                  fill="oklch(var(--accent))"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={true}
                  animationDuration={1000}
                />
              </BarChart>
            </ResponsiveContainer>
            <div className="flex items-center gap-4 mt-1 justify-center">
              <div className="flex items-center gap-1.5">
                <div className="size-2.5 rounded-sm bg-muted" />
                <span className="text-xs text-muted-foreground">Budget</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="size-2.5 rounded-sm bg-accent" />
                <span className="text-xs text-muted-foreground">Spent</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Budget Alerts or Health Summary */}
        {atRiskProjects.length > 0 ? (
          <Card className="border-warning/40 bg-warning/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <AlertTriangle className="size-4 text-warning" />
                Budget Alerts
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {atRiskProjects.map((p) => {
                const pct = Math.round((p.spent / p.budget) * 100);
                return (
                  <div key={p.id} className="text-xs space-y-0.5">
                    <ProjectLink
                      projectId={p.id}
                      projectName={p.name}
                      className="font-semibold"
                    />
                    <div className="flex items-center gap-2">
                      <div className="budget-progress-bar flex-1">
                        <div
                          className="budget-progress-fill-critical"
                          style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                      </div>
                      <span className="text-warning font-bold shrink-0">
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ) : (
          <Card className="bg-success/5 border-success/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <CheckCircle2 className="size-4 text-success" />
                Health Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">On Track</span>
                <span className="text-xs font-bold text-success">
                  {projectHealth.onTrack} projects
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">At Risk</span>
                <span className="text-xs font-bold text-warning">
                  {projectHealth.atRisk} projects
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">Completed</span>
                <span className="text-xs font-bold text-foreground">
                  {projectHealth.completed} projects
                </span>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Team utilization grid — 1 col mobile, 2 col sm, 3 col desktop */}
      <Card
        className="bg-card/80 backdrop-blur-sm animate-fade-in-up"
        style={{ animationDelay: "300ms" }}
      >
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Users className="size-4 text-accent" />
              Team Utilization — This Month
            </CardTitle>
            <Link
              to="/hr"
              className="text-xs text-accent hover:underline flex items-center gap-1"
            >
              View all <ArrowRight className="size-3" />
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          <div
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3"
            data-ocid="team-utilization-grid"
          >
            {(users ?? []).map((u, i) => {
              const logged = userHoursMap[u.id] ?? 0;
              const allocHours = DEMO_ALLOCATIONS.filter(
                (a) => a.userId === u.id,
              ).reduce((s, a) => s + a.allocatedHours, 0);
              const monthlyPct = Math.round((allocHours / 160) * 100);
              const isOver = allocHours > 160;
              const statusCls = isOver
                ? "status-critical"
                : monthlyPct < 50
                  ? "status-warning"
                  : "status-on-track";
              return (
                <motion.div
                  key={u.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.4 + i * 0.06, duration: 0.3 }}
                  className="rounded-xl border border-border bg-card/60 backdrop-blur-sm p-4 space-y-2 hover:bg-card/90 transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                  onClick={() => navigate({ to: "/hr" })}
                  data-ocid={`team-card-${u.id}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="size-7 rounded-full bg-accent/20 flex items-center justify-center text-xs font-bold text-accent">
                        {u.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-foreground leading-tight">
                          {u.name.split(" ")[0]}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {u.title}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isOver && (
                        <span className="relative flex size-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75" />
                          <span className="relative inline-flex rounded-full size-2 bg-destructive" />
                        </span>
                      )}
                      <span className={`status-badge ${statusCls}`}>
                        {isOver ? "Over" : monthlyPct < 50 ? "Under" : "Active"}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground num">
                        {allocHours}h / 160h
                      </span>
                      <span className="font-bold text-foreground pct">
                        {monthlyPct}%
                      </span>
                    </div>
                    <div className="budget-progress-bar">
                      <div
                        className={pctFillClass(monthlyPct)}
                        style={{ width: `${Math.min(monthlyPct, 100)}%` }}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {logged}h billed this period
                    </p>
                  </div>
                  {isOver && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertCircle className="size-3" /> Over monthly cap
                    </p>
                  )}
                </motion.div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Quick Actions + Recent Activity — 1 col mobile, 3 col desktop */}
      <div
        className="grid grid-cols-1 md:grid-cols-3 gap-5 animate-fade-in-up"
        style={{ animationDelay: "400ms" }}
      >
        <QuickActionsPanel actions={quickActions} />
        <div className="md:col-span-2">
          <RecentActivity />
        </div>
      </div>
    </div>
  );
}

// ── Project Manager Dashboard ─────────────────────────────────────────────────

function ProjectManagerDashboard({ userId }: { userId: string }) {
  const { data: projects, isLoading: projLoading } = useProjects();
  const { data: users } = useUsers();
  const { data: allEntries } = useTimeEntries();
  const firmFinancials = useFirmFinancials();

  const myProjects = (projects ?? []).filter(
    (p) => p.managerId === userId && p.status === "active",
  );

  const pendingExpenses = DEMO_EXPENSES.filter(
    (e) => e.status === "Submitted",
  ).length;
  const pendingPTO = DEMO_PTO_REQUESTS.filter(
    (r) => r.status === "Submitted",
  ).length;

  const deadlines = [...myProjects]
    .sort(
      (a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime(),
    )
    .slice(0, 4);

  const quickActions: QuickAction[] = [
    {
      label: "Approve Expenses",
      sub: `${pendingExpenses} submitted`,
      to: "/expenses",
      icon: <DollarSign className="size-4" />,
      badge: pendingExpenses,
      variant: pendingExpenses > 0 ? "warning" : "default",
    },
    {
      label: "PTO Requests",
      sub: `${pendingPTO} pending`,
      to: "/pto",
      icon: <Calendar className="size-4" />,
      badge: pendingPTO,
    },
    {
      label: "Team Allocation",
      sub: "View resource planning",
      to: "/resources",
      icon: <Users className="size-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI row — 1 col mobile, 2 col sm, 4 col desktop */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          title="My Active Projects"
          value={myProjects.length}
          sub="currently managing"
          icon={<FolderKanban className="size-5" />}
          accentColor="accent"
          to="/projects"
          index={0}
        />
        <KpiCard
          title="Pending Approvals"
          value={pendingExpenses + pendingPTO}
          sub={`${pendingExpenses} expense · ${pendingPTO} PTO`}
          icon={<CheckCircle2 className="size-5" />}
          accentColor="warning"
          to="/expenses"
          index={1}
        />
        <KpiCard
          title="Team Billable Hours"
          value={(allEntries ?? []).reduce((s, e) => s + e.billableHours, 0)}
          sub="logged this period"
          icon={<Clock className="size-5" />}
          accentColor="success"
          to="/time-entry"
          index={2}
        />
        <KpiCard
          title="Recorded Expenses"
          value={firmFinancials.recordedExpenseAmount}
          valueType="currency"
          sub={`${firmFinancials.pendingExpenses} still pending`}
          icon={<DollarSign className="size-5" />}
          accentColor="chart-1"
          to="/expenses"
          index={3}
        />
      </div>

      {/* Main content: 1 col mobile, 3 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="md:col-span-2">
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  My Projects — Burn Rate
                </CardTitle>
                <Link
                  to="/projects"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  View all <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {projLoading ? (
                <div className="space-y-3 px-6 pb-4">
                  {["s1", "s2"].map((k) => (
                    <Skeleton key={k} className="h-20 w-full" />
                  ))}
                </div>
              ) : (
                <div
                  className="divide-y divide-border"
                  data-ocid="pm-projects-list"
                >
                  {myProjects.map((project, i) => {
                    const spendPct =
                      project.budget > 0
                        ? Math.round((project.spent / project.budget) * 100)
                        : 0;
                    const contractHours =
                      { "proj-1": 500, "proj-2": 200, "proj-3": 120 }[
                        project.id
                      ] ?? 300;
                    const allocated = DEMO_ALLOCATIONS.filter(
                      (a) => a.projectId === project.id,
                    ).reduce((s, a) => s + a.allocatedHours, 0);
                    const teamMembers = DEMO_ALLOCATIONS.filter(
                      (a) => a.projectId === project.id,
                    );
                    const runway = daysUntil(project.endDate);
                    return (
                      <motion.div
                        key={project.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 + i * 0.08, duration: 0.35 }}
                        className="px-4 md:px-6 py-4 space-y-3"
                        data-ocid={`pm-project-${project.id}`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <ProjectLink
                              projectId={project.id}
                              projectName={project.name}
                              className="text-sm font-semibold"
                            />
                            <p className="text-xs text-muted-foreground">
                              {project.clientName} ·{" "}
                              {project.contractType.replace("_", " ")}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold text-foreground">
                              {fmt(project.spent)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              of {fmt(project.budget)}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-muted-foreground">
                                Budget
                              </span>
                              <span className="font-semibold">{spendPct}%</span>
                            </div>
                            <div className="budget-progress-bar">
                              <div
                                className={pctFillClass(spendPct)}
                                style={{ width: `${Math.min(spendPct, 100)}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-muted-foreground">
                                Hours
                              </span>
                              <span className="font-semibold">
                                {allocated}/{contractHours}h
                              </span>
                            </div>
                            <div className="budget-progress-bar">
                              <div
                                className={pctFillClass(
                                  contractHours > 0
                                    ? (allocated / contractHours) * 100
                                    : 0,
                                )}
                                style={{
                                  width: `${Math.min(contractHours > 0 ? (allocated / contractHours) * 100 : 0, 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex -space-x-1">
                            {teamMembers.slice(0, 4).map((a) => {
                              const member = (users ?? []).find(
                                (u) => u.id === a.userId,
                              );
                              return member ? (
                                <div
                                  key={a.id}
                                  className="size-6 rounded-full bg-accent/20 border border-border flex items-center justify-center text-xs font-bold text-accent"
                                  title={member.name}
                                >
                                  {member.name
                                    .split(" ")
                                    .map((n) => n[0])
                                    .join("")}
                                </div>
                              ) : null;
                            })}
                          </div>
                          {runway > 0 && (
                            <span
                              className={`runway-indicator ${runway < 30 ? "!bg-destructive/10 !text-destructive" : ""}`}
                            >
                              {runway}d runway
                            </span>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          {(pendingExpenses > 0 || pendingPTO > 0) && (
            <Card className="bg-warning/5 border-warning/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="size-4 text-warning" />
                  Action Required
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {pendingExpenses > 0 && (
                  <Link
                    to="/expenses"
                    className="flex items-center justify-between p-3 rounded-lg bg-warning/10 border border-warning/30 hover:bg-warning/20 transition-colors min-h-[44px]"
                    data-ocid="pm-pending-expenses"
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="size-4 text-warning" />
                      <span className="text-sm text-foreground">
                        {pendingExpenses} expense
                        {pendingExpenses > 1 ? "s" : ""} to review
                      </span>
                    </div>
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </Link>
                )}
                {pendingPTO > 0 && (
                  <Link
                    to="/pto"
                    className="flex items-center justify-between p-3 rounded-lg bg-accent/10 border border-accent/30 hover:bg-accent/20 transition-colors min-h-[44px]"
                    data-ocid="pm-pending-pto"
                  >
                    <div className="flex items-center gap-2">
                      <Calendar className="size-4 text-accent" />
                      <span className="text-sm text-foreground">
                        {pendingPTO} PTO request{pendingPTO > 1 ? "s" : ""}
                      </span>
                    </div>
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </Link>
                )}
              </CardContent>
            </Card>
          )}

          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Target className="size-4 text-accent" />
                Upcoming Deadlines
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {deadlines.map((p) => {
                const days = daysUntil(p.endDate);
                const urgentCls =
                  days < 30
                    ? "text-destructive"
                    : days < 90
                      ? "text-warning"
                      : "text-muted-foreground";
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between py-1.5 border-b border-border last:border-0"
                  >
                    <div className="flex-1 min-w-0 mr-2">
                      <ProjectLink
                        projectId={p.id}
                        projectName={p.name}
                        className="text-xs font-medium"
                      />
                    </div>
                    <span className={`text-xs font-bold shrink-0 ${urgentCls}`}>
                      {days > 0 ? `${days}d` : "Overdue"}
                    </span>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <QuickActionsPanel actions={quickActions} />
        </div>
      </div>

      <RecentActivity />
    </div>
  );
}

// ── Staff Dashboard ───────────────────────────────────────────────────────────

function StaffDashboard({ userId }: { userId: string }) {
  const { data: myEntries, isLoading: teLoading } = useTimeEntries(userId);
  const { data: allocations, isLoading: allocLoading } =
    useAllocationsByUser(userId);
  const { data: projects } = useProjects();
  const { data: ptoBalance } = usePTOBalance(userId);

  const WEEKLY_TARGET = 40;

  const nowDate = new Date();
  const weekStart = new Date(nowDate);
  weekStart.setDate(
    nowDate.getDate() - (nowDate.getDay() === 0 ? 6 : nowDate.getDay() - 1),
  );
  weekStart.setHours(0, 0, 0, 0);

  const thisWeekEntries = (myEntries ?? []).filter(
    (e) => new Date(e.date) >= weekStart,
  );
  const weekHours = thisWeekEntries.reduce((s, e) => s + e.billableHours, 0);
  const weekPct = Math.round((weekHours / WEEKLY_TARGET) * 100);

  const myAllocatedProjects = (allocations ?? [])
    .map((alloc) => {
      const project = projects?.find((p) => p.id === alloc.projectId);
      const projectEntries = (myEntries ?? []).filter(
        (e) => e.projectId === alloc.projectId,
      );
      const logged = projectEntries.reduce((s, e) => s + e.billableHours, 0);
      const remaining = alloc.allocatedHours - logged;
      return { alloc, project, logged, remaining };
    })
    .filter((x) => x.project && x.project.status === "active");

  const todayFocus = [...myAllocatedProjects]
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 2);

  const pendingMyExpenses = DEMO_EXPENSES.filter(
    (e) => e.employeeId === userId && e.status === "Draft",
  ).length;

  const totalAllocated = myAllocatedProjects.reduce(
    (s, x) => s + x.alloc.allocatedHours,
    0,
  );

  const motivationalMsg =
    weekPct > 95
      ? "Ahead of schedule!"
      : weekPct >= 75
        ? "Great pace! Keep it up."
        : "Room to grow this week.";

  const ringColor =
    weekPct > 95
      ? "oklch(var(--success))"
      : weekPct >= 75
        ? "oklch(var(--accent))"
        : "oklch(var(--warning))";

  const quickActions: QuickAction[] = [
    {
      label: "Submit Timesheet",
      sub: `${weekHours}h logged this week`,
      to: "/time-entry",
      icon: <Clock className="size-4" />,
    },
    {
      label: "Request PTO",
      sub: "Submit time-off request",
      to: "/pto",
      icon: <Calendar className="size-4" />,
    },
    {
      label: "Submit Expense",
      sub:
        pendingMyExpenses > 0
          ? `${pendingMyExpenses} draft ready`
          : "Log a new expense",
      to: "/expenses",
      icon: <DollarSign className="size-4" />,
      badge: pendingMyExpenses,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI row — 1 col mobile, 2 col sm, 4 col desktop */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          title="Hours This Week"
          value={weekHours}
          sub={`of ${WEEKLY_TARGET}h target (${weekPct}%)`}
          icon={<Clock className="size-5" />}
          accentColor="accent"
          to="/time-entry"
          index={0}
        />
        <KpiCard
          title="My Projects"
          value={myAllocatedProjects.length}
          sub="active allocations"
          icon={<FolderKanban className="size-5" />}
          accentColor="chart-1"
          to="/projects"
          index={1}
        />
        <KpiCard
          title="PTO Balance"
          value={ptoBalance?.remainingDays ?? 0}
          sub={`of ${ptoBalance?.annualAllotment ?? 0} days allotted`}
          icon={<Calendar className="size-5" />}
          accentColor="success"
          to="/pto"
          index={2}
        />
        <KpiCard
          title="Draft Expenses"
          value={pendingMyExpenses}
          sub="ready to submit"
          icon={<DollarSign className="size-5" />}
          accentColor="warning"
          to="/expenses"
          index={3}
        />
      </div>

      {/* Main content: 1 col mobile, 3 col desktop */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="md:col-span-2 space-y-4">
          {/* My Week ring + entries */}
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Zap className="size-4 text-accent" />
                  My Week
                </CardTitle>
                <Link
                  to="/time-entry"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  Log time <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-6 mb-5">
                {/* Circular ring */}
                <div className="relative shrink-0">
                  <CircularRing
                    pct={weekPct}
                    size={88}
                    stroke={9}
                    color={ringColor}
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-sm font-bold text-foreground leading-none">
                      {weekPct}%
                    </span>
                    <span className="text-xs text-muted-foreground">done</span>
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-lg font-bold text-foreground">
                    {weekHours}h{" "}
                    <span className="text-muted-foreground text-sm font-normal">
                      / {WEEKLY_TARGET}h target
                    </span>
                  </p>
                  <p
                    className={`text-sm font-semibold mt-0.5 ${weekPct >= 75 ? "text-success" : "text-warning"}`}
                  >
                    {motivationalMsg}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {weekPct < 100
                      ? `${WEEKLY_TARGET - weekHours}h remaining to hit target`
                      : "Weekly target met 🎉"}
                  </p>
                </div>
              </div>

              <div
                className="divide-y divide-border"
                data-ocid="staff-week-entries"
              >
                {teLoading ? (
                  ["e1", "e2", "e3"].map((k) => (
                    <Skeleton key={k} className="h-10 my-1" />
                  ))
                ) : thisWeekEntries.length === 0 ? (
                  <div
                    className="py-4 text-center"
                    data-ocid="staff-empty-week"
                  >
                    <p className="text-sm text-muted-foreground">
                      No time logged this week yet.
                    </p>
                    <Link to="/time-entry">
                      <Button size="sm" variant="outline" className="mt-2">
                        Start logging time
                      </Button>
                    </Link>
                  </div>
                ) : (
                  thisWeekEntries.slice(0, 4).map((e) => (
                    <div key={e.id} className="flex items-center gap-3 py-2.5">
                      {e.status === "approved" ? (
                        <CheckCircle2 className="size-3.5 text-success shrink-0" />
                      ) : e.status === "submitted" ? (
                        <AlertCircle className="size-3.5 text-warning shrink-0" />
                      ) : (
                        <Clock className="size-3.5 text-muted-foreground shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          {e.projectName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {e.date} · {e.activity}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-foreground shrink-0">
                        {e.billableHours}h
                      </span>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* My Projects */}
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  My Projects
                </CardTitle>
                <Link
                  to="/projects"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  View all <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {allocLoading ? (
                <div className="space-y-3 px-6 pb-4">
                  {["p1", "p2"].map((k) => (
                    <Skeleton key={k} className="h-16 w-full" />
                  ))}
                </div>
              ) : myAllocatedProjects.length === 0 ? (
                <div
                  className="px-6 py-4 text-center"
                  data-ocid="staff-no-projects"
                >
                  <p className="text-sm text-muted-foreground">
                    No active project allocations.
                  </p>
                </div>
              ) : (
                <div
                  className="divide-y divide-border"
                  data-ocid="staff-projects-list"
                >
                  {myAllocatedProjects.map(
                    ({ alloc, project, logged, remaining }, i) => {
                      if (!project) return null;
                      const usedPct =
                        alloc.allocatedHours > 0
                          ? Math.round((logged / alloc.allocatedHours) * 100)
                          : 0;
                      return (
                        <motion.div
                          key={alloc.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.3 + i * 0.08, duration: 0.3 }}
                          className="px-4 md:px-6 py-3 space-y-2"
                          data-ocid={`staff-project-${alloc.projectId}`}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <ProjectLink
                                projectId={project.id}
                                projectName={project.name}
                                className="text-sm font-medium"
                              />
                              <p className="text-xs text-muted-foreground">
                                {project.clientName} · {alloc.role}
                              </p>
                            </div>
                            <span
                              className={`status-badge ${remaining <= 0 ? "status-critical" : remaining < 10 ? "status-warning" : "status-on-track"}`}
                            >
                              {remaining > 0
                                ? `${remaining}h left`
                                : "Exhausted"}
                            </span>
                          </div>
                          <div>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-muted-foreground">
                                {logged}h logged of {alloc.allocatedHours}h
                              </span>
                              <span className="font-semibold">{usedPct}%</span>
                            </div>
                            <div className="budget-progress-bar">
                              <div
                                className={pctFillClass(usedPct)}
                                style={{ width: `${Math.min(usedPct, 100)}%` }}
                              />
                            </div>
                          </div>
                        </motion.div>
                      );
                    },
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          {/* Utilization ring card */}
          <Card className="border-accent/30 bg-accent/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Target className="size-4 text-accent" />
                My Utilization
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-3 pt-1 pb-4">
              <div className="relative">
                <CircularRing
                  pct={
                    totalAllocated > 0
                      ? Math.round((weekHours / (totalAllocated / 8)) * 100)
                      : weekPct
                  }
                  size={96}
                  stroke={10}
                  color={ringColor}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-base font-bold text-foreground leading-none">
                    {weekPct}%
                  </span>
                  <span className="text-xs text-muted-foreground">week</span>
                </div>
              </div>
              <p
                className={`text-sm font-semibold ${weekPct >= 75 ? "text-success" : "text-warning"}`}
              >
                {motivationalMsg}
              </p>
            </CardContent>
          </Card>

          {/* Today's Focus */}
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Zap className="size-4 text-accent" />
                Today's Focus
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {todayFocus.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No allocations to display.
                </p>
              ) : (
                todayFocus.map(({ alloc, project, remaining }) =>
                  project ? (
                    <div
                      key={alloc.id}
                      className="rounded-lg bg-accent/10 p-3 space-y-1"
                    >
                      <ProjectLink
                        projectId={project.id}
                        projectName={project.name}
                        className="text-xs font-semibold"
                      />
                      <p className="text-xs text-accent">
                        {remaining}h remaining · {alloc.weeklyCapHours}h/wk cap
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {alloc.notes || alloc.role}
                      </p>
                    </div>
                  ) : null,
                )
              )}
              <Link
                to="/time-entry"
                className="block"
                data-ocid="staff-cta-time-entry"
              >
                <Button className="w-full" size="sm">
                  <Clock className="size-3.5 mr-1.5" />
                  Go to Time Entry
                </Button>
              </Link>
            </CardContent>
          </Card>

          <QuickActionsPanel actions={quickActions} />
        </div>
      </div>
    </div>
  );
}

// ── Principal / Owner Dashboard ───────────────────────────────────────────────

const REVENUE_TREND_DATA = [
  { month: "Oct", revenue: 182000, target: 170000 },
  { month: "Nov", revenue: 195000, target: 180000 },
  { month: "Dec", revenue: 168000, target: 185000 },
  { month: "Jan", revenue: 212000, target: 190000 },
  { month: "Feb", revenue: 228000, target: 200000 },
  { month: "Mar", revenue: 241000, target: 210000 },
];

function PrincipalDashboard() {
  const { data: projects, isLoading: projLoading } = useProjects();
  const { data: users } = useUsers();
  const firmFinancials = useFirmFinancials();
  const firmUtilization = useFirmUtilization();
  const projectHealth = useProjectHealthSummary();
  const navigate = useNavigate();

  const activeProjects = (projects ?? []).filter((p) => p.status === "active");
  const atRiskProjects = activeProjects.filter((p) => {
    const pct = p.budget > 0 ? (p.spent / p.budget) * 100 : 0;
    return pct > 80;
  });

  const headcount = (users ?? []).length;
  const topProjects = [...activeProjects]
    .sort((a, b) => b.budget - a.budget)
    .slice(0, 5);

  const quickActions: QuickAction[] = [
    {
      label: "View Analytics",
      sub: "Revenue & margin trends",
      to: "/analytics",
      icon: <BarChart3 className="size-4" />,
    },
    {
      label: "Scenario Builder",
      sub: "AI-powered what-if planning",
      to: "/scenario",
      icon: <Sparkles className="size-4" />,
    },
    {
      label: "Resource Utilization",
      sub: `${firmUtilization.averageUtilization}% avg utilization`,
      to: "/resources",
      icon: <TrendingUp className="size-4" />,
    },
    {
      label: "All Projects",
      sub: `${activeProjects.length} active`,
      to: "/projects",
      icon: <FolderKanban className="size-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          title="Revenue YTD"
          value={firmFinancials.totalRevenue}
          valueType="currency"
          sub={`Net income: ${fmt(firmFinancials.netIncome)}`}
          icon={<DollarSign className="size-5" />}
          trend="up"
          accentColor="success"
          to="/accounting"
          index={0}
        />
        <KpiCard
          title="Active Projects"
          value={activeProjects.length}
          sub={`${projectHealth.atRisk} at risk · ${projectHealth.onTrack} on track`}
          icon={<FolderKanban className="size-5" />}
          accentColor="accent"
          to="/projects"
          index={1}
        />
        <KpiCard
          title="Firm Utilization"
          value={firmUtilization.averageUtilization}
          valueType="percent"
          sub={`${firmUtilization.totalAllocatedHours}h / ${firmUtilization.teamCapacityHours}h capacity`}
          icon={<TrendingUp className="size-5" />}
          accentColor="chart-1"
          to="/resources"
          index={2}
        />
        <KpiCard
          title="Headcount"
          value={headcount}
          sub="billable staff across all teams"
          icon={<Users className="size-5" />}
          accentColor="chart-2"
          to="/team"
          index={3}
        />
      </div>

      {/* Revenue Trend + Project Health */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="md:col-span-2">
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <TrendingUp className="size-4 text-success" /> Revenue vs
                  Target — 6 Months
                </CardTitle>
                <Link
                  to="/analytics"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  Full analytics <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-3 w-full overflow-hidden">
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart
                  data={REVENUE_TREND_DATA}
                  margin={{ top: 4, right: 4, left: -10, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor="oklch(var(--success))"
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor="oklch(var(--success))"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="month"
                    tick={{
                      fontSize: 10,
                      fill: "oklch(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide domain={["auto", "auto"]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "oklch(var(--card))",
                      border: "1px solid oklch(var(--border))",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                    formatter={(v: number) => [fmt(v)]}
                  />
                  <Area
                    type="monotone"
                    dataKey="target"
                    stroke="oklch(var(--muted-foreground))"
                    strokeWidth={1.5}
                    strokeDasharray="4 2"
                    fill="none"
                    name="Target"
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="oklch(var(--success))"
                    strokeWidth={2.5}
                    fill="url(#revGrad)"
                    name="Revenue"
                    isAnimationActive
                    animationDuration={1000}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card
            className={
              atRiskProjects.length > 0
                ? "border-warning/40 bg-warning/5"
                : "bg-success/5 border-success/30"
            }
          >
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                {atRiskProjects.length > 0 ? (
                  <>
                    <AlertTriangle className="size-4 text-warning" /> Budget
                    Alerts
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-4 text-success" /> Project
                    Health
                  </>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {atRiskProjects.length > 0 ? (
                atRiskProjects.map((p) => {
                  const pct = Math.round((p.spent / p.budget) * 100);
                  return (
                    <div key={p.id} className="space-y-1">
                      <ProjectLink
                        projectId={p.id}
                        projectName={p.name}
                        className="text-xs font-semibold"
                      />
                      <div className="flex items-center gap-2">
                        <div className="budget-progress-bar flex-1">
                          <div
                            className="budget-progress-fill-critical"
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-warning font-bold shrink-0">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">
                      On Track
                    </span>
                    <span className="text-xs font-bold text-success">
                      {projectHealth.onTrack}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">
                      At Risk
                    </span>
                    <span className="text-xs font-bold text-warning">
                      {projectHealth.atRisk}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-xs text-muted-foreground">
                      Completed
                    </span>
                    <span className="text-xs font-bold text-foreground">
                      {projectHealth.completed}
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <DollarSign className="size-4 text-success" /> Financials
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-xs text-muted-foreground">
                  Total Revenue
                </span>
                <span className="text-xs font-bold text-foreground">
                  {fmt(firmFinancials.totalRevenue)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-xs text-muted-foreground">Expenses</span>
                <span className="text-xs font-semibold text-destructive">
                  −{fmt(firmFinancials.recordedExpenseAmount)}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-xs font-semibold text-foreground">
                  Net Income
                </span>
                <span
                  className={`text-sm font-bold ${firmFinancials.netIncome >= 0 ? "text-success" : "text-destructive"}`}
                >
                  {fmt(firmFinancials.netIncome)}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Portfolio table */}
      <Card className="bg-card/80 backdrop-blur-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold">
              Portfolio — Top Projects by Budget
            </CardTitle>
            <Link
              to="/projects"
              className="text-xs text-accent hover:underline flex items-center gap-1"
            >
              View all <ArrowRight className="size-3" />
            </Link>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {projLoading ? (
            <div className="space-y-2 px-6 pb-4">
              {["a", "b", "c"].map((k) => (
                <Skeleton key={k} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <div
              className="divide-y divide-border"
              data-ocid="principal-portfolio-list"
            >
              {topProjects.map((p, i) => {
                const spendPct =
                  p.budget > 0 ? Math.round((p.spent / p.budget) * 100) : 0;
                const healthStatus: "on-track" | "warning" | "critical" =
                  spendPct > 90
                    ? "critical"
                    : spendPct > 75
                      ? "warning"
                      : "on-track";
                const memberCount = DEMO_ALLOCATIONS.filter(
                  (a) => a.projectId === p.id,
                ).length;
                return (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.15 + i * 0.07, duration: 0.3 }}
                    className="flex items-center gap-3 md:gap-4 px-4 md:px-6 py-3 hover:bg-muted/50 transition-colors cursor-pointer"
                    onClick={() => navigate({ to: "/projects" })}
                    data-ocid={`principal-project-${p.id}`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {p.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {p.clientName} · {memberCount} members
                      </p>
                    </div>
                    <div className="w-24 shrink-0">
                      <div className="flex justify-between mb-1">
                        <span className="text-xs text-muted-foreground">
                          {spendPct}%
                        </span>
                      </div>
                      <div className="budget-progress-bar">
                        <div
                          className={pctFillClass(spendPct)}
                          style={{ width: `${Math.min(spendPct, 100)}%` }}
                        />
                      </div>
                    </div>
                    <span
                      className={`status-badge ${healthClass(healthStatus)} hidden sm:inline-flex`}
                    >
                      {healthStatus === "critical"
                        ? "Critical"
                        : healthStatus === "warning"
                          ? "At Risk"
                          : "On Track"}
                    </span>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-foreground">
                        {fmt(p.spent)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        of {fmt(p.budget)}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <QuickActionsPanel actions={quickActions} />

      {/* This Week's Highlights */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.5 }}
      >
        <Card className="bg-card/80 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Star className="size-4 text-warning" />
              This Week's Highlights
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-success/5 border border-success/20 p-4">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                  Top Revenue Project
                </p>
                <p className="text-sm font-bold text-foreground truncate">
                  {topProjects[0]?.name ?? "—"}
                </p>
                <p className="text-lg font-bold text-success mt-0.5">
                  {topProjects[0] ? fmt(topProjects[0].spent) : "—"}
                </p>
                <p className="text-xs text-muted-foreground">
                  of {topProjects[0] ? fmt(topProjects[0].budget) : "—"} budget
                </p>
              </div>
              <div className="rounded-xl bg-accent/5 border border-accent/20 p-4">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                  Firmwide Utilization
                </p>
                <p className="text-3xl kpi-value text-accent">
                  {firmUtilization.averageUtilization}%
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {firmUtilization.totalAllocatedHours}h allocated across{" "}
                  {(users ?? []).length} staff
                </p>
              </div>
              <div
                className={`rounded-xl border p-4 ${atRiskProjects.length > 0 ? "bg-warning/5 border-warning/20" : "bg-muted/30 border-border"}`}
              >
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                  Budget Risk
                </p>
                {atRiskProjects.length > 0 ? (
                  <>
                    <p className="text-3xl kpi-value text-warning">
                      {atRiskProjects.length}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      project{atRiskProjects.length > 1 ? "s" : ""} over 80%
                      budget
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold text-success">All Clear</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      No projects over 80% budget
                    </p>
                  </>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

// ── Finance Dashboard ─────────────────────────────────────────────────────────

const AR_AGING_DATA = [
  { label: "Current", value: 312000, color: "oklch(var(--success))" },
  { label: "1-30d", value: 84000, color: "oklch(var(--accent))" },
  { label: "31-60d", value: 47000, color: "oklch(var(--warning))" },
  { label: "61-90d", value: 23000, color: "oklch(var(--chart-3))" },
  { label: "90d+", value: 9800, color: "oklch(var(--destructive))" },
];

const CASH_FLOW_DATA = [
  { month: "Oct", inflow: 182000, outflow: 128000 },
  { month: "Nov", inflow: 195000, outflow: 134000 },
  { month: "Dec", inflow: 168000, outflow: 122000 },
  { month: "Jan", inflow: 212000, outflow: 145000 },
  { month: "Feb", inflow: 228000, outflow: 151000 },
  { month: "Mar", inflow: 241000, outflow: 162000 },
];

function FinanceDashboard() {
  const firmFinancials = useFirmFinancials();
  const { data: projects } = useProjects();
  const navigate = useNavigate();

  const totalAR = AR_AGING_DATA.reduce((s, d) => s + d.value, 0);
  const overdueAR = AR_AGING_DATA.filter((d) => d.label !== "Current").reduce(
    (s, d) => s + d.value,
    0,
  );
  const overdueInvoices =
    AR_AGING_DATA.filter((d) => !["Current", "1-30d"].includes(d.label))
      .length * 3; // demo count
  const wip = (projects ?? [])
    .filter((p) => p.status === "active")
    .reduce((s, p) => s + p.spent * 0.15, 0);
  const cashPosition = 847000;

  const pendingExpenses = DEMO_EXPENSES.filter(
    (e) => e.status === "Submitted",
  ).length;

  const quickActions: QuickAction[] = [
    {
      label: "Create Invoice",
      sub: "New billing cycle ready",
      to: "/billing",
      icon: <Receipt className="size-4" />,
    },
    {
      label: "Review Expenses",
      sub: `${pendingExpenses} awaiting approval`,
      to: "/expenses",
      icon: <DollarSign className="size-4" />,
      badge: pendingExpenses,
      variant: pendingExpenses > 0 ? "warning" : "default",
    },
    {
      label: "AR Aging Detail",
      sub: `${fmt(overdueAR)} overdue`,
      to: "/accounting",
      icon: <AlertTriangle className="size-4" />,
      variant: overdueAR > 0 ? "warning" : "default",
    },
    {
      label: "Financial Analytics",
      sub: "Revenue, billing & cost trends",
      to: "/analytics",
      icon: <BarChart3 className="size-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI row — with MoM change indicators */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        {/* Total AR with MoM */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0, duration: 0.4, ease: "easeOut" }}
          className="rounded-xl border border-border border-l-4 border-l-accent bg-card/80 backdrop-blur-sm p-5 shadow-card cursor-pointer hover:-translate-y-1 hover:shadow-lg transition-all duration-200"
          onClick={() => navigate({ to: "/accounting" })}
          data-ocid="kpi-total-ar"
        >
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-1.5">
                Total AR
              </p>
              <p className="leading-none mb-1">
                <AnimatedCurrencyNumber value={totalAR} />
              </p>
              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1.5">
                <span className="inline-flex items-center gap-0.5 text-destructive font-semibold">
                  <TrendingDown className="size-3" />
                  {fmt(overdueAR)}
                </span>{" "}
                past due
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-accent/15 text-accent shrink-0">
              <DollarSign className="size-5" />
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-success">
              <TrendingUp className="size-3" />
              +8.4%
            </span>
            <span className="text-xs text-muted-foreground">vs last month</span>
          </div>
        </motion.div>

        <KpiCard
          title="AP Balance"
          value={firmFinancials.recordedExpenseAmount}
          valueType="currency"
          sub={`${firmFinancials.pendingExpenses} pending approval`}
          icon={<Receipt className="size-5" />}
          accentColor="warning"
          to="/expenses"
          index={1}
        />
        <KpiCard
          title="WIP Value"
          value={Math.round(wip)}
          valueType="currency"
          sub="unbilled time & expenses"
          icon={<Clock className="size-5" />}
          accentColor="chart-1"
          to="/billing"
          index={2}
        />

        {/* Cash Position with MoM */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.24, duration: 0.4, ease: "easeOut" }}
          className="rounded-xl border border-border border-l-4 border-l-success bg-card/80 backdrop-blur-sm p-5 shadow-card cursor-pointer hover:-translate-y-1 hover:shadow-lg transition-all duration-200"
          onClick={() => navigate({ to: "/accounting" })}
          data-ocid="kpi-cash-position"
        >
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-1.5">
                Cash Position
              </p>
              <p className="leading-none mb-1">
                <AnimatedCurrencyNumber value={cashPosition} />
              </p>
              <p className="text-xs text-muted-foreground mt-1.5">
                operating account balance
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-success/15 text-success shrink-0">
              <TrendingUp className="size-5" />
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-success">
              <TrendingUp className="size-3" />
              +12.1%
            </span>
            <span className="text-xs text-muted-foreground">vs last month</span>
          </div>
        </motion.div>
      </div>

      {/* Outstanding Invoices summary strip */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.3 }}
        className="grid grid-cols-2 md:grid-cols-4 gap-3"
      >
        {AR_AGING_DATA.map((bucket) => (
          <div
            key={bucket.label}
            className="rounded-xl border border-border bg-card/50 p-3 flex items-center justify-between"
          >
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                {bucket.label}
              </p>
              <p className="text-sm font-bold text-foreground tabular-nums">
                {fmt(bucket.value)}
              </p>
            </div>
            <div
              className="size-2 rounded-full shrink-0"
              style={{ backgroundColor: bucket.color }}
            />
          </div>
        ))}
      </motion.div>

      {/* Cash Flow chart + AR Aging */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="md:col-span-2">
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <TrendingUp className="size-4 text-accent" /> Cash Flow — 6
                  Months
                </CardTitle>
                <Link
                  to="/accounting"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  Full view <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-3 w-full overflow-hidden">
              <ResponsiveContainer width="100%" height={160}>
                <BarChart
                  data={CASH_FLOW_DATA}
                  margin={{ top: 4, right: 4, left: -10, bottom: 0 }}
                >
                  <XAxis
                    dataKey="month"
                    tick={{
                      fontSize: 10,
                      fill: "oklch(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "oklch(var(--card))",
                      border: "1px solid oklch(var(--border))",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                    formatter={(v: number) => [fmt(v)]}
                  />
                  <Bar
                    dataKey="inflow"
                    fill="oklch(var(--success))"
                    radius={[3, 3, 0, 0]}
                    name="Inflow"
                    isAnimationActive
                    animationDuration={900}
                  />
                  <Bar
                    dataKey="outflow"
                    fill="oklch(var(--accent))"
                    radius={[3, 3, 0, 0]}
                    name="Outflow"
                    isAnimationActive
                    animationDuration={1100}
                  />
                </BarChart>
              </ResponsiveContainer>
              <div className="flex items-center gap-4 mt-1 justify-center">
                <div className="flex items-center gap-1.5">
                  <div className="size-2.5 rounded-sm bg-success" />
                  <span className="text-xs text-muted-foreground">Inflow</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="size-2.5 rounded-sm bg-accent" />
                  <span className="text-xs text-muted-foreground">Outflow</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          {/* AR Aging */}
          <Card
            className={
              overdueAR > 50000
                ? "border-warning/40 bg-warning/5"
                : "bg-card/80"
            }
          >
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                {overdueAR > 50000 ? (
                  <AlertTriangle className="size-4 text-warning" />
                ) : (
                  <CheckCircle2 className="size-4 text-success" />
                )}
                AR Aging
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {AR_AGING_DATA.map((bucket) => (
                <div key={bucket.label} className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground w-14 shrink-0">
                    {bucket.label}
                  </span>
                  <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ backgroundColor: bucket.color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${(bucket.value / totalAR) * 100}%` }}
                      transition={{
                        duration: 0.8,
                        ease: "easeOut",
                        delay: 0.2,
                      }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-foreground w-16 text-right shrink-0">
                    {fmt(bucket.value)}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          {overdueInvoices > 0 && (
            <Card className="border-destructive/30 bg-destructive/5">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <AlertCircle className="size-4 text-destructive" />
                  <span className="text-sm font-semibold text-destructive">
                    Overdue Alert
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {overdueInvoices} invoices past 60 days. Immediate follow-up
                  recommended.
                </p>
                <Link to="/accounting" className="mt-2 block">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full border-destructive/40 text-destructive hover:bg-destructive/10 text-xs"
                  >
                    Review overdue <ArrowRight className="size-3 ml-1" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Quick Actions + Recent */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <QuickActionsPanel actions={quickActions} />
        <div className="md:col-span-2">
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Recent Expenses Pending Approval
                </CardTitle>
                <Link
                  to="/expenses"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  View all <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div
                className="divide-y divide-border"
                data-ocid="finance-pending-expenses"
              >
                {DEMO_EXPENSES.filter((e) => e.status === "Submitted")
                  .slice(0, 4)
                  .map((e, i) => (
                    <motion.div
                      key={e.id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.4 + i * 0.07, duration: 0.3 }}
                      className="flex items-center gap-3 px-5 py-3 hover:bg-muted/30 cursor-pointer transition-colors"
                      onClick={() => navigate({ to: "/expenses" })}
                      data-ocid={`finance-expense-${e.id}`}
                    >
                      <span className="p-1.5 rounded-lg bg-warning/15 text-warning shrink-0">
                        <DollarSign className="size-3.5" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">
                          {e.employeeName} — {e.description}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {e.category} · Submitted
                        </p>
                      </div>
                      <span className="text-sm font-bold text-foreground shrink-0">
                        ${e.amount.toFixed(2)}
                      </span>
                      <Badge
                        variant="outline"
                        className="text-xs border-warning/50 text-warning shrink-0"
                      >
                        Review
                      </Badge>
                    </motion.div>
                  ))}
                {DEMO_EXPENSES.filter((e) => e.status === "Submitted")
                  .length === 0 && (
                  <div className="px-5 py-8 text-center">
                    <CheckCircle2 className="size-8 text-success mx-auto mb-2 opacity-60" />
                    <p className="text-sm text-muted-foreground">
                      All expenses reviewed
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ── HR Dashboard ──────────────────────────────────────────────────────────────

const PTO_TREND_DATA = [
  { month: "Oct", requests: 3, approved: 3 },
  { month: "Nov", requests: 5, approved: 4 },
  { month: "Dec", requests: 8, approved: 7 },
  { month: "Jan", requests: 4, approved: 4 },
  { month: "Feb", requests: 6, approved: 5 },
  { month: "Mar", requests: 7, approved: 6 },
];

function HRDashboard() {
  const { data: users, isLoading: usersLoading } = useUsers();
  const navigate = useNavigate();

  const headcount = (users ?? []).length;
  const pendingPTO = DEMO_PTO_REQUESTS.filter(
    (r) => r.status === "Submitted",
  ).length;
  const approvedThisWeek = DEMO_PTO_REQUESTS.filter(
    (r) => r.status === "Approved",
  ).length;

  const quickActions: QuickAction[] = [
    {
      label: "PTO Requests",
      sub: `${pendingPTO} pending approval`,
      to: "/pto",
      icon: <Calendar className="size-4" />,
      badge: pendingPTO,
      variant: pendingPTO > 0 ? "warning" : "default",
    },
    {
      label: "HR Records",
      sub: "Employee profiles & roles",
      to: "/hr",
      icon: <Users2 className="size-4" />,
    },
    {
      label: "Org Chart",
      sub: "Team structure & reporting",
      to: "/team",
      icon: <Users className="size-4" />,
    },
    {
      label: "HR Analytics",
      sub: "Headcount, PTO & utilization",
      to: "/analytics",
      icon: <BarChart3 className="size-4" />,
    },
  ];

  const deptBreakdown = [
    { name: "Strategy & Advisory", count: 4 },
    { name: "Research & Dev", count: 3 },
    { name: "Project Mgmt", count: 2 },
    { name: "Finance/Admin", count: 2 },
  ];

  return (
    <div className="space-y-6">
      {/* Urgent PTO banner */}
      {pendingPTO > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <Link
            to="/pto"
            className="flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/8 px-5 py-3 hover:bg-warning/15 transition-colors"
            data-ocid="hr-urgent-pto-banner"
          >
            <span className="relative flex size-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-warning opacity-75" />
              <span className="relative inline-flex rounded-full size-2.5 bg-warning" />
            </span>
            <span className="text-sm font-semibold text-warning flex-1">
              {pendingPTO} PTO Request{pendingPTO > 1 ? "s" : ""} Pending Your
              Approval
            </span>
            <span className="text-xs text-muted-foreground">Review now</span>
            <ArrowRight className="size-4 text-warning shrink-0" />
          </Link>
        </motion.div>
      )}

      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <KpiCard
          title="Total Headcount"
          value={headcount}
          sub="active employees"
          icon={<Users className="size-5" />}
          accentColor="accent"
          to="/hr"
          index={0}
        />
        <KpiCard
          title="PTO Pending"
          value={pendingPTO}
          sub="requests awaiting approval"
          icon={<Calendar className="size-5" />}
          accentColor={pendingPTO > 0 ? "warning" : "success"}
          to="/pto"
          index={1}
        />
        <KpiCard
          title="On PTO This Week"
          value={approvedThisWeek}
          sub="approved absences this week"
          icon={<CheckCircle2 className="size-5" />}
          accentColor="chart-1"
          to="/pto"
          index={2}
        />
        {/* New Hires This Month card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.24, duration: 0.4, ease: "easeOut" }}
          className="rounded-xl border border-border border-l-4 border-l-success bg-success/5 p-5 shadow-card"
          data-ocid="kpi-new-hires"
        >
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-1.5">
                New Hires
              </p>
              <p className="leading-none mb-1">
                <AnimatedNumber value={2} />
              </p>
              <p className="text-xs text-muted-foreground mt-1.5">
                onboarded this month
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-success/15 text-success shrink-0">
              <Users className="size-5" />
            </div>
          </div>
        </motion.div>
      </div>

      {/* PTO Trend + Dept Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="md:col-span-2">
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <Calendar className="size-4 text-accent" /> PTO Requests — 6
                  Months
                </CardTitle>
                <Link
                  to="/pto"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  Manage PTO <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pb-3 w-full overflow-hidden">
              <ResponsiveContainer width="100%" height={140}>
                <BarChart
                  data={PTO_TREND_DATA}
                  margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
                >
                  <XAxis
                    dataKey="month"
                    tick={{
                      fontSize: 10,
                      fill: "oklch(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "oklch(var(--card))",
                      border: "1px solid oklch(var(--border))",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                  />
                  <Bar
                    dataKey="requests"
                    fill="oklch(var(--accent)/0.4)"
                    radius={[3, 3, 0, 0]}
                    name="Requested"
                    isAnimationActive
                    animationDuration={900}
                  />
                  <Bar
                    dataKey="approved"
                    fill="oklch(var(--success))"
                    radius={[3, 3, 0, 0]}
                    name="Approved"
                    isAnimationActive
                    animationDuration={1100}
                  />
                </BarChart>
              </ResponsiveContainer>
              <div className="flex items-center gap-4 mt-1 justify-center">
                <div className="flex items-center gap-1.5">
                  <div
                    className="size-2.5 rounded-sm"
                    style={{ backgroundColor: "oklch(var(--accent)/0.4)" }}
                  />
                  <span className="text-xs text-muted-foreground">
                    Requested
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="size-2.5 rounded-sm bg-success" />
                  <span className="text-xs text-muted-foreground">
                    Approved
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          {/* Headcount trend + Dept breakdown */}
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Users className="size-4 text-accent" /> Headcount Trend
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-2 w-full overflow-hidden">
              <ResponsiveContainer width="100%" height={80}>
                <LineChart
                  data={[
                    { month: "Oct", count: 7 },
                    { month: "Nov", count: 7 },
                    { month: "Dec", count: 8 },
                    { month: "Jan", count: 8 },
                    { month: "Feb", count: 9 },
                    { month: "Mar", count: headcount },
                  ]}
                  margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
                >
                  <XAxis
                    dataKey="month"
                    tick={{
                      fontSize: 9,
                      fill: "oklch(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide domain={[6, headcount + 1]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "oklch(var(--card))",
                      border: "1px solid oklch(var(--border))",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                    formatter={(v: number) => [`${v} people`, "Headcount"]}
                  />
                  <Line
                    type="monotone"
                    dataKey="count"
                    stroke="oklch(var(--accent))"
                    strokeWidth={2}
                    dot={{ fill: "oklch(var(--accent))", r: 3 }}
                    isAnimationActive
                    animationDuration={1000}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
            <CardContent className="space-y-2 pt-0">
              {deptBreakdown.map((dept) => (
                <div key={dept.name} className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground flex-1 truncate">
                    {dept.name}
                  </span>
                  <div className="w-20 h-2 bg-muted rounded-full overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-accent"
                      initial={{ width: 0 }}
                      animate={{ width: `${(dept.count / headcount) * 100}%` }}
                      transition={{ duration: 0.7, ease: "easeOut" }}
                    />
                  </div>
                  <span className="text-xs font-bold text-foreground w-4 text-right">
                    {dept.count}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          {pendingPTO > 0 && (
            <Card className="border-warning/40 bg-warning/5">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="size-4 text-warning" />
                  <span className="text-sm font-semibold text-warning">
                    {pendingPTO} PTO Request{pendingPTO > 1 ? "s" : ""}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-3">
                  Pending your review and approval.
                </p>
                <Link to="/pto">
                  <Button
                    size="sm"
                    className="w-full text-xs"
                    data-ocid="hr-review-pto"
                  >
                    Review Requests <ArrowRight className="size-3 ml-1" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Employee list + Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <QuickActionsPanel actions={quickActions} />
        <div className="md:col-span-2">
          <Card className="bg-card/80 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <Users className="size-4 text-accent" /> Employee Directory
                </CardTitle>
                <Link
                  to="/hr"
                  className="text-xs text-accent hover:underline flex items-center gap-1"
                >
                  Full HR module <ArrowRight className="size-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {usersLoading ? (
                <div className="space-y-2 px-6 pb-4">
                  {["a", "b", "c"].map((k) => (
                    <Skeleton key={k} className="h-12 w-full" />
                  ))}
                </div>
              ) : (
                <div
                  className="divide-y divide-border"
                  data-ocid="hr-employee-list"
                >
                  {(users ?? []).map((u, i) => {
                    const ptoReq = DEMO_PTO_REQUESTS.filter(
                      (r) => r.employeeId === u.id,
                    );
                    const onPTO = ptoReq.some((r) => {
                      const start = new Date(r.startDate).getTime();
                      const end = new Date(r.endDate).getTime();
                      const now = Date.now();
                      return (
                        r.status === "Approved" && start <= now && end >= now
                      );
                    });
                    return (
                      <motion.div
                        key={u.id}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.3 + i * 0.07, duration: 0.3 }}
                        className="flex items-center gap-3 px-5 py-3 hover:bg-muted/30 cursor-pointer transition-colors"
                        onClick={() => navigate({ to: "/hr" })}
                        data-ocid={`hr-employee-${u.id}`}
                      >
                        <div className="size-8 rounded-full bg-accent/20 flex items-center justify-center text-xs font-bold text-accent shrink-0">
                          {u.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {u.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {u.title}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {onPTO && (
                            <Badge
                              variant="outline"
                              className="text-xs border-accent/40 text-accent"
                            >
                              On PTO
                            </Badge>
                          )}
                          <span className="text-xs text-muted-foreground capitalize">
                            {u.role.replace("_", " ")}
                          </span>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ── Animated Background ───────────────────────────────────────────────────────

function AnimatedBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      <div
        className="absolute inset-0 opacity-[0.035]"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% -20%, oklch(0.68 0.14 180), transparent)",
          animation: "pulse 20s ease-in-out infinite alternate",
        }}
      />
      <div
        className="absolute top-1/2 -right-40 w-[600px] h-[600px] rounded-full opacity-[0.025]"
        style={{
          background:
            "radial-gradient(circle, oklch(0.62 0.18 240), transparent)",
          animation: "pulse 28s ease-in-out infinite alternate-reverse",
        }}
      />
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { user } = useAuth();
  const firmFinancials = useFirmFinancials();
  const { data: projects } = useProjects();
  const briefingsStore = useBriefingsStore();
  const [showBriefing, setShowBriefing] = useState(false);

  // Show briefing modal once per session after reaching the dashboard
  useEffect(() => {
    if (!user) return;
    const userPending = briefingsStore.pending.filter(
      (b) => b.userRole === user.role && !b.dismissed && !b.dontShowAgain,
    );
    if (userPending.length > 0) {
      const timer = setTimeout(() => setShowBriefing(true), 1200);
      return () => clearTimeout(timer);
    }
  }, [user, briefingsStore.pending]);

  const atRiskCount = (projects ?? []).filter((p) => {
    const pct = p.budget > 0 ? (p.spent / p.budget) * 100 : 0;
    return pct > 80 && p.status === "active";
  }).length;

  const roleLabelMap: Record<string, string> = {
    admin:
      "Here's your firm's pulse — financials, project health, and team activity at a glance.",
    principal:
      "Strategic overview — revenue, project portfolio, utilization, and firm health.",
    project_manager:
      "Here's your projects' status and your team's activity this week.",
    staff:
      "Here's your week — logged hours, PTO balance, and upcoming deadlines.",
    finance:
      "Financial overview — AR, AP, WIP, cash position, and pending approvals.",
    hr: "HR snapshot — headcount, PTO requests, and employee status.",
  };

  const roleLabel = user?.role ? (roleLabelMap[user.role] ?? "") : "";

  const roleStatusCls: Record<string, string> = {
    admin: "status-on-track",
    principal: "bg-primary/15 text-primary",
    project_manager: "bg-accent/15 text-accent",
    staff: "status-neutral",
    finance: "bg-success/15 text-success",
    hr: "bg-chart-1/15 text-chart-1",
  };

  const roleViewNote: Record<string, string> = {
    admin: "Admin · Firm-wide data",
    principal: "Principal · Executive view",
    project_manager: "Manager · Your team's data",
    staff: "Staff · Your personal data",
    finance: "Finance · Financial data",
    hr: "HR · People data",
  };
  const viewNote = user?.role ? (roleViewNote[user.role] ?? "") : "";

  return (
    <AppLayout>
      <AnimatedBackground />
      {/* Briefing modal for impacted users */}
      {showBriefing && user && (
        <ScenarioBriefingModal
          briefings={briefingsStore.pending.filter(
            (b) => b.userRole === user.role,
          )}
          onDismiss={(id) => {
            briefingsStore.markDismissed(id);
            const remaining = briefingsStore.pending.filter(
              (b) =>
                b.userRole === user.role &&
                b.id !== id &&
                !b.dismissed &&
                !b.dontShowAgain,
            );
            if (remaining.length === 0) setShowBriefing(false);
          }}
          onDontShowAgain={(id) => {
            briefingsStore.markDontShowAgain(id);
            const remaining = briefingsStore.pending.filter(
              (b) =>
                b.userRole === user.role && b.id !== id && !b.dontShowAgain,
            );
            if (remaining.length === 0) setShowBriefing(false);
          }}
        />
      )}
      <div className="relative z-10 flex-1 overflow-y-auto">
        {/* Header — stacks on mobile, row on desktop */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="border-b border-border bg-card/80 backdrop-blur-sm px-4 md:px-8 py-4 md:py-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-0">
            <div>
              <h1 className="text-xl md:text-2xl font-display font-bold text-foreground tracking-tight">
                {getGreeting()},{" "}
                <span className="text-accent">{user?.name?.split(" ")[0]}</span>
              </h1>
              <p className="text-xs md:text-sm text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
                <span className="hidden sm:inline">{roleLabel}</span>
                {roleLabel && <span className="hidden sm:inline"> — </span>}
                {new Date().toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {user?.role === "admin" && (
                <div className="hidden lg:flex items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <span className="relative flex size-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-50" />
                      <span className="relative inline-flex rounded-full size-2 bg-success" />
                    </span>
                    <span className="text-success font-semibold">
                      {fmt(firmFinancials.totalRevenue)} revenue
                    </span>
                  </div>
                  <div className="w-px h-4 bg-border" />
                  <span>{firmFinancials.pendingExpenses} pending</span>
                </div>
              )}
              <span
                className={`status-badge ${user?.role ? (roleStatusCls[user.role] ?? "status-neutral") : "status-neutral"}`}
              >
                {user?.title}
              </span>
              {viewNote && (
                <span className="hidden md:inline text-xs text-muted-foreground border border-border rounded-full px-2 py-0.5">
                  {viewNote}
                </span>
              )}
            </div>
          </div>
        </motion.div>

        {/* Critical alerts */}
        {(user?.role === "admin" || user?.role === "project_manager") && (
          <div className="pt-4">
            <CriticalAlertsBanner projectsOverBudget={atRiskCount} />
          </div>
        )}

        {/* Cara proactive intelligence banner — shown once per session */}
        <div className="pt-4">
          <CaraIntelligenceBanner />
        </div>

        {/* Dashboard content — reduced side padding on mobile */}
        <div className="px-4 md:px-8 py-6">
          <ErrorBoundary>
            {/* Role-specific priority action cards — always at top */}
            {user && (
              <div className="mb-6">
                <RolePriorityCards role={user.role} userId={user.id} />
              </div>
            )}

            {user?.role === "admin" && <AdminDashboard />}
            {user?.role === "principal" && <PrincipalDashboard />}
            {user?.role === "project_manager" && (
              <ProjectManagerDashboard userId={user.id} />
            )}
            {user?.role === "staff" && <StaffDashboard userId={user.id} />}
            {user?.role === "finance" && <FinanceDashboard />}
            {user?.role === "hr" && <HRDashboard />}
            {!user && (
              <div className="flex items-center justify-center h-48 text-muted-foreground">
                Please log in to view your dashboard.
              </div>
            )}
          </ErrorBoundary>
        </div>
      </div>
    </AppLayout>
  );
}
