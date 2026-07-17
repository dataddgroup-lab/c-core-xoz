import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type {
  ConflictInfo,
  ConflictResolution,
} from "@/reliability/ConflictDetector";
import { AlertTriangle, Clock, Server, User } from "lucide-react";
import { useState } from "react";

interface ConflictResolutionDialogProps {
  conflict: ConflictInfo | null;
  onResolve: (resolution: ConflictResolution) => void;
  onDismiss: () => void;
}

function formatTimestamp(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

interface DiffPanelProps {
  title: string;
  icon: React.ReactNode;
  version: number;
  data: unknown;
  highlighted?: boolean;
}

function DiffPanel({
  title,
  icon,
  version,
  data,
  highlighted,
}: DiffPanelProps) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border overflow-hidden",
        highlighted && "ring-2 ring-primary/40",
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between px-3 py-2 border-b text-sm font-semibold",
          highlighted
            ? "bg-primary/10 text-primary"
            : "bg-muted text-muted-foreground",
        )}
      >
        <span className="flex items-center gap-1.5">
          {icon}
          {title}
        </span>
        <Badge variant="outline" className="text-xs">
          v{version}
        </Badge>
      </div>
      <pre className="p-3 text-xs font-mono text-foreground bg-background overflow-auto max-h-56 whitespace-pre-wrap break-all">
        {formatJson(data)}
      </pre>
    </div>
  );
}

/**
 * ConflictResolutionDialog — side-by-side diff of local vs server state
 * for a detected write conflict, with three resolution options.
 */
export default function ConflictResolutionDialog({
  conflict,
  onResolve,
  onDismiss,
}: ConflictResolutionDialogProps) {
  const [resolving, setResolving] = useState<ConflictResolution | null>(null);

  if (!conflict) return null;

  async function handleResolve(resolution: ConflictResolution) {
    setResolving(resolution);
    try {
      onResolve(resolution);
    } finally {
      setResolving(null);
    }
  }

  const conflictLabels: Record<ConflictInfo["conflictType"], string> = {
    concurrent_edit: "Concurrent edit",
    stale_write: "Stale write",
    version_mismatch: "Version mismatch",
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <DialogContent
        className="max-w-3xl"
        data-ocid="conflict-resolution-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle
              className="h-5 w-5 text-destructive"
              aria-hidden="true"
            />
            Write Conflict Detected
          </DialogTitle>
          <DialogDescription className="flex items-center gap-2 flex-wrap">
            <span>
              The{" "}
              <strong className="text-foreground">{conflict.entityType}</strong>{" "}
              record{" "}
              <code className="text-xs bg-muted px-1 py-0.5 rounded">
                {conflict.entityId}
              </code>{" "}
              was modified on the server since your last edit.
            </span>
            <Badge variant="destructive" className="text-xs capitalize">
              {conflictLabels[conflict.conflictType]}
            </Badge>
          </DialogDescription>
        </DialogHeader>

        {/* Metadata row */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Detected {formatTimestamp(conflict.detectedAt)}
          </span>
          <span>
            Your version:{" "}
            <strong className="text-foreground">
              v{conflict.localVersion}
            </strong>
          </span>
          <span>
            Server version:{" "}
            <strong className="text-foreground">
              v{conflict.serverVersion}
            </strong>
          </span>
        </div>

        {/* Side-by-side diff */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DiffPanel
            title="Your version"
            icon={<User className="h-3.5 w-3.5" aria-hidden="true" />}
            version={conflict.localVersion}
            data={conflict.localData}
          />
          <DiffPanel
            title="Server version"
            icon={<Server className="h-3.5 w-3.5" aria-hidden="true" />}
            version={conflict.serverVersion}
            data={conflict.serverData}
            highlighted
          />
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2 sm:justify-between">
          <Button
            variant="ghost"
            onClick={onDismiss}
            disabled={resolving !== null}
            data-ocid="conflict-cancel-btn"
          >
            Cancel
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => void handleResolve("client_wins")}
              disabled={resolving !== null}
              data-ocid="conflict-keep-mine-btn"
            >
              {resolving === "client_wins" ? "Applying…" : "Keep my version"}
            </Button>
            <Button
              onClick={() => void handleResolve("server_wins")}
              disabled={resolving !== null}
              data-ocid="conflict-use-server-btn"
            >
              {resolving === "server_wins" ? "Applying…" : "Use server version"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
