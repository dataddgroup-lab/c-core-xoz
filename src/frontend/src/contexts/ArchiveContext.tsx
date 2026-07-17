import { createContext, useCallback, useContext, useState } from "react";

export type ArchivableEntityType =
  | "project"
  | "expense"
  | "time_entry"
  | "team_member"
  | "pto_request"
  | "invoice"
  | "allocation"
  | "contact";

export interface ArchivedRecord {
  id: string;
  entityType: ArchivableEntityType;
  entityId: string;
  entityName: string;
  entityData: Record<string, unknown>;
  archivedAt: string;
  archivedBy: {
    id: string;
    name: string;
    role: string;
  };
  archiveReason?: string;
  firmId: string;
}

interface ArchiveContextValue {
  archivedRecords: ArchivedRecord[];
  getArchivedByType: (entityType: ArchivableEntityType) => ArchivedRecord[];
  isArchived: (entityType: ArchivableEntityType, entityId: string) => boolean;
  archiveRecord: (
    entityType: ArchivableEntityType,
    entityId: string,
    entityName: string,
    entityData: Record<string, unknown>,
    archivedBy: { id: string; name: string; role: string },
    firmId: string,
    reason?: string,
  ) => ArchivedRecord;
  restoreRecord: (archiveId: string) => ArchivedRecord | null;
  archivedIds: (entityType: ArchivableEntityType) => Set<string>;
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

const SEED_ARCHIVED_RECORDS: ArchivedRecord[] = [
  {
    id: "arch-001",
    entityType: "project",
    entityId: "proj-legacy-001",
    entityName: "Legacy Portal Upgrade",
    entityData: {
      id: "proj-legacy-001",
      name: "Legacy Portal Upgrade",
      client: "Northgate Financial",
      status: "archived",
      contractHours: 800,
      usedHours: 612,
      budget: 120000,
      startDate: "2023-03-01",
      endDate: "2024-01-15",
      type: "Fixed Fee",
      description:
        "Upgrade of the legacy customer portal to modern web standards.",
    },
    archivedAt: daysAgo(15),
    archivedBy: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    archiveReason: "Project completed and closed out",
    firmId: "firm-1",
  },
  {
    id: "arch-002",
    entityType: "project",
    entityId: "proj-mkt-002",
    entityName: "Marketing Site Redesign",
    entityData: {
      id: "proj-mkt-002",
      name: "Marketing Site Redesign",
      client: "Apex Ventures",
      status: "archived",
      contractHours: 320,
      usedHours: 318,
      budget: 48000,
      startDate: "2023-08-15",
      endDate: "2024-02-28",
      type: "T&M",
      description:
        "Full redesign of the client marketing website including brand refresh.",
    },
    archivedAt: daysAgo(8),
    archivedBy: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    firmId: "firm-1",
  },
  {
    id: "arch-003",
    entityType: "team_member",
    entityId: "member-david-kim",
    entityName: "David Kim",
    entityData: {
      id: "member-david-kim",
      name: "David Kim",
      email: "david.kim@meridianae.com",
      role: "staff",
      title: "Junior Architect",
      department: "Design",
      employmentType: "full-time",
      weeklyHours: 40,
      billableRate: 95,
      skills: ["AutoCAD", "Revit", "SketchUp"],
      startDate: "2021-06-01",
      status: "inactive",
    },
    archivedAt: daysAgo(20),
    archivedBy: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    archiveReason: "Employment ended — departed company",
    firmId: "firm-1",
  },
  {
    id: "arch-004",
    entityType: "team_member",
    entityId: "member-rachel-wong",
    entityName: "Rachel Wong",
    entityData: {
      id: "member-rachel-wong",
      name: "Rachel Wong",
      email: "rachel.wong@meridianae.com",
      role: "project_manager",
      title: "Senior Project Manager",
      department: "Management",
      employmentType: "full-time",
      weeklyHours: 40,
      billableRate: 145,
      skills: ["Project Management", "Primavera", "MS Project", "Budgeting"],
      startDate: "2019-02-15",
      status: "inactive",
    },
    archivedAt: daysAgo(5),
    archivedBy: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    archiveReason: "Role transferred to new hire",
    firmId: "firm-1",
  },
  {
    id: "arch-005",
    entityType: "expense",
    entityId: "exp-james-dup-001",
    entityName: "James Park — Travel: SFO to NYC",
    entityData: {
      id: "exp-james-dup-001",
      submittedBy: "James Park",
      userId: "member-james-park",
      category: "Travel",
      amount: 842.5,
      currency: "USD",
      date: "2024-11-10",
      description: "Flight SFO → JFK for client site visit",
      projectId: "proj-legacy-001",
      projectName: "Legacy Portal Upgrade",
      status: "approved",
      receiptUrl: null,
    },
    archivedAt: daysAgo(3),
    archivedBy: { id: "user-2", name: "Marcus Chen", role: "project_manager" },
    archiveReason: "Duplicate entry — original expense exp-james-001 retained",
    firmId: "firm-1",
  },
  {
    id: "arch-006",
    entityType: "expense",
    entityId: "exp-sofia-meals-002",
    entityName: "Sofia Alvarez — Client Meals",
    entityData: {
      id: "exp-sofia-meals-002",
      submittedBy: "Sofia Alvarez",
      userId: "user-3",
      category: "Meals & Entertainment",
      amount: 315.0,
      currency: "USD",
      date: "2024-10-22",
      description: "Client dinner — project kickoff, 6 attendees",
      projectId: "proj-mkt-002",
      projectName: "Marketing Site Redesign",
      status: "pending",
      receiptUrl: null,
    },
    archivedAt: daysAgo(12),
    archivedBy: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    archiveReason: "Submitted against wrong project, resubmitted correctly",
    firmId: "firm-1",
  },
  {
    id: "arch-007",
    entityType: "pto_request",
    entityId: "pto-req-007",
    entityName: "Marcus Chen — Vacation Dec 23-27",
    entityData: {
      id: "pto-req-007",
      userId: "user-2",
      userName: "Marcus Chen",
      type: "Vacation",
      startDate: "2024-12-23",
      endDate: "2024-12-27",
      days: 5,
      status: "cancelled",
      notes: "Holiday travel plans — subsequently rescheduled",
      submittedAt: daysAgo(18),
    },
    archivedAt: daysAgo(10),
    archivedBy: { id: "user-2", name: "Marcus Chen", role: "project_manager" },
    archiveReason: "Request cancelled and re-filed with updated dates",
    firmId: "firm-1",
  },
  {
    id: "arch-008",
    entityType: "invoice",
    entityId: "inv-apex-003",
    entityName: "INV-2024-003 — Apex Ventures",
    entityData: {
      id: "inv-apex-003",
      invoiceNumber: "INV-2024-003",
      client: "Apex Ventures",
      projectId: "proj-mkt-002",
      projectName: "Marketing Site Redesign",
      amount: 14750.0,
      currency: "USD",
      issueDate: "2024-09-15",
      dueDate: "2024-10-15",
      status: "void",
      lineItems: [
        {
          description: "Design phase hours (T&M)",
          quantity: 65,
          rate: 145,
          total: 9425,
        },
        {
          description: "Development hours (T&M)",
          quantity: 42,
          rate: 125,
          total: 5250,
        },
        { description: "Expenses", quantity: 1, rate: 75, total: 75 },
      ],
    },
    archivedAt: daysAgo(7),
    archivedBy: { id: "user-1", name: "Alexandra Reid", role: "admin" },
    archiveReason:
      "Billed in error — incorrect rates applied; corrected invoice issued",
    firmId: "firm-1",
  },
];

const ArchiveContext = createContext<ArchiveContextValue | null>(null);

export function ArchiveProvider({ children }: { children: React.ReactNode }) {
  const [archivedRecords, setArchivedRecords] = useState<ArchivedRecord[]>(
    SEED_ARCHIVED_RECORDS,
  );

  const getArchivedByType = useCallback(
    (entityType: ArchivableEntityType): ArchivedRecord[] => {
      return archivedRecords.filter((r) => r.entityType === entityType);
    },
    [archivedRecords],
  );

  const isArchived = useCallback(
    (entityType: ArchivableEntityType, entityId: string): boolean => {
      return archivedRecords.some(
        (r) => r.entityType === entityType && r.entityId === entityId,
      );
    },
    [archivedRecords],
  );

  const archiveRecord = useCallback(
    (
      entityType: ArchivableEntityType,
      entityId: string,
      entityName: string,
      entityData: Record<string, unknown>,
      archivedBy: { id: string; name: string; role: string },
      firmId: string,
      reason?: string,
    ): ArchivedRecord => {
      const record: ArchivedRecord = {
        id: `arch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        entityType,
        entityId,
        entityName,
        entityData,
        archivedAt: new Date().toISOString(),
        archivedBy,
        archiveReason: reason,
        firmId,
      };
      setArchivedRecords((prev) => [...prev, record]);
      return record;
    },
    [],
  );

  const restoreRecord = useCallback(
    (archiveId: string): ArchivedRecord | null => {
      let restored: ArchivedRecord | null = null;
      setArchivedRecords((prev) => {
        const found = prev.find((r) => r.id === archiveId);
        if (found) {
          restored = found;
          return prev.filter((r) => r.id !== archiveId);
        }
        return prev;
      });
      return restored;
    },
    [],
  );

  const archivedIds = useCallback(
    (entityType: ArchivableEntityType): Set<string> => {
      const ids = new Set<string>();
      for (const r of archivedRecords) {
        if (r.entityType === entityType) {
          ids.add(r.entityId);
        }
      }
      return ids;
    },
    [archivedRecords],
  );

  return (
    <ArchiveContext.Provider
      value={{
        archivedRecords,
        getArchivedByType,
        isArchived,
        archiveRecord,
        restoreRecord,
        archivedIds,
      }}
    >
      {children}
    </ArchiveContext.Provider>
  );
}

export function useArchive(): ArchiveContextValue {
  const ctx = useContext(ArchiveContext);
  if (!ctx) throw new Error("useArchive must be used within ArchiveProvider");
  return ctx;
}
