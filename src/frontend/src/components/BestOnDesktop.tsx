/**
 * BestOnDesktop.tsx
 *
 * Mobile overlay shown for complex modules (Scenario Builder, Resource Planning,
 * Org Chart, Analytics) that are better experienced on desktop screens.
 * Only rendered on mobile (< 768px). Children still render beneath it on desktop.
 */

import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { Monitor } from "lucide-react";

interface BestOnDesktopProps {
  moduleName: string;
  children: React.ReactNode;
  /** Optionally allow mobile users to proceed anyway */
  showProceedLink?: boolean;
}

export function BestOnDesktop({
  moduleName,
  children,
  showProceedLink = false,
}: BestOnDesktopProps) {
  const isMobile = useIsMobile();

  if (!isMobile) {
    return <>{children}</>;
  }

  return (
    <div className="flex flex-col min-h-0 flex-1">
      {/* Mobile advisory card */}
      <div className="mx-4 mt-8 mb-4 rounded-2xl bg-muted/40 border border-border p-8 flex flex-col items-center text-center gap-4">
        <div className="flex items-center justify-center size-16 rounded-2xl bg-card border border-border shadow-sm">
          <Monitor className="size-8 text-accent" />
        </div>
        <div className="space-y-2">
          <h2 className="text-base font-display font-semibold text-foreground">
            {moduleName} — Best on Desktop
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
            This feature works best on a larger screen. For the full experience
            — interactive charts, drag-and-drop planning, and detailed
            visualizations — visit on desktop.
          </p>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-card border border-border text-xs text-muted-foreground break-all">
          <Monitor className="size-3.5 text-accent shrink-0" />
          <span>{window.location.href}</span>
        </div>
        {showProceedLink && (
          <Button
            variant="outline"
            size="sm"
            className="text-xs"
            onClick={() => {
              // Allow scrolling down to the module (no navigation needed)
              const el = document.querySelector("[data-module-content]");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
            data-ocid="best-on-desktop.proceed_button"
          >
            Try anyway on mobile
          </Button>
        )}
      </div>

      {/* Render children but hidden — available if user scrolls / taps proceed */}
      {showProceedLink && (
        <div data-module-content className="px-2">
          {children}
        </div>
      )}
    </div>
  );
}
