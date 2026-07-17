// TeamReview — PM/Admin team time review panel
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Project, ResourceAllocation } from "@/hooks/useBackend";
import {
  CheckCircle,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  DAY_LABELS,
  formatDateKey,
  getCellKey,
  getRowHours,
} from "./timeTypes";
import type { WeekEntries } from "./timeTypes";

interface TeamMember {
  id: string;
  name: string;
  title: string;
  avatar: string;
}

type MemberStatus = "not_started" | "in_progress" | "submitted" | "approved";

function getMemberStatus(
  memberId: string,
  dates: Date[],
  entries: WeekEntries,
): MemberStatus {
  // Mock logic: determine status from entry state
  const totalHours = dates.reduce((sum, date) => {
    const dayKey = formatDateKey(date);
    const projectKeys = Array.from(entries.keys()).filter((k) =>
      k.endsWith(`:${dayKey}`),
    );
    return (
      sum + projectKeys.reduce((s, k) => s + (entries.get(k)?.hours ?? 0), 0)
    );
  }, 0);

  // Simulate: different users have different statuses
  if (memberId === "user-1") return "approved";
  if (memberId === "user-2") return "submitted";
  if (memberId === "user-3")
    return totalHours > 0 ? "in_progress" : "not_started";
  return totalHours > 0 ? "in_progress" : "not_started";
}

const STATUS_CONFIG: Record<
  MemberStatus,
  { label: string; className: string }
> = {
  not_started: {
    label: "Not Started",
    className: "bg-destructive/15 text-destructive border-destructive/30",
  },
  in_progress: {
    label: "In Progress",
    className: "bg-warning/15 text-warning border-warning/30",
  },
  submitted: {
    label: "Submitted",
    className: "bg-accent/15 text-accent border-accent/30",
  },
  approved: {
    label: "Approved",
    className: "bg-success/15 text-success border-success/30",
  },
};

interface TeamReviewProps {
  dates: Date[];
  projects: Project[];
  allocationByProject: Map<string, ResourceAllocation>;
  entries: WeekEntries; // for current user, but we'll fake team entries
}

// Fake team entries for demo
function buildTeamEntries(memberId: string, dates: Date[]): WeekEntries {
  const map: WeekEntries = new Map();
  const seeds: Array<{
    rowId: string;
    dayOffset: number;
    hours: number;
    notes: string;
  }> = [];

  if (memberId === "user-1") {
    seeds.push(
      { rowId: "proj-2", dayOffset: 0, hours: 3, notes: "Principal QA review" },
      {
        rowId: "proj-3",
        dayOffset: 1,
        hours: 2,
        notes: "Executive client meeting",
      },
      { rowId: "cat-1", dayOffset: 0, hours: 1.5, notes: "Leadership sync" },
    );
  } else if (memberId === "user-2") {
    seeds.push(
      {
        rowId: "proj-1",
        dayOffset: 0,
        hours: 3,
        notes: "Reviewed RFIs #14-18",
      },
      {
        rowId: "proj-3",
        dayOffset: 1,
        hours: 4,
        notes: "Client coordination call",
      },
      {
        rowId: "proj-3",
        dayOffset: 2,
        hours: 3.5,
        notes: "Budget reconciliation",
      },
    );
  } else if (memberId === "user-3") {
    seeds.push(
      {
        rowId: "proj-1",
        dayOffset: 0,
        hours: 6,
        notes: "Technical analysis and documentation",
      },
      {
        rowId: "proj-1",
        dayOffset: 1,
        hours: 4,
        notes: "Facade material selections",
      },
      {
        rowId: "proj-2",
        dayOffset: 2,
        hours: 5,
        notes: "Construction document updates",
      },
    );
  }

  for (const seed of seeds) {
    if (seed.dayOffset >= dates.length) continue;
    const dateKey = formatDateKey(dates[seed.dayOffset]);
    map.set(getCellKey(seed.rowId, dateKey), {
      hours: seed.hours,
      notes: seed.notes,
    });
  }
  return map;
}

const TEAM_MEMBERS: TeamMember[] = [
  {
    id: "user-1",
    name: "Alexandra Reid",
    title: "Principal / Owner",
    avatar: "AR",
  },
  { id: "user-2", name: "Marcus Chen", title: "Project Manager", avatar: "MC" },
  {
    id: "user-3",
    name: "Sofia Alvarez",
    title: "Senior Architect",
    avatar: "SA",
  },
];

interface TeamMemberRowProps {
  member: TeamMember;
  status: MemberStatus;
  hoursLogged: number;
  lastEntry: string;
  dates: Date[];
  projects: Project[];
  memberEntries: WeekEntries;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}

function TeamMemberRow({
  member,
  status,
  hoursLogged,
  lastEntry,
  dates,
  projects,
  memberEntries,
  onApprove,
  onReject,
}: TeamMemberRowProps) {
  const [expanded, setExpanded] = useState(false);
  const cfg = STATUS_CONFIG[status];

  return (
    <div
      className="border border-border/50 rounded-lg overflow-hidden"
      data-ocid={`team-row-${member.id}`}
    >
      <button
        type="button"
        className="w-full flex items-center gap-3 px-4 py-3 bg-card hover:bg-muted/10 cursor-pointer transition-colors text-left"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        {/* Avatar */}
        <div className="size-8 rounded-full bg-accent/20 flex items-center justify-center text-xs font-bold text-accent shrink-0">
          {member.avatar}
        </div>

        {/* Name + title */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground truncate">
            {member.name}
          </p>
          <p className="text-xs text-muted-foreground truncate">
            {member.title}
          </p>
        </div>

        {/* Status badge */}
        <Badge
          variant="outline"
          className={`text-[10px] px-2 py-0.5 border ${cfg.className}`}
        >
          {cfg.label}
        </Badge>

        {/* Hours */}
        <span className="text-sm font-bold text-foreground w-12 text-right">
          {hoursLogged}h
        </span>

        {/* Last entry */}
        <span className="text-xs text-muted-foreground w-20 text-right hidden sm:block">
          {lastEntry}
        </span>

        {/* Approve / Reject — only for submitted */}
        {status === "submitted" && (
          <div className="flex gap-1.5 ml-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onApprove(member.id);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.stopPropagation();
                  onApprove(member.id);
                }
              }}
              className="size-7 rounded-full bg-success/20 hover:bg-success/30 flex items-center justify-center transition-colors"
              aria-label="Approve"
              data-ocid={`approve-${member.id}`}
            >
              <CheckCircle className="size-3.5 text-success" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReject(member.id);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.stopPropagation();
                  onReject(member.id);
                }
              }}
              className="size-7 rounded-full bg-destructive/20 hover:bg-destructive/30 flex items-center justify-center transition-colors"
              aria-label="Reject"
              data-ocid={`reject-${member.id}`}
            >
              <XCircle className="size-3.5 text-destructive" />
            </button>
          </div>
        )}

        <ChevronRight
          className={`size-4 text-muted-foreground transition-transform shrink-0 ${expanded ? "rotate-90" : ""}`}
        />
      </button>

      {/* Expanded mini grid */}
      {expanded && (
        <div className="border-t border-border/50 bg-muted/5 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/30">
                <th className="text-left px-4 py-2 text-muted-foreground font-medium">
                  Project
                </th>
                {dates.map((d, i) => (
                  <th
                    key={formatDateKey(d)}
                    className="text-center px-2 py-2 text-muted-foreground font-medium w-14"
                  >
                    {DAY_LABELS[i]} {d.getDate()}
                  </th>
                ))}
                <th className="text-center px-2 py-2 text-muted-foreground font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {projects.map((proj) => {
                const rowHours = dates.map(
                  (d) =>
                    memberEntries.get(getCellKey(proj.id, formatDateKey(d)))
                      ?.hours ?? 0,
                );
                const total = rowHours.reduce((s, h) => s + h, 0);
                if (total === 0) return null;
                return (
                  <tr
                    key={proj.id}
                    className="border-b border-border/20 hover:bg-muted/10"
                  >
                    <td className="px-4 py-2 font-medium text-foreground truncate max-w-[140px]">
                      {proj.name}
                    </td>
                    {rowHours.map((h, i) => (
                      <td
                        key={`${proj.id}-day-${i}`}
                        className={`text-center px-2 py-2 ${h > 0 ? "text-foreground font-medium" : "text-muted-foreground"}`}
                      >
                        {h > 0 ? `${h}h` : "—"}
                      </td>
                    ))}
                    <td className="text-center px-2 py-2 font-bold text-foreground">
                      {total}h
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function TeamReview({
  dates,
  projects,
  allocationByProject: _alloc,
  entries: _entries,
}: TeamReviewProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [approvedIds, setApprovedIds] = useState<Set<string>>(new Set());
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(new Set());

  function handleApprove(id: string) {
    setApprovedIds((prev) => new Set([...prev, id]));
    toast.success(
      `Time approved for ${TEAM_MEMBERS.find((m) => m.id === id)?.name}`,
    );
  }

  function handleReject(id: string) {
    setRejectedIds((prev) => new Set([...prev, id]));
    toast.error(
      `Time rejected for ${TEAM_MEMBERS.find((m) => m.id === id)?.name}`,
    );
  }

  function handleApproveAll() {
    const submitted = TEAM_MEMBERS.filter((m) => {
      const memberEntries = buildTeamEntries(m.id, dates);
      return getMemberStatus(m.id, dates, memberEntries) === "submitted";
    });
    const ids = new Set(submitted.map((m) => m.id));
    setApprovedIds((prev) => new Set([...prev, ...ids]));
    toast.success(
      `Approved ${ids.size} team member${ids.size !== 1 ? "s" : ""}`,
    );
  }

  const submittedCount = TEAM_MEMBERS.filter((m) => {
    if (approvedIds.has(m.id) || rejectedIds.has(m.id)) return false;
    const memberEntries = buildTeamEntries(m.id, dates);
    return getMemberStatus(m.id, dates, memberEntries) === "submitted";
  }).length;

  return (
    <div
      className="border-t border-border bg-card/50 shrink-0"
      data-ocid="team-review-panel"
    >
      {/* Panel header */}
      <button
        type="button"
        className="w-full flex items-center gap-3 px-6 py-3 hover:bg-muted/10 transition-colors text-left"
        onClick={() => setCollapsed((v) => !v)}
        aria-expanded={!collapsed}
      >
        {collapsed ? (
          <ChevronRight className="size-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-4 text-muted-foreground" />
        )}
        <h2 className="text-sm font-semibold text-foreground">
          Team This Week
        </h2>
        {submittedCount > 0 && (
          <Badge
            variant="outline"
            className="text-[10px] bg-accent/10 text-accent border-accent/40"
          >
            {submittedCount} pending review
          </Badge>
        )}
        <div className="flex-1" />
        {!collapsed && submittedCount > 0 && (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              handleApproveAll();
            }}
            className="text-xs border-success/40 text-success hover:bg-success/10 h-7"
            data-ocid="approve-all-btn"
          >
            <CheckSquare className="size-3.5 mr-1.5" />
            Approve All Submitted
          </Button>
        )}
      </button>

      {!collapsed && (
        <div className="px-6 pb-4 space-y-2 max-h-72 overflow-y-auto">
          {TEAM_MEMBERS.map((member) => {
            const memberEntries = buildTeamEntries(member.id, dates);
            let status = getMemberStatus(member.id, dates, memberEntries);
            if (approvedIds.has(member.id)) status = "approved";
            if (rejectedIds.has(member.id)) status = "not_started";

            const hoursLogged = dates.reduce((sum, date) => {
              const dayKey = formatDateKey(date);
              return (
                sum +
                projects.reduce((s, proj) => {
                  return (
                    s +
                    (memberEntries.get(getCellKey(proj.id, dayKey))?.hours ?? 0)
                  );
                }, 0)
              );
            }, 0);

            const lastDate = dates
              .slice()
              .reverse()
              .find((d) =>
                projects.some(
                  (p) =>
                    (memberEntries.get(getCellKey(p.id, formatDateKey(d)))
                      ?.hours ?? 0) > 0,
                ),
              );

            return (
              <TeamMemberRow
                key={member.id}
                member={member}
                status={status}
                hoursLogged={hoursLogged}
                lastEntry={
                  lastDate
                    ? lastDate.toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })
                    : "—"
                }
                dates={dates}
                projects={projects}
                memberEntries={memberEntries}
                onApprove={handleApprove}
                onReject={handleReject}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
