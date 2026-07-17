/**
 * MobileDesktopRequired.tsx
 *
 * Friendly overlay shown on mobile (<768px) for pages that are
 * genuinely too complex to use on a small screen.
 *
 * Shows a polished glassmorphism "best on desktop" message with the app theme,
 * plus an optional summary stat for context.
 * Users can tap "Continue anyway" to proceed with the full interface.
 */

import { useIsMobile } from "@/hooks/use-mobile";
import { Monitor, Sparkles } from "lucide-react";
import { useState } from "react";

interface MobileDesktopRequiredProps {
  title: string;
  description: string;
  summaryLabel?: string;
  summaryValue?: string | number;
  children: React.ReactNode;
}

export default function MobileDesktopRequired({
  title,
  description,
  summaryLabel,
  summaryValue,
  children,
}: MobileDesktopRequiredProps) {
  const isMobile = useIsMobile();
  const [continueAnyway, setContinueAnyway] = useState(false);

  if (!isMobile || continueAnyway) return <>{children}</>;

  function handleOpenCara() {
    window.dispatchEvent(
      new CustomEvent("cara:overlay-inject", {
        detail: {
          question:
            "Walk me through creating a scenario — I'm on mobile and can't use the full builder",
        },
      }),
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] px-5 py-10 text-center relative overflow-hidden">
      {/* Ambient background glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 50% 30%, oklch(var(--accent) / 0.07) 0%, transparent 70%)",
        }}
      />

      {/* Icon */}
      <div className="relative flex items-center justify-center size-20 rounded-3xl bg-accent/10 border border-accent/20 mb-6 shadow-lg">
        <Monitor className="size-9 text-accent" />
        <span className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-accent/20 border border-accent/30">
          <Sparkles className="size-3 text-accent" />
        </span>
      </div>

      {/* Heading */}
      <h2 className="text-xl font-display font-bold text-foreground mb-2 leading-tight">
        {title}
      </h2>
      <p className="text-sm text-muted-foreground leading-relaxed max-w-[280px] mb-7">
        {description}
      </p>

      {/* Glassmorphism CTA card */}
      <div
        className="rounded-2xl border border-accent/25 px-6 py-5 mb-5 max-w-[280px] w-full"
        style={{
          background: "oklch(var(--card) / 0.7)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        }}
      >
        <div className="flex items-center gap-2 justify-center mb-2">
          <span className="size-2 rounded-full bg-accent animate-pulse" />
          <span className="text-xs font-semibold text-accent uppercase tracking-wide">
            Best on Desktop
          </span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Open{" "}
          <span className="font-medium text-foreground">
            c-core-xoz.caffeine.xyz
          </span>{" "}
          on your computer for the full experience.
        </p>
      </div>

      {/* Optional summary stat */}
      {summaryLabel !== undefined && summaryValue !== undefined && (
        <div
          className="rounded-xl border border-border bg-card px-5 py-4 max-w-[280px] w-full mb-5"
          data-ocid="mobile-desktop-required.summary_card"
        >
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1">
            {summaryLabel}
          </p>
          <p className="text-2xl font-bold font-display text-foreground kpi-value">
            {summaryValue}
          </p>
        </div>
      )}

      {/* Open Cara — mobile alternative */}
      <button
        type="button"
        onClick={handleOpenCara}
        data-ocid="mobile-desktop-required.open_cara_button"
        className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all active:scale-95 mb-3"
        style={{
          background: "oklch(0.52 0.2 162)",
          color: "#fff",
          minHeight: "44px",
          minWidth: "180px",
          justifyContent: "center",
        }}
      >
        <Sparkles className="size-4" />
        Ask Cara to help
      </button>

      {/* Continue anyway */}
      <button
        type="button"
        onClick={() => setContinueAnyway(true)}
        data-ocid="mobile-desktop-required.continue_button"
        className="text-xs text-muted-foreground/60 hover:text-foreground underline underline-offset-2 transition-colors min-h-[44px] flex items-center px-4"
      >
        Open anyway (limited experience)
      </button>
    </div>
  );
}
