import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

// ── Module definitions ──────────────────────────────────────────────────────

export interface ModuleDefinition {
  id: string;
  name: string;
  description: string;
  alwaysOn: boolean;
  requires: string[]; // module IDs that must be enabled
  dependents?: string[]; // populated dynamically
  navKeys: string[]; // nav item route paths affected
}

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    id: "core",
    name: "Core",
    description:
      "Employees, teams, and roles — the foundation everything else depends on.",
    alwaysOn: true,
    requires: [],
    navKeys: ["/dashboard", "/team"],
  },
  {
    id: "time_expense",
    name: "Time & Expense",
    description:
      "Log billable hours and submit expense reports against projects.",
    alwaysOn: false,
    requires: ["core"],
    navKeys: ["/time-entry", "/expenses"],
  },
  {
    id: "hr_pto",
    name: "HR & PTO",
    description:
      "Manage employee records, PTO requests, approvals, and leave balances.",
    alwaysOn: false,
    requires: ["core"],
    navKeys: ["/pto", "/hr"],
  },
  {
    id: "projects",
    name: "Projects",
    description:
      "Create and manage client projects, phases, tasks, and budgets.",
    alwaysOn: false,
    requires: ["core", "time_expense"],
    navKeys: ["/projects"],
  },
  {
    id: "resource_planning",
    name: "Resource Planning",
    description:
      "Allocate staff across projects, track utilization, and prevent over-booking.",
    alwaysOn: false,
    requires: ["core", "projects"],
    navKeys: ["/resources"],
  },
  {
    id: "scenario_builder",
    name: "Scenario Builder",
    description:
      "Model staffing scenarios and run predictive analysis to make better hiring and planning decisions.",
    alwaysOn: false,
    requires: ["core", "projects", "resource_planning"],
    navKeys: ["/scenario"],
  },
  {
    id: "bqe_planner",
    name: "Scenario Planner",
    description:
      "Import external data and run isolated what-if resource planning scenarios in a separate sandbox.",
    alwaysOn: false,
    requires: ["core", "projects", "resource_planning"],
    navKeys: ["/bqe-planner"],
  },
  {
    id: "billing",
    name: "Billing & Invoicing",
    description:
      "Generate client invoices, manage contracts, and track payment status.",
    alwaysOn: false,
    requires: ["core", "projects", "time_expense"],
    navKeys: ["/billing"],
  },
  {
    id: "accounting",
    name: "Accounting",
    description:
      "Full P&L, cash flow, accounts receivable/payable, and WIP tracking.",
    alwaysOn: false,
    requires: ["billing"],
    navKeys: ["/accounting"],
  },
  {
    id: "analytics",
    name: "Analytics & Reporting",
    description:
      "Firm-wide dashboards, financial reports, and performance insights across all modules.",
    alwaysOn: false,
    requires: [], // requires at least one of projects/time_expense/billing — validated at runtime
    navKeys: ["/analytics"],
  },
  {
    id: "team_collab",
    name: "Team Collaboration",
    description:
      "Channels, threaded discussions, shared files, and team lists — your firm's digital hub.",
    alwaysOn: false,
    requires: ["core"],
    navKeys: ["/team-collab"],
  },
];

const ALL_IDS = MODULE_DEFINITIONS.map((m) => m.id);
const STORAGE_KEY = "ccore-enabled-modules";

// ── Analytics special dependency check ──────────────────────────────────────
function analyticsRequiresOk(enabled: Set<string>): boolean {
  return (
    enabled.has("projects") ||
    enabled.has("time_expense") ||
    enabled.has("billing")
  );
}

// ── Context shape ─────────────────────────────────────────────────────────

interface ModulesContextValue {
  enabledModules: Set<string>;
  toggleModule: (moduleId: string) => void;
  isModuleEnabled: (moduleId: string) => boolean;
  getDependencyChain: (moduleId: string) => string[]; // modules that would be disabled
  getRequirements: (moduleId: string) => string[]; // modules that must be on first
}

const ModulesContext = createContext<ModulesContextValue | null>(null);

// ── Helper: get all modules that depend (directly or transitively) on a given module ──

function getAllDependents(moduleId: string): string[] {
  const result = new Set<string>();
  function collect(id: string) {
    for (const m of MODULE_DEFINITIONS) {
      if (m.requires.includes(id) && !result.has(m.id)) {
        result.add(m.id);
        collect(m.id);
      }
    }
    // Analytics special case
    if (
      (id === "projects" || id === "time_expense" || id === "billing") &&
      !result.has("analytics")
    ) {
      // Only add analytics as dependent if it would lose all its sources
      result.add("analytics");
    }
  }
  collect(moduleId);
  return Array.from(result).filter((id) => id !== moduleId);
}

// ── Provider ──────────────────────────────────────────────────────────────

export function ModulesProvider({ children }: { children: ReactNode }) {
  const [enabledModules, setEnabledModules] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const arr = JSON.parse(stored) as string[];
        return new Set(arr.filter((id) => ALL_IDS.includes(id)));
      }
    } catch {
      // ignore
    }
    // Default: all modules enabled
    return new Set(ALL_IDS);
  });

  // Persist on change
  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(Array.from(enabledModules)),
    );
  }, [enabledModules]);

  const isModuleEnabled = useCallback(
    (moduleId: string) => {
      const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
      if (def?.alwaysOn) return true;
      return enabledModules.has(moduleId);
    },
    [enabledModules],
  );

  const getDependencyChain = useCallback(
    (moduleId: string): string[] => {
      const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
      if (!def || def.alwaysOn) return [];
      const dependents = getAllDependents(moduleId);
      // Only return ones that are currently enabled
      return dependents.filter((id) => enabledModules.has(id));
    },
    [enabledModules],
  );

  const getRequirements = useCallback(
    (moduleId: string): string[] => {
      const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
      if (!def) return [];
      if (moduleId === "analytics") {
        // Special: needs at least one of projects/time_expense/billing
        const sources = ["projects", "time_expense", "billing"];
        return sources.filter((id) => !enabledModules.has(id));
      }
      return def.requires.filter((id) => !enabledModules.has(id));
    },
    [enabledModules],
  );

  const toggleModule = useCallback((moduleId: string) => {
    const def = MODULE_DEFINITIONS.find((m) => m.id === moduleId);
    if (!def || def.alwaysOn) return;

    setEnabledModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) {
        // Disabling — cascade disable all dependents
        next.delete(moduleId);
        const dependents = getAllDependents(moduleId);
        for (const d of dependents) next.delete(d);
      } else {
        // Enabling — only allow if requirements are met
        if (moduleId === "analytics") {
          if (!analyticsRequiresOk(prev)) return prev; // blocked
        } else {
          for (const req of def.requires) {
            if (!next.has(req)) return prev; // blocked
          }
        }
        next.add(moduleId);
      }
      return next;
    });
  }, []);

  return (
    <ModulesContext.Provider
      value={{
        enabledModules,
        toggleModule,
        isModuleEnabled,
        getDependencyChain,
        getRequirements,
      }}
    >
      {children}
    </ModulesContext.Provider>
  );
}

export function useModules(): ModulesContextValue {
  const ctx = useContext(ModulesContext);
  if (!ctx) throw new Error("useModules must be used inside ModulesProvider");
  return ctx;
}
