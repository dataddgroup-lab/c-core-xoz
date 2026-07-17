import { createActor } from "@/backend";
import { recordLastLogin } from "@/hooks/useCaraMemory";
import { useActor } from "@caffeineai/core-infrastructure";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export type UserRole =
  | "admin"
  | "principal"
  | "project_manager"
  | "staff"
  | "finance"
  | "hr";

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  firmId: string;
  avatar: string;
  title: string;
  department?: string;
  phone?: string;
  location?: string;
  startDate?: string;
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: "user-1",
    name: "Alexandra Reid",
    email: "alexandra.reid@meridianae.com",
    role: "admin",
    firmId: "firm-1",
    avatar: "AR",
    title: "System Administrator",
    department: "Operations",
    phone: "+1 (415) 555-0101",
    location: "San Francisco, CA",
    startDate: "2019-03-15",
  },
  {
    id: "user-p",
    name: "Jordan Ellis",
    email: "jordan.ellis@meridianae.com",
    role: "principal",
    firmId: "firm-1",
    avatar: "JE",
    title: "Principal & Owner",
    department: "Executive",
    phone: "+1 (415) 555-0102",
    location: "San Francisco, CA",
    startDate: "2012-06-01",
  },
  {
    id: "user-2",
    name: "Marcus Chen",
    email: "marcus.chen@meridianae.com",
    role: "project_manager",
    firmId: "firm-1",
    avatar: "MC",
    title: "Project Manager",
    department: "Project Delivery",
    phone: "+1 (415) 555-0103",
    location: "Oakland, CA",
    startDate: "2020-09-01",
  },
  {
    id: "user-3",
    name: "Sofia Alvarez",
    email: "sofia.alvarez@meridianae.com",
    role: "staff",
    firmId: "firm-1",
    avatar: "SA",
    title: "Senior Architect",
    department: "Design",
    phone: "+1 (415) 555-0104",
    location: "San Francisco, CA",
    startDate: "2021-02-15",
  },
  {
    id: "user-f",
    name: "Rachel Torres",
    email: "rachel.torres@meridianae.com",
    role: "finance",
    firmId: "firm-1",
    avatar: "RT",
    title: "Finance Director",
    department: "Finance",
    phone: "+1 (415) 555-0105",
    location: "San Francisco, CA",
    startDate: "2018-11-01",
  },
  {
    id: "user-h",
    name: "Devon Park",
    email: "devon.park@meridianae.com",
    role: "hr",
    firmId: "firm-1",
    avatar: "DP",
    title: "HR Manager",
    department: "Human Resources",
    phone: "+1 (415) 555-0106",
    location: "San Francisco, CA",
    startDate: "2019-07-01",
  },
];

const SESSION_KEY = "ccore-demo-role";

/** Computed permissions for the current user role */
export interface UserPermissions {
  canViewFinancials: boolean;
  canViewHR: boolean;
  canAccessSettings: boolean;
  canApproveExpenses: boolean;
  canApprovePTO: boolean;
  canManageProjects: boolean;
  canViewAllProjects: boolean;
  canManageUsers: boolean;
}

function getPermissions(role: UserRole): UserPermissions {
  const isSuperUser = role === "admin" || role === "principal";
  return {
    canViewFinancials:
      isSuperUser || role === "finance" || role === "project_manager",
    canViewHR: isSuperUser || role === "hr",
    canAccessSettings: role === "admin",
    canApproveExpenses:
      isSuperUser || role === "finance" || role === "project_manager",
    canApprovePTO: isSuperUser || role === "hr" || role === "project_manager",
    canManageProjects: isSuperUser || role === "project_manager",
    canViewAllProjects: isSuperUser || role === "finance" || role === "hr",
    canManageUsers: isSuperUser,
  };
}

interface AuthContextValue {
  user: DemoUser | null;
  isAuthenticated: boolean;
  loginAsDemo: (role: UserRole) => void;
  logout: () => void;
  updateCurrentUser: (patch: Partial<DemoUser>) => void;
  demoUsers: DemoUser[];
  permissions: UserPermissions;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ── BackendLoginRecorder ──────────────────────────────────────────────────────
// Inner component that fires actor.recordLogin when user changes.

function BackendLoginRecorder({ user }: { user: DemoUser | null }) {
  const { actor, isFetching } = useActor(createActor);

  useEffect(() => {
    if (!user || !actor || isFetching) return;
    const { id, firmId, role } = user;
    actor.recordLogin(id, firmId, role).catch(() => {
      // Non-critical — local memory still works even if canister call fails
    });
  }, [user, actor, isFetching]);

  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(() => {
    try {
      const storedRole = sessionStorage.getItem(SESSION_KEY) as UserRole | null;
      if (storedRole) {
        return DEMO_USERS.find((u) => u.role === storedRole) ?? null;
      }
    } catch {
      // sessionStorage unavailable
    }
    return null;
  });

  const loginAsDemo = useCallback((role: UserRole) => {
    const found = DEMO_USERS.find((u) => u.role === role);
    if (found) {
      try {
        sessionStorage.setItem(SESSION_KEY, role);
        recordLastLogin(found.id);
      } catch {
        // ignore
      }
      setUser(found);
    }
  }, []);

  const logout = useCallback(() => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    setUser(null);
  }, []);

  const updateCurrentUser = useCallback((patch: Partial<DemoUser>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const permissions = getPermissions(user?.role ?? "staff");

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        loginAsDemo,
        logout,
        updateCurrentUser,
        demoUsers: DEMO_USERS,
        permissions,
      }}
    >
      <BackendLoginRecorder user={user} />
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

/**
 * Convenience hook — returns true if the current user can see financial figures.
 * Staff and HR roles always see "—" instead of dollar amounts.
 */
export function useCanViewFinancials(): boolean {
  const { permissions } = useAuth();
  return permissions.canViewFinancials;
}

/**
 * Formats a monetary value according to role permissions.
 * Staff / HR see "—" instead of actual figures.
 */
export function useMaskedMoney(): (
  value: number | null | undefined,
  opts?: { prefix?: string; decimals?: number },
) => string {
  const canView = useCanViewFinancials();
  return useCallback(
    (value, opts = {}) => {
      if (!canView) return "—";
      if (value == null) return "—";
      const { prefix = "$", decimals = 0 } = opts;
      return `${prefix}${value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
    },
    [canView],
  );
}
