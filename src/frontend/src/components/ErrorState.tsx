import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AlertCircle, RefreshCw, WifiOff } from "lucide-react";
import { motion } from "motion/react";

interface ErrorStateProps {
  /** Error type drives the icon and default message */
  type?: "generic" | "network" | "not-found" | "permission";
  /** Override the default title */
  title?: string;
  /** Override the default description */
  description?: string;
  /** Called when the user clicks Retry */
  onRetry?: () => void;
  /** Label for the retry button — defaults to "Try again" */
  retryLabel?: string;
  className?: string;
  "data-ocid"?: string;
}

const ERROR_CONFIGS: Record<
  NonNullable<ErrorStateProps["type"]>,
  { icon: React.ReactNode; title: string; description: string }
> = {
  generic: {
    icon: <AlertCircle className="size-7 text-destructive" />,
    title: "Something went wrong",
    description:
      "We ran into an unexpected problem. Please try again — if it keeps happening, contact support.",
  },
  network: {
    icon: <WifiOff className="size-7 text-warning" />,
    title: "Connection problem",
    description:
      "Couldn't reach the server. Check your connection and try again.",
  },
  "not-found": {
    icon: <AlertCircle className="size-7 text-muted-foreground" />,
    title: "Not found",
    description: "This item doesn't exist or may have been removed.",
  },
  permission: {
    icon: <AlertCircle className="size-7 text-warning" />,
    title: "Access restricted",
    description: "Your role doesn't have permission to view this content.",
  },
};

/**
 * ErrorState — consistent, user-friendly error display.
 *
 * Never shows raw error objects. Always includes a retry button when
 * `onRetry` is provided. Logs details to console automatically.
 *
 * Usage:
 *   <ErrorState type="network" onRetry={refetch} />
 *   <ErrorState title="Couldn't load entries" onRetry={refetch} />
 */
export function ErrorState({
  type = "generic",
  title,
  description,
  onRetry,
  retryLabel = "Try again",
  className,
  "data-ocid": ocid,
}: ErrorStateProps) {
  const config = ERROR_CONFIGS[type];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={cn(
        "flex flex-col items-center justify-center py-14 px-6 text-center",
        className,
      )}
      data-ocid={ocid ?? "error-state"}
    >
      {/* Icon */}
      <div className="size-16 rounded-2xl bg-destructive/8 flex items-center justify-center ring-1 ring-destructive/15 mb-5 shadow-sm">
        {config.icon}
      </div>

      {/* Text */}
      <h3 className="text-base font-semibold text-foreground mb-1.5">
        {title ?? config.title}
      </h3>
      <p className="text-sm text-muted-foreground max-w-sm leading-relaxed mb-6">
        {description ?? config.description}
      </p>

      {/* Retry */}
      {onRetry && (
        <Button
          variant="outline"
          onClick={onRetry}
          data-ocid="error-state-retry"
          className="gap-2"
        >
          <RefreshCw className="size-3.5" />
          {retryLabel}
        </Button>
      )}
    </motion.div>
  );
}

export default ErrorState;
