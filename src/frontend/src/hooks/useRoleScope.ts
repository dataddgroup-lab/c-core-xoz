// useRoleScope — single source of truth for role-based data scoping across the app
// principal/admin: all data · PM: their assigned projects + team members
// finance: all projects (read-only on people) · hr: all people (read-only on projects)
// staff: own only

import { type UserRole, useAuth } from "@/contexts/AuthContext";
import { useTeamContext } from "@/contexts/TeamContext";
import { useMemo } from "react";
import {
  DEMO_ALLOCATIONS,
  DEMO_PROJECTS,
  DEMO_USERS,
  type Project,
  type ResourceAllocation,
  type User,
} from "./useBackend";

export interface RoleScope {
  /** Projects the current user is allowed to see */
  scopedProjects: Project[];
  /** Users the current user is allowed to see */
  scopedUsers: User[];
  /** Allocations the current user is allowed to see */
  scopedAllocations: ResourceAllocation[];
  /** Whether a given projectId is in scope */
  isInScope: (projectId: string) => boolean;
  /** Whether a given userId is a team member visible to current user */
  isMyTeamMember: (userId: string) => boolean;
  /** Current user's own id */
  currentUserId: string;
  /** Current user's role */
  role: UserRole;
  /** Whether the current role has full financial visibility */
  canViewFinancials: boolean;
  /** Whether the current role can manage HR data */
  canViewHR: boolean;
  /** Whether the current role can access system settings */
  canAccessSettings: boolean;
  /** Function alias: returns true if current role can read financial data */
  canReadFinancials: () => boolean;
  /**
   * Format a monetary value according to role permissions.
   * Staff / HR see "—" instead of actual dollar figures.
   */
  formatMoney: (
    value: number | null | undefined,
    opts?: { prefix?: string; decimals?: number },
  ) => string;
}

/**
 * Standalone hook: returns true if the current user can view financial data.
 * Staff and HR roles are always restricted.
 */
export function useCanReadFinancials(): boolean {
  const { user } = useAuth();
  const role = user?.role as UserRole | undefined;
  return (
    role === "admin" ||
    role === "principal" ||
    role === "project_manager" ||
    role === "finance"
  );
}

function buildFormatMoney(canView: boolean) {
  return function formatMoney(
    value: number | null | undefined,
    opts: { prefix?: string; decimals?: number } = {},
  ): string {
    if (!canView) return "—";
    if (value == null) return "—";
    const { prefix = "$", decimals = 0 } = opts;
    return `${prefix}${value.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  };
}

export function useRoleScope(
  allProjects: Project[] = DEMO_PROJECTS,
  allUsers: User[] = DEMO_USERS,
  allAllocations: ResourceAllocation[] = DEMO_ALLOCATIONS,
): RoleScope {
  const { user } = useAuth();
  const teamCtx = useTeamContext();

  const role: UserRole = user?.role ?? "staff";
  const currentUserId = user?.id ?? "";

  return useMemo<RoleScope>(() => {
    /** Attach canReadFinancials fn and formatMoney to any scope object before returning */
    function withFns(
      scope: Omit<RoleScope, "canReadFinancials" | "formatMoney">,
    ): RoleScope {
      return {
        ...scope,
        canReadFinancials: () => scope.canViewFinancials,
        formatMoney: buildFormatMoney(scope.canViewFinancials),
      };
    }

    // ── Admin: full system access ─────────────────────────────────────────────
    if (role === "admin") {
      return withFns({
        scopedProjects: allProjects,
        scopedUsers: allUsers,
        scopedAllocations: allAllocations,
        isInScope: () => true,
        isMyTeamMember: () => true,
        currentUserId,
        role,
        canViewFinancials: true,
        canViewHR: true,
        canAccessSettings: true,
      });
    }

    // ── Principal: same data as admin, business focus ─────────────────────────
    if (role === "principal") {
      return withFns({
        scopedProjects: allProjects,
        scopedUsers: allUsers,
        scopedAllocations: allAllocations,
        isInScope: () => true,
        isMyTeamMember: () => true,
        currentUserId,
        role,
        canViewFinancials: true,
        canViewHR: true,
        canAccessSettings: false,
      });
    }

    // ── Finance: all projects & financials, read-only on people ──────────────
    if (role === "finance") {
      return withFns({
        scopedProjects: allProjects,
        scopedUsers: allUsers,
        scopedAllocations: allAllocations,
        isInScope: () => true,
        isMyTeamMember: () => false,
        currentUserId,
        role,
        canViewFinancials: true,
        canViewHR: false,
        canAccessSettings: false,
      });
    }

    // ── HR: all employees + PTO, read-only on projects ────────────────────────
    if (role === "hr") {
      return withFns({
        scopedProjects: allProjects,
        scopedUsers: allUsers,
        scopedAllocations: allAllocations,
        isInScope: () => true,
        isMyTeamMember: () => true,
        currentUserId,
        role,
        canViewFinancials: false,
        canViewHR: true,
        canAccessSettings: false,
      });
    }

    // ── Project Manager: own projects + team members ──────────────────────────
    if (role === "project_manager") {
      const myProjects = allProjects.filter(
        (p) => p.managerId === currentUserId,
      );
      const myProjectIds = new Set(myProjects.map((p) => p.id));

      const myTeamIds = new Set(
        teamCtx.teams
          .filter((t) => t.managerId === currentUserId)
          .map((t) => t.id),
      );
      const myGroupMemberIds = new Set<string>(
        teamCtx.groups
          .filter((g) => myTeamIds.has(g.teamId))
          .flatMap((g) => g.memberIds),
      );
      const allocatedUserIds = new Set(
        allAllocations
          .filter((a) => myProjectIds.has(a.projectId))
          .map((a) => a.userId),
      );
      const myTeamMemberIds = new Set([
        ...myGroupMemberIds,
        ...allocatedUserIds,
        currentUserId,
      ]);

      const myUsers = allUsers.filter((u) => myTeamMemberIds.has(u.id));
      const myAllocations = allAllocations.filter(
        (a) => myProjectIds.has(a.projectId) || a.userId === currentUserId,
      );

      return withFns({
        scopedProjects: myProjects,
        scopedUsers: myUsers,
        scopedAllocations: myAllocations,
        isInScope: (id: string) => myProjectIds.has(id),
        isMyTeamMember: (id: string) => myTeamMemberIds.has(id),
        currentUserId,
        role,
        canViewFinancials: false,
        canViewHR: false,
        canAccessSettings: false,
      });
    }

    // ── Staff: own projects only (via allocations) ────────────────────────────
    const myAllocations = allAllocations.filter(
      (a) => a.userId === currentUserId,
    );
    const myProjectIds = new Set(myAllocations.map((a) => a.projectId));
    const myProjects = allProjects.filter((p) => myProjectIds.has(p.id));
    const myUsers = allUsers.filter((u) => u.id === currentUserId);

    return withFns({
      scopedProjects: myProjects,
      scopedUsers: myUsers,
      scopedAllocations: myAllocations,
      isInScope: (id: string) => myProjectIds.has(id),
      isMyTeamMember: (id: string) => id === currentUserId,
      currentUserId,
      role,
      canViewFinancials: false,
      canViewHR: false,
      canAccessSettings: false,
    });
  }, [
    role,
    currentUserId,
    allProjects,
    allUsers,
    allAllocations,
    teamCtx.teams,
    teamCtx.groups,
  ]);
}
