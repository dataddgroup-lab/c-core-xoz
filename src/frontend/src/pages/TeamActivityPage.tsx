import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useArchive } from "@/contexts/ArchiveContext";
import type { ArchivedRecord } from "@/contexts/ArchiveContext";
import { useAudit } from "@/contexts/AuditContext";
import type { AuditEntityType, AuditEntry } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import AppLayout from "@/layouts/AppLayout";
import { useNavigate } from "@tanstack/react-router";
import {
  Activity,
  AlertCircle,
  Archive,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  FileText,
  FolderOpen,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

// ── Entity config ─────────────────────────────────────────────────────────────

type EntityFilter =
  | "all"
  | "project"
  | "expense"
  | "time_entry"
  | "team_member"
  | "pto_request"
  | "contact"
  | "invoice"
  | "allocation";

type DateFilter = "today" | "7d" | "30d" | "all";

interface EntityStyle {
  icon: React.ReactNode;
  label: string;
  colorClass: string;
  dotClass: string;
}

const ENTITY_STYLES: Record<string, EntityStyle> = {
  project: {
    icon: <FolderOpen className="size-3.5" />,
    label: "Project",
    colorClass: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    dotClass: "bg-blue-400",
  },
  expense: {
    icon: <CreditCard className="size-3.5" />,
    label: "Expense",
    colorClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    dotClass: "bg-amber-400",
  },
  time_entry: {
    icon: <Clock className="size-3.5" />,
    label: "Time Entry",
    colorClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    dotClass: "bg-emerald-400",
  },
  team_member: {
    icon: <Users className="size-3.5" />,
    label: "Team Member",
    colorClass: "bg-violet-500/15 text-violet-400 border-violet-500/30",
    dotClass: "bg-violet-400",
  },
  pto_request: {
    icon: <Activity className="size-3.5" />,
    label: "PTO Request",
    colorClass: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
    dotClass: "bg-cyan-400",
  },
  contact: {
    icon: <FileText className="size-3.5" />,
    label: "Contact",
    colorClass: "bg-pink-500/15 text-pink-400 border-pink-500/30",
    dotClass: "bg-pink-400",
  },
  invoice: {
    icon: <FileText className="size-3.5" />,
    label: "Invoice",
    colorClass: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    dotClass: "bg-orange-400",
  },
  allocation: {
    icon: <Activity className="size-3.5" />,
    label: "Allocation",
    colorClass: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
    dotClass: "bg-indigo-400",
  },
};

const ACTION_STYLES: Record<string, { label: string; colorClass: string }> = {
  created: {
    label: "created",
    colorClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  },
  updated: {
    label: "updated",
    colorClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  },
  archived: {
    label: "archived",
    colorClass: "bg-red-500/15 text-red-400 border-red-500/30",
  },
  restored: {
    label: "restored",
    colorClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  },
  deleted: {
    label: "deleted",
    colorClass: "bg-red-500/15 text-red-400 border-red-500/30",
  },
  approved: {
    label: "approved",
    colorClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  },
  rejected: {
    label: "rejected",
    colorClass: "bg-red-500/15 text-red-400 border-red-500/30",
  },
  submitted: {
    label: "submitted",
    colorClass: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  },
  invited: {
    label: "invited",
    colorClass: "bg-violet-500/15 text-violet-400 border-violet-500/30",
  },
  accepted: {
    label: "accepted",
    colorClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} minutes ago`;
  if (hours < 24) return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
  if (days === 1) {
    const t = new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `Yesterday at ${t}`;
  }
  return new Date(iso).toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function actorInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

// ── Shimmer skeleton ──────────────────────────────────────────────────────────

function ActivitySkeleton() {
  return (
    <div className="space-y-3 p-4">
      {["sk1", "sk2", "sk3", "sk4", "sk5", "sk6", "sk7", "sk8"].map((sk) => (
        <div
          key={sk}
          className="flex items-start gap-4 p-4 rounded-xl border border-border bg-card/40"
        >
          <Skeleton className="size-9 rounded-xl shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-5 rounded-full" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
            <Skeleton className="h-3 w-56" />
            <div className="flex gap-1.5">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-5 w-28 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-3 w-20 shrink-0" />
        </div>
      ))}
    </div>
  );
}

// ── Activity feed entry ───────────────────────────────────────────────────────

function ActivityEntry({
  entry,
  index,
}: {
  entry: AuditEntry;
  index: number;
}) {
  const navigate = useNavigate();
  const entityStyle = ENTITY_STYLES[entry.entityType] ?? ENTITY_STYLES.contact;
  const actionStyle = ACTION_STYLES[entry.action] ?? ACTION_STYLES.updated;

  const handleRecordClick = () => {
    if (entry.entityType === "project") {
      navigate({ to: "/projects" });
    } else if (entry.entityType === "expense") {
      navigate({ to: "/expenses" });
    } else if (entry.entityType === "team_member") {
      navigate({ to: "/team" });
    } else if (entry.entityType === "pto_request") {
      navigate({ to: "/pto" });
    } else if (entry.entityType === "invoice") {
      navigate({ to: "/billing" });
    } else if (entry.entityType === "allocation") {
      navigate({ to: "/resources" });
    }
  };

  const isNavigable = [
    "project",
    "expense",
    "team_member",
    "pto_request",
    "invoice",
    "allocation",
  ].includes(entry.entityType);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.03, 0.6) }}
      className="group flex items-start gap-4 p-4 rounded-xl border border-border bg-card/40 hover:bg-card/70 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
      data-ocid={`activity-entry-${entry.id}`}
    >
      {/* Entity icon badge */}
      <div
        className={`flex items-center justify-center size-9 rounded-xl border shrink-0 ${entityStyle.colorClass}`}
      >
        {entityStyle.icon}
      </div>

      <div className="flex-1 min-w-0">
        {/* Top row: actor + action + record */}
        <div className="flex flex-wrap items-center gap-2 mb-1.5">
          {/* Actor avatar */}
          <div className="flex items-center justify-center size-5 rounded-full bg-gradient-to-br from-accent/60 to-primary/60 shrink-0">
            <span className="text-[9px] font-bold text-foreground">
              {actorInitials(entry.actor.name)}
            </span>
          </div>

          <span className="text-sm font-semibold text-foreground truncate max-w-[140px]">
            {entry.actor.name}
          </span>

          <Badge
            variant="outline"
            className="text-[10px] px-1.5 py-0 h-4 capitalize text-muted-foreground border-border"
          >
            {entry.actor.role.replace("_", " ")}
          </Badge>

          <span className="text-muted-foreground text-xs">·</span>

          <Badge
            variant="outline"
            className={`text-[10px] px-1.5 py-0 h-4 border ${actionStyle.colorClass}`}
          >
            {actionStyle.label}
          </Badge>

          {/* Record name */}
          {isNavigable ? (
            <button
              type="button"
              onClick={handleRecordClick}
              className="text-sm text-accent hover:text-accent/80 hover:underline underline-offset-2 truncate max-w-[200px] transition-colors"
              data-ocid={`activity-record-link-${entry.id}`}
            >
              {entry.entityName}
            </button>
          ) : (
            <span className="text-sm text-foreground/80 truncate max-w-[200px]">
              {entry.entityName}
            </span>
          )}

          {/* Entity type badge */}
          <Badge
            variant="outline"
            className={`text-[10px] px-1.5 py-0 h-4 border ${entityStyle.colorClass} hidden sm:inline-flex`}
          >
            {entityStyle.label}
          </Badge>
        </div>

        {/* Field changes */}
        {entry.fieldChanges.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {entry.fieldChanges.map((fc) => (
              <span
                key={`${fc.field}-${fc.oldValue}-${fc.newValue}`}
                className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-muted/60 border border-border text-muted-foreground font-mono"
              >
                <span className="text-muted-foreground font-medium">
                  {fc.field}:
                </span>
                {fc.oldValue && (
                  <>
                    <span className="line-through text-destructive/70">
                      {fc.oldValue}
                    </span>
                    <span className="text-muted-foreground">→</span>
                  </>
                )}
                <span className="text-accent">{fc.newValue}</span>
              </span>
            ))}
          </div>
        )}

        {/* Notes */}
        {entry.notes && (
          <p className="mt-1.5 text-xs text-muted-foreground italic line-clamp-1">
            "{entry.notes}"
          </p>
        )}
      </div>

      {/* Timestamp */}
      <span className="text-xs text-muted-foreground shrink-0 mt-0.5 whitespace-nowrap">
        {relativeTime(entry.timestamp)}
      </span>
    </motion.div>
  );
}

// ── Archived contacts section ─────────────────────────────────────────────────

function ArchivedContactsSection() {
  const { getArchivedByType, restoreRecord } = useArchive();
  const { logAction } = useAudit();
  const { user } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);

  const archivedContacts = getArchivedByType("contact");

  const allSelected =
    archivedContacts.length > 0 &&
    archivedContacts.every((c) => selected.has(c.id));

  const toggleAll = () => {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(archivedContacts.map((c) => c.id)));
    }
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkRestore = () => {
    const count = selected.size;
    for (const id of selected) {
      const rec = archivedContacts.find((c) => c.id === id);
      restoreRecord(id);
      if (rec && user) {
        logAction(
          "contact",
          rec.entityId,
          rec.entityName,
          "restored",
          { id: user.id, name: user.name, role: user.role },
          user.firmId,
          "Bulk restored from Team Activity Dashboard",
        );
      }
    }
    setSelected(new Set());
    setConfirmOpen(false);
    toast.success(
      `${count} contact${count !== 1 ? "s" : ""} restored successfully`,
    );
  };

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        data-ocid="btn-toggle-archived-contacts"
        className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-border bg-card/40 hover:bg-card/70 transition-all duration-200 text-sm font-semibold text-foreground"
      >
        <div className="flex items-center gap-2">
          <Archive className="size-4 text-muted-foreground" />
          <span>Archived Contacts</span>
          {archivedContacts.length > 0 && (
            <Badge
              variant="outline"
              className="ml-1 text-xs border-border text-muted-foreground"
            >
              {archivedContacts.length}
            </Badge>
          )}
        </div>
        {expanded ? (
          <ChevronUp className="size-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 text-muted-foreground" />
        )}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-xl border border-border bg-card/40 overflow-hidden">
              {archivedContacts.length === 0 ? (
                <div className="py-12 flex flex-col items-center gap-3 text-muted-foreground">
                  <Archive className="size-8 opacity-60" />
                  <p className="text-sm">No archived contacts</p>
                </div>
              ) : (
                <>
                  {/* Header row */}
                  <div className="flex items-center gap-4 px-4 py-3 border-b border-border bg-muted/20 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={toggleAll}
                      data-ocid="checkbox-select-all-contacts"
                      aria-label="Select all archived contacts"
                    />
                    <span className="flex-1">Contact</span>
                    <span className="w-32 hidden sm:block">Archived By</span>
                    <span className="w-28 hidden md:block">Archived</span>
                    <span className="flex-1 hidden lg:block">Reason</span>
                  </div>

                  {/* Rows */}
                  {archivedContacts.map((contact: ArchivedRecord) => (
                    <div
                      key={contact.id}
                      className="flex items-center gap-4 px-4 py-3 border-b border-border last:border-0 hover:bg-muted/10 transition-colors text-sm"
                      data-ocid={`archived-contact-row-${contact.id}`}
                    >
                      <Checkbox
                        checked={selected.has(contact.id)}
                        onCheckedChange={() => toggleOne(contact.id)}
                        aria-label={`Select ${contact.entityName}`}
                      />
                      <span className="flex-1 font-medium text-foreground truncate">
                        {contact.entityName}
                      </span>
                      <span className="w-32 hidden sm:block text-muted-foreground truncate">
                        {contact.archivedBy.name}
                      </span>
                      <span className="w-28 hidden md:block text-muted-foreground text-xs">
                        {new Date(contact.archivedAt).toLocaleDateString()}
                      </span>
                      <span className="flex-1 hidden lg:block text-muted-foreground text-xs truncate italic">
                        {contact.archiveReason ?? "—"}
                      </span>
                    </div>
                  ))}

                  {/* Footer with restore button */}
                  {selected.size > 0 && (
                    <div className="px-4 py-3 border-t border-border bg-muted/20 flex justify-end">
                      <Button
                        size="sm"
                        onClick={() => setConfirmOpen(true)}
                        data-ocid="btn-bulk-restore-contacts"
                        className="gap-2"
                      >
                        <RefreshCw className="size-3.5" />
                        Restore Selected ({selected.size})
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmation dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent data-ocid="modal-confirm-bulk-restore">
          <DialogHeader>
            <DialogTitle>
              Restore {selected.size} Contact{selected.size !== 1 ? "s" : ""}?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            The selected contacts will be restored to the active contacts list
            and become visible across all views. This action is logged.
          </p>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              data-ocid="btn-cancel-restore"
            >
              Cancel
            </Button>
            <Button
              onClick={handleBulkRestore}
              data-ocid="btn-confirm-bulk-restore"
            >
              Restore {selected.size} Contact{selected.size !== 1 ? "s" : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function TeamActivityPage() {
  const { user } = useAuth();
  const { entries } = useAudit();
  const { getArchivedByType } = useArchive();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState<EntityFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");

  // Simulate brief shimmer load
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(t);
  }, []);

  // Redirect if not admin
  const navigate = useNavigate();
  useEffect(() => {
    if (user && (user.role as string) !== "admin") {
      navigate({ to: "/dashboard" });
    }
  }, [user, navigate]);

  const archivedContacts = getArchivedByType("contact");
  const hasArchivedContacts = archivedContacts.length > 0;

  const filtered = useMemo(() => {
    let list = [...entries]
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      )
      .slice(0, 200);

    // Date filter
    if (dateFilter !== "all") {
      const cutoff = new Date();
      if (dateFilter === "today") cutoff.setHours(0, 0, 0, 0);
      else if (dateFilter === "7d") cutoff.setDate(cutoff.getDate() - 7);
      else if (dateFilter === "30d") cutoff.setDate(cutoff.getDate() - 30);
      list = list.filter((e) => new Date(e.timestamp) >= cutoff);
    }

    // Entity filter
    if (entityFilter !== "all") {
      list = list.filter(
        (e) => (e.entityType as string) === (entityFilter as string),
      );
    }

    // Search
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (e) =>
          e.actor.name.toLowerCase().includes(q) ||
          e.entityName.toLowerCase().includes(q),
      );
    }

    return list;
  }, [entries, search, entityFilter, dateFilter]);

  const entityFilterOptions: { value: EntityFilter; label: string }[] = [
    { value: "all", label: "All Types" },
    { value: "project", label: "Projects" },
    { value: "expense", label: "Expenses" },
    { value: "time_entry", label: "Time Entries" },
    { value: "team_member", label: "Team Members" },
    { value: "pto_request", label: "PTO Requests" },
    { value: "contact", label: "Contacts" },
    { value: "invoice", label: "Invoices" },
    { value: "allocation", label: "Allocations" },
  ];

  const dateFilterOptions: { value: DateFilter; label: string }[] = [
    { value: "today", label: "Today" },
    { value: "7d", label: "Last 7 Days" },
    { value: "30d", label: "Last 30 Days" },
    { value: "all", label: "All Time" },
  ];

  return (
    <AppLayout>
      <div className="flex-1 overflow-y-auto">
        {/* Gradient header bar */}
        <div className="relative overflow-hidden bg-card border-b border-border px-6 pt-6 pb-5">
          <div className="absolute inset-0 bg-gradient-to-r from-accent/5 via-primary/5 to-transparent pointer-events-none" />
          <div className="absolute top-0 right-0 w-64 h-full bg-gradient-to-l from-accent/5 to-transparent pointer-events-none" />

          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="relative"
          >
            <div className="flex items-center gap-3 mb-1">
              <div className="flex items-center justify-center size-9 rounded-xl bg-accent/20 border border-accent/30">
                <Activity className="size-4 text-accent" />
              </div>
              <div>
                <h1 className="text-xl font-bold font-display text-foreground tracking-tight">
                  Team Activity
                </h1>
                <p className="text-sm text-muted-foreground">
                  All changes across your organization, in real time
                </p>
              </div>
            </div>
          </motion.div>

          {/* Filters */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
            className="relative flex flex-wrap items-center gap-2 mt-4"
          >
            {/* Search */}
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search by actor or record..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-8 text-sm bg-background/50 border-border"
                data-ocid="input-activity-search"
              />
            </div>

            {/* Entity type filter */}
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value as EntityFilter)}
              data-ocid="select-entity-filter"
              className="h-8 rounded-md border border-border bg-background/50 px-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring transition-colors"
            >
              {entityFilterOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            {/* Date range filter */}
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilter)}
              data-ocid="select-date-filter"
              className="h-8 rounded-md border border-border bg-background/50 px-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring transition-colors"
            >
              {dateFilterOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            {/* Bulk restore shortcut */}
            {hasArchivedContacts && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-xs border-pink-500/30 text-pink-400 hover:bg-pink-500/10"
                onClick={() => {
                  const el = document.getElementById(
                    "archived-contacts-section",
                  );
                  el?.scrollIntoView({ behavior: "smooth" });
                }}
                data-ocid="btn-scroll-to-archived-contacts"
              >
                <Archive className="size-3" />
                Bulk Restore Contacts ({archivedContacts.length})
              </Button>
            )}
          </motion.div>
        </div>

        {/* Content area */}
        <div className="p-4 max-w-5xl mx-auto w-full">
          {loading ? (
            <ActivitySkeleton />
          ) : filtered.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center justify-center py-24 gap-4 text-muted-foreground"
              data-ocid="empty-state-activity"
            >
              <div className="size-16 rounded-2xl bg-muted/40 border border-border flex items-center justify-center">
                <AlertCircle className="size-7 opacity-60" />
              </div>
              <div className="text-center">
                <p className="text-base font-semibold text-muted-foreground">
                  No activity found
                </p>
                <p className="text-sm mt-1">
                  Try adjusting your filters or search query.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setEntityFilter("all");
                  setDateFilter("all");
                }}
                data-ocid="btn-clear-filters"
              >
                Clear filters
              </Button>
            </motion.div>
          ) : (
            <div className="space-y-2">
              {/* Result count */}
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs text-muted-foreground">
                  Showing{" "}
                  <span className="font-semibold text-foreground">
                    {filtered.length}
                  </span>{" "}
                  {filtered.length === 1 ? "entry" : "entries"}
                </p>
                {(search || entityFilter !== "all" || dateFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setEntityFilter("all");
                      setDateFilter("all");
                    }}
                    className="text-xs text-accent hover:underline"
                    data-ocid="btn-clear-filters-inline"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {filtered.map((entry: AuditEntry, index: number) => (
                <ActivityEntry key={entry.id} entry={entry} index={index} />
              ))}
            </div>
          )}

          {/* Archived contacts section */}
          <div id="archived-contacts-section">
            <ArchivedContactsSection />
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
