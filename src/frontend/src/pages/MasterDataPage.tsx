import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type BillingRateCategory,
  type ContractType,
  type Department,
  type EmployeeType,
  type ExpenseCategory,
  type MasterDataItem,
  type NonProjectTimeCategory,
  type OfficeLocation,
  type ProjectPhase,
  type ProjectType,
  type PtoType,
  type ServiceType,
  type SkillCompetency,
  useMasterData,
} from "@/contexts/MasterDataContext";
import AppLayout from "@/layouts/AppLayout";
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  ChevronRight,
  Database,
  Download,
  FileText,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Search,
  Shield,
  Tag,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";

// ── Category configuration ────────────────────────────────────────────────────

type CategoryKey =
  | "ptoTypes"
  | "employeeTypes"
  | "expenseCategories"
  | "serviceTypes"
  | "projectTypes"
  | "contractTypes"
  | "billingRateCategories"
  | "nonProjectTimeCategories"
  | "officeLocations"
  | "projectPhases"
  | "skillsCompetencies"
  | "departments";

interface CategoryConfig {
  key: CategoryKey;
  label: string;
  icon: ReactNode;
  description: string;
}

const CATEGORIES: CategoryConfig[] = [
  {
    key: "ptoTypes",
    label: "PTO Types",
    icon: <BookOpen className="size-4" />,
    description: "Leave types, accrual rates, and carry-over rules",
  },
  {
    key: "employeeTypes",
    label: "Employee Types",
    icon: <Users className="size-4" />,
    description: "Employment classifications and default settings",
  },
  {
    key: "expenseCategories",
    label: "Expense Categories",
    icon: <Wallet className="size-4" />,
    description: "Expense types, GL codes, and receipt requirements",
  },
  {
    key: "serviceTypes",
    label: "Service Types",
    icon: <Briefcase className="size-4" />,
    description: "Billable service disciplines and default rates",
  },
  {
    key: "projectTypes",
    label: "Project Types",
    icon: <Layers className="size-4" />,
    description: "Project delivery and contract billing models",
  },
  {
    key: "contractTypes",
    label: "Contract Types",
    icon: <FileText className="size-4" />,
    description: "Standard contract structures used by the firm",
  },
  {
    key: "billingRateCategories",
    label: "Billing Rate Categories",
    icon: <Tag className="size-4" />,
    description: "Staff level rates with overtime multipliers",
  },
  {
    key: "nonProjectTimeCategories",
    label: "Non-Project Time",
    icon: <Award className="size-4" />,
    description: "Internal time categories (BD, training, admin)",
  },
  {
    key: "officeLocations",
    label: "Office Locations",
    icon: <MapPin className="size-4" />,
    description: "Firm offices, addresses, and timezones",
  },
  {
    key: "projectPhases",
    label: "Project Phases",
    icon: <ChevronRight className="size-4" />,
    description: "Standard design phases and fee percentages",
  },
  {
    key: "skillsCompetencies",
    label: "Skills & Competencies",
    icon: <Shield className="size-4" />,
    description: "Team skills for resource matching and planning",
  },
  {
    key: "departments",
    label: "Departments",
    icon: <Building2 className="size-4" />,
    description: "Firm departments, heads, and cost centers",
  },
];

// ── Generic row toggle / delete helpers ──────────────────────────────────────

function useTableActions<T extends MasterDataItem>(
  items: T[],
  setItems: (fn: (p: T[]) => T[]) => void,
  label: string,
) {
  function toggleActive(id: string) {
    const item = items.find((i) => i.id === id);
    setItems((p) =>
      p.map((i) => (i.id === id ? { ...i, isActive: !i.isActive } : i)),
    );
    toast.success(
      item?.isActive ? `${label} deactivated` : `${label} activated`,
    );
  }
  function upsert(item: T) {
    setItems((p) => {
      const idx = p.findIndex((i) => i.id === item.id);
      if (idx >= 0) {
        const n = [...p];
        n[idx] = item;
        return n;
      }
      return [...p, item];
    });
    toast.success(`${label} saved`);
  }
  return { toggleActive, upsert };
}

// ── CSV helpers ───────────────────────────────────────────────────────────────

function exportToCsv<T extends object>(items: T[], filename: string) {
  if (!items.length) {
    toast.error("Nothing to export");
    return;
  }
  const headers = Object.keys(items[0]);
  const rows = items.map((i) =>
    headers
      .map((h) => JSON.stringify((i as Record<string, unknown>)[h] ?? ""))
      .join(","),
  );
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  toast.success("CSV exported");
}

// ── Modal forms ───────────────────────────────────────────────────────────────

function PtoModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: PtoType | null;
  onClose: () => void;
  onSave: (v: PtoType) => void;
}) {
  const blank: PtoType = {
    id: "",
    name: "",
    accrualRate: 80,
    carryOverAllowed: false,
    paid: true,
    isActive: true,
  };
  const [form, setForm] = useState<PtoType>(item ?? blank);
  const set = <K extends keyof PtoType>(k: K, v: PtoType[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `pto-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit PTO Type" : "New PTO Type"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.pto.input-name"
            />
          </Field>
          <Field label="Accrual Rate (hrs/year)">
            <Input
              type="number"
              value={form.accrualRate}
              onChange={(e) => set("accrualRate", +e.target.value)}
              data-ocid="master-data.pto.input-accrual"
            />
          </Field>
          <div className="flex gap-4">
            <ToggleRow
              label="Carry-Over Allowed"
              checked={form.carryOverAllowed}
              onChange={(v) => set("carryOverAllowed", v)}
            />
            <ToggleRow
              label="Paid Leave"
              checked={form.paid}
              onChange={(v) => set("paid", v)}
            />
          </div>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EmployeeTypeModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: EmployeeType | null;
  onClose: () => void;
  onSave: (v: EmployeeType) => void;
}) {
  const blank: EmployeeType = {
    id: "",
    name: "",
    defaultHoursPerWeek: 40,
    billableByDefault: true,
    isActive: true,
  };
  const [form, setForm] = useState<EmployeeType>(item ?? blank);
  const set = <K extends keyof EmployeeType>(k: K, v: EmployeeType[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `et-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Employee Type" : "New Employee Type"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.employee-type.input-name"
            />
          </Field>
          <Field label="Default Hours / Week">
            <Input
              type="number"
              value={form.defaultHoursPerWeek}
              onChange={(e) => set("defaultHoursPerWeek", +e.target.value)}
              data-ocid="master-data.employee-type.input-hours"
            />
          </Field>
          <ToggleRow
            label="Billable by Default"
            checked={form.billableByDefault}
            onChange={(v) => set("billableByDefault", v)}
          />
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ExpenseCategoryModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: ExpenseCategory | null;
  onClose: () => void;
  onSave: (v: ExpenseCategory) => void;
}) {
  const blank: ExpenseCategory = {
    id: "",
    name: "",
    requiresReceipt: true,
    billableByDefault: false,
    glCode: "",
    isActive: true,
  };
  const [form, setForm] = useState<ExpenseCategory>(item ?? blank);
  const set = <K extends keyof ExpenseCategory>(k: K, v: ExpenseCategory[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `ec-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Expense Category" : "New Expense Category"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.expense-cat.input-name"
            />
          </Field>
          <Field label="GL Code">
            <Input
              value={form.glCode}
              onChange={(e) => set("glCode", e.target.value)}
              placeholder="e.g. 6200"
              data-ocid="master-data.expense-cat.input-gl"
            />
          </Field>
          <div className="flex gap-4">
            <ToggleRow
              label="Requires Receipt"
              checked={form.requiresReceipt}
              onChange={(v) => set("requiresReceipt", v)}
            />
            <ToggleRow
              label="Billable by Default"
              checked={form.billableByDefault}
              onChange={(v) => set("billableByDefault", v)}
            />
          </div>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ServiceTypeModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: ServiceType | null;
  onClose: () => void;
  onSave: (v: ServiceType) => void;
}) {
  const blank: ServiceType = {
    id: "",
    name: "",
    billingCode: "",
    defaultRate: 150,
    isActive: true,
  };
  const [form, setForm] = useState<ServiceType>(item ?? blank);
  const set = <K extends keyof ServiceType>(k: K, v: ServiceType[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `st-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Service Type" : "New Service Type"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.service-type.input-name"
            />
          </Field>
          <Field label="Billing Code">
            <Input
              value={form.billingCode}
              onChange={(e) => set("billingCode", e.target.value)}
              placeholder="e.g. ARCH"
              data-ocid="master-data.service-type.input-code"
            />
          </Field>
          <Field label="Default Rate ($/hr)">
            <Input
              type="number"
              value={form.defaultRate}
              onChange={(e) => set("defaultRate", +e.target.value)}
              data-ocid="master-data.service-type.input-rate"
            />
          </Field>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProjectTypeModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: ProjectType | null;
  onClose: () => void;
  onSave: (v: ProjectType) => void;
}) {
  const blank: ProjectType = {
    id: "",
    name: "",
    billingModel: "",
    isActive: true,
  };
  const [form, setForm] = useState<ProjectType>(item ?? blank);
  const set = <K extends keyof ProjectType>(k: K, v: ProjectType[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `pt-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Project Type" : "New Project Type"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.project-type.input-name"
            />
          </Field>
          <Field label="Billing Model Description">
            <Input
              value={form.billingModel}
              onChange={(e) => set("billingModel", e.target.value)}
              placeholder="e.g. Hourly + expenses"
              data-ocid="master-data.project-type.input-model"
            />
          </Field>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ContractTypeModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: ContractType | null;
  onClose: () => void;
  onSave: (v: ContractType) => void;
}) {
  const blank: ContractType = {
    id: "",
    name: "",
    description: "",
    isActive: true,
  };
  const [form, setForm] = useState<ContractType>(item ?? blank);
  const set = <K extends keyof ContractType>(k: K, v: ContractType[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `ct-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Contract Type" : "New Contract Type"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.contract-type.input-name"
            />
          </Field>
          <Field label="Description">
            <Input
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              data-ocid="master-data.contract-type.input-desc"
            />
          </Field>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BillingRateModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: BillingRateCategory | null;
  onClose: () => void;
  onSave: (v: BillingRateCategory) => void;
}) {
  const blank: BillingRateCategory = {
    id: "",
    name: "",
    defaultHourlyRate: 150,
    overtimeMultiplier: 1.5,
    isActive: true,
  };
  const [form, setForm] = useState<BillingRateCategory>(item ?? blank);
  const set = <K extends keyof BillingRateCategory>(
    k: K,
    v: BillingRateCategory[K],
  ) => setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `brc-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Billing Rate" : "New Billing Rate Category"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.billing-rate.input-name"
            />
          </Field>
          <Field label="Default Hourly Rate ($)">
            <Input
              type="number"
              value={form.defaultHourlyRate}
              onChange={(e) => set("defaultHourlyRate", +e.target.value)}
              data-ocid="master-data.billing-rate.input-rate"
            />
          </Field>
          <Field label="Overtime Multiplier">
            <Input
              type="number"
              step="0.1"
              value={form.overtimeMultiplier}
              onChange={(e) => set("overtimeMultiplier", +e.target.value)}
              data-ocid="master-data.billing-rate.input-ot"
            />
          </Field>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NonProjectTimeModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: NonProjectTimeCategory | null;
  onClose: () => void;
  onSave: (v: NonProjectTimeCategory) => void;
}) {
  const blank: NonProjectTimeCategory = {
    id: "",
    name: "",
    billable: false,
    isActive: true,
  };
  const [form, setForm] = useState<NonProjectTimeCategory>(item ?? blank);
  const set = <K extends keyof NonProjectTimeCategory>(
    k: K,
    v: NonProjectTimeCategory[K],
  ) => setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `npt-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Non-Project Time" : "New Non-Project Time Category"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.non-project-time.input-name"
            />
          </Field>
          <ToggleRow
            label="Billable"
            checked={form.billable}
            onChange={(v) => set("billable", v)}
          />
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function OfficeLocationModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: OfficeLocation | null;
  onClose: () => void;
  onSave: (v: OfficeLocation) => void;
}) {
  const blank: OfficeLocation = {
    id: "",
    name: "",
    address: "",
    timezone: "America/New_York",
    phone: "",
    isActive: true,
  };
  const [form, setForm] = useState<OfficeLocation>(item ?? blank);
  const set = <K extends keyof OfficeLocation>(k: K, v: OfficeLocation[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  const timezones = [
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Phoenix",
    "Europe/London",
    "Europe/Berlin",
    "Asia/Tokyo",
  ];
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `ol-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Office Location" : "New Office Location"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.office.input-name"
            />
          </Field>
          <Field label="Address">
            <Input
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              data-ocid="master-data.office.input-address"
            />
          </Field>
          <Field label="Phone">
            <Input
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              data-ocid="master-data.office.input-phone"
            />
          </Field>
          <Field label="Timezone">
            <Select
              value={form.timezone}
              onValueChange={(v) => set("timezone", v)}
            >
              <SelectTrigger data-ocid="master-data.office.select-tz">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {timezones.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProjectPhaseModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: ProjectPhase | null;
  onClose: () => void;
  onSave: (v: ProjectPhase) => void;
}) {
  const blank: ProjectPhase = {
    id: "",
    name: "",
    standardFeePercent: 0,
    isActive: true,
  };
  const [form, setForm] = useState<ProjectPhase>(item ?? blank);
  const set = <K extends keyof ProjectPhase>(k: K, v: ProjectPhase[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `pp-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Project Phase" : "New Project Phase"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.phase.input-name"
            />
          </Field>
          <Field label="Standard % of Fee">
            <Input
              type="number"
              min={0}
              max={100}
              value={form.standardFeePercent}
              onChange={(e) => set("standardFeePercent", +e.target.value)}
              data-ocid="master-data.phase.input-fee-pct"
            />
          </Field>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SkillModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: SkillCompetency | null;
  onClose: () => void;
  onSave: (v: SkillCompetency) => void;
}) {
  const blank: SkillCompetency = {
    id: "",
    name: "",
    category: "Technical",
    isActive: true,
  };
  const [form, setForm] = useState<SkillCompetency>(item ?? blank);
  const set = <K extends keyof SkillCompetency>(k: K, v: SkillCompetency[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `sk-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Skill" : "New Skill / Competency"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.skill.input-name"
            />
          </Field>
          <Field label="Category">
            <Select
              value={form.category}
              onValueChange={(v) =>
                set("category", v as SkillCompetency["category"])
              }
            >
              <SelectTrigger data-ocid="master-data.skill.select-cat">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["Software", "Technical", "Soft"] as const).map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DepartmentModal({
  open,
  item,
  onClose,
  onSave,
}: {
  open: boolean;
  item?: Department | null;
  onClose: () => void;
  onSave: (v: Department) => void;
}) {
  const blank: Department = {
    id: "",
    name: "",
    departmentHead: "",
    costCenterCode: "",
    isActive: true,
  };
  const [form, setForm] = useState<Department>(item ?? blank);
  const set = <K extends keyof Department>(k: K, v: Department[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  function save() {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    onSave({ ...form, id: form.id || `dep-${Date.now()}` });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">
            {item ? "Edit Department" : "New Department"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <Field label="Name *">
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              data-ocid="master-data.department.input-name"
            />
          </Field>
          <Field label="Department Head">
            <Input
              value={form.departmentHead}
              onChange={(e) => set("departmentHead", e.target.value)}
              data-ocid="master-data.department.input-head"
            />
          </Field>
          <Field label="Cost Center Code">
            <Input
              value={form.costCenterCode}
              onChange={(e) => set("costCenterCode", e.target.value)}
              placeholder="e.g. ARCH-100"
              data-ocid="master-data.department.input-cc"
            />
          </Field>
          <ModalFooter onClose={onClose} onSave={save} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Shared UI micro-components ────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-foreground">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function ModalFooter({
  onClose,
  onSave,
}: { onClose: () => void; onSave: () => void }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <Button
        variant="outline"
        onClick={onClose}
        data-ocid="master-data.modal.cancel_button"
      >
        Cancel
      </Button>
      <Button onClick={onSave} data-ocid="master-data.modal.save_button">
        Save
      </Button>
    </div>
  );
}

function ActiveBadge({ active }: { active: boolean }) {
  return (
    <Badge
      variant={active ? "default" : "secondary"}
      className={`text-xs px-2 py-0.5 ${active ? "bg-success/15 text-success border-success/20" : "bg-muted text-muted-foreground"}`}
    >
      {active ? "Active" : "Inactive"}
    </Badge>
  );
}

// ── Table toolbar (search + import/export) ────────────────────────────────────

function TableToolbar({
  search,
  onSearch,
  onAdd,
  onExport,
  addLabel,
}: {
  search: string;
  onSearch: (v: string) => void;
  onAdd: () => void;
  onExport: () => void;
  addLabel: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col sm:flex-row gap-3 justify-between mb-4">
      <div className="relative flex-1 max-w-xs">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
        <Input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search…"
          className="pl-8 h-8 text-sm"
          data-ocid="master-data.search_input"
        />
      </div>
      <div className="flex gap-2 shrink-0">
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          onClick={onExport}
          data-ocid="master-data.export_button"
        >
          <Download className="size-3 mr-1" /> Export CSV
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          onClick={() => fileRef.current?.click()}
          data-ocid="master-data.import_button"
        >
          <Upload className="size-3 mr-1" /> Import
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={() => {
            toast.info("CSV import parsed (demo)");
          }}
        />
        <Button
          size="sm"
          className="h-8 text-xs"
          onClick={onAdd}
          data-ocid="master-data.add_button"
        >
          <Plus className="size-3 mr-1" /> {addLabel}
        </Button>
      </div>
    </div>
  );
}

// ── Table wrapper ─────────────────────────────────────────────────────────────

function MasterTable({
  headers,
  children,
}: { headers: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            {headers.map((h) => (
              <TableHead
                key={h}
                className="text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap"
              >
                {h}
              </TableHead>
            ))}
            <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wide text-right">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

function RowActions({
  isActive,
  onEdit,
  onToggle,
}: { isActive: boolean; onEdit: () => void; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        size="icon"
        variant="ghost"
        className="size-7"
        onClick={onEdit}
        aria-label="Edit"
        data-ocid="master-data.row.edit_button"
      >
        <Pencil className="size-3.5" />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className={`h-7 text-xs px-2 ${isActive ? "text-muted-foreground hover:text-warning" : "text-success hover:text-success"}`}
        onClick={onToggle}
        data-ocid="master-data.row.toggle"
      >
        {isActive ? "Deactivate" : "Activate"}
      </Button>
    </div>
  );
}

// ── Category panels ───────────────────────────────────────────────────────────

function PtoPanel() {
  const { ptoTypes, setPtoTypes } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PtoType | null>(null);
  const { toggleActive, upsert } = useTableActions(
    ptoTypes,
    setPtoTypes,
    "PTO type",
  );
  const filtered = ptoTypes.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(ptoTypes, "pto-types.csv")}
        addLabel="PTO Type"
      />
      <MasterTable
        headers={[
          "Name",
          "Accrual Rate (hrs/yr)",
          "Carry-Over",
          "Type",
          "Status",
        ]}
      >
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={`${!item.isActive ? "opacity-50" : ""}`}
            data-ocid={`master-data.pto.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="kpi-value">
              {item.accrualRate > 0 ? item.accrualRate : "—"}
            </TableCell>
            <TableCell>
              <Badge variant="outline" className="text-xs">
                {item.carryOverAllowed ? "Yes" : "No"}
              </Badge>
            </TableCell>
            <TableCell>
              <Badge
                variant={item.paid ? "default" : "secondary"}
                className="text-xs"
              >
                {item.paid ? "Paid" : "Unpaid"}
              </Badge>
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <PtoModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function EmployeeTypePanel() {
  const { employeeTypes, setEmployeeTypes } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeType | null>(null);
  const { toggleActive, upsert } = useTableActions(
    employeeTypes,
    setEmployeeTypes,
    "Employee type",
  );
  const filtered = employeeTypes.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(employeeTypes, "employee-types.csv")}
        addLabel="Employee Type"
      />
      <MasterTable
        headers={["Name", "Default Hrs/Week", "Billable by Default", "Status"]}
      >
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.employee-type.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="kpi-value">
              {item.defaultHoursPerWeek}
            </TableCell>
            <TableCell>
              <Badge variant="outline" className="text-xs">
                {item.billableByDefault ? "Yes" : "No"}
              </Badge>
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <EmployeeTypeModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function ExpenseCategoryPanel() {
  const { expenseCategories, setExpenseCategories } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseCategory | null>(null);
  const { toggleActive, upsert } = useTableActions(
    expenseCategories,
    setExpenseCategories,
    "Expense category",
  );
  const filtered = expenseCategories.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() =>
          exportToCsv(expenseCategories, "expense-categories.csv")
        }
        addLabel="Expense Category"
      />
      <MasterTable
        headers={["Name", "GL Code", "Requires Receipt", "Billable", "Status"]}
      >
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.expense-cat.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="font-mono text-xs text-muted-foreground">
              {item.glCode || "—"}
            </TableCell>
            <TableCell>
              <Badge variant="outline" className="text-xs">
                {item.requiresReceipt ? "Yes" : "No"}
              </Badge>
            </TableCell>
            <TableCell>
              <Badge variant="outline" className="text-xs">
                {item.billableByDefault ? "Yes" : "No"}
              </Badge>
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <ExpenseCategoryModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function ServiceTypePanel() {
  const { serviceTypes, setServiceTypes } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceType | null>(null);
  const { toggleActive, upsert } = useTableActions(
    serviceTypes,
    setServiceTypes,
    "Service type",
  );
  const filtered = serviceTypes.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(serviceTypes, "service-types.csv")}
        addLabel="Service Type"
      />
      <MasterTable
        headers={["Name", "Billing Code", "Default Rate ($/hr)", "Status"]}
      >
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.service-type.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="font-mono text-xs text-accent">
              {item.billingCode}
            </TableCell>
            <TableCell className="kpi-value">${item.defaultRate}</TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <ServiceTypeModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function ProjectTypePanel() {
  const { projectTypes, setProjectTypes } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectType | null>(null);
  const { toggleActive, upsert } = useTableActions(
    projectTypes,
    setProjectTypes,
    "Project type",
  );
  const filtered = projectTypes.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(projectTypes, "project-types.csv")}
        addLabel="Project Type"
      />
      <MasterTable headers={["Name", "Billing Model", "Status"]}>
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.project-type.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="text-muted-foreground text-sm">
              {item.billingModel}
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <ProjectTypeModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function ContractTypePanel() {
  const { contractTypes, setContractTypes } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContractType | null>(null);
  const { toggleActive, upsert } = useTableActions(
    contractTypes,
    setContractTypes,
    "Contract type",
  );
  const filtered = contractTypes.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(contractTypes, "contract-types.csv")}
        addLabel="Contract Type"
      />
      <MasterTable headers={["Name", "Description", "Status"]}>
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.contract-type.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="text-muted-foreground text-sm max-w-xs truncate">
              {item.description}
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <ContractTypeModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function BillingRatePanel() {
  const { billingRateCategories, setBillingRateCategories } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BillingRateCategory | null>(null);
  const { toggleActive, upsert } = useTableActions(
    billingRateCategories,
    setBillingRateCategories,
    "Billing rate",
  );
  const filtered = billingRateCategories.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(billingRateCategories, "billing-rates.csv")}
        addLabel="Rate Category"
      />
      <MasterTable
        headers={["Name", "Default Rate ($/hr)", "OT Multiplier", "Status"]}
      >
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.billing-rate.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="kpi-value text-success">
              ${item.defaultHourlyRate}
            </TableCell>
            <TableCell className="kpi-value">
              {item.overtimeMultiplier}×
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <BillingRateModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function NonProjectTimePanel() {
  const { nonProjectTimeCategories, setNonProjectTimeCategories } =
    useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NonProjectTimeCategory | null>(null);
  const { toggleActive, upsert } = useTableActions(
    nonProjectTimeCategories,
    setNonProjectTimeCategories,
    "Non-project time",
  );
  const filtered = nonProjectTimeCategories.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() =>
          exportToCsv(nonProjectTimeCategories, "non-project-time.csv")
        }
        addLabel="Time Category"
      />
      <MasterTable headers={["Name", "Billable", "Status"]}>
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.non-project-time.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell>
              <Badge variant="outline" className="text-xs">
                {item.billable ? "Yes" : "No"}
              </Badge>
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <NonProjectTimeModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function OfficeLocationPanel() {
  const { officeLocations, setOfficeLocations } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OfficeLocation | null>(null);
  const { toggleActive, upsert } = useTableActions(
    officeLocations,
    setOfficeLocations,
    "Office location",
  );
  const filtered = officeLocations.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(officeLocations, "offices.csv")}
        addLabel="Office"
      />
      <MasterTable headers={["Name", "Address", "Timezone", "Phone", "Status"]}>
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.office.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="text-muted-foreground text-sm max-w-xs truncate">
              {item.address}
            </TableCell>
            <TableCell className="text-muted-foreground text-xs">
              {item.timezone}
            </TableCell>
            <TableCell className="text-muted-foreground text-sm">
              {item.phone || "—"}
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <OfficeLocationModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function ProjectPhasePanel() {
  const { projectPhases, setProjectPhases } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectPhase | null>(null);
  const { toggleActive, upsert } = useTableActions(
    projectPhases,
    setProjectPhases,
    "Project phase",
  );
  const filtered = projectPhases.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(projectPhases, "project-phases.csv")}
        addLabel="Phase"
      />
      <MasterTable headers={["Name", "Standard % of Fee", "Status"]}>
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.phase.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="kpi-value">
              {item.standardFeePercent > 0
                ? `${item.standardFeePercent}%`
                : "—"}
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <ProjectPhaseModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function SkillPanel() {
  const { skillsCompetencies, setSkillsCompetencies } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SkillCompetency | null>(null);
  const { toggleActive, upsert } = useTableActions(
    skillsCompetencies,
    setSkillsCompetencies,
    "Skill",
  );
  const filtered = skillsCompetencies.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  const catColor: Record<string, string> = {
    Software: "bg-accent/15 text-accent",
    Technical: "bg-primary/15 text-primary",
    Soft: "bg-success/15 text-success",
  };
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(skillsCompetencies, "skills.csv")}
        addLabel="Skill"
      />
      <MasterTable headers={["Name", "Category", "Status"]}>
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.skill.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell>
              <Badge
                className={`text-xs border-0 ${catColor[item.category] ?? ""}`}
              >
                {item.category}
              </Badge>
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <SkillModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

function DepartmentPanel() {
  const { departments, setDepartments } = useMasterData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const { toggleActive, upsert } = useTableActions(
    departments,
    setDepartments,
    "Department",
  );
  const filtered = departments.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <TableToolbar
        search={search}
        onSearch={setSearch}
        onAdd={() => {
          setEditing(null);
          setModalOpen(true);
        }}
        onExport={() => exportToCsv(departments, "departments.csv")}
        addLabel="Department"
      />
      <MasterTable
        headers={["Name", "Department Head", "Cost Center", "Status"]}
      >
        {filtered.map((item, idx) => (
          <TableRow
            key={item.id}
            className={!item.isActive ? "opacity-50" : ""}
            data-ocid={`master-data.department.item.${idx + 1}`}
          >
            <TableCell className="font-medium text-foreground">
              {item.name}
            </TableCell>
            <TableCell className="text-muted-foreground text-sm">
              {item.departmentHead || "—"}
            </TableCell>
            <TableCell className="font-mono text-xs text-muted-foreground">
              {item.costCenterCode || "—"}
            </TableCell>
            <TableCell>
              <ActiveBadge active={item.isActive} />
            </TableCell>
            <TableCell>
              <RowActions
                isActive={item.isActive}
                onEdit={() => {
                  setEditing(item);
                  setModalOpen(true);
                }}
                onToggle={() => toggleActive(item.id)}
              />
            </TableCell>
          </TableRow>
        ))}
      </MasterTable>
      <DepartmentModal
        open={modalOpen}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSave={upsert}
      />
    </>
  );
}

// ── Panel router ──────────────────────────────────────────────────────────────

function ActivePanel({ active }: { active: CategoryKey }) {
  switch (active) {
    case "ptoTypes":
      return <PtoPanel />;
    case "employeeTypes":
      return <EmployeeTypePanel />;
    case "expenseCategories":
      return <ExpenseCategoryPanel />;
    case "serviceTypes":
      return <ServiceTypePanel />;
    case "projectTypes":
      return <ProjectTypePanel />;
    case "contractTypes":
      return <ContractTypePanel />;
    case "billingRateCategories":
      return <BillingRatePanel />;
    case "nonProjectTimeCategories":
      return <NonProjectTimePanel />;
    case "officeLocations":
      return <OfficeLocationPanel />;
    case "projectPhases":
      return <ProjectPhasePanel />;
    case "skillsCompetencies":
      return <SkillPanel />;
    case "departments":
      return <DepartmentPanel />;
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function MasterDataPage() {
  const [activeKey, setActiveKey] = useState<CategoryKey>("ptoTypes");
  const activeCat = CATEGORIES.find((c) => c.key === activeKey)!;

  return (
    <AppLayout>
      <div className="flex-1 overflow-y-auto">
        {/* Page header */}
        <div className="border-b border-border bg-card px-4 md:px-8 py-5">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center size-9 rounded-lg bg-primary/10 shrink-0">
              <Database className="size-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-semibold text-foreground">
                Master Data
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Manage all lookup lists and dropdown options used across C-CORE
                OS
              </p>
            </div>
            <div className="ml-auto hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-primary/20 bg-primary/5 text-xs">
              <Shield className="size-3.5 text-primary shrink-0" />
              <span className="font-medium text-primary">Admin only</span>
            </div>
          </div>
          {/* Industry-neutral defaults note */}
          <div className="mt-3 flex items-start gap-2 px-3 py-2.5 rounded-lg border border-accent/20 bg-accent/5 text-xs text-muted-foreground">
            <span className="text-accent shrink-0 mt-0.5">ℹ</span>
            <span>
              <span className="font-medium text-foreground">
                These are your firm's defaults.
              </span>{" "}
              Customize them to match your industry and workflow — whether
              you're in AEC, Consulting, Pharma, Biotech, Legal, or any other
              professional services field. Changes take effect immediately
              across all modules.
            </span>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden" style={{ minHeight: 0 }}>
          {/* ── Left sidebar (desktop) / horizontal tabs (mobile) ─────────── */}
          {/* Desktop sidebar */}
          <aside className="hidden md:flex flex-col w-56 shrink-0 border-r border-border bg-card overflow-y-auto">
            <nav className="p-2 space-y-0.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  data-ocid={`master-data.sidebar.${cat.key}`}
                  onClick={() => setActiveKey(cat.key)}
                  className={[
                    "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-smooth text-left",
                    activeKey === cat.key
                      ? "bg-accent/15 text-accent font-medium"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                  ].join(" ")}
                >
                  <span
                    className={
                      activeKey === cat.key
                        ? "text-accent"
                        : "text-muted-foreground"
                    }
                  >
                    {cat.icon}
                  </span>
                  <span className="truncate">{cat.label}</span>
                </button>
              ))}
            </nav>
          </aside>

          {/* Mobile horizontal scroll tabs */}
          <div
            className="md:hidden overflow-x-auto flex items-center gap-1 px-3 py-2 border-b border-border bg-card shrink-0 absolute top-[calc(var(--header-height,0px)+8.5rem)] left-0 right-0"
            style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                data-ocid={`master-data.mobile-tab.${cat.key}`}
                onClick={() => setActiveKey(cat.key)}
                className={[
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs whitespace-nowrap transition-smooth shrink-0",
                  activeKey === cat.key
                    ? "bg-accent text-accent-foreground font-medium"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                ].join(" ")}
              >
                {cat.icon}
                {cat.label}
              </button>
            ))}
          </div>

          {/* ── Main content ───────────────────────────────────────────────── */}
          <main className="flex-1 overflow-y-auto p-4 md:p-6">
            {/* Category header */}
            <div className="mb-5">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-accent">{activeCat.icon}</span>
                <h2 className="text-lg font-display font-semibold text-foreground">
                  {activeCat.label}
                </h2>
              </div>
              <p className="text-sm text-muted-foreground">
                {activeCat.description}
              </p>
            </div>

            {/* CRUD panel */}
            <div
              className="bg-card/80 backdrop-blur border border-border shadow-sm rounded-xl p-4 md:p-6"
              data-ocid={`master-data.${activeKey}.panel`}
            >
              <ActivePanel active={activeKey} />
            </div>
          </main>
        </div>
      </div>
    </AppLayout>
  );
}
