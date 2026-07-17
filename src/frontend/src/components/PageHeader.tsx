import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export interface PageHeaderProps {
  title: string;
  description: string;
  icon?: ReactNode;
  actions?: ReactNode;
  /** Optional entity context banner (e.g. EntityContextBadge) shown below the title */
  contextBadge?: ReactNode;
  /** Role-context note shown in muted text below description */
  roleNote?: string;
  className?: string;
}

/**
 * PageHeader
 *
 * Renders a consistent page header with title, description, optional icon,
 * right-side action buttons, and an optional context/role banner.
 *
 * Uses the `bg-card border-b` pattern already established in the app.
 */
export function PageHeader({
  title,
  description,
  icon,
  actions,
  contextBadge,
  roleNote,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "border-b border-border bg-card px-4 md:px-6 py-4 md:py-5",
        className,
      )}
      data-ocid="page-header"
    >
      {/* Top row: icon + title + actions */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {icon && (
            <div className="size-9 rounded-xl bg-accent/15 flex items-center justify-center shrink-0 mt-0.5">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-lg md:text-xl font-bold font-display text-foreground tracking-tight truncate">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5 leading-snug">
              {description}
            </p>
            {roleNote && (
              <p className="text-xs text-muted-foreground/80 mt-1 font-medium italic">
                {roleNote}
              </p>
            )}
          </div>
        </div>

        {/* Right-side actions */}
        {actions && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {actions}
          </div>
        )}
      </div>

      {/* Context badge row (e.g. "Viewing as admin") */}
      {contextBadge && <div className="mt-3">{contextBadge}</div>}
    </div>
  );
}

export default PageHeader;
