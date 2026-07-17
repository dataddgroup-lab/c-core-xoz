import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  ChevronUp,
  Clock,
  DollarSign,
  FileText,
  FolderKanban,
  PalmtreeIcon,
  Plus,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

// ── Role config ────────────────────────────────────────────────────────────

interface FabAction {
  label: string;
  icon: React.ReactNode;
  route: string;
  shortcutHint?: string;
}

interface RoleFabConfig {
  gradient: string;
  ringColor: string;
  primary: FabAction;
  secondary: FabAction[];
}

const ROLE_FAB: Record<UserRole, RoleFabConfig> = {
  staff: {
    gradient: "from-violet-500 to-violet-600",
    ringColor: "ring-violet-400/30",
    primary: {
      label: "Add Time Entry",
      icon: <Clock className="size-5" />,
      route: "/time-entry",
      shortcutHint: "Alt+N",
    },
    secondary: [
      {
        label: "Request PTO",
        icon: <PalmtreeIcon className="size-4" />,
        route: "/pto",
      },
      {
        label: "Submit Expense",
        icon: <DollarSign className="size-4" />,
        route: "/expenses",
      },
    ],
  },
  project_manager: {
    gradient: "from-blue-500 to-blue-600",
    ringColor: "ring-blue-400/30",
    primary: {
      label: "Create Project",
      icon: <FolderKanban className="size-5" />,
      route: "/projects",
      shortcutHint: "Alt+N",
    },
    secondary: [
      {
        label: "Add Time Entry",
        icon: <Clock className="size-4" />,
        route: "/time-entry",
      },
      {
        label: "Assign Resources",
        icon: <Users className="size-4" />,
        route: "/resources",
      },
    ],
  },
  finance: {
    gradient: "from-emerald-500 to-emerald-600",
    ringColor: "ring-emerald-400/30",
    primary: {
      label: "Create Invoice",
      icon: <FileText className="size-5" />,
      route: "/billing",
      shortcutHint: "Alt+N",
    },
    secondary: [
      {
        label: "Record Expense",
        icon: <DollarSign className="size-4" />,
        route: "/expenses",
      },
      {
        label: "View Reports",
        icon: <BarChart3 className="size-4" />,
        route: "/analytics",
      },
    ],
  },
  admin: {
    gradient: "from-emerald-600 to-emerald-700",
    ringColor: "ring-emerald-400/30",
    primary: {
      label: "Add Employee",
      icon: <UserPlus className="size-5" />,
      route: "/hr",
      shortcutHint: "Alt+N",
    },
    secondary: [
      {
        label: "New Project",
        icon: <FolderKanban className="size-4" />,
        route: "/projects",
      },
      {
        label: "View Activity",
        icon: <BarChart3 className="size-4" />,
        route: "/team-activity",
      },
    ],
  },
  principal: {
    gradient: "from-amber-500 to-orange-500",
    ringColor: "ring-amber-400/30",
    primary: {
      label: "Add Time Entry",
      icon: <Clock className="size-5" />,
      route: "/time-entry",
      shortcutHint: "Alt+N",
    },
    secondary: [
      {
        label: "View Analytics",
        icon: <BarChart3 className="size-4" />,
        route: "/analytics",
      },
      {
        label: "Run Scenario",
        icon: <Sparkles className="size-4" />,
        route: "/scenario",
      },
      {
        label: "View Projects",
        icon: <FolderKanban className="size-4" />,
        route: "/projects",
      },
    ],
  },
  hr: {
    gradient: "from-pink-500 to-rose-500",
    ringColor: "ring-pink-400/30",
    primary: {
      label: "Add Employee",
      icon: <UserPlus className="size-5" />,
      route: "/hr",
      shortcutHint: "Alt+N",
    },
    secondary: [
      {
        label: "Manage Policies",
        icon: <FileText className="size-4" />,
        route: "/hr",
      },
      {
        label: "View PTO Requests",
        icon: <PalmtreeIcon className="size-4" />,
        route: "/pto",
      },
    ],
  },
};

// Pages where the FAB should not appear
const EXCLUDED_PATHS = ["/", "/how-it-works", "/terms", "/privacy", "/login"];

// ── Component ──────────────────────────────────────────────────────────────

interface FloatingActionButtonProps {
  altNToggle?: boolean;
  onToggleConsumed?: () => void;
  /** When true (Cara AI panel is open), shift FAB left to avoid overlap with the panel input */
  caraOpen?: boolean;
}

export function FloatingActionButton({
  altNToggle,
  onToggleConsumed,
  caraOpen = false,
}: FloatingActionButtonProps) {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const routerState = useRouterState();
  const [expanded, setExpanded] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const pathname = routerState.location.pathname;

  // Hide on excluded pages
  const excluded = EXCLUDED_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  // Toggle via Alt+N signal from parent
  useEffect(() => {
    if (altNToggle) {
      setExpanded((v) => !v);
      onToggleConsumed?.();
    }
  }, [altNToggle, onToggleConsumed]);

  // Close on outside click
  useEffect(() => {
    if (!expanded) return;
    function handleClick(e: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setExpanded(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [expanded]);

  // Escape closes
  useEffect(() => {
    if (!expanded) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setExpanded(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [expanded]);

  const _handlePrimary = useCallback(() => {
    if (!user) return;
    const config = ROLE_FAB[user.role];
    navigate({
      to: config.primary.route as Parameters<typeof navigate>[0]["to"],
    });
    setExpanded(false);
  }, [user, navigate]);

  const handleSecondary = useCallback(
    (route: string) => {
      navigate({ to: route as Parameters<typeof navigate>[0]["to"] });
      setExpanded(false);
    },
    [navigate],
  );

  if (!user || excluded) return null;

  // On mobile, hide FAB when Cara AI panel is open (panel is full-width)
  if (isMobile && caraOpen) return null;

  const config = ROLE_FAB[user.role];

  return (
    <div
      ref={wrapperRef}
      className={[
        "fixed z-50 flex flex-col-reverse items-center gap-2 transition-all duration-300",
        // Mobile: bottom-[136px] = tab bar (56px) + Cara chat input area (80px gap)
        // Desktop: bottom-8
        "bottom-[136px] md:bottom-8",
        caraOpen ? "md:right-[376px] right-4" : "right-4 md:right-6",
      ].join(" ")}
      data-ocid="fab-container"
    >
      {/* Secondary actions */}
      <AnimatePresence>
        {expanded &&
          config.secondary.map((action, i) => (
            <motion.div
              key={action.label}
              initial={{ opacity: 0, scale: 0.6, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.6, y: 10 }}
              transition={{ duration: 0.18, delay: i * 0.06, ease: "easeOut" }}
              className="relative"
            >
              {/* Tooltip */}
              <AnimatePresence>
                {hoveredIdx === i && (
                  <motion.div
                    initial={{ opacity: 0, x: 4 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 4 }}
                    transition={{ duration: 0.12 }}
                    className="absolute right-full mr-3 top-1/2 -translate-y-1/2 whitespace-nowrap bg-foreground text-background text-xs font-medium px-2.5 py-1 rounded-lg shadow-lg pointer-events-none"
                  >
                    {action.label}
                  </motion.div>
                )}
              </AnimatePresence>
              <button
                type="button"
                onClick={() => handleSecondary(action.route)}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                aria-label={action.label}
                data-ocid={`fab-secondary-${i}`}
                className={`flex items-center justify-center size-10 md:size-11 rounded-full shadow-lg bg-card border border-border text-foreground hover:scale-105 active:scale-95 transition-transform ring-2 ${config.ringColor}`}
              >
                {action.icon}
              </button>
            </motion.div>
          ))}
      </AnimatePresence>

      {/* Primary FAB */}
      <div className="relative group">
        {/* Tooltip */}
        {!expanded && (
          <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 whitespace-nowrap bg-foreground text-background text-xs font-medium px-2.5 py-1 rounded-lg shadow-lg pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 hidden md:block">
            {config.primary.label}
            {config.primary.shortcutHint && (
              <span className="ml-1.5 opacity-60">
                {config.primary.shortcutHint}
              </span>
            )}
          </div>
        )}

        <motion.button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? "Close quick actions" : config.primary.label}
          aria-expanded={expanded}
          data-ocid="fab-primary"
          whileTap={{ scale: 0.9 }}
          className={`flex items-center justify-center size-12 md:size-14 rounded-full shadow-xl bg-gradient-to-br ${config.gradient} text-white ring-4 ${config.ringColor} transition-all duration-200 hover:shadow-2xl hover:scale-105`}
        >
          <AnimatePresence mode="wait">
            {expanded ? (
              <motion.span
                key="x"
                initial={{ rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: 90, opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <X className="size-5 md:size-6" />
              </motion.span>
            ) : (
              <motion.span
                key="plus"
                initial={{ rotate: 90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: -90, opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <Plus className="size-5 md:size-6" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>

      {/* Expand indicator dot */}
      {!expanded && config.secondary.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex gap-0.5 absolute -top-1.5 left-1/2 -translate-x-1/2"
        >
          {config.secondary.map((action) => (
            <span
              key={action.label}
              className="size-1 rounded-full bg-white/60"
            />
          ))}
        </motion.div>
      )}
    </div>
  );
}
