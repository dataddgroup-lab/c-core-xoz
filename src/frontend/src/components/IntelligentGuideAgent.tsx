/**
 * IntelligentGuideAgent.tsx
 *
 * The brain of the C-CORE OS in-app guide agent.
 * Screen-aware, user-aware, data-aware — always available, never annoying.
 *
 * Architecture:
 *  - AgentProvider provides context only (no rendering)
 *  - GuideBar: slim 40px strip at the bottom of the main content flex column
 *  - GuidePanel: fixed right-side drawer that slides in when GuideBar is toggled
 *  - Both are exported and placed separately in AppLayout.tsx
 */

import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";
import {
  useAllocationsStore,
  useEmployeesStore,
  useExpensesStore,
  usePTOStore,
  useProjectsStore,
  useScenariosStore,
  useTimeEntriesStore,
} from "@/store/appStore";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  ClipboardCheck,
  Clock,
  DollarSign,
  FileText,
  Info,
  Layers,
  LayoutDashboard,
  Lightbulb,
  MessageSquare,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  TrendingUp,
  Users,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

// ── Types ──────────────────────────────────────────────────────────────────────

export type GuidancePriority = "urgent" | "normal" | "tip";

export interface GuidanceItem {
  text: string;
  priority: GuidancePriority;
  icon: string;
}

export interface ActionItem {
  id: string;
  label: string;
  description: string;
  href?: string;
  icon: string;
  priority: "high" | "medium" | "low";
  badge?: string;
}

export interface ScreenContext {
  title: string;
  description: string;
  quickTips: string[];
  primaryActions: string[];
}

interface AgentMetrics {
  unsubmittedHoursThisWeek: number;
  pendingPTORequests: number;
  pendingExpenses: number;
  overBudgetProjects: string[];
  unanalyzedScenarios: number;
  overAllocatedResources: number;
  newEmployeesWithoutAllocations: number;
  totalProjects: number;
  totalEmployees: number;
}

export interface AgentContextValue {
  currentGuidance: GuidanceItem | null;
  nextActions: ActionItem[];
  screenContext: ScreenContext | null;
  isExpanded: boolean;
  setExpanded: (v: boolean) => void;
  triggerAction: (action: ActionItem) => void;
  onboardingComplete: boolean;
  onboardingStepsLeft: number;
  onboardingSkipped: number[];
}

// ── Screen context map ────────────────────────────────────────────────────────

const SCREEN_CONTEXT_MAP: Record<string, ScreenContext> = {
  "/dashboard": {
    title: "Dashboard",
    description:
      "Your command center — real-time KPIs, active project health, and role-specific alerts surfaced at a glance.",
    quickTips: [
      "Click any KPI card to drill into the detail view",
      "Budget Health updates immediately when time entries are saved",
    ],
    primaryActions: [
      "Review project health",
      "Check pending approvals",
      "See team activity",
    ],
  },
  "/projects": {
    title: "Projects",
    description:
      "Manage active engagements — track budget, timeline, team allocation, and contract compliance all from one place.",
    quickTips: [
      "Click a project row to open the detail drawer with full budget breakdown",
      "Use the filter bar to segment by contract type or status",
      "Budget % columns turn amber at 85% and red at 100%",
    ],
    primaryActions: [
      "Review budget health per project",
      "Open project detail",
      "Check milestone status",
    ],
  },
  "/time-entry": {
    title: "Time Entry",
    description:
      "Log billable and non-billable hours against projects and categories. Submit before Friday for accurate payroll and billing.",
    quickTips: [
      "Click any day cell to open the day detail panel for that date",
      "Lock icon means the entry has been approved — contact your PM to unlock",
      "Use the weekly grid for bulk-entry, day view for precision",
    ],
    primaryActions: [
      "Log hours for active projects",
      "Submit weekly timesheet",
      "Review locked entries",
    ],
  },
  "/expenses": {
    title: "Expenses",
    description:
      "Submit, track, and approve project-related expenses. Attach receipts and route to the right approver in one step.",
    quickTips: [
      "Select an approver when submitting — they get a notification immediately",
      "Drag a receipt image to attach it before submitting",
      "Finance can export all expenses in any date range from the filter bar",
    ],
    primaryActions: [
      "Submit a new expense",
      "Review pending approvals",
      "Export expense report",
    ],
  },
  "/pto": {
    title: "PTO & Leave",
    description:
      "Request time off, track your balance, and review your team's leave calendar to avoid conflicts.",
    quickTips: [
      "PTO balance updates live as requests are approved",
      "Managers can see their team's calendar to spot coverage gaps",
      "Carry-over and accrual entries appear in the balance ledger",
    ],
    primaryActions: [
      "Submit a PTO request",
      "Check remaining balance",
      "Review pending requests",
    ],
  },
  "/team": {
    title: "Team & Org",
    description:
      "View your firm's organizational structure, team assignments, and staff profiles with interactive org chart.",
    quickTips: [
      "Zoom and pan the org chart to explore the full firm hierarchy",
      "Click a person card to see their projects, allocations, and contact info",
      "Staff can belong to multiple teams — their card lists all memberships",
    ],
    primaryActions: [
      "View org chart",
      "Check team assignments",
      "Browse staff profiles",
    ],
  },
  "/team-collab": {
    title: "Team Space",
    description:
      "Your firm's collaboration hub — threaded discussions, shared lists, files, and decision logs all in one place.",
    quickTips: [
      "@mention a teammate to send them an in-app notification",
      "Pin important messages so they stay visible to the whole team",
      "Shared lists sync in real time — tasks, checklists, and meeting notes",
    ],
    primaryActions: [
      "Post a team update",
      "Create or update a shared list",
      "Share a file with your team",
    ],
  },
  "/resources": {
    title: "Resource Planning",
    description:
      "Assign contract hours, monitor utilization, and catch over-allocations before they become problems.",
    quickTips: [
      "Red rows signal over-allocation — click to see which projects are in conflict",
      "Drag the sidebar panel to resize it and see more of the allocation grid",
      "PTO is reflected in capacity automatically — check the utilization % column",
    ],
    primaryActions: [
      "Review utilization by team member",
      "Assign hours to a project",
      "Check for over-allocations",
    ],
  },
  "/scenario": {
    title: "Scenario Builder",
    description:
      "Build and compare staffing scenarios before committing. Walk through a guided 5-step flow to reach a data-backed decision.",
    quickTips: [
      "Click 'How to Use' in the header for a full walkthrough of the analysis logic",
      "Pin your baseline scenario so it always appears at the top of the list",
      "The Recommendation tab shows a ranked summary — start there when you have multiple scenarios",
    ],
    primaryActions: [
      "Create a new scenario",
      "Compare scenarios side by side",
      "Apply the best scenario to your plan",
    ],
  },
  "/analytics": {
    title: "Analytics",
    description:
      "Live-updating dashboards — drill into any chart by clicking it, and export any section with the download icon.",
    quickTips: [
      "Charts update the moment time entries or expenses are saved",
      "Use the date range picker to scope any chart to a specific period",
      "Click any legend label to toggle that series on or off",
    ],
    primaryActions: [
      "Review budget vs. actual by project",
      "Analyze utilization trends",
      "Export a report section",
    ],
  },
  "/accounting": {
    title: "Accounting",
    description:
      "Full financial command center — P&L, AR/AP aging, cash flow, WIP, and revenue recognition with anomaly callouts.",
    quickTips: [
      "Export any section with the download icon in the section header",
      "Red rows in AR Aging are 90+ days overdue — use 'Send Reminder' to act",
      "WIP table shows unbilled hours — review before closing each billing period",
    ],
    primaryActions: [
      "Review AR aging and overdue accounts",
      "Check cash flow forecast",
      "Export P&L for a period",
    ],
  },
  "/billing": {
    title: "Billing & Invoicing",
    description:
      "Create, send, and track invoices. Manage retainers, review outstanding balances, and send payment reminders.",
    quickTips: [
      "Filter by status (Draft / Sent / Overdue / Paid) to focus your work",
      "Retainer billing can be set to auto-generate each billing cycle",
      "Click 'Send Reminder' directly in the AR Aging section in Accounting",
    ],
    primaryActions: [
      "Create a new invoice",
      "Review overdue balances",
      "Send payment reminders",
    ],
  },
  "/hr": {
    title: "HR & People",
    description:
      "Manage employees, PTO policies, onboarding workflows, compliance, and headcount planning from one hub.",
    quickTips: [
      "Add an employee from the 'Add Employee' button — they'll receive an invite email",
      "PTO policy changes apply to future accruals, not retroactively",
      "Onboarding completion % tracks against a required checklist per employee type",
    ],
    primaryActions: [
      "Add a new employee",
      "Review onboarding status",
      "Approve pending PTO requests",
    ],
  },
  "/settings": {
    title: "Settings",
    description:
      "Configure firm-wide settings — timezone, branding, billing preferences, team structure, and notification defaults.",
    quickTips: [
      "Firm timezone affects all timestamps displayed to users",
      "Notification preferences can be set per event type in the Notifications tab",
      "Admin-only: reset demo data from the Advanced section",
    ],
    primaryActions: [
      "Update firm timezone",
      "Configure notification defaults",
      "Manage user access",
    ],
  },
  "/admin/master-data": {
    title: "Master Data",
    description:
      "Manage all enumerated lists used across the app — PTO types, expense categories, employee types, project phases, and more.",
    quickTips: [
      "Changes propagate instantly to every dropdown in the app",
      "Deactivate an entry instead of deleting to preserve historical records",
      "Use the CSV import button on any table to bulk-load values",
    ],
    primaryActions: [
      "Add or edit a PTO type",
      "Update expense categories",
      "Manage project phase options",
    ],
  },
  "/admin/modules": {
    title: "Module Management",
    description:
      "Toggle feature modules on or off for your firm. The dependency graph shows what requires what before you disable anything.",
    quickTips: [
      "Disabling a module also disables all dependent modules — the graph shows the impact",
      "Navigation updates live — disabled modules disappear from all user menus",
      "Core (Employees, Teams, Roles) is always on and cannot be disabled",
    ],
    primaryActions: [
      "Enable or disable a module",
      "Review module dependencies",
      "Check which modules are active",
    ],
  },
};

// ── Icon map ───────────────────────────────────────────────────────────────────

const ICON_COMPONENTS: Record<
  string,
  React.ComponentType<{ className?: string; size?: number }>
> = {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle,
  CircleDollarSign,
  ClipboardCheck,
  Clock,
  DollarSign,
  FileText,
  Info,
  Layers,
  LayoutDashboard,
  Lightbulb,
  MessageSquare,
  Plus,
  Settings,
  Shield,
  Sparkles,
  TrendingUp,
  Users,
  Workflow,
  Zap,
};

function AgentIcon({
  name,
  className,
  size = 16,
}: {
  name: string;
  className?: string;
  size?: number;
}) {
  const Icon = ICON_COMPONENTS[name] ?? Info;
  return <Icon className={className} size={size} />;
}

// ── Rules engine ───────────────────────────────────────────────────────────────

interface RuleContext {
  role: UserRole;
  route: string;
  metrics: AgentMetrics;
  userName: string;
}

interface Rule {
  id: string;
  condition: (ctx: RuleContext) => boolean;
  guidance: (ctx: RuleContext) => GuidanceItem;
  actions: (ctx: RuleContext) => ActionItem[];
}

const RULES: Rule[] = [
  // ── STAFF ──────────────────────────────────────────────────────────────────
  {
    id: "staff-hours-urgent",
    condition: ({ role, metrics }) =>
      role === "staff" && metrics.unsubmittedHoursThisWeek > 8,
    guidance: ({ metrics }) => ({
      text: `You have ${metrics.unsubmittedHoursThisWeek} unlogged hours this week — submit your timesheet now to avoid payroll delays.`,
      priority: "urgent",
      icon: "AlertTriangle",
    }),
    actions: () => [
      {
        id: "staff-go-time",
        label: "Open Time Entry",
        description: "Log and submit your hours for this week",
        href: "/time-entry",
        icon: "Clock",
        priority: "high",
      },
    ],
  },
  {
    id: "staff-hours-normal",
    condition: ({ role, metrics }) =>
      role === "staff" &&
      metrics.unsubmittedHoursThisWeek > 0 &&
      metrics.unsubmittedHoursThisWeek <= 8,
    guidance: ({ metrics }) => ({
      text: `You have ${metrics.unsubmittedHoursThisWeek} unsubmitted hours this week — remember to submit before Friday.`,
      priority: "normal",
      icon: "Clock",
    }),
    actions: () => [
      {
        id: "staff-go-time",
        label: "Submit Timesheet",
        description: "Review and submit your hours",
        href: "/time-entry",
        icon: "Clock",
        priority: "high",
      },
    ],
  },
  {
    id: "staff-pto-pending",
    condition: ({ role, metrics, route }) =>
      role === "staff" && metrics.pendingPTORequests > 0 && route === "/pto",
    guidance: () => ({
      text: "Your PTO request is pending approval — you'll receive a notification once it's reviewed.",
      priority: "normal",
      icon: "Clock",
    }),
    actions: () => [
      {
        id: "staff-pto-check",
        label: "View PTO Status",
        description: "See the status of all your leave requests",
        href: "/pto",
        icon: "ClipboardCheck",
        priority: "medium",
      },
    ],
  },
  {
    id: "staff-time-entry-screen",
    condition: ({ role, route }) => role === "staff" && route === "/time-entry",
    guidance: () => ({
      text: "Click any day cell to open the detail panel where you can enter or adjust hours for each project category.",
      priority: "tip",
      icon: "Lightbulb",
    }),
    actions: () => [
      {
        id: "staff-time-tip1",
        label: "Log Today's Hours",
        description: "Click today in the weekly grid to start entering",
        href: "/time-entry",
        icon: "Clock",
        priority: "medium",
      },
      {
        id: "staff-view-projects",
        label: "Check Your Projects",
        description: "See which projects you're assigned to",
        href: "/projects",
        icon: "Briefcase",
        priority: "low",
      },
    ],
  },
  {
    id: "staff-dashboard-start",
    condition: ({ role, route, metrics }) =>
      role === "staff" &&
      route === "/dashboard" &&
      metrics.unsubmittedHoursThisWeek === 0,
    guidance: ({ userName }) => ({
      text: `Good to see you, ${userName.split(" ")[0]}. Start your week by logging hours for your active projects.`,
      priority: "tip",
      icon: "Sparkles",
    }),
    actions: () => [
      {
        id: "staff-start-time",
        label: "Log Hours",
        description: "Open Time Entry for this week",
        href: "/time-entry",
        icon: "Clock",
        priority: "high",
      },
      {
        id: "staff-view-pto",
        label: "Check PTO Balance",
        description: "View your remaining leave balance",
        href: "/pto",
        icon: "ClipboardCheck",
        priority: "low",
      },
    ],
  },

  // ── PROJECT MANAGER ────────────────────────────────────────────────────────
  {
    id: "pm-over-budget",
    condition: ({ role, metrics }) =>
      role === "project_manager" && metrics.overBudgetProjects.length > 0,
    guidance: ({ metrics }) => ({
      text: `${metrics.overBudgetProjects.length} project(s) are approaching budget limit — review resource allocation and flag the client if needed.`,
      priority: "urgent",
      icon: "AlertCircle",
    }),
    actions: ({ metrics }) => [
      {
        id: "pm-review-projects",
        label: "Review Budget Status",
        description: "See which projects are nearing limit",
        href: "/projects",
        icon: "Briefcase",
        priority: "high",
        badge: `${metrics.overBudgetProjects.length} at risk`,
      },
      {
        id: "pm-resources",
        label: "Adjust Resource Allocation",
        description: "Rebalance hours before the budget is exceeded",
        href: "/resources",
        icon: "Users",
        priority: "high",
      },
    ],
  },
  {
    id: "pm-pending-expenses",
    condition: ({ role, metrics }) =>
      role === "project_manager" && metrics.pendingExpenses > 0,
    guidance: ({ metrics }) => ({
      text: `${metrics.pendingExpenses} expense report(s) are waiting for your review.`,
      priority: "normal",
      icon: "DollarSign",
    }),
    actions: ({ metrics }) => [
      {
        id: "pm-approve-expenses",
        label: "Review Expense Reports",
        description: "Approve or reject pending submissions",
        href: "/expenses",
        icon: "DollarSign",
        priority: "high",
        badge: `${metrics.pendingExpenses} pending`,
      },
    ],
  },
  {
    id: "pm-unanalyzed-scenarios",
    condition: ({ role, metrics, route }) =>
      role === "project_manager" &&
      metrics.unanalyzedScenarios > 0 &&
      route.startsWith("/scenario"),
    guidance: ({ metrics }) => ({
      text: `${metrics.unanalyzedScenarios} scenario(s) are in Draft status and ready to analyze. Run the guided flow to get a recommendation.`,
      priority: "normal",
      icon: "Workflow",
    }),
    actions: ({ metrics }) => [
      {
        id: "pm-analyze-scenario",
        label: "Analyze Scenarios",
        description: "Run analysis on your draft scenarios",
        href: "/scenario",
        icon: "Workflow",
        priority: "high",
        badge: `${metrics.unanalyzedScenarios} drafts`,
      },
    ],
  },
  {
    id: "pm-resources-screen",
    condition: ({ role, route }) =>
      role === "project_manager" && route === "/resources",
    guidance: () => ({
      text: "Check each team member's utilization percentage — anyone over 100% is over-allocated and needs immediate attention.",
      priority: "tip",
      icon: "Users",
    }),
    actions: () => [
      {
        id: "pm-check-overalloc",
        label: "Find Over-Allocations",
        description: "Red rows signal a scheduling conflict",
        href: "/resources",
        icon: "AlertTriangle",
        priority: "high",
      },
      {
        id: "pm-run-scenario",
        label: "Model a Fix in Scenario Builder",
        description: "Test reallocation options before committing",
        href: "/scenario",
        icon: "Workflow",
        priority: "medium",
      },
    ],
  },
  {
    id: "pm-projects-screen",
    condition: ({ role, route }) =>
      role === "project_manager" && route === "/projects",
    guidance: () => ({
      text: "Click any project row to open the full detail drawer — budget breakdown, team, timeline, and contract all in one place.",
      priority: "tip",
      icon: "Lightbulb",
    }),
    actions: () => [
      {
        id: "pm-project-detail",
        label: "Open a Project",
        description: "Click any row to see the full budget and team view",
        href: "/projects",
        icon: "Briefcase",
        priority: "medium",
      },
      {
        id: "pm-view-analytics",
        label: "Project Analytics",
        description: "Budget vs. actual charts across all projects",
        href: "/analytics",
        icon: "BarChart3",
        priority: "low",
      },
    ],
  },

  // ── PRINCIPAL / OWNER ──────────────────────────────────────────────────────
  {
    id: "principal-over-budget",
    condition: ({ role, metrics }) =>
      role === "principal" && metrics.overBudgetProjects.length > 0,
    guidance: ({ metrics }) => ({
      text: `${metrics.overBudgetProjects.length} project(s) are over 85% of budget — review in Resource Planning and consider scenario modeling now.`,
      priority: "urgent",
      icon: "AlertCircle",
    }),
    actions: ({ metrics }) => [
      {
        id: "principal-resources",
        label: "Review Resource Planning",
        description: "Identify which projects need rebalancing",
        href: "/resources",
        icon: "Users",
        priority: "high",
        badge: `${metrics.overBudgetProjects.length} projects`,
      },
      {
        id: "principal-scenario",
        label: "Build a Scenario",
        description: "Model staffing options before committing",
        href: "/scenario",
        icon: "Workflow",
        priority: "high",
      },
    ],
  },
  {
    id: "principal-unreviewed-scenarios",
    condition: ({ role, metrics }) =>
      role === "principal" && metrics.unanalyzedScenarios > 0,
    guidance: ({ metrics }) => ({
      text: `${metrics.unanalyzedScenarios} unreviewed scenario(s) from your team are waiting for your decision.`,
      priority: "normal",
      icon: "Workflow",
    }),
    actions: ({ metrics }) => [
      {
        id: "principal-go-scenario",
        label: "Review Scenarios",
        description: "Compare and apply the best staffing option",
        href: "/scenario",
        icon: "Workflow",
        priority: "high",
        badge: `${metrics.unanalyzedScenarios} pending`,
      },
    ],
  },
  {
    id: "principal-scenario-screen",
    condition: ({ role, route }) =>
      role === "principal" && route === "/scenario",
    guidance: () => ({
      text: "Use the Scenario Builder to compare staffing options side by side before making a commitment. The recommendation tab gives you a ranked, plain-English summary.",
      priority: "tip",
      icon: "Lightbulb",
    }),
    actions: () => [
      {
        id: "principal-how-to",
        label: "How to Use the Scenario Builder",
        description: "Click 'How to Use' in the page header",
        href: "/scenario",
        icon: "BookOpen",
        priority: "medium",
      },
      {
        id: "principal-apply",
        label: "Apply a Scenario",
        description: "Commit the best scenario to your plan",
        href: "/scenario",
        icon: "Zap",
        priority: "medium",
      },
    ],
  },
  {
    id: "principal-dashboard",
    condition: ({ role, route }) =>
      role === "principal" && route === "/dashboard",
    guidance: ({ userName }) => ({
      text: `Welcome back, ${userName.split(" ")[0]}. Your Firm Health Score and project KPIs are updated live — click any card to drill deeper.`,
      priority: "tip",
      icon: "Building2",
    }),
    actions: () => [
      {
        id: "principal-firm-health",
        label: "Review Firm Health",
        description: "See all KPIs and anomaly flags",
        href: "/dashboard",
        icon: "TrendingUp",
        priority: "medium",
      },
      {
        id: "principal-analytics",
        label: "Firm Analytics",
        description: "Deep-dive into revenue, utilization, and trends",
        href: "/analytics",
        icon: "BarChart3",
        priority: "low",
      },
    ],
  },

  // ── FINANCE ─────────────────────────────────────────────────────────────────
  {
    id: "finance-accounting",
    condition: ({ role, route }) =>
      role === "finance" && route === "/accounting",
    guidance: () => ({
      text: "Review P&L and AR Aging here — use the download icon in any section header to export that data slice immediately.",
      priority: "tip",
      icon: "CircleDollarSign",
    }),
    actions: () => [
      {
        id: "finance-ar-aging",
        label: "Review AR Aging",
        description: "Find overdue accounts and send reminders",
        href: "/accounting",
        icon: "AlertTriangle",
        priority: "high",
      },
      {
        id: "finance-export-pl",
        label: "Export P&L",
        description: "Download the P&L section for any period",
        href: "/accounting",
        icon: "FileText",
        priority: "medium",
      },
    ],
  },
  {
    id: "finance-billing",
    condition: ({ role, route }) => role === "finance" && route === "/billing",
    guidance: () => ({
      text: "Check outstanding invoices and use 'Send Reminder' in the AR Aging table in Accounting to chase overdue payments.",
      priority: "normal",
      icon: "DollarSign",
    }),
    actions: () => [
      {
        id: "finance-new-invoice",
        label: "Create Invoice",
        description: "Generate a new invoice for a project",
        href: "/billing",
        icon: "FileText",
        priority: "high",
      },
      {
        id: "finance-ar",
        label: "AR Aging Report",
        description: "See 30/60/90+ day overdue breakdown",
        href: "/accounting",
        icon: "AlertCircle",
        priority: "medium",
      },
    ],
  },
  {
    id: "finance-analytics",
    condition: ({ role, route }) =>
      role === "finance" && route === "/analytics",
    guidance: () => ({
      text: "Your financial analytics update live — click any chart to drill into the underlying records, and use the date range picker to scope any view.",
      priority: "tip",
      icon: "BarChart3",
    }),
    actions: () => [
      {
        id: "finance-cashflow",
        label: "Cash Flow Chart",
        description: "Review the 12-month cash flow trend",
        href: "/analytics",
        icon: "TrendingUp",
        priority: "medium",
      },
      {
        id: "finance-wip",
        label: "Work In Progress",
        description: "See unbilled hours before closing the period",
        href: "/accounting",
        icon: "ClipboardCheck",
        priority: "medium",
      },
    ],
  },
  {
    id: "finance-dashboard",
    condition: ({ role, route }) =>
      role === "finance" && route === "/dashboard",
    guidance: () => ({
      text: "Review overdue invoices and cash flow trends — the full AR Aging breakdown is in Accounting, P&L in Analytics.",
      priority: "normal",
      icon: "CircleDollarSign",
    }),
    actions: () => [
      {
        id: "finance-go-accounting",
        label: "Open Accounting",
        description: "AR aging, P&L, cash flow, and WIP",
        href: "/accounting",
        icon: "DollarSign",
        priority: "high",
      },
      {
        id: "finance-go-analytics",
        label: "Financial Analytics",
        description: "Revenue, margin, and forecast charts",
        href: "/analytics",
        icon: "BarChart3",
        priority: "medium",
      },
    ],
  },

  // ── ADMIN ───────────────────────────────────────────────────────────────────
  {
    id: "admin-new-employees",
    condition: ({ role, metrics }) =>
      role === "admin" && metrics.newEmployeesWithoutAllocations > 0,
    guidance: ({ metrics }) => ({
      text: `${metrics.newEmployeesWithoutAllocations} employee(s) have no project assignments yet — add them to Resource Planning to bill their time.`,
      priority: "normal",
      icon: "Users",
    }),
    actions: ({ metrics }) => [
      {
        id: "admin-assign-resources",
        label: "Assign to Projects",
        description: "Open Resource Planning to add team members",
        href: "/resources",
        icon: "Users",
        priority: "high",
        badge: `${metrics.newEmployeesWithoutAllocations} unassigned`,
      },
    ],
  },
  {
    id: "admin-master-data",
    condition: ({ role, route }) =>
      role === "admin" && route === "/admin/master-data",
    guidance: () => ({
      text: "Every change here propagates instantly to all dropdowns in the app. Deactivate instead of deleting to preserve historical records.",
      priority: "tip",
      icon: "Layers",
    }),
    actions: () => [
      {
        id: "admin-pto-types",
        label: "Manage PTO Types",
        description: "Add or edit vacation, sick, and leave categories",
        href: "/admin/master-data",
        icon: "ClipboardCheck",
        priority: "medium",
      },
      {
        id: "admin-expense-cats",
        label: "Expense Categories",
        description: "Add or edit billable expense types",
        href: "/admin/master-data",
        icon: "DollarSign",
        priority: "low",
      },
    ],
  },
  {
    id: "admin-modules",
    condition: ({ role, route }) =>
      role === "admin" && route === "/admin/modules",
    guidance: () => ({
      text: "Toggle modules on or off — the app navigation updates live. Check the dependency graph before disabling anything to avoid unexpected cascades.",
      priority: "tip",
      icon: "Workflow",
    }),
    actions: () => [
      {
        id: "admin-dep-graph",
        label: "Review Dependency Graph",
        description: "See what relies on what before changing anything",
        href: "/admin/modules",
        icon: "Layers",
        priority: "medium",
      },
    ],
  },
  {
    id: "admin-settings",
    condition: ({ role, route }) => role === "admin" && route === "/settings",
    guidance: () => ({
      text: "Set the firm timezone here — it affects all timestamps across the app. Notification defaults can be configured per event type in the Notifications tab.",
      priority: "tip",
      icon: "Settings",
    }),
    actions: () => [
      {
        id: "admin-timezone",
        label: "Update Firm Timezone",
        description: "Affects all date/time displays across the app",
        href: "/settings",
        icon: "Settings",
        priority: "medium",
      },
      {
        id: "admin-master-data-link",
        label: "Manage Master Data",
        description: "Edit all dropdown lists in one place",
        href: "/admin/master-data",
        icon: "Layers",
        priority: "low",
      },
    ],
  },

  // ── HR ───────────────────────────────────────────────────────────────────────
  {
    id: "hr-pending-pto",
    condition: ({ role, metrics }) =>
      role === "hr" && metrics.pendingPTORequests > 0,
    guidance: ({ metrics }) => ({
      text: `${metrics.pendingPTORequests} PTO request(s) are pending your approval — review them before they delay team planning.`,
      priority: "urgent",
      icon: "ClipboardCheck",
    }),
    actions: ({ metrics }) => [
      {
        id: "hr-approve-pto",
        label: "Review PTO Requests",
        description: "Approve or deny pending leave requests",
        href: "/pto",
        icon: "ClipboardCheck",
        priority: "high",
        badge: `${metrics.pendingPTORequests} pending`,
      },
    ],
  },
  {
    id: "hr-hr-screen",
    condition: ({ role, route }) => role === "hr" && route === "/hr",
    guidance: () => ({
      text: "Manage employees, PTO policies, onboarding, and compliance from this hub. Add employees with the 'Add Employee' button — they'll receive an invite email.",
      priority: "tip",
      icon: "Users",
    }),
    actions: () => [
      {
        id: "hr-add-employee",
        label: "Add New Employee",
        description: "Start the onboarding process",
        href: "/hr",
        icon: "Plus",
        priority: "medium",
      },
      {
        id: "hr-pto-review",
        label: "PTO Policy Settings",
        description: "Configure accrual, carry-over, and policy types",
        href: "/pto",
        icon: "ClipboardCheck",
        priority: "low",
      },
    ],
  },
  {
    id: "hr-analytics",
    condition: ({ role, route }) => role === "hr" && route === "/analytics",
    guidance: () => ({
      text: "View headcount trends, PTO usage patterns, and onboarding completion rates — all updating live as records change.",
      priority: "tip",
      icon: "BarChart3",
    }),
    actions: () => [
      {
        id: "hr-headcount",
        label: "Headcount Trends",
        description: "Track growth and attrition over time",
        href: "/analytics",
        icon: "TrendingUp",
        priority: "medium",
      },
      {
        id: "hr-pto-usage",
        label: "PTO Usage Report",
        description: "See leave patterns across the firm",
        href: "/pto",
        icon: "ClipboardCheck",
        priority: "low",
      },
    ],
  },
];

// ── useAgentIntelligence ───────────────────────────────────────────────────────

// Onboarding awareness helpers
const ONBOARDING_STEP_LABELS = [
  "Welcome & Firm Profile",
  "Invite Your Team",
  "Set Up Teams",
  "Create Your First Project",
  "Time Tracking Setup",
  "Expense Categories",
  "Resource Planning",
  "PTO & Time Off Policies",
  "Billing Setup",
  "Review & Launch",
];

function getOnboardingState(): {
  complete: boolean;
  stepsLeft: number;
  skippedSteps: number[];
} {
  const complete = localStorage.getItem("ccore_onboarding_complete") === "true";
  if (complete) {
    return { complete: true, stepsLeft: 0, skippedSteps: [] };
  }
  try {
    const raw = localStorage.getItem("ccore_onboarding_progress");
    if (raw) {
      const p = JSON.parse(raw) as {
        completedSteps?: number[];
        skippedSteps?: number[];
      };
      const completed = p.completedSteps?.length ?? 0;
      const skipped = p.skippedSteps ?? [];
      return {
        complete: false,
        stepsLeft: 10 - completed,
        skippedSteps: skipped,
      };
    }
  } catch {
    /* empty */
  }
  return { complete: false, stepsLeft: 10, skippedSteps: [] };
}

function getISOWeek(date: Date): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );
  return `${d.getFullYear()}-W${String(week).padStart(2, "0")}`;
}

function useAgentIntelligence() {
  const { user } = useAuth();
  const routerState = useRouterState();
  const route = routerState.location.pathname;

  const timeEntries = useTimeEntriesStore().data;
  const expenses = useExpensesStore().data;
  const ptoRequests = usePTOStore().data;
  const projects = useProjectsStore().data;
  const allocations = useAllocationsStore().data;
  const employees = useEmployeesStore().data;
  const scenarios = useScenariosStore().data;

  const metrics = useMemo<AgentMetrics>(() => {
    if (!user) {
      return {
        unsubmittedHoursThisWeek: 0,
        pendingPTORequests: 0,
        pendingExpenses: 0,
        overBudgetProjects: [],
        unanalyzedScenarios: 0,
        overAllocatedResources: 0,
        newEmployeesWithoutAllocations: 0,
        totalProjects: 0,
        totalEmployees: 0,
      };
    }

    const currentWeek = getISOWeek(new Date());

    const userEntries = timeEntries.filter((e) => e.userId === user.id);
    const thisWeekEntries = userEntries.filter((e) => {
      try {
        return (
          getISOWeek(new Date(e.date)) === currentWeek &&
          e.status !== "submitted" &&
          e.status !== "approved"
        );
      } catch {
        return false;
      }
    });
    const unsubmittedHoursThisWeek = thisWeekEntries.reduce(
      (sum, e) => sum + e.hours,
      0,
    );

    const pendingPTORequests = ptoRequests.filter(
      (p) => p.status === "Submitted",
    ).length;

    const pendingExpenses = expenses.filter(
      (e) => e.status === "Draft" || e.status === "Submitted",
    ).length;

    const activeProjects = projects.filter((p) => p.status === "active");
    const overBudgetProjects = activeProjects
      .filter((p) => p.budget > 0 && p.spent / p.budget >= 0.85)
      .map((p) => p.id);

    const unanalyzedScenarios = scenarios.filter(
      (s) => !s.analyzed || s.status === "Draft",
    ).length;

    const allocationMap = new Map<string, number>();
    for (const a of allocations) {
      allocationMap.set(
        a.userId,
        (allocationMap.get(a.userId) ?? 0) + a.allocatedHours,
      );
    }
    const overAllocatedResources = employees.filter((emp) => {
      const total = allocationMap.get(emp.id) ?? 0;
      const capacity = (emp.weeklyHours ?? 40) * 4;
      return total > capacity * 1.1;
    }).length;

    const assignedUserIds = new Set(allocations.map((a) => a.userId));
    const newEmployeesWithoutAllocations = employees.filter(
      (emp) => !assignedUserIds.has(emp.id),
    ).length;

    return {
      unsubmittedHoursThisWeek,
      pendingPTORequests,
      pendingExpenses,
      overBudgetProjects,
      unanalyzedScenarios,
      overAllocatedResources,
      newEmployeesWithoutAllocations,
      totalProjects: projects.length,
      totalEmployees: employees.length,
    };
  }, [
    user,
    timeEntries,
    expenses,
    ptoRequests,
    projects,
    allocations,
    employees,
    scenarios,
  ]);

  const { currentGuidance, nextActions } = useMemo(() => {
    if (!user) return { currentGuidance: null, nextActions: [] };

    const ctx: RuleContext = {
      role: user.role as UserRole,
      route,
      metrics,
      userName: user.name,
    };

    for (const rule of RULES) {
      if (rule.condition(ctx)) {
        return {
          currentGuidance: rule.guidance(ctx),
          nextActions: rule.actions(ctx),
        };
      }
    }

    // Universal fallback: screen-specific tip
    const screenCtx = SCREEN_CONTEXT_MAP[route];
    if (screenCtx?.quickTips.length) {
      return {
        currentGuidance: {
          text: screenCtx.quickTips[0],
          priority: "tip" as GuidancePriority,
          icon: "Lightbulb",
        },
        nextActions: screenCtx.primaryActions.slice(0, 3).map((action, i) => ({
          id: `fallback-action-${i}`,
          label: action,
          description: `${screenCtx.title} — ${action.toLowerCase()}`,
          href: route,
          icon: "ArrowRight",
          priority: "low" as const,
        })),
      };
    }

    return { currentGuidance: null, nextActions: [] };
  }, [user, route, metrics]);

  const screenContext = SCREEN_CONTEXT_MAP[route] ?? null;

  // Onboarding awareness
  const onboardingState = useMemo(() => getOnboardingState(), []);

  // Onboarding-first guidance: if onboarding is incomplete, inject it as highest priority
  const finalGuidance = useMemo(() => {
    if (
      !onboardingState.complete &&
      user &&
      (user.role === "admin" || user.role === "principal")
    ) {
      return {
        text: `You have ${onboardingState.stepsLeft} step${onboardingState.stepsLeft !== 1 ? "s" : ""} left in your firm setup — complete your onboarding to unlock everything`,
        priority: "urgent" as GuidancePriority,
        icon: "Sparkles",
      };
    }
    return currentGuidance;
  }, [onboardingState, user, currentGuidance]);

  const finalActions = useMemo(() => {
    if (
      !onboardingState.complete &&
      user &&
      (user.role === "admin" || user.role === "principal")
    ) {
      const items: ActionItem[] = [
        {
          id: "onboarding-resume",
          label: "Continue Firm Setup",
          description: `${onboardingState.stepsLeft} step${onboardingState.stepsLeft !== 1 ? "s" : ""} remaining — pick up where you left off`,
          icon: "Sparkles",
          priority: "high",
          badge: `${onboardingState.stepsLeft} left`,
        },
      ];
      // Add skipped steps as specific items
      for (const si of onboardingState.skippedSteps.slice(0, 3)) {
        items.push({
          id: `onboarding-step-${si}`,
          label: `Complete: ${ONBOARDING_STEP_LABELS[si] ?? `Step ${si + 1}`}`,
          description: "This step was skipped — tap to complete it now",
          icon: "CheckCircle",
          priority: "medium",
        });
      }
      return items;
    }
    // If onboarding complete but has recently skipped steps, surface them for 14 days
    if (onboardingState.complete && onboardingState.skippedSteps.length > 0) {
      const skippedActions: ActionItem[] = onboardingState.skippedSteps
        .slice(0, 2)
        .map((si) => ({
          id: `onboarding-skipped-${si}`,
          label: `Finish: ${ONBOARDING_STEP_LABELS[si] ?? `Step ${si + 1}`}`,
          description:
            "You skipped this step during setup — complete it to unlock full features",
          icon: "CheckCircle",
          priority: "medium" as const,
        }));
      return [...skippedActions, ...nextActions];
    }
    return nextActions;
  }, [onboardingState, user, nextActions]);

  return {
    currentGuidance: finalGuidance,
    nextActions: finalActions,
    screenContext,
    metrics,
    onboardingComplete: onboardingState.complete,
    onboardingStepsLeft: onboardingState.stepsLeft,
    onboardingSkipped: onboardingState.skippedSteps,
  };
}

// ── Context ───────────────────────────────────────────────────────────────────

const AgentContext = createContext<AgentContextValue | null>(null);

export function useAgent(): AgentContextValue {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error("useAgent must be used within AgentProvider");
  return ctx;
}

// ── AgentProvider ─────────────────────────────────────────────────────────────

export function AgentProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [isExpanded, setExpanded] = useState(false);
  const {
    currentGuidance,
    nextActions,
    screenContext,
    onboardingComplete,
    onboardingStepsLeft,
    onboardingSkipped,
  } = useAgentIntelligence();
  const routerState = useRouterState();

  // Close panel on route change
  const pathname = routerState.location.pathname;
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    if (pathnameRef.current !== pathname) {
      pathnameRef.current = pathname;
      setExpanded(false);
    }
  }, [pathname]);

  const triggerAction = useCallback(
    (action: ActionItem) => {
      // Onboarding-specific actions use the global reopen mechanism
      if (action.id === "onboarding-resume") {
        (
          window as Window & { __reopenOnboarding?: () => void }
        ).__reopenOnboarding?.();
        setExpanded(false);
        return;
      }
      if (action.id.startsWith("onboarding-step-")) {
        const stepIdx = Number(action.id.replace("onboarding-step-", ""));
        (
          window as Window & { __reopenOnboarding?: (s?: number) => void }
        ).__reopenOnboarding?.(stepIdx);
        setExpanded(false);
        return;
      }
      if (action.id.startsWith("onboarding-skipped-")) {
        const stepIdx = Number(action.id.replace("onboarding-skipped-", ""));
        (
          window as Window & { __reopenOnboarding?: (s?: number) => void }
        ).__reopenOnboarding?.(stepIdx);
        setExpanded(false);
        return;
      }
      if (action.href) {
        navigate({ to: action.href });
        setExpanded(false);
      }
    },
    [navigate],
  );

  const value = useMemo<AgentContextValue>(
    () => ({
      currentGuidance,
      nextActions,
      screenContext,
      isExpanded,
      setExpanded,
      triggerAction,
      onboardingComplete,
      onboardingStepsLeft,
      onboardingSkipped,
    }),
    [
      currentGuidance,
      nextActions,
      screenContext,
      isExpanded,
      triggerAction,
      onboardingComplete,
      onboardingStepsLeft,
      onboardingSkipped,
    ],
  );

  return (
    <AgentContext.Provider value={value}>{children}</AgentContext.Provider>
  );
}

// ── Priority styles ────────────────────────────────────────────────────────────

const PRIORITY_STYLES: Record<
  GuidancePriority,
  { iconClass: string; textClass: string; barAccent: string }
> = {
  urgent: {
    iconClass: "text-warning",
    textClass: "text-warning",
    barAccent: "border-l-2 border-l-warning/60",
  },
  normal: {
    iconClass: "text-primary",
    textClass: "text-foreground",
    barAccent: "border-l-2 border-l-primary/40",
  },
  tip: {
    iconClass: "text-muted-foreground",
    textClass: "text-muted-foreground",
    barAccent: "border-l-2 border-l-muted-foreground/30",
  },
};

const ACTION_PRIORITY_ICON_CLASS: Record<string, string> = {
  high: "text-destructive",
  medium: "text-warning",
  low: "text-primary",
};

const ACTION_PRIORITY_BADGE_CLASS: Record<string, string> = {
  high: "bg-destructive/10 text-destructive border-destructive/20",
  medium: "bg-primary/10 text-primary border-primary/20",
  low: "bg-muted text-muted-foreground border-border",
};

// ── ActionCard ─────────────────────────────────────────────────────────────────

function ActionCard({
  action,
  onTrigger,
}: {
  action: ActionItem;
  onTrigger: (a: ActionItem) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onTrigger(action)}
      data-ocid={`guide.action.${action.id}`}
      className="group w-full text-left rounded-lg border border-border bg-background p-3 cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-colors duration-150 flex items-start gap-3"
    >
      <span className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-md bg-muted flex items-center justify-center group-hover:bg-primary/10 transition-colors">
        <AgentIcon
          name={action.icon}
          size={14}
          className={`${ACTION_PRIORITY_ICON_CLASS[action.priority]} transition-colors`}
        />
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-foreground leading-tight">
            {action.label}
          </span>
          {action.badge && (
            <span
              className={`text-xs px-1.5 py-0.5 rounded border font-mono ${ACTION_PRIORITY_BADGE_CLASS[action.priority]}`}
            >
              {action.badge}
            </span>
          )}
        </span>
        <span className="text-xs text-muted-foreground mt-0.5 block leading-snug">
          {action.description}
        </span>
      </span>
      <ArrowRight
        size={14}
        className="mt-1 flex-shrink-0 text-muted-foreground/40 group-hover:text-primary transition-colors"
      />
    </button>
  );
}

// ── GuideBar — slim 40px strip at the bottom of the layout flex column ─────────

export function GuideBar() {
  const { currentGuidance, nextActions, isExpanded, setExpanded } = useAgent();
  const { user } = useAuth();

  if (!user || !currentGuidance) return null;

  const styles = PRIORITY_STYLES[currentGuidance.priority];
  // Truncate for mobile
  const truncatedText =
    currentGuidance.text.length > 60
      ? `${currentGuidance.text.slice(0, 57)}…`
      : currentGuidance.text;

  return (
    <button
      type="button"
      data-ocid="guide.bar"
      aria-label={isExpanded ? "Close guide panel" : "Open guide panel"}
      aria-expanded={isExpanded}
      className={`w-full flex-shrink-0 h-10 flex items-center px-4 gap-3 border-t border-border bg-card/95 backdrop-blur-sm cursor-pointer select-none ${styles.barAccent} transition-colors duration-200 hover:bg-card text-left`}
      onClick={() => setExpanded(!isExpanded)}
    >
      {/* Priority icon */}
      <AgentIcon
        name={
          currentGuidance.priority === "urgent"
            ? "AlertTriangle"
            : currentGuidance.priority === "normal"
              ? "Sparkles"
              : "Lightbulb"
        }
        size={14}
        className={`flex-shrink-0 ${styles.iconClass}`}
      />

      {/* Guidance text — animates when key changes */}
      <p
        key={currentGuidance.text}
        className={`flex-1 text-sm font-medium min-w-0 truncate animate-fade-in-up ${styles.textClass}`}
      >
        <span className="hidden sm:inline">{currentGuidance.text}</span>
        <span className="sm:hidden">{truncatedText}</span>
      </p>

      {/* Actions count badge */}
      {nextActions.length > 0 && !isExpanded && (
        <span className="hidden sm:flex items-center gap-1 text-xs text-muted-foreground border border-border rounded px-2 py-0.5 bg-background flex-shrink-0 font-mono">
          <Sparkles size={10} className="text-primary" />
          {nextActions.length}
        </span>
      )}

      {/* Guide label */}
      <span className="hidden md:inline text-xs text-muted-foreground flex-shrink-0">
        Guide
      </span>

      {/* Chevron indicator */}
      <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-md text-muted-foreground">
        {isExpanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
      </span>
    </button>
  );
}

// ── GuidePanel — fixed right-side drawer ──────────────────────────────────────

export function GuidePanel() {
  const {
    currentGuidance,
    nextActions,
    screenContext,
    isExpanded,
    setExpanded,
    triggerAction,
    onboardingComplete,
    onboardingStepsLeft,
    onboardingSkipped,
  } = useAgent();
  const { user } = useAuth();
  const panelRef = useRef<HTMLElement>(null);
  const mobileRef = useRef<HTMLElement>(null);
  const [dismissed, setDismissed] = useState(false);

  // Click outside to close — checks both desktop and mobile panels
  useEffect(() => {
    if (!isExpanded) return;
    function handleMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      const inDesktop = panelRef.current?.contains(target);
      const inMobile = mobileRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setExpanded(false);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [isExpanded, setExpanded]);

  // Escape to close
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && isExpanded) setExpanded(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isExpanded, setExpanded]);

  if (!user || !currentGuidance) return null;

  const firstName = user.name.split(" ")[0];

  return (
    <>
      {/* Mobile backdrop */}
      {isExpanded && (
        <button
          type="button"
          aria-label="Close guide panel"
          aria-hidden="true"
          tabIndex={-1}
          className="fixed inset-0 bg-black/30 z-30 md:hidden cursor-default border-0 p-0"
          onClick={() => setExpanded(false)}
        />
      )}

      {/* Desktop panel */}
      <aside
        ref={panelRef}
        data-ocid="guide.panel"
        aria-label="C-CORE Guide"
        className={[
          "fixed z-40 bg-card/98 backdrop-blur-lg border-border shadow-elevated",
          "transition-transform duration-300 ease-in-out",
          "hidden md:flex md:flex-col",
          "md:right-0 md:top-11 md:bottom-10 md:w-80 md:border-l",
          isExpanded ? "md:translate-x-0" : "md:translate-x-full",
        ].join(" ")}
      >
        <PanelContent
          firstName={firstName}
          screenContext={screenContext}
          nextActions={nextActions}
          triggerAction={triggerAction}
          setExpanded={setExpanded}
          dismissed={dismissed}
          setDismissed={setDismissed}
          onboardingComplete={onboardingComplete}
          onboardingStepsLeft={onboardingStepsLeft}
          onboardingSkipped={onboardingSkipped}
        />
      </aside>

      {/* Mobile: bottom sheet */}
      <aside
        ref={mobileRef}
        data-ocid="guide.panel.mobile"
        aria-label="C-CORE Guide"
        className={[
          "fixed z-40 bg-card/98 backdrop-blur-lg border-border shadow-elevated",
          "transition-transform duration-300 ease-in-out",
          "flex flex-col md:hidden",
          "left-0 right-0 bottom-10 max-h-[70vh] rounded-t-2xl border-t border-l border-r",
          isExpanded ? "translate-y-0" : "translate-y-full",
        ].join(" ")}
      >
        <PanelContent
          firstName={firstName}
          screenContext={screenContext}
          nextActions={nextActions}
          triggerAction={triggerAction}
          setExpanded={setExpanded}
          dismissed={dismissed}
          setDismissed={setDismissed}
          onboardingComplete={onboardingComplete}
          onboardingStepsLeft={onboardingStepsLeft}
          onboardingSkipped={onboardingSkipped}
        />
      </aside>
    </>
  );
}

// ── PanelContent — shared between desktop and mobile panels ───────────────────

function PanelContent({
  firstName,
  screenContext,
  nextActions,
  triggerAction,
  setExpanded,
  dismissed,
  setDismissed,
  onboardingComplete,
  onboardingStepsLeft,
  onboardingSkipped,
}: {
  firstName: string;
  screenContext: ScreenContext | null;
  nextActions: ActionItem[];
  triggerAction: (a: ActionItem) => void;
  setExpanded: (v: boolean) => void;
  dismissed: boolean;
  setDismissed: (v: boolean) => void;
  onboardingComplete: boolean;
  onboardingStepsLeft: number;
  onboardingSkipped: number[];
}) {
  const screenTitle = screenContext?.title ?? "C-CORE OS";
  const showOnboardingBanner = !onboardingComplete && onboardingStepsLeft > 0;

  return (
    <>
      {/* ── Sticky header ───────────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 pt-4 pb-3 border-b border-border bg-card/90">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles size={16} className="text-primary flex-shrink-0" />
            <span className="text-sm font-semibold font-display text-foreground">
              Your Guide
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 truncate max-w-[120px]">
              {screenTitle}
            </span>
          </div>
          <button
            type="button"
            data-ocid="guide.close_button"
            aria-label="Close guide panel"
            onClick={() => setExpanded(false)}
            className="flex-shrink-0 flex items-center justify-center w-7 h-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          >
            <X size={14} />
          </button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
          Hi {firstName}! Here's what matters right now.
        </p>
      </div>

      {/* ── Scrollable body ─────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto min-h-0 flex flex-col gap-5 p-4">
        {/* Onboarding setup banner */}
        {showOnboardingBanner && (
          <section className="p-3 rounded-xl border border-primary/30 bg-primary/8">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles size={13} className="text-primary flex-shrink-0" />
              <span className="text-xs font-semibold text-primary">
                Firm Setup In Progress
              </span>
              <span className="text-xs px-1.5 py-0.5 rounded font-mono bg-primary/15 text-primary border border-primary/20">
                {onboardingStepsLeft} left
              </span>
            </div>
            <p className="text-xs text-muted-foreground mb-2 leading-relaxed">
              Complete your firm setup to unlock all features and get the most
              out of C-CORE OS.
            </p>
            {onboardingSkipped.length > 0 && (
              <div className="mb-2">
                <p className="text-xs text-muted-foreground/70 mb-1">
                  Skipped steps:
                </p>
                {onboardingSkipped.slice(0, 3).map((si) => (
                  <button
                    key={si}
                    type="button"
                    onClick={() => {
                      triggerAction({
                        id: `onboarding-step-${si}`,
                        label: "",
                        description: "",
                        icon: "CheckCircle",
                        priority: "high",
                      });
                    }}
                    className="block text-xs text-primary hover:text-primary/80 transition-colors mb-0.5 text-left"
                  >
                    → {ONBOARDING_STEP_LABELS[si] ?? `Step ${si + 1}`}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                triggerAction({
                  id: "onboarding-resume",
                  label: "Continue Setup",
                  description: "",
                  icon: "Sparkles",
                  priority: "high",
                });
              }}
              data-ocid="guide.continue_setup_button"
              className="w-full py-1.5 rounded-lg bg-primary/20 hover:bg-primary/30 text-primary text-xs font-semibold transition-colors border border-primary/30 flex items-center justify-center gap-1.5"
            >
              <ArrowRight size={12} />
              Continue Firm Setup
            </button>
          </section>
        )}

        {/* Section 1: Next Actions */}
        <section>
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp size={12} className="text-muted-foreground" />
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Next Actions
            </span>
          </div>
          {nextActions.length > 0 ? (
            <div className="flex flex-col gap-2">
              {nextActions.map((action) => (
                <ActionCard
                  key={action.id}
                  action={action}
                  onTrigger={(a) => {
                    triggerAction(a);
                    setExpanded(false);
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 py-3 px-3 rounded-lg border border-border bg-background">
              <CheckCircle size={16} className="text-success flex-shrink-0" />
              <span className="text-sm text-muted-foreground">
                You're all caught up!
              </span>
            </div>
          )}
        </section>

        {/* Section 2: What can I do here? */}
        {screenContext && (
          <section>
            <div className="flex items-center gap-2 mb-3">
              <Info size={12} className="text-muted-foreground" />
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                About This Page
              </span>
            </div>
            <p className="text-sm text-foreground leading-relaxed mb-3">
              {screenContext.description}
            </p>
            {screenContext.primaryActions.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {screenContext.primaryActions.map((action) => (
                  <li
                    key={action}
                    className="flex items-start gap-2 text-sm text-muted-foreground"
                  >
                    <ChevronUp
                      size={12}
                      className="mt-1 flex-shrink-0 rotate-90 text-primary/50"
                    />
                    {action}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Section 3: Quick Tips */}
        {screenContext && screenContext.quickTips.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-3">
              <Zap size={12} className="text-muted-foreground" />
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Quick Tips
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {screenContext.quickTips.map((tip) => (
                <div key={tip} className="flex items-start gap-2">
                  <Lightbulb
                    size={12}
                    className="mt-0.5 flex-shrink-0 text-warning"
                  />
                  <span className="text-xs text-muted-foreground leading-relaxed">
                    {tip}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 py-3 border-t border-border flex items-center justify-between bg-card/70">
        <button
          type="button"
          data-ocid="guide.reset_button"
          onClick={() => setDismissed(!dismissed)}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <RotateCcw size={11} />
          Reset guidance
        </button>
        <span className="text-xs text-muted-foreground/40">C-CORE Guide</span>
      </div>
    </>
  );
}

// ── Exports ────────────────────────────────────────────────────────────────────

export { AgentContext };
