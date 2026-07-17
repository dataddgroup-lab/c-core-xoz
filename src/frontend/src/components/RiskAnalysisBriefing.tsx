/**
 * RiskAnalysisBriefing — shown once per user at login when a new risk analysis
 * has been run that impacts their team or projects.
 *
 * Uses app CSS variable-based colors — no hardcoded navy/cyan/hex.
 * "Got it, don't show again" persists the dismissal in localStorage.
 * "Dismiss" hides it for the session only.
 */
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

// Simulated "last analysis" metadata — in a real app this would come from the backend
const LAST_ANALYSIS_DATE = "Apr 14, 2026";
const LAST_ANALYSIS_KEY = "ccore_risk_analysis_last_seen";

interface AnalysisImpactItem {
  icon: React.ReactNode;
  title: string;
  detail: string;
  type: "critical" | "warning" | "success" | "info";
}

// Returns impacts relevant to the current user's role
function getImpactsForRole(role: string | undefined): AnalysisImpactItem[] {
  if (!role) return [];

  const baseImpacts: AnalysisImpactItem[] = [
    {
      icon: <Brain className="size-4 text-primary" />,
      title: "New Risk Analysis Completed",
      detail: `A firm-wide scenario analysis was run on ${LAST_ANALYSIS_DATE}. Your data and team allocations have been updated.`,
      type: "info",
    },
  ];

  if (role === "admin" || role === "principal") {
    return [
      ...baseImpacts,
      {
        icon: <AlertTriangle className="size-4 text-warning" />,
        title: "2 Team Members Near Over-Capacity",
        detail:
          "Sofia Alvarez (95%) and Tyler Brooks (92%) are approaching their limit. Review Resource Planning for reallocation options.",
        type: "warning",
      },
      {
        icon: <TrendingDown className="size-4 text-destructive" />,
        title: "Civic Center Project Risk Elevated",
        detail:
          "Budget utilization rose to 87% after the latest allocation model. Consider timeline or scope adjustments.",
        type: "critical",
      },
      {
        icon: <CheckCircle2 className="size-4 text-success" />,
        title: "Scenario 'Sofia Leave Coverage' Finalized",
        detail:
          "This scenario achieved the lowest risk score (32/100) and is the recommended staffing plan for the next 2 weeks.",
        type: "success",
      },
    ];
  }

  if (role === "project_manager") {
    return [
      ...baseImpacts,
      {
        icon: <AlertTriangle className="size-4 text-warning" />,
        title: "Your Project: Harbor District Risk Updated",
        detail:
          "Risk score moved from 45 → 61 after the latest allocation change. Two skill gaps were detected — review the Scenario Builder for recommendations.",
        type: "warning",
      },
      {
        icon: <TrendingUp className="size-4 text-success" />,
        title: "Team Capacity Improved on Ridgeline Campus",
        detail:
          "Devon Park's reallocation freed 16h/week on your project. Updated timeline confidence: High.",
        type: "success",
      },
    ];
  }

  if (role === "staff") {
    return [
      ...baseImpacts,
      {
        icon: <Sparkles className="size-4 text-primary" />,
        title: "Your Allocation Was Reviewed",
        detail:
          "A staffing scenario was run that included your project assignments. Your utilization is currently at 78% — within the healthy range.",
        type: "info",
      },
    ];
  }

  if (role === "finance") {
    return [
      ...baseImpacts,
      {
        icon: <TrendingDown className="size-4 text-destructive" />,
        title: "2 Projects Show Budget Pressure",
        detail:
          "Civic Center (87%) and Harbor District (79%) are tracking above the 75% budget warning threshold based on updated resource costs.",
        type: "critical",
      },
    ];
  }

  if (role === "hr") {
    return [
      ...baseImpacts,
      {
        icon: <AlertTriangle className="size-4 text-warning" />,
        title: "PTO Risk Flagged in Current Staffing Plan",
        detail:
          "Sofia Alvarez's approved PTO (May 19–23) coincides with peak project demand. The risk model flagged this — consider coverage planning.",
        type: "warning",
      },
    ];
  }

  return baseImpacts;
}

function impactTypeClasses(type: AnalysisImpactItem["type"]): string {
  switch (type) {
    case "critical":
      return "border-destructive/30 bg-destructive/5";
    case "warning":
      return "border-warning/30 bg-warning/5";
    case "success":
      return "border-success/30 bg-success/5";
    default:
      return "border-primary/20 bg-primary/5";
  }
}

function badgeClasses(type: AnalysisImpactItem["type"]): string {
  switch (type) {
    case "critical":
      return "border-destructive/40 text-destructive";
    case "warning":
      return "border-warning/40 text-warning";
    case "success":
      return "border-success/40 text-success";
    default:
      return "border-primary/30 text-primary";
  }
}

export default function RiskAnalysisBriefing() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!user) return;

    // Check if the user has already dismissed "don't show again"
    const dontShowKey = `${LAST_ANALYSIS_KEY}_${user.id}_${LAST_ANALYSIS_DATE}`;
    const dismissed = localStorage.getItem(dontShowKey);
    if (dismissed) return;

    // Check if already shown this session
    const shownKey = `${LAST_ANALYSIS_KEY}_session_${user.id}`;
    const shownSession = sessionStorage.getItem(shownKey);
    if (shownSession) return;

    // Show after short delay for a smooth entrance
    const timer = setTimeout(() => setVisible(true), 800);
    return () => clearTimeout(timer);
  }, [user]);

  function handleDismiss() {
    setVisible(false);
    if (user) {
      const shownKey = `${LAST_ANALYSIS_KEY}_session_${user.id}`;
      sessionStorage.setItem(shownKey, "1");
    }
  }

  function handleGotIt() {
    setVisible(false);
    if (user) {
      const dontShowKey = `${LAST_ANALYSIS_KEY}_${user.id}_${LAST_ANALYSIS_DATE}`;
      localStorage.setItem(dontShowKey, "1");
    }
  }

  const impacts = getImpactsForRole(user?.role);

  return (
    <AnimatePresence>
      {visible && (
        <dialog
          open
          className="fixed inset-0 z-[150] w-full h-full flex items-start justify-center pt-16 bg-transparent p-0 m-0 max-w-none max-h-none border-0"
          aria-label="Risk Analysis Briefing"
          aria-modal="true"
          data-ocid="risk-briefing.dialog"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
            onClick={handleDismiss}
          />

          {/* Panel */}
          <motion.div
            initial={{ opacity: 0, y: -30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.96 }}
            transition={{
              duration: 0.35,
              type: "spring",
              stiffness: 280,
              damping: 26,
            }}
            className="relative z-10 w-full max-w-md mx-4 rounded-2xl overflow-hidden shadow-2xl bg-card/95 backdrop-blur-lg border border-border"
          >
            {/* Accent bar — uses primary color */}
            <div className="h-1 bg-primary rounded-t-2xl" />

            {/* Header */}
            <div className="px-5 pt-5 pb-4 border-b border-border flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, type: "spring", stiffness: 300 }}
                  className="size-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0"
                >
                  <Brain className="size-5 text-primary" />
                </motion.div>
                <div>
                  <div className="text-sm font-bold text-foreground leading-tight">
                    Risk Analysis Update
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    New analysis ran on {LAST_ANALYSIS_DATE} · affects your data
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                className="shrink-0 size-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                aria-label="Dismiss"
                data-ocid="risk-briefing.close_button"
              >
                <X className="size-3.5" />
              </button>
            </div>

            {/* Personalized greeting */}
            <div className="px-5 py-3 border-b border-border">
              <p className="text-[12px] text-muted-foreground leading-relaxed">
                Hi{" "}
                <span className="font-semibold text-foreground">
                  {user?.name.split(" ")[0]}
                </span>
                , a new scenario analysis was run that impacts your{" "}
                {user?.role === "admin" || user?.role === "principal"
                  ? "firm-wide resource plan"
                  : user?.role === "project_manager"
                    ? "active projects and team"
                    : user?.role === "finance"
                      ? "budget and cost models"
                      : user?.role === "hr"
                        ? "PTO and capacity planning"
                        : "allocations and assignments"}
                . Here's what changed:
              </p>
            </div>

            {/* Impact list */}
            <div className="px-5 py-3 space-y-2 max-h-[260px] overflow-y-auto">
              {impacts.map((impact, i) => (
                <motion.div
                  key={impact.title}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.07 }}
                  className={`flex items-start gap-2.5 rounded-lg border p-2.5 ${impactTypeClasses(impact.type)}`}
                >
                  <span className="shrink-0 mt-0.5">{impact.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-semibold text-foreground leading-snug">
                      {impact.title}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                      {impact.detail}
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={`shrink-0 text-[9px] px-1.5 py-0 ${badgeClasses(impact.type)}`}
                  >
                    {impact.type === "critical"
                      ? "Action Required"
                      : impact.type === "warning"
                        ? "Review"
                        : impact.type === "success"
                          ? "Updated"
                          : "Info"}
                  </Badge>
                </motion.div>
              ))}
            </div>

            {/* Footer actions */}
            <div className="px-5 py-4 border-t border-border flex items-center gap-3">
              <button
                type="button"
                onClick={handleDismiss}
                className="flex-1 py-2 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors text-xs font-medium"
                data-ocid="risk-briefing.dismiss_button"
              >
                Dismiss
              </button>
              <motion.button
                type="button"
                onClick={handleGotIt}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex-1 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold transition-all hover:opacity-90"
                data-ocid="risk-briefing.got_it_button"
              >
                Got it, don't show again
              </motion.button>
            </div>
          </motion.div>
        </dialog>
      )}
    </AnimatePresence>
  );
}
