/**
 * ApplyTemplateModal — assign an onboarding template to an employee.
 * Calls assignOnboardingTemplate on the real backend.
 */

import { createActor } from "@/backend";
import type { OnboardingAssignment, OnboardingTemplate } from "@/backend";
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
import { DEMO_USERS } from "@/contexts/AuthContext";
import { useActor } from "@caffeineai/core-infrastructure";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface ApplyTemplateModalProps {
  open: boolean;
  onClose: () => void;
  firmId: string;
  assignedBy: string;
  templates: OnboardingTemplate[];
  onAssigned: (assignment: OnboardingAssignment) => void;
}

export function ApplyTemplateModal({
  open,
  onClose,
  firmId,
  assignedBy,
  templates,
  onAssigned,
}: ApplyTemplateModalProps) {
  const { actor, isFetching } = useActor(createActor);
  const [saving, setSaving] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [startDate, setStartDate] = useState(
    new Date().toISOString().split("T")[0],
  );

  // Reset on open
  useEffect(() => {
    if (open) {
      setEmployeeId("");
      setTemplateId("");
      setStartDate(new Date().toISOString().split("T")[0]);
    }
  }, [open]);

  // Use DEMO_USERS as the employee list since that's the current data layer
  const employees = DEMO_USERS.filter((u) => u.firmId === firmId);

  async function handleApply() {
    if (!actor || isFetching) return;
    if (!employeeId) {
      toast.error("Please select an employee.");
      return;
    }
    if (!templateId) {
      toast.error("Please select a template.");
      return;
    }
    if (!startDate) {
      toast.error("Please set a start date.");
      return;
    }

    const employee = employees.find((e) => e.id === employeeId);
    if (!employee) {
      toast.error("Employee not found.");
      return;
    }

    setSaving(true);
    try {
      const result = await actor.assignOnboardingTemplate(
        firmId,
        templateId,
        employeeId,
        employee.name,
        startDate,
        assignedBy,
      );
      if (result.__kind__ === "err") {
        toast.error(`Failed to assign template: ${result.err}`);
      } else {
        toast.success(`Onboarding template assigned to ${employee.name}`);
        onAssigned(result.ok);
        onClose();
      }
    } catch {
      toast.error("Could not assign template. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="max-w-md"
        data-ocid="onboarding.apply_template_modal"
      >
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            Assign Onboarding Template
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Employee selector */}
          <div className="space-y-1.5">
            <Label htmlFor="apply-emp" className="text-sm font-medium">
              Employee <span className="text-destructive">*</span>
            </Label>
            <Select value={employeeId} onValueChange={setEmployeeId}>
              <SelectTrigger
                id="apply-emp"
                data-ocid="onboarding.assign_employee_select"
              >
                <SelectValue placeholder="Select employee…" />
              </SelectTrigger>
              <SelectContent>
                {employees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    <span className="font-medium">{emp.name}</span>
                    <span className="ml-2 text-muted-foreground text-xs">
                      {emp.title}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Template selector */}
          <div className="space-y-1.5">
            <Label htmlFor="apply-tpl" className="text-sm font-medium">
              Template <span className="text-destructive">*</span>
            </Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger
                id="apply-tpl"
                data-ocid="onboarding.assign_template_select"
              >
                <SelectValue placeholder="Select template…" />
              </SelectTrigger>
              <SelectContent>
                {templates
                  .filter((t) => !t.isArchived)
                  .map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      <span className="font-medium">{t.name}</span>
                      <span className="ml-2 text-muted-foreground text-xs">
                        {t.taskTemplates.length} tasks
                      </span>
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {/* Start date */}
          <div className="space-y-1.5">
            <Label htmlFor="apply-date" className="text-sm font-medium">
              Start Date <span className="text-destructive">*</span>
            </Label>
            <Input
              id="apply-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              data-ocid="onboarding.assign_start_date_input"
            />
          </div>

          {templates.filter((t) => !t.isArchived).length === 0 && (
            <p className="text-xs text-muted-foreground italic">
              No active templates available. Create a template first.
            </p>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={saving}
            data-ocid="onboarding.apply_cancel_button"
          >
            Cancel
          </Button>
          <Button
            onClick={handleApply}
            disabled={
              saving ||
              !actor ||
              isFetching ||
              templates.filter((t) => !t.isArchived).length === 0
            }
            data-ocid="onboarding.apply_confirm_button"
          >
            {saving ? (
              <>
                <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                Assigning…
              </>
            ) : (
              "Assign Template"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
