import { createActor } from "@/backend";
import type { PlaybookEntry } from "@/backend";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import AppLayout from "@/layouts/AppLayout";
import { useActor } from "@caffeineai/core-infrastructure";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Clock,
  DollarSign,
  FolderKanban,
  PalmtreeIcon,
  Plus,
  Receipt,
  RotateCcw,
  Settings2,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

// ── Workflow definitions ───────────────────────────────────────────────────────

interface WorkflowDef {
  id: string;
  label: string;
  icon: ReactNode;
  template: string;
  color: string;
}

const WORKFLOWS: WorkflowDef[] = [
  {
    id: "time_entry",
    label: "Time Tracking",
    icon: <Clock className="size-5" />,
    template: "When logging time, we always...",
    color: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  },
  {
    id: "pto_request",
    label: "PTO & Leave",
    icon: <PalmtreeIcon className="size-5" />,
    template: "When requesting time off, we always...",
    color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  },
  {
    id: "expense_submit",
    label: "Expenses",
    icon: <Receipt className="size-5" />,
    template: "When submitting expenses, we always...",
    color: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  },
  {
    id: "approval",
    label: "Approvals",
    icon: <Settings2 className="size-5" />,
    template: "When reviewing approvals, we always...",
    color: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  },
  {
    id: "project_creation",
    label: "Project Setup",
    icon: <FolderKanban className="size-5" />,
    template: "When creating a new project, we always...",
    color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  },
  {
    id: "resource_assignment",
    label: "Resource Assignment",
    icon: <Users className="size-5" />,
    template: "When assigning resources, we always...",
    color: "bg-pink-500/10 text-pink-400 border-pink-500/20",
  },
  {
    id: "billing",
    label: "Billing & Invoicing",
    icon: <DollarSign className="size-5" />,
    template: "When creating invoices, we always...",
    color: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  },
  {
    id: "scenario_planning",
    label: "Scenario Planning",
    icon: <BarChart3 className="size-5" />,
    template: "When running financial scenarios, we always...",
    color: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  },
];

const APPROVER_ROLE_LIST = [
  "admin",
  "principal",
  "project_manager",
  "finance",
  "hr",
] as const;
type ApproverRole = (typeof APPROVER_ROLE_LIST)[number];
const APPROVER_LABELS: Record<ApproverRole, string> = {
  admin: "Administrator",
  principal: "Principal / Owner",
  project_manager: "Project Manager",
  finance: "Finance Controller",
  hr: "HR Admin",
};

// ── SOP Form Modal ─────────────────────────────────────────────────────────────

interface SOPFormModalProps {
  open: boolean;
  entry: PlaybookEntry | null;
  onClose: () => void;
  onSave: (
    workflowId: string,
    workflowName: string,
    action: string,
    riskFlags: string[],
    approverRole: string | null,
    entryToEdit: PlaybookEntry | null,
  ) => Promise<void>;
}

function SOPFormModal({ open, entry, onClose, onSave }: SOPFormModalProps) {
  const [workflowId, setWorkflowId] = useState(entry?.workflowId ?? "");
  const [action, setAction] = useState(entry?.action ?? "");
  const [approverRole, setApproverRole] = useState<string>(
    entry?.approverRole ?? "",
  );
  const [riskInput, setRiskInput] = useState("");
  const [riskFlags, setRiskFlags] = useState<string[]>(entry?.riskFlags ?? []);
  const [saving, setSaving] = useState(false);
  // Track whether this modal is in "edit" mode across renders
  const isEditRef = useRef(!!entry);

  const workflow = WORKFLOWS.find((w) => w.id === workflowId);

  useEffect(() => {
    if (open) {
      isEditRef.current = !!entry;
      setWorkflowId(entry?.workflowId ?? "");
      setAction(entry?.action ?? "");
      setApproverRole(entry?.approverRole ?? "");
      setRiskFlags(entry?.riskFlags ?? []);
      setRiskInput("");
    }
  }, [open, entry]);

  // Pre-fill template when workflow changes in Add mode
  useEffect(() => {
    if (workflowId && !isEditRef.current) {
      const wf = WORKFLOWS.find((w) => w.id === workflowId);
      if (wf) setAction(wf.template);
    }
  }, [workflowId]);

  function addRisk() {
    const trimmed = riskInput.trim();
    if (trimmed && !riskFlags.includes(trimmed)) {
      setRiskFlags((p) => [...p, trimmed]);
    }
    setRiskInput("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!workflowId || !action.trim()) return;
    setSaving(true);
    try {
      const wf = WORKFLOWS.find((w) => w.id === workflowId);
      await onSave(
        workflowId,
        wf?.label ?? workflowId,
        action.trim(),
        riskFlags,
        approverRole || null,
        entry,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg" data-ocid="playbook.sop_modal">
        <DialogHeader>
          <DialogTitle className="font-display text-lg">
            {entry ? "Edit SOP" : "Add Firm SOP"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          {/* Workflow selector */}
          <div className="space-y-1.5">
            <Label htmlFor="sop-workflow">Workflow</Label>
            <Select
              value={workflowId}
              onValueChange={(v) => {
                setWorkflowId(v);
                if (!entry) setAction("");
              }}
              disabled={!!entry}
            >
              <SelectTrigger
                id="sop-workflow"
                data-ocid="playbook.workflow_select"
              >
                <SelectValue placeholder="Select a workflow…" />
              </SelectTrigger>
              <SelectContent>
                {WORKFLOWS.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {workflow && (
            <p className="text-xs text-muted-foreground italic px-3 py-2 rounded-md bg-muted/30 border border-border">
              {workflow.template}
            </p>
          )}

          {/* Action textarea */}
          <div className="space-y-1.5">
            <Label htmlFor="sop-action">Your firm's approach</Label>
            <Textarea
              id="sop-action"
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder={
                workflow?.template ?? "When this workflow, we always…"
              }
              rows={5}
              required
              data-ocid="playbook.action_textarea"
              className="resize-none"
            />
          </div>

          {/* Risk flags */}
          <div className="space-y-1.5">
            <Label>
              Risk Flags{" "}
              <span className="text-muted-foreground text-xs">(optional)</span>
            </Label>
            <div className="flex gap-2">
              <Input
                value={riskInput}
                onChange={(e) => setRiskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addRisk();
                  }
                }}
                placeholder="e.g. Requires receipt for amounts over $50"
                data-ocid="playbook.risk_input"
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addRisk}
                data-ocid="playbook.add_risk_button"
              >
                <Plus className="size-3.5" />
              </Button>
            </div>
            {riskFlags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {riskFlags.map((flag) => (
                  <Badge
                    key={flag}
                    variant="outline"
                    className="text-xs gap-1 border-yellow-500/40 text-yellow-500 bg-yellow-500/10"
                  >
                    <AlertTriangle className="size-3" />
                    {flag}
                    <button
                      type="button"
                      onClick={() =>
                        setRiskFlags((p) => p.filter((f) => f !== flag))
                      }
                      className="ml-0.5 hover:text-destructive"
                      aria-label={`Remove risk: ${flag}`}
                    >
                      <X className="size-2.5" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Approver role */}
          <div className="space-y-1.5">
            <Label htmlFor="sop-approver">
              Who approves?{" "}
              <span className="text-muted-foreground text-xs">(optional)</span>
            </Label>
            <Select value={approverRole} onValueChange={setApproverRole}>
              <SelectTrigger
                id="sop-approver"
                data-ocid="playbook.approver_select"
              >
                <SelectValue placeholder="No specific approver" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">No specific approver</SelectItem>
                {APPROVER_ROLE_LIST.map((r) => (
                  <SelectItem key={r} value={r}>
                    {APPROVER_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              data-ocid="playbook.sop_modal.cancel_button"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || !workflowId || !action.trim()}
              data-ocid="playbook.sop_modal.submit_button"
            >
              {saving ? "Saving…" : entry ? "Update SOP" : "Save SOP"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Playbook Entry Card ────────────────────────────────────────────────────────

interface PlaybookCardProps {
  entry: PlaybookEntry;
  workflow: WorkflowDef | undefined;
  canEdit: boolean;
  canArchive: boolean;
  onEdit: (e: PlaybookEntry) => void;
  onArchive: (e: PlaybookEntry) => void;
  onViewHistory: (e: PlaybookEntry) => void;
  index: number;
}

function PlaybookCard({
  entry,
  workflow,
  canEdit,
  canArchive,
  onEdit,
  onArchive,
  onViewHistory,
  index,
}: PlaybookCardProps) {
  const createdDate = new Date(
    Number(entry.createdAt) / 1_000_000,
  ).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06 }}
      className="group rounded-xl border border-border bg-card p-5 hover:border-accent/30 hover:shadow-md transition-all duration-200"
      data-ocid={`playbook.entry.${index + 1}`}
    >
      <div className="flex items-start gap-3">
        {/* Workflow icon */}
        <div
          className={[
            "flex items-center justify-center size-10 rounded-lg border shrink-0",
            workflow?.color ??
              "bg-muted/30 text-muted-foreground border-border",
          ].join(" ")}
        >
          {workflow?.icon ?? <BookOpen className="size-5" />}
        </div>

        <div className="flex-1 min-w-0">
          {/* Header row */}
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <h3 className="font-semibold text-foreground font-display text-sm leading-snug">
                {entry.workflowName}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                v{entry.version.toString()} · Added by {entry.createdByName} ·{" "}
                {createdDate}
              </p>
            </div>
            {entry.approverRole && (
              <Badge variant="outline" className="text-xs shrink-0">
                Approver:{" "}
                {APPROVER_LABELS[entry.approverRole as ApproverRole] ??
                  entry.approverRole}
              </Badge>
            )}
          </div>

          {/* SOP text block */}
          <div className="mt-3 px-3 py-2.5 rounded-lg bg-muted/30 border border-border/60">
            <p className="text-sm text-foreground leading-relaxed">
              {entry.action}
            </p>
          </div>

          {/* Risk flags */}
          {entry.riskFlags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {entry.riskFlags.map((flag) => (
                <Badge
                  key={flag}
                  variant="outline"
                  className="text-xs gap-1 border-yellow-500/40 text-yellow-500 bg-yellow-500/10"
                >
                  <AlertTriangle className="size-3" />
                  {flag}
                </Badge>
              ))}
            </div>
          )}

          {/* Action row */}
          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border/50 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
            <button
              type="button"
              onClick={() => onViewHistory(entry)}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              data-ocid={`playbook.history_button.${index + 1}`}
            >
              <RotateCcw className="size-3" />
              Version history
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(entry)}
                className="ml-auto inline-flex items-center gap-1.5 text-xs text-accent hover:text-accent/80 transition-colors font-medium"
                data-ocid={`playbook.edit_button.${index + 1}`}
              >
                Edit
              </button>
            )}
            {canArchive && (
              <button
                type="button"
                onClick={() => onArchive(entry)}
                className="inline-flex items-center gap-1.5 text-xs text-destructive/70 hover:text-destructive transition-colors"
                data-ocid={`playbook.delete_button.${index + 1}`}
              >
                <Trash2 className="size-3" />
                Archive
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ── Version History Dialog ─────────────────────────────────────────────────────

function VersionHistoryDialog({
  entry,
  onClose,
}: {
  entry: PlaybookEntry | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!entry} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm" data-ocid="playbook.history_dialog">
        <DialogHeader>
          <DialogTitle className="font-display">
            Version History — {entry?.workflowName}
          </DialogTitle>
        </DialogHeader>
        <div className="py-2 space-y-1 text-sm text-muted-foreground">
          <p>
            Current version:{" "}
            <strong className="text-foreground">
              v{entry?.version?.toString()}
            </strong>
          </p>
          <p className="mt-1">
            Full version history will be available in the next release.
          </p>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="playbook.history_dialog.close_button"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function FirmPlaybookPage() {
  const { user } = useAuth();
  const { actor } = useActor(createActor);

  const [entries, setEntries] = useState<PlaybookEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterWorkflow, setFilterWorkflow] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<PlaybookEntry | null>(null);
  const [historyEntry, setHistoryEntry] = useState<PlaybookEntry | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<PlaybookEntry | null>(
    null,
  );
  const [archiving, setArchiving] = useState(false);

  const canEdit = user?.role === "admin" || user?.role === "principal";
  const canArchive = user?.role === "admin";

  const loadEntries = useCallback(async () => {
    if (!actor || !user?.firmId) return;
    setLoading(true);
    try {
      const results = await actor.getPlaybookEntriesForFirm(user.firmId);
      // Filter archived — Motoko variant status comes as object { Archived: null } or similar
      const active = results.filter((e) => {
        const s = e.status as unknown;
        if (typeof s === "object" && s !== null) {
          const key = Object.keys(s as Record<string, unknown>)[0];
          return key !== "Archived";
        }
        return String(s) !== "Archived";
      });
      setEntries(active);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [actor, user?.firmId]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  async function handleSave(
    workflowId: string,
    workflowName: string,
    action: string,
    riskFlags: string[],
    approverRole: string | null,
    entryToEdit: PlaybookEntry | null,
  ) {
    if (!actor || !user) return;
    try {
      if (entryToEdit) {
        const result = await actor.updatePlaybookEntry(
          entryToEdit.id,
          action,
          riskFlags,
          approverRole,
          user.id,
          user.role,
        );
        if (result.__kind__ === "err") throw new Error(result.err);
        const updated = result.ok;
        setEntries((prev) =>
          prev.map((e) => (e.id === updated.id ? updated : e)),
        );
        toast.success("SOP updated.");
      } else {
        const result = await actor.createPlaybookEntry(
          user.firmId,
          workflowId,
          workflowName,
          action,
          riskFlags,
          approverRole,
          user.id,
          user.name,
          user.role,
        );
        if (result.__kind__ === "err") throw new Error(result.err);
        setEntries((prev) => [result.ok, ...prev]);
        toast.success("SOP saved to your Firm Playbook.");
      }
      setModalOpen(false);
      setEditEntry(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save SOP.");
      throw err;
    }
  }

  async function handleConfirmArchive() {
    if (!actor || !user || !archiveTarget) return;
    setArchiving(true);
    try {
      const result = await actor.archivePlaybookEntry(
        archiveTarget.id,
        user.id,
        user.role,
      );
      if (result.__kind__ === "err") {
        throw new Error((result as { __kind__: "err"; err: string }).err);
      }
      setEntries((prev) => prev.filter((e) => e.id !== archiveTarget.id));
      toast.success("SOP archived.");
      setArchiveTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to archive SOP.",
      );
    } finally {
      setArchiving(false);
    }
  }

  const filteredEntries =
    filterWorkflow === "all"
      ? entries
      : entries.filter((e) => e.workflowId === filterWorkflow);

  return (
    <AppLayout>
      <div
        className="flex flex-col h-full overflow-hidden"
        data-ocid="playbook.page"
      >
        {/* Page header */}
        <div className="shrink-0 border-b border-border bg-card px-6 py-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center size-10 rounded-xl bg-accent/15 border border-accent/25">
                <BookOpen className="size-5 text-accent" />
              </div>
              <div>
                <h1 className="text-xl font-bold font-display text-foreground tracking-tight">
                  Firm Playbook
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  How your firm uses C-CORE OS — living SOPs for every workflow
                </p>
              </div>
            </div>
            {canEdit && (
              <Button
                onClick={() => {
                  setEditEntry(null);
                  setModalOpen(true);
                }}
                data-ocid="playbook.add_sop_button"
                className="gap-2 shrink-0"
              >
                <Plus className="size-4" />
                Add SOP
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Left nav */}
          <aside className="hidden md:flex flex-col w-52 shrink-0 border-r border-border bg-card/50 py-4">
            <p className="px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              Filter by Workflow
            </p>
            <nav className="space-y-0.5 px-2">
              <button
                type="button"
                onClick={() => setFilterWorkflow("all")}
                data-ocid="playbook.filter.all_tab"
                className={[
                  "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors",
                  filterWorkflow === "all"
                    ? "bg-accent/15 text-accent-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                ].join(" ")}
              >
                <BookOpen className="size-4 shrink-0" />
                <span className="flex-1 text-left">All SOPs</span>
                <span className="text-xs text-muted-foreground">
                  {entries.length}
                </span>
              </button>
              {WORKFLOWS.map((wf) => {
                const count = entries.filter(
                  (e) => e.workflowId === wf.id,
                ).length;
                return (
                  <button
                    key={wf.id}
                    type="button"
                    onClick={() => setFilterWorkflow(wf.id)}
                    data-ocid={`playbook.filter.${wf.id}_tab`}
                    className={[
                      "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors",
                      filterWorkflow === wf.id
                        ? "bg-accent/15 text-accent-foreground font-medium"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                    ].join(" ")}
                  >
                    <span className="shrink-0">{wf.icon}</span>
                    <span className="flex-1 text-left text-xs leading-snug">
                      {wf.label}
                    </span>
                    {count > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Main content */}
          <ScrollArea className="flex-1 bg-background">
            <div className="p-6 max-w-4xl">
              {loading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-36 rounded-xl" />
                  ))}
                </div>
              ) : filteredEntries.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col items-center justify-center py-20 text-center"
                  data-ocid="playbook.empty_state"
                >
                  <div className="flex items-center justify-center size-16 rounded-2xl bg-muted/30 border border-border mb-5">
                    <BookOpen className="size-8 text-muted-foreground/50" />
                  </div>
                  <h2 className="text-lg font-semibold font-display text-foreground mb-2">
                    {filterWorkflow === "all"
                      ? "No SOPs captured yet"
                      : `No ${WORKFLOWS.find((w) => w.id === filterWorkflow)?.label ?? ""} SOPs yet`}
                  </h2>
                  <p className="text-sm text-muted-foreground max-w-sm mb-1">
                    Your firm hasn't documented any SOPs for this workflow yet.
                  </p>
                  <p className="text-sm text-muted-foreground max-w-sm mb-6">
                    CARA will ask you to save your workflow habits as you use
                    the app — or create your first entry now.
                  </p>
                  {canEdit && (
                    <Button
                      onClick={() => {
                        setEditEntry(null);
                        setModalOpen(true);
                      }}
                      data-ocid="playbook.empty_state.add_sop_button"
                      className="gap-2"
                    >
                      <Plus className="size-4" />
                      Create First SOP
                    </Button>
                  )}
                </motion.div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground mb-1">
                    {filteredEntries.length} SOP
                    {filteredEntries.length !== 1 ? "s" : ""} captured
                  </p>
                  {filteredEntries.map((entry, idx) => (
                    <PlaybookCard
                      key={entry.id}
                      entry={entry}
                      workflow={WORKFLOWS.find(
                        (w) => w.id === entry.workflowId,
                      )}
                      canEdit={canEdit}
                      canArchive={canArchive}
                      onEdit={(e) => {
                        setEditEntry(e);
                        setModalOpen(true);
                      }}
                      onArchive={setArchiveTarget}
                      onViewHistory={setHistoryEntry}
                      index={idx}
                    />
                  ))}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>
      </div>

      {/* Add / Edit SOP modal */}
      <SOPFormModal
        open={modalOpen}
        entry={editEntry}
        onClose={() => {
          setModalOpen(false);
          setEditEntry(null);
        }}
        onSave={handleSave}
      />

      {/* Version history */}
      <VersionHistoryDialog
        entry={historyEntry}
        onClose={() => setHistoryEntry(null)}
      />

      {/* Archive confirmation */}
      <Dialog
        open={!!archiveTarget}
        onOpenChange={(v) => !v && setArchiveTarget(null)}
      >
        <DialogContent className="max-w-sm" data-ocid="playbook.archive_dialog">
          <DialogHeader>
            <DialogTitle className="font-display">Archive SOP?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-1">
            This will archive the SOP for{" "}
            <strong>{archiveTarget?.workflowName}</strong>. It won't be deleted
            — you can restore it from Archived Records.
          </p>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setArchiveTarget(null)}
              data-ocid="playbook.archive_dialog.cancel_button"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmArchive}
              disabled={archiving}
              data-ocid="playbook.archive_dialog.confirm_button"
            >
              {archiving ? "Archiving…" : "Archive SOP"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
