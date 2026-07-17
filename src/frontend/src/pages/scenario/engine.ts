import type { Project, ResourceAllocation, User } from "@/hooks/useBackend";
import {
  DEMO_ALLOCATIONS,
  DEMO_PTO_REQUESTS_EXTENDED,
} from "@/hooks/useBackend";
import type {
  ImpactAnalysis,
  Recommendation,
  RiskFlag,
  Scenario,
} from "./types";

// ── Skills map ────────────────────────────────────────────────────────────────

export const PROJECT_REQUIRED_SKILLS: Record<string, string[]> = {
  "proj-1": ["AutoCAD", "Structural Engineering", "Construction Docs"],
  "proj-2": ["AutoCAD", "Revit", "LEED", "Schematic Design"],
  "proj-3": ["BIM", "Project Management", "Seismic", "Design Development"],
  "proj-4": ["AutoCAD", "Schematic Design", "LEED"],
  "proj-5": ["Project Leadership", "QA/QC"],
};

// ── Utilities ────────────────────────────────────────────────────────────────

export function computeUserUtil(
  userId: string,
  allocs: ResourceAllocation[],
  users: User[],
): number {
  const user = users.find((u) => u.id === userId);
  if (!user) return 0;
  const cap = (user.weeklyHours * user.availabilityPct) / 100;
  const allocated = allocs
    .filter((a) => a.userId === userId)
    .reduce((s, a) => s + a.weeklyCapHours, 0);
  return cap > 0 ? Math.round((allocated / cap) * 100) : 0;
}

export function computeRiskScore(analysis: ImpactAnalysis): number {
  let score = analysis.riskFlags.length * 12;
  for (const d of analysis.utilizationDeltas) {
    if (d.after > 90) score += 15;
  }
  return Math.min(100, score);
}

export function getRiskLabel(
  score: number,
): "LOW RISK" | "MODERATE RISK" | "HIGH RISK" {
  if (score <= 33) return "LOW RISK";
  if (score <= 66) return "MODERATE RISK";
  return "HIGH RISK";
}

export function getUtilBg(pct: number): string {
  if (pct >= 110) return "var(--color-destructive, #ef4444)";
  if (pct >= 90) return "var(--color-warning, #f59e0b)";
  if (pct >= 60) return "var(--color-accent, #2dd4bf)";
  if (pct > 0) return "var(--color-success, #10b981)";
  return "hsl(var(--muted))";
}

export function utilLabel(pct: number): string {
  if (pct >= 110) return "text-destructive";
  if (pct >= 90) return "text-warning";
  if (pct >= 60) return "text-accent";
  return "text-success";
}

// ── Analysis engine ───────────────────────────────────────────────────────────

export function runAnalysis(
  scenario: Scenario,
  users: User[],
  projects: Project[],
  baseAllocs: ResourceAllocation[],
): ImpactAnalysis {
  let modAllocs: ResourceAllocation[] = baseAllocs.map((a) => ({ ...a }));

  for (const chg of scenario.changes) {
    if (chg.type === "resource_pto") {
      const hoursImpact = (chg.params.hoursImpact as number) ?? 0;
      modAllocs = modAllocs.map((a) =>
        a.userId === chg.params.userId
          ? {
              ...a,
              weeklyCapHours: Math.max(0, a.weeklyCapHours - hoursImpact / 4),
            }
          : a,
      );
    } else if (chg.type === "move_resource") {
      modAllocs = modAllocs.filter(
        (a) =>
          !(
            a.userId === chg.params.userId &&
            a.projectId === chg.params.fromProject
          ),
      );
      modAllocs.push({
        id: `synthetic-${chg.id}`,
        firmId: "firm-1",
        projectId: chg.params.toProject as string,
        userId: chg.params.userId as string,
        allocatedHours: ((chg.params.weeklyHours as number) ?? 10) * 4,
        weeklyCapHours: (chg.params.weeklyHours as number) ?? 10,
        role: "Reassigned",
        notes: "Scenario change",
        startDate: Date.now(),
        createdBy: "scenario",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    } else if (chg.type === "add_resource") {
      modAllocs.push({
        id: `synthetic-${chg.id}`,
        firmId: "firm-1",
        projectId: chg.params.projectId as string,
        userId: chg.params.userId as string,
        allocatedHours: ((chg.params.weeklyHours as number) ?? 10) * 4,
        weeklyCapHours: (chg.params.weeklyHours as number) ?? 10,
        role: "Added",
        notes: "Scenario change",
        startDate: Date.now(),
        createdBy: "scenario",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    } else if (chg.type === "remove_resource") {
      modAllocs = modAllocs.filter(
        (a) =>
          !(
            a.userId === chg.params.userId &&
            a.projectId === chg.params.projectId
          ),
      );
    }
  }

  // Per-user before/after
  const utilizationDeltas = users.map((user) => ({
    user,
    before: computeUserUtil(user.id, baseAllocs, users),
    after: computeUserUtil(user.id, modAllocs, users),
    delta:
      computeUserUtil(user.id, modAllocs, users) -
      computeUserUtil(user.id, baseAllocs, users),
  }));

  // Project health
  const projectHealth = projects
    .filter((p) => p.status === "active")
    .map((project) => {
      const beforeAlloc = baseAllocs
        .filter((a) => a.projectId === project.id)
        .reduce((s, a) => s + a.allocatedHours, 0);
      const afterAlloc = modAllocs
        .filter((a) => a.projectId === project.id)
        .reduce((s, a) => s + a.allocatedHours, 0);
      const budgetBefore =
        project.contractHours > 0
          ? Math.round((beforeAlloc / project.contractHours) * 100)
          : 0;
      const budgetAfter =
        project.contractHours > 0
          ? Math.round((afterAlloc / project.contractHours) * 100)
          : 0;
      const riskDelta: "improved" | "worsened" | "unchanged" =
        budgetAfter < budgetBefore
          ? "improved"
          : budgetAfter > budgetBefore
            ? "worsened"
            : "unchanged";
      return { project, budgetBefore, budgetAfter, riskDelta };
    });

  // Skill gaps
  const skillGaps = projects
    .filter((p) => p.status === "active")
    .map((project) => {
      const required = PROJECT_REQUIRED_SKILLS[project.id] ?? [];
      const assigned = modAllocs
        .filter((a) => a.projectId === project.id)
        .map((a) => users.find((u) => u.id === a.userId))
        .filter(Boolean) as User[];
      const covered = new Set<string>();
      for (const u of assigned) for (const sk of u.skills) covered.add(sk);
      const missing = required.filter((r) => !covered.has(r));
      const matchScore =
        required.length > 0
          ? Math.round(
              ((required.length - missing.length) / required.length) * 100,
            )
          : 100;
      return {
        projectId: project.id,
        projectName: project.name,
        missingSkills: missing,
        matchScore,
      };
    });

  // Risk flags
  const riskFlags: RiskFlag[] = [];

  for (const u of utilizationDeltas) {
    if (u.after > 110) {
      riskFlags.push({
        id: `over-${u.user.id}`,
        severity: "Critical",
        title: `${u.user.name.split(" ")[0]} over-allocated at ${u.after}%`,
        detail: `${u.user.name} is at ${u.after}% utilization — burnout risk and quality degradation likely.`,
        action: "Reallocate",
      });
    }
  }

  for (const sg of skillGaps) {
    if (sg.missingSkills.length > 0) {
      riskFlags.push({
        id: `skillgap-${sg.projectId}`,
        severity: "High",
        title: `${sg.projectName} missing ${sg.missingSkills.length} skill(s)`,
        detail: `Required but unmet: ${sg.missingSkills.join(", ")}. Delivery risk.`,
        action: "Assign Skilled Resource",
      });
    }
  }

  const allSkills = new Set(users.flatMap((u) => u.skills));
  for (const skill of allSkills) {
    const holders = users.filter((u) => u.skills.includes(skill));
    if (holders.length === 1) {
      riskFlags.push({
        id: `spof-${skill}`,
        severity: "Medium",
        title: `Only ${holders[0].name.split(" ")[0]} has "${skill}"`,
        detail:
          "Single point of failure — if unavailable, this skill is lost firm-wide.",
        action: "Plan Cross-Training",
      });
    }
  }

  for (const pto of DEMO_PTO_REQUESTS_EXTENDED) {
    if (pto.status !== "Approved") continue;
    const affectedProjects = modAllocs
      .filter((a) => a.userId === pto.userId)
      .map((a) => projects.find((p) => p.id === a.projectId))
      .filter(Boolean) as Project[];
    if (affectedProjects.length > 0) {
      riskFlags.push({
        id: `pto-${pto.userId}`,
        severity: "Medium",
        title: `PTO conflict: ${users.find((u) => u.id === pto.userId)?.name.split(" ")[0]} leave ${pto.startDate}`,
        detail: `${pto.hoursImpact}h impact on ${affectedProjects.map((p) => p.name).join(", ")}.`,
        action: "Redistribute Hours",
      });
    }
  }

  // Subcontractor cost flags
  for (const chg of scenario.changes) {
    if (chg.type === "add_resource" || chg.type === "move_resource") {
      const user = users.find((u) => u.id === chg.params.userId);
      if (user?.employmentType === "subcontractor") {
        riskFlags.push({
          id: `subcon-${chg.id}`,
          severity: "Medium",
          title: `Subcontractor rates apply for ${user.name.split(" ")[0]}`,
          detail:
            "Subcontractor rates are typically 25–40% above blended staff cost.",
          action: "Review Budget",
        });
      }
    }
  }

  // Recommendations
  const recommendations: Recommendation[] = [];
  for (const u of utilizationDeltas) {
    if (u.after < 50 && u.after > 0) {
      recommendations.push({
        id: `rec-idle-${u.user.id}`,
        priority: "high",
        title: `${u.user.name.split(" ")[0]} has ${50 - u.after}% unused capacity`,
        detail: `At ${u.after}% utilization, ${u.user.name} can absorb more work. Assign to an under-resourced project.`,
        actionRoute: "/resources",
      });
    }
  }
  for (const sg of skillGaps) {
    if (sg.missingSkills.length > 0) {
      recommendations.push({
        id: `rec-skill-${sg.projectId}`,
        priority: "medium",
        title: `Close skill gap on ${sg.projectName}`,
        detail: `${sg.missingSkills.join(", ")} are needed. Consider hiring or reallocating a team member.`,
        actionRoute: "/resources",
      });
    }
  }

  return {
    utilizationDeltas,
    projectHealth,
    skillGaps,
    riskFlags: riskFlags.sort((a, b) => {
      const order = { Critical: 0, High: 1, Medium: 2, Low: 3 };
      return order[a.severity] - order[b.severity];
    }),
    recommendations,
  };
}

// ── Comparison metrics ────────────────────────────────────────────────────────

export function getComparisonMetric(
  scenario: Scenario,
  metric: string,
  users: User[],
  analyses: Record<string, ImpactAnalysis>,
): string {
  if (scenario.isBaseline) {
    const totalCap = users.reduce(
      (s, u) => s + (u.weeklyHours * u.availabilityPct) / 100,
      0,
    );
    const totalAlloc = DEMO_ALLOCATIONS.reduce(
      (s, a) => s + a.weeklyCapHours,
      0,
    );
    if (metric === "util")
      return `${Math.round((totalAlloc / totalCap) * 100)}%`;
    if (metric === "over") return "0";
    if (metric === "risks") return "8";
    if (metric === "gaps") return "2";
    return "—";
  }
  const analysis = analyses[scenario.id];
  if (!analysis) return "—";
  if (metric === "util") {
    const after = analysis.utilizationDeltas.filter((d) => d.after > 0);
    const avg =
      after.length > 0
        ? Math.round(after.reduce((s, d) => s + d.after, 0) / after.length)
        : 0;
    return `${avg}%`;
  }
  if (metric === "over")
    return `${analysis.utilizationDeltas.filter((d) => d.after > 110).length}`;
  if (metric === "risks") return `${analysis.riskFlags.length}`;
  if (metric === "gaps")
    return `${analysis.skillGaps.filter((sg) => sg.missingSkills.length > 0).length}`;
  return "—";
}
