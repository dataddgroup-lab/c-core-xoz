/**
 * Centralized app store — persists all mutable records to localStorage.
 * Each store is initialized with DEMO_* data on first load (if key is empty).
 */

import type { OnboardingAssignment, OnboardingTemplate } from "@/backend";
import type { BriefingData } from "@/components/ScenarioBriefingModal";
import {
  DEMO_ALLOCATIONS,
  DEMO_PROJECTS,
  DEMO_TIME_ENTRIES,
  DEMO_USERS,
} from "@/hooks/useBackend";
import type {
  Expense,
  PTORequest,
  Project,
  ResourceAllocation,
  TimeEntry,
  User,
} from "@/hooks/useBackend";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import type {
  CollabChannel,
  CollabChecklist,
  CollabDecision,
  CollabFile,
  CollabMessage,
  CollabNote,
  CollabPinnedItem,
  CollabTask,
} from "@/pages/TeamCollabPage";
import type { Scenario } from "@/pages/scenario/types";
import { useCallback } from "react";

// ── Storage keys ──────────────────────────────────────────────────────────────

export const STORE_KEYS = {
  expenses: "ccore_expenses",
  timeEntries: "ccore_time_entries",
  ptoRequests: "ccore_pto_requests",
  projects: "ccore_projects",
  allocations: "ccore_allocations",
  employees: "ccore_employees",
  scenarios: "ccore_scenarios",
  notifications: "ccore_notifications",
  onboardingTemplates: "ccore_onboarding_templates",
  onboardingAssignments: "ccore_onboarding_assignments",
} as const;

// ── Notification type ─────────────────────────────────────────────────────────

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  read: boolean;
  createdAt: number;
  link?: string;
}

// ── Store factory ──────────────────────────────────────────────────────────────

function makeStore<T extends { id: string }>(
  key: string,
  seed: T[],
): () => {
  data: T[];
  addItem: (item: T) => void;
  updateItem: (id: string, patch: Partial<T>) => void;
  archiveItem: (id: string) => void;
  removeItem: (id: string) => void;
  setAll: (items: T[]) => void;
  reset: () => void;
} {
  return function useStore() {
    const seedData = (() => {
      try {
        const stored = window.localStorage.getItem(key);
        if (stored === null) return seed;
        return JSON.parse(stored) as T[];
      } catch {
        return seed;
      }
    })();

    const [data, setData] = useLocalStorage<T[]>(key, seedData);

    const addItem = useCallback(
      (item: T) => setData((prev) => [item, ...prev]),
      [setData],
    );
    const updateItem = useCallback(
      (id: string, patch: Partial<T>) =>
        setData((prev) =>
          prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        ),
      [setData],
    );
    // Archive: sets archived:true, preserves the record permanently
    const archiveItem = useCallback(
      (id: string) =>
        setData((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, archived: true } : item,
          ),
        ),
      [setData],
    );
    // removeItem still exists for legacy compatibility — prefer archiveItem for user data
    const removeItem = useCallback(
      (id: string) => setData((prev) => prev.filter((item) => item.id !== id)),
      [setData],
    );
    const setAll = useCallback((items: T[]) => setData(items), [setData]);
    // biome-ignore lint: seed is stable
    const reset = useCallback(() => setData(seed), [setData]); // eslint-disable-line react-hooks/exhaustive-deps

    return {
      data,
      addItem,
      updateItem,
      archiveItem,
      removeItem,
      setAll,
      reset,
    };
  };
}

// ── Store instances ────────────────────────────────────────────────────────────

// Expenses and PTO start EMPTY so only real canister data appears in approval lists.
// Demo expenses/PTO from useBackend.ts had IDs the canister doesn't know, causing
// "expense not found" errors when Cara tried to approve them.
export const useExpensesStore = makeStore<Expense>(STORE_KEYS.expenses, []);
export const useTimeEntriesStore = makeStore<TimeEntry>(
  STORE_KEYS.timeEntries,
  DEMO_TIME_ENTRIES,
);
export const usePTOStore = makeStore<PTORequest>(STORE_KEYS.ptoRequests, []);
export const useProjectsStore = makeStore<Project>(
  STORE_KEYS.projects,
  DEMO_PROJECTS,
);
export const useAllocationsStore = makeStore<ResourceAllocation>(
  STORE_KEYS.allocations,
  DEMO_ALLOCATIONS,
);
export const useEmployeesStore = makeStore<User>(
  STORE_KEYS.employees,
  DEMO_USERS,
);

const DEMO_SCENARIOS: Scenario[] = [
  {
    id: "scenario-base",
    name: "Base Case (Current State)",
    createdAt: "Apr 1, 2026",
    status: "Finalized",
    isBaseline: true,
    analyzed: true,
    changes: [],
    createdAt_ts: Date.now() - 86400000 * 13,
  },
  {
    id: "scenario-1",
    name: "Sofia Leave Coverage",
    createdAt: "Apr 5, 2026",
    status: "Finalized",
    analyzed: true,
    createdAt_ts: Date.now() - 86400000 * 9,
    changes: [
      {
        id: "chg-1a",
        type: "resource_pto",
        description: "Sofia Alvarez on leave May 19–23 (5 days)",
        params: {
          userId: "user-3",
          startDate: "2026-05-19",
          endDate: "2026-05-23",
          hoursImpact: 40,
        },
      },
      {
        id: "chg-1b",
        type: "move_resource",
        description:
          "Move Devon Park from Ridgeline Campus → Civic Center to cover delivery phase",
        params: {
          userId: "user-4",
          fromProject: "proj-3",
          toProject: "proj-1",
          weeklyHours: 16,
          startDate: "2026-05-19",
          endDate: "2026-05-23",
        },
      },
    ],
  },
  {
    id: "scenario-2",
    name: "Q2 Staffing Plan",
    createdAt: "Apr 8, 2026",
    status: "Draft",
    analyzed: false,
    createdAt_ts: Date.now() - 86400000 * 6,
    changes: [
      {
        id: "chg-2a",
        type: "add_project",
        description:
          "New project: Riverside Apartments (1,200h total, Technical + Sustainability)",
        params: {
          name: "Riverside Apartments",
          totalHours: 1200,
          skills: "Technical Analysis, Sustainability Consulting",
          duration: "6 months",
        },
      },
      {
        id: "chg-2b",
        type: "add_resource",
        description:
          "Add Priya Sharma to Riverside Apartments at 15h/week (structural lead)",
        params: {
          userId: "user-5",
          projectId: "proj-new",
          weeklyHours: 15,
          startDate: "2026-05-01",
        },
      },
    ],
  },
];

export const useScenariosStore = makeStore<Scenario>(
  STORE_KEYS.scenarios,
  DEMO_SCENARIOS,
);
export const useNotificationsStore = makeStore<AppNotification>(
  STORE_KEYS.notifications,
  [],
);
export const useTeamMembersStore = makeStore<User>(
  "ccore_team_members",
  DEMO_USERS,
);

// ── Onboarding stores ──────────────────────────────────────────────────────────
// Templates are HR-created reusable checklists; Assignments are per-employee instances.

export const useOnboardingTemplatesStore = makeStore<OnboardingTemplate>(
  STORE_KEYS.onboardingTemplates,
  [],
);
export const useOnboardingAssignmentsStore = makeStore<OnboardingAssignment>(
  STORE_KEYS.onboardingAssignments,
  [],
);

// ── Briefings store ────────────────────────────────────────────────────────────

const BRIEFINGS_KEY = "ccore_pending_briefings";

export function useBriefingsStore(): {
  pending: BriefingData[];
  markDismissed: (id: string) => void;
  markDontShowAgain: (id: string) => void;
  addBriefing: (briefing: BriefingData) => void;
} {
  const [all, setAll] = useLocalStorage<BriefingData[]>(BRIEFINGS_KEY, []);

  const markDismissed = useCallback(
    (id: string) =>
      setAll((prev) =>
        prev.map((b) => (b.id === id ? { ...b, dismissed: true } : b)),
      ),
    [setAll],
  );
  const markDontShowAgain = useCallback(
    (id: string) =>
      setAll((prev) =>
        prev.map((b) => (b.id === id ? { ...b, dontShowAgain: true } : b)),
      ),
    [setAll],
  );
  const addBriefing = useCallback(
    (briefing: BriefingData) =>
      setAll((prev) => [briefing, ...prev.filter((b) => b.id !== briefing.id)]),
    [setAll],
  );

  const pending = all.filter((b) => !b.dontShowAgain);
  return { pending, markDismissed, markDontShowAgain, addBriefing };
}

// ── Collab store ───────────────────────────────────────────────────────────────

const COLLAB_KEY = "ccore_collab";
const _now = Date.now();
const _DAY = 86400000;

const DEMO_CHANNELS: CollabChannel[] = [
  {
    id: "ch-general",
    name: "general",
    description: "Firm-wide announcements and general discussion",
    section: "general",
    memberCount: 24,
    unread: 3,
  },
  {
    id: "ch-announcements",
    name: "announcements",
    description: "Official firm announcements (admin/principal only)",
    section: "general",
    memberCount: 24,
    unread: 1,
    locked: true,
  },
  {
    id: "ch-design",
    name: "design-team",
    description: "Design & development team workspace",
    section: "teams",
    memberCount: 8,
    unread: 0,
  },
  {
    id: "ch-engineering",
    name: "technical",
    description: "Technical & delivery team",
    section: "teams",
    memberCount: 6,
    unread: 2,
  },
  {
    id: "ch-pm",
    name: "pm-team",
    description: "Project managers coordination hub",
    section: "teams",
    memberCount: 5,
    unread: 0,
  },
  {
    id: "ch-riverside",
    name: "riverside-tower",
    description: "Riverside Tower project channel",
    section: "projects",
    memberCount: 7,
    unread: 4,
  },
  {
    id: "ch-civic",
    name: "civic-center",
    description: "Civic Center Renovation project channel",
    section: "projects",
    memberCount: 5,
    unread: 0,
  },
  {
    id: "ch-harbor",
    name: "harbor-bridge",
    description: "Harbor Bridge Modernization project channel",
    section: "projects",
    memberCount: 9,
    unread: 1,
  },
  {
    id: "dm-sofia",
    name: "dm-sofia",
    description: "Direct message",
    section: "dm",
    memberCount: 2,
    unread: 1,
    dmWith: "Sofia Alvarez",
  },
  {
    id: "dm-devon",
    name: "dm-devon",
    description: "Direct message",
    section: "dm",
    memberCount: 2,
    unread: 0,
    dmWith: "Devon Park",
  },
  {
    id: "dm-priya",
    name: "dm-priya",
    description: "Direct message",
    section: "dm",
    memberCount: 2,
    unread: 0,
    dmWith: "Priya Sharma",
  },
];

const DEMO_MESSAGES: CollabMessage[] = [
  {
    id: "msg-g1",
    channelId: "ch-general",
    authorId: "u1",
    authorName: "Marcus Webb",
    authorAvatar: "MW",
    content:
      "Good morning everyone! Quick reminder — Q2 resource planning deadline is this Friday. Please review your project allocations before EOD Thursday.",
    timestamp: _now - _DAY * 2 - 3600000 * 4,
    reactions: [
      { emoji: "👍", count: 8, userReacted: false },
      { emoji: "✅", count: 3, userReacted: false },
    ],
    replies: 2,
    pinned: false,
  },
  {
    id: "msg-g2",
    channelId: "ch-general",
    authorId: "u2",
    authorName: "Priya Sharma",
    authorAvatar: "PS",
    content:
      "@Marcus Webb — noted! Will the Riverside Tower allocations carry over automatically or do we need to re-enter them?",
    timestamp: _now - _DAY * 2 - 3600000 * 3,
    reactions: [],
    replies: 0,
    pinned: false,
  },
  {
    id: "msg-g3",
    channelId: "ch-general",
    authorId: "u3",
    authorName: "Sofia Alvarez",
    authorAvatar: "SA",
    content:
      "Reminder: New PTO policy is live in C-CORE OS. You can now carry over up to 5 days into Q3. Reach out to HR with any questions.",
    timestamp: _now - _DAY - 3600000 * 6,
    reactions: [{ emoji: "🎉", count: 12, userReacted: true }],
    replies: 0,
    pinned: false,
  },
  {
    id: "msg-g4",
    channelId: "ch-general",
    authorId: "u4",
    authorName: "Devon Park",
    authorAvatar: "DP",
    content:
      "Has anyone had trouble with the expense submission flow today? Mine timed out twice.",
    timestamp: _now - 3600000 * 5,
    reactions: [{ emoji: "😅", count: 4, userReacted: false }],
    replies: 3,
    pinned: false,
  },
  {
    id: "msg-g5",
    channelId: "ch-general",
    authorId: "u1",
    authorName: "Marcus Webb",
    authorAvatar: "MW",
    content:
      "IT is aware — should be resolved by 2pm. Use the manual backup form in the meantime.",
    timestamp: _now - 3600000 * 4,
    reactions: [],
    replies: 0,
    pinned: false,
  },
  {
    id: "msg-a1",
    channelId: "ch-announcements",
    authorId: "u0",
    authorName: "Admin",
    authorAvatar: "AD",
    content:
      "🏆 Meridian has been shortlisted for the 2026 Excellence Award for the Riverside project. Congratulations to the entire team!",
    timestamp: _now - _DAY * 3,
    reactions: [
      { emoji: "🎉", count: 19, userReacted: true },
      { emoji: "🏆", count: 7, userReacted: false },
    ],
    replies: 0,
    pinned: true,
  },
  {
    id: "msg-a2",
    channelId: "ch-announcements",
    authorId: "u0",
    authorName: "Admin",
    authorAvatar: "AD",
    content:
      "C-CORE OS Version 41 is now live! Key updates: Scenario Builder moonshot, full email notifications, Team Collaboration Space, and role-scoped dashboards.",
    timestamp: _now - _DAY,
    reactions: [{ emoji: "🚀", count: 11, userReacted: false }],
    replies: 0,
    pinned: false,
  },
  {
    id: "msg-d1",
    channelId: "ch-design",
    authorId: "u2",
    authorName: "Priya Sharma",
    authorAvatar: "PS",
    content:
      "Deliverable package for Civic Center is 85% complete. Targeting Wednesday for client review. @Sofia Alvarez can you do a final pass on the technical section?",
    timestamp: _now - _DAY - 3600000 * 2,
    reactions: [{ emoji: "👍", count: 3, userReacted: false }],
    replies: 1,
    pinned: false,
  },
  {
    id: "msg-d2",
    channelId: "ch-design",
    authorId: "u3",
    authorName: "Sofia Alvarez",
    authorAvatar: "SA",
    content:
      "On it! I'll have comments back by Tuesday EOD. Also flagging: the specification needs an update per the new compliance requirements — I'll add a note.",
    timestamp: _now - 3600000 * 8,
    reactions: [{ emoji: "✅", count: 2, userReacted: false }],
    replies: 0,
    pinned: false,
  },
  {
    id: "msg-e1",
    channelId: "ch-engineering",
    authorId: "u4",
    authorName: "Devon Park",
    authorAvatar: "DP",
    content:
      "Technical analysis for Harbor Bridge deliverable B is complete. Sending to peer review this afternoon. Full report attached in Files.",
    timestamp: _now - 3600000 * 7,
    reactions: [{ emoji: "💪", count: 5, userReacted: false }],
    replies: 2,
    pinned: false,
  },
  {
    id: "msg-r1",
    channelId: "ch-riverside",
    authorId: "u1",
    authorName: "Marcus Webb",
    authorAvatar: "MW",
    content:
      "Client call notes from Monday: they're requesting a 3-week acceleration on the delivery phase. This will impact resource allocation for Q3. Will update the scenario builder today.",
    timestamp: _now - _DAY * 2 - 3600000 * 2,
    reactions: [{ emoji: "😬", count: 4, userReacted: false }],
    replies: 3,
    pinned: true,
  },
  {
    id: "msg-r2",
    channelId: "ch-riverside",
    authorId: "u2",
    authorName: "Priya Sharma",
    authorAvatar: "PS",
    content:
      "3-week acceleration is aggressive. We're already at 87% utilization on the team. Running the scenario now to see what's feasible.",
    timestamp: _now - _DAY * 2 - 3600000,
    reactions: [],
    replies: 0,
    pinned: false,
  },
  {
    id: "msg-r3",
    channelId: "ch-riverside",
    authorId: "u3",
    authorName: "Sofia Alvarez",
    authorAvatar: "SA",
    content:
      "Scenario Builder shows Scenario B (add 1 junior consultant for 6 weeks) gives us the best margin with acceptable risk. Tagging @Marcus Webb to review.",
    timestamp: _now - _DAY - 3600000 * 3,
    reactions: [
      { emoji: "👀", count: 3, userReacted: false },
      { emoji: "📊", count: 2, userReacted: false },
    ],
    replies: 0,
    pinned: false,
  },
  {
    id: "msg-dm-s1",
    channelId: "dm-sofia",
    authorId: "u3",
    authorName: "Sofia Alvarez",
    authorAvatar: "SA",
    content:
      "Hey — just flagging my PTO request for May 19-23 is in the system. I've pre-allocated my tasks to Devon for that week.",
    timestamp: _now - 3600000 * 2,
    reactions: [],
    replies: 0,
    pinned: false,
  },
];

const DEMO_FILES: CollabFile[] = [
  {
    id: "file-1",
    channelId: "ch-general",
    name: "Q2-2026-Resource-Plan.xlsx",
    type: "xlsx",
    size: "84 KB",
    uploadedBy: "Marcus Webb",
    uploadedAt: _now - _DAY * 3,
  },
  {
    id: "file-2",
    channelId: "ch-general",
    name: "Onboarding-Checklist.pdf",
    type: "pdf",
    size: "212 KB",
    uploadedBy: "HR Admin",
    uploadedAt: _now - _DAY * 7,
  },
  {
    id: "file-3",
    channelId: "ch-riverside",
    name: "Riverside-Tower-Deliverable-Package.pdf",
    type: "pdf",
    size: "3.2 MB",
    uploadedBy: "Priya Sharma",
    uploadedAt: _now - _DAY * 2,
  },
  {
    id: "file-4",
    channelId: "ch-riverside",
    name: "Delivery-Phase-Schedule.docx",
    type: "docx",
    size: "156 KB",
    uploadedBy: "Marcus Webb",
    uploadedAt: _now - _DAY,
  },
  {
    id: "file-5",
    channelId: "ch-riverside",
    name: "Solution-Concept-v3.png",
    type: "png",
    size: "1.8 MB",
    uploadedBy: "Sofia Alvarez",
    uploadedAt: _now - 3600000 * 6,
  },
  {
    id: "file-6",
    channelId: "ch-engineering",
    name: "Harbor-Bridge-Technical-Analysis.pdf",
    type: "pdf",
    size: "2.1 MB",
    uploadedBy: "Devon Park",
    uploadedAt: _now - 3600000 * 5,
  },
  {
    id: "file-7",
    channelId: "ch-design",
    name: "Civic-Center-Technical-Spec.docx",
    type: "docx",
    size: "98 KB",
    uploadedBy: "Sofia Alvarez",
    uploadedAt: _now - 3600000 * 8,
  },
];

const DEMO_TASKS: CollabTask[] = [
  {
    id: "task-1",
    channelId: "ch-riverside",
    title: "Complete delivery package technical section",
    assignee: "Sofia Alvarez",
    dueDate: "Apr 18",
    status: "in_progress",
    priority: "high",
    completed: false,
  },
  {
    id: "task-2",
    channelId: "ch-riverside",
    title: "Update compliance model per new requirements",
    assignee: "Devon Park",
    dueDate: "Apr 20",
    status: "todo",
    priority: "medium",
    completed: false,
  },
  {
    id: "task-3",
    channelId: "ch-riverside",
    title: "Review technical analysis peer review",
    assignee: "Priya Sharma",
    dueDate: "Apr 16",
    status: "done",
    priority: "high",
    completed: true,
  },
  {
    id: "task-4",
    channelId: "ch-general",
    title: "Update Q2 resource allocations in system",
    assignee: "Marcus Webb",
    dueDate: "Apr 17",
    status: "in_progress",
    priority: "high",
    completed: false,
  },
  {
    id: "task-5",
    channelId: "ch-engineering",
    title: "Cross-team coordination meeting follow-up",
    assignee: "Devon Park",
    dueDate: "Apr 19",
    status: "todo",
    priority: "medium",
    completed: false,
  },
];

const DEMO_CHECKLISTS: CollabChecklist[] = [
  {
    id: "chk-1",
    channelId: "ch-riverside",
    text: "Deliverable package client review",
    checked: true,
  },
  {
    id: "chk-2",
    channelId: "ch-riverside",
    text: "Delivery phase schedule approved",
    checked: true,
  },
  {
    id: "chk-3",
    channelId: "ch-riverside",
    text: "Technical spec compliance update",
    checked: false,
  },
  {
    id: "chk-4",
    channelId: "ch-riverside",
    text: "Vendor proposals reviewed",
    checked: false,
  },
  {
    id: "chk-5",
    channelId: "ch-general",
    text: "Q2 allocations submitted",
    checked: false,
  },
  {
    id: "chk-6",
    channelId: "ch-general",
    text: "PTO balances reviewed",
    checked: true,
  },
];

const DEMO_NOTES: CollabNote[] = [
  {
    id: "note-1",
    channelId: "ch-riverside",
    title: "Client Kickoff — Apr 7, 2026",
    body: "Client confirmed April 7 kickoff. Key priorities: accelerated delivery schedule, sustainability targets, budget cap $4.2M fees.",
    createdAt: _now - _DAY * 7,
  },
  {
    id: "note-2",
    channelId: "ch-riverside",
    title: "Technical Coordination — Apr 10, 2026",
    body: "Resolved specification issues. Regulatory coordination underway. Next milestone: 100% deliverable submission by April 22.",
    createdAt: _now - _DAY * 4,
  },
  {
    id: "note-3",
    channelId: "ch-engineering",
    title: "Technical Peer Review — Apr 9, 2026",
    body: "Devon presented analysis for Phase B. Minor revisions needed on methodology details. Target completion: April 15.",
    createdAt: _now - _DAY * 5,
  },
];

const DEMO_DECISIONS: CollabDecision[] = [
  {
    id: "dec-1",
    channelId: "ch-riverside",
    title: "Use Scenario B for Q3 staffing",
    madeBy: "Marcus Webb",
    date: "Apr 12, 2026",
    rationale:
      "Scenario B (add 1 junior consultant for 6 weeks) provides the best margin with acceptable risk score of 42/100, vs. Scenario A at 68/100.",
    status: "final",
  },
  {
    id: "dec-2",
    channelId: "ch-riverside",
    title: "Accelerate delivery phase by 3 weeks",
    madeBy: "Marcus Webb",
    date: "Apr 14, 2026",
    rationale:
      "Client request confirmed in writing. Resource plan adjusted. Risk is manageable per Scenario B analysis.",
    status: "pending",
  },
  {
    id: "dec-3",
    channelId: "ch-engineering",
    title: "Adopt new methodology standard",
    madeBy: "Devon Park",
    date: "Apr 10, 2026",
    rationale:
      "Updated industry standard requires revision to Phase B methodology. All future projects to use revised approach.",
    status: "final",
  },
];

const DEMO_PINNED: CollabPinnedItem[] = [
  {
    id: "pin-1",
    channelId: "ch-announcements",
    messageId: "msg-a1",
    content:
      "🏆 Meridian has been shortlisted for the 2026 Excellence Award for the Riverside project.",
    authorName: "Admin",
    pinnedAt: _now - _DAY * 3,
  },
  {
    id: "pin-2",
    channelId: "ch-riverside",
    messageId: "msg-r1",
    content:
      "Client call notes from Monday: they're requesting a 3-week acceleration on the delivery phase. This will impact resource allocation for Q3.",
    authorName: "Marcus Webb",
    pinnedAt: _now - _DAY * 2,
  },
];

interface CollabState {
  channels: CollabChannel[];
  messages: CollabMessage[];
  files: CollabFile[];
  tasks: CollabTask[];
  checklists: CollabChecklist[];
  notes: CollabNote[];
  decisions: CollabDecision[];
  pinned: CollabPinnedItem[];
}

const DEMO_COLLAB_STATE: CollabState = {
  channels: DEMO_CHANNELS,
  messages: DEMO_MESSAGES,
  files: DEMO_FILES,
  tasks: DEMO_TASKS,
  checklists: DEMO_CHECKLISTS,
  notes: DEMO_NOTES,
  decisions: DEMO_DECISIONS,
  pinned: DEMO_PINNED,
};

export function useCollabStore(): {
  channels: CollabChannel[];
  messages: CollabMessage[];
  files: CollabFile[];
  tasks: CollabTask[];
  checklists: CollabChecklist[];
  notes: CollabNote[];
  decisions: CollabDecision[];
  pinned: CollabPinnedItem[];
  addChannel: (ch: CollabChannel) => void;
  addMessage: (msg: CollabMessage) => void;
  toggleReaction: (msgId: string, emoji: string) => void;
  pinMessage: (
    msgId: string,
    channelId: string,
    authorName: string,
    content: string,
  ) => void;
  unpinItem: (pinnedId: string) => void;
  markRead: (channelId: string) => void;
  addFile: (f: CollabFile) => void;
  addTask: (t: CollabTask) => void;
  toggleTask: (id: string) => void;
  addChecklist: (c: CollabChecklist) => void;
  toggleChecklist: (id: string) => void;
  addNote: (n: CollabNote) => void;
  addDecision: (d: CollabDecision) => void;
} {
  const [state, setState] = useLocalStorage<CollabState>(
    COLLAB_KEY,
    DEMO_COLLAB_STATE,
  );

  const addChannel = useCallback(
    (ch: CollabChannel) =>
      setState((s) => ({ ...s, channels: [...s.channels, ch] })),
    [setState],
  );
  const addMessage = useCallback(
    (msg: CollabMessage) =>
      setState((s) => ({ ...s, messages: [...s.messages, msg] })),
    [setState],
  );
  const toggleReaction = useCallback(
    (msgId: string, emoji: string) => {
      setState((s) => ({
        ...s,
        messages: s.messages.map((m) => {
          if (m.id !== msgId) return m;
          const existing = m.reactions.find((r) => r.emoji === emoji);
          if (existing) {
            return {
              ...m,
              reactions: m.reactions
                .map((r) =>
                  r.emoji === emoji
                    ? {
                        ...r,
                        count: r.userReacted ? r.count - 1 : r.count + 1,
                        userReacted: !r.userReacted,
                      }
                    : r,
                )
                .filter((r) => r.count > 0),
            };
          }
          return {
            ...m,
            reactions: [...m.reactions, { emoji, count: 1, userReacted: true }],
          };
        }),
      }));
    },
    [setState],
  );
  const pinMessage = useCallback(
    (msgId: string, channelId: string, authorName: string, content: string) => {
      setState((s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === msgId ? { ...m, pinned: true } : m,
        ),
        pinned: [
          ...s.pinned,
          {
            id: `pin-${Date.now()}`,
            channelId,
            messageId: msgId,
            content,
            authorName,
            pinnedAt: Date.now(),
          },
        ],
      }));
    },
    [setState],
  );
  const unpinItem = useCallback(
    (pinnedId: string) => {
      setState((s) => {
        const item = s.pinned.find((p) => p.id === pinnedId);
        return {
          ...s,
          pinned: s.pinned.filter((p) => p.id !== pinnedId),
          messages: item
            ? s.messages.map((m) =>
                m.id === item.messageId ? { ...m, pinned: false } : m,
              )
            : s.messages,
        };
      });
    },
    [setState],
  );
  const markRead = useCallback(
    (channelId: string) =>
      setState((s) => ({
        ...s,
        channels: s.channels.map((c) =>
          c.id === channelId ? { ...c, unread: 0 } : c,
        ),
      })),
    [setState],
  );
  const addFile = useCallback(
    (f: CollabFile) => setState((s) => ({ ...s, files: [f, ...s.files] })),
    [setState],
  );
  const addTask = useCallback(
    (t: CollabTask) => setState((s) => ({ ...s, tasks: [t, ...s.tasks] })),
    [setState],
  );
  const toggleTask = useCallback(
    (id: string) =>
      setState((s) => ({
        ...s,
        tasks: s.tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                completed: !t.completed,
                status: !t.completed ? "done" : "todo",
              }
            : t,
        ),
      })),
    [setState],
  );
  const addChecklist = useCallback(
    (c: CollabChecklist) =>
      setState((s) => ({ ...s, checklists: [...s.checklists, c] })),
    [setState],
  );
  const toggleChecklist = useCallback(
    (id: string) =>
      setState((s) => ({
        ...s,
        checklists: s.checklists.map((c) =>
          c.id === id ? { ...c, checked: !c.checked } : c,
        ),
      })),
    [setState],
  );
  const addNote = useCallback(
    (n: CollabNote) => setState((s) => ({ ...s, notes: [n, ...s.notes] })),
    [setState],
  );
  const addDecision = useCallback(
    (d: CollabDecision) =>
      setState((s) => ({ ...s, decisions: [d, ...s.decisions] })),
    [setState],
  );

  return {
    channels: state.channels,
    messages: state.messages,
    files: state.files,
    tasks: state.tasks,
    checklists: state.checklists,
    notes: state.notes,
    decisions: state.decisions,
    pinned: state.pinned,
    addChannel,
    addMessage,
    toggleReaction,
    pinMessage,
    unpinItem,
    markRead,
    addFile,
    addTask,
    toggleTask,
    addChecklist,
    toggleChecklist,
    addNote,
    addDecision,
  };
}

// ── Global reset ───────────────────────────────────────────────────────────────

export function resetAllDemoData(): void {
  for (const key of Object.values(STORE_KEYS)) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
  for (const key of ["ccore_team_members", BRIEFINGS_KEY, COLLAB_KEY]) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

// ── Re-export onboarding types for consumers ────────────────────────────────────
export type { OnboardingTemplate, OnboardingAssignment } from "@/backend";
