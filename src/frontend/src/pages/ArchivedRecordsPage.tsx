import ProjectLink from "@/components/ProjectLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type ArchivableEntityType,
  type ArchivedRecord,
  useArchive,
} from "@/contexts/ArchiveContext";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import type { Project, User } from "@/hooks/useBackend";
import type { Expense } from "@/hooks/useBackend";
import AppLayout from "@/layouts/AppLayout";
import { useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  FileCheck,
  FileText,
  FolderKanban,
  Lock,
  PalmtreeIcon,
  Receipt,
  Search,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ── Tab config ─────────────────────────────────────────────────────────────────

interface TabConfig {
  id: ArchivableEntityType | "all";
  label: string;
  icon: React.ReactNode;
}

const TABS: TabConfig[] = [
  {
    id: "project",
    label: "Projects",
    icon: <FolderKanban className="size-3.5" />,
  },
  {
    id: "team_member",
    label: "Team Members",
    icon: <Users className="size-3.5" />,
  },
  {
    id: "expense",
    label: "Expenses",
    icon: <Receipt className="size-3.5" />,
  },
  {
    id: "invoice",
    label: "Invoices",
    icon: <FileCheck className="size-3.5" />,
  },
  {
    id: "pto_request",
    label: "PTO Requests",
    icon: <PalmtreeIcon className="size-3.5" />,
  },
  {
    id: "contact",
    label: "Contacts",
    icon: <FileText className="size-3.5" />,
  },
];

// ── Archived row ───────────────────────────────────────────────────────────────

interface ArchivedRowProps {
  record: ArchivedRecord;
  onRestore: (record: ArchivedRecord) => void;
}

function ArchivedRow({ record, onRestore }: ArchivedRowProps) {
  return (
    <tr
      className="border-b border-border hover:bg-muted/30 transition-colors"
      data-ocid={`archived-row-${record.id}`}
    >
      <td className="px-4 py-3">
        {record.entityType === "project" ? (
          <ProjectLink
            projectId={record.entityId}
            projectName={record.entityName}
            className="text-sm font-medium"
          />
        ) : (
          <p className="text-sm font-medium text-foreground">
            {record.entityName}
          </p>
        )}
        <p className="text-xs text-muted-foreground font-mono mt-0.5">
          {record.entityId}
        </p>
      </td>
      <td className="px-4 py-3">
        <Badge className="text-xs border bg-muted text-muted-foreground border-border capitalize">
          {record.entityType.replace("_", " ")}
        </Badge>
      </td>
      <td className="px-4 py-3 text-sm text-muted-foreground">
        {record.archivedBy.name}
        <span className="text-xs ml-1.5 opacity-60">
          ({record.archivedBy.role})
        </span>
      </td>
      <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          <CalendarDays className="size-3.5 shrink-0" />
          {fmtDate(record.archivedAt)}
        </div>
      </td>
      <td className="px-4 py-3 max-w-[200px]">
        {record.archiveReason ? (
          <p
            className="text-xs text-muted-foreground italic truncate"
            title={record.archiveReason}
          >
            {record.archiveReason}
          </p>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs border-success/30 text-success hover:bg-success/10 hover:border-success/50"
          onClick={() => onRestore(record)}
          data-ocid={`btn-restore-${record.id}`}
        >
          <ArchiveRestore className="size-3.5 mr-1.5" />
          Restore
        </Button>
      </td>
    </tr>
  );
}

// ── Empty state ─────────────────────────────────────────────────────────────────

function EmptyState({ type }: { type: string }) {
  return (
    <div
      className="flex flex-col items-center justify-center py-16 text-center"
      data-ocid={`archived-empty-${type}`}
    >
      <Archive className="size-10 text-muted-foreground/20 mb-3" />
      <p className="text-sm text-muted-foreground">
        No archived {type.replace("_", " ")} records
      </p>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function ArchivedRecordsPage() {
  const { user } = useAuth();
  const { archivedRecords, restoreRecord } = useArchive();
  const { logAction } = useAudit();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<ArchivableEntityType | "all">(
    "project",
  );
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [isPageLoading, setIsPageLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setIsPageLoading(false), 500);
    return () => clearTimeout(t);
  }, []);

  // Filter records by active tab + search + date range
  const filtered = useMemo(() => {
    return archivedRecords.filter((r) => {
      if (activeTab !== "all" && r.entityType !== activeTab) return false;
      if (
        search &&
        !r.entityName.toLowerCase().includes(search.toLowerCase()) &&
        !r.entityId.toLowerCase().includes(search.toLowerCase())
      )
        return false;
      if (dateFrom && r.archivedAt < dateFrom) return false;
      if (dateTo && r.archivedAt > `${dateTo}T23:59:59`) return false;
      return true;
    });
  }, [archivedRecords, activeTab, search, dateFrom, dateTo]);

  // Counts per tab for badges
  const countByType = useMemo(() => {
    const counts: Partial<Record<ArchivableEntityType, number>> = {};
    for (const r of archivedRecords) {
      counts[r.entityType] = (counts[r.entityType] ?? 0) + 1;
    }
    return counts;
  }, [archivedRecords]);

  function handleRestore(record: ArchivedRecord) {
    const restored = restoreRecord(record.id);
    if (!restored) {
      toast.error("Could not restore — record not found.");
      return;
    }

    // Re-add to appropriate queryClient cache
    const entityData = record.entityData;

    if (record.entityType === "project") {
      queryClient.setQueryData<Project[]>(["projects"], (old) => {
        const prev = old ?? [];
        if (prev.some((p) => p.id === record.entityId)) return prev;
        return [...prev, entityData as unknown as Project];
      });
    } else if (record.entityType === "team_member") {
      queryClient.setQueryData<User[]>(["users"], (old) => {
        const prev = old ?? [];
        if (prev.some((u) => u.id === record.entityId)) return prev;
        return [...prev, entityData as unknown as User];
      });
    } else if (record.entityType === "expense") {
      queryClient.setQueryData<Expense[]>(
        ["expenses", undefined, undefined],
        (old) => {
          const prev = old ?? [];
          if (prev.some((e) => e.id === record.entityId)) return prev;
          return [...prev, entityData as unknown as Expense];
        },
      );
    } else if (record.entityType === "invoice") {
      // Invoices are local state in BillingPage — nothing to rehydrate in React Query
      // Notify admin that invoice must be manually re-added
    }

    logAction(
      record.entityType === "team_member"
        ? "team_member"
        : (record.entityType as Parameters<typeof logAction>[0]),
      record.entityId,
      record.entityName,
      "restored",
      {
        id: user?.id ?? "",
        name: user?.name ?? "",
        role: user?.role ?? "admin",
      },
      user?.firmId ?? "firm-1",
    );

    toast.success("Record restored successfully");
  }

  const visibleTabs = TABS.filter(
    (t) =>
      (countByType[t.id as ArchivableEntityType] ?? 0) > 0 ||
      activeTab === t.id,
  );

  // Restrict to admin only — after all hooks
  if (!user || user.role !== "admin") {
    return (
      <AppLayout>
        <div className="flex-1 flex flex-col items-center justify-center py-24 text-center">
          <Lock className="size-12 text-muted-foreground/20 mb-4" />
          <h2 className="text-lg font-display font-semibold text-foreground mb-1">
            Access Restricted
          </h2>
          <p className="text-sm text-muted-foreground">
            This section is available to administrators only.
          </p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="flex-1 overflow-y-auto">
        {/* Header */}
        <div className="border-b border-border bg-card px-8 py-5">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center size-10 rounded-lg bg-amber-500/10 shrink-0">
              <Archive className="size-5 text-amber-500" />
            </div>
            <div>
              <h1 className="text-xl font-display font-semibold text-foreground">
                Archived Records
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {archivedRecords.length} record
                {archivedRecords.length !== 1 ? "s" : ""} archived · Admins can
                restore at any time
              </p>
            </div>
          </div>
        </div>

        <div className="px-8 py-6 space-y-5">
          {/* Filters */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Search by name or ID…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
                data-ocid="input-archive-search"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <label htmlFor="date-from" className="shrink-0">
                From
              </label>
              <Input
                id="date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 w-36 text-xs"
                data-ocid="input-archive-date-from"
              />
              <label htmlFor="date-to" className="shrink-0">
                To
              </label>
              <Input
                id="date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 w-36 text-xs"
                data-ocid="input-archive-date-to"
              />
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground underline text-xs"
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 border-b border-border flex-wrap">
            {visibleTabs.map((tab) => {
              const count = countByType[tab.id as ArchivableEntityType] ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  data-ocid={`tab-archived-${tab.id}`}
                  className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                    activeTab === tab.id
                      ? "border-accent text-accent"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                  {count > 0 && (
                    <span
                      className={`text-xs rounded-full px-1.5 py-0.5 font-semibold ${
                        activeTab === tab.id
                          ? "bg-accent text-accent-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Table */}
          <Card className="border-border">
            <CardHeader className="px-6 py-4 border-b border-border">
              <CardTitle className="text-sm font-semibold">
                {filtered.length} record{filtered.length !== 1 ? "s" : ""}{" "}
                {search || dateFrom || dateTo ? "matching filters" : "archived"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {filtered.length === 0 ? (
                <EmptyState type={activeTab} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full" data-ocid="archived-table">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Record Name
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Type
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Archived By
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Archived On
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Reason
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {isPageLoading
                        ? ["s1", "s2", "s3"].map((k) => (
                            <tr key={k} className="border-b border-border">
                              {["a", "b", "c", "d", "e", "f"].map((cell) => (
                                <td key={cell} className="px-4 py-3">
                                  <div className="shimmer h-4 rounded w-full" />
                                </td>
                              ))}
                            </tr>
                          ))
                        : filtered.map((record) => (
                            <ArchivedRow
                              key={record.id}
                              record={record}
                              onRestore={handleRestore}
                            />
                          ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}
