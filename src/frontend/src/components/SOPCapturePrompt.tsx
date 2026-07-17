/**
 * SOPCapturePrompt
 *
 * Reusable component shown after workflow completion in CARA.
 * Prompts the user to capture how their firm handles this workflow.
 *
 * Pattern:
 *   After workflow completes → show prompt → "Save it" opens form →
 *   calls createPlaybookEntry → success confirmation
 *
 * Props:
 *   workflowId     — canonical workflow ID (e.g. "time_entry", "pto_request")
 *   workflowName   — display name (e.g. "Time Tracking")
 *   firmId         — current firm ID
 *   userId         — current user ID
 *   userName       — current user display name
 *   userRole       — current user role
 *   onCapture      — called with the saved entry after successful backend write
 *   onDismiss      — called when user picks "Not now"
 */

import type { PlaybookEntry } from "@/backend";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertTriangle, BookOpen, Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

export interface SOPCapturePromptProps {
  workflowId: string;
  workflowName: string;
  firmId: string;
  userId: string;
  userName: string;
  userRole: string;
  /** Raw actor or callable that creates a playbook entry */
  onCreateEntry: (
    firmId: string,
    workflowId: string,
    workflowName: string,
    action: string,
    riskFlags: string[],
    approverRole: string | null,
    createdBy: string,
    createdByName: string,
    callerRole: string,
  ) => Promise<PlaybookEntry>;
  onCapture?: (entry: PlaybookEntry) => void;
  onDismiss?: () => void;
}

type PromptStage = "ask" | "form" | "done";

const WORKFLOW_TEMPLATES: Record<string, string> = {
  time_entry:
    "When logging time, we always include the task description and billable status before submitting.",
  pto_request:
    "When requesting time off, we always notify the project manager at least 2 weeks in advance.",
  expense_submit:
    "When submitting expenses, we always attach receipts for amounts over $25.",
  approval:
    "When reviewing approvals, we always check project budget impact before approving.",
  project_creation:
    "When creating a new project, we always set up phases and assign a PM in the first session.",
  resource_assignment:
    "When assigning resources, we always confirm availability and weekly capacity first.",
  billing:
    "When creating invoices, we always review all logged hours for the period before sending.",
  scenario_planning:
    "When running scenarios, we always document the assumptions used in the notes field.",
};

export function SOPCapturePrompt({
  workflowId,
  workflowName,
  firmId,
  userId,
  userName,
  userRole,
  onCreateEntry,
  onCapture,
  onDismiss,
}: SOPCapturePromptProps) {
  const [stage, setStage] = useState<PromptStage>("ask");
  const [action, setAction] = useState(
    WORKFLOW_TEMPLATES[workflowId] ??
      `When ${workflowName.toLowerCase()}, we always…`,
  );
  const [riskInput, setRiskInput] = useState("");
  const [riskFlags, setRiskFlags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  function addRisk() {
    const trimmed = riskInput.trim();
    if (trimmed && !riskFlags.includes(trimmed)) {
      setRiskFlags((p) => [...p, trimmed]);
    }
    setRiskInput("");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!action.trim()) return;
    setSaving(true);
    try {
      const entry = await onCreateEntry(
        firmId,
        workflowId,
        workflowName,
        action.trim(),
        riskFlags,
        null,
        userId,
        userName,
        userRole,
      );
      setStage("done");
      toast.success("SOP saved to your Firm Playbook!");
      onCapture?.(entry);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save SOP.");
    } finally {
      setSaving(false);
    }
  }

  function handleDismiss() {
    setDismissed(true);
    onDismiss?.();
  }

  if (dismissed) return null;

  return (
    <AnimatePresence>
      <motion.div
        key="sop-prompt"
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.97 }}
        transition={{ duration: 0.22 }}
        className="rounded-xl border border-accent/25 bg-card/80 backdrop-blur-sm p-4 my-3"
        data-ocid="sop-capture.prompt"
        style={{ boxShadow: "0 4px 20px rgba(99,102,241,0.08)" }}
      >
        {stage === "ask" && (
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex items-center justify-center size-8 rounded-lg bg-accent/15 border border-accent/20 shrink-0">
                <BookOpen className="size-4 text-accent" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Save this as your firm's approach?
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Want to capture how <strong>{workflowName}</strong> works at
                  your firm? Future employees and CARA will reference this
                  automatically.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                size="sm"
                onClick={() => setStage("form")}
                data-ocid="sop-capture.save_it_button"
                className="text-xs h-8"
              >
                Save it
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleDismiss}
                data-ocid="sop-capture.not_now_button"
                className="text-xs h-8"
              >
                Not now
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDismissed(true);
                }}
                data-ocid="sop-capture.never_button"
                className="text-xs h-8 text-muted-foreground"
              >
                Never for this workflow
              </Button>
            </div>
          </div>
        )}

        {stage === "form" && (
          <form onSubmit={handleSave} className="space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <BookOpen className="size-4 text-accent" />
              <p className="text-sm font-semibold text-foreground">
                How does your firm handle {workflowName.toLowerCase()}?
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="sop-action-inline" className="text-xs">
                Complete the template:
              </Label>
              <Textarea
                id="sop-action-inline"
                value={action}
                onChange={(e) => setAction(e.target.value)}
                rows={3}
                required
                data-ocid="sop-capture.action_textarea"
                className="resize-none text-sm"
              />
            </div>

            {/* Risk flags */}
            <div className="space-y-1">
              <Label className="text-xs">
                Risk flags{" "}
                <span className="text-muted-foreground">(optional)</span>
              </Label>
              <div className="flex gap-1.5">
                <Input
                  value={riskInput}
                  onChange={(e) => setRiskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addRisk();
                    }
                  }}
                  placeholder="e.g. Receipts required over $50"
                  className="flex-1 h-7 text-xs"
                  data-ocid="sop-capture.risk_input"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addRisk}
                  className="h-7 px-2"
                >
                  <Plus className="size-3" />
                </Button>
              </div>
              {riskFlags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {riskFlags.map((flag) => (
                    <Badge
                      key={flag}
                      variant="outline"
                      className="text-[10px] gap-0.5 border-yellow-500/40 text-yellow-500 bg-yellow-500/10 py-0"
                    >
                      <AlertTriangle className="size-2.5" />
                      {flag}
                      <button
                        type="button"
                        onClick={() =>
                          setRiskFlags((p) => p.filter((f) => f !== flag))
                        }
                      >
                        <X className="size-2" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={saving || !action.trim()}
                data-ocid="sop-capture.submit_button"
                className="text-xs h-8"
              >
                {saving ? "Saving…" : "Save to Playbook"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setStage("ask")}
                data-ocid="sop-capture.back_button"
                className="text-xs h-8"
              >
                Back
              </Button>
            </div>
          </form>
        )}

        {stage === "done" && (
          <div className="flex items-center gap-3 py-1">
            <div className="flex items-center justify-center size-8 rounded-full bg-emerald-500/15 border border-emerald-500/25">
              <BookOpen className="size-4 text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Saved to your Firm Playbook!
              </p>
              <p className="text-xs text-muted-foreground">
                CARA will reference this whenever someone needs guidance on{" "}
                {workflowName.toLowerCase()}.
              </p>
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
