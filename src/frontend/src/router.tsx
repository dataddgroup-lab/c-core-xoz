import type { UserRole } from "@/contexts/AuthContext";
import AccountingPage from "@/pages/AccountingPage";
import AnalyticsPage from "@/pages/AnalyticsPage";
import ArchivedRecordsPage from "@/pages/ArchivedRecordsPage";
import BillingPage from "@/pages/BillingPage";
import DashboardPage from "@/pages/DashboardPage";
import ExpensesPage from "@/pages/ExpensesPage";
import FirmPlaybookPage from "@/pages/FirmPlaybookPage";
import HRPage from "@/pages/HRPage";
import HowItWorksPage from "@/pages/HowItWorksPage";
import InvitePage from "@/pages/InvitePage";
import MasterDataPage from "@/pages/MasterDataPage";
import ModulesPage from "@/pages/ModulesPage";
import PTOPage from "@/pages/PTOPage";
import PrivacyPage from "@/pages/PrivacyPage";
import ProjectsPage from "@/pages/ProjectsPage";
import ResourcePlanningPage from "@/pages/ResourcePlanningPage";
import ScenarioBuilderPage from "@/pages/ScenarioBuilderPage";
import SettingsPage from "@/pages/SettingsPage";
import TeamActivityPage from "@/pages/TeamActivityPage";
import TeamCollabPage from "@/pages/TeamCollabPage";
import TeamPage from "@/pages/TeamPage";
import TermsPage from "@/pages/TermsPage";
import TimeEntryPage from "@/pages/TimeEntryPage";
import WorkflowGuidePage from "@/pages/WorkflowGuidePage";
import CaraInsightsPage from "@/pages/admin/CaraInsightsPage";
import BQEPlannerPage from "@/pages/bqe/BQEPlannerPage";
import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from "@tanstack/react-router";

// ── Role-guard helper ──────────────────────────────────────────────────────────
// Reads the stored demo role from sessionStorage — avoids importing React hooks
// in a non-component context. Returns null when no user is logged in.
function getStoredRole(): UserRole | null {
  try {
    const raw = sessionStorage.getItem("ccore-demo-role");
    return raw as UserRole | null;
  } catch {
    return null;
  }
}

function requireRoles(allowed: UserRole[]) {
  return () => {
    const role = getStoredRole();
    if (!role || !allowed.includes(role)) {
      throw redirect({ to: "/dashboard" });
    }
  };
}

// ── Routes ────────────────────────────────────────────────────────────────────

const rootRoute = createRootRoute({
  component: Outlet,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dashboard",
  component: DashboardPage,
});

const projectsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projects",
  component: ProjectsPage,
});

const timeEntryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/time-entry",
  component: TimeEntryPage,
  beforeLoad: requireRoles(["admin", "principal", "project_manager", "staff"]),
});

const teamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/team",
  component: TeamPage,
});

const teamCollabRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/team-collab",
  component: TeamCollabPage,
  // All roles can access
});

const expensesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/expenses",
  component: ExpensesPage,
});

const ptoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/pto",
  component: PTOPage,
});

const analyticsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/analytics",
  component: AnalyticsPage,
});

const billingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/billing",
  component: BillingPage,
  // Staff sees a restricted state inside the page — no redirect needed
});

const accountingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/accounting",
  component: AccountingPage,
  // Staff sees a restricted state inside the page — no redirect needed
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
  beforeLoad: requireRoles(["admin"]),
});

const resourcesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/resources",
  component: ResourcePlanningPage,
  beforeLoad: requireRoles(["admin", "principal", "project_manager"]),
});

const scenarioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/scenario",
  component: ScenarioBuilderPage,
  beforeLoad: requireRoles(["admin", "principal", "project_manager"]),
});

const bqePlannerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/bqe-planner",
  component: BQEPlannerPage,
  beforeLoad: requireRoles(["admin", "principal", "project_manager"]),
});

// Public route — no auth required, used for invite links
const inviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invite",
  component: InvitePage,
});

const archivedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/archived",
  component: ArchivedRecordsPage,
  beforeLoad: requireRoles(["admin"]),
});

const hrRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/hr",
  component: HRPage,
  beforeLoad: requireRoles(["admin", "hr"]),
});

const teamActivityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/team-activity",
  component: TeamActivityPage,
  beforeLoad: requireRoles(["admin"]),
});

const howItWorksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/how-it-works",
  component: HowItWorksPage,
});

// Public routes — no auth required
const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/terms",
  component: TermsPage,
});

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/privacy",
  component: PrivacyPage,
});

const masterDataRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin/master-data",
  component: MasterDataPage,
  beforeLoad: requireRoles(["admin"]),
});

const modulesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin/modules",
  component: ModulesPage,
  beforeLoad: requireRoles(["admin"]),
});

const caraInsightsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin/cara-insights",
  component: CaraInsightsPage,
  beforeLoad: requireRoles(["admin"]),
});

const firmPlaybookRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/firm-playbook",
  component: FirmPlaybookPage,
  // All authenticated roles can view — Admin/Principal can edit (enforced inside page)
});

const workflowGuideRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workflow-guide",
  component: WorkflowGuidePage,
  // Accessible to all authenticated users — no role restriction
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  dashboardRoute,
  projectsRoute,
  timeEntryRoute,
  teamRoute,
  teamCollabRoute,
  expensesRoute,
  ptoRoute,
  analyticsRoute,
  billingRoute,
  accountingRoute,
  settingsRoute,
  resourcesRoute,
  scenarioRoute,
  bqePlannerRoute,
  inviteRoute,
  archivedRoute,
  hrRoute,
  teamActivityRoute,
  howItWorksRoute,
  termsRoute,
  privacyRoute,
  masterDataRoute,
  modulesRoute,
  caraInsightsRoute,
  workflowGuideRoute,
  firmPlaybookRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
