import { ArchiveDialog } from "@/components/ArchiveDialog";
import ProjectLink from "@/components/ProjectLink";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useArchive } from "@/contexts/ArchiveContext";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import { useProjects } from "@/hooks/useBackend";
import { useRoleGuard } from "@/hooks/useRoleGuard";
import AppLayout from "@/layouts/AppLayout";
import {
  AlertCircle,
  Ban,
  Bell,
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  Eye,
  FileText,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

type InvoiceStatus = "Draft" | "Sent" | "Viewed" | "Paid" | "Overdue" | "Void";

interface LineItem {
  id: string;
  description: string;
  qty: number;
  rate: number;
}

interface Invoice {
  id: string;
  number: string;
  client: string;
  project: string;
  projectId: string;
  amount: number;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  notes: string;
  lineItems: LineItem[];
}

function lineTotal(items: LineItem[]) {
  return items.reduce((s, i) => s + i.qty * i.rate, 0);
}

const INITIAL_INVOICES: Invoice[] = [
  {
    id: "inv-1",
    number: "INV-2026-041",
    client: "City of Westlake",
    project: "Civic Center Renovation",
    projectId: "proj-1",
    amount: 48500,
    status: "Sent",
    issueDate: "2026-04-01",
    dueDate: "2026-04-30",
    notes: "Net 30. Please remit to billing@meridianae.com.",
    lineItems: [
      {
        id: "li-1a",
        description: "Design Development — April 2026",
        qty: 180,
        rate: 195,
      },
      {
        id: "li-1b",
        description: "Principal Review & Sign-off",
        qty: 20,
        rate: 285,
      },
    ],
  },
  {
    id: "inv-2",
    number: "INV-2026-040",
    client: "Portside Development LLC",
    project: "Harbor District Mixed-Use",
    projectId: "proj-2",
    amount: 112000,
    status: "Paid",
    issueDate: "2026-03-15",
    dueDate: "2026-04-14",
    notes: "Phase 3 billing per contract schedule.",
    lineItems: [
      {
        id: "li-2a",
        description: "Construction Documents — Phase 3",
        qty: 400,
        rate: 195,
      },
      {
        id: "li-2b",
        description: "Engineering Coordination",
        qty: 80,
        rate: 285,
      },
    ],
  },
  {
    id: "inv-3",
    number: "INV-2026-039",
    client: "Apex Technologies Inc.",
    project: "Ridgeline Corporate Campus",
    projectId: "proj-3",
    amount: 87500,
    status: "Overdue",
    issueDate: "2026-03-01",
    dueDate: "2026-03-31",
    notes: "OVERDUE — second notice. Please contact billing.",
    lineItems: [
      {
        id: "li-3a",
        description: "Schematic Design — Campus Phase 1",
        qty: 350,
        rate: 185,
      },
      { id: "li-3b", description: "Site Analysis", qty: 40, rate: 285 },
    ],
  },
  {
    id: "inv-4",
    number: "INV-2026-042",
    client: "Westlake Unified School District",
    project: "Sunset Elementary School",
    projectId: "proj-4",
    amount: 22000,
    status: "Draft",
    issueDate: "2026-04-10",
    dueDate: "2026-05-10",
    notes: "",
    lineItems: [
      {
        id: "li-4a",
        description: "Programming & Pre-Design",
        qty: 80,
        rate: 165,
      },
      { id: "li-4b", description: "Schematic Design", qty: 40, rate: 195 },
    ],
  },
  {
    id: "inv-5",
    number: "INV-2026-038",
    client: "Meridian Properties Group",
    project: "Meridian Tower Feasibility",
    projectId: "proj-5",
    amount: 72300,
    status: "Paid",
    issueDate: "2026-02-28",
    dueDate: "2026-03-28",
    notes: "Final invoice — project complete.",
    lineItems: [
      {
        id: "li-5a",
        description: "Feasibility Study Final Report",
        qty: 240,
        rate: 195,
      },
      {
        id: "li-5b",
        description: "Presentation to Ownership Group",
        qty: 24,
        rate: 285,
      },
      { id: "li-5c", description: "Zoning Analysis", qty: 30, rate: 165 },
    ],
  },
  {
    id: "inv-6",
    number: "INV-2026-043",
    client: "City of Westlake",
    project: "Civic Center Renovation",
    projectId: "proj-1",
    amount: 15750,
    status: "Draft",
    issueDate: "2026-04-12",
    dueDate: "2026-05-12",
    notes: "",
    lineItems: [
      {
        id: "li-6a",
        description: "Structural Coordination — April",
        qty: 60,
        rate: 165,
      },
      { id: "li-6b", description: "Permit Submittal Prep", qty: 30, rate: 195 },
    ],
  },
  {
    id: "inv-7",
    number: "INV-2026-037",
    client: "Portside Development LLC",
    project: "Harbor District Mixed-Use",
    projectId: "proj-2",
    amount: 38200,
    status: "Viewed",
    issueDate: "2026-03-20",
    dueDate: "2026-04-19",
    notes: "Phase 2 balance.",
    lineItems: [
      {
        id: "li-7a",
        description: "Schematic Design — Phase 2",
        qty: 200,
        rate: 165,
      },
      { id: "li-7b", description: "Client Meetings", qty: 16, rate: 285 },
    ],
  },
  {
    id: "inv-8",
    number: "INV-2026-036",
    client: "Apex Technologies Inc.",
    project: "Ridgeline Corporate Campus",
    projectId: "proj-3",
    amount: 61400,
    status: "Sent",
    issueDate: "2026-03-10",
    dueDate: "2026-04-09",
    notes: "Net 30 terms.",
    lineItems: [
      {
        id: "li-8a",
        description: "Design Development — Q1 2026",
        qty: 280,
        rate: 165,
      },
      {
        id: "li-8b",
        description: "Consultant Coordination",
        qty: 60,
        rate: 185,
      },
    ],
  },
];

const STATUS_CONFIG: Record<
  InvoiceStatus,
  { label: string; className: string; icon: React.ElementType }
> = {
  Draft: {
    label: "Draft",
    className: "bg-muted text-muted-foreground border-border",
    icon: FileText,
  },
  Sent: {
    label: "Sent",
    className: "bg-primary/10 text-primary border-primary/20",
    icon: Send,
  },
  Viewed: {
    label: "Viewed",
    className: "bg-accent/10 text-accent border-accent/20",
    icon: Eye,
  },
  Paid: {
    label: "Paid",
    className: "bg-success/10 text-success border-success/20",
    icon: CheckCircle2,
  },
  Overdue: {
    label: "Overdue",
    className: "bg-destructive/10 text-destructive border-destructive/20",
    icon: AlertCircle,
  },
  Void: {
    label: "Void",
    className:
      "bg-muted/60 text-muted-foreground/60 border-border line-through",
    icon: Ban,
  },
};

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function newLineItem(): LineItem {
  return { id: `li-new-${Date.now()}`, description: "", qty: 1, rate: 0 };
}

interface InvoiceModalProps {
  open: boolean;
  onClose: () => void;
  invoice?: Invoice | null;
  onSave: (inv: Invoice, send: boolean) => void;
}

function InvoiceModal({ open, onClose, invoice, onSave }: InvoiceModalProps) {
  const { data: projects = [] } = useProjects();
  const isNew = !invoice;
  const [projectId, setProjectId] = useState(invoice?.projectId ?? "");
  const [issueDate, setIssueDate] = useState(
    invoice?.issueDate ?? new Date().toISOString().slice(0, 10),
  );
  const [dueDate, setDueDate] = useState(invoice?.dueDate ?? "");
  const [notes, setNotes] = useState(invoice?.notes ?? "");
  const [items, setItems] = useState<LineItem[]>(
    invoice?.lineItems ?? [newLineItem()],
  );
  const [preview, setPreview] = useState(false);

  const selectedProject = projects.find((p) => p.id === projectId);
  const total = lineTotal(items);

  function updateItem(
    id: string,
    field: keyof LineItem,
    value: string | number,
  ) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, [field]: value } : i)),
    );
  }

  function handleSave(send: boolean) {
    if (!projectId || !issueDate || !dueDate) {
      toast.error("Please fill in project, issue date, and due date.");
      return;
    }
    const nextNum = `INV-2026-${String(Date.now()).slice(-3)}`;
    const inv: Invoice = {
      id: invoice?.id ?? `inv-${Date.now()}`,
      number: invoice?.number ?? nextNum,
      client: selectedProject?.clientName ?? "",
      project: selectedProject?.name ?? "",
      projectId,
      amount: total,
      status: send ? "Sent" : "Draft",
      issueDate,
      dueDate,
      notes,
      lineItems: items.filter((i) => i.description.trim()),
    };
    onSave(inv, send);
    onClose();
  }

  if (preview && selectedProject) {
    return (
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="max-w-2xl bg-card border-border w-[95vw]">
          <DialogHeader>
            <DialogTitle className="font-display">Invoice Preview</DialogTitle>
          </DialogHeader>
          <div className="bg-muted/30 rounded-lg p-4 md:p-6 text-sm space-y-4 font-mono overflow-x-auto">
            <div className="flex justify-between flex-wrap gap-3">
              <div>
                <p className="font-bold text-base text-foreground">Your Firm</p>
                <p className="text-muted-foreground text-xs">
                  Professional Services
                </p>
              </div>
              <div className="text-right">
                <p className="font-bold text-foreground">
                  {invoice?.number ?? "DRAFT"}
                </p>
                <p className="text-muted-foreground text-xs">
                  Issue: {issueDate} | Due: {dueDate}
                </p>
              </div>
            </div>
            <div className="border-t border-border pt-3">
              <p className="font-semibold text-foreground">
                Bill To: {selectedProject.clientName}
              </p>
              <p className="text-muted-foreground text-xs">
                Project: {selectedProject.name}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[320px]">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left pb-2">Description</th>
                    <th className="text-right pb-2">Qty</th>
                    <th className="text-right pb-2">Rate</th>
                    <th className="text-right pb-2">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items
                    .filter((i) => i.description.trim())
                    .map((i) => (
                      <tr key={i.id} className="border-b border-border/50">
                        <td className="py-1.5 text-foreground">
                          {i.description}
                        </td>
                        <td className="text-right py-1.5">{i.qty}</td>
                        <td className="text-right py-1.5">{fmt(i.rate)}/hr</td>
                        <td className="text-right py-1.5 font-semibold text-foreground">
                          {fmt(i.qty * i.rate)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end pt-2">
              <p className="text-base font-bold text-foreground">
                Total: {fmt(total)}
              </p>
            </div>
            {notes && (
              <p className="text-muted-foreground text-xs border-t border-border pt-2">
                {notes}
              </p>
            )}
          </div>
          <div className="flex flex-col md:flex-row justify-between gap-2">
            <Button variant="outline" onClick={() => setPreview(false)}>
              ← Back to Edit
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => handleSave(false)}>
                Save Draft
              </Button>
              <Button onClick={() => handleSave(true)}>
                <Send className="size-4 mr-2" />
                Send Invoice
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl bg-card border-border max-h-[90vh] overflow-y-auto w-[95vw]">
        <DialogHeader>
          <DialogTitle className="font-display">
            {isNew ? "New Invoice" : `Edit ${invoice?.number}`}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {/* Project + Client — 1 col on mobile, 2 col on desktop */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Project *</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger data-ocid="select-invoice-project">
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedProject && (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Client</Label>
                <Input
                  value={selectedProject.clientName}
                  readOnly
                  className="bg-muted/30 text-sm"
                />
              </div>
            )}
          </div>
          {/* Dates — 1 col on mobile, 2 col on desktop */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Issue Date *
              </Label>
              <Input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                data-ocid="input-invoice-issue-date"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Due Date *
              </Label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                data-ocid="input-invoice-due-date"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="text-xs text-muted-foreground">
                Line Items
              </Label>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setItems((p) => [...p, newLineItem()])}
              >
                <Plus className="size-3.5 mr-1" />
                Add Row
              </Button>
            </div>
            <div className="space-y-2">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-[1fr_80px_90px_80px_32px] gap-2 items-center"
                >
                  <Input
                    placeholder="Description"
                    value={item.description}
                    onChange={(e) =>
                      updateItem(item.id, "description", e.target.value)
                    }
                    className="text-sm"
                  />
                  <Input
                    type="number"
                    placeholder="Qty"
                    value={item.qty}
                    onChange={(e) =>
                      updateItem(
                        item.id,
                        "qty",
                        Number.parseFloat(e.target.value) || 0,
                      )
                    }
                    className="text-sm text-right"
                  />
                  <Input
                    type="number"
                    placeholder="Rate"
                    value={item.rate}
                    onChange={(e) =>
                      updateItem(
                        item.id,
                        "rate",
                        Number.parseFloat(e.target.value) || 0,
                      )
                    }
                    className="text-sm text-right"
                  />
                  <p className="text-sm text-right font-semibold text-foreground">
                    {fmt(item.qty * item.rate)}
                  </p>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      setItems((p) => p.filter((i) => i.id !== item.id))
                    }
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex justify-end mt-3 pt-3 border-t border-border">
              <p className="text-base font-bold text-foreground">
                Total: {fmt(total)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">
              Notes / Terms
            </Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Payment terms, special instructions..."
              rows={2}
              className="text-sm"
              data-ocid="textarea-invoice-notes"
            />
          </div>
          <div className="flex flex-col md:flex-row justify-between gap-2 pt-2">
            <Button
              variant="outline"
              className="w-full md:w-auto"
              onClick={() => setPreview(true)}
            >
              <Eye className="size-4 mr-2" />
              Preview
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 md:flex-none"
                onClick={() => handleSave(false)}
                data-ocid="btn-save-draft"
              >
                Save Draft
              </Button>
              <Button
                className="flex-1 md:flex-none"
                onClick={() => handleSave(true)}
                data-ocid="btn-send-invoice"
              >
                <Send className="size-4 mr-2" />
                Send Invoice
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Mobile Invoice Card ───────────────────────────────────────────────────────
function InvoiceCard({
  inv,
  onEdit,
  onSend,
  onMarkPaid,
  onRemind,
  onVoid,
  onArchive,
  onDownload,
  remindDisabled,
  remindSecsLeft,
}: {
  inv: Invoice;
  onEdit: () => void;
  onSend: () => void;
  onMarkPaid: () => void;
  onRemind: () => void;
  onVoid: () => void;
  onArchive: () => void;
  onDownload: () => void;
  remindDisabled: boolean;
  remindSecsLeft: number;
}) {
  const cfg = STATUS_CONFIG[inv.status];
  const isVoid = inv.status === "Void";
  return (
    <div
      className={`p-4 border border-border rounded-xl bg-card space-y-3 ${inv.status === "Overdue" ? "border-destructive/30 bg-destructive/5" : ""} ${isVoid ? "opacity-50" : ""}`}
      data-ocid={`invoice-card-${inv.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-primary font-medium">
            {inv.number}
          </p>
          <p className="text-sm font-semibold text-foreground mt-0.5 truncate">
            {inv.client}
          </p>
          <ProjectLink
            projectId={inv.projectId}
            projectName={inv.project}
            className="text-xs text-muted-foreground"
          />
        </div>
        <Badge className={`text-xs border shrink-0 ${cfg.className}`}>
          <cfg.icon className="size-3 mr-1" />
          {cfg.label}
        </Badge>
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Due:{" "}
          <span
            className={
              inv.status === "Overdue"
                ? "text-destructive font-semibold"
                : "text-foreground"
            }
          >
            {inv.dueDate}
          </span>
        </span>
        <span className="text-base currency text-foreground">
          {fmt(inv.amount)}
        </span>
      </div>
      {!isVoid && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border">
          {inv.status === "Draft" && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex-1"
                onClick={onEdit}
              >
                Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex-1 text-primary border-primary/30"
                onClick={onSend}
              >
                <Send className="size-3 mr-1" />
                Send
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-amber-500"
                onClick={onArchive}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          )}
          {(inv.status === "Sent" || inv.status === "Viewed") && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex-1 text-success border-success/30"
                onClick={onMarkPaid}
              >
                <CheckCircle2 className="size-3 mr-1" />
                Mark Paid
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex-1"
                disabled={remindDisabled}
                onClick={onRemind}
              >
                <Bell className="size-3 mr-1" />
                {remindDisabled ? `${remindSecsLeft}s` : "Remind"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-muted-foreground hover:text-destructive"
                onClick={onVoid}
              >
                <Ban className="size-3 mr-1" />
                Void
              </Button>
            </>
          )}
          {inv.status === "Overdue" && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex-1 text-success border-success/30"
                onClick={onMarkPaid}
              >
                <CheckCircle2 className="size-3 mr-1" />
                Mark Paid
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs flex-1 text-destructive border-destructive/30"
                disabled={remindDisabled}
                onClick={onRemind}
              >
                <Bell className="size-3 mr-1" />
                {remindDisabled ? `${remindSecsLeft}s` : "Remind"}
              </Button>
            </>
          )}
          {inv.status === "Paid" && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs flex-1"
              onClick={onDownload}
            >
              <Download className="size-3 mr-1" />
              Download PDF
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export default function BillingPage() {
  const { user } = useAuth();
  const { canViewInvoices } = useRoleGuard();
  const hasAccess = canViewInvoices();
  const { archiveRecord, archivedIds } = useArchive();
  const { logAction } = useAudit();
  const [invoices, setInvoices] = useState<Invoice[]>(INITIAL_INVOICES);
  const [showModal, setShowModal] = useState(false);
  const [editInvoice, setEditInvoice] = useState<Invoice | null>(null);
  const [filterStatus, setFilterStatus] = useState<InvoiceStatus | "All">(
    "All",
  );
  const [filterProject, setFilterProject] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Invoice | null>(null);
  const [remindCooldown, setRemindCooldown] = useState<Record<string, number>>(
    {},
  );
  const [, setTick] = useState(0);
  const [isPageLoading, setIsPageLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setIsPageLoading(false), 600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const { data: projects = [] } = useProjects();

  const excludedIds = archivedIds("invoice");
  const activeInvoices = invoices.filter((inv) => !excludedIds.has(inv.id));

  const totalInvoiced = activeInvoices
    .filter((i) => i.status !== "Void")
    .reduce((s, i) => s + i.amount, 0);
  const totalPaid = activeInvoices
    .filter((i) => i.status === "Paid")
    .reduce((s, i) => s + i.amount, 0);
  const outstanding = activeInvoices
    .filter((i) => i.status !== "Paid" && i.status !== "Void")
    .reduce((s, i) => s + i.amount, 0);
  const overdue = activeInvoices
    .filter((i) => i.status === "Overdue")
    .reduce((s, i) => s + i.amount, 0);

  const filtered = activeInvoices.filter((inv) => {
    if (filterStatus !== "All" && inv.status !== filterStatus) return false;
    if (filterProject !== "All" && inv.projectId !== filterProject)
      return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        inv.number.toLowerCase().includes(q) ||
        inv.client.toLowerCase().includes(q) ||
        inv.project.toLowerCase().includes(q) ||
        String(inv.amount).includes(q) ||
        inv.status.toLowerCase().includes(q);
      if (!matchSearch) return false;
    }
    return true;
  });

  function handleSaveInvoice(inv: Invoice, _send: boolean) {
    setInvoices((prev) => {
      const idx = prev.findIndex((i) => i.id === inv.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = inv;
        return next;
      }
      return [inv, ...prev];
    });
    toast.success(
      inv.status === "Sent"
        ? `${inv.number} sent to ${inv.client}`
        : `${inv.number} saved as draft`,
    );
  }

  function updateStatus(id: string, status: InvoiceStatus) {
    setInvoices((prev) =>
      prev.map((i) => (i.id === id ? { ...i, status } : i)),
    );
    const inv = invoices.find((i) => i.id === id);
    const msgMap: Partial<Record<InvoiceStatus, string>> = {
      Paid: `${inv?.number ?? "Invoice"} marked as paid.`,
      Sent: `${inv?.number ?? "Invoice"} sent to ${inv?.client}.`,
      Draft: `${inv?.number ?? "Invoice"} reverted to draft.`,
      Void: `${inv?.number ?? "Invoice"} voided.`,
    };
    toast.success(msgMap[status] ?? `Status updated to ${status}`);
  }

  function archiveInvoice(inv: Invoice, reason?: string) {
    if (!user) return;
    const actor = { id: user.id, name: user.name, role: user.role };
    archiveRecord(
      "invoice",
      inv.id,
      `${inv.number} — ${inv.client}`,
      inv as unknown as Record<string, unknown>,
      actor,
      user.firmId,
      reason,
    );
    logAction(
      "invoice",
      inv.id,
      `${inv.number} — ${inv.client}`,
      "archived",
      actor,
      user.firmId,
      reason,
    );
    toast.success(`${inv.number} archived.`);
    setArchiveTarget(null);
  }

  function handleRemind(inv: Invoice) {
    const expiry = Date.now() + 30_000;
    setRemindCooldown((prev) => ({ ...prev, [inv.id]: expiry }));
    toast.success(`Payment reminder sent to ${inv.client}.`);
  }

  function exportInvoicesToCSV() {
    const rows = filtered.map((inv) => ({
      "Invoice #": inv.number,
      Client: inv.client,
      Project: inv.project,
      Amount: inv.amount,
      Status: inv.status,
      "Issue Date": inv.issueDate,
      "Due Date": inv.dueDate,
      Notes: inv.notes,
    }));
    if (rows.length === 0) {
      toast.info("No invoices to export.");
      return;
    }
    const headers = Object.keys(rows[0]);
    const csvRows = rows.map((row) =>
      headers
        .map((h) => JSON.stringify((row as Record<string, unknown>)[h] ?? ""))
        .join(","),
    );
    const csv = [headers.join(","), ...csvRows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoices-export-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(
      `Exported ${rows.length} invoice${rows.length !== 1 ? "s" : ""} to CSV.`,
    );
  }
  const stats = [
    {
      label: "Total Invoiced",
      value: fmt(totalInvoiced),
      icon: DollarSign,
      color: "text-foreground",
      bg: "bg-muted/60",
    },
    {
      label: "Total Paid",
      value: fmt(totalPaid),
      icon: CheckCircle2,
      color: "text-success",
      bg: "bg-success/10",
    },
    {
      label: "Outstanding",
      value: fmt(outstanding),
      icon: Clock,
      color: "text-primary",
      bg: "bg-primary/10",
    },
    {
      label: "Overdue",
      value: fmt(overdue),
      icon: AlertCircle,
      color: "text-destructive",
      bg: "bg-destructive/10",
    },
  ];

  const statusSummary: Array<InvoiceStatus | "All"> = [
    "All",
    "Draft",
    "Sent",
    "Viewed",
    "Paid",
    "Overdue",
    "Void",
  ];

  return (
    <AppLayout>
      {!hasAccess ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center max-w-sm space-y-4">
            <div className="mx-auto size-16 rounded-full bg-muted/40 flex items-center justify-center">
              <Ban className="size-8 text-muted-foreground" />
            </div>
            <h2 className="text-xl font-display font-semibold text-foreground">
              Financial Data Restricted
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Invoice and billing records are not available for your role.
              Contact your administrator if you need access to billing
              information.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Void confirmation */}
          <AlertDialog
            open={!!voidTarget}
            onOpenChange={(o) => !o && setVoidTarget(null)}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Void {voidTarget?.number}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will mark the invoice as void. The client will no longer
                  be expected to pay. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setVoidTarget(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => {
                    if (voidTarget) {
                      updateStatus(voidTarget.id, "Void");
                      setVoidTarget(null);
                    }
                  }}
                >
                  Void Invoice
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <ArchiveDialog
            open={!!archiveTarget}
            onOpenChange={(v) => {
              if (!v) setArchiveTarget(null);
            }}
            entityName={
              archiveTarget
                ? `${archiveTarget.number} — ${archiveTarget.client}`
                : ""
            }
            entityType="invoice"
            onConfirm={(reason) => {
              if (archiveTarget) archiveInvoice(archiveTarget, reason);
            }}
          />

          <div className="flex-1 overflow-y-auto">
            {/* Page header */}
            <div className="border-b border-border bg-card px-4 md:px-8 py-4 md:py-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h1 className="text-lg md:text-xl font-display font-semibold text-foreground">
                    Billing & Invoicing
                  </h1>
                  <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
                    Manage invoices, track payments, and review billing status
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="hidden md:flex"
                    onClick={() => exportInvoicesToCSV()}
                    data-ocid="btn-export-invoices"
                  >
                    <Download className="size-4 mr-2" />
                    Export
                  </Button>
                  <Button
                    onClick={() => {
                      setEditInvoice(null);
                      setShowModal(true);
                    }}
                    data-ocid="btn-new-invoice"
                    className="min-h-[44px] md:min-h-0"
                  >
                    <Plus className="size-4 mr-2" />
                    <span className="hidden md:inline">New Invoice</span>
                    <span className="md:hidden">New</span>
                  </Button>
                </div>
              </div>
            </div>

            <div className="px-4 md:px-8 py-4 md:py-6 space-y-4 md:space-y-6">
              {/* Summary Stats — 2 cols on mobile, 4 on desktop */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                {isPageLoading
                  ? ["a", "b", "c", "d"].map((k) => (
                      <Card key={k} className="border-border">
                        <CardContent className="p-4 md:p-5 space-y-2">
                          <Skeleton className="h-4 w-24" />
                          <Skeleton className="h-8 w-20" />
                        </CardContent>
                      </Card>
                    ))
                  : stats.map((s) => (
                      <Card
                        key={s.label}
                        className="border-border animate-fade-in-up"
                        data-ocid={`stat-${s.label.toLowerCase().replace(/\s+/g, "-")}`}
                      >
                        <CardContent className="p-4 md:p-5">
                          <div className="flex items-center justify-between mb-2 md:mb-3">
                            <span className="text-[11px] md:text-xs text-muted-foreground font-medium">
                              {s.label}
                            </span>
                            <div className={`p-1.5 md:p-2 rounded-lg ${s.bg}`}>
                              <s.icon
                                className={`size-3.5 md:size-4 ${s.color}`}
                              />
                            </div>
                          </div>
                          <p
                            className={`text-lg md:text-2xl kpi-value ${s.color}`}
                          >
                            {s.value}
                          </p>
                        </CardContent>
                      </Card>
                    ))}
              </div>

              {/* Filter Bar — search + status + project */}
              <div className="space-y-2 md:space-y-0 md:flex md:items-center md:gap-3 md:flex-wrap">
                {/* Search input */}
                <div className="relative md:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search invoices…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 h-8 text-xs"
                    data-ocid="input-invoice-search"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label="Clear search"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto -mx-1 px-1">
                  <div className="flex items-center gap-1.5 w-max">
                    {statusSummary.map((s) => (
                      <Button
                        key={s}
                        size="sm"
                        variant={filterStatus === s ? "default" : "outline"}
                        className="h-8 text-xs min-h-[32px] whitespace-nowrap shrink-0"
                        onClick={() => setFilterStatus(s)}
                        data-ocid={`filter-status-${s.toLowerCase()}`}
                      >
                        {s}
                        <span className="ml-1.5 text-[10px] opacity-70">
                          {s === "All"
                            ? activeInvoices.length
                            : activeInvoices.filter((i) => i.status === s)
                                .length}
                        </span>
                      </Button>
                    ))}
                  </div>
                </div>
                <Select value={filterProject} onValueChange={setFilterProject}>
                  <SelectTrigger
                    className="h-8 text-xs w-full md:w-52"
                    data-ocid="filter-project"
                  >
                    <SelectValue placeholder="All Projects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Projects</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Mobile: card list; Desktop: table */}
              <div
                className="md:hidden space-y-3"
                data-ocid="invoice-card-list"
              >
                {isPageLoading
                  ? ["s1", "s2", "s3"].map((k) => (
                      <Card key={k} className="border-border p-4">
                        <Skeleton className="h-4 w-32 mb-2" />
                        <Skeleton className="h-5 w-48 mb-2" />
                        <Skeleton className="h-3 w-28" />
                      </Card>
                    ))
                  : filtered.map((inv) => {
                      const remindExpiry = remindCooldown[inv.id] ?? 0;
                      const remindDisabled = Date.now() < remindExpiry;
                      const remindSecsLeft = remindDisabled
                        ? Math.ceil((remindExpiry - Date.now()) / 1000)
                        : 0;
                      return (
                        <InvoiceCard
                          key={inv.id}
                          inv={inv}
                          onEdit={() => {
                            setEditInvoice(inv);
                            setShowModal(true);
                          }}
                          onSend={() => updateStatus(inv.id, "Sent")}
                          onMarkPaid={() => updateStatus(inv.id, "Paid")}
                          onRemind={() => handleRemind(inv)}
                          onVoid={() => setVoidTarget(inv)}
                          onArchive={() => setArchiveTarget(inv)}
                          onDownload={() =>
                            toast.success("Invoice PDF download coming soon.")
                          }
                          remindDisabled={remindDisabled}
                          remindSecsLeft={remindSecsLeft}
                        />
                      );
                    })}
              </div>

              {/* Desktop: table */}
              <Card className="hidden md:block border-border">
                <CardHeader className="px-6 py-4 border-b border-border">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base font-display font-semibold">
                      Invoices ({filtered.length})
                    </CardTitle>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <DollarSign className="size-3.5" />
                      <span>
                        Outstanding:{" "}
                        <strong className="text-foreground">
                          {fmt(
                            filtered
                              .filter(
                                (i) =>
                                  i.status !== "Paid" && i.status !== "Void",
                              )
                              .reduce((s, i) => s + i.amount, 0),
                          )}
                        </strong>
                      </span>
                    </div>
                  </div>
                </CardHeader>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-[800px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">
                          Invoice #
                        </th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">
                          Client
                        </th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">
                          Project
                        </th>
                        <th className="px-4 py-3 text-right font-medium text-muted-foreground">
                          Amount
                        </th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">
                          Status
                        </th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">
                          Issue Date
                        </th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">
                          Due Date
                        </th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground w-48">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {isPageLoading ? (
                        ["s1", "s2", "s3", "s4"].map((k) => (
                          <tr key={k} className="border-b border-border">
                            {["a", "b", "c", "d", "e", "f", "g", "h"].map(
                              (cell) => (
                                <td key={cell} className="px-4 py-3">
                                  <Skeleton className="h-4 w-full" />
                                </td>
                              ),
                            )}
                          </tr>
                        ))
                      ) : filtered.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-16">
                            <div className="flex flex-col items-center gap-2 text-muted-foreground">
                              <FileText className="size-8 opacity-30" />
                              <p className="text-sm font-medium text-foreground">
                                {searchQuery
                                  ? "No invoices match your search."
                                  : "No invoices found."}
                              </p>
                              <p className="text-xs">
                                {searchQuery
                                  ? "Try a different search term."
                                  : "Adjust your filters or create a new invoice."}
                              </p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filtered.map((inv) => {
                          const cfg = STATUS_CONFIG[inv.status];
                          const isVoid = inv.status === "Void";
                          const remindExpiry = remindCooldown[inv.id] ?? 0;
                          const remindDisabled = Date.now() < remindExpiry;
                          const remindSecsLeft = remindDisabled
                            ? Math.ceil((remindExpiry - Date.now()) / 1000)
                            : 0;
                          return (
                            <tr
                              key={inv.id}
                              className={`border-b border-border last:border-0 hover:bg-muted/30 transition-colors ${inv.status === "Overdue" ? "bg-destructive/5" : ""} ${isVoid ? "opacity-50" : ""}`}
                              data-ocid={`invoice-row-${inv.id}`}
                            >
                              <td className="px-4 py-3 font-mono text-xs text-primary font-medium">
                                {inv.number}
                              </td>
                              <td className="px-4 py-3 text-sm text-foreground">
                                {inv.client}
                              </td>
                              <td className="px-4 py-3 text-sm text-muted-foreground max-w-[160px]">
                                <ProjectLink
                                  projectId={inv.projectId}
                                  projectName={inv.project}
                                  className="text-sm"
                                />
                              </td>
                              <td className="px-4 py-3 text-sm font-semibold text-foreground text-right tabular-nums">
                                {fmt(inv.amount)}
                              </td>
                              <td className="px-4 py-3">
                                <Badge
                                  className={`text-xs border ${cfg.className}`}
                                >
                                  <cfg.icon className="size-3 mr-1" />
                                  {cfg.label}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 text-xs text-muted-foreground">
                                {inv.issueDate}
                              </td>
                              <td
                                className={`px-4 py-3 text-xs ${inv.status === "Overdue" ? "text-destructive font-semibold" : "text-muted-foreground"}`}
                              >
                                {inv.dueDate}
                              </td>
                              <td className="px-4 py-3">
                                {!isVoid && (
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {inv.status === "Draft" && (
                                      <>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs"
                                          onClick={() => {
                                            setEditInvoice(inv);
                                            setShowModal(true);
                                          }}
                                          data-ocid={`btn-edit-${inv.id}`}
                                        >
                                          Edit
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs text-primary"
                                          onClick={() =>
                                            updateStatus(inv.id, "Sent")
                                          }
                                          data-ocid={`btn-send-${inv.id}`}
                                        >
                                          <Send className="size-3 mr-1" />
                                          Send
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-7 w-7 text-muted-foreground hover:text-amber-500"
                                          onClick={() => setArchiveTarget(inv)}
                                          data-ocid={`btn-archive-${inv.id}`}
                                        >
                                          <Trash2 className="size-3.5" />
                                        </Button>
                                      </>
                                    )}
                                    {(inv.status === "Sent" ||
                                      inv.status === "Viewed") && (
                                      <>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs text-success"
                                          onClick={() =>
                                            updateStatus(inv.id, "Paid")
                                          }
                                          data-ocid={`btn-markpaid-${inv.id}`}
                                        >
                                          <CheckCircle2 className="size-3 mr-1" />
                                          Paid
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs"
                                          disabled={remindDisabled}
                                          onClick={() => handleRemind(inv)}
                                          data-ocid={`btn-remind-${inv.id}`}
                                        >
                                          <Bell className="size-3 mr-1" />
                                          {remindDisabled
                                            ? `${remindSecsLeft}s`
                                            : "Remind"}
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                                          onClick={() => setVoidTarget(inv)}
                                          data-ocid={`btn-void-${inv.id}`}
                                        >
                                          <Ban className="size-3 mr-1" />
                                          Void
                                        </Button>
                                      </>
                                    )}
                                    {inv.status === "Overdue" && (
                                      <>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs text-success"
                                          onClick={() =>
                                            updateStatus(inv.id, "Paid")
                                          }
                                          data-ocid={`btn-markpaid-${inv.id}`}
                                        >
                                          <CheckCircle2 className="size-3 mr-1" />
                                          Paid
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs text-destructive"
                                          disabled={remindDisabled}
                                          onClick={() => handleRemind(inv)}
                                          data-ocid={`btn-remind-${inv.id}`}
                                        >
                                          <Bell className="size-3 mr-1" />
                                          {remindDisabled
                                            ? `${remindSecsLeft}s`
                                            : "Remind"}
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                                          onClick={() => setVoidTarget(inv)}
                                          data-ocid={`btn-void-${inv.id}`}
                                        >
                                          <Ban className="size-3 mr-1" />
                                          Void
                                        </Button>
                                      </>
                                    )}
                                    {inv.status === "Paid" && (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-xs"
                                        onClick={() =>
                                          toast.success(
                                            "Invoice PDF download coming soon.",
                                          )
                                        }
                                        data-ocid={`btn-download-${inv.id}`}
                                      >
                                        <Download className="size-3 mr-1" />
                                        PDF
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          </div>

          <InvoiceModal
            open={showModal}
            onClose={() => setShowModal(false)}
            invoice={editInvoice}
            onSave={handleSaveInvoice}
          />
        </>
      )}
    </AppLayout>
  );
}
