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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertTriangle, Archive } from "lucide-react";
import { useState } from "react";

export interface ArchiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityName: string;
  entityType: string;
  onConfirm: (reason?: string) => void;
}

export function ArchiveDialog({
  open,
  onOpenChange,
  entityName,
  entityType,
  onConfirm,
}: ArchiveDialogProps) {
  const [reason, setReason] = useState("");

  function handleConfirm() {
    onConfirm(reason.trim() || undefined);
    setReason("");
  }

  function handleOpenChange(v: boolean) {
    if (!v) setReason("");
    onOpenChange(v);
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent data-ocid="dialog-archive-confirm">
        <AlertDialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="flex items-center justify-center size-10 rounded-full bg-amber-500/10 shrink-0">
              <AlertTriangle className="size-5 text-amber-500" />
            </div>
            <AlertDialogTitle className="font-display text-base leading-tight">
              Archive {entityName}?
            </AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-sm text-muted-foreground leading-relaxed ml-[52px]">
            This {entityType} will be removed from all active views, lists, and
            reports. Archived records can be restored at any time by an admin.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-1.5 mt-2">
          <Label
            htmlFor="archive-reason"
            className="text-xs text-muted-foreground"
          >
            Archive reason
          </Label>
          <Textarea
            id="archive-reason"
            placeholder="Optional — add a note about why you're archiving this"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="text-sm resize-none"
            data-ocid="textarea-archive-reason"
          />
        </div>

        <AlertDialogFooter className="mt-2">
          <AlertDialogCancel data-ocid="btn-archive-cancel">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            className="bg-amber-600 hover:bg-amber-500 text-white border-amber-600"
            data-ocid="btn-archive-confirm"
          >
            <Archive className="size-3.5 mr-1.5" />
            Archive
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
