import CaraAIPanel from "@/components/CaraAIPanel";
import CaraLoginBriefing from "@/components/CaraLoginBriefing";
import CaraOverlay from "@/components/CaraOverlay";
import CaraSkillPrompts from "@/components/CaraSkillPrompts";
import { FloatingActionButton } from "@/components/FloatingActionButton";
import { GlobalSearch } from "@/components/GlobalSearch";
import {
  GuidanceButton,
  GuidanceOverlays,
  GuidanceProvider,
} from "@/components/InAppGuidance";
import {
  AgentProvider,
  GuidePanel,
  useAgent,
} from "@/components/IntelligentGuideAgent";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";
import { NotificationBell } from "@/components/NotificationBell";
import { OnboardingFlow, SetupBanner } from "@/components/OnboardingFlow";
import RiskAnalysisBriefing from "@/components/RiskAnalysisBriefing";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";
import { useModules } from "@/contexts/ModulesContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { useBackendService } from "@/hooks/useBackendService";
import { useCaraMemory } from "@/hooks/useCaraMemory";
import { useStoreHydration } from "@/hooks/useStoreHydration";
import {
  useAllocationsStore,
  useExpensesStore,
  usePTOStore,
  useProjectsStore,
  useTimeEntriesStore,
} from "@/store/appStore";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  Archive,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  Clock,
  Database,
  FolderKanban,
  Grid3X3,
  Info,
  Keyboard,
  LayoutDashboard,
  LayoutGrid,
  Lightbulb,
  LogOut,
  Menu,
  MessageSquare,
  MoreHorizontal,
  PalmtreeIcon,
  Pencil,
  Receipt,
  Search,
  Settings,
  Sparkles,
  Users,
  Users2,
  Wallet,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  roles: UserRole[];
  badge?: string;
  group?: string;
  moduleId?: string; // if set, hide when this module is disabled
}

// ── Nav group definitions ─────────────────────────────────────────────────────
const NAV_GROUPS = [
  "WORKSPACE",
  "PEOPLE",
  "FINANCE",
  "INTELLIGENCE",
  "ADMIN",
] as const;
type NavGroup = (typeof NAV_GROUPS)[number];

const NAV_ITEMS: (NavItem & { navGroup?: NavGroup })[] = [
  // ── WORKSPACE ──────────────────────────────────────────────────────────
  {
    label: "Dashboard",
    to: "/dashboard",
    icon: <LayoutDashboard className="size-4" />,
    roles: ["admin", "principal", "project_manager", "staff", "finance", "hr"],
    navGroup: "WORKSPACE",
  },
  {
    label: "Projects",
    to: "/projects",
    icon: <FolderKanban className="size-4" />,
    roles: ["admin", "principal", "project_manager", "staff", "finance"],
    moduleId: "projects",
    navGroup: "WORKSPACE",
  },
  {
    label: "Time Entry",
    to: "/time-entry",
    icon: <Clock className="size-4" />,
    roles: ["admin", "principal", "project_manager", "staff"],
    moduleId: "time_expense",
    navGroup: "WORKSPACE",
  },
  // ── PEOPLE ────────────────────────────────────────────────────────────
  {
    label: "HR",
    to: "/hr",
    icon: <Users2 className="size-4" />,
    roles: ["admin", "hr"],
    moduleId: "hr_pto",
    navGroup: "PEOPLE",
  },
  {
    label: "Team",
    to: "/team",
    icon: <Users className="size-4" />,
    roles: ["admin", "principal", "project_manager", "hr"],
    navGroup: "PEOPLE",
  },
  {
    label: "Resources",
    to: "/resources",
    icon: <LayoutGrid className="size-4" />,
    roles: ["admin", "principal", "project_manager"],
    moduleId: "resource_planning",
    navGroup: "PEOPLE",
  },
  {
    label: "PTO",
    to: "/pto",
    icon: <PalmtreeIcon className="size-4" />,
    roles: ["admin", "principal", "project_manager", "staff", "hr"],
    moduleId: "hr_pto",
    navGroup: "PEOPLE",
  },
  {
    label: "Team Space",
    to: "/team-collab",
    icon: <MessageSquare className="size-4" />,
    roles: ["admin", "principal", "project_manager", "staff", "finance", "hr"],
    moduleId: "team_collab",
    navGroup: "PEOPLE",
  },
  // ── FINANCE ─────────────────────────────────────────────────────────
  {
    label: "Expenses",
    to: "/expenses",
    icon: <Wallet className="size-4" />,
    roles: ["admin", "principal", "project_manager", "staff", "finance"],
    moduleId: "time_expense",
    navGroup: "FINANCE",
  },
  {
    label: "Billing",
    to: "/billing",
    icon: <Receipt className="size-4" />,
    roles: ["admin", "finance"],
    moduleId: "billing",
    navGroup: "FINANCE",
  },
  {
    label: "Accounting",
    to: "/accounting",
    icon: <BookOpen className="size-4" />,
    roles: ["admin", "finance"],
    moduleId: "accounting",
    navGroup: "FINANCE",
  },
  // ── INTELLIGENCE ──────────────────────────────────────────────────────
  {
    label: "Analytics",
    to: "/analytics",
    icon: <BarChart3 className="size-4" />,
    roles: ["admin", "principal", "project_manager", "finance", "hr"],
    moduleId: "analytics",
    navGroup: "INTELLIGENCE",
  },
  {
    label: "Scenario Builder",
    to: "/scenario",
    icon: <Sparkles className="size-4" />,
    roles: ["admin", "principal", "project_manager"],
    badge: "AI",
    moduleId: "scenario_builder",
    navGroup: "INTELLIGENCE",
  },
  {
    label: "Scenario Planner",
    to: "/bqe-planner",
    icon: <Database className="size-4" />,
    roles: ["admin", "principal", "project_manager"],
    moduleId: "bqe_planner",
    navGroup: "INTELLIGENCE",
  },
  {
    label: "Firm Playbook",
    to: "/firm-playbook",
    icon: <BookOpen className="size-4" />,
    roles: ["admin", "principal", "project_manager", "staff", "finance", "hr"],
    navGroup: "INTELLIGENCE",
  },
  {
    label: "Workflow Guide",
    to: "/workflow-guide",
    icon: <Info className="size-4" />,
    roles: ["admin", "principal", "project_manager", "staff", "finance", "hr"],
    navGroup: "INTELLIGENCE",
  },
  // ── ADMIN ────────────────────────────────────────────────────────────
  {
    label: "Settings",
    to: "/settings",
    icon: <Settings className="size-4" />,
    roles: ["admin"],
    navGroup: "ADMIN",
  },
  {
    label: "Master Data",
    to: "/admin/master-data",
    icon: <Database className="size-4" />,
    roles: ["admin"],
    navGroup: "ADMIN",
  },
  {
    label: "Modules",
    to: "/admin/modules",
    icon: <Grid3X3 className="size-4" />,
    roles: ["admin"],
    navGroup: "ADMIN",
  },
  {
    label: "Cara Insights",
    to: "/admin/cara-insights",
    icon: <Lightbulb className="size-4" />,
    roles: ["admin"],
    navGroup: "ADMIN",
  },
  {
    label: "Team Activity",
    to: "/team-activity",
    icon: <Activity className="size-4" />,
    roles: ["admin"],
    navGroup: "ADMIN",
  },
  {
    label: "Archived",
    to: "/archived",
    icon: <Archive className="size-4" />,
    roles: ["admin"],
    navGroup: "ADMIN",
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrator",
  principal: "Principal / Owner",
  project_manager: "Project Manager",
  staff: "Staff",
  finance: "Finance",
  hr: "HR",
};

function NavLink({
  item,
  onNavigate,
}: {
  item: NavItem;
  onNavigate?: () => void;
}) {
  const routerState = useRouterState();
  const isActive =
    routerState.location.pathname === item.to ||
    (item.to !== "/dashboard" &&
      routerState.location.pathname.startsWith(item.to));

  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      data-ocid={`nav-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
      className={[
        "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-smooth group min-h-[48px] md:min-h-[auto]",
        isActive
          ? "bg-accent/20 text-accent-foreground"
          : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent",
      ].join(" ")}
    >
      <span
        className={
          isActive
            ? "text-accent"
            : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground/80"
        }
      >
        {item.icon}
      </span>
      <span className="flex-1">{item.label}</span>
      {item.badge && (
        <span className="text-xs px-1.5 py-0.5 rounded bg-sidebar-accent text-sidebar-foreground/50">
          {item.badge}
        </span>
      )}
      {isActive && <ChevronRight className="size-3 text-accent opacity-70" />}
    </Link>
  );
}

// ── Edit Profile Modal ──────────────────────────────────────────────────────

function EditProfileModal({
  user,
  open,
  onClose,
  onUpdateUser,
}: {
  user: NonNullable<ReturnType<typeof useAuth>["user"]>;
  open: boolean;
  onClose: () => void;
  onUpdateUser: (patch: { name: string; title: string; email: string }) => void;
}) {
  const [name, setName] = useState(user.name);
  const [title, setTitle] = useState(user.title ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const backendService = useBackendService();

  useEffect(() => {
    if (open) {
      setName(user.name);
      setTitle(user.title ?? "");
      setEmail(user.email ?? "");
      setSaveError(null);
    }
  }, [open, user]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      await backendService.updateEmployee(
        user.id,
        user.firmId,
        { name: name.trim(), jobTitle: title.trim(), email: email.trim() },
        user.role,
        user.id,
      );
      onUpdateUser({
        name: name.trim(),
        title: title.trim(),
        email: email.trim(),
      });
      setSaving(false);
      onClose();
      toast.success("Profile updated successfully.");
    } catch (err) {
      setSaving(false);
      setSaveError(
        err instanceof Error
          ? err.message
          : "Failed to save — please try again.",
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" data-ocid="modal-edit-profile">
        <DialogHeader>
          <DialogTitle className="font-display">Edit Profile</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4 py-1">
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 border border-border">
            <div className="flex items-center justify-center size-10 rounded-full bg-accent/30 shrink-0">
              <span className="text-sm font-bold text-accent">
                {user.avatar}
              </span>
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">{user.name}</p>
              <p className="text-xs text-muted-foreground">
                {ROLE_LABELS[user.role]}
              </p>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-name">Full Name</Label>
            <Input
              id="profile-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              data-ocid="input-profile-name"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-title">Job Title</Label>
            <Input
              id="profile-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Senior Architect"
              data-ocid="input-profile-title"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-email">Email</Label>
            <Input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              data-ocid="input-profile-email"
            />
          </div>
          <DialogFooter className="gap-2 pt-2">
            {saveError && (
              <p
                className="text-xs text-destructive w-full"
                data-ocid="profile.error_state"
              >
                {saveError}
              </p>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-md border border-border text-foreground hover:bg-muted/40 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-60"
              data-ocid="btn-save-profile"
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SidebarContent({
  visibleItems,
  user,
  logout,
  onNavigate,
  onEditProfile,
  onOpenSearch,
}: {
  visibleItems: (NavItem & { navGroup?: NavGroup })[];
  user: NonNullable<ReturnType<typeof useAuth>["user"]>;
  logout: () => void;
  onNavigate?: () => void;
  onEditProfile: () => void;
  onOpenSearch: () => void;
}) {
  // Collapsible section state — persisted in localStorage
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem("ccore-nav-collapsed");
      if (saved) return new Set(JSON.parse(saved) as string[]);
    } catch {
      /* ignore */
    }
    return new Set();
  });

  const toggleGroup = (group: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      try {
        localStorage.setItem("ccore-nav-collapsed", JSON.stringify([...next]));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  // Group items by navGroup
  const groupedItems = useMemo(() => {
    const groups: Record<string, (NavItem & { navGroup?: NavGroup })[]> = {};
    for (const item of visibleItems) {
      const key = item.navGroup ?? "WORKSPACE";
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    }
    return groups;
  }, [visibleItems]);

  return (
    <>
      {/* Brand */}
      <div className="flex items-center gap-3 px-4 py-4 border-b border-sidebar-border">
        <div className="flex items-center justify-center size-8 rounded-lg bg-accent shrink-0">
          <Clock className="size-4 text-accent-foreground" />
        </div>
        <div className="min-w-0">
          <span className="text-sm font-bold font-display text-sidebar-foreground tracking-tight">
            C-CORE OS
          </span>
          <p className="text-xs text-sidebar-foreground/40 truncate">
            Professional Services
          </p>
        </div>
      </div>

      {/* Search trigger */}
      <div className="px-3 pt-3 pb-1">
        <button
          type="button"
          onClick={onOpenSearch}
          data-ocid="btn-sidebar-search"
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/50 hover:text-sidebar-foreground bg-sidebar-accent/40 hover:bg-sidebar-accent transition-smooth border border-sidebar-border/50"
        >
          <Search className="size-3.5 shrink-0" />
          <span className="flex-1 text-left text-xs">Search…</span>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-mono opacity-60">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Firm badge */}
      <div className="px-3 py-2">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-sidebar-accent/50">
          <Building2 className="size-3.5 text-sidebar-foreground/40 shrink-0" />
          <span className="text-xs text-sidebar-foreground/60 truncate">
            {(() => {
              try {
                const saved = localStorage.getItem("ccore-settings-firm");
                if (saved) {
                  const parsed = JSON.parse(saved) as { name?: string };
                  if (parsed?.name) return parsed.name;
                }
              } catch {
                // ignore
              }
              return "Your Firm";
            })()}
          </span>
        </div>
      </div>

      {/* Grouped Nav */}
      <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
        {NAV_GROUPS.map((group) => {
          const items = groupedItems[group];
          if (!items || items.length === 0) return null;
          const isCollapsed = collapsedGroups.has(group);
          return (
            <div key={group}>
              <button
                type="button"
                onClick={() => toggleGroup(group)}
                data-ocid={`nav-group-${group.toLowerCase()}`}
                className="w-full flex items-center justify-between px-3 pt-3 pb-1 group"
              >
                <span className="text-[10px] font-bold uppercase tracking-widest text-sidebar-foreground/30 group-hover:text-sidebar-foreground/50 transition-colors">
                  {group}
                </span>
                <ChevronDown
                  className={`size-3 text-sidebar-foreground/25 group-hover:text-sidebar-foreground/40 transition-all duration-200 ${isCollapsed ? "-rotate-90" : ""}`}
                />
              </button>
              {!isCollapsed && (
                <div className="space-y-0.5">
                  {items.map((item) => (
                    <NavLink
                      key={item.to}
                      item={item}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <Separator className="bg-sidebar-border" />

      {/* User section */}
      <div className="p-3">
        <div className="flex items-center gap-3 p-2 rounded-lg hover:bg-sidebar-accent transition-smooth">
          <div className="flex items-center justify-center size-8 rounded-full bg-accent/30 shrink-0">
            <span className="text-xs font-bold text-accent">{user.avatar}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-sidebar-foreground truncate">
              {user.name}
            </p>
            <p className="text-xs text-sidebar-foreground/50 truncate">
              {ROLE_LABELS[user.role]}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onEditProfile}
          data-ocid="btn-edit-profile"
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-smooth mt-1 min-h-[44px]"
        >
          <Pencil className="size-4" />
          <span>Edit Profile</span>
        </button>
        <button
          type="button"
          onClick={logout}
          data-ocid="btn-logout"
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/50 hover:text-destructive hover:bg-sidebar-accent transition-smooth mt-0.5 min-h-[44px]"
        >
          <LogOut className="size-4" />
          <span>Sign out</span>
        </button>

        {/* Legal links */}
        <div className="flex items-center justify-center gap-3 mt-2 pt-2 border-t border-sidebar-border">
          <Link
            to="/terms"
            onClick={onNavigate}
            className="text-[10px] text-sidebar-foreground/30 hover:text-sidebar-foreground/60 transition-colors"
          >
            Terms
          </Link>
          <span className="text-sidebar-foreground/20 text-[10px]">·</span>
          <Link
            to="/privacy"
            onClick={onNavigate}
            className="text-[10px] text-sidebar-foreground/30 hover:text-sidebar-foreground/60 transition-colors"
          >
            Privacy
          </Link>
          <span className="text-sidebar-foreground/20 text-[10px]">·</span>
          <Link
            to="/how-it-works"
            onClick={onNavigate}
            className="text-[10px] text-sidebar-foreground/30 hover:text-sidebar-foreground/60 transition-colors"
          >
            How It Works
          </Link>
        </div>
      </div>
    </>
  );
}

// ── GuideHeaderPill — compact header button that opens the Guide panel ────────

function GuideHeaderPill() {
  const { isExpanded, setExpanded, nextActions } = useAgent();
  const hasActions = nextActions.length > 0;

  return (
    <button
      type="button"
      onClick={() => setExpanded(!isExpanded)}
      data-ocid="guide.header_button"
      aria-label={isExpanded ? "Close guide panel" : "Open guide panel"}
      aria-expanded={isExpanded}
      title="C-CORE Guide — your in-app assistant"
      className={[
        "hidden md:inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-full border transition-all duration-200 hover:scale-105 shrink-0",
        isExpanded
          ? "bg-primary/20 border-primary/40 text-primary"
          : "bg-muted/50 hover:bg-muted border-border text-muted-foreground hover:text-foreground",
      ].join(" ")}
    >
      <BookOpen className="size-3 shrink-0" />
      <span>Guide</span>
      {hasActions && !isExpanded && (
        <span className="inline-flex items-center justify-center text-[8px] font-bold bg-primary text-primary-foreground rounded-full min-w-[14px] h-3.5 px-0.5">
          {nextActions.length}
        </span>
      )}
    </button>
  );
}

// ── Mobile Bottom Guide Bar ───────────────────────────────────────────────────

/** Items shown in the More bottom sheet — role-filtered at render time */
const MORE_SHEET_ITEMS: Array<{
  label: string;
  to: string;
  icon: React.ReactNode;
  roles: UserRole[];
}> = [
  {
    label: "Expenses",
    to: "/expenses",
    icon: <Wallet className="size-5" />,
    roles: ["admin", "principal", "project_manager", "staff", "finance"],
  },
  {
    label: "PTO",
    to: "/pto",
    icon: <PalmtreeIcon className="size-5" />,
    roles: ["admin", "principal", "project_manager", "staff", "hr"],
  },
  {
    label: "HR",
    to: "/hr",
    icon: <Users2 className="size-5" />,
    roles: ["admin", "hr"],
  },
  {
    label: "Team",
    to: "/team",
    icon: <Users className="size-5" />,
    roles: ["admin", "principal", "project_manager", "hr"],
  },
  {
    label: "Analytics",
    to: "/analytics",
    icon: <BarChart3 className="size-5" />,
    roles: ["admin", "principal", "project_manager", "finance", "hr"],
  },
  {
    label: "Resources",
    to: "/resources",
    icon: <LayoutGrid className="size-5" />,
    roles: ["admin", "principal", "project_manager"],
  },
  {
    label: "Team Space",
    to: "/team-collab",
    icon: <MessageSquare className="size-5" />,
    roles: ["admin", "principal", "project_manager", "staff", "finance", "hr"],
  },
  {
    label: "Scenario",
    to: "/scenario",
    icon: <Sparkles className="size-5" />,
    roles: ["admin", "principal", "project_manager"],
  },
  {
    label: "Settings",
    to: "/settings",
    icon: <Settings className="size-5" />,
    roles: ["admin"],
  },
];

function MobileMoreSheet({
  open,
  userRole,
  onClose,
}: {
  open: boolean;
  userRole: UserRole;
  onClose: () => void;
}) {
  const routerState = useRouterState();
  const pathname = routerState.location.pathname;
  const items = MORE_SHEET_ITEMS.filter((i) => i.roles.includes(userRole));

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="more-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 md:hidden"
            style={{
              background: "rgba(0,0,0,0.55)",
              backdropFilter: "blur(4px)",
            }}
            onClick={onClose}
            aria-hidden="true"
          />
          {/* Sheet */}
          <motion.div
            key="more-sheet"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 32, stiffness: 340 }}
            className="fixed bottom-0 left-0 right-0 z-50 md:hidden rounded-t-2xl overflow-hidden"
            style={{
              background: "rgba(10, 14, 22, 0.97)",
              backdropFilter: "blur(24px)",
              borderTop: "1px solid rgba(255,255,255,0.08)",
              paddingBottom: "env(safe-area-inset-bottom)",
            }}
            data-ocid="mobile.more_sheet"
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>
            {/* Header row */}
            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-sm font-semibold text-white/70 tracking-wide uppercase text-[11px]">
                More
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                data-ocid="mobile.more_sheet.close_button"
                className="flex items-center justify-center size-8 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="size-4" />
              </button>
            </div>
            {/* Grid of items */}
            <div className="grid grid-cols-4 gap-1 px-4 pb-4">
              {items.map((item) => {
                const isActive =
                  pathname === item.to ||
                  (item.to !== "/dashboard" && pathname.startsWith(item.to));
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    data-ocid={`mobile.more.${item.label.toLowerCase()}_link`}
                    className={[
                      "flex flex-col items-center justify-center gap-1.5 rounded-xl py-3 px-1 transition-all duration-150",
                      isActive
                        ? "bg-[rgba(0,255,136,0.12)] text-[#00ff88]"
                        : "text-white/55 hover:text-white hover:bg-white/8",
                    ].join(" ")}
                  >
                    <span className={isActive ? "text-[#00ff88]" : ""}>
                      {item.icon}
                    </span>
                    <span className="text-[10px] font-medium leading-none text-center">
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function MobileGuideBar({
  userRole,
  onCaraOpen,
}: {
  userRole: UserRole;
  onCaraOpen: () => void;
}) {
  const routerState = useRouterState();
  const pathname = routerState.location.pathname;
  const [moreOpen, setMoreOpen] = useState(false);

  const primaryTabs = [
    {
      label: "Home",
      to: "/dashboard",
      icon: <LayoutDashboard className="size-[22px]" />,
      roles: [
        "admin",
        "principal",
        "project_manager",
        "staff",
        "finance",
        "hr",
      ] as UserRole[],
      ocid: "mobile-guide.home_tab",
    },
    {
      label: "Projects",
      to: "/projects",
      icon: <FolderKanban className="size-[22px]" />,
      roles: [
        "admin",
        "principal",
        "project_manager",
        "staff",
        "finance",
      ] as UserRole[],
      ocid: "mobile-guide.projects_tab",
    },
    {
      label: "Time",
      to: "/time-entry",
      icon: <Clock className="size-[22px]" />,
      roles: ["admin", "principal", "project_manager", "staff"] as UserRole[],
      ocid: "mobile-guide.time_tab",
    },
  ];

  const visibleTabs = primaryTabs.filter((t) => t.roles.includes(userRole));

  // Split: left two tabs, right one tab (flanking center CARA orb)
  const leftTabs = visibleTabs.slice(0, 2);
  const rightTabs = visibleTabs.slice(2, 3);

  return (
    <>
      <MobileMoreSheet
        open={moreOpen}
        userRole={userRole}
        onClose={() => setMoreOpen(false)}
      />
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 flex items-end justify-between px-2"
        style={{
          height: "calc(64px + env(safe-area-inset-bottom))",
          paddingBottom: "env(safe-area-inset-bottom)",
          background: "rgba(10, 14, 22, 0.95)",
          backdropFilter: "blur(20px)",
          borderTop: "1px solid rgba(255,255,255,0.07)",
        }}
        aria-label="Mobile navigation"
        data-ocid="mobile.guide_bar"
      >
        {/* Left tabs */}
        <div className="flex flex-1 items-end justify-around pb-1">
          {leftTabs.map((tab) => {
            const isActive =
              pathname === tab.to ||
              (tab.to !== "/dashboard" && pathname.startsWith(tab.to));
            return (
              <Link
                key={tab.to}
                to={tab.to}
                data-ocid={tab.ocid}
                className="flex flex-col items-center justify-center gap-1 min-w-[60px] py-2 transition-all duration-150"
              >
                <span
                  className="transition-all duration-150"
                  style={{
                    color: isActive ? "#00ff88" : "rgba(255,255,255,0.4)",
                    filter: isActive
                      ? "drop-shadow(0 0 6px #00ff8870)"
                      : "none",
                  }}
                >
                  {tab.icon}
                </span>
                <span
                  className="text-[10px] font-medium leading-none transition-all duration-150"
                  style={{
                    color: isActive ? "#00ff88" : "rgba(255,255,255,0.35)",
                  }}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* Center CARA Orb — elevated above bar, color-matched to app primary (blue/indigo hue 240) */}
        <div
          className="flex items-end justify-center"
          style={{ marginBottom: "12px" }}
        >
          <button
            type="button"
            onClick={onCaraOpen}
            data-ocid="mobile-guide.cara_orb_button"
            aria-label="Open Cara AI assistant"
            className="relative flex items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
            style={{
              width: 54,
              height: 54,
              background:
                "linear-gradient(135deg, #6366f1 0%, #3b82f6 50%, #06b6d4 100%)",
              backgroundSize: "200% 200%",
              boxShadow:
                "0 0 18px 4px rgba(99,102,241,0.5), 0 0 40px 10px rgba(59,130,246,0.2), 0 4px 16px rgba(0,0,0,0.5)",
              animation: "cara-orb-pulse 2.8s ease-in-out infinite",
            }}
          >
            {/* Inner gem facet */}
            <div
              className="absolute inset-[6px] rounded-full"
              style={{
                background:
                  "linear-gradient(145deg, rgba(255,255,255,0.35) 0%, rgba(99,102,241,0.15) 60%, rgba(59,130,246,0.25) 100%)",
                backdropFilter: "blur(2px)",
              }}
            />
            <Sparkles
              className="relative z-10"
              style={{ width: 22, height: 22, color: "rgba(255,255,255,0.95)" }}
            />
          </button>
        </div>

        {/* Right tabs + More */}
        <div className="flex flex-1 items-end justify-around pb-1">
          {rightTabs.map((tab) => {
            const isActive =
              pathname === tab.to ||
              (tab.to !== "/dashboard" && pathname.startsWith(tab.to));
            return (
              <Link
                key={tab.to}
                to={tab.to}
                data-ocid={tab.ocid}
                className="flex flex-col items-center justify-center gap-1 min-w-[60px] py-2 transition-all duration-150"
              >
                <span
                  className="transition-all duration-150"
                  style={{
                    color: isActive ? "#00ff88" : "rgba(255,255,255,0.4)",
                    filter: isActive
                      ? "drop-shadow(0 0 6px #00ff8870)"
                      : "none",
                  }}
                >
                  {tab.icon}
                </span>
                <span
                  className="text-[10px] font-medium leading-none transition-all duration-150"
                  style={{
                    color: isActive ? "#00ff88" : "rgba(255,255,255,0.35)",
                  }}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
          {/* More button */}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            data-ocid="mobile-guide.more_button"
            aria-label="More options"
            className="flex flex-col items-center justify-center gap-1 min-w-[60px] py-2 transition-all duration-150"
          >
            <MoreHorizontal
              className="size-[22px] transition-all duration-150"
              style={{ color: "rgba(255,255,255,0.4)" }}
            />
            <span
              className="text-[10px] font-medium leading-none"
              style={{ color: "rgba(255,255,255,0.35)" }}
            >
              More
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, updateCurrentUser } = useAuth();
  const { isModuleEnabled } = useModules();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [fabAltN, setFabAltN] = useState(false);

  // Cara memory hook — computes personalised login briefing
  const caraBriefing = useCaraMemory();

  // Hydrate stores from canister on app startup — runs once per session.
  // This ensures Expenses, PTO, and Employees tabs show real persisted data.
  useStoreHydration(user?.id ?? "", user?.firmId ?? "", user?.role ?? "staff");

  // Read live stores to compute proactive issue count for notification dot
  const { data: expenses } = useExpensesStore();
  const { data: timeEntries } = useTimeEntriesStore();
  const { data: ptoRequests } = usePTOStore();
  const { data: projects } = useProjectsStore();
  const { data: allocations } = useAllocationsStore();

  const proactiveCount = useMemo(() => {
    if (!user) return 0;
    let count = 0;
    const unsubmitted = timeEntries.filter(
      (e) => e.status === "draft" || e.status === "submitted",
    ).length;
    if (unsubmitted > 0) count++;
    const overBudget = projects.filter((p) => {
      const budget = p.budget ?? 0;
      return budget > 0 && budget < 500;
    }).length;
    if (overBudget > 0) count++;
    const allocByUser: Record<string, number> = {};
    for (const alloc of allocations) {
      allocByUser[alloc.userId] =
        (allocByUser[alloc.userId] ?? 0) + (alloc.weeklyCapHours ?? 0);
    }
    const overAlloc = Object.values(allocByUser).filter((h) => h > 40).length;
    if (overAlloc > 0) count++;
    if (
      expenses.filter(
        (e) => e.status === "Submitted" || e.status === "ManagerApproved",
      ).length > 0 &&
      (user.role === "admin" ||
        user.role === "finance" ||
        user.role === "project_manager")
    )
      count++;
    if (
      ptoRequests.filter((r) => r.status === "Submitted").length > 0 &&
      (user.role === "admin" ||
        user.role === "hr" ||
        user.role === "project_manager")
    )
      count++;
    return count;
  }, [user, timeEntries, projects, allocations, expenses, ptoRequests]);

  // Layout mode: 'cara-overlay' (Cara as primary UI) or 'traditional'
  // Key: ccore_interface_mode. Also migrates legacy ccore_layout_mode if present.
  type LayoutMode = "cara-overlay" | "traditional";
  const INTERFACE_MODE_KEY = "ccore_interface_mode";
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(() => {
    try {
      // Check new key first, then fall back to legacy key
      const saved = (localStorage.getItem(INTERFACE_MODE_KEY) ??
        localStorage.getItem("ccore_layout_mode")) as LayoutMode | null;
      return saved ?? "cara-overlay";
    } catch {
      return "cara-overlay";
    }
  });

  // caraMode state is kept for backward-compat with FloatingActionButton and other consumers,
  // but CaraAIPanel is no longer rendered. All Cara interactions use CaraOverlay.
  const caraMode = "simple" as const;

  const setLayoutModeAndPersist = useCallback((mode: LayoutMode) => {
    setLayoutMode(mode);
    try {
      localStorage.setItem(INTERFACE_MODE_KEY, mode);
      // Also keep legacy key in sync for older app instances
      localStorage.setItem("ccore_layout_mode", mode);
    } catch {
      /* ignore */
    }
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const openEditProfile = useCallback(() => {
    setDrawerOpen(false);
    setEditProfileOpen(true);
  }, []);
  const openSearch = useCallback(() => {
    setDrawerOpen(false);
    setSearchOpen(true);
  }, []);

  // Lock body scroll when drawer is open on mobile
  useEffect(() => {
    if (drawerOpen && isMobile) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [drawerOpen, isMobile]);

  // Close drawer when switching to desktop
  useEffect(() => {
    if (!isMobile && drawerOpen) {
      setDrawerOpen(false);
    }
  }, [isMobile, drawerOpen]);

  // Global keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const meta = e.metaKey || e.ctrlKey;

      // Cmd+K → global search
      if (meta && e.key === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }

      // Cmd+Shift+? → shortcuts panel
      if (meta && e.shiftKey && e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }

      // Alt+N → FAB toggle
      if (e.altKey && e.key === "n") {
        e.preventDefault();
        setFabAltN(true);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  // cara:open-ai-panel event — redirect to Cara overlay (CaraAIPanel is no longer used directly)
  useEffect(() => {
    function handleOpenAIPanel() {
      // Always open the CaraOverlay instead of the sidebar panel
      setLayoutModeAndPersist("cara-overlay");
    }
    window.addEventListener("cara:open-ai-panel", handleOpenAIPanel);
    return () =>
      window.removeEventListener("cara:open-ai-panel", handleOpenAIPanel);
  }, [setLayoutModeAndPersist]);

  // cara:skill-prompt event — always inject into the Cara overlay chat
  useEffect(() => {
    function handleSkillPrompt(e: Event) {
      const question = (e as CustomEvent<{ question: string }>).detail
        ?.question;
      if (!question) return;
      // Switch to overlay mode and inject the question
      setLayoutModeAndPersist("cara-overlay");
      setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent("cara:overlay-inject", { detail: { question } }),
        );
      }, 150);
    }
    window.addEventListener("cara:skill-prompt", handleSkillPrompt);
    return () =>
      window.removeEventListener("cara:skill-prompt", handleSkillPrompt);
  }, [setLayoutModeAndPersist]);

  // cara:navigate event — navigate to a route and switch to traditional view
  // Fired by CaraOverlay action chips with href values (e.g. Workflow Guide link)
  useEffect(() => {
    function handleCaraNavigate(e: Event) {
      const href = (e as CustomEvent<{ href: string }>).detail?.href;
      if (!href) return;
      // Switch to traditional view so the target page is fully visible
      setLayoutModeAndPersist("traditional");
      // Use router navigate for SPA navigation (avoids full page reload)
      navigate({ to: href as Parameters<typeof navigate>[0]["to"] }).catch(
        () => {
          // Fallback for routes not typed in router
          window.location.href = href;
        },
      );
    }
    window.addEventListener("cara:navigate", handleCaraNavigate);
    return () =>
      window.removeEventListener("cara:navigate", handleCaraNavigate);
  }, [setLayoutModeAndPersist, navigate]);

  if (!user) return null;

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (!item.roles.includes(user.role)) return false;
    if (item.moduleId && !isModuleEnabled(item.moduleId)) return false;
    return true;
  });

  return (
    <GuidanceProvider>
      <AgentProvider>
        {/* Global overlays — rendered at root level so they catch shortcuts from any page */}
        <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
        <KeyboardShortcuts
          open={shortcutsOpen}
          onClose={() => setShortcutsOpen(false)}
        />

        {/* Edit Profile Modal */}
        <EditProfileModal
          user={user}
          open={editProfileOpen}
          onClose={() => setEditProfileOpen(false)}
          onUpdateUser={(patch) => updateCurrentUser(patch)}
        />

        <div className="flex h-screen overflow-hidden bg-sidebar">
          {/* ── Desktop Sidebar (md and above) ─────────────────────────── */}
          <aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-sidebar-border bg-sidebar">
            <SidebarContent
              visibleItems={visibleItems}
              user={user}
              logout={logout}
              onNavigate={() => setLayoutModeAndPersist("traditional")}
              onEditProfile={openEditProfile}
              onOpenSearch={openSearch}
            />
          </aside>

          {/* ── Mobile Drawer Overlay ───────────────────────────────────── */}
          <AnimatePresence>
            {drawerOpen && (
              <>
                {/* Backdrop */}
                <motion.div
                  key="drawer-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
                  onClick={closeDrawer}
                  aria-hidden="true"
                />

                {/* Drawer panel */}
                <motion.aside
                  key="drawer-panel"
                  initial={{ x: "-100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "-100%" }}
                  transition={{ type: "spring", damping: 30, stiffness: 300 }}
                  className="fixed inset-y-0 left-0 z-50 flex flex-col w-[280px] max-w-[80vw] bg-sidebar border-r border-sidebar-border md:hidden mobile-nav-drawer"
                  style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
                >
                  {/* Drawer close button */}
                  <button
                    type="button"
                    onClick={closeDrawer}
                    aria-label="Close navigation"
                    className="absolute top-4 right-4 flex items-center justify-center size-9 rounded-lg bg-sidebar-accent/60 text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-smooth z-10"
                  >
                    <X className="size-4" />
                  </button>

                  <SidebarContent
                    visibleItems={visibleItems}
                    user={user}
                    logout={logout}
                    onNavigate={() => {
                      closeDrawer();
                      setLayoutModeAndPersist("traditional");
                    }}
                    onEditProfile={openEditProfile}
                    onOpenSearch={openSearch}
                  />
                </motion.aside>
              </>
            )}
          </AnimatePresence>

          {/* ── Main content area ───────────────────────────────────────── */}
          <main className="flex-1 flex flex-col overflow-hidden bg-background">
            {/* Top bar */}
            <div
              className="shrink-0 border-b border-border bg-card flex items-center px-4 gap-2"
              style={{
                height: isMobile ? "56px" : "44px",
                paddingLeft: isMobile
                  ? "max(1rem, env(safe-area-inset-left))"
                  : "1rem",
                paddingRight: isMobile
                  ? "max(1rem, env(safe-area-inset-right))"
                  : "1rem",
              }}
            >
              {/* Mobile: hamburger */}
              <button
                type="button"
                onClick={openDrawer}
                aria-label="Open navigation"
                data-ocid="btn-mobile-nav"
                className="md:hidden flex items-center justify-center size-11 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-smooth -ml-1 shrink-0"
              >
                <Menu className="size-5" />
              </button>

              {/* Mobile: brand name */}
              <div className="md:hidden flex items-center gap-2 flex-1 min-w-0">
                <div className="flex items-center justify-center size-7 rounded-md bg-accent shrink-0">
                  <Clock className="size-3.5 text-accent-foreground" />
                </div>
                <span className="text-sm font-bold font-display text-foreground tracking-tight truncate">
                  C-CORE OS
                </span>
              </div>

              {/* Desktop: search bar trigger */}
              <button
                type="button"
                onClick={openSearch}
                data-ocid="btn-topbar-search"
                className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-muted/30 hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors text-sm min-w-[200px]"
              >
                <Search className="size-3.5 shrink-0" />
                <span className="flex-1 text-left text-xs">Search…</span>
                <kbd className="inline-flex items-center gap-0.5 text-[10px] font-mono opacity-60">
                  ⌘K
                </kbd>
              </button>

              {/* Spacer on desktop */}
              <div className="hidden md:flex flex-1" />

              {/* Keyboard shortcuts hint */}
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                aria-label="Keyboard shortcuts"
                title="Keyboard shortcuts (⌘⇧?)"
                data-ocid="btn-keyboard-shortcuts-topbar"
                className="hidden md:flex items-center justify-center size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              >
                <Keyboard className="size-3.5" />
              </button>

              {/* Guide pill — opens the simple guide panel */}
              {caraMode === "simple" && <GuideHeaderPill />}

              {/* Cara AI — single button: opens overlay or focuses input if already open */}
              <button
                type="button"
                onClick={() => {
                  if (layoutMode === "cara-overlay") {
                    window.dispatchEvent(new CustomEvent("cara:overlay-focus"));
                  } else {
                    setLayoutModeAndPersist("cara-overlay");
                  }
                }}
                data-ocid="cara-ai.header_button"
                aria-label="Open Cara AI assistant"
                title="Cara AI — intelligent context-aware assistant"
                className={[
                  "hidden md:inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-full border transition-all duration-200 hover:scale-105 shrink-0",
                  layoutMode === "cara-overlay"
                    ? "bg-accent/25 border-accent/50 text-accent"
                    : "bg-accent/10 hover:bg-accent/20 border-accent/25 text-accent",
                ].join(" ")}
              >
                <span className="relative">
                  <Sparkles className="size-3" />
                  {proactiveCount > 0 && layoutMode !== "cara-overlay" && (
                    <span className="absolute -top-0.5 -right-0.5 flex size-1.5 rounded-full bg-destructive" />
                  )}
                </span>
                <span className="hidden sm:inline">
                  {layoutMode === "cara-overlay" ? "Cara ✓" : "Cara AI"}
                </span>
                {proactiveCount > 0 && layoutMode !== "cara-overlay" && (
                  <span className="hidden sm:inline-flex items-center justify-center text-[8px] font-bold bg-destructive text-destructive-foreground rounded-full min-w-[14px] h-3.5 px-0.5">
                    {proactiveCount}
                  </span>
                )}
              </button>

              {/* Help & Guidance — always visible in header */}
              <GuidanceButton />

              {/* Notification bell — always visible */}
              <NotificationBell />

              {/* Mobile: user avatar */}
              <div className="md:hidden flex items-center justify-center size-8 rounded-full bg-accent/30 shrink-0">
                <span className="text-xs font-bold text-accent">
                  {user.avatar}
                </span>
              </div>
            </div>

            <div className="flex-1 flex flex-col overflow-hidden min-h-0">
              {/* Onboarding setup continuation banner */}
              <SetupBanner />
              <div
                className="flex-1 overflow-y-auto relative"
                style={{
                  // Mobile: bottom nav height (64px) + safe area — FAB removed on mobile
                  paddingBottom: isMobile
                    ? "calc(64px + env(safe-area-inset-bottom))"
                    : "2.5rem",
                }}
              >
                {children}

                {/* Cara Overlay — shown when layoutMode is 'cara-overlay' */}
                <AnimatePresence>
                  {layoutMode === "cara-overlay" && (
                    <CaraOverlay
                      onSwitchToTraditional={() => {
                        setLayoutModeAndPersist("traditional");
                      }}
                      onOpenCara={(initialMessage?: string) => {
                        // Now the overlay handles messages inline —
                        // inject directly into overlay chat
                        if (initialMessage) {
                          window.dispatchEvent(
                            new CustomEvent("cara:overlay-inject", {
                              detail: { question: initialMessage },
                            }),
                          );
                        }
                      }}
                    />
                  )}
                </AnimatePresence>
              </div>
              {/* CaraSkillPrompts — desktop only; mobile has the bottom orb for Cara entry */}
              <div className="hidden md:block">
                <CaraSkillPrompts />
              </div>
            </div>
          </main>

          {/* Guidance overlays (tour player + guidance panel) */}
          <GuidanceOverlays />

          {/* Guide side panel — fixed right, above page content */}
          <GuidePanel />

          {/* Cara AI Panel — disabled, all Cara interactions now go through CaraOverlay */}
          {/* CaraAIPanel is kept in codebase for reference but no longer rendered */}

          {/* Mobile bottom guide bar — replaces old tab bar */}
          {isMobile && (
            <MobileGuideBar
              userRole={user.role}
              onCaraOpen={() => setLayoutModeAndPersist("cara-overlay")}
            />
          )}

          {/* Role-specific FAB — desktop only; mobile uses bottom nav orb */}
          {!isMobile && (
            <FloatingActionButton
              altNToggle={fabAltN}
              onToggleConsumed={() => setFabAltN(false)}
              caraOpen={false}
            />
          )}

          {/* Risk Analysis Briefing — shows once per user when a new analysis runs */}
          <RiskAnalysisBriefing />

          {/* Cara Login Briefing — personalised nudge on first load per session */}
          <CaraLoginBriefing briefing={caraBriefing} />

          {/* Cinematic onboarding flow — auto-shows for new firms, re-openable via Cara */}
          <OnboardingFlow />
        </div>
      </AgentProvider>
    </GuidanceProvider>
  );
}
