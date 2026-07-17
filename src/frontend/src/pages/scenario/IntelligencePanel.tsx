import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DEMO_PTO_REQUESTS_EXTENDED, type User } from "@/hooks/useBackend";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  DollarSign,
  Lightbulb,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { motion } from "motion/react";
import type { ImpactAnalysis } from "./types";

interface IntelligencePanelProps {
  analysis: ImpactAnalysis;
  users: User[];
  onNavigate: (route: string) => void;
}

interface Callout {
  id: string;
  severity: "critical" | "warning" | "info" | "success";
  icon: React.ReactNode;
  title: string;
  detail: string;
  action?: string;
  actionRoute?: string;
}

export default function IntelligencePanel({
  analysis,
  users,
  onNavigate,
}: IntelligencePanelProps) {
  const callouts: Callout[] = [];

  // Critical over-allocation callouts
  for (const d of analysis.utilizationDeltas) {
    if (d.after > 110) {
      const excess = Math.round(((d.after - 100) / 100) * d.user.weeklyHours);
      callouts.push({
        id: `over-${d.user.id}`,
        severity: "critical",
        icon: (
          <AlertTriangle className="size-3.5 text-destructive shrink-0 mt-0.5" />
        ),
        title: `⚠️ ${d.user.name.split(" ")[0]} over capacity by ~${excess}h/week`,
        detail: `At ${d.after}% utilization — burnout risk is critical. Consider moving Project Apex tasks or redistributing hours.`,
        action: "Adjust Allocations",
        actionRoute: "/resources",
      });
    } else if (d.after > 90 && d.delta > 5) {
      callouts.push({
        id: `warn-${d.user.id}`,
        severity: "warning",
        icon: (
          <AlertTriangle className="size-3.5 text-warning shrink-0 mt-0.5" />
        ),
        title: `${d.user.name.split(" ")[0]} approaching overload (${d.after}%)`,
        detail: `This scenario adds ${d.delta}% load — ${d.user.name.split(" ")[0]} is near capacity threshold. Monitor closely.`,
        action: "Review Load",
        actionRoute: "/resources",
      });
    }
  }

  // PTO conflicts
  const ptoConflicts = DEMO_PTO_REQUESTS_EXTENDED.filter(
    (p) =>
      p.status === "Approved" &&
      analysis.utilizationDeltas.some((d) => d.user.id === p.userId),
  );
  for (const pto of ptoConflicts) {
    const user = users.find((u) => u.id === pto.userId);
    if (!user) continue;
    callouts.push({
      id: `pto-${pto.userId}`,
      severity: "warning",
      icon: <Calendar className="size-3.5 text-warning shrink-0 mt-0.5" />,
      title: `📅 ${user.name.split(" ")[0]} on leave ${pto.startDate}`,
      detail: `${pto.hoursImpact}h capacity impact on active project allocations during this period.`,
      action: "Redistribute Hours",
      actionRoute: "/resources",
    });
  }

  // Skill gap callouts
  for (const sg of analysis.skillGaps) {
    if (sg.missingSkills.length > 0) {
      callouts.push({
        id: `skill-${sg.projectId}`,
        severity: sg.matchScore < 50 ? "critical" : "warning",
        icon: (
          <AlertTriangle
            className={`size-3.5 ${sg.matchScore < 50 ? "text-destructive" : "text-warning"} shrink-0 mt-0.5`}
          />
        ),
        title: `🎯 Skill gap: ${sg.missingSkills[0]}${sg.missingSkills.length > 1 ? ` +${sg.missingSkills.length - 1} more` : ""} on ${sg.projectName.split(" ").slice(0, 2).join(" ")}`,
        detail: `Required but unmet: ${sg.missingSkills.join(", ")}. ${sg.matchScore}% skill coverage — delivery quality risk.`,
        action: "Find Specialist",
        actionRoute: "/team",
      });
    }
  }

  // Subcontractor cost flags
  const subconFlags = analysis.riskFlags.filter((f) =>
    f.id.startsWith("subcon-"),
  );
  for (const f of subconFlags) {
    callouts.push({
      id: f.id,
      severity: "warning",
      icon: <DollarSign className="size-3.5 text-warning shrink-0 mt-0.5" />,
      title: "💰 Subcontractor rates apply",
      detail:
        "Adding this resource incurs ~35% cost premium above blended staff rate. Review project budget before committing.",
      action: "Review Budget",
      actionRoute: "/billing",
    });
  }

  // Positive callout: scenarios that reduce overtime
  const relieved = analysis.utilizationDeltas.filter(
    (d) => d.delta < -10 && d.before > 80,
  );
  if (relieved.length > 0) {
    const names = relieved
      .slice(0, 2)
      .map((d) => d.user.name.split(" ")[0])
      .join(", ");
    callouts.push({
      id: "relief",
      severity: "success",
      icon: <TrendingUp className="size-3.5 text-success shrink-0 mt-0.5" />,
      title: `✅ ${names} ${relieved.length === 1 ? "sees" : "see"} reduced load`,
      detail: `This scenario reduces utilization by ${Math.abs(Math.round(relieved.reduce((s, d) => s + d.delta, 0) / relieved.length))}% on average — lowering burnout risk.`,
    });
  }

  // Top recommendations
  const topRecs = analysis.recommendations.slice(0, 3);

  const isEmpty = callouts.length === 0 && topRecs.length === 0;

  function severityStyle(s: Callout["severity"]) {
    if (s === "critical") return "border-destructive/40 bg-destructive/5";
    if (s === "warning") return "border-warning/40 bg-warning/5";
    if (s === "success") return "border-success/40 bg-success/5";
    return "border-accent/30 bg-accent/5";
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5">
        <Sparkles className="size-3.5 text-accent" />
        <span className="text-[11px] font-semibold text-accent uppercase tracking-wider">
          System Insights
        </span>
        {callouts.length > 0 && (
          <Badge
            variant="outline"
            className="text-[9px] px-1.5 ml-auto border-accent/40 text-accent"
          >
            {callouts.length} insight{callouts.length > 1 ? "s" : ""}
          </Badge>
        )}
      </div>

      {isEmpty && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="py-6 text-center space-y-2"
        >
          <CheckCircle2 className="size-8 text-success mx-auto" />
          <div className="text-xs font-semibold text-success">
            Scenario looks healthy
          </div>
          <div className="text-[11px] text-muted-foreground">
            No critical issues detected in this analysis
          </div>
        </motion.div>
      )}

      <div className="space-y-2">
        {callouts.map((c, i) => (
          <motion.div
            key={c.id}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.06 }}
            className={`rounded-lg border p-2.5 ${severityStyle(c.severity)}`}
          >
            <div className="flex items-start gap-2">
              {c.icon}
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-semibold text-foreground leading-snug">
                  {c.title}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5 leading-snug">
                  {c.detail}
                </div>
                {c.action && c.actionRoute && (
                  <button
                    type="button"
                    onClick={() => onNavigate(c.actionRoute!)}
                    className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-accent hover:text-accent/80 transition-colors"
                  >
                    {c.action} <ArrowRight className="size-2.5" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        ))}

        {topRecs.length > 0 && (
          <div className="pt-1 space-y-2">
            <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              Recommendations
            </div>
            {topRecs.map((rec, i) => (
              <motion.div
                key={rec.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: (callouts.length + i) * 0.06 }}
                className="rounded-lg border border-border/40 bg-card/30 p-2.5"
              >
                <div className="flex items-start gap-1.5">
                  <Lightbulb className="size-3.5 text-accent shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-medium text-foreground leading-snug">
                      {rec.title}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 leading-snug">
                      {rec.detail}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-2 h-6 text-[10px] px-2 gap-1"
                      onClick={() => onNavigate(rec.actionRoute)}
                      data-ocid={`btn-insight-rec-${rec.id}`}
                    >
                      Take Action <ArrowRight className="size-2.5" />
                    </Button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
