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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getEmployeeDisplay } from "@/constants/employees";
import { useAuth } from "@/contexts/AuthContext";
import type {
  AccrualMethod,
  EmploymentType,
  PTOPolicy,
  PayPeriod,
} from "@/contexts/HRContext";
import { useHR } from "@/contexts/HRContext";
import { cn } from "@/lib/utils";
import {
  Building,
  Calendar,
  Edit2,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";

const ACCRUAL_BADGE: Record<AccrualMethod, string> = {
  lump_sum: "bg-accent/15 text-accent border-accent/25",
  per_pay_period: "bg-primary/15 text-primary border-primary/25",
  anniversary: "bg-success/15 text-success border-success/25",
};

const ACCRUAL_LABEL: Record<AccrualMethod, string> = {
  lump_sum: "Lump Sum",
  per_pay_period: "Per Pay Period",
  anniversary: "Anniversary",
};

const PAY_PERIOD_LABEL: Record<PayPeriod, string> = {
  weekly: "Weekly",
  biweekly: "Biweekly",
  monthly: "Monthly",
};

const EMP_TYPE_LABEL: Record<EmploymentType, string> = {
  full_time: "Full-Time",
  part_time: "Part-Time",
  contractor: "Contractor",
  subcontractor: "Subcontractor",
};

const PTO_TYPES_OPTIONS = [
  "Vacation",
  "Sick",
  "Personal",
  "Bereavement",
  "Jury Duty",
  "Unpaid",
];
const EMP_TYPES_OPTIONS: EmploymentType[] = [
  "full_time",
  "part_time",
  "contractor",
  "subcontractor",
];

function PolicyFormModal({
  open,
  onClose,
  initialPolicy,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initialPolicy?: PTOPolicy;
  onSave: (data: Omit<PTOPolicy, "id" | "createdAt" | "updatedAt">) => void;
}) {
  const { user } = useAuth();

  const [name, setName] = useState(initialPolicy?.name ?? "");
  const [description, setDescription] = useState(
    initialPolicy?.description ?? "",
  );
  const [accrualMethod, setAccrualMethod] = useState<AccrualMethod>(
    initialPolicy?.accrualMethod ?? "per_pay_period",
  );
  const [accrualRateHours, setAccrualRateHours] = useState(
    String(initialPolicy?.accrualRateHours ?? ""),
  );
  const [payPeriod, setPayPeriod] = useState<PayPeriod>(
    initialPolicy?.payPeriod ?? "monthly",
  );
  const [annualAllotmentHours, setAnnualAllotmentHours] = useState(
    String(initialPolicy?.annualAllotmentHours ?? ""),
  );
  const [carryOverMaxHours, setCarryOverMaxHours] = useState(
    String(initialPolicy?.carryOverMaxHours ?? "0"),
  );
  const [carryOverExpiryMonth, setCarryOverExpiryMonth] = useState(
    String(initialPolicy?.carryOverExpiryMonth ?? "3"),
  );
  const [negativePtoAllowed, setNegativePtoAllowed] = useState(
    initialPolicy?.negativePtoAllowed ?? false,
  );
  const [selectedPtoTypes, setSelectedPtoTypes] = useState<string[]>(
    initialPolicy?.ptoTypes ?? ["Vacation", "Sick"],
  );
  const [selectedEmpTypes, setSelectedEmpTypes] = useState<EmploymentType[]>(
    initialPolicy?.employmentTypes ?? ["full_time"],
  );

  function togglePtoType(type: string) {
    setSelectedPtoTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  }

  function toggleEmpType(type: EmploymentType) {
    setSelectedEmpTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  }

  const isValid =
    name.trim() &&
    annualAllotmentHours &&
    selectedPtoTypes.length > 0 &&
    selectedEmpTypes.length > 0;

  function handleSave() {
    if (!isValid) return;
    onSave({
      name: name.trim(),
      description: description.trim(),
      accrualMethod,
      accrualRateHours: Number.parseFloat(accrualRateHours) || 0,
      payPeriod,
      annualAllotmentHours: Number.parseFloat(annualAllotmentHours),
      carryOverMaxHours: Number.parseFloat(carryOverMaxHours) || 0,
      carryOverExpiryMonth: Number.parseInt(carryOverExpiryMonth) || 3,
      negativePtoAllowed,
      ptoTypes: selectedPtoTypes,
      employmentTypes: selectedEmpTypes,
      createdBy: user?.id ?? "unknown",
    });
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      {/* Full-screen on mobile, constrained on desktop */}
      <DialogContent className="w-full max-w-lg mx-0 sm:mx-auto h-full sm:h-auto sm:max-h-[90vh] overflow-y-auto rounded-none sm:rounded-lg">
        <DialogHeader>
          <DialogTitle>
            {initialPolicy ? "Edit PTO Policy" : "Create PTO Policy"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="policy-name-input">Policy Name</Label>
            <Input
              id="policy-name-input"
              placeholder="e.g. Standard Full-Time PTO"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-ocid="input-policy-name"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="policy-desc-input">Description</Label>
            <Textarea
              id="policy-desc-input"
              placeholder="Brief description of this policy..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          {/* Single column on mobile, 2-col on sm+ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="policy-accrual-select">Accrual Method</Label>
              <Select
                value={accrualMethod}
                onValueChange={(v) => setAccrualMethod(v as AccrualMethod)}
              >
                <SelectTrigger
                  id="policy-accrual-select"
                  className="min-h-[44px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lump_sum">Lump Sum (Annual)</SelectItem>
                  <SelectItem value="per_pay_period">Per Pay Period</SelectItem>
                  <SelectItem value="anniversary">Anniversary</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="policy-pay-period-select">Pay Period</Label>
              <Select
                value={payPeriod}
                onValueChange={(v) => setPayPeriod(v as PayPeriod)}
              >
                <SelectTrigger
                  id="policy-pay-period-select"
                  className="min-h-[44px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="biweekly">Biweekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="policy-annual-hrs">
                Annual Allotment (hours)
              </Label>
              <Input
                id="policy-annual-hrs"
                type="number"
                min="0"
                placeholder="e.g. 160"
                value={annualAllotmentHours}
                onChange={(e) => setAnnualAllotmentHours(e.target.value)}
                data-ocid="input-policy-annual"
                className="min-h-[44px]"
              />
            </div>
            {accrualMethod === "per_pay_period" && (
              <div className="space-y-1.5">
                <Label htmlFor="policy-accrual-rate">
                  Accrual Rate (hrs/period)
                </Label>
                <Input
                  id="policy-accrual-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 13.33"
                  value={accrualRateHours}
                  onChange={(e) => setAccrualRateHours(e.target.value)}
                  data-ocid="input-policy-accrual-rate"
                  className="min-h-[44px]"
                />
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="policy-carryover">
                Carry-Over Max (hours, 0 = none)
              </Label>
              <Input
                id="policy-carryover"
                type="number"
                min="0"
                placeholder="e.g. 40"
                value={carryOverMaxHours}
                onChange={(e) => setCarryOverMaxHours(e.target.value)}
                data-ocid="input-policy-carryover"
                className="min-h-[44px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="policy-expiry-month-select">
                Carry-Over Expiry Month
              </Label>
              <Select
                value={carryOverExpiryMonth}
                onValueChange={setCarryOverExpiryMonth}
              >
                <SelectTrigger
                  id="policy-expiry-month-select"
                  className="min-h-[44px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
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
                  ].map((m, i) => (
                    <SelectItem key={m} value={String(i + 1)}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border min-h-[56px]">
            <div>
              <p className="text-sm font-medium text-foreground">
                Allow Negative Balance
              </p>
              <p className="text-xs text-muted-foreground">
                Employees can go below 0h PTO
              </p>
            </div>
            <Switch
              id="policy-negative-pto"
              checked={negativePtoAllowed}
              onCheckedChange={setNegativePtoAllowed}
              data-ocid="toggle-negative-pto"
            />
          </div>
          {/* PTO Types */}
          <div className="space-y-2">
            <Label>PTO Types Covered</Label>
            <div className="flex flex-wrap gap-2">
              {PTO_TYPES_OPTIONS.map((type) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => togglePtoType(type)}
                  className={cn(
                    "px-3 py-2 rounded-full text-xs border transition-colors min-h-[36px]",
                    selectedPtoTypes.includes(type)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-muted text-muted-foreground border-border hover:border-primary/50",
                  )}
                  data-ocid={`toggle-pto-type-${type.toLowerCase()}`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
          {/* Employment Types */}
          <div className="space-y-2">
            <Label>Employment Types</Label>
            <div className="flex flex-wrap gap-2">
              {EMP_TYPES_OPTIONS.map((type) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => toggleEmpType(type)}
                  className={cn(
                    "px-3 py-2 rounded-full text-xs border transition-colors min-h-[36px]",
                    selectedEmpTypes.includes(type)
                      ? "bg-accent text-accent-foreground border-accent"
                      : "bg-muted text-muted-foreground border-border hover:border-accent/50",
                  )}
                  data-ocid={`toggle-emp-type-${type}`}
                >
                  {EMP_TYPE_LABEL[type]}
                </button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter className="flex-col sm:flex-row gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={!isValid}
            data-ocid="btn-policy-save"
            className="w-full sm:w-auto min-h-[44px]"
          >
            {initialPolicy ? "Save Changes" : "Create Policy"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Policy Card ─────────────────────────────────────────────────────────────────

function PolicyCard({
  policy,
  assignedCount,
  assignedEmployeeNames,
  canEdit,
  onEdit,
  onDelete,
}: {
  policy: PTOPolicy;
  assignedCount: number;
  assignedEmployeeNames: string[];
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <Card className="bg-card border-border hover:border-accent/40 transition-colors duration-200">
        <CardHeader className="pb-3 px-4 md:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <CardTitle className="text-base font-semibold text-foreground">
                {policy.name}
              </CardTitle>
              {policy.description && (
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                  {policy.description}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge
                className={cn(
                  "text-xs border",
                  ACCRUAL_BADGE[policy.accrualMethod],
                )}
              >
                {ACCRUAL_LABEL[policy.accrualMethod]}
              </Badge>
              {canEdit && (
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground"
                    onClick={onEdit}
                    data-ocid={`btn-edit-policy-${policy.id}`}
                    aria-label="Edit policy"
                  >
                    <Edit2 className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-9 w-9 p-0 text-muted-foreground hover:text-destructive"
                    onClick={onDelete}
                    data-ocid={`btn-delete-policy-${policy.id}`}
                    aria-label="Delete policy"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 px-4 md:px-6">
          {/* Stats Row */}
          <div className="grid grid-cols-3 gap-3">
            <div className="text-center p-2 rounded-lg bg-muted/40">
              <div className="text-xl font-bold font-display text-foreground">
                {policy.annualAllotmentHours}h
              </div>
              <div className="text-xs text-muted-foreground">Annual</div>
            </div>
            <div className="text-center p-2 rounded-lg bg-muted/40">
              <div className="text-xl font-bold font-display text-foreground">
                {policy.carryOverMaxHours}h
              </div>
              <div className="text-xs text-muted-foreground">Carry-Over</div>
            </div>
            <div className="text-center p-2 rounded-lg bg-muted/40">
              <div className="text-xl font-bold font-display text-foreground">
                {assignedCount}
              </div>
              <div className="text-xs text-muted-foreground">Assigned</div>
            </div>
          </div>

          {/* Details */}
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <Calendar className="size-3 text-muted-foreground" />
              <span>{PAY_PERIOD_LABEL[policy.payPeriod]}</span>
            </div>
            {policy.accrualMethod === "per_pay_period" && (
              <div className="flex items-center gap-1">
                <RefreshCw className="size-3 text-muted-foreground" />
                <span>{policy.accrualRateHours}h/period</span>
              </div>
            )}
            <div className="flex items-center gap-1">
              <Building className="size-3 text-muted-foreground" />
              <span>Expires month {policy.carryOverExpiryMonth}</span>
            </div>
            {policy.negativePtoAllowed && (
              <span className="text-warning">Negative PTO allowed</span>
            )}
          </div>

          {/* PTO Types */}
          <div className="flex flex-wrap gap-1">
            {policy.ptoTypes.map((t) => (
              <span
                key={t}
                className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs"
              >
                {t}
              </span>
            ))}
          </div>

          {/* Employment Types */}
          <div className="flex items-center gap-2">
            <Users className="size-3.5 text-muted-foreground" />
            <div className="flex gap-1 flex-wrap">
              {policy.employmentTypes.map((et) => (
                <span
                  key={et}
                  className="text-xs text-muted-foreground capitalize"
                >
                  {EMP_TYPE_LABEL[et]}
                </span>
              ))}
            </div>
          </div>

          {/* Avatar stack of assigned employees */}
          {assignedEmployeeNames.length > 0 && (
            <div className="flex items-center gap-2 pt-1 border-t border-border/50">
              <div className="flex items-center -space-x-1.5">
                {assignedEmployeeNames.slice(0, 3).map((name, idx) => {
                  const colors = [
                    "bg-primary/20 text-primary",
                    "bg-accent/20 text-accent",
                    "bg-success/20 text-success",
                  ];
                  return (
                    <div
                      key={name}
                      title={name}
                      className={`size-6 rounded-full flex items-center justify-center text-[10px] font-bold ring-2 ring-card ${colors[idx % colors.length]}`}
                    >
                      {name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)}
                    </div>
                  );
                })}
                {assignedEmployeeNames.length > 3 && (
                  <div className="size-6 rounded-full flex items-center justify-center text-[10px] font-bold ring-2 ring-card bg-muted text-muted-foreground">
                    +{assignedEmployeeNames.length - 3}
                  </div>
                )}
              </div>
              <span className="text-xs text-muted-foreground">
                {assignedCount} employee{assignedCount !== 1 ? "s" : ""} on this
                policy
              </span>
            </div>
          )}
          {assignedCount === 0 && (
            <div className="pt-1 border-t border-border/50">
              <span className="text-xs text-muted-foreground italic">
                No employees assigned yet — assign from the Employees tab
              </span>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ─── Main PTOPoliciesTab ──────────────────────────────────────────────────────────

export function HRPTOPoliciesTab() {
  const {
    policies,
    employeeProfiles,
    createPolicy,
    updatePolicy,
    deletePolicy,
  } = useHR();
  const { user } = useAuth();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<PTOPolicy | null>(null);

  const canManage = user?.role === "admin" || user?.role === "project_manager";

  function handleCreate(
    data: Omit<PTOPolicy, "id" | "createdAt" | "updatedAt">,
  ) {
    createPolicy(data);
    setShowCreateModal(false);
  }

  function handleUpdate(
    data: Omit<PTOPolicy, "id" | "createdAt" | "updatedAt">,
  ) {
    if (!editingPolicy) return;
    updatePolicy(editingPolicy.id, data);
    setEditingPolicy(null);
  }

  function handleDelete(id: string) {
    deletePolicy(id);
  }

  function countAssigned(policyId: string) {
    return employeeProfiles.filter((ep) => ep.ptoPolicy === policyId).length;
  }

  function getAssignedEmployeeNames(policyId: string) {
    return employeeProfiles
      .filter((ep) => ep.ptoPolicy === policyId)
      .map((ep) => getEmployeeDisplay(ep.userId).name);
  }

  return (
    <div className="p-4 md:p-6 space-y-5">
      {/* Header — stacked on mobile, row on desktop */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            PTO Policies
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Create and manage accrual policies for your team. Assign policies to
            individual employees from the{" "}
            <span className="font-medium text-foreground">Employees</span> tab.
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {policies.length} polic{policies.length !== 1 ? "ies" : "y"} defined
            · {employeeProfiles.length} employees across all policies
          </p>
        </div>
        {canManage && (
          <Button
            onClick={() => setShowCreateModal(true)}
            className="text-sm w-full sm:w-auto min-h-[44px]"
            data-ocid="btn-create-policy"
          >
            <Plus className="size-4 mr-2" />
            Create Policy
          </Button>
        )}
      </div>

      {/* Policies Grid — 1 col on mobile, 2 col on lg, 3 col on xl */}
      {policies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Calendar className="size-16 text-muted-foreground mb-4" />
          <p className="text-lg font-semibold text-foreground mb-1">
            No PTO policies yet
          </p>
          <p className="text-sm text-muted-foreground">
            Create your first policy to get started
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
          {policies.map((policy) => (
            <PolicyCard
              key={policy.id}
              policy={policy}
              assignedCount={countAssigned(policy.id)}
              assignedEmployeeNames={getAssignedEmployeeNames(policy.id)}
              canEdit={canManage}
              onEdit={() => setEditingPolicy(policy)}
              onDelete={() => handleDelete(policy.id)}
            />
          ))}
        </div>
      )}

      {/* Create Modal */}
      <PolicyFormModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSave={handleCreate}
      />

      {/* Edit Modal */}
      {editingPolicy && (
        <PolicyFormModal
          open
          onClose={() => setEditingPolicy(null)}
          initialPolicy={editingPolicy}
          onSave={handleUpdate}
        />
      )}
    </div>
  );
}
