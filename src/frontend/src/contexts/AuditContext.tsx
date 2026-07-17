import { createContext, useCallback, useContext, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

export type AuditEntityType =
  | "project"
  | "expense"
  | "time_entry"
  | "team_member"
  | "pto_request"
  | "invoice"
  | "allocation"
  | "team"
  | "group"
  | "time_category"
  | "contact"
  | "setting"
  | "pto_policy"
  | "pto_ledger"
  | "employee_hr_profile"
  | "compensation"
  | "compliance_doc"
  | "performance_note"
  | "onboarding_task";

export interface FieldChange {
  field: string;
  oldValue: string | null;
  newValue: string | null;
}

export interface AuditEntry {
  id: string;
  entityType: AuditEntityType;
  entityId: string;
  entityName: string;
  action:
    | "created"
    | "updated"
    | "deleted"
    | "archived"
    | "restored"
    | "approved"
    | "rejected"
    | "submitted"
    | "invited"
    | "accepted"
    | "data_export"
    | "data_restore";
  fieldChanges: FieldChange[];
  actor: {
    id: string;
    name: string;
    role: string;
  };
  timestamp: string;
  firmId: string;
  notes?: string;
}

interface AuditContextValue {
  entries: AuditEntry[];
  getEntriesForEntity: (
    entityType: AuditEntityType,
    entityId: string,
  ) => AuditEntry[];
  getEntriesForActor: (actorId: string) => AuditEntry[];
  getRecentEntries: (limit?: number) => AuditEntry[];
  addEntry: (entry: Omit<AuditEntry, "id" | "timestamp">) => void;
  logUpdate: (
    entityType: AuditEntityType,
    entityId: string,
    entityName: string,
    changes: FieldChange[],
    actor: { id: string; name: string; role: string },
    firmId: string,
  ) => void;
  logAction: (
    entityType: AuditEntityType,
    entityId: string,
    entityName: string,
    action: AuditEntry["action"],
    actor: { id: string; name: string; role: string },
    firmId: string,
    notes?: string,
  ) => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  // Slight time variation within the day for realism
  d.setHours(8 + (n % 10), (n * 7) % 60, (n * 13) % 60);
  return d.toISOString();
}

function uuid(): string {
  return `audit-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
}

// ─── Seed Data ────────────────────────────────────────────────────────────────

const SEED_ENTRIES: AuditEntry[] = [
  {
    id: "audit-seed-001",
    entityType: "project",
    entityId: "proj-riverside",
    entityName: "Riverside Tower",
    action: "updated",
    fieldChanges: [
      { field: "Budget", oldValue: "$450,000", newValue: "$520,000" },
      {
        field: "Completion Date",
        oldValue: "2025-06-30",
        newValue: "2025-09-15",
      },
    ],
    actor: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    timestamp: daysAgo(1),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-002",
    entityType: "expense",
    entityId: "exp-travel-nyc",
    entityName: "Travel to NYC — $342",
    action: "submitted",
    fieldChanges: [],
    actor: { id: "user-3", name: "Sofia Alvarez", role: "staff" },
    timestamp: daysAgo(2),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-003",
    entityType: "pto_request",
    entityId: "pto-004",
    entityName: "PTO Request — Sofia Alvarez (Dec 23–27)",
    action: "approved",
    fieldChanges: [],
    actor: { id: "user-2", name: "Marcus Chen", role: "project_manager" },
    timestamp: daysAgo(3),
    firmId: "firm-1",
    notes: "Approved ahead of holiday scheduling freeze.",
  },
  {
    id: "audit-seed-004",
    entityType: "team_member",
    entityId: "user-jake",
    entityName: "Jake Torres",
    action: "created",
    fieldChanges: [],
    actor: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    timestamp: daysAgo(4),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-005",
    entityType: "allocation",
    entityId: "alloc-emma-harbor",
    entityName: "Emma Rodriguez — Harbor Bridge",
    action: "updated",
    fieldChanges: [
      { field: "Allocated Hours", oldValue: "120", newValue: "160" },
      { field: "Billing Rate", oldValue: "$95/hr", newValue: "$105/hr" },
    ],
    actor: { id: "user-2", name: "Marcus Chen", role: "project_manager" },
    timestamp: daysAgo(5),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-006",
    entityType: "project",
    entityId: "proj-harbor",
    entityName: "Harbor Bridge Renovation",
    action: "archived",
    fieldChanges: [],
    actor: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    timestamp: daysAgo(6),
    firmId: "firm-1",
    notes:
      "Project cancelled by client — scope descoped in favour of Phase 2 only.",
  },
  {
    id: "audit-seed-007",
    entityType: "time_entry",
    entityId: "te-sofia-2024-1120",
    entityName: "Time Entry — Sofia Alvarez, Nov 20",
    action: "updated",
    fieldChanges: [
      { field: "Hours", oldValue: "6", newValue: "8" },
      {
        field: "Notes",
        oldValue: "Initial design review",
        newValue: "Initial design review + client feedback session",
      },
    ],
    actor: { id: "user-3", name: "Sofia Alvarez", role: "staff" },
    timestamp: daysAgo(7),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-008",
    entityType: "invoice",
    entityId: "inv-2024-003",
    entityName: "Invoice #INV-2024-003",
    action: "approved",
    fieldChanges: [],
    actor: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    timestamp: daysAgo(8),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-009",
    entityType: "group",
    entityId: "grp-backend",
    entityName: "Backend Team",
    action: "updated",
    fieldChanges: [
      { field: "Group Name", oldValue: "Dev Team", newValue: "Backend Team" },
    ],
    actor: { id: "user-2", name: "Marcus Chen", role: "project_manager" },
    timestamp: daysAgo(9),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-010",
    entityType: "contact",
    entityId: "contact-westfield",
    entityName: "Westfield Properties LLC",
    action: "updated",
    fieldChanges: [
      {
        field: "Primary Contact",
        oldValue: "Robert Haines",
        newValue: "Diana Park",
      },
      {
        field: "Phone",
        oldValue: "+1 (212) 555-0101",
        newValue: "+1 (212) 555-0188",
      },
    ],
    actor: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    timestamp: daysAgo(10),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-011",
    entityType: "expense",
    entityId: "exp-materials-002",
    entityName: "Construction Materials — $1,240",
    action: "approved",
    fieldChanges: [],
    actor: { id: "user-2", name: "Marcus Chen", role: "project_manager" },
    timestamp: daysAgo(12),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-012",
    entityType: "team_member",
    entityId: "user-nina",
    entityName: "Nina Patel",
    action: "invited",
    fieldChanges: [],
    actor: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    timestamp: daysAgo(14),
    firmId: "firm-1",
    notes: "Invited as Senior Technical Consultant.",
  },
  {
    id: "audit-seed-013",
    entityType: "setting",
    entityId: "setting-billing",
    entityName: "Billing Settings",
    action: "updated",
    fieldChanges: [
      {
        field: "Default Invoice Terms",
        oldValue: "Net 30",
        newValue: "Net 15",
      },
      { field: "Late Fee %", oldValue: "0%", newValue: "1.5%" },
    ],
    actor: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    timestamp: daysAgo(18),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-014",
    entityType: "project",
    entityId: "proj-civic",
    entityName: "Civic Center Expansion",
    action: "created",
    fieldChanges: [],
    actor: { id: "user-2", name: "Marcus Chen", role: "project_manager" },
    timestamp: daysAgo(22),
    firmId: "firm-1",
  },
  {
    id: "audit-seed-015",
    entityType: "pto_request",
    entityId: "pto-002",
    entityName: "PTO Request — Marcus Chen (Jan 6–10)",
    action: "rejected",
    fieldChanges: [],
    actor: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    timestamp: daysAgo(28),
    firmId: "firm-1",
    notes:
      "Conflicting project deadline during this period. Reschedule requested.",
  },
];

// Sort descending by timestamp (newest first)
SEED_ENTRIES.sort(
  (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
);

// ─── Context ──────────────────────────────────────────────────────────────────

const AuditContext = createContext<AuditContextValue | null>(null);

export function AuditProvider({ children }: { children: React.ReactNode }) {
  const [entries, setEntries] = useState<AuditEntry[]>(SEED_ENTRIES);

  const addEntry = useCallback(
    (entry: Omit<AuditEntry, "id" | "timestamp">) => {
      const full: AuditEntry = {
        ...entry,
        id: uuid(),
        timestamp: new Date().toISOString(),
      };
      setEntries((prev) => [full, ...prev]);
    },
    [],
  );

  const logUpdate = useCallback(
    (
      entityType: AuditEntityType,
      entityId: string,
      entityName: string,
      changes: FieldChange[],
      actor: { id: string; name: string; role: string },
      firmId: string,
    ) => {
      addEntry({
        entityType,
        entityId,
        entityName,
        action: "updated",
        fieldChanges: changes,
        actor,
        firmId,
      });
    },
    [addEntry],
  );

  const logAction = useCallback(
    (
      entityType: AuditEntityType,
      entityId: string,
      entityName: string,
      action: AuditEntry["action"],
      actor: { id: string; name: string; role: string },
      firmId: string,
      notes?: string,
    ) => {
      addEntry({
        entityType,
        entityId,
        entityName,
        action,
        fieldChanges: [],
        actor,
        firmId,
        notes,
      });
    },
    [addEntry],
  );

  const getEntriesForEntity = useCallback(
    (entityType: AuditEntityType, entityId: string): AuditEntry[] =>
      entries
        .filter((e) => e.entityType === entityType && e.entityId === entityId)
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        ),
    [entries],
  );

  const getEntriesForActor = useCallback(
    (actorId: string): AuditEntry[] =>
      entries
        .filter((e) => e.actor.id === actorId)
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        ),
    [entries],
  );

  const getRecentEntries = useCallback(
    (limit = 20): AuditEntry[] =>
      [...entries]
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        )
        .slice(0, limit),
    [entries],
  );

  return (
    <AuditContext.Provider
      value={{
        entries,
        getEntriesForEntity,
        getEntriesForActor,
        getRecentEntries,
        addEntry,
        logUpdate,
        logAction,
      }}
    >
      {children}
    </AuditContext.Provider>
  );
}

export function useAudit(): AuditContextValue {
  const ctx = useContext(AuditContext);
  if (!ctx) throw new Error("useAudit must be used within AuditProvider");
  return ctx;
}
