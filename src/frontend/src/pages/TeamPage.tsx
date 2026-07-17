import { ArchiveDialog } from "@/components/ArchiveDialog";
import { AuditTimeline } from "@/components/AuditTimeline";
import ProjectLink from "@/components/ProjectLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { useArchive } from "@/contexts/ArchiveContext";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import {
  type GroupModel,
  type PendingInvite,
  type TeamModel,
  useTeamContext,
} from "@/contexts/TeamContext";
import {
  type Project,
  type User,
  useProjects,
  useUsers,
} from "@/hooks/useBackend";
import { useRoleScope } from "@/hooks/useRoleScope";
import AppLayout from "@/layouts/AppLayout";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FolderOpen,
  History,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

// ─── Constants ────────────────────────────────────────────────────────────────

const ROLE_BADGES: Record<string, string> = {
  admin: "bg-primary/15 text-primary border-primary/25",
  project_manager: "bg-accent/15 text-accent-foreground border-accent/25",
  staff: "bg-muted text-muted-foreground border-border",
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  project_manager: "Manager",
  staff: "Staff",
};

const EMPLOYMENT_LABELS: Record<string, string> = {
  full_time: "Full-Time",
  part_time: "Part-Time",
  subcontractor: "Subcontractor",
  contractor: "Contractor",
};

const ALL_SKILLS = [
  "Strategy & Planning",
  "Research & Analysis",
  "Project Management",
  "Data Analysis",
  "Financial Modeling",
  "Client Relations",
  "Business Development",
  "Stakeholder Management",
  "Process Improvement",
  "Regulatory Compliance",
  "Agile/Scrum",
  "Change Management",
  "Technical Writing",
  "UI/UX Design",
  "Software Development",
  "QA/QC",
  "Operations Management",
  "Risk Assessment",
  "Clinical Research",
  "Bioinformatics",
  "Lab Operations",
  "Architecture & Design",
  "Engineering",
  "BIM/CAD",
];

const SKILL_COLORS = [
  "bg-accent/15 text-accent border-accent/25",
  "bg-primary/15 text-primary border-primary/25",
  "bg-success/15 text-success border-success/25",
  "bg-warning/15 text-warning border-warning/25",
];

const TEAM_COLORS = [
  "bg-accent",
  "bg-primary",
  "bg-success",
  "bg-warning",
  "bg-destructive",
];

function skillColor(skill: string) {
  const idx = ALL_SKILLS.indexOf(skill) % SKILL_COLORS.length;
  return SKILL_COLORS[idx < 0 ? 0 : idx];
}

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function relativeDate(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

// ─── Selection state ──────────────────────────────────────────────────────────

type Selection = { type: "team"; id: string } | { type: "group"; id: string };

// ─── Skills multi-tag input ───────────────────────────────────────────────────

interface SkillsInputProps {
  selected: string[];
  onChange: (s: string[]) => void;
  inputValue: string;
  onInputChange: (v: string) => void;
}

function SkillsInput({
  selected,
  onChange,
  inputValue,
  onInputChange,
}: SkillsInputProps) {
  const filtered = ALL_SKILLS.filter(
    (s) =>
      !selected.includes(s) &&
      s.toLowerCase().includes(inputValue.toLowerCase()),
  );
  const showDropdown = inputValue.length > 0 && filtered.length > 0;

  function add(skill: string) {
    if (!selected.includes(skill)) onChange([...selected, skill]);
    onInputChange("");
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5 min-h-[36px] rounded-md border border-input bg-background px-2 py-1.5">
        {selected.map((skill) => (
          <span
            key={skill}
            className={`inline-flex items-center gap-1 text-xs rounded-sm px-2 py-0.5 border font-medium ${skillColor(skill)}`}
          >
            {skill}
            <button
              type="button"
              onClick={() => onChange(selected.filter((s) => s !== skill))}
              className="hover:opacity-70 ml-0.5"
              aria-label={`Remove ${skill}`}
            >
              <X className="size-2.5" />
            </button>
          </span>
        ))}
        <input
          className="flex-1 min-w-[120px] bg-transparent text-xs outline-none placeholder:text-muted-foreground py-0.5"
          placeholder={
            selected.length === 0 ? "Type to filter skills…" : "Add more…"
          }
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
        />
      </div>
      {showDropdown && (
        <div className="border border-border rounded-md bg-card shadow-md max-h-36 overflow-y-auto z-50">
          {filtered.map((skill) => (
            <button
              key={skill}
              type="button"
              onClick={() => add(skill)}
              className="w-full text-left px-3 py-1.5 text-xs hover:bg-accent/10 text-foreground"
            >
              {skill}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Member Avatar ────────────────────────────────────────────────────────────

function MemberAvatar({
  user,
  size = "md",
}: { user: User; size?: "sm" | "md" }) {
  const s = size === "sm" ? "size-7 text-xs" : "size-9 text-sm";
  return (
    <div
      className={`${s} rounded-full bg-accent/20 flex items-center justify-center shrink-0 font-semibold text-accent`}
    >
      {initials(user.name)}
    </div>
  );
}

// ─── Utilization bar ─────────────────────────────────────────────────────────

function UtilBar({
  allocated,
  capacity,
}: {
  allocated: number;
  capacity: number;
}) {
  const pct = capacity > 0 ? Math.min((allocated / capacity) * 100, 100) : 0;
  const color =
    pct > 95 ? "bg-destructive" : pct > 75 ? "bg-warning" : "bg-accent";
  return (
    <div className="flex items-center gap-2 text-xs">
      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${color} transition-all`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-muted-foreground tabular-nums w-8 text-right">
        {Math.round(pct)}%
      </span>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function TeamPage() {
  const { data: users = [], isLoading: usersLoading } = useUsers();
  const { data: projects = [] } = useProjects();
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const scope = useRoleScope(
    undefined,
    users as import("@/hooks/useBackend").User[],
  );
  const {
    teams,
    groups,
    pendingInvites,
    allocations,
    addTeam,
    updateTeam,
    addGroup,
    updateGroup,
    addMemberToGroup,
    removeMemberFromGroup,
    sendInvite,
    resendInvite,
    cancelInvite,
    upsertAllocation,
  } = useTeamContext();

  const currentRole = currentUser?.role ?? "staff";
  const currentUserId = currentUser?.id ?? "";
  const { archiveRecord, archivedIds } = useArchive();
  const { logAction, logUpdate } = useAudit();

  // ── Invite modal ──────────────────────────────────────────────────────────
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [iForm, setIForm] = useState({
    name: "",
    email: "",
    role: "staff" as "admin" | "project_manager" | "staff",
    teamId: "",
    groupId: "",
  });

  // ── Selection state ──────────────────────────────────────────────────────
  const [selection, setSelection] = useState<Selection>({
    type: "team",
    id: "team-1",
  });
  const [expandedTeams, setExpandedTeams] = useState<Set<string>>(
    new Set(["team-1", "team-2"]),
  );

  // ── New Team modal ────────────────────────────────────────────────────────
  const [newTeamOpen, setNewTeamOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamDesc, setNewTeamDesc] = useState("");

  // ── New Group modal ───────────────────────────────────────────────────────
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newGroupTeamId, setNewGroupTeamId] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");

  // ── Member modal ──────────────────────────────────────────────────────────
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberModalTarget, setMemberModalTarget] = useState<User | null>(null); // null = add new
  const [mForm, setMForm] = useState({
    name: "",
    email: "",
    role: "staff",
    title: "",
    employmentType: "full_time",
    weeklyHours: "40",
    availabilityPct: 100,
    billableRate: "",
    costRate: "",
    skills: [] as string[],
    skillInput: "",
    teamId: "",
    groupId: "",
    sendInviteEmail: false,
    startDate: "",
  });

  // ── Assign Project modal ──────────────────────────────────────────────────
  const [assignProjOpen, setAssignProjOpen] = useState(false);
  const [assignProjTeamId, setAssignProjTeamId] = useState("");
  const [assignProjId, setAssignProjId] = useState("");

  // ── Allocation edit ───────────────────────────────────────────────────────
  const [allocEdit, setAllocEdit] = useState<{
    projectId: string;
    userId: string;
    hours: string;
    cap: string;
  } | null>(null);

  // ── Add member to group modal ─────────────────────────────────────────────
  const [addToGroupOpen, setAddToGroupOpen] = useState(false);
  const [addToGroupId, setAddToGroupId] = useState("");
  const [addToGroupUserId, setAddToGroupUserId] = useState("");

  // ── Archive member confirmation ───────────────────────────────────────────
  const [archiveMemberTarget, setArchiveMemberTarget] = useState<User | null>(
    null,
  );

  // ── Expanded member audit trail ───────────────────────────────────────────
  const [expandedMemberAuditId, setExpandedMemberAuditId] = useState<
    string | null
  >(null);

  // ── Member search ─────────────────────────────────────────────────────────
  const [memberSearch, setMemberSearch] = useState("");

  // ── Inline team/group name editing ───────────────────────────────────────
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditValue, setInlineEditValue] = useState("");

  // ─────────────────────────────────────────────────────────────────────────
  // Derived selections
  // ─────────────────────────────────────────────────────────────────────────

  const selectedTeam =
    selection.type === "team" ? teams.find((t) => t.id === selection.id) : null;

  const selectedGroup =
    selection.type === "group"
      ? groups.find((g) => g.id === selection.id)
      : null;

  const selectedGroupTeam = selectedGroup
    ? teams.find((t) => t.id === selectedGroup.teamId)
    : null;

  function getUserById(id: string): User | undefined {
    return (users as User[]).find((u) => u.id === id);
  }

  function getProjectById(id: string): Project | undefined {
    return projects.find((p) => p.id === id);
  }

  function totalAllocatedToTeam(projectId: string, teamModel: TeamModel) {
    const teamMemberIds = groups
      .filter((g) => g.teamId === teamModel.id)
      .flatMap((g) => g.memberIds);
    return allocations
      .filter(
        (a) => a.projectId === projectId && teamMemberIds.includes(a.userId),
      )
      .reduce((s, a) => s + a.allocatedHours, 0);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Handlers
  // ─────────────────────────────────────────────────────────────────────────

  function toggleTeam(id: string) {
    setExpandedTeams((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleCreateTeam() {
    if (!newTeamName.trim()) return;
    const color = TEAM_COLORS[teams.length % TEAM_COLORS.length];
    const t = addTeam({
      name: newTeamName.trim(),
      description: newTeamDesc.trim(),
      managerId: currentUserId,
      projectIds: [],
      groupIds: [],
      color,
    });
    setExpandedTeams((prev) => new Set([...prev, t.id]));
    setSelection({ type: "team", id: t.id });
    setNewTeamOpen(false);
    setNewTeamName("");
    setNewTeamDesc("");
    toast.success(`Team "${t.name}" created.`);
  }

  function handleCreateGroup() {
    if (!newGroupName.trim() || !newGroupTeamId) return;
    const g = addGroup({
      teamId: newGroupTeamId,
      name: newGroupName.trim(),
      description: newGroupDesc.trim(),
      memberIds: [],
    });
    setSelection({ type: "group", id: g.id });
    setNewGroupOpen(false);
    setNewGroupName("");
    setNewGroupDesc("");
    setNewGroupTeamId("");
    toast.success(`Group "${g.name}" created.`);
  }

  function openNewGroup(teamId: string) {
    setNewGroupTeamId(teamId);
    setNewGroupOpen(true);
  }

  function openAddMember(target: User | null, teamId?: string) {
    setMemberModalTarget(target);
    if (target) {
      setMForm({
        name: target.name,
        email: target.email,
        role: target.role,
        title: target.title,
        employmentType: target.employmentType ?? "full_time",
        weeklyHours: String(target.weeklyHours ?? 40),
        availabilityPct: target.availabilityPct ?? 100,
        billableRate: String(target.billableRate),
        costRate: String(target.costRate),
        skills: target.skills ?? [],
        skillInput: "",
        teamId: target.teamName ?? "",
        groupId: "",
        sendInviteEmail: false,
        startDate: "",
      });
    } else {
      setMForm((f) => ({
        ...f,
        name: "",
        email: "",
        role: "staff",
        title: "",
        employmentType: "full_time",
        weeklyHours: "40",
        availabilityPct: 100,
        billableRate: "",
        costRate: "",
        skills: [],
        skillInput: "",
        teamId: teamId ?? "",
        groupId: "",
        sendInviteEmail: false,
        startDate: "",
      }));
    }
    setMemberModalOpen(true);
  }

  function handleSaveMember() {
    if (!mForm.name || !mForm.email) {
      toast.error("Name and email are required.");
      return;
    }

    const actor = {
      id: currentUserId,
      name: currentUser?.name ?? "Unknown",
      role: currentRole,
    };
    const firmId = currentUser?.firmId ?? "firm-1";

    if (memberModalTarget) {
      // Update existing — compute diffs
      const updated = {
        ...memberModalTarget,
        name: mForm.name,
        email: mForm.email,
        role: mForm.role,
        title: mForm.title,
        employmentType: mForm.employmentType as User["employmentType"],
        weeklyHours: Number(mForm.weeklyHours),
        availabilityPct: mForm.availabilityPct,
        billableRate:
          Number(mForm.billableRate) || memberModalTarget.billableRate,
        costRate: Number(mForm.costRate) || memberModalTarget.costRate,
        skills: mForm.skills,
      };
      queryClient.setQueryData<User[]>(["users"], (old) =>
        (old ?? []).map((u) => (u.id === memberModalTarget.id ? updated : u)),
      );

      // Build field diffs for audit
      const changes: Array<{
        field: string;
        oldValue: string | null;
        newValue: string | null;
      }> = [];
      if (memberModalTarget.name !== updated.name)
        changes.push({
          field: "Name",
          oldValue: memberModalTarget.name,
          newValue: updated.name,
        });
      if (memberModalTarget.email !== updated.email)
        changes.push({
          field: "Email",
          oldValue: memberModalTarget.email,
          newValue: updated.email,
        });
      if (memberModalTarget.role !== updated.role)
        changes.push({
          field: "Role",
          oldValue:
            ROLE_LABELS[memberModalTarget.role] ?? memberModalTarget.role,
          newValue: ROLE_LABELS[updated.role] ?? updated.role,
        });
      if (memberModalTarget.title !== updated.title)
        changes.push({
          field: "Title",
          oldValue: memberModalTarget.title,
          newValue: updated.title,
        });
      if (memberModalTarget.employmentType !== updated.employmentType)
        changes.push({
          field: "Employment",
          oldValue:
            EMPLOYMENT_LABELS[memberModalTarget.employmentType ?? ""] ??
            memberModalTarget.employmentType ??
            "—",
          newValue:
            EMPLOYMENT_LABELS[updated.employmentType ?? ""] ??
            updated.employmentType ??
            "—",
        });
      if (changes.length > 0) {
        logUpdate(
          "team_member",
          memberModalTarget.id,
          memberModalTarget.name,
          changes,
          actor,
          firmId,
        );
      }

      toast.success("Member updated.");
    } else {
      // Add new
      const newUser: User = {
        id: `user-${Date.now()}`,
        name: mForm.name,
        email: mForm.email,
        role: mForm.role,
        title: mForm.title || "Team Member",
        firmId: "firm-1",
        billableRate: Number(mForm.billableRate) || 125,
        costRate: Number(mForm.costRate) || 75,
        employmentType: mForm.employmentType as User["employmentType"],
        weeklyHours: Number(mForm.weeklyHours) || 40,
        availabilityPct: mForm.availabilityPct,
        skills: mForm.skills,
        teamName: mForm.teamId,
      };
      queryClient.setQueryData<User[]>(["users"], (old) => [
        ...(old ?? []),
        newUser,
      ]);

      // Optionally add to group
      if (mForm.groupId) addMemberToGroup(mForm.groupId, newUser.id);

      // Log audit: member created
      logAction(
        "team_member",
        newUser.id,
        newUser.name,
        "created",
        actor,
        firmId,
      );

      // Handle email invite
      if (mForm.sendInviteEmail && mForm.email) {
        sendInvite({
          name: mForm.name,
          email: mForm.email,
          role: mForm.role as "admin" | "project_manager" | "staff",
          teamId: mForm.teamId || undefined,
          groupId: mForm.groupId || undefined,
          invitedBy: currentUser?.name ?? "Administrator",
        });
        toast.success(`Invitation sent to ${mForm.email}.`);
      } else {
        toast.success(`${mForm.name} added to team.`);
      }
    }

    setMemberModalOpen(false);
    setMemberModalTarget(null);
  }

  function handleAssignProject() {
    if (!assignProjId || !assignProjTeamId) return;
    updateTeam(assignProjTeamId, {
      projectIds: [
        ...(teams.find((t) => t.id === assignProjTeamId)?.projectIds ?? []),
        assignProjId,
      ].filter((v, i, a) => a.indexOf(v) === i),
    });
    setAssignProjOpen(false);
    setAssignProjId("");
    toast.success("Project assigned to team.");
  }

  function handleSaveAlloc() {
    if (!allocEdit) return;
    upsertAllocation(
      allocEdit.projectId,
      allocEdit.userId,
      Number(allocEdit.hours) || 0,
      Number(allocEdit.cap) || 0,
    );
    setAllocEdit(null);
    toast.success("Hours budget updated. Changes reflected across all views.");
  }

  function handleAddToGroup() {
    if (!addToGroupUserId || !addToGroupId) return;
    addMemberToGroup(addToGroupId, addToGroupUserId);
    setAddToGroupOpen(false);
    setAddToGroupUserId("");
    toast.success("Member added to group.");
  }

  function handleSendInvite() {
    if (!iForm.name.trim() || !iForm.email.trim()) {
      toast.error("Name and email are required.");
      return;
    }
    const invite = sendInvite({
      name: iForm.name.trim(),
      email: iForm.email.trim(),
      role: iForm.role,
      teamId: iForm.teamId || undefined,
      groupId: iForm.groupId || undefined,
      invitedBy: currentUser?.name ?? "Administrator",
    });

    // Log invite action
    const actor = {
      id: currentUserId,
      name: currentUser?.name ?? "Unknown",
      role: currentRole,
    };
    logAction(
      "team_member",
      invite.id,
      iForm.name.trim(),
      "invited",
      actor,
      currentUser?.firmId ?? "firm-1",
      `Invited as ${ROLE_LABELS[iForm.role] ?? iForm.role} via email: ${iForm.email}`,
    );

    toast.success(`Invite sent to ${iForm.email}.`);
    setInviteModalOpen(false);
    setIForm({ name: "", email: "", role: "staff", teamId: "", groupId: "" });
  }

  function copyInviteLink(token: string) {
    const url = `${window.location.origin}/invite?token=${token}`;
    navigator.clipboard.writeText(url).then(() => {
      toast.success("Invite link copied to clipboard.");
    });
  }

  function startInlineEdit(id: string, value: string) {
    setInlineEditId(id);
    setInlineEditValue(value);
  }

  function commitInlineEdit(id: string, type: "team" | "group") {
    if (!inlineEditValue.trim()) {
      setInlineEditId(null);
      return;
    }
    if (type === "team") updateTeam(id, { name: inlineEditValue.trim() });
    else updateGroup(id, { name: inlineEditValue.trim() });
    setInlineEditId(null);
    toast.success("Renamed.");
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render helpers
  // ─────────────────────────────────────────────────────────────────────────

  function renderTeamPanel(team: TeamModel) {
    const teamGroups = groups.filter((g) => g.teamId === team.id);
    const excludedMemberIds = archivedIds("team_member");
    const teamMemberIds = [...new Set(teamGroups.flatMap((g) => g.memberIds))];
    const teamMembers = teamMemberIds
      .map(getUserById)
      .filter(
        (u): u is User =>
          !!u &&
          !excludedMemberIds.has(u.id) &&
          (currentRole === "admin" || scope.isMyTeamMember(u.id)),
      );

    return (
      <div className="space-y-6" data-ocid={`team-detail-${team.id}`}>
        {/* Team header */}
        <div className="flex items-start gap-4">
          <div
            className={`size-4 rounded-full mt-1.5 shrink-0 ${team.color}`}
          />
          <div className="flex-1 min-w-0">
            {inlineEditId === team.id ? (
              <div className="flex items-center gap-2">
                <Input
                  autoFocus
                  value={inlineEditValue}
                  onChange={(e) => setInlineEditValue(e.target.value)}
                  className="text-lg font-display font-semibold h-8 max-w-xs"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitInlineEdit(team.id, "team");
                    if (e.key === "Escape") setInlineEditId(null);
                  }}
                  data-ocid="input-inline-team-name"
                />
                <Button
                  size="sm"
                  onClick={() => commitInlineEdit(team.id, "team")}
                >
                  <Check className="size-3.5" />
                </Button>
              </div>
            ) : (
              <button
                type="button"
                className="text-lg font-display font-semibold text-foreground hover:text-accent transition-colors flex items-center gap-2 group"
                onClick={() =>
                  (currentRole === "admin" ||
                    currentRole === "project_manager") &&
                  startInlineEdit(team.id, team.name)
                }
                aria-label="Click to rename team"
              >
                {team.name}
                {(currentRole === "admin" ||
                  currentRole === "project_manager") && (
                  <Pencil className="size-3.5 opacity-0 group-hover:opacity-60 transition-opacity" />
                )}
              </button>
            )}
            <p className="text-sm text-muted-foreground mt-0.5">
              {team.description}
            </p>
            <div className="flex items-center gap-3 mt-1.5">
              <span className="text-xs text-muted-foreground">
                {teamMembers.length} member{teamMembers.length !== 1 ? "s" : ""}
              </span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground">
                {team.projectIds.length} project
                {team.projectIds.length !== 1 ? "s" : ""}
              </span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground">
                {teamGroups.length} group{teamGroups.length !== 1 ? "s" : ""}
              </span>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            {(currentRole === "admin" || currentRole === "project_manager") && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openNewGroup(team.id)}
                  data-ocid={`btn-new-group-${team.id}`}
                >
                  <Plus className="size-3.5 mr-1.5" />
                  New Group
                </Button>
                <Button
                  size="sm"
                  onClick={() => openAddMember(null, team.id)}
                  data-ocid={`btn-add-member-${team.id}`}
                >
                  <UserPlus className="size-3.5 mr-1.5" />
                  Add Member
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Projects assigned */}
        <Card className="border-border">
          <CardHeader className="pb-3 pt-4 px-5">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">
                <FolderOpen className="size-4 inline mr-2 text-muted-foreground" />
                Projects Assigned to This Team
              </CardTitle>
              {(currentRole === "admin" ||
                currentRole === "project_manager") && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAssignProjTeamId(team.id);
                    setAssignProjOpen(true);
                  }}
                  data-ocid={`btn-assign-project-${team.id}`}
                >
                  <Plus className="size-3.5 mr-1.5" />
                  Assign Project
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="px-5 pb-4">
            {team.projectIds.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No projects assigned yet.
              </p>
            ) : (
              <div className="space-y-2">
                {team.projectIds.map((pid) => {
                  const proj = getProjectById(pid);
                  if (!proj) return null;
                  const teamAlloc = totalAllocatedToTeam(pid, team);
                  const pct =
                    proj.contractHours > 0
                      ? Math.round((teamAlloc / proj.contractHours) * 100)
                      : 0;
                  const health =
                    pct > 95 ? "critical" : pct > 75 ? "warning" : "on-track";
                  return (
                    <div
                      key={pid}
                      className="flex items-center gap-3 py-2 border-b border-border last:border-0"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <ProjectLink
                            projectId={pid}
                            projectName={proj.name}
                            className="text-sm font-medium"
                          />
                          <Badge
                            className={`text-xs border shrink-0 ${
                              health === "critical"
                                ? "bg-destructive/15 text-destructive border-destructive/25"
                                : health === "warning"
                                  ? "bg-warning/15 text-warning border-warning/25"
                                  : "bg-success/15 text-success border-success/25"
                            }`}
                          >
                            {health === "critical"
                              ? "Over Budget"
                              : health === "warning"
                                ? "Near Limit"
                                : "On Track"}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {teamAlloc}h allocated of {proj.contractHours}h
                          contract
                        </div>
                        <UtilBar
                          allocated={teamAlloc}
                          capacity={proj.contractHours}
                        />
                      </div>
                      {(currentRole === "admin" ||
                        currentRole === "project_manager") && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-6 text-muted-foreground hover:text-destructive shrink-0"
                          aria-label={`Remove ${proj.name}`}
                          onClick={() =>
                            updateTeam(team.id, {
                              projectIds: team.projectIds.filter(
                                (id) => id !== pid,
                              ),
                            })
                          }
                        >
                          <X className="size-3" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Hour budget per member × project */}
        {team.projectIds.length > 0 && teamMembers.length > 0 && (
          <Card className="border-border">
            <CardHeader className="pb-3 pt-4 px-5">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Clock className="size-4 text-muted-foreground" />
                Hour Budget — Member × Project
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-4">
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-[520px]">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left text-muted-foreground font-medium pb-2 w-36">
                        Member
                      </th>
                      {team.projectIds.map((pid) => {
                        const p = getProjectById(pid);
                        return (
                          <th
                            key={pid}
                            className="text-left text-muted-foreground font-medium pb-2 px-2"
                          >
                            {p ? (
                              <ProjectLink
                                projectId={pid}
                                projectName={p.name
                                  .split(" ")
                                  .slice(0, 2)
                                  .join(" ")}
                                className="text-xs"
                              />
                            ) : (
                              pid
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {teamMembers.map((member) => (
                      <tr
                        key={member.id}
                        className="border-b border-border/40 last:border-0"
                      >
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <MemberAvatar user={member} size="sm" />
                            <span className="font-medium text-foreground truncate max-w-[80px]">
                              {member.name.split(" ")[0]}
                            </span>
                          </div>
                        </td>
                        {team.projectIds.map((pid) => {
                          const alloc = allocations.find(
                            (a) =>
                              a.projectId === pid && a.userId === member.id,
                          );
                          const proj = getProjectById(pid);
                          const isEditing =
                            allocEdit?.projectId === pid &&
                            allocEdit?.userId === member.id;
                          const teamTotal = totalAllocatedToTeam(pid, team);
                          const remaining =
                            (proj?.contractHours ?? 0) - teamTotal;
                          return (
                            <td key={pid} className="py-2 px-2">
                              {isEditing ? (
                                <div className="flex items-center gap-1">
                                  <Input
                                    autoFocus
                                    className="h-6 w-16 text-xs px-1.5"
                                    value={allocEdit.hours}
                                    onChange={(e) =>
                                      setAllocEdit((prev) =>
                                        prev
                                          ? { ...prev, hours: e.target.value }
                                          : prev,
                                      )
                                    }
                                    placeholder="hrs"
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") handleSaveAlloc();
                                      if (e.key === "Escape")
                                        setAllocEdit(null);
                                    }}
                                    data-ocid={`input-alloc-${member.id}-${pid}`}
                                  />
                                  <button
                                    type="button"
                                    className="text-accent hover:opacity-80"
                                    onClick={handleSaveAlloc}
                                    aria-label="Save"
                                  >
                                    <Check className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    className="text-muted-foreground hover:opacity-80"
                                    onClick={() => setAllocEdit(null)}
                                    aria-label="Cancel"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="group flex items-center gap-1.5 hover:text-accent transition-colors"
                                  onClick={() =>
                                    (currentRole === "admin" ||
                                      currentRole === "project_manager") &&
                                    setAllocEdit({
                                      projectId: pid,
                                      userId: member.id,
                                      hours: String(
                                        alloc?.allocatedHours ?? "",
                                      ),
                                      cap: String(alloc?.weeklyCapHours ?? ""),
                                    })
                                  }
                                  aria-label={`Edit allocation for ${member.name} on ${proj?.name}`}
                                >
                                  <span className="font-semibold text-foreground">
                                    {alloc ? `${alloc.allocatedHours}h` : "—"}
                                  </span>
                                  {(currentRole === "admin" ||
                                    currentRole === "project_manager") && (
                                    <Pencil className="size-3 opacity-0 group-hover:opacity-50 transition-opacity" />
                                  )}
                                </button>
                              )}
                              {!isEditing && remaining < 20 && proj && (
                                <div className="text-warning text-[10px] flex items-center gap-0.5 mt-0.5">
                                  <AlertTriangle className="size-2.5" />
                                  {remaining < 0
                                    ? "Over budget"
                                    : `${remaining}h left`}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1.5">
                <Zap className="size-3 text-accent" />
                Changes reflect immediately in Resource Planning and Time Entry
                grid.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Members */}
        <Card className="border-border">
          <CardHeader className="pb-3 pt-4 px-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2 flex-1">
                <Users className="size-4 text-muted-foreground" />
                Members ({teamMembers.length})
              </CardTitle>
              <div className="relative sm:w-52">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search members…"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className="pl-8 h-7 text-xs"
                  data-ocid="input-team-member-search"
                />
                {memberSearch && (
                  <button
                    type="button"
                    onClick={() => setMemberSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-5 pb-4">
            {teamMembers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No members yet. Add members via groups or invite directly.
              </p>
            ) : (
              <div className="space-y-2.5">
                {teamMembers
                  .filter((m) => {
                    if (!memberSearch.trim()) return true;
                    const q = memberSearch.toLowerCase();
                    return (
                      m.name.toLowerCase().includes(q) ||
                      m.title.toLowerCase().includes(q) ||
                      (m.role ?? "").toLowerCase().includes(q) ||
                      (m.skills ?? []).some((s) => s.toLowerCase().includes(q))
                    );
                  })
                  .map((m) => {
                    const userAllocs = allocations.filter(
                      (a) => a.userId === m.id,
                    );
                    const totalAllocHours = userAllocs.reduce(
                      (s, a) => s + a.allocatedHours,
                      0,
                    );
                    const capacity =
                      m.weeklyHours * 4 * (m.availabilityPct / 100);
                    return (
                      <div
                        key={m.id}
                        className="py-2 border-b border-border/50 last:border-0"
                      >
                        <div className="flex items-center gap-3 group">
                          <MemberAvatar user={m} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => void navigate({ to: "/hr" })}
                                className="text-sm font-medium text-foreground hover:text-accent transition-colors"
                                data-ocid={`btn-team-member-name-${m.id}`}
                              >
                                {m.name}
                              </button>
                              <Badge
                                className={`text-xs border ${ROLE_BADGES[m.role] ?? "bg-muted text-muted-foreground"}`}
                              >
                                {ROLE_LABELS[m.role] ?? m.role}
                              </Badge>
                              <Badge className="text-xs border bg-muted text-muted-foreground">
                                {EMPLOYMENT_LABELS[m.employmentType] ??
                                  m.employmentType}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {m.title}
                            </p>
                            <UtilBar
                              allocated={totalAllocHours}
                              capacity={capacity}
                            />
                          </div>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              onClick={() =>
                                setExpandedMemberAuditId(
                                  expandedMemberAuditId === m.id ? null : m.id,
                                )
                              }
                              aria-label={`View history for ${m.name}`}
                              data-ocid={`btn-member-history-${m.id}`}
                            >
                              <History className="size-3.5 text-muted-foreground" />
                            </Button>
                            {(currentRole === "admin" ||
                              (currentRole === "project_manager" &&
                                m.role !== "admin")) && (
                              <>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="size-7"
                                  onClick={() => openAddMember(m)}
                                  aria-label={`Edit ${m.name}`}
                                  data-ocid={`btn-edit-member-${m.id}`}
                                >
                                  <Pencil className="size-3.5 text-muted-foreground" />
                                </Button>
                                {currentRole === "admin" && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="size-7 hover:bg-amber-500/10"
                                    onClick={() => setArchiveMemberTarget(m)}
                                    aria-label={`Archive ${m.name}`}
                                    data-ocid={`btn-archive-member-${m.id}`}
                                  >
                                    <Archive className="size-3.5 text-amber-500/70" />
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                        {expandedMemberAuditId === m.id && (
                          <div className="mt-3 pt-3 border-t border-border/40 bg-muted/20 rounded-lg px-3 pb-3">
                            <AuditTimeline
                              entityType="team_member"
                              entityId={m.id}
                              title={`${m.name.split(" ")[0]}'s Activity`}
                              maxHeight="280px"
                              showFilters={false}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  function renderGroupPanel(group: GroupModel, parentTeam?: TeamModel) {
    const members = group.memberIds.map(getUserById).filter(Boolean) as User[];
    const parentTeamProjects =
      (parentTeam?.projectIds
        .map(getProjectById)
        .filter(Boolean) as Project[]) ?? [];
    const teamMembersNotInGroup = (users as User[]).filter(
      (u) =>
        parentTeam &&
        groups
          .filter((g) => g.teamId === parentTeam.id)
          .some((g) => g.memberIds.includes(u.id)) &&
        !group.memberIds.includes(u.id),
    );

    return (
      <div className="space-y-6" data-ocid={`group-detail-${group.id}`}>
        {/* Group header */}
        <div className="flex items-start gap-4">
          <div className="flex-1 min-w-0">
            {inlineEditId === group.id ? (
              <div className="flex items-center gap-2">
                <Input
                  autoFocus
                  value={inlineEditValue}
                  onChange={(e) => setInlineEditValue(e.target.value)}
                  className="text-lg font-display font-semibold h-8 max-w-xs"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitInlineEdit(group.id, "group");
                    if (e.key === "Escape") setInlineEditId(null);
                  }}
                  data-ocid="input-inline-group-name"
                />
                <Button
                  size="sm"
                  onClick={() => commitInlineEdit(group.id, "group")}
                >
                  <Check className="size-3.5" />
                </Button>
              </div>
            ) : (
              <button
                type="button"
                className="text-lg font-display font-semibold text-foreground hover:text-accent transition-colors flex items-center gap-2 group"
                onClick={() =>
                  (currentRole === "admin" ||
                    currentRole === "project_manager") &&
                  startInlineEdit(group.id, group.name)
                }
              >
                {group.name}
                {(currentRole === "admin" ||
                  currentRole === "project_manager") && (
                  <Pencil className="size-3.5 opacity-0 group-hover:opacity-60 transition-opacity" />
                )}
              </button>
            )}
            {parentTeam && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Part of{" "}
                <button
                  type="button"
                  className="text-accent hover:underline"
                  onClick={() =>
                    setSelection({ type: "team", id: parentTeam.id })
                  }
                >
                  {parentTeam.name}
                </button>
              </p>
            )}
            <p className="text-sm text-muted-foreground mt-1">
              {group.description}
            </p>
          </div>
          {(currentRole === "admin" || currentRole === "project_manager") && (
            <Button
              size="sm"
              onClick={() => {
                setAddToGroupId(group.id);
                setAddToGroupOpen(true);
              }}
              data-ocid={`btn-add-to-group-${group.id}`}
            >
              <UserPlus className="size-3.5 mr-1.5" />
              Add Member
            </Button>
          )}
        </div>

        {/* Members */}
        <Card className="border-border">
          <CardHeader className="pb-3 pt-4 px-5">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Users className="size-4 text-muted-foreground" />
              Group Members ({members.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-4">
            {members.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No members yet. Click "Add Member" to add people to this group.
              </p>
            ) : (
              <div className="space-y-2.5">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-3 py-2 border-b border-border/40 last:border-0 group"
                    data-ocid={`group-member-${m.id}`}
                  >
                    <MemberAvatar user={m} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-foreground">
                          {m.name}
                        </span>
                        <Badge
                          className={`text-xs border ${ROLE_BADGES[m.role] ?? "bg-muted text-muted-foreground"}`}
                        >
                          {ROLE_LABELS[m.role] ?? m.role}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {m.title}
                      </p>
                      {m.skills && m.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {m.skills.slice(0, 4).map((sk) => (
                            <span
                              key={sk}
                              className={`text-[10px] px-1.5 py-0.5 rounded-sm border font-medium ${skillColor(sk)}`}
                            >
                              {sk}
                            </span>
                          ))}
                          {m.skills.length > 4 && (
                            <span className="text-[10px] text-muted-foreground">
                              +{m.skills.length - 4}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {(currentRole === "admin" ||
                      currentRole === "project_manager") && (
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          onClick={() => openAddMember(m)}
                          aria-label={`Edit ${m.name}`}
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7 hover:bg-destructive/10"
                          onClick={() => removeMemberFromGroup(group.id, m.id)}
                          aria-label={`Remove ${m.name} from group`}
                          data-ocid={`btn-remove-from-group-${m.id}`}
                        >
                          <X className="size-3.5 text-destructive/70" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Projects this group contributes to */}
        {parentTeamProjects.length > 0 && (
          <Card className="border-border">
            <CardHeader className="pb-3 pt-4 px-5">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <FolderOpen className="size-4 text-muted-foreground" />
                Projects This Group Contributes To
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-4">
              <div className="space-y-1.5">
                {parentTeamProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between py-1.5 text-sm"
                  >
                    <span className="text-foreground">{proj.name}</span>
                    <Badge className="text-xs border bg-muted text-muted-foreground">
                      {proj.status.replace("_", " ")}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Add member to group helper */}
        {teamMembersNotInGroup.length > 0 &&
          (currentRole === "admin" || currentRole === "project_manager") && (
            <Card className="border-border border-dashed bg-muted/20">
              <CardContent className="px-5 py-4">
                <p className="text-xs text-muted-foreground mb-2">
                  Team members not yet in this group:
                </p>
                <div className="flex flex-wrap gap-2">
                  {teamMembersNotInGroup.slice(0, 5).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        addMemberToGroup(group.id, u.id);
                        toast.success(`${u.name} added to ${group.name}.`);
                      }}
                      className="flex items-center gap-1.5 text-xs bg-card border border-border rounded px-2 py-1 hover:bg-accent/10 hover:border-accent/30 transition-colors"
                    >
                      <Plus className="size-2.5" />
                      {u.name}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Main render
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <AppLayout>
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
        {/* ── Left: Team tree — horizontal scroll tabs on mobile, sidebar on desktop ── */}
        <div className="md:w-[300px] shrink-0 md:border-r border-border bg-card flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 md:py-4 border-b border-border">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-sm font-semibold text-foreground font-display">
                Teams & Groups
              </h2>
              {currentRole === "admin" && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs px-2 text-muted-foreground hover:text-foreground min-h-[44px] md:min-h-0"
                  onClick={() => setNewTeamOpen(true)}
                  data-ocid="btn-new-team"
                >
                  <Plus className="size-3 mr-1" />
                  New Team
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {teams.length} teams · {groups.length} groups
            </p>
          </div>

          {/* Tree — vertical on desktop, compact on mobile */}
          <div className="flex-1 overflow-x-auto md:overflow-x-hidden overflow-y-auto py-2 md:py-2">
            {usersLoading ? (
              <div className="px-4 space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="shimmer skeleton-row rounded-lg" />
                ))}
              </div>
            ) : (
              // Mobile: horizontal flex; Desktop: block list
              <div className="flex flex-row md:flex-col gap-0 md:gap-0">
                {teams
                  .filter(
                    (team) =>
                      currentRole === "admin" ||
                      team.managerId === currentUserId,
                  )
                  .map((team) => {
                    const teamGroups = groups.filter(
                      (g) => g.teamId === team.id,
                    );
                    const memberCount = new Set(
                      teamGroups.flatMap((g) => g.memberIds),
                    ).size;
                    const isTeamSelected =
                      selection.type === "team" && selection.id === team.id;
                    const isExpanded = expandedTeams.has(team.id);

                    return (
                      <div key={team.id} className="shrink-0 md:shrink">
                        {/* Team row */}
                        <div
                          className={`flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-accent/5 transition-colors group ${
                            isTeamSelected ? "bg-accent/10 text-accent" : ""
                          }`}
                        >
                          <button
                            type="button"
                            className="flex items-center gap-2 flex-1 min-w-0 min-h-[44px] md:min-h-0"
                            onClick={() => {
                              setSelection({ type: "team", id: team.id });
                              if (!isExpanded) toggleTeam(team.id);
                            }}
                            data-ocid={`tree-team-${team.id}`}
                          >
                            <div
                              className={`size-2.5 rounded-full shrink-0 ${team.color}`}
                            />
                            <span
                              className={`text-sm font-medium truncate ${isTeamSelected ? "text-accent" : "text-foreground"}`}
                            >
                              {team.name}
                            </span>
                            <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full shrink-0">
                              {memberCount}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="hidden md:flex text-muted-foreground hover:text-foreground p-0.5 transition-colors"
                            onClick={() => toggleTeam(team.id)}
                            aria-label={isExpanded ? "Collapse" : "Expand"}
                          >
                            {isExpanded ? (
                              <ChevronDown className="size-3.5" />
                            ) : (
                              <ChevronRight className="size-3.5" />
                            )}
                          </button>
                        </div>

                        {/* Groups — only shown on desktop in tree, hidden on mobile */}
                        {isExpanded && (
                          <div className="hidden md:block">
                            {teamGroups.map((group) => {
                              const isGroupSelected =
                                selection.type === "group" &&
                                selection.id === group.id;
                              return (
                                <button
                                  key={group.id}
                                  type="button"
                                  className={`w-full flex items-center gap-2 pl-7 pr-3 py-1.5 hover:bg-accent/5 transition-colors ${
                                    isGroupSelected ? "bg-accent/10" : ""
                                  }`}
                                  onClick={() =>
                                    setSelection({
                                      type: "group",
                                      id: group.id,
                                    })
                                  }
                                  data-ocid={`tree-group-${group.id}`}
                                >
                                  <div className="size-1.5 rounded-full bg-muted-foreground/40 shrink-0" />
                                  <span
                                    className={`text-xs truncate flex-1 text-left ${
                                      isGroupSelected
                                        ? "text-accent font-medium"
                                        : "text-muted-foreground"
                                    }`}
                                  >
                                    {group.name}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground shrink-0">
                                    {group.memberIds.length}
                                  </span>
                                </button>
                              );
                            })}
                            {(currentRole === "admin" ||
                              currentRole === "project_manager") && (
                              <button
                                type="button"
                                className="w-full flex items-center gap-2 pl-7 pr-3 py-1.5 text-xs text-muted-foreground hover:text-accent transition-colors"
                                onClick={() => openNewGroup(team.id)}
                              >
                                <Plus className="size-3" />
                                New group
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Pending Invites sidebar summary — hidden on mobile */}
          {pendingInvites.filter((i) => i.status === "Pending").length > 0 && (
            <div className="hidden md:block border-t border-border">
              <div className="px-4 py-3">
                <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide flex items-center gap-1.5">
                  <Mail className="size-3" />
                  Pending Invites (
                  {pendingInvites.filter((i) => i.status === "Pending").length})
                </p>
                <div className="space-y-1.5">
                  {pendingInvites
                    .filter((i) => i.status === "Pending")
                    .slice(0, 3)
                    .map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center gap-2 text-xs text-muted-foreground"
                        data-ocid={`invite-sidebar-${inv.id}`}
                      >
                        <span className="size-1.5 rounded-full bg-warning shrink-0" />
                        <span className="truncate flex-1">{inv.name}</span>
                        <span className="text-[10px] shrink-0">
                          {relativeDate(inv.sentAt)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Right: Detail panel ────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto bg-background">
          {/* Header */}
          <div className="border-b border-border bg-card px-4 md:px-8 py-4 md:py-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-lg md:text-xl font-display font-semibold text-foreground">
                  {selectedTeam
                    ? selectedTeam.name
                    : selectedGroup
                      ? selectedGroup.name
                      : "Team Management"}
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {selectedTeam
                    ? `${selectedTeam.projectIds.length} project${selectedTeam.projectIds.length !== 1 ? "s" : ""} assigned · ${selectedTeam.groupIds.length} group${selectedTeam.groupIds.length !== 1 ? "s" : ""} · Click any name to rename inline`
                    : selectedGroup
                      ? `Group detail · Part of ${teams.find((t) => t.id === selectedGroup.teamId)?.name ?? "a team"}`
                      : "Build your teams, assign projects and hour budgets, and manage member roles and availability"}
                </p>
              </div>
              <div className="flex gap-2 sm:shrink-0">
                {(currentRole === "admin" ||
                  currentRole === "project_manager") && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const targetTeamId =
                          selectedTeam?.id ??
                          selectedGroup?.teamId ??
                          teams[0]?.id ??
                          "";
                        setIForm((f) => ({
                          ...f,
                          teamId: targetTeamId,
                          groupId: "",
                        }));
                        setInviteModalOpen(true);
                      }}
                      data-ocid="btn-invite-member-header"
                      className="flex-1 sm:flex-none min-h-[44px] md:min-h-0"
                    >
                      <Mail className="size-3.5 mr-1.5" />
                      Invite Member
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        const targetTeamId =
                          selectedTeam?.id ??
                          selectedGroup?.teamId ??
                          teams[0]?.id ??
                          "";
                        openAddMember(null, targetTeamId);
                      }}
                      data-ocid="btn-add-member-header"
                      className="flex-1 sm:flex-none min-h-[44px] md:min-h-0"
                    >
                      <UserPlus className="size-3.5 mr-1.5" />
                      Add Member
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Panel content */}
          <div className="px-4 md:px-8 py-4 md:py-6">
            {selectedTeam && renderTeamPanel(selectedTeam)}
            {selectedGroup &&
              renderGroupPanel(selectedGroup, selectedGroupTeam ?? undefined)}
            {!selectedTeam && !selectedGroup && (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <Users className="size-12 text-muted-foreground/20 mb-4" />
                <h3 className="font-semibold text-foreground mb-1">
                  Select a team or group
                </h3>
                <p className="text-sm text-muted-foreground">
                  Use the left panel to navigate between teams and groups.
                </p>
              </div>
            )}

            {/* Pending Invites full table — visible to admin + manager */}
            {(currentRole === "admin" || currentRole === "project_manager") &&
              pendingInvites.length > 0 && (
                <Card className="border-border mt-6" data-ocid="invites-table">
                  <CardHeader className="pb-3 pt-4 px-5">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                      <Mail className="size-4 text-muted-foreground" />
                      Team Invites ({pendingInvites.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-5 pb-4">
                    <div className="overflow-auto">
                      <table className="w-full text-xs min-w-[640px]">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="text-left text-muted-foreground font-medium pb-2 w-36">
                              Name
                            </th>
                            <th className="text-left text-muted-foreground font-medium pb-2 w-44">
                              Email
                            </th>
                            <th className="text-left text-muted-foreground font-medium pb-2 w-28">
                              Role
                            </th>
                            <th className="text-left text-muted-foreground font-medium pb-2 w-24">
                              Sent
                            </th>
                            <th className="text-left text-muted-foreground font-medium pb-2 w-28">
                              Expires
                            </th>
                            <th className="text-left text-muted-foreground font-medium pb-2 w-20">
                              Status
                            </th>
                            <th className="text-right text-muted-foreground font-medium pb-2">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {pendingInvites.map((inv) => (
                            <tr
                              key={inv.id}
                              className="border-b border-border/40 last:border-0 group"
                              data-ocid={`invite-row-${inv.id}`}
                            >
                              <td className="py-2.5 pr-3 font-medium text-foreground">
                                {inv.name}
                              </td>
                              <td className="py-2.5 pr-3 text-muted-foreground">
                                <a
                                  href={`mailto:${inv.email}`}
                                  className="hover:text-accent transition-colors"
                                >
                                  {inv.email}
                                </a>
                              </td>
                              <td className="py-2.5 pr-3">
                                <Badge
                                  className={`text-[10px] border ${
                                    inv.role === "admin"
                                      ? "bg-primary/15 text-primary border-primary/25"
                                      : inv.role === "project_manager"
                                        ? "bg-accent/15 text-accent-foreground border-accent/25"
                                        : "bg-muted text-muted-foreground border-border"
                                  }`}
                                >
                                  {ROLE_LABELS[inv.role] ?? inv.role}
                                </Badge>
                              </td>
                              <td className="py-2.5 pr-3 text-muted-foreground">
                                {relativeDate(inv.sentAt)}
                              </td>
                              <td className="py-2.5 pr-3 text-muted-foreground">
                                {inv.status === "Accepted"
                                  ? "—"
                                  : new Date(inv.expiresAt).toLocaleDateString(
                                      "en-US",
                                      { month: "short", day: "numeric" },
                                    )}
                              </td>
                              <td className="py-2.5 pr-3">
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-sm transition-all duration-300 ${
                                    inv.status === "Accepted"
                                      ? "bg-success/15 text-success"
                                      : inv.status === "Expired"
                                        ? "bg-muted text-muted-foreground"
                                        : "bg-warning/15 text-warning"
                                  }`}
                                >
                                  {inv.status}
                                </span>
                              </td>
                              <td className="py-2.5 text-right">
                                <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  {/* Copy link — Pending only */}
                                  {inv.status !== "Accepted" && (
                                    <button
                                      type="button"
                                      className="p-1.5 text-muted-foreground hover:text-accent transition-colors rounded"
                                      onClick={() => copyInviteLink(inv.token)}
                                      aria-label="Copy invite link"
                                      data-ocid={`btn-copy-link-${inv.id}`}
                                    >
                                      <Copy className="size-3" />
                                    </button>
                                  )}
                                  {/* Resend — Pending or Expired */}
                                  {inv.status !== "Accepted" && (
                                    <button
                                      type="button"
                                      className="p-1.5 text-muted-foreground hover:text-accent transition-colors rounded"
                                      onClick={() => {
                                        resendInvite(inv.id);
                                        toast.success(
                                          `Invite resent to ${inv.email}.`,
                                        );
                                      }}
                                      aria-label="Resend invite"
                                      data-ocid={`btn-resend-${inv.id}`}
                                    >
                                      <RefreshCw className="size-3" />
                                    </button>
                                  )}
                                  {/* View profile — Accepted */}
                                  {inv.status === "Accepted" && (
                                    <button
                                      type="button"
                                      className="p-1.5 text-muted-foreground hover:text-success transition-colors rounded"
                                      onClick={() =>
                                        toast.info(
                                          `${inv.name} has joined the team.`,
                                        )
                                      }
                                      aria-label="View profile"
                                      data-ocid={`btn-view-profile-${inv.id}`}
                                    >
                                      <ExternalLink className="size-3" />
                                    </button>
                                  )}
                                  {/* Cancel — Pending only */}
                                  {inv.status === "Pending" && (
                                    <button
                                      type="button"
                                      className="p-1.5 text-muted-foreground hover:text-destructive transition-colors rounded"
                                      onClick={() => {
                                        cancelInvite(inv.id);
                                        toast.success("Invite cancelled.");
                                      }}
                                      aria-label="Cancel invite"
                                      data-ocid={`btn-cancel-invite-${inv.id}`}
                                    >
                                      <X className="size-3" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              )}
          </div>
        </div>
      </div>

      {/* ── Invite Member Dialog ─────────────────────────────────────────── */}
      <Dialog open={inviteModalOpen} onOpenChange={setInviteModalOpen}>
        <DialogContent
          className="w-full max-w-md mx-0 sm:mx-auto h-full sm:h-auto sm:max-h-[90vh] overflow-y-auto rounded-none sm:rounded-lg"
          data-ocid="dialog-invite-member"
        >
          <DialogHeader>
            <DialogTitle className="font-display">
              Invite a New Team Member
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground px-0 -mt-1 pb-2">
            They&apos;ll receive an email invite to join C-CORE OS and will be
            added to the selected team.
          </p>
          <div className="space-y-4 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="invite-name">Full Name *</Label>
              <Input
                id="invite-name"
                autoFocus
                placeholder="e.g. Jordan Blake"
                value={iForm.name}
                onChange={(e) =>
                  setIForm((f) => ({ ...f, name: e.target.value }))
                }
                data-ocid="input-invite-name"
                className="min-h-[44px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-email-field">Email *</Label>
              <Input
                id="invite-email-field"
                type="email"
                placeholder="email@example.com"
                value={iForm.email}
                onChange={(e) =>
                  setIForm((f) => ({ ...f, email: e.target.value }))
                }
                data-ocid="input-invite-email-field"
                className="min-h-[44px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select
                value={iForm.role}
                onValueChange={(v) =>
                  setIForm((f) => ({
                    ...f,
                    role: v as "admin" | "project_manager" | "staff",
                  }))
                }
              >
                <SelectTrigger
                  data-ocid="select-invite-role"
                  className="min-h-[44px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="staff">Staff</SelectItem>
                  <SelectItem value="project_manager">
                    Project Manager
                  </SelectItem>
                  {currentRole === "admin" && (
                    <SelectItem value="admin">Administrator</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            {/* Single column on mobile, 2-col on sm+ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Team</Label>
                <Select
                  value={iForm.teamId}
                  onValueChange={(v) =>
                    setIForm((f) => ({ ...f, teamId: v, groupId: "" }))
                  }
                >
                  <SelectTrigger
                    data-ocid="select-invite-team"
                    className="min-h-[44px]"
                  >
                    <SelectValue placeholder="Select team" />
                  </SelectTrigger>
                  <SelectContent>
                    {teams.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Group</Label>
                <Select
                  value={iForm.groupId}
                  onValueChange={(v) => setIForm((f) => ({ ...f, groupId: v }))}
                  disabled={!iForm.teamId}
                >
                  <SelectTrigger
                    data-ocid="select-invite-group"
                    className="min-h-[44px]"
                  >
                    <SelectValue placeholder="Select group" />
                  </SelectTrigger>
                  <SelectContent>
                    {groups
                      .filter((g) => g.teamId === iForm.teamId)
                      .map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="bg-muted/40 rounded-lg px-3 py-2.5 text-xs text-muted-foreground">
              <p>
                An invite link will be generated that expires in{" "}
                <span className="font-semibold text-foreground">72 hours</span>.
                Copy it from the Invites table and share directly.
              </p>
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setInviteModalOpen(false)}
              data-ocid="btn-cancel-invite-modal"
              className="w-full sm:w-auto min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSendInvite}
              disabled={!iForm.name.trim() || !iForm.email.trim()}
              data-ocid="btn-send-invite"
              className="w-full sm:w-auto min-h-[44px]"
            >
              <Mail className="size-3.5 mr-1.5" />
              Send Invite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── New Team Dialog ──────────────────────────────────────────────── */}
      <Dialog open={newTeamOpen} onOpenChange={setNewTeamOpen}>
        <DialogContent className="sm:max-w-md" data-ocid="dialog-new-team">
          <DialogHeader>
            <DialogTitle className="font-display">Create New Team</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-1.5">
              <Label>Team Name *</Label>
              <Input
                autoFocus
                placeholder="e.g. Research & Development"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                data-ocid="input-new-team-name"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input
                placeholder="What does this team do?"
                value={newTeamDesc}
                onChange={(e) => setNewTeamDesc(e.target.value)}
                data-ocid="input-new-team-desc"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setNewTeamOpen(false)}
              data-ocid="btn-cancel-new-team"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateTeam}
              disabled={!newTeamName.trim()}
              data-ocid="btn-create-team"
            >
              Create Team
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── New Group Dialog ─────────────────────────────────────────────── */}
      <Dialog open={newGroupOpen} onOpenChange={setNewGroupOpen}>
        <DialogContent className="sm:max-w-md" data-ocid="dialog-new-group">
          <DialogHeader>
            <DialogTitle className="font-display">Create New Group</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-1.5">
              <Label>Team</Label>
              <Select value={newGroupTeamId} onValueChange={setNewGroupTeamId}>
                <SelectTrigger data-ocid="select-new-group-team">
                  <SelectValue placeholder="Select team" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Group Name *</Label>
              <Input
                autoFocus
                placeholder="e.g. Foundation Team"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                data-ocid="input-new-group-name"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input
                placeholder="What does this group focus on?"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                data-ocid="input-new-group-desc"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setNewGroupOpen(false)}
              data-ocid="btn-cancel-new-group"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateGroup}
              disabled={!newGroupName.trim() || !newGroupTeamId}
              data-ocid="btn-create-group"
            >
              Create Group
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add Member to Group Dialog ────────────────────────────────────── */}
      <Dialog open={addToGroupOpen} onOpenChange={setAddToGroupOpen}>
        <DialogContent className="sm:max-w-sm" data-ocid="dialog-add-to-group">
          <DialogHeader>
            <DialogTitle className="font-display">Add to Group</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-1.5">
              <Label>Team Member</Label>
              <Select
                value={addToGroupUserId}
                onValueChange={setAddToGroupUserId}
              >
                <SelectTrigger data-ocid="select-add-to-group-member">
                  <SelectValue placeholder="Select member" />
                </SelectTrigger>
                <SelectContent>
                  {(users as User[])
                    .filter((u) => {
                      const g = groups.find((g) => g.id === addToGroupId);
                      return g && !g.memberIds.includes(u.id);
                    })
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name} — {u.title}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAddToGroupOpen(false)}
              data-ocid="btn-cancel-add-to-group"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddToGroup}
              disabled={!addToGroupUserId}
              data-ocid="btn-confirm-add-to-group"
            >
              Add to Group
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Assign Project Dialog ─────────────────────────────────────────── */}
      <Dialog open={assignProjOpen} onOpenChange={setAssignProjOpen}>
        <DialogContent
          className="sm:max-w-sm"
          data-ocid="dialog-assign-project"
        >
          <DialogHeader>
            <DialogTitle className="font-display">Assign Project</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-1.5">
              <Label>Project</Label>
              <Select value={assignProjId} onValueChange={setAssignProjId}>
                <SelectTrigger data-ocid="select-assign-project">
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent>
                  {projects
                    .filter((p) => {
                      const t = teams.find((t) => t.id === assignProjTeamId);
                      return t && !t.projectIds.includes(p.id);
                    })
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAssignProjOpen(false)}
              data-ocid="btn-cancel-assign-project"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAssignProject}
              disabled={!assignProjId}
              data-ocid="btn-confirm-assign-project"
            >
              Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add / Edit Member Modal ──────────────────────────────────────── */}
      <Dialog open={memberModalOpen} onOpenChange={setMemberModalOpen}>
        <DialogContent
          className="w-full max-w-xl mx-0 sm:mx-auto h-full sm:h-auto sm:max-h-[90vh] overflow-y-auto rounded-none sm:rounded-lg"
          data-ocid="dialog-member"
        >
          <DialogHeader>
            <DialogTitle className="font-display">
              {memberModalTarget
                ? `Edit ${memberModalTarget.name}`
                : "Add Team Member"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Name + Email — single col mobile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="m-name">Full Name *</Label>
                <Input
                  id="m-name"
                  value={mForm.name}
                  onChange={(e) =>
                    setMForm((f) => ({ ...f, name: e.target.value }))
                  }
                  data-ocid="input-member-name"
                  disabled={
                    currentRole === "staff" &&
                    currentUserId !== memberModalTarget?.id
                  }
                  required
                  className="min-h-[44px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-email">Email *</Label>
                <Input
                  id="m-email"
                  type="email"
                  value={mForm.email}
                  onChange={(e) =>
                    setMForm((f) => ({ ...f, email: e.target.value }))
                  }
                  data-ocid="input-member-email"
                  disabled={
                    currentRole === "staff" &&
                    currentUserId !== memberModalTarget?.id
                  }
                  required
                  className="min-h-[44px]"
                />
              </div>

              {/* Role + Title */}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Select
                  value={mForm.role}
                  onValueChange={(v) => setMForm((f) => ({ ...f, role: v }))}
                  disabled={currentRole !== "admin"}
                >
                  <SelectTrigger
                    data-ocid="select-member-role"
                    className="min-h-[44px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="staff">Staff</SelectItem>
                    <SelectItem value="project_manager">
                      Project Manager
                    </SelectItem>
                    <SelectItem value="admin">Administrator</SelectItem>
                  </SelectContent>
                </Select>
                {currentRole !== "admin" && (
                  <p className="text-xs text-muted-foreground">
                    Only admins can change roles.
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-title">Title / Position</Label>
                <Input
                  id="m-title"
                  value={mForm.title}
                  onChange={(e) =>
                    setMForm((f) => ({ ...f, title: e.target.value }))
                  }
                  data-ocid="input-member-title"
                  className="min-h-[44px]"
                />
              </div>
            </div>

            {/* Employment Type + Weekly Hours */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Employment Type</Label>
                <Select
                  value={mForm.employmentType}
                  onValueChange={(v) =>
                    setMForm((f) => ({ ...f, employmentType: v }))
                  }
                  disabled={currentRole === "staff"}
                >
                  <SelectTrigger
                    data-ocid="select-member-employment"
                    className="min-h-[44px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full_time">Full-Time</SelectItem>
                    <SelectItem value="part_time">Part-Time</SelectItem>
                    <SelectItem value="subcontractor">Subcontractor</SelectItem>
                    <SelectItem value="contractor">Contractor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-weekly">Weekly Hours</Label>
                <Input
                  id="m-weekly"
                  type="number"
                  min={1}
                  max={60}
                  value={mForm.weeklyHours}
                  onChange={(e) =>
                    setMForm((f) => ({ ...f, weeklyHours: e.target.value }))
                  }
                  data-ocid="input-member-weekly-hours"
                  disabled={currentRole === "staff"}
                  className="min-h-[44px]"
                />
              </div>
            </div>

            {/* Availability */}
            <div className="space-y-2">
              <Label>
                Availability:{" "}
                <span className="text-accent font-semibold">
                  {mForm.availabilityPct}%
                </span>
              </Label>
              <Slider
                value={[mForm.availabilityPct]}
                onValueChange={([v]) =>
                  setMForm((f) => ({ ...f, availabilityPct: v }))
                }
                min={0}
                max={100}
                step={5}
                disabled={currentRole === "staff"}
                data-ocid="slider-availability"
              />
              <p className="text-xs text-muted-foreground">
                Fraction of weekly hours bookable for project work
              </p>
            </div>

            {/* Rates — admin/manager only */}
            {currentRole !== "staff" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="m-bill">Billable Rate ($/hr)</Label>
                  <Input
                    id="m-bill"
                    type="number"
                    min={0}
                    step={5}
                    value={mForm.billableRate}
                    onChange={(e) =>
                      setMForm((f) => ({ ...f, billableRate: e.target.value }))
                    }
                    data-ocid="input-member-billable-rate"
                    disabled={currentRole === "project_manager"}
                    className="min-h-[44px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="m-cost">Cost Rate ($/hr)</Label>
                  <Input
                    id="m-cost"
                    type="number"
                    min={0}
                    step={5}
                    value={mForm.costRate}
                    onChange={(e) =>
                      setMForm((f) => ({ ...f, costRate: e.target.value }))
                    }
                    data-ocid="input-member-cost-rate"
                    disabled={currentRole !== "admin"}
                    className="min-h-[44px]"
                  />
                  {currentRole !== "admin" && (
                    <p className="text-xs text-muted-foreground">Admin only</p>
                  )}
                </div>
              </div>
            )}

            {/* Skills */}
            <div className="space-y-1.5">
              <Label>Skills</Label>
              <SkillsInput
                selected={mForm.skills}
                onChange={(skills) => setMForm((f) => ({ ...f, skills }))}
                inputValue={mForm.skillInput}
                onInputChange={(v) =>
                  setMForm((f) => ({ ...f, skillInput: v }))
                }
              />
            </div>

            {/* Team + Group assignment */}
            {!memberModalTarget && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
                <div className="space-y-1.5">
                  <Label>Assign to Team</Label>
                  <Select
                    value={mForm.teamId}
                    onValueChange={(v) =>
                      setMForm((f) => ({ ...f, teamId: v, groupId: "" }))
                    }
                  >
                    <SelectTrigger data-ocid="select-member-team">
                      <SelectValue placeholder="Select team" />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Assign to Group</Label>
                  <Select
                    value={mForm.groupId}
                    onValueChange={(v) =>
                      setMForm((f) => ({ ...f, groupId: v }))
                    }
                    disabled={!mForm.teamId}
                  >
                    <SelectTrigger data-ocid="select-member-group">
                      <SelectValue placeholder="Select group" />
                    </SelectTrigger>
                    <SelectContent>
                      {groups
                        .filter((g) => g.teamId === mForm.teamId)
                        .map((g) => (
                          <SelectItem key={g.id} value={g.id}>
                            {g.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* Start date */}
            {!memberModalTarget && (
              <div className="space-y-1.5">
                <Label htmlFor="m-start">Start Date</Label>
                <Input
                  id="m-start"
                  type="date"
                  value={mForm.startDate}
                  onChange={(e) =>
                    setMForm((f) => ({ ...f, startDate: e.target.value }))
                  }
                  data-ocid="input-member-start-date"
                />
              </div>
            )}

            {/* Email invite toggle */}
            {!memberModalTarget && (
              <div className="flex items-center gap-3 pt-2 border-t border-border">
                <input
                  type="checkbox"
                  id="toggle-send-invite"
                  checked={mForm.sendInviteEmail}
                  onChange={(e) =>
                    setMForm((f) => ({
                      ...f,
                      sendInviteEmail: e.target.checked,
                    }))
                  }
                  className="size-4 rounded accent-accent cursor-pointer"
                  data-ocid="toggle-send-invite"
                />
                <Label
                  htmlFor="toggle-send-invite"
                  className="cursor-pointer font-normal"
                >
                  Send email invitation to join C-CORE OS
                </Label>
              </div>
            )}
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => {
                setMemberModalOpen(false);
                setMemberModalTarget(null);
              }}
              data-ocid="btn-cancel-member"
              className="w-full sm:w-auto min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveMember}
              data-ocid="btn-save-member"
              className="w-full sm:w-auto min-h-[44px]"
            >
              {memberModalTarget ? "Save Changes" : "Add Member"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Archive member confirmation ───────────────────────────────────── */}
      <ArchiveDialog
        open={!!archiveMemberTarget}
        onOpenChange={(v) => {
          if (!v) setArchiveMemberTarget(null);
        }}
        entityName={archiveMemberTarget?.name ?? ""}
        entityType="team member"
        onConfirm={(reason) => {
          if (!archiveMemberTarget || !currentUser) return;
          const actor = {
            id: currentUserId,
            name: currentUser.name,
            role: currentRole,
          };
          archiveRecord(
            "team_member",
            archiveMemberTarget.id,
            archiveMemberTarget.name,
            archiveMemberTarget as unknown as Record<string, unknown>,
            actor,
            currentUser.firmId,
            reason,
          );
          logAction(
            "team_member",
            archiveMemberTarget.id,
            archiveMemberTarget.name,
            "archived",
            actor,
            currentUser.firmId,
            reason,
          );
          queryClient.setQueryData<User[]>(["users"], (old) =>
            (old ?? []).filter((u) => u.id !== archiveMemberTarget.id),
          );
          toast.success(`${archiveMemberTarget.name} archived.`);
          setArchiveMemberTarget(null);
        }}
      />
    </AppLayout>
  );
}
