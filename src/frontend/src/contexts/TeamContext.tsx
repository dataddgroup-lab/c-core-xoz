/**
 * TeamContext — shared mutable state for teams, groups, invites, and allocations.
 * All pages that read allocations (TimeEntryPage, ResourcePlanningPage) should
 * consume allocations from this context so changes made on TeamPage propagate
 * automatically without a full data reload.
 *
 * Invites are persisted to localStorage and wired to the backend invite APIs.
 * When bindgen exposes the new invite methods, swap the service calls below.
 */

import {
  DEMO_ALLOCATIONS,
  DEMO_TIME_ENTRIES,
  type ResourceAllocation,
} from "@/hooks/useBackend";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

// ─── Domain Models ────────────────────────────────────────────────────────────

export interface TeamModel {
  id: string;
  name: string;
  description: string;
  managerId: string;
  projectIds: string[];
  groupIds: string[];
  color: string; // dot color class
}

export interface GroupModel {
  id: string;
  teamId: string;
  name: string;
  description: string;
  memberIds: string[];
}

export type InviteStatus = "Pending" | "Accepted" | "Expired";

export interface PendingInvite {
  id: string;
  name: string;
  email: string;
  role: "admin" | "project_manager" | "staff";
  teamId?: string;
  groupId?: string;
  sentAt: string; // ISO 8601
  expiresAt: string; // ISO 8601 — sentAt + 72 hours
  status: InviteStatus;
  invitedBy: string;
  token: string;
}

// ─── Demo seed data ───────────────────────────────────────────────────────────

const SEED_TEAMS: TeamModel[] = [
  {
    id: "team-1",
    name: "Research & Development",
    description:
      "Core R&D activities and technical delivery across active projects",
    managerId: "user-2",
    projectIds: ["proj-1", "proj-3"],
    groupIds: ["grp-1", "grp-2"],
    color: "bg-accent",
  },
  {
    id: "team-2",
    name: "Strategy & Client Services",
    description: "Client advisory, proposals, and strategic delivery",
    managerId: "user-1",
    projectIds: ["proj-1", "proj-2", "proj-4"],
    groupIds: ["grp-3", "grp-4"],
    color: "bg-primary",
  },
];

const SEED_GROUPS: GroupModel[] = [
  {
    id: "grp-1",
    teamId: "team-1",
    name: "Technical Analysis",
    description: "Analytical work, research, and technical documentation",
    memberIds: ["user-5", "user-2"],
  },
  {
    id: "grp-2",
    teamId: "team-1",
    name: "Delivery & Implementation",
    description: "Project execution, deliverables, and quality assurance",
    memberIds: ["user-6"],
  },
  {
    id: "grp-3",
    teamId: "team-2",
    name: "Client Advisory",
    description: "Client-facing engagements and strategic recommendations",
    memberIds: ["user-3", "user-4"],
  },
  {
    id: "grp-4",
    teamId: "team-2",
    name: "Project Leadership",
    description: "Principal oversight and client liaison",
    memberIds: ["user-1", "user-2"],
  },
];

// ─── Token / time helpers ─────────────────────────────────────────────────────

function makeToken(): string {
  const arr = new Uint8Array(18);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

function addHours(isoDate: string, hours: number): string {
  return new Date(new Date(isoDate).getTime() + hours * 3600000).toISOString();
}

// ─── localStorage persistence ─────────────────────────────────────────────────

const STORAGE_KEY = "ccore_invites_v2";

function loadInvites(): PendingInvite[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildSeedInvites();
    return JSON.parse(raw) as PendingInvite[];
  } catch {
    return buildSeedInvites();
  }
}

function saveInvites(invites: PendingInvite[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(invites));
  } catch {
    // storage quota — silent fail
  }
}

function buildSeedInvites(): PendingInvite[] {
  const inv1SentAt = new Date(Date.now() - 3600000).toISOString();
  const inv2SentAt = new Date(Date.now() - 86400000 * 2).toISOString();
  const inv3SentAt = new Date(Date.now() - 86400000 * 5).toISOString();
  return [
    {
      id: "inv-1",
      name: "Carlos Mendez",
      email: "carlos.mendez@externalaec.com",
      role: "staff",
      teamId: "team-1",
      groupId: "grp-1",
      sentAt: inv1SentAt,
      expiresAt: addHours(inv1SentAt, 72),
      status: "Pending",
      invitedBy: "Alexandra Reid",
      token: "carlos-token-abc123",
    },
    {
      id: "inv-2",
      name: "Priya Sharma",
      email: "priya.sharma@meridianae.com",
      role: "project_manager",
      teamId: "team-2",
      groupId: "grp-4",
      sentAt: inv2SentAt,
      expiresAt: addHours(inv2SentAt, 72),
      status: "Accepted",
      invitedBy: "Marcus Chen",
      token: "priya-token-def456",
    },
    {
      id: "inv-3",
      name: "Tom Wilson",
      email: "tom.wilson@buildpartners.com",
      role: "staff",
      teamId: "team-1",
      groupId: "grp-2",
      sentAt: inv3SentAt,
      expiresAt: addHours(inv3SentAt, 72),
      status: "Expired",
      invitedBy: "Alexandra Reid",
      token: "tom-token-ghi789",
    },
  ];
}

// ─── Invite service — matches backend API shape ───────────────────────────────
// These functions wrap localStorage persistence. When the backend bindgen
// exposes createInvite / resendInvite / cancelInvite / getInviteByToken /
// acceptInvite / listPendingInvites, replace the bodies with actor calls.

export const inviteService = {
  /** Create a new invite and persist it. Returns the created invite. */
  createInvite(params: {
    name: string;
    email: string;
    role: PendingInvite["role"];
    teamId?: string;
    groupId?: string;
    firmId: string;
    invitedBy: string;
  }): PendingInvite {
    const existing = loadInvites();
    const duplicate = existing.find(
      (inv) => inv.email === params.email && inv.status === "Pending",
    );
    if (duplicate) {
      throw new Error(
        `An active invite already exists for ${params.email}. Use resend instead.`,
      );
    }
    const sentAt = new Date().toISOString();
    const invite: PendingInvite = {
      id: `inv-${Date.now()}`,
      name: params.name,
      email: params.email,
      role: params.role,
      teamId: params.teamId,
      groupId: params.groupId,
      sentAt,
      expiresAt: addHours(sentAt, 72),
      status: "Pending",
      invitedBy: params.invitedBy,
      token: makeToken(),
    };
    saveInvites([...existing, invite]);
    return invite;
  },

  /** Refresh an existing invite with a new token and 72-hour window. */
  resendInvite(inviteId: string): void {
    const invites = loadInvites();
    const updated = invites.map((inv) => {
      if (inv.id !== inviteId) return inv;
      const sentAt = new Date().toISOString();
      return {
        ...inv,
        sentAt,
        expiresAt: addHours(sentAt, 72),
        status: "Pending" as InviteStatus,
        token: makeToken(),
      };
    });
    saveInvites(updated);
  },

  /** Remove an invite by id. */
  cancelInvite(inviteId: string): void {
    saveInvites(loadInvites().filter((inv) => inv.id !== inviteId));
  },

  /** Look up an invite by token. Returns null if not found. */
  getInviteByToken(token: string): PendingInvite | null {
    return loadInvites().find((inv) => inv.token === token) ?? null;
  },

  /** Mark an invite as Accepted. Returns error string if invalid. */
  acceptInvite(
    token: string,
    _firstName: string,
    _lastName: string,
  ): { ok: true } | { err: string } {
    const invites = loadInvites();
    const invite = invites.find((inv) => inv.token === token);
    if (!invite) return { err: "Invite not found." };
    if (invite.status === "Accepted") return { err: "Invite already used." };
    const now = Date.now();
    if (new Date(invite.expiresAt).getTime() < now) {
      return { err: "Invite has expired." };
    }
    saveInvites(
      invites.map((inv) =>
        inv.token === token ? { ...inv, status: "Accepted" } : inv,
      ),
    );
    return { ok: true };
  },

  /** Return all invites for a firm. */
  listPendingInvites(_firmId: string): PendingInvite[] {
    return loadInvites();
  },
};

// ─── Auto-mark expired invites ────────────────────────────────────────────────

function applyExpiry(invites: PendingInvite[]): PendingInvite[] {
  const now = Date.now();
  return invites.map((inv) => {
    if (inv.status === "Pending" && new Date(inv.expiresAt).getTime() < now) {
      return { ...inv, status: "Expired" as InviteStatus };
    }
    return inv;
  });
}

// ─── Context interface ────────────────────────────────────────────────────────

interface TeamContextValue {
  // State
  teams: TeamModel[];
  groups: GroupModel[];
  pendingInvites: PendingInvite[];
  allocations: ResourceAllocation[];

  // Team operations
  addTeam: (team: Omit<TeamModel, "id">) => TeamModel;
  updateTeam: (id: string, patch: Partial<TeamModel>) => void;

  // Group operations
  addGroup: (group: Omit<GroupModel, "id">) => GroupModel;
  updateGroup: (id: string, patch: Partial<GroupModel>) => void;
  addMemberToGroup: (groupId: string, userId: string) => void;
  removeMemberFromGroup: (groupId: string, userId: string) => void;

  // Invite operations — synchronous interface preserved so TeamPage doesn't need changes
  sendInvite: (params: {
    name: string;
    email: string;
    role: PendingInvite["role"];
    teamId?: string;
    groupId?: string;
    invitedBy: string;
  }) => PendingInvite;
  resendInvite: (id: string) => void;
  cancelInvite: (id: string) => void;
  /** @deprecated Use InvitePage which calls inviteService.acceptInvite directly */
  acceptInvite: (token: string) => PendingInvite | null;
  /** Reload invites from storage (call after acceptInvite on InvitePage) */
  refreshInvites: () => void;

  // Allocation operations
  upsertAllocation: (
    projectId: string,
    userId: string,
    allocatedHours: number,
    weeklyCapHours: number,
  ) => void;
  removeAllocation: (projectId: string, userId: string) => void;
  getAllocationsForProject: (projectId: string) => ResourceAllocation[];
  getAllocationsForUser: (userId: string) => ResourceAllocation[];
  /** R4: Called after time entries are saved — recomputes loggedHours on allocations */
  updateAllocationLoggedHours: (
    userId: string,
    projectId: string,
    loggedHours: number,
  ) => void;
  /** R5: Called after PTO approval — records approved PTO days so availability calcs use live data */
  updateUserAvailability: (
    userId: string,
    approvedBusinessDays: number,
  ) => void;
  /** R5: Map of userId → extra PTO business days approved since app load */
  ptoAdjustments: Record<string, number>;
}

// ─── Context + Provider ───────────────────────────────────────────────────────

const TeamContext = createContext<TeamContextValue | null>(null);

export function TeamProvider({ children }: { children: React.ReactNode }) {
  const [teams, setTeams] = useState<TeamModel[]>(SEED_TEAMS);
  const [groups, setGroups] = useState<GroupModel[]>(SEED_GROUPS);
  // Load invites from localStorage on mount (populated from backend invite service)
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>(() =>
    applyExpiry(inviteService.listPendingInvites("firm-001")),
  );

  // Seed allocations with computed loggedHours from DEMO_TIME_ENTRIES
  const [allocations, setAllocations] = useState<ResourceAllocation[]>(() => {
    return DEMO_ALLOCATIONS.map((a) => {
      const logged = DEMO_TIME_ENTRIES.filter(
        (e) => e.userId === a.userId && e.projectId === a.projectId,
      ).reduce((s, e) => s + e.hours, 0);
      return { ...a, loggedHours: logged };
    });
  });

  // R5: PTO adjustments
  const [ptoAdjustments, setPtoAdjustments] = useState<Record<string, number>>(
    {},
  );

  // Keep a ref to track if we need to save after changes
  const needsSave = useRef(false);

  // Persist invites whenever they change (but only after initial load)
  useEffect(() => {
    if (needsSave.current) {
      saveInvites(pendingInvites);
    } else {
      needsSave.current = true;
    }
  }, [pendingInvites]);

  // Computed invites with expiry applied
  const computedInvites = applyExpiry(pendingInvites);

  const refreshInvites = useCallback(() => {
    setPendingInvites(
      applyExpiry(inviteService.listPendingInvites("firm-001")),
    );
  }, []);

  // ── Teams ──────────────────────────────────────────────────────────────────

  const addTeam = useCallback((team: Omit<TeamModel, "id">): TeamModel => {
    const newTeam: TeamModel = { ...team, id: `team-${Date.now()}` };
    setTeams((prev) => [...prev, newTeam]);
    return newTeam;
  }, []);

  const updateTeam = useCallback((id: string, patch: Partial<TeamModel>) => {
    setTeams((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  // ── Groups ─────────────────────────────────────────────────────────────────

  const addGroup = useCallback((group: Omit<GroupModel, "id">): GroupModel => {
    const newGroup: GroupModel = { ...group, id: `grp-${Date.now()}` };
    setGroups((prev) => [...prev, newGroup]);
    setTeams((prev) =>
      prev.map((t) =>
        t.id === group.teamId
          ? { ...t, groupIds: [...t.groupIds, newGroup.id] }
          : t,
      ),
    );
    return newGroup;
  }, []);

  const updateGroup = useCallback((id: string, patch: Partial<GroupModel>) => {
    setGroups((prev) =>
      prev.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    );
  }, []);

  const addMemberToGroup = useCallback((groupId: string, userId: string) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId && !g.memberIds.includes(userId)
          ? { ...g, memberIds: [...g.memberIds, userId] }
          : g,
      ),
    );
  }, []);

  const removeMemberFromGroup = useCallback(
    (groupId: string, userId: string) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, memberIds: g.memberIds.filter((id) => id !== userId) }
            : g,
        ),
      );
    },
    [],
  );

  // ── Invites — backed by inviteService (localStorage + future backend) ──────

  const sendInvite = useCallback(
    (params: {
      name: string;
      email: string;
      role: PendingInvite["role"];
      teamId?: string;
      groupId?: string;
      invitedBy: string;
    }): PendingInvite => {
      // inviteService.createInvite throws on duplicate — caller should handle via try/catch
      const invite = inviteService.createInvite({
        ...params,
        firmId: "firm-001",
      });
      // Sync React state from storage so UI updates immediately
      setPendingInvites(
        applyExpiry(inviteService.listPendingInvites("firm-001")),
      );
      return invite;
    },
    [],
  );

  const resendInvite = useCallback((id: string) => {
    inviteService.resendInvite(id);
    setPendingInvites(
      applyExpiry(inviteService.listPendingInvites("firm-001")),
    );
  }, []);

  const cancelInvite = useCallback((id: string) => {
    inviteService.cancelInvite(id);
    setPendingInvites(
      applyExpiry(inviteService.listPendingInvites("firm-001")),
    );
  }, []);

  const acceptInvite = useCallback((token: string): PendingInvite | null => {
    const result = inviteService.acceptInvite(token, "", "");
    if ("err" in result) return null;
    const accepted = inviteService.getInviteByToken(token);
    setPendingInvites(
      applyExpiry(inviteService.listPendingInvites("firm-001")),
    );
    return accepted ?? null;
  }, []);

  // ── Allocations ────────────────────────────────────────────────────────────

  const upsertAllocation = useCallback(
    (
      projectId: string,
      userId: string,
      allocatedHours: number,
      weeklyCapHours: number,
    ) => {
      setAllocations((prev) => {
        const existing = prev.find(
          (a) => a.projectId === projectId && a.userId === userId,
        );
        if (existing) {
          return prev.map((a) =>
            a.projectId === projectId && a.userId === userId
              ? { ...a, allocatedHours, weeklyCapHours, updatedAt: Date.now() }
              : a,
          );
        }
        const newAlloc: ResourceAllocation = {
          id: `alloc-${Date.now()}`,
          firmId: "firm-1",
          projectId,
          userId,
          allocatedHours,
          weeklyCapHours,
          role: "Team Member",
          notes: "",
          startDate: Date.now(),
          createdBy: "user-1",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        return [...prev, newAlloc];
      });
    },
    [],
  );

  const removeAllocation = useCallback((projectId: string, userId: string) => {
    setAllocations((prev) =>
      prev.filter((a) => !(a.projectId === projectId && a.userId === userId)),
    );
  }, []);

  const getAllocationsForProject = useCallback(
    (projectId: string) => allocations.filter((a) => a.projectId === projectId),
    [allocations],
  );

  const getAllocationsForUser = useCallback(
    (userId: string) => allocations.filter((a) => a.userId === userId),
    [allocations],
  );

  // ── R4: Update logged hours after time entry save ─────────────────────────

  const updateAllocationLoggedHours = useCallback(
    (userId: string, projectId: string, loggedHours: number) => {
      setAllocations((prev) =>
        prev.map((a) =>
          a.userId === userId && a.projectId === projectId
            ? { ...a, loggedHours, updatedAt: Date.now() }
            : a,
        ),
      );
    },
    [],
  );

  // ── R5: Record PTO approval → reduces availability ────────────────────────

  const updateUserAvailability = useCallback(
    (userId: string, approvedBusinessDays: number) => {
      setPtoAdjustments((prev) => ({
        ...prev,
        [userId]: (prev[userId] ?? 0) + approvedBusinessDays,
      }));
    },
    [],
  );

  const value = useMemo<TeamContextValue>(
    () => ({
      teams,
      groups,
      pendingInvites: computedInvites,
      allocations,
      ptoAdjustments,
      addTeam,
      updateTeam,
      addGroup,
      updateGroup,
      addMemberToGroup,
      removeMemberFromGroup,
      sendInvite,
      resendInvite,
      cancelInvite,
      acceptInvite,
      refreshInvites,
      upsertAllocation,
      removeAllocation,
      getAllocationsForProject,
      getAllocationsForUser,
      updateAllocationLoggedHours,
      updateUserAvailability,
    }),
    [
      teams,
      groups,
      computedInvites,
      allocations,
      ptoAdjustments,
      addTeam,
      updateTeam,
      addGroup,
      updateGroup,
      addMemberToGroup,
      removeMemberFromGroup,
      sendInvite,
      resendInvite,
      cancelInvite,
      acceptInvite,
      refreshInvites,
      upsertAllocation,
      removeAllocation,
      getAllocationsForProject,
      getAllocationsForUser,
      updateAllocationLoggedHours,
      updateUserAvailability,
    ],
  );

  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>;
}

export function useTeamContext(): TeamContextValue {
  const ctx = useContext(TeamContext);
  if (!ctx) throw new Error("useTeamContext must be used within TeamProvider");
  return ctx;
}
