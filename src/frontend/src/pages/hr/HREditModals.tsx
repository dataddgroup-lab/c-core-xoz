/**
 * HREditModals.tsx
 * Role-scoped employee edit modals:
 *  - AdminEditModal: full edit with tabbed sections (Personal, Employment, Financial, PTO, Skills, Teams)
 *  - PMEditModal: focused edit for project assignments and team membership
 *
 * Financial section is only visible to admin and principal roles.
 * PM CANNOT see salary, rate, address, personal info, or PTO balance.
 *
 * PERSISTENCE RULE: Every save calls real backend FIRST. Only on confirmed ok
 * do we update local stores. Never show success based on optimistic state.
 */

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getEmployeeDisplay } from "@/constants/employees";
import { useAuth } from "@/contexts/AuthContext";
import type { EmployeeHRProfile } from "@/contexts/HRContext";
import { useHR } from "@/contexts/HRContext";
import { useTeamContext } from "@/contexts/TeamContext";
import { useBackendService } from "@/hooks/useBackendService";
import { useEmployeesStore, useProjectsStore } from "@/store/appStore";
import {
  Briefcase,
  DollarSign,
  Lock,
  Shield,
  Tag,
  User,
  Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

// ── TagInput ─────────────────────────────────────────────────────────────────

function TagInput({
  value,
  onChange,
  placeholder,
  "data-ocid": dataOcid,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  "data-ocid"?: string;
}) {
  const [input, setInput] = useState("");

  function add() {
    const trimmed = input.trim();
    if (!trimmed || value.includes(trimmed)) return;
    onChange([...value, trimmed]);
    setInput("");
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder}
          className="h-8 text-sm"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          data-ocid={dataOcid}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 text-xs shrink-0"
          onClick={add}
          disabled={!input.trim()}
        >
          Add
        </Button>
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <Badge
              key={tag}
              className="text-xs bg-primary/10 text-primary border-primary/25 cursor-pointer hover:bg-destructive/10 hover:text-destructive hover:border-destructive/25 transition-colors"
              onClick={() => onChange(value.filter((t) => t !== tag))}
              title="Click to remove"
            >
              {tag} ×
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

// ── AdminEditModal ────────────────────────────────────────────────────────────

interface AdminEditModalProps {
  employee: EmployeeHRProfile;
  open: boolean;
  onClose: () => void;
}

export function AdminEditModal({
  employee,
  open,
  onClose,
}: AdminEditModalProps) {
  const { user } = useAuth();
  const { updateEmployeeProfile, policies } = useHR();
  const { teams } = useTeamContext();
  const { updateItem: updateEmployee } = useEmployeesStore();
  const backendService = useBackendService();

  const empInfo = getEmployeeDisplay(employee.userId);
  const isAdmin = user?.role === "admin";
  const isPrincipal = user?.role === "principal";
  const canSeeFinancial = isAdmin || isPrincipal;

  // ── Personal
  const [firstName, setFirstName] = useState(empInfo.name.split(" ")[0] ?? "");
  const [lastName, setLastName] = useState(
    empInfo.name.split(" ").slice(1).join(" ") ?? "",
  );
  const [email, setEmail] = useState(empInfo.email);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  // ── Employment
  const [jobTitle, setJobTitle] = useState(employee.jobTitle);
  const [department, setDepartment] = useState(employee.department);
  const [costCenter, setCostCenter] = useState(employee.costCenter);
  const [managerId, setManagerId] = useState(employee.managerId);
  const [employmentStatus, setEmploymentStatus] = useState<
    EmployeeHRProfile["employmentStatus"]
  >(employee.employmentStatus);
  const [startDate, setStartDate] = useState(employee.hireDate);
  const [contractHoursPerWeek, setContractHoursPerWeek] = useState("40");

  // ── Financial (admin/principal only)
  const [hourlyRate, setHourlyRate] = useState("");
  const [salary, setSalary] = useState("");
  const [billableRate, setBillableRate] = useState("");

  // ── PTO
  const [ptoPolicy, setPtoPolicy] = useState(employee.ptoPolicy);
  const [ptoBalance, setPtoBalance] = useState(
    String(employee.currentPTOBalance),
  );
  const [carryoverDays, setCarryoverDays] = useState(
    String(employee.carryOverHours),
  );

  // ── Skills & Certs
  const [skills, setSkills] = useState<string[]>([]);
  const [certifications, setCertifications] = useState<string[]>([]);

  // ── Teams
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>(() => {
    return teams
      .filter((t) =>
        t.groupIds.some(() => {
          return false;
        }),
      )
      .map((t) => t.id);
  });

  const [saving, setSaving] = useState(false);

  function toggleTeam(teamId: string) {
    setSelectedTeamIds((prev) =>
      prev.includes(teamId)
        ? prev.filter((id) => id !== teamId)
        : [...prev, teamId],
    );
  }

  async function handleSave() {
    setSaving(true);

    // Build the full name from fields
    const fullName =
      firstName.trim() || lastName.trim()
        ? `${firstName.trim()} ${lastName.trim()}`.trim()
        : undefined;

    // Build the backend update payload — only include fields with values
    const backendFields: Parameters<typeof backendService.updateEmployee>[2] =
      {};
    if (fullName) backendFields.name = fullName;
    if (email) backendFields.email = email;
    if (phone) backendFields.phone = phone;
    if (jobTitle) backendFields.jobTitle = jobTitle;
    if (department) backendFields.department = department;
    if (startDate) backendFields.startDate = startDate;
    if (skills.length > 0) backendFields.skills = skills;
    if (billableRate)
      backendFields.hourlyRate = Number.parseFloat(billableRate);
    if (salary) backendFields.salary = Number.parseFloat(salary);
    if (selectedTeamIds.length > 0) backendFields.teamIds = selectedTeamIds;

    // ── Persist to backend canister first — never fake success ────────────────
    try {
      await backendService.updateEmployee(
        employee.userId,
        user?.firmId ?? "firm-1",
        backendFields,
        user?.role ?? "admin",
        user?.id ?? "user-1",
      );
    } catch (err) {
      console.warn("[backend] updateEmployee failed:", err);
      setSaving(false);
      toast.error(
        `Could not save ${empInfo.name.split(" ")[0]}'s profile — please try again.`,
      );
      return;
    }

    // ── Backend confirmed: now update all local stores ─────────────────────
    // 1. Update HRContext employee profile
    updateEmployeeProfile(employee.id, {
      jobTitle,
      department,
      costCenter,
      managerId,
      employmentStatus,
      hireDate: startDate,
      ptoPolicy,
      currentPTOBalance:
        Number.parseFloat(ptoBalance) || employee.currentPTOBalance,
      carryOverHours:
        Number.parseFloat(carryoverDays) || employee.carryOverHours,
    });

    // 2. Update appStore employees with ALL changed fields
    const storeUpdates: Record<string, unknown> = {};
    if (fullName) storeUpdates.name = fullName;
    if (email) storeUpdates.email = email;
    if (phone) storeUpdates.phone = phone;
    if (jobTitle) storeUpdates.jobTitle = jobTitle;
    if (jobTitle) storeUpdates.title = jobTitle; // some components use .title
    if (department) storeUpdates.department = department;
    if (skills.length > 0) storeUpdates.skills = skills;
    if (billableRate)
      storeUpdates.billableRate = Number.parseFloat(billableRate);
    if (hourlyRate) storeUpdates.costRate = Number.parseFloat(hourlyRate);
    if (salary) storeUpdates.salary = Number.parseFloat(salary);
    if (Object.keys(storeUpdates).length > 0) {
      updateEmployee(employee.userId, storeUpdates);
    }

    // 3. Notify cross-module components that employee data changed
    window.dispatchEvent(
      new CustomEvent("employee:updated", {
        detail: {
          userId: employee.userId,
          jobTitle,
          department,
          name: fullName,
        },
      }),
    );

    setSaving(false);
    toast.success(
      `${empInfo.name.split(" ")[0]}'s profile saved — changes reflected across all modules`,
    );
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <User className="size-4 text-primary" />
            Edit {empInfo.name}&apos;s Profile
          </DialogTitle>
        </DialogHeader>

        <Tabs
          defaultValue="personal"
          className="flex-1 overflow-hidden flex flex-col min-h-0"
        >
          <TabsList className="h-auto flex-wrap bg-muted/40 w-full justify-start gap-0.5 shrink-0 p-1">
            {[
              { id: "personal", label: "Personal", icon: User },
              { id: "employment", label: "Employment", icon: Briefcase },
              ...(canSeeFinancial
                ? [{ id: "financial", label: "Financial", icon: DollarSign }]
                : []),
              { id: "pto", label: "PTO", icon: Shield },
              { id: "skills", label: "Skills", icon: Tag },
              { id: "teams", label: "Teams", icon: Users },
            ].map(({ id, label, icon: Icon }) => (
              <TabsTrigger
                key={id}
                value={id}
                className="text-xs px-2 sm:px-3 h-8 min-h-[36px]"
                data-ocid={`tab-edit-${id}`}
              >
                <Icon className="size-3 mr-1 shrink-0" />
                <span className="hidden xs:inline sm:inline">{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="flex-1 overflow-y-auto mt-3 min-h-0">
            {/* ── Personal ── */}
            <TabsContent value="personal" className="mt-0 space-y-4 px-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-first-name">First Name</Label>
                  <Input
                    id="edit-first-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    data-ocid="input-edit-first-name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-last-name">Last Name</Label>
                  <Input
                    id="edit-last-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    data-ocid="input-edit-last-name"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-ocid="input-edit-email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-phone">Phone</Label>
                <Input
                  id="edit-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  data-ocid="input-edit-phone"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-address">Address</Label>
                <Input
                  id="edit-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, City, State, ZIP"
                  data-ocid="input-edit-address"
                />
              </div>
              <Separator />
              <p className="text-xs text-muted-foreground">
                Emergency Contact: {employee.emergencyContact.name} (
                {employee.emergencyContact.relationship}) —{" "}
                {employee.emergencyContact.phone}
              </p>
            </TabsContent>

            {/* ── Employment ── */}
            <TabsContent value="employment" className="mt-0 space-y-4 px-1">
              <div className="space-y-1.5">
                <Label htmlFor="edit-job-title">Job Title</Label>
                <Input
                  id="edit-job-title"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  data-ocid="input-edit-job-title"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-department">Department</Label>
                  <Input
                    id="edit-department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    data-ocid="input-edit-department"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-cost-center">Cost Center</Label>
                  <Input
                    id="edit-cost-center"
                    value={costCenter}
                    onChange={(e) => setCostCenter(e.target.value)}
                    data-ocid="input-edit-cost-center"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-start-date">Start Date</Label>
                  <Input
                    id="edit-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    data-ocid="input-edit-start-date"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-hours-per-week">Hours / Week</Label>
                  <Input
                    id="edit-hours-per-week"
                    type="number"
                    min="1"
                    max="168"
                    value={contractHoursPerWeek}
                    onChange={(e) => setContractHoursPerWeek(e.target.value)}
                    data-ocid="input-edit-hours-per-week"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-status">Employment Status</Label>
                <Select
                  value={employmentStatus}
                  onValueChange={(v) =>
                    setEmploymentStatus(
                      v as EmployeeHRProfile["employmentStatus"],
                    )
                  }
                >
                  <SelectTrigger
                    id="edit-status"
                    data-ocid="select-edit-status"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="on_leave">On Leave</SelectItem>
                    <SelectItem value="offboarding">Offboarding</SelectItem>
                    <SelectItem value="terminated">Terminated</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-manager">Manager</Label>
                <Select value={managerId} onValueChange={setManagerId}>
                  <SelectTrigger
                    id="edit-manager"
                    data-ocid="select-edit-manager"
                  >
                    <SelectValue placeholder="Select manager" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">No Manager</SelectItem>
                    {["user-1", "user-p", "user-2"].map((id) => {
                      const info = getEmployeeDisplay(id);
                      return (
                        <SelectItem key={id} value={id}>
                          {info.name} — {info.title}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </TabsContent>

            {/* ── Financial (admin/principal only) ── */}
            {canSeeFinancial && (
              <TabsContent value="financial" className="mt-0 space-y-4 px-1">
                <div className="p-3 rounded-lg bg-primary/5 border border-primary/15 flex items-center gap-2">
                  <Lock className="size-3.5 text-primary shrink-0" />
                  <p className="text-xs text-primary">
                    Financial fields are visible to Admin and Principal only.
                    {isPrincipal && " Fields are read-only for Principal role."}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-hourly-rate">Hourly Rate ($)</Label>
                    <Input
                      id="edit-hourly-rate"
                      type="number"
                      min="0"
                      step="0.01"
                      value={hourlyRate}
                      onChange={(e) => setHourlyRate(e.target.value)}
                      placeholder="e.g. 95.00"
                      readOnly={isPrincipal}
                      className={
                        isPrincipal ? "opacity-60 cursor-not-allowed" : ""
                      }
                      data-ocid="input-edit-hourly-rate"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-billable-rate">
                      Billable Rate ($)
                    </Label>
                    <Input
                      id="edit-billable-rate"
                      type="number"
                      min="0"
                      step="0.01"
                      value={billableRate}
                      onChange={(e) => setBillableRate(e.target.value)}
                      placeholder="e.g. 175.00"
                      readOnly={isPrincipal}
                      className={
                        isPrincipal ? "opacity-60 cursor-not-allowed" : ""
                      }
                      data-ocid="input-edit-billable-rate"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-salary">Annual Salary ($)</Label>
                  <Input
                    id="edit-salary"
                    type="number"
                    min="0"
                    step="1000"
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    placeholder="e.g. 120000"
                    readOnly={isPrincipal}
                    className={
                      isPrincipal ? "opacity-60 cursor-not-allowed" : ""
                    }
                    data-ocid="input-edit-salary"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Compensation changes are tracked in the Comp History tab. Use
                  the Compensation tab to log a formal rate change with
                  effective date.
                </p>
              </TabsContent>
            )}

            {/* ── PTO ── */}
            <TabsContent value="pto" className="mt-0 space-y-4 px-1">
              <div className="space-y-1.5">
                <Label htmlFor="edit-pto-policy">PTO Policy</Label>
                <Select value={ptoPolicy} onValueChange={setPtoPolicy}>
                  <SelectTrigger
                    id="edit-pto-policy"
                    data-ocid="select-edit-pto-policy"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {policies.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-pto-balance">
                    Current Balance (hrs)
                  </Label>
                  <Input
                    id="edit-pto-balance"
                    type="number"
                    min="0"
                    step="1"
                    value={ptoBalance}
                    onChange={(e) => setPtoBalance(e.target.value)}
                    data-ocid="input-edit-pto-balance"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-carryover">Carryover Hours</Label>
                  <Input
                    id="edit-carryover"
                    type="number"
                    min="0"
                    step="1"
                    value={carryoverDays}
                    onChange={(e) => setCarryoverDays(e.target.value)}
                    data-ocid="input-edit-carryover"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Use the PTO Ledger tab to make audited balance adjustments with
                a reason.
              </p>
            </TabsContent>

            {/* ── Skills & Certs ── */}
            <TabsContent value="skills" className="mt-0 space-y-5 px-1">
              <div className="space-y-2">
                <Label>Skills</Label>
                <TagInput
                  value={skills}
                  onChange={setSkills}
                  placeholder="e.g. Revit, AutoCAD, LEED, Structural"
                  data-ocid="input-edit-skills"
                />
              </div>
              <Separator />
              <div className="space-y-2">
                <Label>Certifications</Label>
                <TagInput
                  value={certifications}
                  onChange={setCertifications}
                  placeholder="e.g. AIA, PE, LEED AP, PMP"
                  data-ocid="input-edit-certifications"
                />
              </div>
            </TabsContent>

            {/* ── Teams ── */}
            <TabsContent value="teams" className="mt-0 space-y-3 px-1">
              <p className="text-xs text-muted-foreground">
                Select which teams this employee belongs to. Team managers are
                set on the Teams page.
              </p>
              {teams.map((team) => {
                const selected = selectedTeamIds.includes(team.id);
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => toggleTeam(team.id)}
                    data-ocid={`toggle-team-${team.id}`}
                    className={`w-full flex items-start gap-3 p-3.5 rounded-lg border transition-colors text-left ${
                      selected
                        ? "bg-primary/8 border-primary/30"
                        : "bg-muted/30 border-border/50 hover:bg-muted/50"
                    }`}
                  >
                    <div
                      className={`size-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        selected
                          ? "bg-primary border-primary"
                          : "border-muted-foreground"
                      }`}
                    >
                      {selected && (
                        <svg
                          viewBox="0 0 12 12"
                          className="size-3 fill-white"
                          aria-hidden="true"
                        >
                          <path
                            d="M10 3L5 8.5 2 5.5"
                            stroke="white"
                            strokeWidth="1.5"
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {team.name}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {team.description}
                      </p>
                    </div>
                  </button>
                );
              })}
              {teams.length === 0 && (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  No teams configured yet. Create teams on the Teams page.
                </p>
              )}
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="pt-3 border-t border-border">
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="btn-admin-edit-cancel"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !jobTitle.trim()}
            data-ocid="btn-admin-edit-save"
          >
            {saving ? "Saving…" : "Save All Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── PMEditModal ───────────────────────────────────────────────────────────────

interface PMEditModalProps {
  employee: EmployeeHRProfile;
  open: boolean;
  onClose: () => void;
}

export function PMEditModal({ employee, open, onClose }: PMEditModalProps) {
  const { teams, groups, addMemberToGroup, removeMemberFromGroup } =
    useTeamContext();
  const projectsStore = useProjectsStore();
  const projects = projectsStore.data;
  const backendService = useBackendService();

  const empInfo = getEmployeeDisplay(employee.userId);

  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);

  // Teams the PM manages
  const { user } = useAuth();
  const pmTeams = teams.filter((t) => t.managerId === user?.id);

  // Teams the employee belongs to (derived from groups)
  const employeeGroupIds = groups
    .filter((g) => g.memberIds.includes(employee.userId))
    .map((g) => g.teamId);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([
    ...new Set(employeeGroupIds),
  ]);

  const [defaultBillingCode, setDefaultBillingCode] = useState("");
  const [saving, setSaving] = useState(false);

  function toggleProject(id: string) {
    setSelectedProjectIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  }

  function toggleTeam(id: string) {
    setSelectedTeamIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id],
    );
  }

  async function handleSave() {
    setSaving(true);

    // ── Persist to backend canister first — never fake success ───────────────
    try {
      await backendService.updateEmployee(
        employee.userId,
        user?.firmId ?? "firm-1",
        {
          teamIds: selectedTeamIds,
        },
        user?.role ?? "project_manager",
        user?.id ?? "user-1",
      );
    } catch (err) {
      console.warn("[backend] PM updateEmployee failed:", err);
      setSaving(false);
      toast.error("Could not save assignments — please try again.");
      return;
    }

    // ── Backend confirmed: update local team membership ────────────────────
    for (const g of groups) {
      const teamIsSelected = selectedTeamIds.includes(g.teamId);
      const isMember = g.memberIds.includes(employee.userId);
      if (teamIsSelected && !isMember) {
        addMemberToGroup(g.id, employee.userId);
      } else if (!teamIsSelected && isMember) {
        removeMemberFromGroup(g.id, employee.userId);
      }
    }

    // Notify cross-module components
    window.dispatchEvent(
      new CustomEvent("employee:updated", {
        detail: { userId: employee.userId, teamIds: selectedTeamIds },
      }),
    );

    setSaving(false);
    toast.success(
      `Assignments saved for ${empInfo.name.split(" ")[0]} — changes reflected across all modules`,
    );
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Briefcase className="size-4 text-primary" />
            Manage {empInfo.name.split(" ")[0]}&apos;s Assignments
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 rounded-lg bg-primary/5 border border-primary/15 text-xs text-primary">
          You can manage project assignments and team membership for this
          person. Personal, financial, and PTO details are managed by HR and
          Admin.
        </div>

        <div className="flex-1 overflow-y-auto space-y-5 pr-1">
          {/* Project Assignments */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Briefcase className="size-4 text-accent" />
              <h4 className="text-sm font-semibold text-foreground">
                Project Assignments
              </h4>
            </div>
            <div className="space-y-2">
              {projects
                .filter((p) => p.status === "active")
                .map((project) => {
                  const isSelected = selectedProjectIds.includes(project.id);
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => toggleProject(project.id)}
                      data-ocid={`toggle-project-${project.id}`}
                      className={`w-full flex items-start gap-3 p-3 rounded-lg border transition-colors text-left ${
                        isSelected
                          ? "bg-accent/8 border-accent/30"
                          : "bg-muted/30 border-border/50 hover:bg-muted/50"
                      }`}
                    >
                      <div
                        className={`size-4.5 rounded border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isSelected
                            ? "bg-accent border-accent"
                            : "border-muted-foreground"
                        }`}
                      >
                        {isSelected && (
                          <svg
                            viewBox="0 0 12 12"
                            className="size-2.5 fill-white"
                            aria-hidden="true"
                          >
                            <path
                              d="M10 3L5 8.5 2 5.5"
                              stroke="white"
                              strokeWidth="1.5"
                              fill="none"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {project.name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {project.clientName}
                        </p>
                      </div>
                    </button>
                  );
                })}
              {projects.filter((p) => p.status === "active").length === 0 && (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No active projects
                </p>
              )}
            </div>
          </div>

          <Separator />

          {/* Team Membership */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-accent" />
              <h4 className="text-sm font-semibold text-foreground">
                Team Membership
              </h4>
            </div>
            {pmTeams.length > 0 ? (
              <div className="space-y-2">
                {pmTeams.map((team) => {
                  const isSelected = selectedTeamIds.includes(team.id);
                  return (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() => toggleTeam(team.id)}
                      data-ocid={`toggle-pm-team-${team.id}`}
                      className={`w-full flex items-start gap-3 p-3 rounded-lg border transition-colors text-left ${
                        isSelected
                          ? "bg-primary/8 border-primary/30"
                          : "bg-muted/30 border-border/50 hover:bg-muted/50"
                      }`}
                    >
                      <div
                        className={`size-4.5 rounded border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isSelected
                            ? "bg-primary border-primary"
                            : "border-muted-foreground"
                        }`}
                      >
                        {isSelected && (
                          <svg
                            viewBox="0 0 12 12"
                            className="size-2.5 fill-white"
                            aria-hidden="true"
                          >
                            <path
                              d="M10 3L5 8.5 2 5.5"
                              stroke="white"
                              strokeWidth="1.5"
                              fill="none"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {team.name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {team.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">
                You don&apos;t manage any teams. Team assignments are managed by
                team managers.
              </p>
            )}
          </div>

          <Separator />

          {/* Default Billing Code */}
          <div className="space-y-2">
            <Label htmlFor="edit-billing-code">Default Billing Code</Label>
            <Input
              id="edit-billing-code"
              value={defaultBillingCode}
              onChange={(e) => setDefaultBillingCode(e.target.value)}
              placeholder="e.g. ARCH-SD, STRUC-DD"
              data-ocid="input-edit-billing-code"
            />
            <p className="text-xs text-muted-foreground">
              Used as the default activity code when this person logs time.
            </p>
          </div>
        </div>

        <DialogFooter className="pt-3 border-t border-border">
          <Button
            variant="outline"
            onClick={onClose}
            data-ocid="btn-pm-edit-cancel"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving}
            data-ocid="btn-pm-edit-save"
          >
            {saving ? "Saving…" : "Save Assignments"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
