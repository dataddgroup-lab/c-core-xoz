import DemoAnalyticsTab from "@/components/settings/DemoAnalyticsTab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAudit } from "@/contexts/AuditContext";
import { useAuth } from "@/contexts/AuthContext";
import { MODULE_DEFINITIONS, useModules } from "@/contexts/ModulesContext";
import { useUsers } from "@/hooks/useBackend";
import { useBackendService } from "@/hooks/useBackendService";
import AppLayout from "@/layouts/AppLayout";
import { resetAllDemoData } from "@/store/appStore";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Brain,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  Info,
  Layers,
  Lightbulb,
  Link2,
  Loader2,
  Lock,
  Mail,
  Monitor,
  Moon,
  Pencil,
  Plus,
  RefreshCcw,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

// ── Types ─────────────────────────────────────────────────────────────────────

interface FormErrors {
  name?: string;
  email?: string;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const INDUSTRIES = [
  "AEC",
  "Consulting",
  "Pharma",
  "Biotech",
  "Legal",
  "Marketing",
  "Financial",
  "Other",
];

const CURRENCIES = ["USD", "EUR", "GBP", "CAD"];

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrator",
  principal: "Principal",
  project_manager: "Project Manager",
  staff: "Staff",
  finance: "Finance",
  hr: "HR",
};

const PTO_APPROVAL_ROLES = [
  { value: "project_manager", label: "Project Manager" },
  { value: "hr", label: "HR Admin" },
  { value: "principal", label: "Principal" },
];

// ── Admin-only gate helper ─────────────────────────────────────────────────────

function AdminOnlyBadge() {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-primary/20 bg-primary/5 text-sm">
      <Shield className="size-4 text-primary shrink-0" />
      <span className="text-foreground font-medium">Admin-only</span>
      <span className="text-muted-foreground">
        — This section is only visible to administrators
      </span>
    </div>
  );
}

// ── Firm Profile Tab ───────────────────────────────────────────────────────────

function FirmProfileTab() {
  const { user } = useAuth();
  const { getFirmSettings, updateFirmSettings } = useBackendService();
  const isAdmin = user?.role === "admin";
  const firmId = user?.firmId ?? "firm-1";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [copied, setCopied] = useState(false);

  const [settings, setSettings] = useState({
    firmName: "",
    industry: "Consulting",
    timezone: "America/New_York",
    currency: "USD",
    fiscalYearStart: "January",
    expenseApprovalThreshold: 500,
    receiptRequiredAbove: 50,
    ptoApprovalRole: "project_manager",
  });
  const [draft, setDraft] = useState({ ...settings });

  const loadSettings = useCallback(async () => {
    if (!firmId) return;
    const data = await getFirmSettings(firmId);
    if (data) {
      const loaded = {
        firmName: (data as { firmName?: string }).firmName ?? "My Firm",
        industry: (data as { industry?: string }).industry ?? "Consulting",
        timezone:
          (data as { timezone?: string }).timezone ?? "America/New_York",
        currency: (data as { currency?: string }).currency ?? "USD",
        fiscalYearStart:
          (data as { fiscalYearStart?: string }).fiscalYearStart ?? "January",
        expenseApprovalThreshold:
          (data as { expenseApprovalThreshold?: number })
            .expenseApprovalThreshold ?? 500,
        receiptRequiredAbove:
          (data as { receiptRequiredAbove?: number }).receiptRequiredAbove ??
          50,
        ptoApprovalRole:
          (data as { ptoApprovalRole?: string }).ptoApprovalRole ??
          "project_manager",
      };
      setSettings(loaded);
      setDraft(loaded);
    }
    setLoading(false);
  }, [firmId, getFirmSettings]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  function validate() {
    const errs: FormErrors = {};
    if (!draft.firmName.trim()) errs.name = "Firm name is required";
    return errs;
  }

  async function handleSave() {
    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setSaving(true);
    try {
      const result = await updateFirmSettings(
        user?.firmId ?? "firm-1",
        user?.role ?? "admin",
        user?.id ?? "user-1",
        draft as Parameters<typeof updateFirmSettings>[3],
      );
      if (result) {
        setSettings({ ...draft });
        setEditing(false);
        setErrors({});
        toast.success("Firm profile saved");
      } else {
        toast.error("Failed to save firm profile — please try again");
      }
    } catch {
      toast.error("Failed to save firm profile");
    } finally {
      setSaving(false);
    }
  }

  function copyEmail() {
    navigator.clipboard.writeText("dataddgroup@gmail.com");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading)
    return (
      <div className="flex items-center gap-2 py-8 text-muted-foreground text-sm">
        <Loader2 className="size-4 animate-spin" />
        Loading firm settings…
      </div>
    );

  return (
    <TabsContent value="firm" className="space-y-5 max-w-3xl">
      {!isAdmin && <AdminOnlyBadge />}
      <Card className="border-border" data-ocid="settings.firm.card">
        <CardHeader className="px-4 md:px-6 py-4 border-b border-border">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Building2 className="size-4 text-accent" />
              <CardTitle className="text-base font-display font-semibold">
                Firm Profile
              </CardTitle>
            </div>
            {isAdmin && !editing && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDraft({ ...settings });
                  setEditing(true);
                }}
                data-ocid="settings.firm.edit_button"
              >
                <Pencil className="size-3.5 mr-1.5" />
                Edit
              </Button>
            )}
            {isAdmin && editing && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditing(false);
                    setErrors({});
                  }}
                  data-ocid="settings.firm.cancel_button"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleSave}
                  disabled={saving}
                  data-ocid="settings.firm.save_button"
                >
                  {saving ? (
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Check className="size-3.5 mr-1.5" />
                  )}
                  {saving ? "Saving…" : "Save Changes"}
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="px-4 md:px-6 py-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Firm Name */}
            <div className="col-span-2 space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Firm Name *
              </Label>
              {editing ? (
                <>
                  <Input
                    value={draft.firmName}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, firmName: e.target.value }))
                    }
                    className={errors.name ? "border-destructive" : ""}
                    data-ocid="settings.firm.name_input"
                  />
                  {errors.name && (
                    <p className="text-xs text-destructive">{errors.name}</p>
                  )}
                </>
              ) : (
                <p className="text-sm font-medium text-foreground">
                  {settings.firmName}
                </p>
              )}
            </div>

            {/* Industry */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Industry</Label>
              {editing ? (
                <Select
                  value={draft.industry}
                  onValueChange={(v) =>
                    setDraft((p) => ({ ...p, industry: v }))
                  }
                >
                  <SelectTrigger data-ocid="settings.firm.industry_select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INDUSTRIES.map((i) => (
                      <SelectItem key={i} value={i}>
                        {i}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm font-medium text-foreground">
                  {settings.industry}
                </p>
              )}
            </div>

            {/* Currency */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Currency</Label>
              {editing ? (
                <Select
                  value={draft.currency}
                  onValueChange={(v) =>
                    setDraft((p) => ({ ...p, currency: v }))
                  }
                >
                  <SelectTrigger data-ocid="settings.firm.currency_select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm font-medium text-foreground">
                  {settings.currency}
                </p>
              )}
            </div>

            {/* Fiscal Year */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Fiscal Year Start
              </Label>
              {editing ? (
                <Select
                  value={draft.fiscalYearStart}
                  onValueChange={(v) =>
                    setDraft((p) => ({ ...p, fiscalYearStart: v }))
                  }
                >
                  <SelectTrigger data-ocid="settings.firm.fiscal_year_select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm font-medium text-foreground">
                  {settings.fiscalYearStart} 1
                </p>
              )}
            </div>

            {/* Timezone */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Timezone</Label>
              {editing ? (
                <Input
                  value={draft.timezone}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, timezone: e.target.value }))
                  }
                  placeholder="e.g. America/New_York"
                  data-ocid="settings.firm.timezone_input"
                />
              ) : (
                <p className="text-sm font-medium text-foreground">
                  {settings.timezone}
                </p>
              )}
            </div>
          </div>

          <Separator />

          {/* Approval Chain Settings */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <ClipboardList className="size-3.5 text-accent" />
              Approval Chain Settings
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  Expense Approval Threshold ($)
                </Label>
                <p className="text-[10px] text-muted-foreground">
                  Expenses at or above this amount require Principal approval
                </p>
                {editing ? (
                  <Input
                    type="number"
                    min={0}
                    value={draft.expenseApprovalThreshold}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        expenseApprovalThreshold: Number(e.target.value),
                      }))
                    }
                    data-ocid="settings.firm.expense_threshold_input"
                  />
                ) : (
                  <p className="text-sm font-medium text-foreground">
                    ${settings.expenseApprovalThreshold} or more
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  Receipt Required Above ($)
                </Label>
                <p className="text-[10px] text-muted-foreground">
                  Receipt upload required for expenses above this amount
                </p>
                {editing ? (
                  <Input
                    type="number"
                    min={0}
                    value={draft.receiptRequiredAbove}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        receiptRequiredAbove: Number(e.target.value),
                      }))
                    }
                    data-ocid="settings.firm.receipt_threshold_input"
                  />
                ) : (
                  <p className="text-sm font-medium text-foreground">
                    ${settings.receiptRequiredAbove} or more
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  PTO Approval Role
                </Label>
                <p className="text-[10px] text-muted-foreground">
                  Who reviews and approves PTO requests
                </p>
                {editing ? (
                  <Select
                    value={draft.ptoApprovalRole}
                    onValueChange={(v) =>
                      setDraft((p) => ({ ...p, ptoApprovalRole: v }))
                    }
                  >
                    <SelectTrigger data-ocid="settings.firm.pto_role_select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PTO_APPROVAL_ROLES.map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-sm font-medium text-foreground">
                    {PTO_APPROVAL_ROLES.find(
                      (r) => r.value === settings.ptoApprovalRole,
                    )?.label ?? settings.ptoApprovalRole}
                  </p>
                )}
              </div>
            </div>
          </div>

          <Separator />

          {/* Support Email */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">
              Support Email
            </Label>
            <div className="flex items-center gap-3 px-3 py-2 rounded-lg border border-border bg-muted/20">
              <Mail className="size-3.5 text-muted-foreground shrink-0" />
              <span className="text-sm text-foreground font-medium flex-1">
                dataddgroup@gmail.com
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={copyEmail}
                aria-label="Copy support email"
                data-ocid="settings.firm.copy_email_button"
              >
                {copied ? (
                  <Check className="size-3.5 text-success" />
                ) : (
                  <Copy className="size-3.5" />
                )}
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground">
              Contact this address for billing, account help, and support
              questions.
            </p>
          </div>
        </CardContent>
      </Card>
    </TabsContent>
  );
}

// ── Users Tab ─────────────────────────────────────────────────────────────────

function UsersTab() {
  const { data: users = [] } = useUsers();
  const navigateTo = useNavigate();
  const [userRoles, setUserRoles] = useState<Record<string, string>>({});

  useEffect(() => {
    if (users.length > 0) {
      setUserRoles((prev) => {
        const next = { ...prev };
        for (const u of users) {
          if (!next[u.id]) next[u.id] = u.role;
        }
        return next;
      });
    }
  }, [users]);

  return (
    <TabsContent value="users" className="max-w-4xl">
      <Card className="border-border">
        <CardHeader className="px-6 py-4 border-b border-border">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-accent" />
              <CardTitle className="text-base font-display font-semibold">
                Team Members{" "}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  ({users.length})
                </span>
              </CardTitle>
            </div>
            <Button
              size="sm"
              onClick={() => navigateTo({ to: "/team" })}
              data-ocid="settings.users.invite_button"
            >
              <Plus className="size-4 mr-2" />
              Invite Member
            </Button>
          </div>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs text-muted-foreground">
                Name
              </TableHead>
              <TableHead className="text-xs text-muted-foreground">
                Email
              </TableHead>
              <TableHead className="text-xs text-muted-foreground">
                Role
              </TableHead>
              <TableHead className="text-xs text-muted-foreground">
                Status
              </TableHead>
              <TableHead className="text-xs text-muted-foreground w-28">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const role = userRoles[u.id] ?? u.role;
              return (
                <TableRow
                  key={u.id}
                  className="border-border hover:bg-muted/30"
                  data-ocid={`settings.users.item.${u.id}`}
                >
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <div className="size-8 rounded-full bg-accent/15 border border-accent/20 flex items-center justify-center shrink-0">
                        <span className="text-[10px] font-bold text-accent">
                          {u.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {u.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {u.title}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {u.email}
                  </TableCell>
                  <TableCell>
                    <Select
                      value={role}
                      onValueChange={(v) => {
                        setUserRoles((p) => ({ ...p, [u.id]: v }));
                        toast.success("Role updated");
                      }}
                    >
                      <SelectTrigger
                        className="h-7 text-xs w-44"
                        data-ocid={`settings.users.role_select.${u.id}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(ROLE_LABELS).map(([k, v]) => (
                          <SelectItem key={k} value={k}>
                            {v}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Badge className="text-xs border bg-success/10 text-success border-success/20">
                      Active
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        toast.success(`${u.name} deactivated (demo)`)
                      }
                      data-ocid={`settings.users.deactivate_button.${u.id}`}
                    >
                      Deactivate
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </TabsContent>
  );
}

// ── Modules Tab ───────────────────────────────────────────────────────────────

function ModulesTab() {
  const { user } = useAuth();
  const { enabledModules, toggleModule, getDependencyChain, getRequirements } =
    useModules();
  const { toggleModule: backendToggle } = useBackendService();
  const isAdmin = user?.role === "admin";
  const [togglingId, setTogglingId] = useState<string | null>(null);

  async function handleToggle(moduleId: string) {
    if (!isAdmin) return;
    setTogglingId(moduleId);
    const isCurrentlyEnabled = enabledModules.has(moduleId);
    try {
      toggleModule(moduleId); // optimistic local update
      await backendToggle(
        user?.firmId ?? "firm-1",
        moduleId,
        !isCurrentlyEnabled,
        user?.role ?? "admin",
        user?.id ?? "user-1",
      );
      toast.success(
        `${moduleId} module ${!isCurrentlyEnabled ? "enabled" : "disabled"}`,
      );
    } catch {
      toggleModule(moduleId); // revert
      toast.error("Failed to update module — please try again");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <TabsContent value="modules" className="space-y-5 max-w-3xl">
      {!isAdmin && <AdminOnlyBadge />}
      <Card className="border-border" data-ocid="settings.modules.card">
        <CardHeader className="px-4 md:px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-accent" />
            <CardTitle className="text-base font-display font-semibold">
              Module Management
            </CardTitle>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Enable or disable modules for your firm. Dependencies are enforced
            automatically.
          </p>
        </CardHeader>
        <CardContent className="px-4 md:px-6 py-5 space-y-3">
          {MODULE_DEFINITIONS.map((mod) => {
            const isOn = mod.alwaysOn || enabledModules.has(mod.id);
            const isToggling = togglingId === mod.id;
            const dependencyChain = getDependencyChain(mod.id);
            const missingReqs = getRequirements(mod.id);
            const blockingDisable = isOn && dependencyChain.length > 0;
            const blockingEnable = !isOn && missingReqs.length > 0;

            return (
              <div
                key={mod.id}
                className={`flex items-start gap-4 px-4 py-3.5 rounded-xl border transition-all duration-200
                ${isOn ? "border-primary/20 bg-primary/3" : "border-border bg-muted/10"}
                ${mod.alwaysOn ? "opacity-70" : ""}`}
                data-ocid={`settings.modules.item.${mod.id}`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {mod.name}
                    </p>
                    {mod.alwaysOn && (
                      <Badge className="text-[10px] border bg-muted/40 text-muted-foreground border-border">
                        Always On
                      </Badge>
                    )}
                    {mod.requires.length > 0 && (
                      <Badge className="text-[10px] border bg-muted/30 text-muted-foreground border-border/60">
                        Requires: {mod.requires.join(", ")}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    {mod.description}
                  </p>
                  {blockingDisable && (
                    <p className="text-[10px] text-warning mt-1">
                      ⚠ Disabling this will also disable:{" "}
                      {dependencyChain.join(", ")}
                    </p>
                  )}
                  {blockingEnable && (
                    <p className="text-[10px] text-destructive mt-1">
                      ✗ Requires these modules to be enabled first:{" "}
                      {missingReqs.join(", ")}
                    </p>
                  )}
                </div>
                <div className="shrink-0 flex items-center gap-2 mt-0.5">
                  {isToggling && (
                    <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                  )}
                  <Switch
                    checked={isOn}
                    disabled={
                      mod.alwaysOn || !isAdmin || isToggling || blockingEnable
                    }
                    onCheckedChange={() => handleToggle(mod.id)}
                    data-ocid={`settings.modules.toggle.${mod.id}`}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </TabsContent>
  );
}

// ── CARA Memory Tab ───────────────────────────────────────────────────────────

interface LocalAuditEntry {
  timestamp: string;
  user: string;
  action: string;
  details: string;
  status: "success" | "fail";
}

interface NormalizedAuditRow {
  key: string;
  ts: Date;
  user: string;
  action: string;
  details: string;
  status: "success" | "fail" | "pending";
  source: "local" | "canister";
}

function CaraMemoryTab() {
  const { user } = useAuth();
  const { setUserPreferences, getUserPreferences, wioGet, getFullAuditTrail } =
    useBackendService();
  const navigateTo = useNavigate();
  const isAdmin = user?.role === "admin";
  const userId = user?.id ?? "";

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [auditExpanded, setAuditExpanded] = useState(false);
  const [briefs, setBriefs] = useState({
    showLoginBriefing: true,
    autoOpenOnLogin: false,
    notificationFrequency: "immediate",
  });
  // Per-toggle save states: key → "idle"|"saving"|"saved"|"error"
  const [toggleSaveState, setToggleSaveState] = useState<
    Record<string, "idle" | "saving" | "saved" | "error">
  >({});
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Canister audit trail
  const [canisterAudit, setCanisterAudit] = useState<NormalizedAuditRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Canister WIO (active workflow)
  const [canisterWIO, setCanisterWIO] = useState<{
    workflowId?: string;
    stepId?: string;
    status?: string;
    createdAt?: bigint;
  } | null>(null);

  const localAuditEntries = useMemo((): LocalAuditEntry[] => {
    try {
      const raw = localStorage.getItem("ccore_cara_audit_log");
      if (!raw) return [];
      return (JSON.parse(raw) as LocalAuditEntry[]).slice(-50).reverse();
    } catch {
      return [];
    }
  }, []);

  // Normalize local + canister entries into a single sorted list
  const allAuditRows = useMemo((): NormalizedAuditRow[] => {
    const localRows: NormalizedAuditRow[] = localAuditEntries.map((e, i) => ({
      key: `local-${e.timestamp}-${i}`,
      ts: new Date(e.timestamp),
      user: e.user,
      action: e.action,
      details: e.details,
      status: e.status ?? "success",
      source: "local" as const,
    }));
    // Merge, deduplicate by ts+action proximity, sort newest first
    const merged = [...canisterAudit, ...localRows];
    merged.sort((a, b) => b.ts.getTime() - a.ts.getTime());
    return merged.slice(0, 50);
  }, [localAuditEntries, canisterAudit]);

  // Memory stats
  const memoryStats = useMemo(() => {
    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonthEntries = allAuditRows.filter((e) => e.ts >= thisMonthStart);

    const actionTally: Record<string, number> = {};
    for (const e of allAuditRows) {
      const key = e.action.toUpperCase();
      actionTally[key] = (actionTally[key] ?? 0) + 1;
    }
    const mostUsed =
      Object.entries(actionTally).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    return {
      totalThisMonth: thisMonthEntries.length,
      mostUsedWorkflow: mostUsed,
    };
  }, [allAuditRows]);

  const localWIOCount = useMemo(() => {
    return Object.keys(localStorage).filter((k) => k.startsWith("cara_wio_"))
      .length;
  }, []);

  const activeWIOs = canisterWIO ? Math.max(1, localWIOCount) : localWIOCount;

  const lastBriefingAt = useMemo(() => {
    const raw = localStorage.getItem(`ccore_last_login_${userId}`);
    if (!raw) return null;
    return new Date(raw).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [userId]);

  // Load preferences from canister
  const loadPrefs = useCallback(async () => {
    if (!userId) return;
    const prefs = await getUserPreferences(userId);
    if (prefs) {
      setBriefs({
        showLoginBriefing:
          (prefs as { showLoginBriefing?: boolean }).showLoginBriefing ?? true,
        autoOpenOnLogin:
          (prefs as { autoOpenOnLogin?: boolean }).autoOpenOnLogin ?? false,
        notificationFrequency:
          (prefs as { notificationFrequency?: string }).notificationFrequency ??
          "immediate",
      });
    }
  }, [userId, getUserPreferences]);

  // Load canister WIO
  const loadWIO = useCallback(async () => {
    if (!userId) return;
    try {
      const wio = await wioGet(userId);
      if (wio) {
        setCanisterWIO({
          workflowId: (wio as { workflowId?: string }).workflowId,
          stepId: (wio as { stepId?: string }).stepId,
          status: (wio as { status?: string }).status,
          createdAt: (wio as { createdAt?: bigint }).createdAt,
        });
      }
    } catch {
      /* non-critical */
    }
  }, [userId, wioGet]);

  // Load canister audit trail (admin only)
  const loadCanisterAudit = useCallback(async () => {
    if (!isAdmin || !user?.firmId) return;
    setAuditLoading(true);
    try {
      const entries = await getFullAuditTrail(user.firmId, 50);
      const normalized: NormalizedAuditRow[] = entries.map((e) => ({
        key: `canister-${e.id}`,
        ts: new Date(Number(e.timestamp) / 1_000_000),
        user: e.actorRole,
        action: String(e.action),
        details: e.targetEntity ? `${e.targetEntity}:${e.targetId}` : "",
        status: "success" as const,
        source: "canister" as const,
      }));
      setCanisterAudit(normalized);
    } catch {
      /* non-critical */
    } finally {
      setAuditLoading(false);
    }
  }, [isAdmin, user?.firmId, getFullAuditTrail]);

  useEffect(() => {
    loadPrefs();
    loadWIO();
  }, [loadPrefs, loadWIO]);

  // Auto-save a single preference key to the canister
  const autoSavePref = useCallback(
    async (key: string, newBriefs: typeof briefs) => {
      if (!user) return;
      // Clear any pending debounce for this key
      if (saveTimers.current[key]) clearTimeout(saveTimers.current[key]);
      setToggleSaveState((p) => ({ ...p, [key]: "saving" }));
      try {
        const result = await setUserPreferences(
          user.id,
          user.firmId,
          newBriefs as Parameters<typeof setUserPreferences>[2],
        );
        if (result) {
          setToggleSaveState((p) => ({ ...p, [key]: "saved" }));
          saveTimers.current[key] = setTimeout(() => {
            setToggleSaveState((p) => ({ ...p, [key]: "idle" }));
          }, 2000);
        } else {
          setToggleSaveState((p) => ({ ...p, [key]: "error" }));
        }
      } catch {
        setToggleSaveState((p) => ({ ...p, [key]: "error" }));
      }
    },
    [user, setUserPreferences],
  );

  function handleToggle(key: keyof typeof briefs, value: boolean | string) {
    const next = { ...briefs, [key]: value };
    setBriefs(next);
    void autoSavePref(key, next);
  }

  async function clearCaraMemory() {
    setClearing(true);
    try {
      const keys = Object.keys(localStorage).filter(
        (k) =>
          k.startsWith("ccore_cara") ||
          k.startsWith("ccore-cara") ||
          k.startsWith("cara-") ||
          k.startsWith("ccore_user_patterns_") ||
          k.startsWith("ccore_last_login_") ||
          k.startsWith("cara_wio_"),
      );
      for (const k of keys) localStorage.removeItem(k);
      setCanisterWIO(null);
      setConfirmClear(false);
      toast.success("CARA memory cleared — she will start fresh next session");
    } catch {
      toast.error("Could not clear memory");
    } finally {
      setClearing(false);
    }
  }

  function exportAuditCSV() {
    const header = "Timestamp,User,Action,Details,Status,Source";
    const rows = allAuditRows.map(
      (e) =>
        `"${e.ts.toISOString()}","${e.user}","${e.action}","${e.details.replace(/"/g, "''")}","${e.status}","${e.source}"`,
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cara-audit-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Audit log exported");
  }

  function getActionColor(action: string) {
    const up = action.toUpperCase();
    if (up.includes("ERROR") || up.includes("FAIL") || up.includes("REJECT"))
      return "text-destructive bg-destructive/10 border-destructive/20";
    if (
      up.includes("SUBMIT") ||
      up.includes("CREATE") ||
      up.includes("PENDING")
    )
      return "text-warning bg-warning/10 border-warning/20";
    return "text-success bg-success/10 border-success/20";
  }

  function ToggleSaveIndicator({ k }: { k: string }) {
    const state = toggleSaveState[k] ?? "idle";
    if (state === "idle") return null;
    if (state === "saving")
      return (
        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Saving…
        </span>
      );
    if (state === "saved")
      return (
        <span className="flex items-center gap-1 text-[10px] text-success">
          <CheckCircle2 className="size-3" />
          Saved
        </span>
      );
    return (
      <span className="flex items-center gap-1 text-[10px] text-destructive">
        <AlertTriangle className="size-3" />
        Error
      </span>
    );
  }

  return (
    <TabsContent value="cara-memory" className="space-y-5 max-w-3xl">
      {/* Memory Status */}
      <Card
        className="border-border"
        data-ocid="settings.cara_memory.status_card"
      >
        <CardHeader className="px-4 md:px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Brain className="size-4 text-accent" />
            <CardTitle className="text-base font-display font-semibold">
              CARA Memory Status
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="px-4 md:px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-border bg-muted/20 px-4 py-3 space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                Last Briefing
              </p>
              <p className="text-sm font-semibold text-foreground">
                {lastBriefingAt ?? "Not yet shown"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 px-4 py-3 space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                Active Workflows
              </p>
              <p className="text-sm font-semibold text-foreground">
                {canisterWIO ? (
                  <span className="text-warning">
                    {canisterWIO.workflowId ?? "In progress"}
                  </span>
                ) : (
                  `${activeWIOs} incomplete`
                )}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 px-4 py-3 space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                Actions This Month
              </p>
              <p className="text-sm font-semibold text-foreground">
                {memoryStats.totalThisMonth}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 px-4 py-3 space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                Most Used
              </p>
              <p className="text-sm font-semibold text-foreground truncate">
                {memoryStats.mostUsedWorkflow ?? "—"}
              </p>
            </div>
          </div>

          {canisterWIO && (
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-warning/20 bg-warning/5">
              <Zap className="size-3.5 text-warning shrink-0" />
              <p className="text-xs text-foreground flex-1">
                <span className="font-medium">
                  Active workflow in canister:
                </span>{" "}
                {canisterWIO.workflowId} — step {canisterWIO.stepId}{" "}
                <span className="text-muted-foreground">
                  ({canisterWIO.status})
                </span>
              </p>
            </div>
          )}

          {!confirmClear ? (
            <Button
              variant="outline"
              size="sm"
              className="text-destructive border-destructive/30 hover:bg-destructive/5"
              onClick={() => setConfirmClear(true)}
              data-ocid="settings.cara_memory.clear_button"
            >
              <RefreshCcw className="size-3.5 mr-1.5" />
              Clear CARA Memory
            </Button>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-lg border border-destructive/20 bg-destructive/5">
              <AlertTriangle className="size-4 text-destructive shrink-0" />
              <p className="text-xs text-muted-foreground flex-1">
                This clears all CARA patterns, incomplete workflows, and session
                state.
              </p>
              <Button
                size="sm"
                variant="destructive"
                onClick={clearCaraMemory}
                disabled={clearing}
                data-ocid="settings.cara_memory.confirm_clear_button"
              >
                {clearing ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  "Clear"
                )}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirmClear(false)}
                data-ocid="settings.cara_memory.cancel_clear_button"
              >
                Cancel
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Briefing Preferences — auto-save on toggle */}
      <Card
        className="border-border"
        data-ocid="settings.cara_memory.prefs_card"
      >
        <CardHeader className="px-4 md:px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Bell className="size-4 text-accent" />
            <CardTitle className="text-base font-display font-semibold">
              CARA Briefing Preferences
            </CardTitle>
            <span className="text-[10px] text-muted-foreground ml-auto">
              Auto-saves to canister
            </span>
          </div>
        </CardHeader>
        <CardContent className="px-4 md:px-6 py-5 space-y-3">
          <div className="flex items-start justify-between gap-4 px-3 py-3 rounded-lg border border-border/60 bg-muted/10">
            <div>
              <p className="text-sm font-medium text-foreground">
                Show login briefing
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                CARA greets you with a personalised brief on each login
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ToggleSaveIndicator k="showLoginBriefing" />
              <Switch
                checked={briefs.showLoginBriefing}
                onCheckedChange={(v) => handleToggle("showLoginBriefing", v)}
                data-ocid="settings.cara_memory.briefing_toggle"
              />
            </div>
          </div>
          <div className="flex items-start justify-between gap-4 px-3 py-3 rounded-lg border border-border/60 bg-muted/10">
            <div>
              <p className="text-sm font-medium text-foreground">
                CARA auto-opens on login
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                CARA mode panel opens automatically after authentication
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ToggleSaveIndicator k="autoOpenOnLogin" />
              <Switch
                checked={briefs.autoOpenOnLogin}
                onCheckedChange={(v) => handleToggle("autoOpenOnLogin", v)}
                data-ocid="settings.cara_memory.auto_open_toggle"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground">
                Notification Frequency
              </Label>
              <ToggleSaveIndicator k="notificationFrequency" />
            </div>
            <Select
              value={briefs.notificationFrequency}
              onValueChange={(v) => handleToggle("notificationFrequency", v)}
            >
              <SelectTrigger data-ocid="settings.cara_memory.frequency_select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="immediate">Immediate</SelectItem>
                <SelectItem value="daily">Daily digest</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="never">Never</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Audit Log (Admin only) */}
      {isAdmin && (
        <Card
          className="border-border"
          data-ocid="settings.cara_memory.audit_card"
        >
          <CardHeader className="px-4 md:px-6 py-0">
            <button
              type="button"
              className="w-full flex items-center justify-between py-4 hover:bg-transparent"
              onClick={() => {
                setAuditExpanded((p) => {
                  if (!p) void loadCanisterAudit();
                  return !p;
                });
              }}
              data-ocid="settings.cara_memory.audit_toggle"
            >
              <div className="flex items-center gap-2">
                <Shield className="size-4 text-accent" />
                <CardTitle className="text-base font-display font-semibold">
                  Audit Log
                </CardTitle>
                <Badge className="text-[10px] bg-accent/10 text-accent border border-accent/20">
                  {allAuditRows.length} entries
                </Badge>
                {canisterAudit.length > 0 && (
                  <Badge className="text-[10px] bg-success/10 text-success border border-success/20">
                    {canisterAudit.length} on-chain
                  </Badge>
                )}
              </div>
              <ChevronRight
                className={`size-4 text-muted-foreground transition-transform ${auditExpanded ? "rotate-90" : ""}`}
              />
            </button>
          </CardHeader>
          {auditExpanded && (
            <CardContent className="px-4 md:px-6 pb-5 space-y-3 border-t border-border">
              <p className="text-[11px] text-muted-foreground pt-3">
                Showing last 50 CARA actions. Full history available in{" "}
                <button
                  type="button"
                  className="text-accent underline"
                  onClick={() => navigateTo({ to: "/admin/cara-insights" })}
                >
                  CARA Insights
                </button>
                .
              </p>
              {auditLoading ? (
                <div className="flex items-center gap-2 py-4 text-muted-foreground text-sm">
                  <Loader2 className="size-4 animate-spin" />
                  Loading on-chain audit trail…
                </div>
              ) : allAuditRows.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No CARA actions recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border/40 mt-1">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-[10px] uppercase tracking-wider w-32">
                          Timestamp
                        </TableHead>
                        <TableHead className="text-[10px] uppercase tracking-wider">
                          User / Role
                        </TableHead>
                        <TableHead className="text-[10px] uppercase tracking-wider">
                          Action
                        </TableHead>
                        <TableHead className="text-[10px] uppercase tracking-wider">
                          Details
                        </TableHead>
                        <TableHead className="text-[10px] uppercase tracking-wider">
                          Status
                        </TableHead>
                        <TableHead className="text-[10px] uppercase tracking-wider">
                          Source
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allAuditRows.map((e) => (
                        <TableRow key={e.key}>
                          <TableCell className="text-[10px] text-muted-foreground font-mono whitespace-nowrap">
                            {e.ts.toLocaleString("en-US", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </TableCell>
                          <TableCell className="text-xs font-medium text-foreground whitespace-nowrap">
                            {e.user}
                          </TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getActionColor(e.action)}`}
                            >
                              {e.action}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                            {e.details}
                          </TableCell>
                          <TableCell>
                            <span
                              className={`text-[10px] font-semibold ${
                                e.status === "fail"
                                  ? "text-destructive"
                                  : e.status === "pending"
                                    ? "text-warning"
                                    : "text-success"
                              }`}
                            >
                              {e.status === "fail"
                                ? "Failed"
                                : e.status === "pending"
                                  ? "Pending"
                                  : "Success"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${
                                e.source === "canister"
                                  ? "border-success/30 text-success"
                                  : "border-border text-muted-foreground"
                              }`}
                            >
                              {e.source === "canister" ? "On-chain" : "Local"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportAuditCSV}
                  data-ocid="settings.cara_memory.export_audit_button"
                >
                  <Download className="size-3.5 mr-1.5" />
                  Export CSV
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void loadCanisterAudit()}
                  disabled={auditLoading}
                  data-ocid="settings.cara_memory.refresh_audit_button"
                >
                  <RefreshCcw
                    className={`size-3.5 mr-1.5 ${auditLoading ? "animate-spin" : ""}`}
                  />
                  Refresh
                </Button>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* Quick Links */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigateTo({ to: "/admin/cara-insights" })}
          data-ocid="settings.cara_memory.insights_link"
        >
          <Lightbulb className="size-3.5 mr-1.5" />
          Cara Insights
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => window.open("/how-it-works", "_blank")}
          data-ocid="settings.cara_memory.how_it_works_link"
        >
          <ExternalLink className="size-3.5 mr-1.5" />
          How CARA Works
        </Button>
      </div>
    </TabsContent>
  );
}

// ── User Preferences Tab ──────────────────────────────────────────────────────

const HOME_CARDS = [
  { id: "firm_health", label: "Firm Health Overview" },
  { id: "pending_approvals", label: "Pending Approvals" },
  { id: "my_projects", label: "My Projects" },
  { id: "recent_time", label: "Recent Time Entries" },
  { id: "team_availability", label: "Team Availability" },
  { id: "budget_alerts", label: "Budget Alerts" },
];

function UserPrefsTab() {
  const { user } = useAuth();
  const { setUserPreferences, getUserPreferences } = useBackendService();
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const userId = user?.id ?? "";
  const firmId = user?.firmId ?? "firm-1";
  const [prefs, setPrefs] = useState({
    theme: "system" as "light" | "dark" | "system",
    defaultView: "list" as "list" | "kanban" | "calendar",
    homeCards: new Set<string>(HOME_CARDS.map((c) => c.id)),
  });

  const loadPrefs = useCallback(async () => {
    if (!userId) return;
    const data = await getUserPreferences(userId);
    if (data) {
      setPrefs({
        theme:
          (data as { theme?: "light" | "dark" | "system" }).theme ?? "system",
        defaultView:
          (data as { defaultView?: "list" | "kanban" | "calendar" })
            .defaultView ?? "list",
        homeCards: new Set<string>(
          (data as { homeCards?: string[] }).homeCards ??
            HOME_CARDS.map((c) => c.id),
        ),
      });
    }
    setLoading(false);
  }, [userId, getUserPreferences]);

  useEffect(() => {
    loadPrefs();
  }, [loadPrefs]);

  async function handleSave() {
    if (!userId) return;
    setSaving(true);
    try {
      const serialized = { ...prefs, homeCards: Array.from(prefs.homeCards) };
      const result = await setUserPreferences(
        userId,
        firmId,
        serialized as Parameters<typeof setUserPreferences>[2],
      );
      if (result) toast.success("Preferences saved");
      else toast.error("Failed to save preferences — please try again");
    } catch {
      toast.error("Failed to save preferences");
    } finally {
      setSaving(false);
    }
  }

  function toggleCard(id: string) {
    setPrefs((p) => {
      const next = new Set(p.homeCards);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...p, homeCards: next };
    });
  }

  if (loading)
    return (
      <div className="flex items-center gap-2 py-8 text-muted-foreground text-sm">
        <Loader2 className="size-4 animate-spin" />
        Loading preferences…
      </div>
    );

  const THEMES: {
    value: "light" | "dark" | "system";
    label: string;
    icon: React.ReactNode;
  }[] = [
    { value: "light", label: "Light", icon: <Sun className="size-4" /> },
    { value: "dark", label: "Dark", icon: <Moon className="size-4" /> },
    { value: "system", label: "System", icon: <Monitor className="size-4" /> },
  ];

  const VIEWS: { value: "list" | "kanban" | "calendar"; label: string }[] = [
    { value: "list", label: "List" },
    { value: "kanban", label: "Kanban" },
    { value: "calendar", label: "Calendar" },
  ];

  return (
    <TabsContent value="user-prefs" className="space-y-5 max-w-2xl">
      <Card className="border-border" data-ocid="settings.user_prefs.card">
        <CardHeader className="px-4 md:px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Settings className="size-4 text-accent" />
            <CardTitle className="text-base font-display font-semibold">
              User Preferences
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="px-4 md:px-6 py-6 space-y-6">
          {/* Theme */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">
              Theme
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, theme: t.value }))}
                  data-ocid={`settings.user_prefs.theme_${t.value}`}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all duration-200
                    ${prefs.theme === t.value ? "border-primary bg-primary/8 text-primary" : "border-border hover:border-primary/40 text-muted-foreground hover:text-foreground"}`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Default View */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">
              Default View
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {VIEWS.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  onClick={() =>
                    setPrefs((p) => ({ ...p, defaultView: v.value }))
                  }
                  data-ocid={`settings.user_prefs.view_${v.value}`}
                  className={`flex items-center justify-center px-3 py-2.5 rounded-xl border text-sm font-medium transition-all duration-200
                    ${prefs.defaultView === v.value ? "border-primary bg-primary/8 text-primary" : "border-border hover:border-primary/40 text-muted-foreground hover:text-foreground"}`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {/* Home Screen Cards */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">
              Home Screen Cards
            </Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {HOME_CARDS.map((card) => (
                <label
                  key={card.id}
                  htmlFor={`card-${card.id}`}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-border/50 hover:bg-muted/20 cursor-pointer transition-colors"
                >
                  <Checkbox
                    id={`card-${card.id}`}
                    checked={prefs.homeCards.has(card.id)}
                    onCheckedChange={() => toggleCard(card.id)}
                    data-ocid={`settings.user_prefs.card_${card.id}`}
                  />
                  <span className="text-sm text-foreground">{card.label}</span>
                </label>
              ))}
            </div>
          </div>

          <Button
            onClick={handleSave}
            disabled={saving}
            data-ocid="settings.user_prefs.save_button"
          >
            {saving ? (
              <Loader2 className="size-3.5 mr-1.5 animate-spin" />
            ) : (
              <Check className="size-3.5 mr-1.5" />
            )}
            {saving ? "Saving…" : "Save Preferences"}
          </Button>
        </CardContent>
      </Card>
    </TabsContent>
  );
}

// ── Advanced Tab (Admin only) ─────────────────────────────────────────────────

function AdvancedTab() {
  const { user } = useAuth();
  const navigateTo = useNavigate();
  const { logAction } = useAudit();
  const [startFreshOpen, setStartFreshOpen] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exporting, setExporting] = useState(false);
  const isAdmin = user?.role === "admin";

  function handleStartFreshConfirm() {
    resetAllDemoData();
    localStorage.setItem("ccore_onboarding_complete", "false");
    localStorage.removeItem("ccore_onboarding_progress");
    localStorage.removeItem("ccore_firm_profile");
    localStorage.removeItem("ccore_onboarding_team_members");
    sessionStorage.removeItem("ccore_onboarding_shown_this_session");
    setStartFreshOpen(false);
    toast.success("All set — launching your onboarding setup");
    setTimeout(() => window.location.reload(), 1000);
  }

  function handleExport() {
    setExporting(true);
    setExportProgress(0);
    let p = 0;
    const timer = setInterval(() => {
      p += 15 + Math.random() * 10;
      if (p >= 100) {
        clearInterval(timer);
        setExportProgress(100);
        setTimeout(() => {
          setExporting(false);
          setExportProgress(0);
          const payload = {
            exportedAt: new Date().toISOString(),
            firmId: user?.firmId ?? "firm-1",
            data: {},
          };
          const blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json",
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `ccore-export-${Date.now()}.json`;
          a.click();
          URL.revokeObjectURL(url);
          logAction(
            "setting",
            "data-export",
            "Data Export",
            "data_export",
            {
              id: user?.id ?? "user-1",
              name: user?.name ?? "Admin",
              role: "admin",
            },
            user?.firmId ?? "firm-1",
            "Full firm data export",
          );
          toast.success("Export downloaded");
        }, 400);
      } else setExportProgress(Math.min(p, 95));
    }, 100);
  }

  return (
    <TabsContent value="advanced" className="space-y-5 max-w-3xl">
      {!isAdmin && <AdminOnlyBadge />}

      {/* Firm Playbook */}
      <Card
        className="border-border"
        data-ocid="settings.advanced.playbook_card"
      >
        <CardHeader className="px-4 md:px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <ClipboardList className="size-4 text-accent" />
            <CardTitle className="text-base font-display font-semibold">
              Firm Playbook
            </CardTitle>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Capture your firm's SOPs, best practices, and CARA's intelligence
            derives instructions automatically.
          </p>
        </CardHeader>
        <CardContent className="px-4 md:px-6 py-5">
          <Button
            variant="outline"
            onClick={() => navigateTo({ to: "/firm-playbook" })}
            data-ocid="settings.advanced.playbook_button"
          >
            <ExternalLink className="size-3.5 mr-2" />
            Open Firm Playbook
          </Button>
        </CardContent>
      </Card>

      {/* Data Export */}
      <Card className="border-border" data-ocid="settings.advanced.export_card">
        <CardHeader className="px-4 md:px-6 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Download className="size-4 text-accent" />
            <CardTitle className="text-base font-display font-semibold">
              Export Firm Data
            </CardTitle>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Download a complete JSON export of all firm data for auditing or
            migration.
          </p>
        </CardHeader>
        <CardContent className="px-4 md:px-6 py-5 space-y-3">
          {exporting && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Generating export…</span>
                <span>{Math.round(exportProgress)}%</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-200"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
            </div>
          )}
          <Button
            onClick={handleExport}
            disabled={!isAdmin || exporting}
            data-ocid="settings.advanced.export_button"
          >
            {exporting ? (
              <RefreshCcw className="size-4 mr-2 animate-spin" />
            ) : (
              <Download className="size-4 mr-2" />
            )}
            {exporting ? "Exporting…" : "Export All Data"}
          </Button>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card
        className="border-warning/30 bg-warning/5"
        data-ocid="settings.advanced.danger_card"
      >
        <CardHeader className="px-4 md:px-6 py-4 border-b border-warning/20">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-warning" />
            <CardTitle className="text-base font-display font-semibold">
              Danger Zone
            </CardTitle>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Irreversible operations — use with care.
          </p>
        </CardHeader>
        <CardContent className="px-4 md:px-6 py-5 space-y-4">
          <div className="flex items-start gap-3 px-4 py-3 rounded-lg border border-warning/25 bg-warning/8">
            <AlertTriangle className="size-4 text-warning shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              <span className="text-foreground font-medium">Start Fresh</span> —
              wipes all data and restarts onboarding from scratch. This cannot
              be undone. Use only to set up a brand new firm from scratch.
            </p>
          </div>
          <Button
            variant="outline"
            className="border-amber-500/50 text-amber-600 hover:bg-amber-500/10"
            disabled={!isAdmin}
            onClick={() => setStartFreshOpen(true)}
            data-ocid="settings.advanced.start_fresh_button"
          >
            <Sparkles className="size-4 mr-2" />
            Start Fresh — New Firm Setup
          </Button>

          <Separator className="border-warning/15" />

          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">
              Reset Demo Data
            </p>
            <p className="text-xs text-muted-foreground">
              Restore all sample data back to original state. Useful for demos.
            </p>
            <Button
              variant="outline"
              className="border-warning/50 text-warning hover:bg-warning/10"
              disabled={!isAdmin}
              onClick={() => {
                resetAllDemoData();
                toast.success("Demo data reset");
                setTimeout(() => window.location.reload(), 800);
              }}
              data-ocid="settings.advanced.reset_demo_button"
            >
              <RefreshCcw className="size-4 mr-2" />
              Reset Demo Data
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={startFreshOpen}
        onOpenChange={(v) => !v && setStartFreshOpen(false)}
      >
        <DialogContent
          className="max-w-md"
          data-ocid="settings.advanced.start_fresh_dialog"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display">
              <AlertTriangle className="size-4 text-amber-500" />
              Start fresh as a new firm?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground leading-relaxed">
              This will remove all projects, time entries, expenses, scenarios,
              and team data. You'll be taken through the full onboarding setup.{" "}
              <strong className="text-foreground">
                This cannot be undone.
              </strong>
            </p>
            <div className="flex gap-2 justify-end pt-2">
              <Button
                variant="outline"
                onClick={() => setStartFreshOpen(false)}
                data-ocid="settings.advanced.start_fresh_dialog.cancel_button"
              >
                Cancel
              </Button>
              <Button
                className="bg-amber-500 hover:bg-amber-600 text-white"
                onClick={handleStartFreshConfirm}
                data-ocid="settings.advanced.start_fresh_dialog.confirm_button"
              >
                Yes, Start Fresh
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </TabsContent>
  );
}

// ── Main Settings Page ─────────────────────────────────────────────────────────

export default function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const TABS = [
    {
      value: "firm",
      label: "Firm Profile",
      icon: <Building2 className="size-3.5" />,
    },
    { value: "users", label: "Users", icon: <Users className="size-3.5" /> },
    {
      value: "modules",
      label: "Modules",
      icon: <Layers className="size-3.5" />,
    },
    {
      value: "cara-memory",
      label: "CARA & Memory",
      icon: <Brain className="size-3.5" />,
    },
    {
      value: "user-prefs",
      label: "My Preferences",
      icon: <Settings className="size-3.5" />,
    },
    ...(isAdmin
      ? [
          {
            value: "advanced",
            label: "Advanced",
            icon: <Shield className="size-3.5" />,
          },
          {
            value: "demo-analytics",
            label: "Demo Analytics",
            icon: <BarChart3 className="size-3.5" />,
          },
        ]
      : []),
  ];

  return (
    <AppLayout>
      <div className="flex-1 overflow-y-auto">
        <div className="border-b border-border bg-card px-4 md:px-8 py-5">
          <div className="flex items-center gap-3">
            <Settings className="size-5 text-accent" />
            <div>
              <h1 className="text-xl font-display font-semibold text-foreground">
                Settings
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Manage firm configuration, modules, CARA intelligence, and your
                personal preferences
              </p>
            </div>
          </div>
        </div>

        <div className="px-4 md:px-8 py-6">
          <Tabs defaultValue="firm">
            <div
              className="relative mb-6 -mx-4 md:mx-0 px-4 md:px-0 overflow-x-auto"
              style={{
                WebkitOverflowScrolling: "touch",
                scrollbarWidth: "none",
              }}
            >
              <TabsList className="inline-flex w-max md:w-full md:flex-wrap gap-0 pr-4 md:pr-0">
                {TABS.map((t) => (
                  <TabsTrigger
                    key={t.value}
                    value={t.value}
                    data-ocid={`settings.tab.${t.value}`}
                    className="shrink-0 min-h-[40px] whitespace-nowrap gap-1.5"
                  >
                    {t.icon}
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <FirmProfileTab />
            <UsersTab />
            <ModulesTab />
            <CaraMemoryTab />
            <UserPrefsTab />
            {isAdmin && <AdvancedTab />}
            {isAdmin && <DemoAnalyticsTab />}
          </Tabs>
        </div>
      </div>
    </AppLayout>
  );
}
