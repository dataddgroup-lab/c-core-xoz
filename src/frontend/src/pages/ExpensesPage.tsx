import { ArchiveDialog } from "@/components/ArchiveDialog";
import { AuditTimeline } from "@/components/AuditTimeline";
import { ErrorBoundary } from "@/components/ErrorBoundary";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useArchive } from "@/contexts/ArchiveContext";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DEMO_APPROVAL_STEPS,
  DEMO_USERS,
  PROJECT_EXPENSE_SPEND,
  useExpenseApprovalSteps,
} from "@/hooks/useBackend";
import type {
  ApprovalStep,
  Expense,
  ExpenseCategory,
  ExpenseStatus,
} from "@/hooks/useBackend";
import { useBackendService } from "@/hooks/useBackendService";
import type { ExpenseCategory as BackendExpenseCategory } from "@/hooks/useBackendService";
import AppLayout from "@/layouts/AppLayout";
import { useExpensesStore } from "@/store/appStore";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock,
  FileText,
  Mail,
  Paperclip,
  Plus,
  Receipt,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

// ── Status config ──────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  ExpenseStatus,
  { label: string; cls: string; icon: React.ReactNode }
> = {
  Draft: {
    label: "Draft",
    cls: "bg-muted text-muted-foreground border-border",
    icon: <FileText className="size-3" />,
  },
  Submitted: {
    label: "Pending Review",
    cls: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    icon: <Clock className="size-3" />,
  },
  ManagerApproved: {
    label: "Manager Approved",
    cls: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    icon: <BadgeCheck className="size-3" />,
  },
  ManagerRejected: {
    label: "Rejected",
    cls: "bg-destructive/10 text-destructive border-destructive/20",
    icon: <X className="size-3" />,
  },
  FinanceRecorded: {
    label: "Recorded",
    cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    icon: <CheckCircle2 className="size-3" />,
  },
};

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "Travel",
  "Meals",
  "Supplies",
  "Software",
  "Equipment",
  "Professional Development",
  "Conference",
  "Communications",
  "Other",
];

const DEMO_PROJECTS = [
  { id: "proj-1", name: "Civic Center Renovation" },
  { id: "proj-2", name: "Harbor District Mixed-Use" },
  { id: "proj-3", name: "Ridgeline Corporate Campus" },
  { id: "proj-4", name: "Sunset Elementary School" },
  { id: "proj-5", name: "Meridian Tower Feasibility" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(n);
}

function fmtDate(ts: bigint) {
  return new Date(Number(ts / BigInt(1_000_000))).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function fmtDateShort(ts: bigint) {
  return new Date(Number(ts / BigInt(1_000_000))).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: ExpenseStatus }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <Badge
      className={`text-xs border flex items-center gap-1 w-fit ${cfg.cls}`}
    >
      {cfg.icon}
      {cfg.label}
    </Badge>
  );
}

function StepLabel({ step }: { step: ApprovalStep }) {
  const typeLabels: Record<ApprovalStep["stepType"], string> = {
    submission: "Submitted",
    manager_review: "Manager Review",
    finance_recording: "Finance Recording",
  };
  const statusColors: Record<ApprovalStep["status"], string> = {
    pending: "bg-muted text-muted-foreground",
    approved: "bg-emerald-500/10 text-emerald-400",
    rejected: "bg-destructive/10 text-destructive",
    recorded: "bg-blue-500/10 text-blue-400",
  };

  return (
    <div className="flex items-start gap-3">
      <div
        className={`mt-0.5 size-6 rounded-full flex items-center justify-center shrink-0 ${statusColors[step.status]}`}
      >
        {step.status === "approved" || step.status === "recorded" ? (
          <CheckCircle2 className="size-3.5" />
        ) : step.status === "rejected" ? (
          <X className="size-3.5" />
        ) : (
          <Clock className="size-3.5" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-foreground">
            {typeLabels[step.stepType]}
          </p>
          <p className="text-xs text-muted-foreground shrink-0">
            {fmtDate(step.timestamp)}
          </p>
        </div>
        {step.approverName && (
          <p className="text-xs text-muted-foreground">
            by {step.approverName}
          </p>
        )}
        {step.notes && (
          <p className="text-xs text-muted-foreground mt-1 italic">
            &ldquo;{step.notes}&rdquo;
          </p>
        )}
      </div>
    </div>
  );
}

// ── Detail Modal ──────────────────────────────────────────────────────────────

interface DetailModalProps {
  expense: Expense | null;
  role: string;
  userId: string;
  onClose: () => void;
  onApprove: (
    id: string,
    notes: string,
    financeApproverId?: string,
    financeApproverName?: string,
  ) => void;
  onReject: (id: string, notes: string) => void;
  onRecord: (id: string, notes: string) => void;
  onSubmitDraft: (id: string) => void;
  onArchiveDraft: (id: string, reason?: string) => void;
  onAttachFile: (id: string, fileName: string) => void;
  attachments: Record<string, string>;
}

function DetailModal({
  expense,
  role,
  userId,
  onClose,
  onApprove,
  onReject,
  onRecord,
  onSubmitDraft,
  onArchiveDraft,
  onAttachFile,
  attachments,
}: DetailModalProps) {
  const { data: steps, isLoading: stepsLoading } = useExpenseApprovalSteps(
    expense?.id ?? "",
  );
  const [actionNotes, setActionNotes] = useState("");
  const [actionMode, setActionMode] = useState<
    "approve" | "reject" | "record" | null
  >(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [financeApproverId, setFinanceApproverId] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Finance users for routing
  const financeUsers = DEMO_USERS.filter(
    (u) => u.role === "finance" || u.role === "admin",
  );

  if (!expense) return null;

  const isOwner = expense.employeeId === userId;
  // R8: Manager can only act if expense is routed to them (or unrouted)
  const isRoutedToMe =
    !expense.selectedManagerApproverId ||
    expense.selectedManagerApproverId === userId;
  const canManagerAct =
    (role === "project_manager" || role === "admin") &&
    expense.status === "Submitted" &&
    isRoutedToMe;
  // Finance can act if expense is manager-approved and routed to them (or unrouted)
  const isFinanceRoutedToMe =
    !expense.selectedFinanceApproverId ||
    expense.selectedFinanceApproverId === userId;
  const canFinanceAct =
    (role === "finance" || role === "admin") &&
    expense.status === "ManagerApproved" &&
    isFinanceRoutedToMe;
  const isDraft = expense.status === "Draft";
  const attachment = attachments[expense.id];

  function handleAction() {
    if (!expense) return;
    if (actionMode === "approve") {
      const fu = financeUsers.find((u) => u.id === financeApproverId);
      onApprove(
        expense.id,
        actionNotes,
        financeApproverId || undefined,
        fu?.name,
      );
      toast.success("Expense approved.");
    } else if (actionMode === "reject") {
      onReject(expense.id, actionNotes);
      toast.error("Expense rejected.");
    } else if (actionMode === "record") {
      onRecord(expense.id, actionNotes);
      toast.success("Expense recorded in GL.");
    }
    setActionMode(null);
    setActionNotes("");
    setFinanceApproverId("");
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file && expense) {
      onAttachFile(expense.id, file.name);
      toast.success(`Receipt attached: ${file.name}`);
    }
  }

  return (
    <>
      <ArchiveDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        entityName={expense?.description ?? "expense"}
        entityType="expense"
        onConfirm={(reason) => {
          if (expense) {
            onArchiveDraft(expense.id, reason);
            onClose();
          }
        }}
      />

      <Dialog open={!!expense} onOpenChange={() => onClose()}>
        <DialogContent
          className="max-w-xl max-h-[90vh] overflow-y-auto"
          data-ocid="modal-expense-detail"
        >
          <DialogHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <DialogTitle className="text-base font-display">
                  {expense.description}
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {expense.employeeName} · {fmtDate(expense.createdAt)}
                </p>
              </div>
              <StatusBadge status={expense.status} />
            </div>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
            {[
              { label: "Amount", value: fmt(expense.amount), isProject: false },
              { label: "Category", value: expense.category, isProject: false },
              {
                label: "Project",
                value: expense.projectName ?? "Overhead",
                isProject: true,
                projectId: expense.projectId,
              },
              {
                label: "Submitted",
                value: expense.submittedAt ? fmtDate(expense.submittedAt) : "—",
                isProject: false,
              },
            ].map(({ label, value, isProject, projectId }) => (
              <div key={label} className="bg-muted/40 rounded-lg p-3">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
                  {label}
                </p>
                {isProject && projectId ? (
                  <ProjectLink
                    projectId={projectId}
                    projectName={value}
                    className="text-sm font-semibold"
                  />
                ) : (
                  <p className="text-sm font-semibold text-foreground">
                    {value}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Approver routing info */}
          {(expense.selectedManagerApproverName ||
            expense.selectedFinanceApproverName) && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground border border-border rounded-lg px-3 py-2 bg-muted/20">
              <UserCheck className="size-3.5 text-accent" />
              <span>
                {expense.selectedManagerApproverName && (
                  <>
                    Manager:{" "}
                    <span className="text-foreground">
                      {expense.selectedManagerApproverName}
                    </span>
                  </>
                )}
                {expense.selectedManagerApproverName &&
                  expense.selectedFinanceApproverName &&
                  " · "}
                {expense.selectedFinanceApproverName && (
                  <>
                    Finance:{" "}
                    <span className="text-foreground">
                      {expense.selectedFinanceApproverName}
                    </span>
                  </>
                )}
              </span>
            </div>
          )}

          {expense.notes && (
            <div className="bg-muted/30 rounded-lg p-3 border border-border">
              <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider">
                Notes
              </p>
              <p className="text-sm text-foreground">{expense.notes}</p>
            </div>
          )}

          <div className="border border-border rounded-lg p-3 bg-muted/20">
            <p className="text-xs text-muted-foreground mb-2 uppercase tracking-wider">
              Receipt / Attachment
            </p>
            {attachment ? (
              <div className="flex items-center gap-2 text-sm text-foreground">
                <Paperclip className="size-3.5 text-accent shrink-0" />
                <span className="truncate">{attachment}</span>
                <Badge className="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 ml-auto shrink-0">
                  Attached
                </Badge>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={handleFileChange}
                  data-ocid="input-expense-attachment"
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-7"
                  onClick={() => fileInputRef.current?.click()}
                  data-ocid="btn-attach-receipt"
                >
                  <Paperclip className="size-3.5 mr-1.5" /> Attach Receipt
                </Button>
                <p className="text-xs text-muted-foreground">
                  PDF, JPG, or PNG
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground border border-border rounded-lg px-3 py-2 bg-muted/20">
            <Mail className="size-3.5 text-accent" />
            <span>
              Email notifications sent to{" "}
              <span className="text-foreground">{expense.employeeName}</span> on
              all status changes
            </span>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              Approval History
            </h4>
            {stepsLoading ? (
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <div key={i} className="shimmer skeleton-row rounded-lg" />
                ))}
              </div>
            ) : (steps?.length ?? 0) === 0 ? (
              <p className="text-xs text-muted-foreground italic">
                No approval history yet.
              </p>
            ) : (
              <div className="space-y-4">
                {(steps ?? []).map((step) => (
                  <StepLabel key={step.id} step={step} />
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <AuditTimeline
              entityType="expense"
              entityId={expense.id}
              title="Activity"
              maxHeight="240px"
              showFilters={false}
            />
          </div>

          {isDraft && isOwner && (
            <div className="border-t border-border pt-4 flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  onSubmitDraft(expense.id);
                  toast.success("Expense submitted for approval.");
                  onClose();
                }}
                data-ocid="btn-submit-draft"
              >
                <CheckCircle2 className="size-3.5 mr-1.5" /> Submit for Approval
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-amber-500/40 text-amber-500 hover:bg-amber-500/10"
                onClick={() => setArchiveOpen(true)}
                data-ocid="btn-archive-draft"
              >
                <Trash2 className="size-3.5 mr-1.5" /> Archive
              </Button>
            </div>
          )}

          {(canManagerAct || canFinanceAct) && (
            <div className="border-t border-border pt-4 space-y-3">
              {actionMode ? (
                <div className="space-y-3" data-ocid="expense-action-panel">
                  <div className="flex items-center gap-2">
                    {actionMode === "approve" && (
                      <CheckCircle2 className="size-4 text-emerald-400" />
                    )}
                    {actionMode === "reject" && (
                      <AlertCircle className="size-4 text-destructive" />
                    )}
                    {actionMode === "record" && (
                      <BadgeCheck className="size-4 text-blue-400" />
                    )}
                    <p className="text-sm font-semibold text-foreground capitalize">
                      {actionMode === "record"
                        ? "Record in Finance"
                        : actionMode}{" "}
                      expense
                    </p>
                  </div>

                  {/* R2: Finance reviewer routing when approving */}
                  {actionMode === "approve" && financeUsers.length > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground flex items-center gap-1">
                        <UserCheck className="size-3 text-accent" /> Route to
                        Finance Reviewer (optional)
                      </Label>
                      <select
                        value={financeApproverId}
                        onChange={(e) => setFinanceApproverId(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                        data-ocid="select-finance-reviewer"
                      >
                        <option value="">Any finance user</option>
                        {financeUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} — {u.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <Textarea
                    placeholder="Add notes (optional)..."
                    rows={2}
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    data-ocid="input-action-notes"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setActionMode(null)}
                      data-ocid="btn-action-cancel"
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleAction}
                      className={
                        actionMode === "reject"
                          ? "bg-destructive/80 hover:bg-destructive text-destructive-foreground"
                          : ""
                      }
                      data-ocid="btn-action-confirm"
                    >
                      Confirm{" "}
                      {actionMode === "record"
                        ? "Recording"
                        : actionMode.charAt(0).toUpperCase() +
                          actionMode.slice(1)}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                  {canManagerAct && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => setActionMode("approve")}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white min-h-[44px] sm:min-h-0"
                        data-ocid="btn-manager-approve"
                      >
                        <CheckCircle2 className="size-3.5 mr-1.5" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setActionMode("reject")}
                        className="flex-1 border-destructive/40 text-destructive hover:bg-destructive/10 min-h-[44px] sm:min-h-0"
                        data-ocid="btn-manager-reject"
                      >
                        <X className="size-3.5 mr-1.5" /> Reject
                      </Button>
                    </>
                  )}
                  {canFinanceAct && (
                    <Button
                      size="sm"
                      onClick={() => setActionMode("record")}
                      className="flex-1 bg-blue-600 hover:bg-blue-500 text-white min-h-[44px] sm:min-h-0"
                      data-ocid="btn-finance-record"
                    >
                      <BadgeCheck className="size-3.5 mr-1.5" /> Record in
                      Finance
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              data-ocid="btn-detail-close"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── Submit Expense Modal ──────────────────────────────────────────────────────

interface SubmitModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (
    expense: Omit<
      Expense,
      "id" | "firmId" | "createdAt" | "submittedAt" | "status"
    >,
  ) => void;
  employeeId: string;
  employeeName: string;
}

function SubmitExpenseModal({
  open,
  onClose,
  onSubmit,
  employeeId,
  employeeName,
}: SubmitModalProps) {
  // R2: manager approvers
  const managerApprovers = DEMO_USERS.filter(
    (u) => u.role === "project_manager" || u.role === "admin",
  );

  const [form, setForm] = useState({
    description: "",
    category: "Travel" as ExpenseCategory,
    projectId: "proj-1",
    amount: "",
    notes: "",
    selectedManagerApproverId: "",
    selectedManagerApproverName: "",
  });

  function handleApproverChange(userId: string) {
    const u = managerApprovers.find((a) => a.id === userId);
    setForm((f) => ({
      ...f,
      selectedManagerApproverId: userId,
      selectedManagerApproverName: u?.name ?? "",
    }));
  }

  const canSubmit =
    !!form.description && !!form.amount && !!form.selectedManagerApproverId;

  function handleSubmit() {
    if (!canSubmit) return;
    const project = DEMO_PROJECTS.find((p) => p.id === form.projectId);
    onSubmit({
      employeeId,
      employeeName,
      amount: Number.parseFloat(form.amount),
      category: form.category,
      projectId: form.projectId,
      projectName: project?.name,
      description: form.description,
      notes: form.notes || undefined,
      selectedManagerApproverId: form.selectedManagerApproverId,
      selectedManagerApproverName: form.selectedManagerApproverName,
    });
    setForm({
      description: "",
      category: "Travel",
      projectId: "proj-1",
      amount: "",
      notes: "",
      selectedManagerApproverId: "",
      selectedManagerApproverName: "",
    });
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent
        className="max-w-lg max-h-[85vh] flex flex-col"
        data-ocid="modal-submit-expense"
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>Submit New Expense</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1 overflow-y-auto flex-1">
          <div className="space-y-1.5">
            <Label htmlFor="exp-description">Description</Label>
            <Input
              id="exp-description"
              placeholder="e.g. Flight to client site visit"
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
              data-ocid="input-exp-description"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="exp-category">Category</Label>
              <select
                id="exp-category"
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    category: e.target.value as ExpenseCategory,
                  }))
                }
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                data-ocid="input-exp-category"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-amount">Amount (USD)</Label>
              <Input
                id="exp-amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={form.amount}
                onChange={(e) =>
                  setForm((f) => ({ ...f, amount: e.target.value }))
                }
                data-ocid="input-exp-amount"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exp-project">Project</Label>
            <select
              id="exp-project"
              value={form.projectId}
              onChange={(e) =>
                setForm((f) => ({ ...f, projectId: e.target.value }))
              }
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              data-ocid="input-exp-project"
            >
              {DEMO_PROJECTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* R2: Manager approver selection */}
          <div className="space-y-1.5">
            <Label htmlFor="exp-approver" className="flex items-center gap-1.5">
              <UserCheck className="size-3.5 text-accent" />
              Manager Approver <span className="text-destructive">*</span>
            </Label>
            <select
              id="exp-approver"
              value={form.selectedManagerApproverId}
              onChange={(e) => handleApproverChange(e.target.value)}
              className={`w-full rounded-md border px-3 py-2 text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-ring ${!form.selectedManagerApproverId ? "border-amber-500/50" : "border-input"}`}
              data-ocid="select-exp-approver"
            >
              <option value="">Select who approves this expense…</option>
              {managerApprovers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.title}
                </option>
              ))}
            </select>
            {!form.selectedManagerApproverId && (
              <p className="text-xs text-amber-500">
                A manager approver is required.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exp-notes">Notes (optional)</Label>
            <Textarea
              id="exp-notes"
              placeholder="Additional context or receipts info..."
              rows={3}
              value={form.notes}
              onChange={(e) =>
                setForm((f) => ({ ...f, notes: e.target.value }))
              }
              data-ocid="input-exp-notes"
            />
          </div>
        </div>

        <DialogFooter className="shrink-0 pt-2">
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="btn-exp-cancel"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit}
            data-ocid="btn-exp-submit"
          >
            Submit Expense
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Expense Mobile Card ──────────────────────────────────────────────────────

function ExpenseMobileCard({
  expense,
  onClick,
  showEmployee,
  hasAttachment,
}: {
  expense: Expense;
  onClick: () => void;
  showEmployee?: boolean;
  hasAttachment?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left rounded-xl border border-border bg-card p-4 space-y-2.5 hover:bg-muted/20 active:bg-muted/40 transition-colors"
      data-ocid={`expense-card-${expense.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-semibold text-foreground truncate">
              {expense.description}
            </p>
            {hasAttachment && (
              <Paperclip className="size-3 text-accent shrink-0" />
            )}
          </div>
          {showEmployee && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {expense.employeeName}
            </p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-bold text-foreground currency">
            {fmt(expense.amount)}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {fmtDateShort(expense.createdAt)}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
          {expense.category}
        </span>
        <StatusBadge status={expense.status} />
        {expense.projectName && expense.projectId && (
          <span className="text-xs text-muted-foreground truncate max-w-[140px]">
            {expense.projectName}
          </span>
        )}
        <ChevronRight className="size-4 text-muted-foreground ml-auto" />
      </div>
    </button>
  );
}

// ── Expense row ───────────────────────────────────────────────────────────────

function ExpenseRow({
  expense,
  onClick,
  showEmployee,
  hasAttachment,
}: {
  expense: Expense;
  onClick: () => void;
  showEmployee?: boolean;
  hasAttachment?: boolean;
}) {
  return (
    <tr
      className="border-b border-border hover:bg-muted/40 transition-colors cursor-pointer"
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onClick();
      }}
      data-ocid={`expense-row-${expense.id}`}
    >
      {showEmployee && (
        <td className="px-4 py-3">
          <p className="text-sm font-medium text-foreground">
            {expense.employeeName}
          </p>
        </td>
      )}
      <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
        {fmtDateShort(expense.createdAt)}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          <p className="text-sm text-foreground truncate max-w-[180px]">
            {expense.description}
          </p>
          {hasAttachment && (
            <Paperclip className="size-3 text-accent shrink-0" />
          )}
        </div>
        {expense.projectName && expense.projectId && (
          <ProjectLink
            projectId={expense.projectId}
            projectName={expense.projectName}
            className="text-xs"
          />
        )}
        {expense.projectName && !expense.projectId && (
          <p className="text-xs text-muted-foreground">{expense.projectName}</p>
        )}
      </td>
      <td className="px-4 py-3">
        <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
          {expense.category}
        </span>
      </td>
      <td className="px-4 py-3 text-right font-semibold text-sm text-foreground currency">
        {fmt(expense.amount)}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex justify-end">
          <StatusBadge status={expense.status} />
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        <ChevronRight className="size-4 text-muted-foreground ml-auto" />
      </td>
    </tr>
  );
}

// ── Expense Table wrapper ─────────────────────────────────────────────────────

function ExpenseTable({
  expenses,
  isLoading,
  onSelect,
  showEmployee,
  emptyMessage,
  emptyIcon,
  attachments,
}: {
  expenses: Expense[];
  isLoading: boolean;
  onSelect: (exp: Expense) => void;
  showEmployee?: boolean;
  emptyMessage: string;
  emptyIcon: React.ReactNode;
  attachments: Record<string, string>;
}) {
  const isMobile = useIsMobile();

  if (isLoading) {
    return (
      <div className="space-y-3 p-4 md:p-6 animate-fade-in-up">
        {[1, 2, 3].map((i) => (
          <div key={i} className="shimmer skeleton-row rounded-lg" />
        ))}
      </div>
    );
  }
  if (expenses.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center py-12 text-center px-4"
        data-ocid="expenses-empty"
      >
        <div className="size-14 rounded-2xl bg-muted flex items-center justify-center mb-4 text-muted-foreground/40">
          {emptyIcon}
        </div>
        <p className="text-sm font-semibold text-foreground mb-1">
          No expenses yet
        </p>
        <p className="text-xs text-muted-foreground max-w-xs mb-4">
          {emptyMessage}
        </p>
      </div>
    );
  }

  // Mobile: card-based list
  if (isMobile) {
    return (
      <div className="p-3 space-y-2" data-ocid="expenses-mobile-list">
        {expenses.map((exp) => (
          <ExpenseMobileCard
            key={exp.id}
            expense={exp}
            onClick={() => onSelect(exp)}
            showEmployee={showEmployee}
            hasAttachment={!!attachments[exp.id]}
          />
        ))}
      </div>
    );
  }

  // Desktop: table
  return (
    <div className="overflow-x-auto">
      <table className="w-full" data-ocid="expenses-table">
        <thead>
          <tr className="border-b border-border">
            {showEmployee && (
              <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Employee
              </th>
            )}
            <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Date
            </th>
            <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Description / Project
            </th>
            <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Category
            </th>
            <th className="px-4 py-2.5 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Amount
            </th>
            <th className="px-4 py-2.5 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Status
            </th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {expenses.map((exp) => (
            <ExpenseRow
              key={exp.id}
              expense={exp}
              onClick={() => onSelect(exp)}
              showEmployee={showEmployee}
              hasAttachment={!!attachments[exp.id]}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  icon,
  isLoading,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  isLoading: boolean;
}) {
  return (
    <Card data-ocid={`exp-stat-${label.toLowerCase().replace(/\s/g, "-")}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              {label}
            </p>
            {isLoading ? (
              <div className="shimmer h-6 w-20 mt-1 rounded" />
            ) : (
              <p className="text-xl kpi-value text-foreground mt-0.5">
                {value}
              </p>
            )}
            <p className="text-xs text-muted-foreground">{sub}</p>
          </div>
          <div className="p-2 rounded-lg bg-muted">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

type Tab = "my-expenses" | "approval-queue" | "finance-recording";

export default function ExpensesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { archiveRecord, archivedIds } = useArchive();
  const { logAction } = useAudit();
  const role = (user?.role ?? "staff") as string;
  const store = useExpensesStore();
  const backendService = useBackendService();
  const isLoading = false; // data comes from localStorage synchronously

  const [activeTab, setActiveTab] = useState<Tab>("my-expenses");
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [archivedLocalIds, setArchivedLocalIds] = useState<Set<string>>(
    new Set(),
  );
  const [attachments, setAttachments] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");

  const excludedIds = archivedIds("expense");
  const allExpenses = store.data.filter(
    (e) => !archivedLocalIds.has(e.id) && !excludedIds.has(e.id),
  );

  const resolvedSelected = selectedExpense
    ? (allExpenses.find((e) => e.id === selectedExpense.id) ?? selectedExpense)
    : null;

  // For "my expenses" tab — scoped to current user
  const myOwnExpenses = allExpenses.filter((e) => e.employeeId === user?.id);
  function matchesSearch(e: Expense) {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      e.description.toLowerCase().includes(q) ||
      e.category.toLowerCase().includes(q) ||
      e.employeeName.toLowerCase().includes(q) ||
      String(e.amount).includes(q) ||
      (e.projectName?.toLowerCase().includes(q) ?? false)
    );
  }

  // R8: Approval queue — only show expenses routed to this manager (or unrouted for admin)
  const approvalQueue = allExpenses.filter((e) => {
    if (e.status !== "Submitted") return false;
    if (role === "admin") return true;
    if (role === "project_manager") {
      return (
        !e.selectedManagerApproverId || e.selectedManagerApproverId === user?.id
      );
    }
    return false;
  });

  // R8: Finance queue — only show expenses routed to this finance user (or unrouted)
  const financeQueue = allExpenses.filter((e) => {
    if (e.status !== "ManagerApproved") return false;
    if (role === "admin") return true;
    if (role === "finance") {
      return (
        !e.selectedFinanceApproverId || e.selectedFinanceApproverId === user?.id
      );
    }
    return false;
  });

  const nowMs = Date.now();
  const monthStart = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1,
  ).getTime();
  const thisMonthExpenses = allExpenses.filter(
    (e) =>
      e.submittedAt && Number(e.submittedAt / BigInt(1_000_000)) >= monthStart,
  );
  const totalSubmitted = approvalQueue.length;
  const totalApprovedMonth = thisMonthExpenses.filter(
    (e) => e.status === "ManagerApproved" || e.status === "FinanceRecorded",
  ).length;
  const totalRecordedMonth = thisMonthExpenses.filter(
    (e) => e.status === "FinanceRecorded",
  ).length;
  const totalAmountMonth = thisMonthExpenses.reduce((s, e) => s + e.amount, 0);

  async function handleNewExpense(
    data: Omit<
      Expense,
      "id" | "firmId" | "createdAt" | "submittedAt" | "status"
    >,
  ) {
    const ts = BigInt(nowMs) * BigInt(1_000_000);
    const id = `exp-${Date.now()}`;
    try {
      // BACKEND-FIRST: await canister write before updating local state
      await backendService.createExpense({
        id,
        firmId: "firm-1",
        employeeId: data.employeeId,
        employeeName: data.employeeName,
        amount: data.amount,
        category: data.category as unknown as BackendExpenseCategory,
        description: data.description,
        projectId: data.projectId,
      });
    } catch (err) {
      console.warn("[backend] createExpense failed:", err);
      toast.error("Could not save expense. Please try again.");
      return;
    }
    const newExp: Expense = {
      ...data,
      id,
      firmId: "firm-1",
      createdAt: ts,
      submittedAt: ts,
      status: "Submitted",
    };
    store.addItem(newExp);
    DEMO_APPROVAL_STEPS.push({
      id: `step-${newExp.id}`,
      expenseId: newExp.id,
      stepType: "submission",
      status: "approved",
      approverName: data.employeeName,
      timestamp: ts,
    });
    if (user) {
      const actor = { id: user.id, name: user.name, role: user.role };
      logAction(
        "expense",
        newExp.id,
        newExp.description,
        "submitted",
        actor,
        "firm-1",
      );
    }
    toast.success(
      `Expense submitted to ${data.selectedManagerApproverName ?? "manager"}.`,
    );
  }

  async function handleSubmitDraft(id: string) {
    const ts = BigInt(Date.now()) * BigInt(1_000_000);
    try {
      // Persist to backend first — await before updating local state
      await backendService.submitExpense(
        id,
        user?.email ?? "user@firm.com",
        user?.name ?? "User",
        "manager@firm.com",
        "Manager",
      );
      store.updateItem(id, { status: "Submitted" });
      DEMO_APPROVAL_STEPS.push({
        id: `step-sub-${id}`,
        expenseId: id,
        stepType: "submission",
        status: "approved",
        approverName: user?.name,
        timestamp: ts,
      });
      queryClient.invalidateQueries({ queryKey: ["approvalSteps", id] });
      if (user) {
        const actor = { id: user.id, name: user.name, role: user.role };
        logAction("expense", id, id, "submitted", actor, "firm-1");
      }
      toast.success("Expense submitted for approval.");
    } catch (err) {
      console.warn("[backend] submitExpense failed:", err);
      toast.error("Could not submit expense. Please try again.");
    }
  }

  function handleArchiveDraft(id: string, reason?: string) {
    setArchivedLocalIds((prev) => new Set([...prev, id]));
    const exp = store.data.find((e) => e.id === id);
    if (exp && user) {
      const actor = { id: user.id, name: user.name, role: user.role };
      archiveRecord(
        "expense",
        id,
        exp.description,
        exp as unknown as Record<string, unknown>,
        actor,
        user.firmId,
        reason,
      );
      logAction(
        "expense",
        id,
        exp.description,
        "archived",
        actor,
        user.firmId,
        reason,
      );
    }
    store.removeItem(id);
    toast.success("Expense archived.");
  }

  function handleAttachFile(id: string, fileName: string) {
    setAttachments((prev) => ({ ...prev, [id]: fileName }));
  }

  async function handleApprove(
    id: string,
    notes: string,
    financeApproverId?: string,
    financeApproverName?: string,
  ) {
    if (!user) return;
    const exp = allExpenses.find((e) => e.id === id);
    const actor = { id: user.id, name: user.name, role: user.role };
    try {
      // Await backend confirmation before updating local state
      await backendService.approveExpense(
        id,
        user.id,
        user.name,
        notes || null,
        exp?.employeeId ? `${exp.employeeId}@firm.com` : "employee@firm.com",
        exp?.employeeName ?? "Employee",
      );
      const patch: Partial<Expense> = { status: "ManagerApproved" };
      if (financeApproverId) {
        patch.selectedFinanceApproverId = financeApproverId;
        patch.selectedFinanceApproverName = financeApproverName;
      }
      store.updateItem(id, patch);
      DEMO_APPROVAL_STEPS.push({
        id: `step-mgr-${id}`,
        expenseId: id,
        stepType: "manager_review",
        status: "approved",
        approver: user.id,
        approverName: user.name,
        notes: notes || undefined,
        timestamp: BigInt(Date.now()) * BigInt(1_000_000),
      });
      queryClient.invalidateQueries({ queryKey: ["approvalSteps", id] });
      logAction(
        "expense",
        id,
        exp?.description ?? id,
        "approved",
        actor,
        "firm-1",
        notes || undefined,
      );
      toast.success("Expense approved.");
      setSelectedExpense(null);
    } catch (err) {
      console.warn("[backend] approveExpense failed:", err);
      toast.error("Could not approve expense. Please try again.");
    }
  }

  function handleReject(id: string, notes: string) {
    store.updateItem(id, { status: "ManagerRejected" });
    DEMO_APPROVAL_STEPS.push({
      id: `step-rej-${id}`,
      expenseId: id,
      stepType: "manager_review",
      status: "rejected",
      approver: user?.id,
      approverName: user?.name,
      notes: notes || undefined,
      timestamp: BigInt(Date.now()) * BigInt(1_000_000),
    });
    queryClient.invalidateQueries({ queryKey: ["approvalSteps", id] });
    if (user) {
      const exp = allExpenses.find((e) => e.id === id);
      const actor = { id: user.id, name: user.name, role: user.role };
      logAction(
        "expense",
        id,
        exp?.description ?? id,
        "rejected",
        actor,
        "firm-1",
        notes || undefined,
      );
      // Persist rejection to backend
      backendService
        .rejectExpense(
          id,
          user.id,
          user.name,
          notes || null,
          exp?.employeeId ? `${exp.employeeId}@firm.com` : "employee@firm.com",
          exp?.employeeName ?? "Employee",
        )
        .catch((err) => console.warn("[backend] rejectExpense failed:", err));
    }
    toast.error("Expense rejected.");
    setSelectedExpense(null);
  }

  function handleRecord(id: string, notes: string) {
    const exp = allExpenses.find((e) => e.id === id);
    if (exp?.projectId) {
      PROJECT_EXPENSE_SPEND[exp.projectId] =
        (PROJECT_EXPENSE_SPEND[exp.projectId] ?? 0) + exp.amount;
    }
    store.updateItem(id, { status: "FinanceRecorded" });
    queryClient.invalidateQueries({ queryKey: ["firmFinancials"] });
    queryClient.invalidateQueries({ queryKey: ["projects"] });
    queryClient.invalidateQueries({ queryKey: ["analytics"] });
    DEMO_APPROVAL_STEPS.push({
      id: `step-fin-${id}`,
      expenseId: id,
      stepType: "finance_recording",
      status: "recorded",
      approver: user?.id,
      approverName: user?.name,
      notes: notes || undefined,
      timestamp: BigInt(Date.now()) * BigInt(1_000_000),
    });
    queryClient.invalidateQueries({ queryKey: ["approvalSteps", id] });
    if (user) {
      const actor = { id: user.id, name: user.name, role: user.role };
      logAction(
        "expense",
        id,
        exp?.description ?? id,
        "approved",
        actor,
        "firm-1",
        notes ? `Finance recorded: ${notes}` : "Recorded in GL",
      );
    }
    setSelectedExpense(null);
    toast.success("Expense recorded in GL.");
  }

  const tabs: { id: Tab; label: string; count?: number; roles: string[] }[] = [
    {
      id: "my-expenses",
      label: "My Expenses",
      roles: [
        "admin",
        "project_manager",
        "finance",
        "staff",
        "principal",
        "hr",
      ],
    },
    {
      id: "approval-queue",
      label: "Approval Queue",
      count: approvalQueue.length,
      roles: ["admin", "project_manager", "principal"],
    },
    {
      id: "finance-recording",
      label: "Finance Recording",
      count: financeQueue.length,
      roles: ["admin", "finance"],
    },
  ];
  const visibleTabs = tabs.filter((t) => t.roles.includes(role));

  return (
    <AppLayout>
      <ErrorBoundary>
        <SubmitExpenseModal
          open={submitOpen}
          onClose={() => setSubmitOpen(false)}
          onSubmit={handleNewExpense}
          employeeId={user?.id ?? "user-3"}
          employeeName={user?.name ?? "You"}
        />
        <DetailModal
          expense={resolvedSelected}
          role={role}
          userId={user?.id ?? ""}
          onClose={() => setSelectedExpense(null)}
          onApprove={handleApprove}
          onReject={handleReject}
          onRecord={handleRecord}
          onSubmitDraft={handleSubmitDraft}
          onArchiveDraft={handleArchiveDraft}
          onAttachFile={handleAttachFile}
          attachments={attachments}
        />

        <div className="flex-1 overflow-y-auto">
          <div className="border-b border-border bg-card px-4 md:px-8 py-4 md:py-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-lg md:text-xl font-display font-semibold text-foreground">
                  Expenses
                </h1>
                <p className="text-xs md:text-sm text-muted-foreground mt-0.5 hidden sm:block">
                  Submit, review, and record expense reimbursements
                </p>
              </div>
              <Button
                onClick={() => setSubmitOpen(true)}
                data-ocid="btn-new-expense"
                className="shrink-0"
              >
                <Plus className="size-4 mr-2" />
                <span className="hidden sm:inline">Submit </span>Expense
              </Button>
            </div>
          </div>

          <div className="px-4 md:px-8 py-4 md:py-6 space-y-4 md:space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
              <StatCard
                label="Pending Review"
                value={String(totalSubmitted)}
                sub="awaiting manager"
                icon={<AlertTriangle className="size-4 text-amber-500" />}
                isLoading={isLoading}
              />
              <StatCard
                label="Approved This Month"
                value={String(totalApprovedMonth)}
                sub="manager approved"
                icon={<BadgeCheck className="size-4 text-blue-400" />}
                isLoading={isLoading}
              />
              <StatCard
                label="Recorded This Month"
                value={String(totalRecordedMonth)}
                sub="finance recorded"
                icon={<CheckCircle2 className="size-4 text-emerald-400" />}
                isLoading={isLoading}
              />
              {(role === "admin" ||
                role === "principal" ||
                role === "finance" ||
                role === "project_manager") && (
                <StatCard
                  label="Total Amount"
                  value={fmt(totalAmountMonth)}
                  sub="submitted this month"
                  icon={<CircleDollarSign className="size-4 text-accent" />}
                  isLoading={isLoading}
                />
              )}
            </div>

            <div className="flex items-center gap-1 border-b border-border overflow-x-auto">
              {visibleTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  data-ocid={`tab-${tab.id}`}
                  className={`px-3 md:px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? "border-accent text-accent"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                  {tab.count !== undefined && tab.count > 0 && (
                    <span
                      className={`text-xs rounded-full px-1.5 py-0.5 font-semibold ${activeTab === tab.id ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {activeTab === "my-expenses" && (
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 flex-1">
                      <Receipt className="size-4 text-muted-foreground" /> My
                      Expenses
                    </CardTitle>
                    <div className="relative sm:w-64">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                      <Input
                        placeholder="Search expenses…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-8 h-8 text-xs"
                        data-ocid="input-expense-search"
                      />
                      {search && (
                        <button
                          type="button"
                          onClick={() => setSearch("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                          aria-label="Clear search"
                        >
                          <X className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <ExpenseTable
                    expenses={myOwnExpenses.filter(matchesSearch)}
                    isLoading={isLoading}
                    onSelect={setSelectedExpense}
                    showEmployee={false}
                    emptyMessage={
                      search
                        ? "No expenses match your search."
                        : "No expenses yet. Submit your first expense to get started."
                    }
                    emptyIcon={<Receipt className="size-10" />}
                    attachments={attachments}
                  />
                </CardContent>
              </Card>
            )}

            {activeTab === "approval-queue" &&
              (role === "admin" || role === "project_manager") && (
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2 flex-1">
                        <Clock className="size-4 text-amber-500" />
                        Approval Queue
                        {approvalQueue.length > 0 && (
                          <span className="text-xs bg-amber-500/10 text-amber-500 border border-amber-500/20 rounded-full px-2 py-0.5 font-medium">
                            {approvalQueue.length} pending
                          </span>
                        )}
                      </CardTitle>
                      <div className="relative sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        <Input
                          placeholder="Search expenses…"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          className="pl-8 h-8 text-xs"
                          data-ocid="input-expense-search-queue"
                        />
                        {search && (
                          <button
                            type="button"
                            onClick={() => setSearch("")}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            aria-label="Clear search"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <ExpenseTable
                      expenses={approvalQueue.filter(matchesSearch)}
                      isLoading={isLoading}
                      onSelect={setSelectedExpense}
                      showEmployee={true}
                      emptyMessage={
                        search
                          ? "No expenses match your search."
                          : "No expenses awaiting your approval."
                      }
                      emptyIcon={<CheckCircle2 className="size-10" />}
                      attachments={attachments}
                    />
                  </CardContent>
                </Card>
              )}

            {activeTab === "finance-recording" &&
              (role === "admin" || role === "finance") && (
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2 flex-1">
                        <BadgeCheck className="size-4 text-blue-400" />
                        Finance Recording
                        {financeQueue.length > 0 && (
                          <span className="text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-full px-2 py-0.5 font-medium">
                            {financeQueue.length} ready
                          </span>
                        )}
                      </CardTitle>
                      <div className="relative sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                        <Input
                          placeholder="Search expenses…"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          className="pl-8 h-8 text-xs"
                          data-ocid="input-expense-search-finance"
                        />
                        {search && (
                          <button
                            type="button"
                            onClick={() => setSearch("")}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            aria-label="Clear search"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <ExpenseTable
                      expenses={financeQueue.filter(matchesSearch)}
                      isLoading={isLoading}
                      onSelect={setSelectedExpense}
                      showEmployee={true}
                      emptyMessage={
                        search
                          ? "No expenses match your search."
                          : "No manager-approved expenses awaiting finance recording."
                      }
                      emptyIcon={<BadgeCheck className="size-10" />}
                      attachments={attachments}
                    />
                  </CardContent>
                </Card>
              )}
          </div>
        </div>
      </ErrorBoundary>
    </AppLayout>
  );
}
