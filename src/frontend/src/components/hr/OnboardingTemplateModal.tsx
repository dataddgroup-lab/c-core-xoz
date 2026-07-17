/**
 * OnboardingTemplateModal — create or edit an onboarding template.
 * Supports dynamic add/remove of task rows.
 * Calls createOnboardingTemplate or updateOnboardingTemplate on the real backend.
 */

import { createActor } from "@/backend";
import type { OnboardingTaskTemplate, OnboardingTemplate } from "@/backend";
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
import { Textarea } from "@/components/ui/textarea";
import { useActor } from "@caffeineai/core-infrastructure";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const TASK_CATEGORIES = ["HR", "IT", "Training", "Equipment", "Other"] as const;
type TaskCategory = (typeof TASK_CATEGORIES)[number];

interface TaskRow {
  id: string;
  title: string;
  description: string;
  dueDaysFromStart: number;
  category: TaskCategory;
}

function makeEmptyTask(): TaskRow {
  return {
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: "",
    description: "",
    dueDaysFromStart: 7,
    category: "HR",
  };
}

interface OnboardingTemplateModalProps {
  open: boolean;
  onClose: () => void;
  firmId: string;
  createdBy: string;
  template?: OnboardingTemplate | null;
  onSaved: (t: OnboardingTemplate) => void;
}

export function OnboardingTemplateModal({
  open,
  onClose,
  firmId,
  createdBy,
  template,
  onSaved,
}: OnboardingTemplateModalProps) {
  const { actor, isFetching } = useActor(createActor);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [tasks, setTasks] = useState<TaskRow[]>([makeEmptyTask()]);

  const isEdit = !!template;

  // Seed form when editing
  useEffect(() => {
    if (template) {
      setName(template.name);
      setDescription(template.description);
      setTasks(
        template.taskTemplates.length > 0
          ? template.taskTemplates.map((t) => ({
              id: t.id,
              title: t.title,
              description: t.description,
              dueDaysFromStart: Number(t.dueDaysFromStart),
              category: (TASK_CATEGORIES.includes(t.category as TaskCategory)
                ? t.category
                : "Other") as TaskCategory,
            }))
          : [makeEmptyTask()],
      );
    } else {
      setName("");
      setDescription("");
      setTasks([makeEmptyTask()]);
    }
  }, [template]);

  function updateTask(id: string, patch: Partial<TaskRow>) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  function removeTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  function addTask() {
    setTasks((prev) => [...prev, makeEmptyTask()]);
  }

  async function handleSave() {
    if (!actor || isFetching) return;
    if (!name.trim()) {
      toast.error("Template name is required.");
      return;
    }
    if (tasks.some((t) => !t.title.trim())) {
      toast.error("All task rows must have a title.");
      return;
    }

    const taskTemplates: OnboardingTaskTemplate[] = tasks.map((t) => ({
      id: t.id,
      title: t.title.trim(),
      description: t.description.trim(),
      dueDaysFromStart: BigInt(t.dueDaysFromStart),
      category: t.category,
    }));

    setSaving(true);
    try {
      if (isEdit && template) {
        const result = await actor.updateOnboardingTemplate(
          template.id,
          name.trim(),
          description.trim(),
          taskTemplates,
          createdBy,
        );
        if (result.__kind__ === "err") {
          toast.error(`Failed to update template: ${result.err}`);
        } else {
          toast.success("Template updated successfully");
          onSaved(result.ok);
          onClose();
        }
      } else {
        const result = await actor.createOnboardingTemplate(
          firmId,
          name.trim(),
          description.trim(),
          taskTemplates,
          createdBy,
        );
        if (result.__kind__ === "err") {
          toast.error(`Failed to create template: ${result.err}`);
        } else {
          toast.success("Template created successfully");
          onSaved(result.ok);
          onClose();
        }
      }
    } catch {
      toast.error("Could not save template. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="max-w-2xl max-h-[90vh] overflow-y-auto"
        data-ocid="onboarding.template_modal"
      >
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            {isEdit ? "Edit Template" : "Create Onboarding Template"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="tpl-name" className="text-sm font-medium">
              Template Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Standard Engineering Onboarding"
              data-ocid="onboarding.template_name_input"
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="tpl-desc" className="text-sm font-medium">
              Description
            </Label>
            <Textarea
              id="tpl-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of this onboarding template..."
              rows={2}
              data-ocid="onboarding.template_description_input"
            />
          </div>

          <Separator />

          {/* Tasks */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Tasks</p>
                <p className="text-xs text-muted-foreground">
                  {tasks.length} task{tasks.length !== 1 ? "s" : ""} in this
                  template
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addTask}
                className="gap-1.5"
                data-ocid="onboarding.add_task_button"
              >
                <Plus className="size-3.5" />
                Add Task
              </Button>
            </div>

            <div className="space-y-3">
              {tasks.map((task, idx) => (
                <div
                  key={task.id}
                  className="border border-border rounded-lg p-3 space-y-3 bg-muted/20"
                  data-ocid={`onboarding.task_row.${idx + 1}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      Task {idx + 1}
                    </span>
                    <button
                      type="button"
                      disabled={tasks.length === 1}
                      onClick={() => removeTask(task.id)}
                      className="text-muted-foreground hover:text-destructive transition-colors disabled:opacity-30"
                      aria-label="Remove task"
                      data-ocid={`onboarding.remove_task_button.${idx + 1}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">
                        Title <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        value={task.title}
                        onChange={(e) =>
                          updateTask(task.id, { title: e.target.value })
                        }
                        placeholder="e.g. Complete I-9 form"
                        className="h-8 text-sm"
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Description</Label>
                      <Input
                        value={task.description}
                        onChange={(e) =>
                          updateTask(task.id, { description: e.target.value })
                        }
                        placeholder="Optional details..."
                        className="h-8 text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Due (days from start)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={365}
                        value={task.dueDaysFromStart}
                        onChange={(e) =>
                          updateTask(task.id, {
                            dueDaysFromStart:
                              Number.parseInt(e.target.value) || 1,
                          })
                        }
                        className="h-8 text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Category</Label>
                      <Select
                        value={task.category}
                        onValueChange={(v) =>
                          updateTask(task.id, {
                            category: v as TaskCategory,
                          })
                        }
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TASK_CATEGORIES.map((cat) => (
                            <SelectItem key={cat} value={cat}>
                              {cat}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={saving}
            data-ocid="onboarding.template_cancel_button"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !actor || isFetching}
            data-ocid="onboarding.template_save_button"
          >
            {saving ? (
              <>
                <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                Saving…
              </>
            ) : isEdit ? (
              "Save Changes"
            ) : (
              "Create Template"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
