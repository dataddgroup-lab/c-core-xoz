// ─────────────────────────────────────────────────────────────────────────────
// BQEPlannerGuide — 7-step immersive "How It Works" guide for Scenario Planner
// Follows the exact structure of ScenarioBuilderGuide.tsx — lighter green theme
// ─────────────────────────────────────────────────────────────────────────────

import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileStack,
  Layers,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

interface StepDef {
  title: string;
  subtitle: string;
  description: string;
  whyItMatters: string;
  quickTip?: string;
  illustration: React.ReactNode;
}

// ─── Step 1: Import Your Data ─────────────────────────────────────────────────
function IllustrationImport() {
  const domains = [
    "Resources.csv",
    "Projects.csv",
    "Allocations.csv",
    "TimeEntries.csv",
    "Activities.csv",
  ];
  const mapped = [
    { source: "emp_name", target: "name", ok: true },
    { source: "skill_list", target: "skills[]", ok: true },
    { source: "proj_code", target: "projectId", ok: true },
    { source: "hrs_logged", target: "hoursLogged", ok: false },
  ];
  return (
    <div className="w-full flex flex-col gap-2.5">
      {/* Upload zone */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.4 }}
        className="rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 px-4 py-3 flex flex-col items-center gap-1.5"
      >
        <div className="size-8 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center">
          <Download className="size-4 text-primary" />
        </div>
        <p className="text-[10px] font-bold text-primary text-center">
          Drop CSV files here or click to upload
        </p>
        <p className="text-[9px] text-muted-foreground text-center">
          Supports CSV, XLSX · Auto-detects column names
        </p>
      </motion.div>

      {/* File list */}
      <div className="flex flex-col gap-1">
        {domains.map((f, i) => (
          <motion.div
            key={f}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1 + 0.3, duration: 0.35 }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-card"
          >
            <FileStack className="size-3 text-primary shrink-0" />
            <span className="text-[9px] text-foreground flex-1 font-medium">
              {f}
            </span>
            <span className="text-[8px] px-1.5 py-0.5 rounded-full bg-success/15 border border-success/25 text-success font-bold">
              ✓ Mapped
            </span>
          </motion.div>
        ))}
      </div>

      {/* Field mapping table */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8, duration: 0.4 }}
        className="rounded-lg border border-border bg-muted/30 overflow-hidden"
      >
        <div className="grid grid-cols-3 px-2.5 py-1 bg-muted/50 border-b border-border">
          <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
            Your Column
          </span>
          <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
            → Mapped To
          </span>
          <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground text-right">
            Status
          </span>
        </div>
        {mapped.map((m, i) => (
          <div
            key={m.source}
            className={`grid grid-cols-3 px-2.5 py-1.5 ${i < mapped.length - 1 ? "border-b border-border" : ""}`}
          >
            <span className="text-[9px] text-foreground font-mono">
              {m.source}
            </span>
            <span className="text-[9px] text-primary font-mono">
              {m.target}
            </span>
            <span
              className={`text-[9px] text-right font-bold ${m.ok ? "text-success" : "text-warning"}`}
            >
              {m.ok ? "✓ Auto" : "⚠ Review"}
            </span>
          </div>
        ))}
      </motion.div>

      {/* Demo data CTA */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.1, duration: 0.35 }}
        className="flex items-center justify-center py-2 rounded-lg border border-primary/30 bg-primary/5 gap-1.5 cursor-default"
      >
        <Sparkles className="size-3 text-primary" />
        <span className="text-[9px] font-bold text-primary">
          Or click "Load Demo Data" to explore instantly
        </span>
      </motion.div>
    </div>
  );
}

// ─── Step 2: Meet Your Data Mart ──────────────────────────────────────────────
function IllustrationDataMart() {
  const tables = [
    {
      name: "Resources",
      rows: 9,
      icon: "👤",
      color: "border-primary/40 bg-primary/5 text-primary",
    },
    {
      name: "Activities",
      rows: 12,
      icon: "🏷️",
      color: "border-accent/40 bg-accent/5 text-accent-foreground",
    },
    {
      name: "Allocations",
      rows: 24,
      icon: "📅",
      color: "border-success/40 bg-success/5 text-success",
    },
    {
      name: "Actuals",
      rows: 147,
      icon: "⏱️",
      color: "border-warning/40 bg-warning/5 text-warning-foreground",
    },
    {
      name: "Projects",
      rows: 6,
      icon: "📁",
      color: "border-primary/30 bg-primary/5 text-primary",
    },
  ];
  const links = [
    { from: 0, to: 2, label: "resourceId" },
    { from: 4, to: 2, label: "projectId" },
    { from: 1, to: 2, label: "activityId" },
  ];
  return (
    <div className="w-full flex flex-col gap-2.5">
      {/* Table cards */}
      <div className="grid grid-cols-5 gap-1.5">
        {tables.map((t, i) => (
          <motion.div
            key={t.name}
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{
              delay: i * 0.1 + 0.2,
              duration: 0.4,
              type: "spring",
              stiffness: 240,
            }}
            className={`rounded-lg border p-2 flex flex-col items-center gap-1 cursor-default ${t.color}`}
          >
            <span className="text-base">{t.icon}</span>
            <span className="text-[8px] font-black text-center leading-tight">
              {t.name}
            </span>
            <span className="text-[8px] font-mono text-muted-foreground">
              {t.rows} rows
            </span>
          </motion.div>
        ))}
      </div>

      {/* Relationship lines visual */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.8, duration: 0.4 }}
        className="rounded-lg border border-border bg-muted/20 px-3 py-2.5 flex flex-col gap-1.5"
      >
        <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mb-1">
          Relationships
        </div>
        {links.map((l, i) => (
          <motion.div
            key={`${l.from}-${l.to}`}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.9 + i * 0.12, duration: 0.3 }}
            className="flex items-center gap-1.5"
          >
            <span className="text-[9px] font-bold text-primary">
              {tables[l.from].name}
            </span>
            <span className="text-[8px] text-muted-foreground">→</span>
            <span className="text-[9px] font-mono text-muted-foreground">
              {l.label}
            </span>
            <span className="text-[8px] text-muted-foreground">→</span>
            <span className="text-[9px] font-bold text-primary">
              {tables[l.to].name}
            </span>
          </motion.div>
        ))}
      </motion.div>

      {/* Sample row */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2, duration: 0.35 }}
        className="rounded-lg border border-border bg-card overflow-hidden"
      >
        <div className="px-2.5 py-1 bg-muted/50 border-b border-border flex items-center gap-1.5">
          <Database className="size-3 text-primary" />
          <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
            Resources — Sample Row
          </span>
        </div>
        <div className="grid grid-cols-3 gap-0 divide-x divide-border">
          {[
            ["name", "Sarah Chen"],
            ["role", "Sr. Architect"],
            ["skills", "BIM, Revit"],
          ].map(([k, v]) => (
            <div key={k} className="px-2 py-1.5">
              <div className="text-[7px] text-muted-foreground uppercase">
                {k}
              </div>
              <div className="text-[9px] font-medium text-foreground truncate">
                {v}
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

// ─── Step 3: Create a Scenario ────────────────────────────────────────────────
function IllustrationScenarioCreate() {
  const scenarios = [
    {
      name: "Q3 Staffing Rebalance",
      status: "Active",
      statusColor: "bg-success/15 text-success border-success/25",
      dot: "bg-success",
    },
    {
      name: "Hire 2 Junior Architects",
      status: "Draft",
      statusColor: "bg-muted text-muted-foreground border-border",
      dot: "bg-primary/50",
    },
    {
      name: "Delay Harbor Project",
      status: "Draft",
      statusColor: "bg-muted text-muted-foreground border-border",
      dot: "bg-primary/40",
    },
  ];
  return (
    <div className="w-full flex flex-col gap-2.5">
      {/* New scenario dialog mock */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{
          delay: 0.2,
          duration: 0.4,
          type: "spring",
          stiffness: 260,
        }}
        className="rounded-xl border border-primary/40 bg-card shadow-md p-3 flex flex-col gap-2"
      >
        <div className="flex items-center gap-2">
          <div className="size-6 rounded-lg bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Layers className="size-3 text-primary" />
          </div>
          <span className="text-[10px] font-black text-foreground">
            Create New Scenario
          </span>
        </div>
        <div>
          <div className="text-[8px] text-muted-foreground mb-0.5">
            Scenario Name
          </div>
          <div className="h-6 rounded-md border border-primary/40 bg-primary/5 px-2 flex items-center">
            <span className="text-[9px] text-foreground font-medium">
              Q3 Staffing Rebalance
            </span>
            <span className="ml-0.5 inline-block w-[2px] h-3 bg-primary animate-pulse" />
          </div>
        </div>
        <div>
          <div className="text-[8px] text-muted-foreground mb-0.5">
            Description (optional)
          </div>
          <div className="h-6 rounded-md border border-border bg-muted/30 px-2 flex items-center">
            <span className="text-[9px] text-muted-foreground">
              Test resource reallocation for Q3...
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex-1 flex items-center justify-center py-1.5 rounded-md bg-primary/10 border border-primary/25 cursor-default">
            <span className="text-[8px] text-muted-foreground">Cancel</span>
          </div>
          <div className="flex-1 flex items-center justify-center py-1.5 rounded-md bg-primary border border-primary/80 cursor-default">
            <span className="text-[9px] font-bold text-primary-foreground">
              Create Scenario
            </span>
          </div>
        </div>
      </motion.div>

      {/* Existing scenarios */}
      <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground px-1">
        Your Scenarios
      </div>
      {scenarios.map((s, i) => (
        <motion.div
          key={s.name}
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: i * 0.12 + 0.6, duration: 0.35 }}
          className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-border bg-card"
        >
          <div className={`size-2 rounded-full shrink-0 ${s.dot}`} />
          <span className="text-[9px] font-medium text-foreground flex-1 truncate">
            {s.name}
          </span>
          <span
            className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full border ${s.statusColor}`}
          >
            {s.status}
          </span>
        </motion.div>
      ))}

      {/* Tip callout */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.1, duration: 0.3 }}
        className="flex items-start gap-2 px-2.5 py-2 rounded-lg border border-primary/20 bg-primary/5"
      >
        <Sparkles className="size-3 text-primary mt-0.5 shrink-0" />
        <p className="text-[9px] text-foreground leading-snug">
          <strong className="text-primary">
            Your original import is never modified.
          </strong>{" "}
          Each scenario is its own safe sandbox.
        </p>
      </motion.div>
    </div>
  );
}

// ─── Step 4: Skill-Based Matching ─────────────────────────────────────────────
function IllustrationSkillMatch() {
  const resources = [
    {
      name: "Sarah Chen",
      skills: ["BIM", "Revit", "Structural"],
      match: 96,
      matchColor: "text-success",
      bar: "bg-success",
    },
    {
      name: "James Okafor",
      skills: ["MEP", "AutoCAD"],
      match: 72,
      matchColor: "text-warning-foreground",
      bar: "bg-warning",
    },
    {
      name: "Priya Nair",
      skills: ["Landscape", "Civil"],
      match: 34,
      matchColor: "text-destructive",
      bar: "bg-destructive",
    },
  ];
  return (
    <div className="w-full flex flex-col gap-2.5">
      {/* Activity header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.35 }}
        className="rounded-lg border border-border bg-muted/30 px-2.5 py-2 flex items-center gap-2"
      >
        <BarChart3 className="size-3.5 text-primary shrink-0" />
        <div className="flex-1">
          <div className="text-[9px] font-black text-foreground">
            Harbor Mixed-Use · Structural Engineering
          </div>
          <div className="flex gap-1 mt-0.5">
            {["Structural", "BIM", "Revit"].map((tag) => (
              <span
                key={tag}
                className="text-[7px] px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/25 text-primary font-bold"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div className="text-[8px] text-muted-foreground">Required skills</div>
      </motion.div>

      {/* Resource match cards */}
      {resources.map((r, i) => (
        <motion.div
          key={r.name}
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: i * 0.15 + 0.3, duration: 0.4 }}
          className="rounded-lg border border-border bg-card p-2.5 flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] font-bold text-foreground">
              {r.name}
            </span>
            <span
              className={`text-[10px] font-black tabular-nums ${r.matchColor}`}
            >
              {r.match}% match
            </span>
          </div>
          <div className="flex gap-1 flex-wrap">
            {r.skills.map((s) => (
              <span
                key={s}
                className="text-[7px] px-1.5 py-0.5 rounded-full bg-muted border border-border text-muted-foreground"
              >
                {s}
              </span>
            ))}
          </div>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <motion.div
              className={`h-full rounded-full ${r.bar}`}
              initial={{ width: 0 }}
              animate={{ width: `${r.match}%` }}
              transition={{
                delay: i * 0.15 + 0.6,
                duration: 0.5,
                ease: "easeOut",
              }}
            />
          </div>
        </motion.div>
      ))}

      {/* Skill gap warning */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.0, duration: 0.35 }}
        className="rounded-lg border border-destructive/40 bg-destructive/5 px-2.5 py-2 flex items-start gap-2"
      >
        <span className="text-sm shrink-0">⚠️</span>
        <p className="text-[9px] text-foreground leading-snug">
          <strong className="text-destructive">Skill Gap Detected:</strong>{" "}
          Harbor Mixed-Use needs "Structural" — only 1 of 9 resources qualifies.
        </p>
      </motion.div>
    </div>
  );
}

// ─── Step 5: What-If Modeling ──────────────────────────────────────────────────
function IllustrationWhatIf() {
  const [sliderVal] = useState(72);
  return (
    <div className="w-full flex flex-col gap-2.5">
      {/* Allocation editor */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.4 }}
        className="rounded-xl border border-border bg-card p-3 flex flex-col gap-2"
      >
        <div className="text-[9px] font-black uppercase tracking-widest text-primary mb-0.5">
          Edit Allocation
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-medium text-foreground">
            Sarah Chen → Harbor Mixed-Use
          </span>
          <span className="text-[10px] font-black tabular-nums text-primary">
            {sliderVal}%
          </span>
        </div>
        {/* Fake slider */}
        <div className="h-2 rounded-full bg-muted overflow-hidden relative">
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full bg-primary"
            initial={{ width: "40%" }}
            animate={{ width: `${sliderVal}%` }}
            transition={{ delay: 0.5, duration: 0.6, ease: "easeOut" }}
          />
        </div>
        <div className="flex justify-between text-[7px] text-muted-foreground">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
      </motion.div>

      {/* Reassign dropdown mock */}
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5, duration: 0.35 }}
        className="rounded-lg border border-border bg-card px-2.5 py-2 flex items-center gap-2"
      >
        <span className="text-[9px] text-muted-foreground">Reassign to:</span>
        <div className="flex-1 h-6 rounded-md border border-border bg-muted/30 px-2 flex items-center justify-between">
          <span className="text-[9px] text-foreground">James Okafor</span>
          <span className="text-[8px] text-muted-foreground">▾</span>
        </div>
      </motion.div>

      {/* Live recalculation indicators */}
      <div className="rounded-lg border border-border bg-muted/20 p-2.5 flex flex-col gap-1.5">
        <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mb-0.5">
          Live Recalculation
        </div>
        {[
          {
            label: "Sarah Chen Utilization",
            before: "108%",
            after: "72%",
            improved: true,
          },
          {
            label: "James Okafor Utilization",
            before: "41%",
            after: "67%",
            improved: true,
          },
          {
            label: "Harbor Budget Impact",
            before: "$0",
            after: "+$2,400",
            improved: false,
          },
        ].map((row, i) => (
          <motion.div
            key={row.label}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.7 + i * 0.1, duration: 0.3 }}
            className="flex items-center gap-1.5 text-[9px]"
          >
            <span className="text-muted-foreground flex-1">{row.label}</span>
            <span className="line-through text-muted-foreground/60 tabular-nums">
              {row.before}
            </span>
            <span className="text-[8px] text-muted-foreground">→</span>
            <span
              className={`font-bold tabular-nums ${row.improved ? "text-success" : "text-warning-foreground"}`}
            >
              {row.after}
            </span>
          </motion.div>
        ))}
      </div>

      {/* Actions row */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.1, duration: 0.3 }}
        className="flex gap-2"
      >
        {["Add Task", "Remove Task", "Change Skills"].map((action) => (
          <div
            key={action}
            className="flex-1 flex items-center justify-center py-1.5 rounded-md border border-primary/30 bg-primary/5 cursor-default"
          >
            <span className="text-[8px] font-semibold text-primary">
              {action}
            </span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ─── Step 6: The Plan View ────────────────────────────────────────────────────
function IllustrationPlanView() {
  const recs = [
    {
      impact: "CRITICAL",
      impactCls: "bg-destructive/15 text-destructive border-destructive/30",
      text: "Move 12h from Sarah Chen to James Okafor on Harbor Mixed-Use",
      action: "Apply",
    },
    {
      impact: "HIGH",
      impactCls: "bg-warning/15 text-warning-foreground border-warning/30",
      text: "Add 1 Sr. Architect to Meridian Phase 3 — skill gap in Revit",
      action: "Apply",
    },
    {
      impact: "MED",
      impactCls: "bg-primary/15 text-primary border-primary/30",
      text: "Shift Civic Center kickoff 2 weeks — aligns with Priya's PTO return",
      action: "Review",
    },
  ];
  const resources = [
    { name: "Sarah Chen", pct: 108, color: "bg-destructive" },
    { name: "James Okafor", pct: 67, color: "bg-success" },
    { name: "Priya Nair", pct: 85, color: "bg-warning" },
  ];
  return (
    <div className="w-full flex flex-col gap-2.5">
      {/* Health score */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{
          delay: 0.2,
          duration: 0.4,
          type: "spring",
          stiffness: 240,
        }}
        className="flex items-center justify-between px-3 py-2 rounded-xl border border-warning/40 bg-warning/5"
      >
        <div className="flex items-center gap-2">
          <span className="text-base">📊</span>
          <div>
            <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
              Plan Health Score
            </div>
            <div className="text-[11px] font-black text-warning-foreground">
              NEEDS ATTENTION
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-black tabular-nums text-warning-foreground">
            62
          </div>
          <div className="text-[8px] text-muted-foreground">/100</div>
        </div>
      </motion.div>

      {/* Capacity bars */}
      <div className="rounded-lg border border-border bg-muted/20 p-2.5 flex flex-col gap-1.5">
        <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mb-0.5">
          Capacity by Resource
        </div>
        {resources.map((r, i) => (
          <div key={r.name} className="flex items-center gap-2">
            <span className="text-[8px] text-foreground w-[80px] truncate shrink-0">
              {r.name}
            </span>
            <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${r.color}`}
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(r.pct, 100)}%` }}
                transition={{
                  delay: i * 0.12 + 0.5,
                  duration: 0.5,
                  ease: "easeOut",
                }}
              />
            </div>
            <span
              className={`text-[9px] font-bold tabular-nums w-8 text-right shrink-0 ${r.pct > 100 ? "text-destructive" : r.pct > 80 ? "text-warning-foreground" : "text-success"}`}
            >
              {r.pct}%
            </span>
          </div>
        ))}
      </div>

      {/* Recommendations */}
      <div className="flex flex-col gap-1.5">
        {recs.map((rec, i) => (
          <motion.div
            key={rec.text.slice(0, 20)}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.13 + 0.7, duration: 0.35 }}
            className="rounded-lg border border-border bg-card p-2 flex items-start gap-2"
          >
            <span
              className={`text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full border shrink-0 mt-0.5 ${rec.impactCls}`}
            >
              {rec.impact}
            </span>
            <p className="text-[8px] text-foreground leading-snug flex-1">
              {rec.text}
            </p>
            <button
              type="button"
              className="shrink-0 text-[8px] font-bold px-2 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary cursor-default"
            >
              {rec.action}
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─── Step 7: Export & Share ────────────────────────────────────────────────────
function IllustrationExport() {
  const csvFiles = [
    "resources.csv",
    "activities.csv",
    "allocations.csv",
    "actuals.csv",
    "projects.csv",
  ];
  return (
    <div className="w-full flex flex-col gap-2.5">
      {/* Two export options */}
      <div className="grid grid-cols-2 gap-2">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.93 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            delay: 0.2,
            duration: 0.4,
            type: "spring",
            stiffness: 240,
          }}
          className="rounded-xl border border-primary/40 bg-primary/5 p-3 flex flex-col items-center gap-2 cursor-default"
        >
          <div className="size-8 rounded-lg bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Download className="size-4 text-primary" />
          </div>
          <span className="text-[9px] font-black text-foreground text-center leading-tight">
            Export for Re-Import
          </span>
          <span className="text-[8px] text-muted-foreground text-center leading-tight">
            Full JSON snapshot — restores everything
          </span>
          <div className="w-full flex items-center justify-center py-1 rounded-md bg-primary/10 border border-primary/25">
            <span className="text-[8px] font-bold text-primary">
              scenario_q3.json
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.93 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            delay: 0.3,
            duration: 0.4,
            type: "spring",
            stiffness: 240,
          }}
          className="rounded-xl border border-accent/40 bg-accent/5 p-3 flex flex-col items-center gap-2 cursor-default"
        >
          <div className="size-8 rounded-lg bg-accent/10 border border-accent/25 flex items-center justify-center">
            <BarChart3 className="size-4 text-accent-foreground" />
          </div>
          <span className="text-[9px] font-black text-foreground text-center leading-tight">
            Export for Power BI
          </span>
          <span className="text-[8px] text-muted-foreground text-center leading-tight">
            5 clean CSV files + data model guide
          </span>
          <div className="w-full flex items-center justify-center py-1 rounded-md bg-accent/10 border border-accent/25">
            <span className="text-[8px] font-bold text-accent-foreground">
              powerbi_pack.zip
            </span>
          </div>
        </motion.div>
      </div>

      {/* CSV file list */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6, duration: 0.35 }}
        className="rounded-lg border border-border bg-muted/20 px-2.5 py-2 flex flex-col gap-1"
      >
        <div className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mb-0.5">
          Power BI Pack Contents
        </div>
        {csvFiles.map((f, i) => (
          <motion.div
            key={f}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.7 + i * 0.07, duration: 0.25 }}
            className="flex items-center gap-2"
          >
            <CheckCircle2 className="size-2.5 text-success shrink-0" />
            <span className="text-[8px] font-mono text-foreground">{f}</span>
            <span className="text-[7px] text-muted-foreground ml-auto">
              ISO dates · tabular nums
            </span>
          </motion.div>
        ))}
      </motion.div>

      {/* Power BI data model hint */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 1.1, duration: 0.35 }}
        className="rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-2 flex items-start gap-2"
      >
        <span className="text-sm shrink-0">📐</span>
        <p className="text-[9px] text-foreground leading-snug">
          <strong className="text-primary">Built-in data model guide</strong>{" "}
          shows exactly how to join the tables in Power BI — no configuration
          guesswork.
        </p>
      </motion.div>
    </div>
  );
}

// ─── Step definitions ─────────────────────────────────────────────────────────

function buildSteps(): StepDef[] {
  return [
    {
      title: "Import Your Data",
      subtitle: "Your data, your format — auto-mapped",
      description:
        "Start by uploading CSV or Excel files for any of the five data domains: Resources, Projects, Allocations, Time Entries, and Activities. The planner auto-detects your column names and maps them to the standard schema. Any columns it can't map are flagged for a quick manual review — no data is silently dropped.",
      whyItMatters:
        "Your real data stays in the planner — we never modify your source files. If an import fails validation, everything rolls back automatically.",
      quickTip:
        'Click "Load Demo Data" to instantly explore the full module with the Meridian Design Group example firm — no upload required.',
      illustration: <IllustrationImport />,
    },
    {
      title: "Meet Your Data Mart",
      subtitle: "Five connected tables — one source of truth",
      description:
        "After import, your data is organized into five connected tables: Resources, Activities, Allocations, Actuals (time actually logged), and Projects. These are the building blocks for all scenario analysis. Every number in the planner traces back to a specific row — nothing is computed from hidden assumptions.",
      whyItMatters:
        "Every number in the planner traces back to a specific row in your data. No black boxes, no guesswork — you can always audit where a figure came from.",
      quickTip:
        "Click any row in any table to see what other records reference it — useful for tracing why a resource appears over-allocated.",
      illustration: <IllustrationDataMart />,
    },
    {
      title: "Create a Scenario",
      subtitle: "Your original import is always safe",
      description:
        "A scenario is a sandbox copy of your data that you can freely edit without touching the original import. Click 'New Scenario', give it a descriptive name like 'Q3 Staffing Rebalance', and you get a personal workspace to experiment. Run 5 different what-if models side by side — each is isolated from the others.",
      whyItMatters:
        "Run 5 different what-if staffing models side by side. The original import is always safe — you can create a new scenario from it at any time.",
      quickTip:
        "Duplicate an existing scenario to start from a tested baseline rather than from scratch.",
      illustration: <IllustrationScenarioCreate />,
    },
    {
      title: "Skill-Based Resource Matching",
      subtitle: "Right person for every task",
      description:
        "The planner compares each project activity's required skills against your team's skill profiles. It automatically finds the best resource match by skill tags and bill/cost rates — and flags any gaps where no one on your team has the needed skills. You see match percentages for every candidate, ranked by fit.",
      whyItMatters:
        "Stop assigning people based on availability alone. Skill-based matching finds the right person for each task — and warns you before a gap becomes a delivery risk.",
      quickTip:
        "Add skill tags to your team members' profiles to get better match results — even adding 2–3 skills per person significantly improves matching accuracy.",
      illustration: <IllustrationSkillMatch />,
    },
    {
      title: "What-If Modeling",
      subtitle: "See the full ripple effect before it happens",
      description:
        "This is where planning gets powerful. Shift allocations to move hours between time periods. Reassign activities from one resource to another. Change skill requirements for a task. Add or remove tasks entirely. Every change instantly recalculates capacity, utilization, and cost across the scenario — in real time.",
      whyItMatters:
        "See the full ripple effect of a staffing change before it ever happens in real life. Model the risk of a decision in seconds, not days.",
      quickTip:
        "Try moving Sarah Chen's overflow hours to James Okafor — the planner will immediately tell you if he has the required skills and available capacity.",
      illustration: <IllustrationWhatIf />,
    },
    {
      title: "The Plan View",
      subtitle: "Data becomes decisions",
      description:
        "The Plan View assembles everything into a decision-ready summary. See your overall plan health score, capacity vs. demand for every resource, skill coverage gaps, over-allocated staff, and over-budget projects — all on one screen. Actionable recommendations tell you exactly what to change and why, ranked by impact.",
      whyItMatters:
        "Turn your data into decisions. Each recommendation has an Apply button — one click makes the change directly in your scenario so you can see the effect immediately.",
      quickTip:
        "Check the CRITICAL flags first — they represent risks that will surface in execution if left unresolved.",
      illustration: <IllustrationPlanView />,
    },
    {
      title: "Export & Share",
      subtitle: "Your work doesn't stay locked in the app",
      description:
        "When your scenario is ready, export it two ways. Export for Re-Import creates a full JSON snapshot that restores this exact scenario — edits and all — if you ever need to reload it. Export for Power BI generates a clean CSV pack (one file per data domain) with a built-in data model guide showing exactly how to connect the tables.",
      whyItMatters:
        "Your planning work doesn't stay locked in the app. Share it, archive it, or build Power BI dashboards from it — the data is yours in open, portable formats.",
      quickTip:
        "The Power BI CSV pack uses consistent column headers and ISO 8601 dates — it loads cleanly without any transformation step.",
      illustration: <IllustrationExport />,
    },
  ];
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function BQEPlannerGuide({ isOpen, onClose }: Props) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const closeRef = useRef<HTMLButtonElement>(null);
  const steps = buildSteps();
  const total = steps.length;

  useEffect(() => {
    if (isOpen) {
      setStep(0);
      const timer = setTimeout(() => closeRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const goNext = useCallback(() => {
    setDirection(1);
    setStep((s) => Math.min(s + 1, total - 1));
  }, [total]);

  const goPrev = useCallback(() => {
    setDirection(-1);
    setStep((s) => Math.max(s - 1, 0));
  }, []);

  const jumpTo = useCallback(
    (idx: number) => {
      setDirection(idx > step ? 1 : -1);
      setStep(idx);
    },
    [step],
  );

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isOpen, onClose, goNext, goPrev]);

  const current = steps[step];

  const variants = {
    enter: (dir: number) => ({ x: dir > 0 ? 32 : -32, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir > 0 ? -32 : 32, opacity: 0 }),
  };

  if (!isOpen) return null;

  return (
    <dialog
      open
      className="fixed inset-0 z-[100] w-full h-full flex items-center justify-center bg-transparent p-0 m-0 max-w-none max-h-none border-0"
      aria-label="Scenario Planner How It Works Guide"
      aria-modal="true"
    >
      {/* Backdrop */}
      <motion.div
        key="bqe-guide-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal panel */}
      <motion.div
        key="bqe-guide-panel"
        initial={{ opacity: 0, scale: 0.93, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.93, y: 20 }}
        transition={{
          duration: 0.32,
          type: "spring",
          stiffness: 280,
          damping: 26,
        }}
        className="relative z-10 w-[90vw] max-w-6xl h-[90vh] max-h-[800px] flex flex-col rounded-2xl overflow-hidden bg-card border border-border shadow-2xl"
      >
        {/* Accent glow bar at top */}
        <div className="absolute top-0 left-0 right-0 h-[3px] rounded-t-2xl bg-primary transition-all duration-500" />

        {/* ── HEADER ──────────────────────────────────────────────────────── */}
        <div className="shrink-0 px-6 pt-5 pb-4 border-b border-border">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="size-9 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 border border-primary/30">
                <BookOpen className="size-4 text-primary" />
              </div>
              <div>
                <h2 className="text-base font-bold text-foreground leading-tight">
                  Scenario Planner Guide
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Import data, model scenarios, and export insights — master it
                  in 7 steps
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Step dots */}
              <div
                className="flex items-center gap-1.5"
                role="tablist"
                aria-label="Guide steps"
              >
                {steps.map((s, i) => (
                  <button
                    key={s.title}
                    type="button"
                    role="tab"
                    aria-selected={i === step}
                    onClick={() => jumpTo(i)}
                    aria-label={`Step ${i + 1}: ${s.title}`}
                    data-ocid={`bqe-guide.step-dot.${i + 1}`}
                    className={`rounded-full transition-all duration-300 border-0 outline-none cursor-pointer p-0 shrink-0 ${
                      i === step
                        ? "bg-primary"
                        : i < step
                          ? "bg-primary/40"
                          : "bg-muted border border-border"
                    }`}
                    style={{ width: i === step ? 24 : 8, height: 8 }}
                  />
                ))}
              </div>

              <button
                type="button"
                ref={closeRef}
                onClick={onClose}
                className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                aria-label="Close guide"
                data-ocid="bqe-guide.close_button"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ── BODY: two-panel layout ───────────────────────────────────────── */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <AnimatePresence custom={direction} mode="wait">
            <motion.div
              key={step}
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.26, ease: [0.4, 0, 0.2, 1] }}
              className="h-full flex"
            >
              {/* ── LEFT PANEL (40%) ── */}
              <div className="w-2/5 shrink-0 flex flex-col gap-5 p-6 border-r border-border overflow-y-auto">
                {/* Step label */}
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest bg-primary/10 text-primary border border-primary/30">
                    Step {step + 1} of {total}
                  </div>
                </div>

                {/* Title + subtitle */}
                <div className="flex flex-col gap-1">
                  <h3 className="text-2xl font-black leading-tight text-foreground">
                    {current.title}
                  </h3>
                  <p className="text-sm font-semibold text-primary">
                    {current.subtitle}
                  </p>
                </div>

                {/* Description */}
                <p className="text-sm text-foreground leading-relaxed">
                  {current.description}
                </p>

                {/* Why This Matters callout */}
                <div className="rounded-r-xl p-4 border-l-4 border-primary bg-primary/5 border-t border-r border-b border-primary/20">
                  <div className="text-[9px] font-black uppercase tracking-widest mb-1.5 text-primary">
                    Why This Matters
                  </div>
                  <p className="text-sm text-foreground leading-relaxed">
                    {current.whyItMatters}
                  </p>
                </div>

                {/* Quick Tip */}
                {current.quickTip && (
                  <div className="rounded-lg p-3 bg-warning/5 border border-warning/30">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-sm">💡</span>
                      <span className="text-[9px] font-black uppercase tracking-widest text-warning">
                        Quick Tip
                      </span>
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">
                      {current.quickTip}
                    </p>
                  </div>
                )}
              </div>

              {/* ── RIGHT PANEL (60%) ── */}
              <div className="flex-1 flex flex-col p-6 overflow-y-auto bg-muted/20">
                {/* Panel header */}
                <div className="flex items-center gap-2 mb-4 shrink-0">
                  <div className="text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/25">
                    Live Preview
                  </div>
                  <p className="text-[11px] text-muted-foreground italic">
                    What you'll see in the app
                  </p>
                </div>

                {/* Illustration container */}
                <div className="flex-1 rounded-xl border border-border p-4 flex flex-col justify-center overflow-y-auto bg-background">
                  {current.illustration}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* ── FOOTER ──────────────────────────────────────────────────────── */}
        <div className="shrink-0 px-6 py-4 border-t border-border flex items-center justify-between gap-4">
          {/* Previous */}
          <div className="w-32">
            {step > 0 && (
              <button
                type="button"
                onClick={goPrev}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                data-ocid="bqe-guide.prev_button"
              >
                <ChevronLeft className="size-4" />
                Previous
              </button>
            )}
          </div>

          {/* Step counter */}
          <p className="text-[11px] text-muted-foreground font-medium tabular-nums">
            {step + 1} / {total}
          </p>

          {/* Next / Done */}
          <div className="w-32 flex justify-end">
            {step < total - 1 ? (
              <button
                type="button"
                onClick={goNext}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground transition-all hover:opacity-90 active:scale-95"
                data-ocid="bqe-guide.next_button"
              >
                Next
                <ChevronRight className="size-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-primary text-primary-foreground transition-all hover:opacity-90 hover:scale-105 active:scale-95"
                data-ocid="bqe-guide.start_planning_button"
              >
                Start Planning →
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </dialog>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useBQEPlannerGuide() {
  const [isOpen, setIsOpen] = useState(false);
  const openGuide = useCallback(() => setIsOpen(true), []);
  const closeGuide = useCallback(() => setIsOpen(false), []);
  return { isOpen, openGuide, closeGuide };
}
