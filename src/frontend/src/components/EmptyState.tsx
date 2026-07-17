import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { motion } from "motion/react";
import type { ReactNode } from "react";

interface EmptyStateAction {
  label: string;
  onClick?: () => void;
  href?: string;
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  /** Color identity for the icon circle — defaults to accent */
  iconColor?: "accent" | "primary" | "success" | "warning" | "destructive";
  className?: string;
  "data-ocid"?: string;
}

const ICON_STYLES: Record<NonNullable<EmptyStateProps["iconColor"]>, string> = {
  accent: "bg-accent/10 text-accent ring-accent/20",
  primary: "bg-primary/10 text-primary ring-primary/20",
  success: "bg-success/10 text-success ring-success/20",
  warning: "bg-warning/10 text-warning ring-warning/20",
  destructive: "bg-destructive/10 text-destructive ring-destructive/20",
};

/**
 * EmptyState — reusable, animated, visually distinct empty state.
 *
 * Never grey. Uses the page's color identity via `iconColor`.
 * Fades + scales in on mount. Supports a primary CTA and optional secondary action.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  iconColor = "accent",
  className,
  "data-ocid": ocid,
}: EmptyStateProps) {
  const iconStyle = ICON_STYLES[iconColor];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={cn(
        "flex flex-col items-center justify-center py-16 px-6 text-center",
        className,
      )}
      data-ocid={ocid ?? "empty-state"}
    >
      {/* Icon circle */}
      <div
        className={cn(
          "size-16 rounded-2xl flex items-center justify-center ring-1 mb-5 shadow-sm",
          iconStyle,
        )}
      >
        <span className="size-7 flex items-center justify-center [&>svg]:size-7">
          {icon}
        </span>
      </div>

      {/* Text */}
      <h3 className="text-base font-semibold font-display text-foreground mb-1.5">
        {title}
      </h3>
      <p className="text-sm text-muted-foreground max-w-sm leading-relaxed mb-6">
        {description}
      </p>

      {/* Actions */}
      {(action || secondaryAction) && (
        <div className="flex flex-col sm:flex-row items-center gap-2">
          {action && (
            <Button
              onClick={action.onClick}
              asChild={!!action.href}
              data-ocid="empty-state-cta"
            >
              {action.href ? (
                <a href={action.href}>{action.label}</a>
              ) : (
                action.label
              )}
            </Button>
          )}
          {secondaryAction && (
            <Button
              variant="outline"
              onClick={secondaryAction.onClick}
              asChild={!!secondaryAction.href}
              data-ocid="empty-state-secondary-cta"
            >
              {secondaryAction.href ? (
                <a href={secondaryAction.href}>{secondaryAction.label}</a>
              ) : (
                secondaryAction.label
              )}
            </Button>
          )}
        </div>
      )}
    </motion.div>
  );
}

export default EmptyState;
