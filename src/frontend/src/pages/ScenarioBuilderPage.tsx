import ApplyScenarioModal from "@/components/ApplyScenarioModal";
import EmptyState from "@/components/EmptyState";
import MobileDesktopRequired from "@/components/MobileDesktopRequired";
import ProjectLink from "@/components/ProjectLink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DEMO_ALLOCATIONS,
  useProjects,
  useResourceAllocations,
  useUsers,
} from "@/hooks/useBackend";
import type { Project, ResourceAllocation, User } from "@/hooks/useBackend";
import AppLayout from "@/layouts/AppLayout";
import { useBriefingsStore, useScenariosStore } from "@/store/appStore";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  BarChart2,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Copy,
  Flame,
  GitCompare,
  Info,
  Layers,
  Lightbulb,
  Maximize2,
  Minimize2,
  NotebookPen,
  Pencil,
  Pin,
  Plus,
  Shield,
  Sparkles,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  Legend,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import IntelligencePanel from "./scenario/IntelligencePanel";
import ProjectGantt from "./scenario/ProjectGantt";
import RiskGauge from "./scenario/RiskGauge";
import ScenarioBuilderGuide from "./scenario/ScenarioBuilderGuide";
import UtilizationHeatmap from "./scenario/UtilizationHeatmap";
import {
  computeRiskScore,
  getComparisonMetric,
  getUtilBg,
  runAnalysis,
  utilLabel,
} from "./scenario/engine";
import type {
  ChangeType,
  ImpactAnalysis,
  Recommendation,
  RiskFlag,
  Scenario,
  ScenarioChange,
  ScenarioStatus,
} from "./scenario/types";

// ── Change type meta ──────────────────────────────────────────────────────────

function changeTypeMeta(type: ChangeType): {
  label: string;
  color: string;
  icon: React.ReactNode;
} {
  switch (type) {
    case "move_resource":
      return {
        label: "Move Resource",
        color: "border-accent/60 bg-accent/5",
        icon: <ArrowRight className="size-3.5 text-accent" />,
      };
    case "add_resource":
      return {
        label: "Add Resource",
        color: "border-success/60 bg-success/5",
        icon: <UserPlus className="size-3.5 text-success" />,
      };
    case "remove_resource":
      return {
        label: "Remove Resource",
        color: "border-destructive/60 bg-destructive/5",
        icon: <UserMinus className="size-3.5 text-destructive" />,
      };
    case "adjust_availability":
      return {
        label: "Adjust Availability",
        color: "border-warning/60 bg-warning/5",
        icon: <Zap className="size-3.5 text-warning" />,
      };
    case "add_project":
      return {
        label: "New Project",
        color: "border-primary/60 bg-primary/5",
        icon: <Plus className="size-3.5 text-primary" />,
      };
    case "extend_deadline":
      return {
        label: "Extend Deadline",
        color: "border-warning/60 bg-warning/5",
        icon: <TrendingDown className="size-3.5 text-warning" />,
      };
    case "resource_pto":
      return {
        label: "PTO / Leave",
        color: "border-accent/40 bg-accent/5",
        icon: <Shield className="size-3.5 text-accent" />,
      };
  }
}

function severityClass(s: RiskFlag["severity"]) {
  if (s === "Critical") return "border-destructive/50 bg-destructive/10";
  if (s === "High") return "border-warning/50 bg-warning/10";
  if (s === "Medium") return "border-warning/30 bg-warning/5";
  return "border-border/40 bg-card/50";
}

function severityIcon(s: RiskFlag["severity"]) {
  if (s === "Critical")
    return <XCircle className="size-4 text-destructive shrink-0" />;
  if (s === "High") return <Flame className="size-4 text-warning shrink-0" />;
  if (s === "Medium")
    return <AlertTriangle className="size-4 text-warning shrink-0" />;
  return <Info className="size-4 text-accent shrink-0" />;
}

// ── Change Form ────────────────────────────────────────────────────────────────

function ChangeForm({
  users,
  projects,
  onAdd,
  onCancel,
}: {
  users: User[];
  projects: Project[];
  onAdd: (chg: ScenarioChange) => void;
  onCancel: () => void;
}) {
  const [type, setType] = useState<ChangeType>("move_resource");
  const [fromProject, setFromProject] = useState("");
  const [toProject, setToProject] = useState("");
  const [userId, setUserId] = useState("");
  const [weeklyHours, setWeeklyHours] = useState("10");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("2026-05-01");
  const [endDate, setEndDate] = useState("2026-06-30");

  const activeProjects = projects.filter(
    (p) => p.status === "active" || p.status === "on_hold",
  );

  function buildDescription(): string {
    const user = users.find((u) => u.id === userId);
    const src = projects.find((p) => p.id === fromProject);
    const dst = projects.find((p) => p.id === toProject);
    switch (type) {
      case "move_resource":
        return `Move ${user?.name ?? "?"} from ${src?.name ?? "?"} → ${dst?.name ?? "?"} at ${weeklyHours}h/week`;
      case "add_resource":
        return `Add ${user?.name ?? "?"} to ${dst?.name ?? "?"} at ${weeklyHours}h/week`;
      case "remove_resource":
        return `Remove ${user?.name ?? "?"} from ${src?.name ?? "?"}`;
      case "adjust_availability":
        return `Adjust ${user?.name ?? "?"}'s availability to ${weeklyHours}%`;
      case "add_project":
        return description || "New project added";
      case "extend_deadline":
        return `Extend ${src?.name ?? "?"} deadline by ${weeklyHours} weeks`;
      case "resource_pto":
        return `${user?.name ?? "?"} on PTO ${startDate} – ${endDate}`;
    }
  }

  function handleAdd() {
    const chg: ScenarioChange = {
      id: `chg-${Date.now()}`,
      type,
      description: buildDescription(),
      params: {
        userId,
        fromProject,
        toProject,
        weeklyHours: Number(weeklyHours),
        startDate,
        endDate,
      },
    };
    onAdd(chg);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-accent/30 bg-accent/5 p-4 space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-accent">Add Change</div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onCancel}
          className="h-7 px-2 text-muted-foreground"
        >
          Cancel
        </Button>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="change-type"
          className="text-xs text-muted-foreground font-medium"
        >
          Change Type
        </label>
        <Select value={type} onValueChange={(v) => setType(v as ChangeType)}>
          <SelectTrigger
            id="change-type"
            data-ocid="change-type-select"
            className="bg-card border-border/60 text-sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="move_resource">Move Resource</SelectItem>
            <SelectItem value="add_resource">Add Resource</SelectItem>
            <SelectItem value="remove_resource">Remove Resource</SelectItem>
            <SelectItem value="adjust_availability">
              Adjust Availability
            </SelectItem>
            <SelectItem value="add_project">Add New Project</SelectItem>
            <SelectItem value="extend_deadline">Extend Deadline</SelectItem>
            <SelectItem value="resource_pto">Model PTO / Leave</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {(type === "move_resource" ||
        type === "add_resource" ||
        type === "remove_resource" ||
        type === "adjust_availability" ||
        type === "resource_pto") && (
        <div className="space-y-1.5">
          <label
            htmlFor="change-user"
            className="text-xs text-muted-foreground font-medium"
          >
            Team Member
          </label>
          <Select value={userId} onValueChange={setUserId}>
            <SelectTrigger
              id="change-user"
              data-ocid="change-user-select"
              className="bg-card border-border/60 text-sm"
            >
              <SelectValue placeholder="Select person…" />
            </SelectTrigger>
            <SelectContent>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name} — {u.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {(type === "move_resource" ||
        type === "remove_resource" ||
        type === "extend_deadline") && (
        <div className="space-y-1.5">
          <label
            htmlFor="change-from"
            className="text-xs text-muted-foreground font-medium"
          >
            {type === "extend_deadline" ? "Project" : "From Project"}
          </label>
          <Select value={fromProject} onValueChange={setFromProject}>
            <SelectTrigger
              id="change-from"
              data-ocid="change-from-select"
              className="bg-card border-border/60 text-sm"
            >
              <SelectValue placeholder="Select project…" />
            </SelectTrigger>
            <SelectContent>
              {activeProjects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {(type === "move_resource" || type === "add_resource") && (
        <div className="space-y-1.5">
          <label
            htmlFor="change-to"
            className="text-xs text-muted-foreground font-medium"
          >
            To Project
          </label>
          <Select value={toProject} onValueChange={setToProject}>
            <SelectTrigger
              id="change-to"
              data-ocid="change-to-select"
              className="bg-card border-border/60 text-sm"
            >
              <SelectValue placeholder="Target project…" />
            </SelectTrigger>
            <SelectContent>
              {activeProjects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {(type === "move_resource" ||
        type === "add_resource" ||
        type === "adjust_availability" ||
        type === "extend_deadline") && (
        <div className="space-y-1.5">
          <label
            htmlFor="change-hours"
            className="text-xs text-muted-foreground font-medium"
          >
            {type === "adjust_availability"
              ? "Availability %"
              : type === "extend_deadline"
                ? "Extension (weeks)"
                : "Hours / Week"}
          </label>
          <Input
            id="change-hours"
            type="number"
            min={1}
            value={weeklyHours}
            onChange={(e) => setWeeklyHours(e.target.value)}
            data-ocid="change-hours-input"
            className="bg-card border-border/60 text-sm"
          />
        </div>
      )}

      {(type === "resource_pto" ||
        type === "move_resource" ||
        type === "add_resource") && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="change-start"
              className="text-xs text-muted-foreground font-medium"
            >
              Start Date
            </label>
            <Input
              id="change-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              data-ocid="change-start-input"
              className="bg-card border-border/60 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="change-end"
              className="text-xs text-muted-foreground font-medium"
            >
              End Date
            </label>
            <Input
              id="change-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              data-ocid="change-end-input"
              className="bg-card border-border/60 text-sm"
            />
          </div>
        </div>
      )}

      {type === "add_project" && (
        <div className="space-y-1.5">
          <label
            htmlFor="change-proj-desc"
            className="text-xs text-muted-foreground font-medium"
          >
            Project Description
          </label>
          <Input
            id="change-proj-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="New project requiring 800h of Technical Consulting over 4 months"
            data-ocid="change-desc-input"
            className="bg-card border-border/60 text-sm"
          />
        </div>
      )}

      <Button
        size="sm"
        onClick={handleAdd}
        data-ocid="btn-add-change"
        className="w-full gap-2"
      >
        <Plus className="size-3.5" />
        Add Change to Scenario
      </Button>
    </motion.div>
  );
}

// ── Scenario List ──────────────────────────────────────────────────────────────

const LABEL_COLORS: Record<
  string,
  { bg: string; border: string; dot: string }
> = {
  red: { bg: "bg-red-500/20", border: "border-red-500/50", dot: "bg-red-500" },
  orange: {
    bg: "bg-orange-500/20",
    border: "border-orange-500/50",
    dot: "bg-orange-500",
  },
  yellow: {
    bg: "bg-yellow-500/20",
    border: "border-yellow-500/50",
    dot: "bg-yellow-500",
  },
  green: {
    bg: "bg-green-500/20",
    border: "border-green-500/50",
    dot: "bg-green-500",
  },
  blue: {
    bg: "bg-blue-500/20",
    border: "border-blue-500/50",
    dot: "bg-blue-500",
  },
  purple: {
    bg: "bg-purple-500/20",
    border: "border-purple-500/50",
    dot: "bg-purple-500",
  },
};
const LABEL_KEYS = Object.keys(LABEL_COLORS);

function StatusChip({
  s,
  isBaseline,
}: { s: ScenarioStatus; isBaseline?: boolean }) {
  if (isBaseline)
    return (
      <Badge
        variant="outline"
        className="border-border/50 text-muted-foreground text-[10px]"
      >
        Base
      </Badge>
    );
  if (s === "Finalized")
    return (
      <Badge
        variant="outline"
        className="border-success/50 text-success text-[10px]"
      >
        Final
      </Badge>
    );
  if (s === "Analyzing")
    return (
      <Badge
        variant="outline"
        className="border-accent/50 text-accent text-[10px] gap-1"
      >
        <span className="size-1.5 rounded-full bg-accent animate-pulse" />
        Analyzing
      </Badge>
    );
  if (s === "Archived")
    return (
      <Badge
        variant="outline"
        className="border-border/50 text-muted-foreground/60 text-[10px]"
      >
        Archived
      </Badge>
    );
  return (
    <Badge
      variant="outline"
      className="border-warning/40 text-warning text-[10px]"
    >
      Draft
    </Badge>
  );
}

function ScenarioList({
  scenarios,
  activeId,
  onSelect,
  onCreate,
  onDelete,
  onCompare,
  onUpdate,
  onDuplicate,
}: {
  scenarios: Scenario[];
  activeId: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  onCompare: () => void;
  onUpdate: (id: string, patch: Partial<Scenario>) => void;
  onDuplicate: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false);
  const [bulkSelected, setBulkSelected] = useState<Set<string>>(new Set());
  const [colorPickerFor, setColorPickerFor] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingId]);

  function startEdit(sc: Scenario) {
    setEditingId(sc.id);
    setEditName(sc.name);
  }

  function commitEdit(id: string) {
    if (editName.trim()) onUpdate(id, { name: editName.trim() });
    setEditingId(null);
  }

  function toggleNote(id: string) {
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleBulk(id: string) {
    setBulkSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function deleteSelected() {
    for (const id of bulkSelected) onDelete(id);
    setBulkSelected(new Set());
  }

  const visible = scenarios.filter((sc) =>
    showArchived
      ? sc.status === "Archived" || sc.archived
      : sc.status !== "Archived" && !sc.archived,
  );
  const pinnedFirst = [...visible].sort((a, b) => {
    if (a.isBaseline && !b.isBaseline) return -1;
    if (!a.isBaseline && b.isBaseline) return 1;
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return 0;
  });

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-3 border-b border-border/40 space-y-2">
        <Button
          size="sm"
          className="w-full gap-2 text-xs"
          onClick={onCreate}
          data-ocid="btn-new-scenario"
        >
          <Plus className="size-3.5" />
          New Scenario
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="w-full gap-2 text-xs"
          onClick={onCompare}
          data-ocid="btn-compare-scenarios"
        >
          <GitCompare className="size-3.5" />
          Compare Scenarios
        </Button>
        <button
          type="button"
          onClick={() => {
            setShowArchived((v) => !v);
            setBulkSelected(new Set());
          }}
          className="w-full text-[10px] text-muted-foreground hover:text-foreground transition-colors py-0.5"
          data-ocid="btn-toggle-archived"
        >
          {showArchived ? "← Hide Archived" : "Show Archived"}
        </button>
      </div>

      {/* Bulk action bar */}
      {bulkSelected.size > 0 && (
        <div className="px-3 py-2 bg-destructive/10 border-b border-destructive/20 flex items-center justify-between gap-2">
          <span className="text-[11px] text-destructive font-medium">
            {bulkSelected.size} selected
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setBulkSelected(new Set())}
              className="text-[11px] text-muted-foreground hover:text-foreground transition-colors px-1.5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              data-ocid="btn-bulk-delete"
              className="text-[11px] text-destructive font-semibold hover:underline px-1.5"
            >
              Delete All
            </button>
          </div>
        </div>
      )}

      <ScrollArea className="flex-1 min-h-0">
        <div className="p-2 space-y-1">
          {pinnedFirst.filter((sc) => !sc.isBaseline).length === 0 && (
            <div className="px-2 pt-4 pb-2 flex flex-col items-center gap-2 text-center py-6">
              <div className="size-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <GitCompare className="size-5 text-accent" />
              </div>
              <p className="text-xs font-semibold text-foreground">
                {showArchived ? "No archived scenarios" : "No scenarios yet"}
              </p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {showArchived
                  ? "Archive scenarios to clean up your list."
                  : "Build a what-if scenario to model staffing changes."}
              </p>
            </div>
          )}

          {pinnedFirst.map((sc, i) => {
            const lc = sc.label ? LABEL_COLORS[sc.label] : null;
            const isExpanded = expandedNotes.has(sc.id);
            const isEditing = editingId === sc.id;

            return (
              <motion.div
                key={sc.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                data-ocid={`scenario-item-${sc.id}`}
                className={[
                  "rounded-lg border transition-colors group",
                  activeId === sc.id
                    ? "border-accent/40 bg-accent/10"
                    : "border-transparent hover:border-border/40 hover:bg-card/60",
                  lc ? `${lc.border} border-l-[3px]` : "",
                ].join(" ")}
              >
                <div className="px-3 py-2.5">
                  {/* Row 1: checkbox + name + badge */}
                  <div className="flex items-start gap-1.5">
                    {!sc.isBaseline && (
                      <input
                        type="checkbox"
                        checked={bulkSelected.has(sc.id)}
                        onChange={() => toggleBulk(sc.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-0.5 shrink-0 accent-accent cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
                        data-ocid={`scenario-checkbox-${sc.id}`}
                        aria-label={`Select ${sc.name}`}
                      />
                    )}
                    <button
                      type="button"
                      className="flex-1 min-w-0 text-left cursor-pointer bg-transparent border-0 p-0"
                      onClick={() => !isEditing && onSelect(sc.id)}
                    >
                      {isEditing ? (
                        <input
                          ref={inputRef}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onBlur={() => commitEdit(sc.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitEdit(sc.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full text-xs font-semibold bg-transparent border-b border-accent outline-none text-foreground pb-0.5"
                          data-ocid={`scenario-rename-input-${sc.id}`}
                        />
                      ) : (
                        <span
                          className={`text-xs font-semibold leading-snug line-clamp-2 ${activeId === sc.id ? "text-accent" : "text-foreground"}`}
                        >
                          {sc.isBaseline && (
                            <Star className="size-3 inline mr-1 text-warning" />
                          )}
                          {sc.pinned && !sc.isBaseline && (
                            <Pin className="size-2.5 inline mr-1 text-accent" />
                          )}
                          {sc.winner && <span className="mr-1">✦</span>}
                          {sc.name}
                        </span>
                      )}
                    </button>
                    <StatusChip s={sc.status} isBaseline={sc.isBaseline} />
                  </div>

                  {/* Row 2: date + hover actions */}
                  <div className="flex items-center justify-between mt-1.5 ml-0.5">
                    <span className="text-[10px] text-muted-foreground">
                      {sc.createdAt}
                    </span>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {/* Rename */}
                      {!sc.isBaseline && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startEdit(sc);
                          }}
                          data-ocid={`btn-rename-scenario-${sc.id}`}
                          className="size-5 flex items-center justify-center rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
                          title="Rename"
                        >
                          <Pencil className="size-2.5" />
                        </button>
                      )}
                      {/* Pin */}
                      {!sc.isBaseline && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdate(sc.id, { pinned: !sc.pinned });
                          }}
                          data-ocid={`btn-pin-scenario-${sc.id}`}
                          className={`size-5 flex items-center justify-center rounded hover:bg-muted/50 transition-colors ${sc.pinned ? "text-accent" : "text-muted-foreground hover:text-foreground"}`}
                          title={sc.pinned ? "Unpin" : "Pin to top"}
                        >
                          <Pin className="size-2.5" />
                        </button>
                      )}
                      {/* Notes */}
                      {!sc.isBaseline && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleNote(sc.id);
                          }}
                          data-ocid={`btn-notes-scenario-${sc.id}`}
                          className={`size-5 flex items-center justify-center rounded hover:bg-muted/50 transition-colors ${isExpanded ? "text-accent" : "text-muted-foreground hover:text-foreground"}`}
                          title="Notes"
                        >
                          <NotebookPen className="size-2.5" />
                        </button>
                      )}
                      {/* Color picker */}
                      {!sc.isBaseline && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setColorPickerFor(
                              colorPickerFor === sc.id ? null : sc.id,
                            );
                          }}
                          data-ocid={`btn-color-scenario-${sc.id}`}
                          className="size-5 flex items-center justify-center rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
                          title="Color tag"
                        >
                          <span
                            className={`size-2.5 rounded-full border ${lc ? `${lc.dot} ${lc.border}` : "border-border bg-muted"}`}
                          />
                        </button>
                      )}
                      {/* Duplicate */}
                      {!sc.isBaseline && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicate(sc.id);
                          }}
                          data-ocid={`btn-duplicate-scenario-${sc.id}`}
                          className="size-5 flex items-center justify-center rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
                          title="Duplicate"
                        >
                          <Copy className="size-2.5" />
                        </button>
                      )}
                      {/* Archive / Unarchive */}
                      {!sc.isBaseline && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdate(sc.id, {
                              archived: !sc.archived,
                              status: sc.archived ? "Draft" : "Archived",
                            });
                          }}
                          data-ocid={`btn-archive-scenario-${sc.id}`}
                          className="size-5 flex items-center justify-center rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
                          title={sc.archived ? "Unarchive" : "Archive"}
                        >
                          <Archive className="size-2.5" />
                        </button>
                      )}
                      {/* Delete */}
                      {!sc.isBaseline && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(sc.id);
                          }}
                          data-ocid={`btn-delete-scenario-${sc.id}`}
                          className="size-5 flex items-center justify-center rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="size-2.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Color picker row */}
                  {colorPickerFor === sc.id && (
                    <div className="flex items-center gap-1.5 mt-2 ml-0.5">
                      <span className="text-[10px] text-muted-foreground">
                        Tag:
                      </span>
                      {LABEL_KEYS.map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdate(sc.id, {
                              label: key as Scenario["label"],
                            });
                            setColorPickerFor(null);
                          }}
                          data-ocid={`btn-color-${key}-${sc.id}`}
                          className={`size-4 rounded-full transition-transform hover:scale-125 ${LABEL_COLORS[key].dot} ${sc.label === key ? "ring-2 ring-offset-1 ring-foreground/40" : ""}`}
                          title={key}
                        />
                      ))}
                      {sc.label && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdate(sc.id, { label: undefined });
                            setColorPickerFor(null);
                          }}
                          className="text-[10px] text-muted-foreground hover:text-foreground"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  )}

                  {/* Notes area */}
                  {isExpanded && !sc.isBaseline && (
                    <div
                      className="mt-2"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                      role="presentation"
                    >
                      <Textarea
                        value={sc.description ?? ""}
                        onChange={(e) =>
                          onUpdate(sc.id, { description: e.target.value })
                        }
                        placeholder="Add notes about this scenario's hypothesis…"
                        className="text-[11px] min-h-[56px] resize-none bg-card/50 border-border/40"
                        data-ocid={`scenario-notes-${sc.id}`}
                      />
                    </div>
                  )}

                  {sc.changes.length > 0 && (
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      {sc.changes.length} change
                      {sc.changes.length > 1 ? "s" : ""} modeled
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}

// ── Scenario Canvas (center panel) — Guided 5-step flow ──────────────────────

type GuidedStep = 1 | 2 | 3 | 4 | 5;

const GUIDED_STEPS: { id: GuidedStep; label: string; short: string }[] = [
  { id: 1, short: "Problem", label: "Define Problem" },
  { id: 2, short: "Constraints", label: "Set Constraints" },
  { id: 3, short: "Build", label: "Build Scenario" },
  { id: 4, short: "Risks", label: "Review Risks" },
  { id: 5, short: "Recommend", label: "Get Recommendation" },
];

function StepIndicator({
  current,
  onNavigate,
}: { current: GuidedStep; onNavigate: (s: GuidedStep) => void }) {
  return (
    <div className="flex items-center gap-0 px-5 py-3 border-b border-border/40 bg-card/20 overflow-x-auto scrollbar-none shrink-0">
      {GUIDED_STEPS.map((step, idx) => {
        const done = step.id < current;
        const active = step.id === current;
        return (
          <div key={step.id} className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(step.id)}
              data-ocid={`guided-step-${step.id}`}
              className="flex items-center gap-1.5 group"
            >
              <div
                className={`size-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-colors ${active ? "bg-accent text-white shadow-sm" : done ? "bg-success/20 text-success border border-success/40" : "bg-muted/50 text-muted-foreground border border-border/40 group-hover:border-accent/40 group-hover:text-accent"}`}
              >
                {done ? <CheckCircle2 className="size-3.5" /> : step.id}
              </div>
              <span
                className={`text-[11px] font-medium hidden sm:block transition-colors ${active ? "text-accent" : done ? "text-success" : "text-muted-foreground group-hover:text-foreground"}`}
              >
                {step.short}
              </span>
            </button>
            {idx < GUIDED_STEPS.length - 1 && (
              <div
                className={`w-4 h-px mx-1 shrink-0 ${step.id < current ? "bg-success/40" : "bg-border/50"}`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function ScenarioCanvas({
  scenario,
  users,
  projects,
  allocations,
  onAnalyze,
  onAddChange,
  onDeleteChange,
  isAnalyzing,
  analysis,
  riskScore,
  onFinalizeScenario,
}: {
  scenario: Scenario;
  users: User[];
  projects: Project[];
  allocations: ResourceAllocation[];
  onAnalyze: () => void;
  onAddChange: (chg: ScenarioChange) => void;
  onDeleteChange: (id: string) => void;
  isAnalyzing: boolean;
  analysis: ImpactAnalysis | null;
  riskScore: number;
  onFinalizeScenario?: (id: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [activeView, setActiveView] = useState<"changes" | "heatmap" | "gantt">(
    "changes",
  );

  // Load guided step from localStorage per scenario
  const stepKey = `ccore_guided_step_${scenario.id}`;
  const [guidedStep, setGuidedStep] = useState<GuidedStep>(() => {
    try {
      return (Number(localStorage.getItem(stepKey)) || 1) as GuidedStep;
    } catch {
      return 1;
    }
  });

  // Load step 1 + step 2 state from localStorage
  const s1Key = `ccore_step1_${scenario.id}`;
  const s2Key = `ccore_step2_${scenario.id}`;
  const [planType, setPlanType] = useState<string>(() => {
    try {
      return (
        JSON.parse(localStorage.getItem(s1Key) ?? "{}").planType ??
        "resource_allocation"
      );
    } catch {
      return "resource_allocation";
    }
  });
  const [planGoal, setPlanGoal] = useState<string>(() => {
    try {
      return (
        JSON.parse(localStorage.getItem(s1Key) ?? "{}").planGoal ??
        "maximize_utilization"
      );
    } catch {
      return "maximize_utilization";
    }
  });
  const [s1Start, setS1Start] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem(s1Key) ?? "{}").startDate ?? "";
    } catch {
      return "";
    }
  });
  const [s1End, setS1End] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem(s1Key) ?? "{}").endDate ?? "";
    } catch {
      return "";
    }
  });
  const [budget, setBudget] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem(s2Key) ?? "{}").budget ?? "";
    } catch {
      return "";
    }
  });
  const [riskTol, setRiskTol] = useState<string>(() => {
    try {
      return (
        JSON.parse(localStorage.getItem(s2Key) ?? "{}").riskTolerance ??
        "balanced"
      );
    } catch {
      return "balanced";
    }
  });

  // Persist guided step
  useEffect(() => {
    try {
      localStorage.setItem(stepKey, String(guidedStep));
    } catch {}
  }, [guidedStep, stepKey]);
  // Persist step 1
  useEffect(() => {
    try {
      localStorage.setItem(
        s1Key,
        JSON.stringify({
          planType,
          planGoal,
          startDate: s1Start,
          endDate: s1End,
        }),
      );
    } catch {}
  }, [planType, planGoal, s1Start, s1End, s1Key]);
  // Persist step 2
  useEffect(() => {
    try {
      localStorage.setItem(
        s2Key,
        JSON.stringify({ budget, riskTolerance: riskTol }),
      );
    } catch {}
  }, [budget, riskTol, s2Key]);

  function navigate(s: GuidedStep) {
    setGuidedStep(s);
  }

  if (scenario.isBaseline) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="px-5 py-4 border-b border-border/40 bg-card/30 shrink-0">
          <div className="flex items-center gap-2">
            <Star className="size-4 text-warning" />
            <div>
              <div className="text-sm font-semibold text-foreground">
                {scenario.name}
              </div>
              <div className="text-xs text-muted-foreground">
                Read-only — reflects live allocation state
              </div>
            </div>
          </div>
        </div>
        <div className="px-5 pt-3 flex items-center gap-1.5 shrink-0">
          {[
            { id: "changes" as const, label: "Overview" },
            { id: "heatmap" as const, label: "Utilization Heatmap" },
            { id: "gantt" as const, label: "Project Timeline" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveView(t.id)}
              data-ocid={`canvas-view-${t.id}`}
              className={`px-3 py-1.5 text-[11px] rounded-lg font-medium transition-colors ${activeView === t.id ? "bg-accent/20 text-accent" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {activeView === "changes" && (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-3 px-8">
              <div className="size-14 mx-auto rounded-2xl bg-accent/10 flex items-center justify-center">
                <BarChart2 className="size-6 text-accent" />
              </div>
              <div className="text-sm font-semibold text-foreground">
                Live State — No Changes
              </div>
              <div className="text-xs text-muted-foreground leading-relaxed">
                The Base Case mirrors your current allocations. Create a new
                scenario to model what-if changes.
              </div>
              <div className="grid grid-cols-2 gap-3 mt-4 text-left">
                {[
                  { label: "Team Members", value: users.length },
                  {
                    label: "Active Projects",
                    value: projects.filter((p) => p.status === "active").length,
                  },
                  { label: "Total Allocations", value: allocations.length },
                  {
                    label: "Firm Utilization",
                    value: `${Math.round((allocations.reduce((s, a) => s + a.weeklyCapHours, 0) / (users.reduce((s, u) => s + (u.weeklyHours * u.availabilityPct) / 100, 0) || 1)) * 100)}%`,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg bg-card/60 border border-border/40 p-3"
                  >
                    <div className="text-xs text-muted-foreground">
                      {item.label}
                    </div>
                    <div className="text-lg font-bold font-display text-accent">
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        {activeView === "heatmap" && (
          <ScrollArea className="flex-1 min-h-0 p-5">
            <UtilizationHeatmap users={users} allocations={allocations} />
          </ScrollArea>
        )}
        {activeView === "gantt" && (
          <ScrollArea className="flex-1 min-h-0 p-5">
            <ProjectGantt projects={projects} />
          </ScrollArea>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Scenario header */}
      <div className="px-5 py-3 border-b border-border/40 bg-card/30 flex items-center justify-between shrink-0">
        <div>
          <div className="text-sm font-semibold text-foreground">
            {scenario.name}
          </div>
          <div className="text-xs text-muted-foreground">
            {scenario.changes.length === 0
              ? "No changes yet — follow the guided steps below"
              : `${scenario.changes.length} change${scenario.changes.length > 1 ? "s" : ""} modeled`}
          </div>
        </div>
        <Button
          size="sm"
          onClick={onAnalyze}
          disabled={scenario.changes.length === 0 || isAnalyzing}
          data-ocid="btn-analyze-scenario"
          className="gap-2 text-xs"
        >
          <Brain className="size-3.5" />
          {isAnalyzing ? "Analyzing…" : "Run Analysis"}
        </Button>
      </div>

      {/* Guided step indicator */}
      <StepIndicator current={guidedStep} onNavigate={navigate} />

      {/* Step content */}
      <ScrollArea className="flex-1 min-h-0">
        <div className="px-5 py-4 space-y-4">
          {/* Step 1: Define Problem */}
          {guidedStep === 1 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div className="rounded-xl border border-accent/20 bg-accent/5 p-4">
                <div className="text-xs font-semibold text-accent uppercase tracking-wider mb-1">
                  Step 1 — Define the Problem
                </div>
                <p className="text-xs text-muted-foreground">
                  What are you trying to solve? Setting this context helps
                  generate more relevant recommendations.
                </p>
              </div>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="step1-plan-type"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Planning Type
                  </label>
                  <Select value={planType} onValueChange={setPlanType}>
                    <SelectTrigger
                      id="step1-plan-type"
                      className="bg-card border-border/60 text-sm"
                      data-ocid="step1-plan-type"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="resource_allocation">
                        Resource Allocation
                      </SelectItem>
                      <SelectItem value="project_staffing">
                        Project Staffing
                      </SelectItem>
                      <SelectItem value="team_scaling">Team Scaling</SelectItem>
                      <SelectItem value="budget_planning">
                        Budget Planning
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="step1-goal"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Primary Goal
                  </label>
                  <Select value={planGoal} onValueChange={setPlanGoal}>
                    <SelectTrigger
                      id="step1-goal"
                      className="bg-card border-border/60 text-sm"
                      data-ocid="step1-goal"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="maximize_utilization">
                        Maximize Utilization
                      </SelectItem>
                      <SelectItem value="minimize_cost">
                        Minimize Cost
                      </SelectItem>
                      <SelectItem value="meet_deadline">
                        Meet Deadline
                      </SelectItem>
                      <SelectItem value="reduce_risk">Reduce Risk</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="step1-start"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Start Date
                    </label>
                    <Input
                      id="step1-start"
                      type="date"
                      value={s1Start}
                      onChange={(e) => setS1Start(e.target.value)}
                      className="bg-card border-border/60 text-sm"
                      data-ocid="step1-start"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="step1-end"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      End Date
                    </label>
                    <Input
                      id="step1-end"
                      type="date"
                      value={s1End}
                      onChange={(e) => setS1End(e.target.value)}
                      className="bg-card border-border/60 text-sm"
                      data-ocid="step1-end"
                    />
                  </div>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => navigate(2)}
                className="w-full gap-2"
                data-ocid="step1-next"
              >
                Next: Set Constraints <ChevronRight className="size-3.5" />
              </Button>
            </motion.div>
          )}

          {/* Step 2: Set Constraints */}
          {guidedStep === 2 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div className="rounded-xl border border-accent/20 bg-accent/5 p-4">
                <div className="text-xs font-semibold text-accent uppercase tracking-wider mb-1">
                  Step 2 — Set Constraints
                </div>
                <p className="text-xs text-muted-foreground">
                  Define the boundaries this scenario must operate within.
                </p>
              </div>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="step2-budget"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Budget Ceiling ($)
                  </label>
                  <Input
                    id="step2-budget"
                    type="number"
                    placeholder="e.g. 50000"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="bg-card border-border/60 text-sm"
                    data-ocid="step2-budget"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="step2-risk-tolerance"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Risk Tolerance
                  </label>
                  <Select value={riskTol} onValueChange={setRiskTol}>
                    <SelectTrigger
                      id="step2-risk-tolerance"
                      className="bg-card border-border/60 text-sm"
                      data-ocid="step2-risk-tolerance"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="conservative">
                        Conservative — prefer lower risk
                      </SelectItem>
                      <SelectItem value="balanced">
                        Balanced — acceptable tradeoffs
                      </SelectItem>
                      <SelectItem value="aggressive">
                        Aggressive — maximize opportunity
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(1)}
                  className="flex-1"
                  data-ocid="step2-back"
                >
                  ← Back
                </Button>
                <Button
                  size="sm"
                  onClick={() => navigate(3)}
                  className="flex-1 gap-2"
                  data-ocid="step2-next"
                >
                  Next: Build Scenario <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </motion.div>
          )}

          {/* Step 3: Build Scenario (changes) */}
          {guidedStep === 3 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              <div className="rounded-xl border border-accent/20 bg-accent/5 p-3">
                <div className="text-xs font-semibold text-accent uppercase tracking-wider mb-0.5">
                  Step 3 — Build Scenario
                </div>
                <p className="text-xs text-muted-foreground">
                  Add what-if changes below. Each change models a hypothetical
                  staffing or project adjustment.
                </p>
              </div>

              {scenario.changes.length === 0 && !showForm && (
                <div className="py-8 text-center space-y-2">
                  <div className="size-12 mx-auto rounded-xl bg-muted/40 flex items-center justify-center">
                    <Plus className="size-5 text-muted-foreground" />
                  </div>
                  <div className="text-sm text-muted-foreground">
                    No changes modeled yet.
                  </div>
                  <div className="text-xs text-muted-foreground/70">
                    Add what-if changes to model cascading impact.
                  </div>
                </div>
              )}

              <AnimatePresence>
                {scenario.changes.map((chg, i) => {
                  const meta = changeTypeMeta(chg.type);
                  return (
                    <motion.div
                      key={chg.id}
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      transition={{ delay: i * 0.05 }}
                      data-ocid={`change-card-${chg.id}`}
                      className={`flex items-start gap-3 rounded-xl border-l-4 border p-3.5 ${meta.color}`}
                    >
                      <div className="size-7 rounded-lg bg-card/70 flex items-center justify-center shrink-0 mt-0.5">
                        {meta.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 border-border/40 text-muted-foreground"
                          >
                            {meta.label}
                          </Badge>
                          {chg.conflict ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 border-warning/50 text-warning"
                            >
                              ⚠ Conflict
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 border-success/40 text-success"
                            >
                              ✓ Valid
                            </Badge>
                          )}
                        </div>
                        <div className="text-sm font-medium text-foreground leading-snug">
                          {chg.description}
                        </div>
                        {chg.conflict && (
                          <div className="mt-1 text-xs text-warning/90">
                            {chg.conflict}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteChange(chg.id)}
                        data-ocid={`btn-delete-change-${chg.id}`}
                        className="size-6 flex items-center justify-center rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition-colors shrink-0"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {showForm && (
                <ChangeForm
                  users={users}
                  projects={projects}
                  onAdd={(chg) => {
                    onAddChange(chg);
                    setShowForm(false);
                  }}
                  onCancel={() => setShowForm(false)}
                />
              )}

              {!showForm && (
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  data-ocid="btn-show-change-form"
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-border/50 text-xs text-muted-foreground hover:border-accent/50 hover:text-accent hover:bg-accent/5 transition-all"
                >
                  <Plus className="size-3.5" />
                  Add What-If Change
                </button>
              )}

              {/* View sub-tabs */}
              <div className="flex items-center gap-1.5 pt-2">
                {[
                  { id: "changes" as const, label: "Changes" },
                  { id: "heatmap" as const, label: "Heatmap" },
                  { id: "gantt" as const, label: "Timeline" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveView(t.id)}
                    data-ocid={`canvas-view-${t.id}`}
                    className={`px-3 py-1.5 text-[11px] rounded-lg font-medium transition-colors ${activeView === t.id ? "bg-accent/20 text-accent" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {activeView === "heatmap" && (
                <UtilizationHeatmap users={users} allocations={allocations} />
              )}
              {activeView === "gantt" && <ProjectGantt projects={projects} />}

              <div className="flex gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(2)}
                  className="flex-1"
                  data-ocid="step3-back"
                >
                  ← Back
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    if (scenario.changes.length > 0) {
                      onAnalyze();
                      navigate(4);
                    } else {
                      navigate(4);
                    }
                  }}
                  className="flex-1 gap-2"
                  data-ocid="step3-next"
                >
                  {scenario.changes.length > 0
                    ? "Analyze & Review Risks"
                    : "Skip to Risk Review"}{" "}
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </motion.div>
          )}

          {/* Step 4: Review Risks */}
          {guidedStep === 4 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              <div className="rounded-xl border border-warning/20 bg-warning/5 p-3">
                <div className="text-xs font-semibold text-warning uppercase tracking-wider mb-0.5">
                  Step 4 — Review Risks
                </div>
                <p className="text-xs text-muted-foreground">
                  Examine risk factors before committing. Run analysis if not
                  done yet.
                </p>
              </div>
              {!scenario.analyzed ? (
                <div className="py-8 text-center space-y-3">
                  <Brain className="size-10 text-muted-foreground/40 mx-auto" />
                  <div className="text-sm text-muted-foreground">
                    Analysis not yet run.
                  </div>
                  <Button
                    size="sm"
                    onClick={onAnalyze}
                    disabled={scenario.changes.length === 0 || isAnalyzing}
                    className="gap-2"
                    data-ocid="step4-run-analysis"
                  >
                    <Brain className="size-3.5" />
                    {isAnalyzing ? "Analyzing…" : "Run Analysis Now"}
                  </Button>
                </div>
              ) : analysis ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      {
                        label: "Risk Score",
                        value: `${riskScore}/100`,
                        color:
                          riskScore > 66
                            ? "text-destructive"
                            : riskScore > 33
                              ? "text-warning"
                              : "text-success",
                      },
                      {
                        label: "Risk Flags",
                        value: analysis.riskFlags.length,
                        color:
                          analysis.riskFlags.length > 0
                            ? "text-warning"
                            : "text-success",
                      },
                      {
                        label: "Skill Gaps",
                        value: analysis.skillGaps.filter(
                          (s) => s.missingSkills.length > 0,
                        ).length,
                        color:
                          analysis.skillGaps.filter(
                            (s) => s.missingSkills.length > 0,
                          ).length > 0
                            ? "text-warning"
                            : "text-success",
                      },
                    ].map((m) => (
                      <div
                        key={m.label}
                        className="rounded-lg border border-border/40 bg-card/40 p-2.5 text-center"
                      >
                        <div
                          className={`text-lg font-bold font-display ${m.color}`}
                        >
                          {m.value}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {m.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  {analysis.riskFlags.slice(0, 3).map((flag) => (
                    <div
                      key={flag.id}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border ${severityClass(flag.severity)}`}
                    >
                      {severityIcon(flag.severity)}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-foreground">
                          {flag.title}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {flag.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                  {analysis.riskFlags.length > 3 && (
                    <div className="text-[11px] text-muted-foreground text-center">
                      +{analysis.riskFlags.length - 3} more in full analysis →
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  Run analysis first to see risk details.
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(3)}
                  className="flex-1"
                  data-ocid="step4-back"
                >
                  ← Back
                </Button>
                <Button
                  size="sm"
                  onClick={() => navigate(5)}
                  className="flex-1 gap-2"
                  data-ocid="step4-next"
                >
                  Get Recommendation <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </motion.div>
          )}

          {/* Step 5: Get Recommendation */}
          {guidedStep === 5 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div className="rounded-xl border border-success/20 bg-success/5 p-3">
                <div className="text-xs font-semibold text-success uppercase tracking-wider mb-0.5">
                  Step 5 — Recommendation
                </div>
                <p className="text-xs text-muted-foreground">
                  Based on your scenario, here is the decision-support summary.
                </p>
              </div>
              {analysis ? (
                <div className="space-y-3">
                  {/* Verdict card */}
                  <div
                    className={`rounded-xl border p-4 ${riskScore <= 33 ? "border-success/30 bg-success/5" : riskScore <= 66 ? "border-warning/30 bg-warning/5" : "border-destructive/30 bg-destructive/5"}`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <Lightbulb className="size-4 text-accent shrink-0" />
                      <div className="text-sm font-bold text-foreground">
                        {riskScore <= 33 && scenario.changes.length > 0
                          ? `"${scenario.name}" looks strong — recommend approval.`
                          : riskScore <= 66
                            ? `"${scenario.name}" has moderate risk — review flags before committing.`
                            : `"${scenario.name}" carries high risk — address critical issues first.`}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {riskScore <= 33
                        ? `Risk score ${riskScore}/100 (Low). ${analysis.riskFlags.filter((f) => f.severity === "Critical" || f.severity === "High").length === 0 ? "No critical or high-severity flags detected." : ""} This scenario achieves your goal with acceptable exposure.`
                        : riskScore <= 66
                          ? `Risk score ${riskScore}/100 (Moderate). ${analysis.riskFlags.filter((f) => f.severity === "Critical").length} critical flag(s) require attention. The overall tradeoff is favorable but not without exposure.`
                          : `Risk score ${riskScore}/100 (High). ${analysis.riskFlags.filter((f) => f.severity === "Critical").length} critical flag(s) detected. Consult project leads before executing.`}
                    </p>
                  </div>
                  {/* Key metrics table */}
                  <div className="rounded-lg border border-border/40 bg-card/40 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border/40 bg-muted/20">
                          <th className="text-left py-2 px-3 font-semibold text-muted-foreground">
                            Metric
                          </th>
                          <th className="text-right py-2 px-3 font-semibold text-muted-foreground">
                            Value
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { label: "Risk Score", value: `${riskScore}/100` },
                          {
                            label: "Risk Flags",
                            value: analysis.riskFlags.length,
                          },
                          {
                            label: "Skill Gaps",
                            value: analysis.skillGaps.filter(
                              (s) => s.missingSkills.length > 0,
                            ).length,
                          },
                          {
                            label: "Recommendations",
                            value: analysis.recommendations.length,
                          },
                          {
                            label: "Changes Modeled",
                            value: scenario.changes.length,
                          },
                        ].map((row, ri) => (
                          <tr
                            key={row.label}
                            className={
                              ri % 2 === 0 ? "bg-background/40" : "bg-card/30"
                            }
                          >
                            <td className="py-2 px-3 text-muted-foreground">
                              {row.label}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-foreground num">
                              {row.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {analysis.recommendations.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Top Recommendations
                      </div>
                      {analysis.recommendations.slice(0, 2).map((rec) => (
                        <div
                          key={rec.id}
                          className="p-3 rounded-lg border border-accent/20 bg-accent/5"
                        >
                          <div className="text-xs font-semibold text-foreground mb-0.5">
                            {rec.title}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {rec.detail}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <Button
                    className="w-full gap-2 font-semibold"
                    data-ocid="step5-finalize"
                    onClick={() => {
                      if (onFinalizeScenario) {
                        onFinalizeScenario(scenario.id);
                      }
                    }}
                    disabled={scenario.status === "Finalized"}
                  >
                    <Zap className="size-4" />
                    {scenario.status === "Finalized"
                      ? "Finalized ✓"
                      : "Finalize This Scenario"}
                  </Button>
                </div>
              ) : (
                <div className="py-8 text-center space-y-3">
                  <Brain className="size-10 text-muted-foreground/40 mx-auto" />
                  <div className="text-sm text-muted-foreground">
                    Run analysis (Step 3) to generate a recommendation.
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(3)}
                    data-ocid="step5-go-build"
                  >
                    ← Go to Build
                  </Button>
                </div>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate(4)}
                className="w-full"
                data-ocid="step5-back"
              >
                ← Back to Risks
              </Button>
            </motion.div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

// ── Executive Summary (natural language) ─────────────────────────────────────

function generateNarrative(
  scenario: Scenario,
  analysis: ImpactAnalysis,
  riskScore: number,
): { headline: string; body: string[]; recommendation: string } {
  const overloaded = analysis.utilizationDeltas.filter((d) => d.after > 100);
  const relieved = analysis.utilizationDeltas.filter(
    (d) => d.delta < -5 && d.before > 0,
  );
  const burdened = analysis.utilizationDeltas.filter(
    (d) => d.delta > 5 && d.after <= 100,
  );
  const criticalRisks = analysis.riskFlags.filter(
    (f) => f.severity === "Critical",
  );
  const highRisks = analysis.riskFlags.filter((f) => f.severity === "High");
  const worsenedProjects = analysis.projectHealth.filter(
    (ph) => ph.riskDelta === "worsened",
  );
  const improvedProjects = analysis.projectHealth.filter(
    (ph) => ph.riskDelta === "improved",
  );
  const skillGapCount = analysis.skillGaps.filter(
    (sg) => sg.missingSkills.length > 0,
  ).length;

  // Headline
  const riskLabel =
    riskScore <= 33
      ? "Low Risk"
      : riskScore <= 66
        ? "Moderate Risk"
        : "High Risk";
  const headline = `${scenario.name} — ${riskLabel} (Score: ${riskScore}/100)`;

  // Body paragraphs
  const body: string[] = [];

  // What the scenario does
  if (scenario.changes.length > 0) {
    const changeTypes = [...new Set(scenario.changes.map((c) => c.type))];
    const typeSummary = changeTypes
      .map((t) => {
        const count = scenario.changes.filter((c) => c.type === t).length;
        const label = t.replace(/_/g, " ");
        return count > 1 ? `${count} ${label}s` : label;
      })
      .join(", ");
    body.push(
      `This scenario applies ${scenario.changes.length} what-if change${scenario.changes.length > 1 ? "s" : ""} (${typeSummary}) to the current resource plan.`,
    );
  }

  // Who is affected
  if (relieved.length > 0) {
    const names = relieved
      .slice(0, 2)
      .map((d) => `${d.user.name.split(" ")[0]} (${d.before}%→${d.after}%)`)
      .join(", ");
    body.push(
      `${names} ${relieved.length === 1 ? "sees" : "see"} reduced utilization, freeing capacity for higher-priority work or reducing burnout risk.`,
    );
  }
  if (burdened.length > 0) {
    const names = burdened
      .slice(0, 2)
      .map((d) => `${d.user.name.split(" ")[0]} (${d.before}%→${d.after}%)`)
      .join(", ");
    body.push(
      `${names} ${burdened.length === 1 ? "takes" : "take"} on additional load — monitor closely to prevent overcommitment.`,
    );
  }
  if (overloaded.length > 0) {
    const names = overloaded
      .map((d) => `${d.user.name.split(" ")[0]} at ${d.after}%`)
      .join(", ");
    body.push(
      `⚠ Over-allocation detected: ${names}. Immediate intervention may be required.`,
    );
  }

  // Project impact
  if (worsenedProjects.length > 0 || improvedProjects.length > 0) {
    const parts: string[] = [];
    if (improvedProjects.length > 0)
      parts.push(
        `${improvedProjects.length} project${improvedProjects.length > 1 ? "s" : ""} improve in health`,
      );
    if (worsenedProjects.length > 0)
      parts.push(
        `${worsenedProjects.length} project${worsenedProjects.length > 1 ? "s" : ""} take on elevated risk`,
      );
    body.push(`Net project impact: ${parts.join("; ")}.`);
  }

  // Skill gaps
  if (skillGapCount > 0) {
    body.push(
      `${skillGapCount} project${skillGapCount > 1 ? "s" : ""} show skill coverage gaps after this reallocation — consider backfilling before committing.`,
    );
  }

  // Risk flags
  if (criticalRisks.length > 0) {
    body.push(
      `${criticalRisks.length} critical risk flag${criticalRisks.length > 1 ? "s" : ""} identified: ${criticalRisks.map((f) => f.title).join("; ")}.`,
    );
  } else if (highRisks.length > 0) {
    body.push(
      `${highRisks.length} high-severity risk${highRisks.length > 1 ? "s" : ""} flagged — review before execution.`,
    );
  } else if (analysis.riskFlags.length === 0) {
    body.push("No critical or high-severity risks detected in this scenario.");
  }

  // Recommendation
  let recommendation = "";
  if (riskScore <= 33 && overloaded.length === 0) {
    recommendation =
      "Recommended for approval. This scenario improves firm balance with minimal downside — a strong candidate for immediate execution.";
  } else if (riskScore <= 66 && criticalRisks.length === 0) {
    recommendation =
      "Conditionally approved. Address the flagged risks before committing — the overall tradeoff is favorable but not without exposure.";
  } else {
    recommendation =
      "Proceed with caution. The risk profile is elevated. Consult project leads and confirm contingency coverage before executing this scenario.";
  }

  return { headline, body, recommendation };
}

function ExecutiveSummary({
  scenario,
  analysis,
  riskScore,
}: {
  scenario: Scenario;
  analysis: ImpactAnalysis;
  riskScore: number;
}) {
  const { headline, body, recommendation } = generateNarrative(
    scenario,
    analysis,
    riskScore,
  );
  const riskColor =
    riskScore <= 33
      ? "from-success/10 to-success/5 border-success/30"
      : riskScore <= 66
        ? "from-warning/10 to-warning/5 border-warning/30"
        : "from-destructive/10 to-destructive/5 border-destructive/30";
  const riskTextColor =
    riskScore <= 33
      ? "text-success"
      : riskScore <= 66
        ? "text-warning"
        : "text-destructive";

  return (
    <div className="space-y-4">
      {/* Headline card */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className={`rounded-xl border bg-gradient-to-br ${riskColor} p-4`}
        data-ocid="exec-summary-headline"
      >
        <div className="flex items-start gap-2.5 mb-3">
          <div className="size-8 rounded-lg bg-card/60 flex items-center justify-center shrink-0">
            <Sparkles className="size-4 text-accent" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-0.5">
              Executive Summary
            </div>
            <div className="text-sm font-bold text-foreground leading-snug">
              {headline}
            </div>
          </div>
        </div>

        {/* Risk score meter */}
        <div className="space-y-1 mb-3">
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>Firm Risk Score</span>
            <span className={`font-bold pct ${riskTextColor}`}>
              {riskScore}/100
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted/60 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${riskScore}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className={`h-full rounded-full ${riskScore <= 33 ? "bg-success" : riskScore <= 66 ? "bg-warning" : "bg-destructive"}`}
            />
          </div>
        </div>
      </motion.div>

      {/* Narrative paragraphs */}
      <div className="space-y-2.5">
        {body.map((paragraph, i) => (
          <motion.p
            key={paragraph.slice(0, 40)}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 + i * 0.08 }}
            className={`text-sm leading-relaxed ${paragraph.startsWith("⚠") ? "text-warning font-medium" : "text-foreground/90"}`}
          >
            {paragraph}
          </motion.p>
        ))}
      </div>

      {/* Recommendation callout */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="rounded-xl border border-accent/30 bg-accent/5 p-4"
        data-ocid="exec-summary-recommendation"
      >
        <div className="flex items-start gap-2">
          <Lightbulb className="size-4 text-accent shrink-0 mt-0.5" />
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-accent mb-1">
              Recommendation
            </div>
            <p className="text-sm font-medium text-foreground leading-relaxed">
              {recommendation}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Quick stats row */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="grid grid-cols-3 gap-2"
      >
        {[
          {
            label: "Risk Flags",
            value: analysis.riskFlags.length,
            color:
              analysis.riskFlags.length === 0
                ? "text-success"
                : analysis.riskFlags.some((f) => f.severity === "Critical")
                  ? "text-destructive"
                  : "text-warning",
          },
          {
            label: "Skill Gaps",
            value: analysis.skillGaps.filter(
              (sg) => sg.missingSkills.length > 0,
            ).length,
            color:
              analysis.skillGaps.filter((sg) => sg.missingSkills.length > 0)
                .length === 0
                ? "text-success"
                : "text-warning",
          },
          {
            label: "Recs",
            value: analysis.recommendations.length,
            color:
              analysis.recommendations.length > 0
                ? "text-accent"
                : "text-muted-foreground",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-border/40 bg-card/40 p-2.5 text-center"
          >
            <div className={`text-lg font-bold font-display ${stat.color}`}>
              {stat.value}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {stat.label}
            </div>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Scenario Scorecard (RadialBarChart) ───────────────────────────────────────

function ScenarioScorecard({
  scenarios,
  analyses,
}: {
  scenarios: Scenario[];
  analyses: Record<string, ImpactAnalysis>;
}) {
  const scoredScenarios = scenarios
    .filter((sc) => !sc.isBaseline && analyses[sc.id])
    .slice(0, 4);

  if (scoredScenarios.length === 0) {
    return (
      <div className="py-6 text-center space-y-1">
        <Brain className="size-7 text-muted-foreground/40 mx-auto" />
        <div className="text-xs text-muted-foreground">
          Run analysis on at least one scenario to see scorecard.
        </div>
      </div>
    );
  }

  // Invert risk score so higher = better on the scorecard
  const data = scoredScenarios.map((sc) => {
    const raw = computeRiskScore(analyses[sc.id]);
    const score = Math.max(0, 100 - raw);
    const fill =
      score >= 70
        ? "hsl(var(--success))"
        : score >= 40
          ? "hsl(var(--warning))"
          : "hsl(var(--destructive))";
    return {
      name: sc.name.split(" ").slice(0, 3).join(" "),
      score,
      fill,
    };
  });

  return (
    <div className="space-y-2" data-ocid="scenario-scorecard">
      <div className="text-xs text-muted-foreground">
        Overall score (0–100). Higher = lower risk, better outcome.
      </div>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%"
            cy="50%"
            innerRadius="20%"
            outerRadius="90%"
            data={data}
            startAngle={90}
            endAngle={-270}
          >
            <RadialBar
              dataKey="score"
              isAnimationActive={true}
              label={{
                position: "insideStart",
                fill: "hsl(var(--foreground))",
                fontSize: 10,
              }}
              background={{ fill: "hsl(var(--muted)/0.3)" }}
            />
            <Tooltip
              contentStyle={{
                background: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: 8,
                fontSize: 12,
              }}
              formatter={(value: number) => [`${value}/100`, "Score"]}
            />
            <Legend
              iconSize={10}
              wrapperStyle={{ fontSize: 11, paddingTop: 4 }}
            />
          </RadialBarChart>
        </ResponsiveContainer>
      </div>
      {/* Score legend row */}
      <div className="grid grid-cols-2 gap-2">
        {data.map((d) => (
          <div
            key={d.name}
            className="flex items-center justify-between rounded-lg border border-border/40 bg-card/30 px-3 py-2"
          >
            <span className="text-[11px] text-muted-foreground truncate mr-2">
              {d.name}
            </span>
            <span
              className="text-[12px] font-bold shrink-0"
              style={{ color: d.fill }}
            >
              {d.score}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Right Panel: Impact + Intelligence ────────────────────────────────────────

type RightPanelTab =
  | "exec"
  | "util"
  | "projects"
  | "skills"
  | "risks"
  | "recs"
  | "intel";

const RIGHT_PANEL_TABS: { id: RightPanelTab; label: string }[] = [
  { id: "exec", label: "Summary" },
  { id: "util", label: "Util" },
  { id: "projects", label: "Projects" },
  { id: "skills", label: "Skills" },
  { id: "risks", label: "Risks" },
  { id: "recs", label: "Recs" },
  { id: "intel", label: "Insights" },
];

function RightPanel({
  scenario,
  analysis,
  isBaseline,
  riskScore,
  users,
  onNavigate,
  onApply,
  isAnalyzing,
  tab,
  onTabChange,
  scenarios,
  allAnalyses,
}: {
  scenario: Scenario;
  analysis: ImpactAnalysis | null;
  isBaseline: boolean;
  riskScore: number;
  users: User[];
  onNavigate: (route: string) => void;
  onApply: () => void;
  isAnalyzing?: boolean;
  tab: RightPanelTab;
  onTabChange: (t: RightPanelTab) => void;
  scenarios: Scenario[];
  allAnalyses: Record<string, ImpactAnalysis>;
}) {
  if (isBaseline || !scenario.analyzed || !analysis) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="px-4 py-3 border-b border-border/40 bg-card/30 shrink-0">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Outcome Metrics
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center px-5 overflow-y-auto">
          {isAnalyzing ? (
            <div className="w-full space-y-3 py-4">
              <div className="shimmer h-5 rounded w-3/4 mx-auto" />
              <div className="shimmer skeleton-card rounded-xl" />
              <div className="shimmer h-4 rounded w-full" />
              <div className="shimmer h-4 rounded w-5/6" />
              <div className="shimmer h-4 rounded w-4/6" />
              <div className="shimmer skeleton-row rounded-lg" />
              <div className="shimmer skeleton-row rounded-lg" />
              <div className="shimmer skeleton-row rounded-lg" />
              <p className="text-center text-xs text-muted-foreground animate-pulse mt-2">
                Calculating impact…
              </p>
            </div>
          ) : (
            <div className="text-center space-y-2">
              <Brain className="size-8 text-foreground/40 mx-auto" />
              <div className="text-xs text-muted-foreground">
                {isBaseline
                  ? "Select a scenario to see impact analysis."
                  : "Add changes and click Run Analysis."}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const criticals = analysis.riskFlags.filter(
    (f) => f.severity === "Critical",
  ).length;
  const highs = analysis.riskFlags.filter((f) => f.severity === "High").length;
  const riskLabelText =
    riskScore <= 33
      ? "LOW RISK"
      : riskScore <= 66
        ? "MODERATE RISK"
        : "HIGH RISK";
  const riskBadgeColor =
    riskScore <= 33
      ? "text-success border-success/40 bg-success/10"
      : riskScore <= 66
        ? "text-warning border-warning/40 bg-warning/10"
        : "text-destructive border-destructive/40 bg-destructive/10";

  // Completion pct: based on number of changes modeled (3+ = 100%)
  const completionPct = Math.min(
    100,
    Math.round((scenario.changes.length / 3) * 100),
  );

  function handleShareScenario() {
    const topRec = analysis?.recommendations[0];
    const summary = [
      `Scenario: ${scenario.name}`,
      `Risk Score: ${riskScore}/100`,
      `Changes Modeled: ${scenario.changes.length}`,
      `Risk Flags: ${analysis?.riskFlags.length ?? 0}`,
      topRec ? `Top Recommendation: ${topRec.title}` : null,
    ]
      .filter(Boolean)
      .join("\n");
    navigator.clipboard.writeText(summary).then(() => {
      toast.success("Summary copied to clipboard!", {
        description: "Share with your team via email or chat.",
      });
    });
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Compact risk badge header — ~60px, shrink-0 */}
      <div className="px-4 py-2.5 border-b border-border/40 bg-card/30 shrink-0 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Impact Analysis
            </div>
            {/* Completion indicator */}
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${completionPct >= 100 ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}
            >
              {completionPct >= 100 ? "✓ Complete" : `${completionPct}% built`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {/* Share button */}
            <button
              type="button"
              onClick={handleShareScenario}
              data-ocid="btn-share-scenario"
              className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-md border border-border/50 text-muted-foreground hover:text-foreground hover:border-accent/50 transition-colors"
              title="Copy summary to clipboard"
            >
              <Copy className="size-2.5" />
              Share
            </button>
            <div
              className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${riskBadgeColor}`}
            >
              <span
                className={`size-2 rounded-full ${riskScore <= 33 ? "bg-success" : riskScore <= 66 ? "bg-warning" : "bg-destructive"}`}
              />
              <span>{riskScore}</span>
              <span className="font-medium opacity-80">· {riskLabelText}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tab nav — shrink-0 */}
      <div className="px-3 py-2 border-b border-border/40 bg-card/30 shrink-0">
        <div className="flex items-center gap-0.5 overflow-x-auto scrollbar-none flex-nowrap">
          {RIGHT_PANEL_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              data-ocid={`impact-tab-${t.id}`}
              className={[
                "px-2.5 py-1.5 text-[11px] rounded-md font-medium transition-colors whitespace-nowrap shrink-0",
                tab === t.id
                  ? "bg-accent text-white font-semibold shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
              ].join(" ")}
            >
              {t.label}
              {t.id === "risks" && criticals + highs > 0 && (
                <span className="ml-1 text-[10px] font-bold">
                  {criticals + highs}
                </span>
              )}
              {t.id === "intel" && analysis.recommendations.length > 0 && (
                <span className="ml-1 size-1.5 rounded-full bg-current inline-block opacity-70" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ScrollArea — flex-1 min-h-0. ALL tall content lives here. */}
      <ScrollArea className="flex-1 min-h-0 px-4 py-3">
        <div className="space-y-3">
          {tab === "exec" && (
            <>
              {/* ── Recommended Action card — impossible to miss ── */}
              {analysis.recommendations.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border-2 border-green-400 bg-green-50 p-4"
                  data-ocid="exec-recommended-action"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <CheckCircle2 className="size-4 text-green-600 shrink-0" />
                    <span className="text-sm font-bold text-green-700">
                      ✓ Recommended Action
                    </span>
                  </div>
                  <p className="text-sm text-green-800 leading-relaxed">
                    {analysis.recommendations[0].title}
                  </p>
                  <p className="text-xs text-green-700/80 mt-1 leading-relaxed">
                    {analysis.recommendations[0].detail}
                  </p>
                </motion.div>
              )}

              {/* Full risk gauge lives INSIDE the scroll area as first item */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-border/40 bg-card/50"
                data-ocid="exec-risk-gauge"
              >
                <RiskGauge score={riskScore} analysis={analysis} />
              </motion.div>
              <Separator className="my-1 opacity-40" />
              <ExecutiveSummary
                scenario={scenario}
                analysis={analysis}
                riskScore={riskScore}
              />
            </>
          )}

          {tab === "util" && (
            <>
              <div className="text-xs text-muted-foreground">
                Before → After per team member
              </div>
              {analysis.utilizationDeltas
                .filter((d) => d.before > 0 || d.after > 0)
                .map((d) => (
                  <div
                    key={d.user.id}
                    className="space-y-1.5 rounded-lg border border-border/40 bg-card/30 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-foreground">
                          {d.user.name.split(" ")[0]}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {d.user.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-muted-foreground">
                          {d.before}%
                        </span>
                        <ArrowRight className="size-3 text-muted-foreground" />
                        <span
                          className={`text-[11px] font-bold ${utilLabel(d.after)}`}
                        >
                          {d.after}%
                        </span>
                        {d.delta !== 0 && (
                          <span
                            className={`text-[10px] ${d.delta > 0 ? "text-warning" : "text-success"}`}
                          >
                            ({d.delta > 0 ? "+" : ""}
                            {d.delta}%)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1.5 items-center">
                      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, d.before)}%`,
                            background: getUtilBg(d.before),
                            opacity: 0.4,
                          }}
                        />
                      </div>
                      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, d.after)}%`,
                            background: getUtilBg(d.after),
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>Before</span>
                      <span>After</span>
                    </div>
                  </div>
                ))}
            </>
          )}

          {tab === "projects" && (
            <>
              <div className="text-xs text-muted-foreground">
                Budget utilization impact per project
              </div>
              {analysis.projectHealth.map((ph) => (
                <div
                  key={ph.project.id}
                  className="rounded-lg border border-border/40 bg-card/30 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-foreground leading-snug flex-1">
                      <ProjectLink
                        projectId={ph.project.id}
                        projectName={ph.project.name}
                        className="text-xs font-semibold"
                      />
                    </div>
                    <Badge
                      variant="outline"
                      className={`text-[10px] shrink-0 ${ph.riskDelta === "improved" ? "border-success/40 text-success" : ph.riskDelta === "worsened" ? "border-destructive/40 text-destructive" : "border-border/40 text-muted-foreground"}`}
                    >
                      {ph.riskDelta === "improved"
                        ? "↑ Better"
                        : ph.riskDelta === "worsened"
                          ? "↓ Riskier"
                          : "→ Same"}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="space-y-0.5">
                      <div className="text-muted-foreground">Before</div>
                      <div className="font-bold text-muted-foreground">
                        {ph.budgetBefore}% of budget
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-muted-foreground">After</div>
                      <div
                        className={`font-bold ${ph.budgetAfter > 90 ? "text-destructive" : ph.budgetAfter > 75 ? "text-warning" : "text-success"}`}
                      >
                        {ph.budgetAfter}% of budget
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === "skills" && (
            <>
              <div className="text-xs text-muted-foreground">
                Skill coverage per project after changes
              </div>
              {analysis.skillGaps.map((sg) => (
                <div
                  key={sg.projectId}
                  className="rounded-lg border border-border/40 bg-card/30 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold line-clamp-1">
                      <ProjectLink
                        projectId={sg.projectId}
                        projectName={sg.projectName}
                        className="text-xs font-semibold"
                      />
                    </div>
                    <span
                      className={`text-[11px] font-bold ${sg.matchScore >= 80 ? "text-success" : sg.matchScore >= 50 ? "text-warning" : "text-destructive"}`}
                    >
                      {sg.matchScore}% match
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted/40 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${sg.matchScore >= 80 ? "bg-success" : sg.matchScore >= 50 ? "bg-warning" : "bg-destructive"}`}
                      style={{ width: `${sg.matchScore}%` }}
                    />
                  </div>
                  {sg.missingSkills.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {sg.missingSkills.map((sk) => (
                        <span
                          key={sk}
                          className="text-[10px] px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive border border-destructive/30"
                        >
                          ✗ {sk}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[11px] text-success flex items-center gap-1">
                      <CheckCircle2 className="size-3" /> All required skills
                      covered
                    </div>
                  )}
                </div>
              ))}
            </>
          )}

          {tab === "risks" && (
            <>
              <div className="text-xs text-muted-foreground">
                {analysis.riskFlags.length === 0
                  ? "No risks detected for this scenario."
                  : `${analysis.riskFlags.length} risk flag${analysis.riskFlags.length > 1 ? "s" : ""} identified`}
              </div>
              {analysis.riskFlags.length === 0 && (
                <div className="py-6 text-center">
                  <CheckCircle2 className="size-8 text-success mx-auto mb-2" />
                  <div className="text-xs text-success font-medium">
                    Scenario looks clean!
                  </div>
                </div>
              )}
              {analysis.riskFlags.map((flag) => (
                <div
                  key={flag.id}
                  data-ocid={`risk-flag-${flag.id}`}
                  className={`flex items-start gap-2.5 p-3 rounded-lg border ${severityClass(flag.severity)}`}
                >
                  {severityIcon(flag.severity)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-xs font-semibold text-foreground">
                        {flag.title}
                      </span>
                      <Badge
                        variant="outline"
                        className="text-[9px] px-1 py-0 shrink-0"
                      >
                        {flag.severity}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">
                      {flag.detail}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate("/resources");
                        toast.info(
                          `Opening Resources to address: ${flag.title}`,
                        );
                      }}
                      data-ocid={`btn-risk-action-${flag.id}`}
                      className="mt-1.5 text-[11px] text-accent hover:text-accent/80 font-medium transition-colors"
                    >
                      {flag.action} →
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === "recs" && (
            <>
              {/* Scenario scorecard — RadialBarChart comparing all analyzed scenarios */}
              <ScenarioScorecard scenarios={scenarios} analyses={allAnalyses} />
              <Separator className="my-1 opacity-40" />
              <div className="text-xs text-muted-foreground">
                {analysis.recommendations.length === 0
                  ? "No recommendations generated."
                  : `${analysis.recommendations.length} intelligent recommendation${analysis.recommendations.length > 1 ? "s" : ""}`}
              </div>
              {analysis.recommendations.map((rec, recIdx) => (
                <div
                  key={rec.id}
                  data-ocid={`recommendation-${rec.id}`}
                  className={`p-3 rounded-lg border ${rec.priority === "high" ? "border-destructive/30 bg-destructive/5" : rec.priority === "medium" ? "border-warning/30 bg-warning/5" : "border-border/40 bg-card/30"}`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-xs font-black text-muted-foreground w-5 shrink-0">
                      {recIdx + 1}.
                    </span>
                    <Lightbulb className="size-3.5 text-accent shrink-0" />
                    <span className="text-xs font-semibold text-foreground flex-1">
                      {rec.title}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        rec.priority === "high"
                          ? "bg-red-100 text-red-700 border border-red-200"
                          : rec.priority === "medium"
                            ? "bg-amber-100 text-amber-700 border border-amber-200"
                            : "bg-green-100 text-green-700 border border-green-200"
                      }`}
                    >
                      {rec.priority === "high"
                        ? "High Impact"
                        : rec.priority === "medium"
                          ? "Medium Impact"
                          : "Low Impact"}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug mb-2 ml-5">
                    {rec.detail}
                  </p>
                  <div className="ml-5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px] px-2.5 gap-1"
                      data-ocid={`btn-rec-action-${rec.id}`}
                      onClick={() => {
                        toast.info(
                          "Pre-filling Resource Planning with this recommendation.",
                        );
                        onNavigate(rec.actionRoute);
                      }}
                    >
                      Take Action <ChevronRight className="size-3" />
                    </Button>
                  </div>
                </div>
              ))}
              {/* Suggested Next Action banner */}
              {analysis.recommendations.length > 0 && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                  <div className="text-xs font-semibold text-blue-700 mb-0.5">
                    💡 Suggested Next Action
                  </div>
                  <p className="text-xs text-blue-800 leading-relaxed">
                    Start with recommendation #1 above — it has the highest
                    impact relative to this scenario's risk profile.
                  </p>
                </div>
              )}
            </>
          )}

          {tab === "intel" && (
            <>
              <IntelligencePanel
                analysis={analysis}
                users={users}
                onNavigate={onNavigate}
              />
              {/* Suggested Next Action */}
              {analysis.recommendations.length > 0 && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 mt-1">
                  <div className="text-xs font-semibold text-blue-700 mb-0.5">
                    💡 Suggested Next Action
                  </div>
                  <p className="text-xs text-blue-800 leading-relaxed">
                    {analysis.recommendations[0].detail} —{" "}
                    <button
                      type="button"
                      className="underline font-medium hover:text-blue-900 transition-colors"
                      onClick={() =>
                        onNavigate(analysis.recommendations[0].actionRoute)
                      }
                    >
                      Take Action →
                    </button>
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>

      {/* Apply button */}
      <div className="p-4 border-t border-border/40 shrink-0">
        <Button
          className="w-full gap-2 font-semibold bg-gradient-to-r from-accent to-primary hover:opacity-90 transition-opacity shadow-md"
          onClick={onApply}
          data-ocid="btn-apply-scenario"
        >
          <Zap className="size-4" />
          Apply This Scenario
        </Button>
        <p className="text-[10px] text-muted-foreground text-center mt-1.5">
          Reviews changes before updating Resource Planning
        </p>
      </div>
    </div>
  );
}

// ── Comparison View ────────────────────────────────────────────────────────────

const COMPARISON_COLORS = [
  "var(--color-chart-1, #818cf8)",
  "var(--color-chart-2, #2dd4bf)",
  "var(--color-chart-3, #a78bfa)",
  "var(--color-chart-4, #4ade80)",
];

function ComparisonView({
  scenarios,
  analyses,
  users,
  onClose,
  onSelectWinner,
}: {
  scenarios: Scenario[];
  analyses: Record<string, ImpactAnalysis>;
  users: User[];
  onClose: () => void;
  onSelectWinner: (id: string) => void;
}) {
  const comparableScenarios = scenarios
    .filter((s) => s.analyzed || s.isBaseline)
    .slice(0, 4);

  // Determine recommended winner: lowest risk + best util balance
  const winnerId = useMemo(() => {
    const scored = comparableScenarios
      .filter((sc) => !sc.isBaseline && analyses[sc.id])
      .map((sc) => {
        const analysis = analyses[sc.id];
        const riskScore = computeRiskScore(analysis);
        const afterUtils = analysis.utilizationDeltas.filter(
          (d) => d.after > 0,
        );
        const avgUtil =
          afterUtils.length > 0
            ? afterUtils.reduce((s, d) => s + d.after, 0) / afterUtils.length
            : 0;
        const overalloc = analysis.utilizationDeltas.filter(
          (d) => d.after > 110,
        ).length;
        return {
          id: sc.id,
          score:
            100 -
            riskScore +
            (avgUtil > 60 && avgUtil < 90 ? 20 : 0) -
            overalloc * 10,
        };
      })
      .sort((a, b) => b.score - a.score);
    return scored[0]?.id ?? null;
  }, [comparableScenarios, analyses]);

  const metrics = [
    { key: "util", label: "Avg Utilization", good: "higher" },
    { key: "over", label: "Over-Allocated", good: "lower" },
    { key: "risks", label: "Risk Flags", good: "lower" },
    { key: "gaps", label: "Skill Gaps", good: "lower" },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-5 py-4 border-b border-border/40 bg-card/30 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <GitCompare className="size-4 text-accent" />
          <span className="text-sm font-semibold">Scenario Comparison</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onClose}
          data-ocid="btn-close-compare"
          className="text-xs"
        >
          ← Back to Builder
        </Button>
      </div>

      <ScrollArea className="flex-1 min-h-0 px-5 py-4">
        {/* Column headers with colored bands */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="text-left py-3 pr-4 font-semibold text-muted-foreground w-44">
                  Metric
                </th>
                {comparableScenarios.map((sc, i) => (
                  <motion.th
                    key={sc.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.1, duration: 0.4 }}
                    className="py-3 px-3 text-center min-w-[140px]"
                  >
                    <div
                      className="rounded-xl p-3 space-y-1 relative overflow-hidden"
                      style={{
                        background: `${COMPARISON_COLORS[i % 4]}18`,
                        border: `1px solid ${COMPARISON_COLORS[i % 4]}40`,
                      }}
                    >
                      {/* Recommended badge */}
                      {sc.id === winnerId && (
                        <div
                          className="absolute -top-px left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-b-md text-[9px] font-bold tracking-wide"
                          style={{
                            background: COMPARISON_COLORS[i % 4],
                            color: "#0f172a",
                          }}
                        >
                          ✦ Recommended
                        </div>
                      )}
                      {/* WINNER badge */}
                      {sc.winner && (
                        <div className="absolute top-2 right-2 bg-amber-400 text-amber-900 font-bold text-[9px] px-2 py-0.5 rounded-full">
                          🏆 WINNER
                        </div>
                      )}
                      <div className="flex items-center justify-center gap-1 mt-1">
                        {sc.isBaseline && (
                          <Star className="size-3 text-warning" />
                        )}
                        {sc.winner && <span>✦</span>}
                        <span className="font-semibold text-foreground text-[11px]">
                          {sc.name.split(" ").slice(0, 3).join(" ")}
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className="text-[9px] px-1.5 mx-auto block w-fit"
                      >
                        {sc.status}
                      </Badge>
                      <div className="text-[9px] text-muted-foreground">
                        {sc.createdAt}
                      </div>
                    </div>
                  </motion.th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.map((metric, mi) => {
                const vals = comparableScenarios.map((sc) =>
                  getComparisonMetric(sc, metric.key, users, analyses),
                );
                const numVals = vals.map((v) => Number.parseFloat(v));
                const bestNum =
                  metric.good === "higher"
                    ? Math.max(...numVals.filter((n) => !Number.isNaN(n)))
                    : Math.min(...numVals.filter((n) => !Number.isNaN(n)));

                return (
                  <tr
                    key={metric.key}
                    className={mi % 2 === 0 ? "bg-background/40" : "bg-card/30"}
                  >
                    <td className="py-3 pr-4 font-medium text-muted-foreground">
                      {metric.label}
                    </td>
                    {comparableScenarios.map((sc, si) => {
                      const val = vals[si];
                      const numVal = numVals[si];
                      const isBest =
                        !Number.isNaN(numVal) && numVal === bestNum && si > 0;
                      const baseNum = numVals[0];
                      const delta =
                        si > 0 &&
                        !Number.isNaN(numVal) &&
                        !Number.isNaN(baseNum)
                          ? numVal - baseNum
                          : null;
                      const deltaBetter =
                        delta !== null &&
                        (metric.good === "higher" ? delta > 0 : delta < 0);

                      return (
                        <td
                          key={sc.id}
                          className={`py-3 px-3 text-center rounded-lg ${isBest ? "bg-success/10" : ""}`}
                        >
                          <div className="font-bold text-foreground">{val}</div>
                          {delta !== null && delta !== 0 && (
                            <div
                              className={`text-[10px] mt-0.5 ${deltaBetter ? "text-success" : "text-destructive"}`}
                            >
                              {delta > 0 ? "+" : ""}
                              {delta.toFixed(0)} vs Base
                            </div>
                          )}
                          {isBest && (
                            <div className="text-[9px] text-success mt-0.5 font-medium">
                              ↑ Best
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              <tr className="border-t border-border/40">
                <td className="py-3 pr-4 font-semibold text-foreground">
                  Action
                </td>
                {comparableScenarios.map((sc) => (
                  <td key={sc.id} className="py-3 px-3 text-center">
                    {!sc.isBaseline ? (
                      <Button
                        size="sm"
                        variant={
                          sc.winner
                            ? "default"
                            : sc.id === winnerId
                              ? "default"
                              : "outline"
                        }
                        className={`text-xs h-7 ${sc.id === winnerId ? "ring-2 ring-accent/50" : ""}`}
                        onClick={() => onSelectWinner(sc.id)}
                        data-ocid={`btn-select-winner-${sc.id}`}
                      >
                        {sc.winner
                          ? "✓ Selected"
                          : sc.id === winnerId
                            ? "✦ Select Recommended"
                            : "Select"}
                      </Button>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        Base Case
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Bar chart comparison */}
        {comparableScenarios.some(
          (sc) => !sc.isBaseline && analyses[sc.id],
        ) && (
          <div className="mt-6 space-y-3">
            <div className="text-sm font-semibold text-foreground">
              Utilization Comparison
            </div>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={users
                    .filter((u) =>
                      DEMO_ALLOCATIONS.some((a) => a.userId === u.id),
                    )
                    .map((u) => {
                      const row: Record<string, string | number> = {
                        name: u.name.split(" ")[0],
                      };
                      for (const sc of comparableScenarios) {
                        const key = sc.name.split(" ").slice(0, 2).join(" ");
                        if (sc.isBaseline) {
                          row[key] =
                            computeRiskScore({
                              utilizationDeltas: [],
                              projectHealth: [],
                              skillGaps: [],
                              riskFlags: [],
                              recommendations: [],
                            }) ?? 0;
                        } else if (analyses[sc.id]) {
                          const delta = analyses[sc.id].utilizationDeltas.find(
                            (d) => d.user.id === u.id,
                          );
                          row[key] = delta?.after ?? 0;
                        }
                      }
                      return row;
                    })}
                  margin={{ top: 4, right: 8, bottom: 4, left: -8 }}
                >
                  <XAxis
                    dataKey="name"
                    tick={{
                      fontSize: 11,
                      fill: "hsl(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{
                      fontSize: 11,
                      fill: "hsl(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                    domain={[0, 120]}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                    formatter={(v: number, name: string) => [`${v}%`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {comparableScenarios.map((sc, i) => (
                    <Bar
                      key={sc.id}
                      dataKey={sc.name.split(" ").slice(0, 2).join(" ")}
                      fill={COMPARISON_COLORS[i % 4]}
                      radius={[3, 3, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

// ── KPI Bar ────────────────────────────────────────────────────────────────────

function KPIBar({
  users,
  allocations,
  projects,
}: { users: User[]; allocations: ResourceAllocation[]; projects: Project[] }) {
  const totalCap = users.reduce(
    (s, u) => s + (u.weeklyHours * u.availabilityPct) / 100,
    0,
  );
  const totalAlloc = allocations.reduce((s, a) => s + a.weeklyCapHours, 0);
  const firmUtil = totalCap > 0 ? Math.round((totalAlloc / totalCap) * 100) : 0;
  const overAllocated = users.filter((u) => {
    const h = allocations
      .filter((a) => a.userId === u.id)
      .reduce((s, a) => s + a.weeklyCapHours, 0);
    const cap = (u.weeklyHours * u.availabilityPct) / 100;
    return h > cap;
  }).length;

  const kpis = [
    {
      label: "Firm Utilization",
      value: `${firmUtil}%`,
      sub: `${Math.round(totalAlloc)}h of ${Math.round(totalCap)}h/wk`,
      icon: <BarChart2 className="size-4 text-accent" />,
      status:
        firmUtil > 90
          ? "text-destructive"
          : firmUtil > 70
            ? "text-success"
            : "text-warning",
    },
    {
      label: "Active Projects",
      value: `${projects.filter((p) => p.status === "active").length}`,
      sub: `${projects.filter((p) => p.status === "on_hold").length} on hold`,
      icon: <Layers className="size-4 text-accent" />,
      status: "text-foreground",
    },
    {
      label: "Over-Allocated",
      value: `${overAllocated}`,
      sub: overAllocated === 0 ? "No overloads" : `${overAllocated} at risk`,
      icon: <TrendingUp className="size-4 text-destructive" />,
      status: overAllocated > 0 ? "text-destructive" : "text-success",
    },
    {
      label: "Team Members",
      value: `${users.length}`,
      sub: `${users.filter((u) => u.employmentType === "subcontractor").length} subcontractors`,
      icon: <Users className="size-4 text-accent" />,
      status: "text-foreground",
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
      {kpis.map((kpi, i) => (
        <motion.div
          key={kpi.label}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.07 }}
        >
          <Card className="border-border/50 bg-card/60 hover:bg-card/80 transition-colors">
            <CardContent className="p-3 md:p-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] text-muted-foreground truncate mr-1">
                  {kpi.label}
                </span>
                {kpi.icon}
              </div>
              <div className={`text-xl font-bold font-display ${kpi.status}`}>
                {kpi.value}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                {kpi.sub}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function ScenarioBuilderPage() {
  const navigate = useNavigate();
  const { data: projects = [] } = useProjects();
  const { data: users = [] } = useUsers();
  const { data: allocations = [] } = useResourceAllocations();
  const isMobile = useIsMobile();
  const scenariosStore = useScenariosStore();
  const briefingsStore = useBriefingsStore();
  const { user } = useAuth();
  const scenarios = scenariosStore.data;

  const [activeScenarioId, setActiveScenarioId] = useState("scenario-1");
  const [comparingMode, setComparingMode] = useState(false);
  const [analyses, setAnalyses] = useState<Record<string, ImpactAnalysis>>(
    () => {
      try {
        const saved = localStorage.getItem("ccore_analyses");
        return saved
          ? (JSON.parse(saved) as Record<string, ImpactAnalysis>)
          : {};
      } catch {
        return {};
      }
    },
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);
  // Right panel tab — lifted to page level so it survives parent re-renders
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>("exec");
  // Mobile: which panel is active (0=scenarios, 1=canvas, 2=impact)
  const [mobilePanelIndex, setMobilePanelIndex] = useState(1);
  // Mobile: show heatmap toggle
  const [mobileShowHeatmap, setMobileShowHeatmap] = useState(false);
  // Mobile comparison: which scenario index to show
  const [mobileCompareIdx, setMobileCompareIdx] = useState(0);

  // Persist analyses to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("ccore_analyses", JSON.stringify(analyses));
    } catch {}
  }, [analyses]);

  const activeScenario =
    scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0];

  // Escape key exits fullscreen
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && isFullscreen) setIsFullscreen(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isFullscreen]);

  const allAnalyses = useMemo(() => {
    const result: Record<string, ImpactAnalysis> = { ...analyses };
    for (const sc of scenarios) {
      if (sc.analyzed && !sc.isBaseline && !result[sc.id]) {
        result[sc.id] = runAnalysis(sc, users, projects, DEMO_ALLOCATIONS);
      }
    }
    return result;
  }, [scenarios, analyses, users, projects]);

  const activeAnalysis = allAnalyses[activeScenarioId] ?? null;
  const riskScore = activeAnalysis ? computeRiskScore(activeAnalysis) : 0;

  function handleCreateScenario() {
    const newScenario: Scenario = {
      id: `scenario-${Date.now()}`,
      name: "New Scenario",
      createdAt: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      status: "Draft",
      changes: [],
      analyzed: false,
      createdAt_ts: Date.now(),
    };
    scenariosStore.addItem(newScenario);
    setActiveScenarioId(newScenario.id);
    toast.success("New scenario created.");
  }

  function handleUpdateScenario(id: string, patch: Partial<Scenario>) {
    scenariosStore.updateItem(id, patch);
  }

  function handleDuplicateScenario(id: string) {
    const src = scenarios.find((s) => s.id === id);
    if (!src) return;
    const dup: Scenario = {
      ...src,
      id: `scenario-${Date.now()}`,
      name: `${src.name} (Copy)`,
      createdAt: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      status: "Draft",
      analyzed: false,
      isBaseline: false,
      winner: false,
      pinned: false,
      createdAt_ts: Date.now(),
    };
    scenariosStore.addItem(dup);
    setActiveScenarioId(dup.id);
    toast.success(`Duplicated "${src.name}".`);
  }

  function handleDeleteScenario(id: string) {
    scenariosStore.removeItem(id);
    if (activeScenarioId === id) setActiveScenarioId("scenario-base");
    toast.success("Scenario deleted.");
  }

  function handleAnalyze() {
    if (!activeScenario || activeScenario.isBaseline) return;
    setIsAnalyzing(true);
    scenariosStore.updateItem(activeScenario.id, { status: "Analyzing" });
    setTimeout(() => {
      const result = runAnalysis(
        activeScenario,
        users,
        projects,
        allocations.length > 0 ? allocations : DEMO_ALLOCATIONS,
      );
      setAnalyses((prev) => ({ ...prev, [activeScenario.id]: result }));
      scenariosStore.updateItem(activeScenario.id, {
        status: "Finalized",
        analyzed: true,
      });
      setIsAnalyzing(false);
      toast.success("Analysis complete — impact report ready.", {
        description: `${result.riskFlags.length} risk flag${result.riskFlags.length !== 1 ? "s" : ""} detected`,
      });
    }, 1800);
  }

  function handleAddChange(chg: ScenarioChange) {
    const sc = scenarios.find((s) => s.id === activeScenarioId);
    if (!sc) return;
    scenariosStore.updateItem(activeScenarioId, {
      changes: [...sc.changes, chg],
      analyzed: false,
      status: "Draft",
    });
  }

  function handleDeleteChange(chgId: string) {
    const sc = scenarios.find((s) => s.id === activeScenarioId);
    if (!sc) return;
    scenariosStore.updateItem(activeScenarioId, {
      changes: sc.changes.filter((c) => c.id !== chgId),
      analyzed: false,
      status: "Draft",
    });
  }

  function handleSelectWinner(id: string) {
    for (const s of scenarios) {
      scenariosStore.updateItem(s.id, { winner: s.id === id });
    }
    toast.success("Scenario selected as the winning plan.");
  }

  function handleFinalizeScenario(id: string) {
    handleUpdateScenario(id, { status: "Finalized" });
    toast.success("Scenario finalized!", {
      description: "This scenario has been marked as Finalized.",
    });
  }

  function handleNavigate(route: string) {
    void navigate({ to: route as "/" });
  }

  function handleApplyScenario() {
    // Open the confirmation modal instead of navigating immediately
    setShowApplyModal(true);
  }

  function generateBriefingChanges(
    role: UserRole,
  ): import("@/components/ScenarioBriefingModal").UserSpecificChange[] {
    if (!activeAnalysis) return [];
    switch (role) {
      case "staff": {
        const myDelta = activeAnalysis.utilizationDeltas[0];
        return [
          ...(myDelta
            ? [
                {
                  type: "allocation" as const,
                  icon: "Clock",
                  description: `Your allocation changed: utilization moved from ${myDelta.before}% to ${myDelta.after}%.`,
                },
              ]
            : []),
          ...activeAnalysis.projectHealth.slice(0, 2).map((ph) => ({
            type: "project" as const,
            icon: "FolderOpen",
            description: `${ph.project.name} status updated — budget utilization is now at ${ph.budgetAfter}%.`,
          })),
        ];
      }
      case "project_manager": {
        const burdened = activeAnalysis.utilizationDeltas.filter(
          (d) => d.delta > 10,
        );
        return [
          ...(burdened.length > 0
            ? [
                {
                  type: "allocation" as const,
                  icon: "Clock",
                  description: `${burdened.length} team member${burdened.length > 1 ? "s" : ""} took on additional load — monitor closely.`,
                },
              ]
            : []),
          ...activeAnalysis.riskFlags.slice(0, 2).map((f) => ({
            type: "project" as const,
            icon: "FolderOpen",
            description: `Risk flag: ${f.title} — ${f.detail}`,
          })),
        ];
      }
      case "finance": {
        const worsened = activeAnalysis.projectHealth.filter(
          (ph) => ph.riskDelta === "worsened",
        );
        return [
          {
            type: "budget" as const,
            icon: "DollarSign",
            description: `${worsened.length > 0 ? `${worsened.length} projects have elevated budget risk after this change.` : "No significant budget impact detected."}`,
          },
        ];
      }
      case "hr": {
        const affected = activeAnalysis.utilizationDeltas.filter(
          (d) => Math.abs(d.delta) > 5,
        );
        return [
          {
            type: "staffing" as const,
            icon: "Users",
            description: `${affected.length} employee${affected.length !== 1 ? "s" : ""} have updated project assignments effective immediately.`,
          },
        ];
      }
      case "admin":
      case "principal": {
        const reassigned = activeAnalysis.utilizationDeltas.filter(
          (d) => Math.abs(d.delta) > 10,
        ).length;
        const worsened = activeAnalysis.projectHealth.filter(
          (ph) => ph.riskDelta === "worsened",
        ).length;
        return [
          {
            type: "staffing" as const,
            icon: "Users",
            description: `${reassigned} team member${reassigned !== 1 ? "s" : ""} were reassigned across projects.`,
          },
          ...(worsened > 0
            ? [
                {
                  type: "project" as const,
                  icon: "FolderOpen",
                  description: `${worsened} project${worsened !== 1 ? "s" : ""} gained elevated risk — review recommended.`,
                },
              ]
            : []),
          {
            type: "budget" as const,
            icon: "DollarSign",
            description: `Risk score for this scenario is ${riskScore}/100 — ${riskScore <= 33 ? "low risk" : riskScore <= 66 ? "moderate risk" : "high risk"}.`,
          },
        ];
      }
    }
  }

  function handleConfirmApply() {
    // Mark scenario as applied
    scenariosStore.updateItem(activeScenario.id, { status: "Finalized" });

    // Generate briefings for all demo users
    const allRoles: UserRole[] = [
      "admin",
      "principal",
      "project_manager",
      "staff",
      "finance",
      "hr",
    ];
    const appliedBy = user?.name ?? "A team administrator";
    const appliedAt = new Date().toISOString();

    for (const role of allRoles) {
      const roleUser = ["admin", "principal"].includes(role)
        ? { id: `briefing-${role}`, name: appliedBy }
        : { id: `briefing-${role}`, name: role };
      const changes = generateBriefingChanges(role);
      if (changes.length > 0) {
        briefingsStore.addBriefing({
          id: `briefing-${activeScenario.id}-${role}-${Date.now()}`,
          scenarioName: activeScenario.name,
          appliedBy,
          appliedAt,
          changes,
          dismissed: false,
          dontShowAgain: false,
          userId: roleUser.id,
          userRole: role,
        });
      }
    }

    setShowApplyModal(false);
    toast.success("Scenario applied! Resource Planning updated.", {
      description: `"${activeScenario.name}" changes are now live. Affected users will see a briefing on next login.`,
    });
    void navigate({ to: "/resources" as "/" });
  }

  const liveAllocations =
    allocations.length > 0 ? allocations : DEMO_ALLOCATIONS;

  // ── Mobile comparison view: swipeable single-scenario card ─────────────────
  const comparableScenariosMobile = scenarios.filter(
    (s) => s.analyzed || s.isBaseline,
  );
  const mobileCompareScenario =
    comparableScenariosMobile[
      Math.min(mobileCompareIdx, comparableScenariosMobile.length - 1)
    ] ?? null;

  // ── Mobile layout ───────────────────────────────────────────────────────────
  const mobilePanelLabels = ["Scenarios", "Canvas", "Impact"];

  const builderContent = (
    <div
      className={`flex flex-col min-h-0 ${isFullscreen ? "fixed inset-0 z-50 bg-background overflow-y-auto" : "flex-1 overflow-hidden"}`}
    >
      {/* Page header */}
      <div className="border-b border-border/50 bg-card px-4 md:px-5 py-3 md:py-3.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {/* Back to App — always visible */}
            <button
              type="button"
              onClick={() => navigate({ to: "/dashboard" })}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors shrink-0 mr-1"
              data-ocid="scenario_builder.back_to_dashboard_button"
              aria-label="Back to dashboard"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <div className="size-8 rounded-lg bg-accent/20 flex items-center justify-center shrink-0">
              <Brain className="size-4 text-accent" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm md:text-base font-bold font-display text-foreground tracking-tight truncate">
                  Intelligent Scenario Builder
                </h1>
                <Badge
                  variant="outline"
                  className="border-accent/50 text-accent text-[10px] gap-1.5 hidden sm:flex"
                >
                  <Sparkles className="size-2.5" />
                  What-If Analysis
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground hidden md:block">
                Model staffing changes, forecast project outcomes, and compare
                scenarios before committing resources
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge
              variant="outline"
              className="border-border/50 text-muted-foreground text-xs gap-1.5 hidden md:flex"
            >
              <span className="size-1.5 rounded-full bg-success inline-block animate-pulse" />
              {users.length} members ·{" "}
              {projects.filter((p) => p.status === "active").length} active
            </Badge>
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              data-ocid="scenario-builder.how-to-use_button"
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-slate-300 text-slate-600 hover:text-cyan-600 hover:border-cyan-400 transition-colors hidden md:flex"
              aria-label="Open Scenario Builder guide"
            >
              <BookOpen className="size-3.5" />
              How to Use
            </button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsFullscreen((f) => !f)}
              data-ocid="btn-fullscreen-toggle"
              className="gap-1.5 text-xs hidden md:flex"
              aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
            >
              {isFullscreen ? (
                <Minimize2 className="size-3.5" />
              ) : (
                <Maximize2 className="size-3.5" />
              )}
              {isFullscreen ? "Exit" : "Full Screen"}
            </Button>
          </div>
        </div>

        {/* Mobile panel switcher tabs */}
        {isMobile && !comparingMode && (
          <div className="flex gap-1 mt-2.5">
            {mobilePanelLabels.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setMobilePanelIndex(idx)}
                className={`flex-1 py-1.5 text-xs rounded-lg font-medium transition-colors ${
                  mobilePanelIndex === idx
                    ? "bg-accent/20 text-accent"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                data-ocid={`mobile-panel-tab-${idx}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* KPI bar */}
      <div className="px-4 md:px-5 pt-3 md:pt-4 shrink-0">
        <KPIBar
          users={users}
          allocations={liveAllocations}
          projects={projects}
        />
      </div>

      {/* ── DESKTOP: Three-panel layout ── */}
      {!isMobile &&
        (comparingMode ? (
          <div className="flex-1 min-h-0 px-5 pb-5 flex flex-col">
            <div className="flex-1 min-h-0 rounded-xl border border-border/40 bg-card/20 flex flex-col overflow-hidden">
              <ComparisonView
                scenarios={scenarios}
                analyses={allAnalyses}
                users={users}
                onClose={() => setComparingMode(false)}
                onSelectWinner={handleSelectWinner}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 px-5 pb-5 flex gap-3">
            {/* Left panel — scrolls its own list */}
            <div className="w-64 shrink-0 rounded-xl border border-border/40 bg-card/20 flex flex-col min-h-0 overflow-hidden">
              <ScenarioList
                scenarios={scenarios}
                activeId={activeScenarioId}
                onSelect={setActiveScenarioId}
                onCreate={handleCreateScenario}
                onDelete={handleDeleteScenario}
                onCompare={() => setComparingMode(true)}
                onUpdate={handleUpdateScenario}
                onDuplicate={handleDuplicateScenario}
              />
            </div>

            {/* Center panel — scrolls its own content */}
            <div className="flex-1 rounded-xl border border-border/40 bg-card/20 flex flex-col min-h-0 overflow-hidden">
              <ScenarioCanvas
                scenario={activeScenario}
                users={users}
                projects={projects}
                allocations={liveAllocations}
                onAnalyze={handleAnalyze}
                onAddChange={handleAddChange}
                onDeleteChange={handleDeleteChange}
                isAnalyzing={isAnalyzing}
                analysis={activeAnalysis}
                riskScore={riskScore}
                onFinalizeScenario={handleFinalizeScenario}
              />
            </div>

            {/* Right panel — scrolls its own content */}
            <div className="w-80 shrink-0 rounded-xl border border-border/40 bg-card/20 flex flex-col min-h-0 overflow-hidden">
              <RightPanel
                scenario={activeScenario}
                analysis={activeAnalysis}
                isBaseline={!!activeScenario?.isBaseline}
                riskScore={riskScore}
                users={users}
                onNavigate={handleNavigate}
                onApply={handleApplyScenario}
                isAnalyzing={isAnalyzing}
                tab={rightPanelTab}
                onTabChange={setRightPanelTab}
                scenarios={scenarios}
                allAnalyses={allAnalyses}
              />
            </div>
          </div>
        ))}

      {/* ── MOBILE: Single-panel stacked layout ── */}
      {isMobile && (
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          {/* Panel 0: Scenario selector */}
          {mobilePanelIndex === 0 && !comparingMode && (
            <div
              className="mt-3 rounded-xl border border-border/40 bg-card/20 overflow-hidden"
              style={{ minHeight: 320 }}
            >
              <ScenarioList
                scenarios={scenarios}
                activeId={activeScenarioId}
                onSelect={(id) => {
                  setActiveScenarioId(id);
                  setMobilePanelIndex(1);
                }}
                onCreate={handleCreateScenario}
                onDelete={handleDeleteScenario}
                onCompare={() => {
                  setComparingMode(true);
                  setMobilePanelIndex(1);
                }}
                onUpdate={handleUpdateScenario}
                onDuplicate={handleDuplicateScenario}
              />
            </div>
          )}

          {/* Panel 1: Canvas + Risk gauge + Gantt + optional Heatmap */}
          {mobilePanelIndex === 1 && !comparingMode && (
            <div className="mt-3 space-y-3">
              {/* Risk gauge + quick metrics row */}
              {activeScenario &&
                !activeScenario.isBaseline &&
                activeAnalysis && (
                  <div className="rounded-xl border border-border/40 bg-card/20 p-3 flex items-center gap-4">
                    <div className="shrink-0">
                      <RiskGauge score={riskScore} compact />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="text-xs font-semibold text-foreground truncate">
                        {activeScenario.name}
                      </div>
                      <div className="flex gap-3 text-[10px]">
                        <span className="text-muted-foreground">
                          Risks:{" "}
                          <span
                            className={
                              activeAnalysis.riskFlags.length > 0
                                ? "text-warning font-semibold"
                                : "text-success"
                            }
                          >
                            {activeAnalysis.riskFlags.length}
                          </span>
                        </span>
                        <span className="text-muted-foreground">
                          Recs:{" "}
                          <span className="text-accent font-semibold">
                            {activeAnalysis.recommendations.length}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                )}

              {/* Canvas: scenario changes + analyze */}
              <div className="rounded-xl border border-border/40 bg-card/20 overflow-hidden max-h-[50vh] flex flex-col">
                <ScenarioCanvas
                  scenario={activeScenario}
                  users={users}
                  projects={projects}
                  allocations={liveAllocations}
                  onAnalyze={handleAnalyze}
                  onAddChange={handleAddChange}
                  onDeleteChange={handleDeleteChange}
                  isAnalyzing={isAnalyzing}
                  analysis={activeAnalysis}
                  riskScore={riskScore}
                  onFinalizeScenario={handleFinalizeScenario}
                />
              </div>

              {/* Project timeline (Gantt) */}
              <div className="rounded-xl border border-border/40 bg-card/20 p-3">
                <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  Project Timeline
                </div>
                <ProjectGantt projects={projects} />
              </div>

              {/* Heatmap toggle */}
              <button
                type="button"
                onClick={() => setMobileShowHeatmap((v) => !v)}
                className="w-full py-2.5 text-xs rounded-xl border border-dashed border-border/50 text-muted-foreground hover:text-accent hover:border-accent/50 transition-colors flex items-center justify-center gap-2"
                data-ocid="btn-mobile-show-heatmap"
              >
                <BarChart2 className="size-3.5" />
                {mobileShowHeatmap
                  ? "Hide Heatmap"
                  : "Show Utilization Heatmap"}
              </button>

              {mobileShowHeatmap && (
                <div className="rounded-xl border border-border/40 bg-card/20 p-3">
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    Utilization Heatmap
                  </div>
                  <UtilizationHeatmap
                    users={users}
                    allocations={liveAllocations}
                  />
                </div>
              )}
            </div>
          )}

          {/* Panel 2: Impact / Intelligence */}
          {mobilePanelIndex === 2 && !comparingMode && (
            <div
              className="mt-3 rounded-xl border border-border/40 bg-card/20 overflow-hidden flex flex-col"
              style={{ minHeight: 400 }}
            >
              <RightPanel
                scenario={activeScenario}
                analysis={activeAnalysis}
                isBaseline={!!activeScenario?.isBaseline}
                riskScore={riskScore}
                users={users}
                onNavigate={handleNavigate}
                onApply={handleApplyScenario}
                isAnalyzing={isAnalyzing}
                tab={rightPanelTab}
                onTabChange={setRightPanelTab}
                scenarios={scenarios}
                allAnalyses={allAnalyses}
              />
            </div>
          )}

          {/* Compare mode on mobile: single card with prev/next */}
          {comparingMode && (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <GitCompare className="size-4 text-accent" />
                  <span className="text-sm font-semibold">Compare</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setComparingMode(false)}
                  className="text-xs"
                >
                  ← Back
                </Button>
              </div>

              {/* Prev/Next navigation */}
              {comparableScenariosMobile.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setMobileCompareIdx((i) => Math.max(0, i - 1))
                    }
                    disabled={mobileCompareIdx === 0}
                    className="flex-1 py-2 text-xs rounded-lg border border-border/40 text-muted-foreground disabled:opacity-40 hover:border-accent/50 transition-colors"
                  >
                    ← Prev
                  </button>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {mobileCompareIdx + 1} / {comparableScenariosMobile.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setMobileCompareIdx((i) =>
                        Math.min(comparableScenariosMobile.length - 1, i + 1),
                      )
                    }
                    disabled={
                      mobileCompareIdx >= comparableScenariosMobile.length - 1
                    }
                    className="flex-1 py-2 text-xs rounded-lg border border-border/40 text-muted-foreground disabled:opacity-40 hover:border-accent/50 transition-colors"
                  >
                    Next →
                  </button>
                </div>
              )}

              {/* Current scenario card */}
              {mobileCompareScenario && (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={mobileCompareScenario.id}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.22 }}
                    className="rounded-xl border border-border/40 bg-card/20 p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      {mobileCompareScenario.isBaseline && (
                        <Star className="size-4 text-warning" />
                      )}
                      <div className="font-semibold text-sm text-foreground">
                        {mobileCompareScenario.name}
                      </div>
                    </div>

                    {mobileCompareScenario.isBaseline ? (
                      <p className="text-xs text-muted-foreground">
                        Base Case — current live state. No changes modeled.
                      </p>
                    ) : allAnalyses[mobileCompareScenario.id] ? (
                      <>
                        {/* Risk score */}
                        <div className="flex items-center gap-3">
                          <RiskGauge
                            score={computeRiskScore(
                              allAnalyses[mobileCompareScenario.id],
                            )}
                            compact
                          />
                          <div className="flex-1 space-y-1.5">
                            {[
                              {
                                label: "Risk Flags",
                                value:
                                  allAnalyses[mobileCompareScenario.id]
                                    .riskFlags.length,
                                warn:
                                  allAnalyses[mobileCompareScenario.id]
                                    .riskFlags.length > 0,
                              },
                              {
                                label: "Skill Gaps",
                                value: allAnalyses[
                                  mobileCompareScenario.id
                                ].skillGaps.filter(
                                  (s) => s.missingSkills.length > 0,
                                ).length,
                                warn:
                                  allAnalyses[
                                    mobileCompareScenario.id
                                  ].skillGaps.filter(
                                    (s) => s.missingSkills.length > 0,
                                  ).length > 0,
                              },
                              {
                                label: "Recommendations",
                                value:
                                  allAnalyses[mobileCompareScenario.id]
                                    .recommendations.length,
                                warn: false,
                              },
                            ].map((m) => (
                              <div
                                key={m.label}
                                className="flex justify-between text-[11px]"
                              >
                                <span className="text-muted-foreground">
                                  {m.label}
                                </span>
                                <span
                                  className={
                                    m.warn
                                      ? "text-warning font-semibold"
                                      : "text-foreground font-semibold"
                                  }
                                >
                                  {m.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                        {!mobileCompareScenario.isBaseline && (
                          <Button
                            size="sm"
                            className="w-full gap-2 min-h-[44px]"
                            onClick={() =>
                              handleSelectWinner(mobileCompareScenario.id)
                            }
                            data-ocid={`mobile-select-winner-${mobileCompareScenario.id}`}
                          >
                            <Zap className="size-4" />
                            {mobileCompareScenario.winner
                              ? "✓ Selected"
                              : "Select This Scenario"}
                          </Button>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Not yet analyzed — select this scenario and run analysis
                        first.
                      </p>
                    )}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isFullscreen) {
    return (
      <>
        {builderContent}
        <ScenarioBuilderGuide
          isOpen={showGuide}
          onClose={() => setShowGuide(false)}
        />
        {showApplyModal && (
          <ApplyScenarioModal
            scenarioName={activeScenario.name}
            scenarioId={activeScenario.id}
            scenario={activeScenario}
            analysis={activeAnalysis}
            riskScore={riskScore}
            onClose={() => setShowApplyModal(false)}
            onApplied={handleConfirmApply}
          />
        )}
      </>
    );
  }

  return (
    <AppLayout>
      <MobileDesktopRequired
        title="Scenario Builder"
        description="The Scenario Builder uses multi-panel layouts, interactive charts, and drag-and-drop tools that work best on a desktop browser."
        summaryLabel="Saved scenarios"
        summaryValue={scenarios.length}
      >
        {builderContent}
      </MobileDesktopRequired>
      <ScenarioBuilderGuide
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
      />
      {showApplyModal && (
        <ApplyScenarioModal
          scenarioName={activeScenario.name}
          scenarioId={activeScenario.id}
          scenario={activeScenario}
          analysis={activeAnalysis}
          riskScore={riskScore}
          onClose={() => setShowApplyModal(false)}
          onApplied={handleConfirmApply}
        />
      )}
    </AppLayout>
  );
}
