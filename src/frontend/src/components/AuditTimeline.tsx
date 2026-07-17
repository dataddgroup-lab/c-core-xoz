import ProjectLink from "@/components/ProjectLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type AuditEntityType,
  type AuditEntry,
  useAudit,
} from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import {
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  History,
  Mail,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";

// ─── Props ─────────────────────────────────────────────────────────────────────

export interface AuditTimelineProps {
  entityType: AuditEntityType;
  entityId: string;
  title?: string;
  maxHeight?: string;
  showFilters?: boolean;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  if (hours < 24) return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
  if (days < 7) return `${days} day${days !== 1 ? "s" : ""} ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} week${weeks !== 1 ? "s" : ""} ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months !== 1 ? "s" : ""} ago`;
}

function actorInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

// Action → dot color (OKLCH tokens only)
const ACTION_DOT: Record<AuditEntry["action"], string> = {
  created: "bg-accent",
  updated: "bg-muted-foreground",
  deleted: "bg-destructive",
  archived: "bg-destructive",
  restored: "bg-success",
  approved: "bg-success",
  submitted: "bg-accent",
  rejected: "bg-destructive",
  invited: "bg-accent",
  accepted: "bg-success",
  data_export: "bg-accent",
  data_restore: "bg-warning",
};

// Action → badge colors
const ACTION_BADGE: Record<AuditEntry["action"], string> = {
  created: "bg-accent/15 text-accent border-accent/25",
  updated: "bg-muted text-muted-foreground border-border",
  deleted: "bg-destructive/15 text-destructive border-destructive/25",
  archived: "bg-destructive/10 text-destructive border-destructive/20",
  restored: "bg-success/15 text-success border-success/25",
  approved: "bg-success/15 text-success border-success/25",
  submitted: "bg-accent/15 text-accent border-accent/25",
  rejected: "bg-destructive/15 text-destructive border-destructive/25",
  invited: "bg-accent/15 text-accent border-accent/25",
  accepted: "bg-success/15 text-success border-success/25",
  data_export: "bg-accent/15 text-accent border-accent/25",
  data_restore: "bg-warning/15 text-warning border-warning/25",
};

// Action → icon
function ActionIcon({ action }: { action: AuditEntry["action"] }) {
  const cls = "size-3";
  if (action === "created") return <Plus className={cls} />;
  if (action === "deleted") return <Trash2 className={cls} />;
  if (action === "archived") return <Archive className={cls} />;
  if (action === "restored") return <RotateCcw className={cls} />;
  if (action === "approved" || action === "accepted")
    return <Check className={cls} />;
  if (action === "rejected") return <X className={cls} />;
  if (action === "submitted") return <Clock className={cls} />;
  if (action === "invited") return <Mail className={cls} />;
  return <History className={cls} />;
}

const ACTION_LABEL: Record<AuditEntry["action"], string> = {
  created: "Created",
  updated: "Updated",
  deleted: "Deleted",
  archived: "Archived",
  restored: "Restored",
  approved: "Approved",
  submitted: "Submitted",
  rejected: "Rejected",
  invited: "Invited",
  accepted: "Accepted",
  data_export: "Data Export",
  data_restore: "Data Restore",
};

// Avatar background from name hash
const AVATAR_COLORS = [
  "bg-accent/20 text-accent",
  "bg-primary/20 text-primary",
  "bg-success/20 text-success",
  "bg-warning/20 text-warning",
];
function avatarColor(name: string): string {
  const n = name.charCodeAt(0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[n];
}

// ─── FieldChangesTable ─────────────────────────────────────────────────────────

function FieldChangesTable({
  changes,
}: { changes: AuditEntry["fieldChanges"] }) {
  if (!changes || changes.length === 0) return null;
  return (
    <div className="mt-2 rounded-md border border-border overflow-hidden">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-muted/40 border-b border-border">
            <th className="text-left px-3 py-1.5 font-semibold text-muted-foreground w-1/3">
              Field
            </th>
            <th className="text-left px-3 py-1.5 font-semibold text-muted-foreground w-[30%]">
              Before
            </th>
            <th className="px-2 py-1.5 text-muted-foreground text-center">→</th>
            <th className="text-left px-3 py-1.5 font-semibold text-muted-foreground">
              After
            </th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c) => (
            <tr
              key={c.field}
              className="border-b border-border/50 last:border-0"
            >
              <td className="px-3 py-2 font-medium text-foreground/80">
                {c.field}
              </td>
              <td className="px-3 py-2 text-destructive/70 line-through">
                {c.oldValue ?? (
                  <span className="text-muted-foreground no-underline not-italic">
                    —
                  </span>
                )}
              </td>
              <td className="px-2 py-2 text-muted-foreground text-center">→</td>
              <td className="px-3 py-2 text-success font-medium">
                {c.newValue ?? "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── TimelineItem ──────────────────────────────────────────────────────────────

function TimelineItem({
  entry,
  isLast,
}: { entry: AuditEntry; isLast: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const hasChanges = entry.fieldChanges.length > 0;
  const hasNotes = !!entry.notes;

  return (
    <div className="relative flex gap-4">
      {/* Vertical line */}
      {!isLast && (
        <div className="absolute left-[19px] top-10 bottom-0 w-px bg-border" />
      )}

      {/* Dot */}
      <div className="relative z-10 flex flex-col items-center shrink-0">
        <div
          className={cn(
            "size-5 rounded-full flex items-center justify-center ring-2 ring-background mt-2.5",
            ACTION_DOT[entry.action],
          )}
        >
          <ActionIcon action={entry.action} />
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 pb-6">
        {/* Row 1: actor + badge + timestamp */}
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Avatar */}
            <span
              className={cn(
                "size-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0",
                avatarColor(entry.actor.name),
              )}
              title={entry.actor.name}
            >
              {actorInitials(entry.actor.name)}
            </span>

            {/* Actor name */}
            <div className="min-w-0">
              <span className="text-sm font-semibold text-foreground truncate">
                {entry.actor.name}
              </span>
              {/* Entity name — muted subtitle, with ProjectLink for project entities */}
              <p className="text-xs text-muted-foreground truncate">
                {entry.entityType === "project" ? (
                  <ProjectLink
                    projectId={entry.entityId}
                    projectName={entry.entityName}
                    className="text-xs"
                  />
                ) : (
                  entry.entityName
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Action badge */}
            <Badge
              className={cn(
                "text-xs border flex items-center gap-1",
                ACTION_BADGE[entry.action],
              )}
            >
              <ActionIcon action={entry.action} />
              {ACTION_LABEL[entry.action]}
            </Badge>

            {/* Timestamp */}
            <span
              className="text-xs text-muted-foreground cursor-help"
              title={new Date(entry.timestamp).toISOString()}
            >
              {relativeTime(entry.timestamp)}
            </span>
          </div>
        </div>

        {/* Expandable field changes + notes */}
        {(hasChanges || hasNotes) && (
          <div className="mt-2">
            <button
              type="button"
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setExpanded((v) => !v)}
              data-ocid={`audit-expand-${entry.id}`}
            >
              {expanded ? (
                <ChevronDown className="size-3" />
              ) : (
                <ChevronRight className="size-3" />
              )}
              {hasChanges
                ? `${entry.fieldChanges.length} field change${entry.fieldChanges.length !== 1 ? "s" : ""}`
                : "Details"}
              {hasNotes && !hasChanges && " · with notes"}
            </button>

            {expanded && (
              <div className="mt-2 space-y-2">
                {hasChanges && (
                  <FieldChangesTable changes={entry.fieldChanges} />
                )}
                {hasNotes && (
                  <blockquote className="border-l-2 border-accent/40 pl-3 py-1 text-xs text-muted-foreground italic">
                    &ldquo;{entry.notes}&rdquo;
                  </blockquote>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── All action options for filter select ──────────────────────────────────────

const ALL_ACTIONS: Array<{
  value: AuditEntry["action"] | "all";
  label: string;
}> = [
  { value: "all", label: "All Actions" },
  { value: "created", label: "Created" },
  { value: "updated", label: "Updated" },
  { value: "submitted", label: "Submitted" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "archived", label: "Archived" },
  { value: "restored", label: "Restored" },
  { value: "invited", label: "Invited" },
  { value: "accepted", label: "Accepted" },
  { value: "deleted", label: "Deleted" },
];

// ─── AuditTimeline ─────────────────────────────────────────────────────────────

export function AuditTimeline({
  entityType,
  entityId,
  title = "Change History",
  maxHeight = "400px",
  showFilters = true,
}: AuditTimelineProps) {
  const { getEntriesForEntity } = useAudit();
  const { user } = useAuth();
  const isStaff = user?.role === "staff";

  const [searchUser, setSearchUser] = useState("");
  const [filterAction, setFilterAction] = useState<
    AuditEntry["action"] | "all"
  >("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const rawEntries = getEntriesForEntity(entityType, entityId);

  // Role filter: staff can only see their own changes
  const roleFiltered = isStaff
    ? rawEntries.filter((e) => e.actor.id === user?.id)
    : rawEntries;

  // Apply search/action/date filters
  const filtered = roleFiltered.filter((e) => {
    if (
      searchUser &&
      !e.actor.name.toLowerCase().includes(searchUser.toLowerCase())
    ) {
      return false;
    }
    if (filterAction !== "all" && e.action !== filterAction) {
      return false;
    }
    if (fromDate) {
      const from = new Date(fromDate).getTime();
      if (new Date(e.timestamp).getTime() < from) return false;
    }
    if (toDate) {
      const to = new Date(toDate).getTime() + 86400000; // inclusive end
      if (new Date(e.timestamp).getTime() > to) return false;
    }
    return true;
  });

  const hasActiveFilters = !!(
    searchUser ||
    filterAction !== "all" ||
    fromDate ||
    toDate
  );

  function clearFilters() {
    setSearchUser("");
    setFilterAction("all");
    setFromDate("");
    setToDate("");
  }

  return (
    <div className="space-y-4" data-ocid={`audit-timeline-${entityId}`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" />
          <h4 className="text-sm font-semibold text-foreground">{title}</h4>
          {rawEntries.length > 0 && (
            <span className="text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full">
              {roleFiltered.length}
            </span>
          )}
        </div>
        {hasActiveFilters && (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 text-xs text-muted-foreground hover:text-foreground px-2"
            onClick={clearFilters}
            data-ocid="btn-audit-clear-filters"
          >
            <X className="size-3 mr-1" />
            Clear filters
          </Button>
        )}
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Input
            placeholder="Search by person…"
            value={searchUser}
            onChange={(e) => setSearchUser(e.target.value)}
            className="h-8 text-xs"
            data-ocid="audit-filter-user"
          />
          <Select
            value={filterAction}
            onValueChange={(v) =>
              setFilterAction(v as AuditEntry["action"] | "all")
            }
          >
            <SelectTrigger
              className="h-8 text-xs"
              data-ocid="audit-filter-action"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ALL_ACTIONS.map((a) => (
                <SelectItem key={a.value} value={a.value} className="text-xs">
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-8 text-xs"
            title="From date"
            data-ocid="audit-filter-from"
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-8 text-xs"
            title="To date"
            data-ocid="audit-filter-to"
          />
        </div>
      )}

      {/* Timeline */}
      <div className="overflow-y-auto pr-1" style={{ maxHeight }}>
        {filtered.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center py-10 text-center"
            data-ocid="audit-empty"
          >
            <History className="size-8 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">
              {rawEntries.length === 0
                ? "No changes recorded yet"
                : "No changes match your filters"}
            </p>
            {hasActiveFilters && (
              <Button
                size="sm"
                variant="ghost"
                className="mt-2 text-xs text-muted-foreground"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-0">
            {filtered.map((entry, idx) => (
              <TimelineItem
                key={entry.id}
                entry={entry}
                isLast={idx === filtered.length - 1}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
