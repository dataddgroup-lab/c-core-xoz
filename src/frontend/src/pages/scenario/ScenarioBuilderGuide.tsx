import {
  Archive,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Pin,
  Share2,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

// ─── Types ──────────────────────────────────────────────────────────────────
interface Props {
  isOpen: boolean;
  onClose: () => void;
}

interface StepDef {
  title: string;
  subtitle: string;
  whyItMatters: string;
  quickTip: string;
  description: string;
  illustration: React.ReactNode;
  confidenceNote?: string;
}

// ─── Step 0 Illustration: Without vs With comparison ────────────────────────
function IllustrationDecisionEngine() {
  return (
    <div className="w-full flex gap-3 p-1">
      {/* Without side */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="flex-1 rounded-xl border border-red-500/30 bg-red-950/30 p-3 flex flex-col items-center gap-2"
      >
        <div className="text-[9px] font-bold uppercase tracking-widest text-red-400 mb-1">
          Without
        </div>
        <div className="size-10 rounded-full bg-red-900/50 border border-red-500/40 flex items-center justify-center text-lg">
          🤔
        </div>
        <div className="flex flex-col gap-1.5 w-full">
          {["?? Hire or not?", "?? Timeline ok?", "?? Who's free?"].map((t) => (
            <div
              key={t}
              className="h-5 rounded bg-red-900/40 border border-red-700/30 px-2 flex items-center"
            >
              <span className="text-[9px] text-red-300/70">{t}</span>
            </div>
          ))}
        </div>
        <div className="px-2 py-1 rounded bg-red-500/20 border border-red-500/30 text-[9px] font-semibold text-red-300 text-center">
          Gut feel decision
        </div>
      </motion.div>

      {/* Arrow */}
      <motion.div
        initial={{ opacity: 0, scale: 0 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.5, duration: 0.4 }}
        className="flex items-center justify-center shrink-0"
      >
        <div className="text-slate-400 text-xl">→</div>
      </motion.div>

      {/* With side */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.3, duration: 0.5 }}
        className="flex-1 rounded-xl border border-cyan-500/40 bg-cyan-950/30 p-3 flex flex-col items-center gap-2"
      >
        <div className="text-[9px] font-bold uppercase tracking-widest text-cyan-400 mb-1">
          With C-CORE
        </div>
        <div className="size-10 rounded-full bg-cyan-900/50 border border-cyan-400/50 flex items-center justify-center text-lg">
          📊
        </div>
        <div className="flex flex-col gap-1.5 w-full">
          {["✓ Scenario scored", "✓ Risk mapped", "✓ Best path found"].map(
            (t) => (
              <div
                key={t}
                className="h-5 rounded bg-cyan-900/40 border border-cyan-600/30 px-2 flex items-center"
              >
                <span className="text-[9px] text-cyan-300/90">{t}</span>
              </div>
            ),
          )}
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.9, duration: 0.4, type: "spring" }}
          className="px-2 py-1 rounded bg-cyan-500/20 border border-cyan-400/40 text-[9px] font-bold text-cyan-300 text-center"
        >
          ✓ Data-driven decision
        </motion.div>
      </motion.div>
    </div>
  );
}

// ─── Step 1 Illustration: Scenario sidebar ───────────────────────────────────
function IllustrationScenarioSidebar() {
  const scenarios = [
    {
      name: "Hire 2 Junior Devs",
      tag: "bg-blue-500",
      badge: "Draft",
      badgeColor: "bg-blue-500/20 text-blue-300 border-blue-500/30",
      pinned: false,
    },
    {
      name: "Delay Project Alpha",
      tag: "bg-amber-500",
      badge: "Analyzing",
      badgeColor: "bg-amber-500/20 text-amber-300 border-amber-500/30",
      pinned: false,
    },
    {
      name: "Baseline Q3",
      tag: "bg-emerald-500",
      badge: "Finalized",
      badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
      pinned: true,
    },
  ];
  return (
    <div className="w-full flex flex-col gap-2">
      <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400 px-1 mb-1">
        My Scenarios
      </div>
      {scenarios.map((s, i) => (
        <motion.div
          key={s.name}
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: i * 0.15 + 0.2, duration: 0.4 }}
          className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-700/50 bg-slate-800/70"
        >
          <div className={`size-2.5 rounded-full shrink-0 ${s.tag}`} />
          <span className="text-[10px] text-slate-200 flex-1 truncate font-medium">
            {s.name}
          </span>
          {s.pinned && <Pin className="size-3 text-slate-400 shrink-0" />}
          <span
            className={`text-[8px] font-bold px-1.5 py-0.5 rounded border ${s.badgeColor}`}
          >
            {s.badge}
          </span>
        </motion.div>
      ))}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7, duration: 0.4 }}
        className="flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-violet-500/40 bg-violet-500/5 cursor-default"
      >
        <span className="text-[10px] text-violet-400 font-semibold">
          + New Scenario
        </span>
      </motion.div>
    </div>
  );
}

// ─── Step 2 Illustration: Change form mockup ─────────────────────────────────
function IllustrationChangeForm() {
  return (
    <div className="w-full flex flex-col gap-2">
      {/* Form card */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.4 }}
        className="rounded-xl border border-slate-600/60 bg-slate-800/70 p-3 flex flex-col gap-2"
      >
        <div className="text-[9px] font-bold uppercase tracking-widest text-green-400">
          Add What-If Change
        </div>
        <div className="flex flex-col gap-1.5">
          <div>
            <div className="text-[8px] text-slate-400 mb-0.5">Change Type</div>
            <div className="h-6 rounded bg-slate-700/60 border border-slate-600/50 px-2 flex items-center justify-between">
              <span className="text-[9px] text-slate-200">
                Add Staff Member
              </span>
              <span className="text-[8px] text-slate-500">▾</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              ["Name", "Alex Chen"],
              ["Role", "Sr. Engineer ▾"],
            ].map(([label, val]) => (
              <div key={label}>
                <div className="text-[8px] text-slate-400 mb-0.5">{label}</div>
                <div className="h-6 rounded bg-slate-700/60 border border-slate-600/50 px-2 flex items-center">
                  <span className="text-[9px] text-slate-200">{val}</span>
                </div>
              </div>
            ))}
          </div>
          <div>
            <div className="text-[8px] text-slate-400 mb-0.5">Project</div>
            <div className="h-6 rounded bg-slate-700/60 border border-slate-600/50 px-2 flex items-center justify-between">
              <span className="text-[9px] text-slate-200">Project Alpha ▾</span>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-center py-1 rounded bg-green-500/20 border border-green-500/30">
          <span className="text-[9px] font-bold text-green-300">
            + Add Change
          </span>
        </div>
      </motion.div>

      {/* Existing changes list */}
      <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500 px-1">
        Changes Added
      </div>
      {[
        { label: "Move Sarah Lee → Project Beta", color: "text-emerald-400" },
        { label: "Add PTO block: Jun 10–14", color: "text-amber-400" },
      ].map((c, i) => (
        <motion.div
          key={c.label}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.5 + i * 0.12, duration: 0.35 }}
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-700/40 bg-slate-800/50"
        >
          <Zap className="size-2.5 text-slate-500 shrink-0" />
          <span className={`text-[9px] flex-1 ${c.color}`}>{c.label}</span>
          <span className="text-[9px] text-slate-600 cursor-default hover:text-slate-400">
            ✕
          </span>
        </motion.div>
      ))}
    </div>
  );
}

// ─── Step 3 Illustration: Comparison cards ───────────────────────────────────
function IllustrationCompareCards() {
  const cards = [
    {
      name: "Hire 2 Juniors",
      revenue: "+$48K",
      risk: 42,
      riskColor: "text-emerald-400",
      riskBg: "bg-emerald-900/30 border-emerald-500/30",
      margin: "+12%",
      barColor: "bg-emerald-500",
      winner: true,
    },
    {
      name: "Delay Project X",
      revenue: "-$12K",
      risk: 31,
      riskColor: "text-emerald-400",
      riskBg: "bg-emerald-900/30 border-emerald-500/30",
      margin: "+5%",
      barColor: "bg-emerald-400",
      winner: false,
    },
    {
      name: "Baseline",
      revenue: "$0",
      risk: 67,
      riskColor: "text-amber-400",
      riskBg: "bg-amber-900/30 border-amber-500/30",
      margin: "0%",
      barColor: "bg-amber-500",
      winner: false,
    },
  ];
  return (
    <div className="w-full flex gap-2">
      {cards.map((c, i) => (
        <motion.div
          key={c.name}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            delay: i * 0.15 + 0.2,
            duration: 0.4,
            type: "spring",
            stiffness: 200,
          }}
          className={`flex-1 relative rounded-xl border flex flex-col overflow-hidden ${
            c.winner
              ? "border-amber-400/50 bg-amber-950/20 shadow-lg shadow-amber-500/10"
              : "border-slate-700/50 bg-slate-800/60"
          }`}
        >
          {c.winner && (
            <motion.div
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.7, type: "spring", stiffness: 350 }}
              className="absolute top-1.5 right-1.5 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40"
            >
              <Trophy className="size-2.5 text-amber-400" />
              <span className="text-[7px] font-black text-amber-400 uppercase tracking-wider">
                Winner
              </span>
            </motion.div>
          )}
          <div className="p-2.5 flex flex-col gap-1.5 flex-1">
            <div className="text-[9px] font-bold text-slate-200 pr-8 leading-tight">
              {c.name}
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-[8px] text-slate-500">Revenue</span>
                <span
                  className={`text-[9px] font-bold ${c.revenue.startsWith("+") ? "text-emerald-400" : c.revenue.startsWith("-") ? "text-red-400" : "text-slate-400"}`}
                >
                  {c.revenue}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[8px] text-slate-500">Margin</span>
                <span className="text-[9px] font-bold text-slate-300">
                  {c.margin}
                </span>
              </div>
              <div
                className={`flex items-center justify-between mt-0.5 px-1.5 py-0.5 rounded border ${c.riskBg}`}
              >
                <span className="text-[8px] text-slate-400">Risk</span>
                <span className={`text-[9px] font-black ${c.riskColor}`}>
                  {c.risk}
                </span>
              </div>
            </div>
          </div>
          <div className={`h-1 w-full ${c.barColor}`} />
        </motion.div>
      ))}
    </div>
  );
}

// ─── Step 4 Illustration: Risk Radar ─────────────────────────────────────────
function IllustrationRiskRadar() {
  const cx = 90;
  const cy = 86;
  const r = 62;
  const safeR = 44;
  const axes = ["Utilization", "Budget", "Timeline", "Skills", "PTO Risk"];
  const scores = [0.78, 0.45, 0.82, 0.38, 0.55];
  const scoreLabels = [
    { val: 78, color: "#f59e0b", label: "amber" },
    { val: 45, color: "#10b981", label: "green" },
    { val: 82, color: "#ef4444", label: "red" },
    { val: 38, color: "#10b981", label: "green" },
    { val: 55, color: "#f59e0b", label: "amber" },
  ];

  function polarPoint(angle: number, radius: number) {
    const rad = (angle - 90) * (Math.PI / 180);
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  }

  const angleStep = 360 / axes.length;
  const safePoints = axes
    .map((_, i) => {
      const pt = polarPoint(i * angleStep, safeR);
      return `${pt.x},${pt.y}`;
    })
    .join(" ");
  const dataPoints = scores
    .map((s, i) => {
      const pt = polarPoint(i * angleStep, s * r);
      return `${pt.x},${pt.y}`;
    })
    .join(" ");

  return (
    <div className="w-full flex flex-col items-center gap-2">
      {/* Overall score badge */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.9, duration: 0.4 }}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/20 border border-amber-500/40"
      >
        <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider">
          Risk Score:
        </span>
        <span className="text-[13px] font-black text-amber-400">72</span>
        <span className="text-[9px] text-amber-500">/100</span>
        <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider">
          MEDIUM
        </span>
      </motion.div>

      <motion.svg
        width={180}
        height={172}
        viewBox="0 0 180 172"
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, type: "spring", stiffness: 150 }}
        aria-label="Risk radar chart showing 5 risk factors"
      >
        <title>Risk radar chart</title>
        {/* Grid rings */}
        {([0.33, 0.66, 1] as const).map((factor) => (
          <polygon
            key={factor}
            points={axes
              .map((_, ai) => {
                const pt = polarPoint(ai * angleStep, factor * r);
                return `${pt.x},${pt.y}`;
              })
              .join(" ")}
            fill="none"
            stroke="#334155"
            strokeWidth="0.8"
            opacity={0.7}
          />
        ))}
        {/* Axis lines */}
        {axes.map((axisLabel, i) => {
          const outerPt = polarPoint(i * angleStep, r);
          return (
            <line
              key={axisLabel}
              x1={cx}
              y1={cy}
              x2={outerPt.x}
              y2={outerPt.y}
              stroke="#334155"
              strokeWidth="0.8"
              opacity={0.6}
            />
          );
        })}
        {/* Safe zone */}
        <polygon
          points={safePoints}
          fill="none"
          stroke="#10b981"
          strokeWidth="1.5"
          strokeDasharray="4 2"
          opacity={0.65}
        />
        {/* Data polygon */}
        <defs>
          <linearGradient id="radarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <motion.polygon
          points={dataPoints}
          fill="url(#radarGrad)"
          stroke="#06b6d4"
          strokeWidth="1.8"
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
          transition={{ delay: 0.5, duration: 0.7, ease: "easeOut" }}
        />
        {/* Score dot labels on axes */}
        {scores.map((s, i) => {
          const pt = polarPoint(i * angleStep, s * r);
          const sc = scoreLabels[i];
          return (
            <motion.circle
              key={axes[i]}
              cx={pt.x}
              cy={pt.y}
              r={4}
              fill={sc.color}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{
                delay: 0.8 + i * 0.08,
                type: "spring",
                stiffness: 300,
              }}
            />
          );
        })}
        {/* Axis labels */}
        {axes.map((label, i) => {
          const pt = polarPoint(i * angleStep, r + 14);
          const anchor =
            pt.x < cx - 4 ? "end" : pt.x > cx + 4 ? "start" : "middle";
          const sc = scoreLabels[i];
          return (
            <text
              key={label}
              x={pt.x}
              y={pt.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              fontSize={7}
              fill={sc.color}
              fontFamily="sans-serif"
              fontWeight="600"
            >
              {label} {sc.val}
            </text>
          );
        })}
      </motion.svg>

      {/* Legend */}
      <div className="flex gap-3">
        {[
          { color: "#10b981", label: "Low (<50)" },
          { color: "#f59e0b", label: "Med (50-75)" },
          { color: "#ef4444", label: "High (>75)" },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1">
            <div
              className="size-2 rounded-full"
              style={{ background: color }}
            />
            <span className="text-[8px] text-slate-400">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Step 5 Illustration: Scoring formula visual (replaces recommendations) ──
// biome-ignore lint/correctness/noUnusedVariables: kept for future use
function IllustrationRecommendations() {
  const recs = [
    {
      impact: "HIGH IMPACT",
      impactColor: "bg-red-500/20 text-red-300 border-red-500/30",
      text: "Reduce Alex Chen's allocation on Project Alpha from 100% → 80%. Reduces timeline risk from 82 to 54.",
      action: "Apply",
      actionColor: "bg-teal-500/20 border-teal-500/30 text-teal-300",
    },
    {
      impact: "MED IMPACT",
      impactColor: "bg-amber-500/20 text-amber-300 border-amber-500/30",
      text: "Consider hiring 1 junior developer for overflow work. Est. cost: $65K/year.",
      action: "Review",
      actionColor: "bg-amber-500/10 border-amber-500/20 text-amber-400",
    },
    {
      impact: "LOW IMPACT",
      impactColor: "bg-green-500/20 text-green-300 border-green-500/30",
      text: "Move Project Beta kickoff 2 weeks to align with Sarah Lee's PTO return.",
      action: "Apply",
      actionColor: "bg-teal-500/20 border-teal-500/30 text-teal-300",
    },
  ];
  return (
    <div className="w-full flex flex-col gap-2">
      <div className="flex items-center justify-between mb-0.5">
        <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
          Recommendations
        </span>
        <span className="px-2 py-0.5 rounded-full bg-teal-500/15 border border-teal-500/25 text-[8px] font-bold text-teal-300">
          3 actions found
        </span>
      </div>
      {recs.map((rec, i) => (
        <motion.div
          key={rec.text.slice(0, 30)}
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: i * 0.15 + 0.2, duration: 0.4 }}
          className="rounded-lg border border-slate-700/50 bg-slate-800/60 p-2.5 flex flex-col gap-1.5"
        >
          <div className="flex items-start gap-2">
            <span
              className={`text-[7px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border shrink-0 mt-0.5 ${rec.impactColor}`}
            >
              {rec.impact}
            </span>
            <p className="text-[9px] text-slate-200 leading-relaxed flex-1">
              {rec.text}
            </p>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              className={`text-[8px] font-bold px-2 py-0.5 rounded border cursor-default ${rec.actionColor}`}
            >
              {rec.action}
            </button>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

// ─── Step 6 Illustration: 2×2 action grid ────────────────────────────────────
function IllustrationFinalizeActions() {
  const actions = [
    {
      icon: <Pin className="size-3.5 text-blue-400" />,
      label: "Pin Scenario",
      desc: "Keep winner at top",
      bg: "border-blue-500/30 bg-blue-950/30",
    },
    {
      icon: <Share2 className="size-3.5 text-violet-400" />,
      label: "Share Summary",
      desc: "Copy text summary",
      bg: "border-violet-500/30 bg-violet-950/30",
    },
    {
      icon: <Archive className="size-3.5 text-slate-400" />,
      label: "Archive Old",
      desc: "Clean up safely",
      bg: "border-slate-600/40 bg-slate-800/60",
    },
    {
      icon: <FileText className="size-3.5 text-teal-400" />,
      label: "Export PDF",
      desc: "Present to leadership",
      bg: "border-teal-500/30 bg-teal-950/30",
    },
  ];
  return (
    <div className="w-full flex flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-2">
        {actions.map((a, i) => (
          <motion.div
            key={a.label}
            initial={{ opacity: 0, scale: 0.85, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{
              delay: i * 0.12 + 0.2,
              duration: 0.4,
              type: "spring",
              stiffness: 220,
            }}
            className={`rounded-xl border p-3 flex flex-col items-center gap-1.5 cursor-default ${a.bg}`}
          >
            <div className="size-8 rounded-lg bg-slate-800/80 border border-slate-700/50 flex items-center justify-center">
              {a.icon}
            </div>
            <span className="text-[9px] font-bold text-slate-200 text-center">
              {a.label}
            </span>
            <span className="text-[8px] text-slate-500 text-center leading-tight">
              {a.desc}
            </span>
          </motion.div>
        ))}
      </div>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.75, duration: 0.4 }}
        className="rounded-lg border border-indigo-500/30 bg-indigo-950/30 p-3 flex items-start gap-2"
      >
        <span className="text-base shrink-0">🏆</span>
        <p className="text-[9px] text-indigo-200 leading-relaxed">
          <strong className="text-indigo-300">
            Your first scenario takes about 2 minutes.
          </strong>{" "}
          Most firms uncover at least one critical capacity insight on day one.
        </p>
      </motion.div>
    </div>
  );
}

// ─── Step data ────────────────────────────────────────────────────────────────
function buildSteps(): StepDef[] {
  return [
    {
      title: "What Is the Scenario Builder?",
      subtitle: "Your Firm's Decision Engine",
      description:
        "The Scenario Builder lets you test what-if strategies before committing to them. Model different staffing and resource configurations side by side — then let the engine score, compare, and recommend the best path. No spreadsheets. No guesswork.",
      whyItMatters:
        "Make informed staffing and project decisions with data, not gut feel. See the downstream impact of every choice before it costs you.",
      quickTip:
        "Most firms find their first scenario reveals a capacity issue they didn't know about. Start with your current plan as a baseline.",
      illustration: <IllustrationDecisionEngine />,
    },
    {
      title: "Create Your First Scenario",
      subtitle: "Name the Hypothesis",
      description:
        "Click '+ New Scenario' in the sidebar and give it a name that captures the hypothesis — like 'Hire 2 Junior Devs Q3' or 'Delay Project Alpha by 6 Weeks'. Color-code it, add a short description, and set its status as Draft while you're building it out.",
      whyItMatters:
        "A clear, descriptive name means your whole team knows what's being tested — and you can compare 5 scenarios without losing track of which is which.",
      quickTip:
        "Create multiple scenarios for the same question — always test both optimistic AND conservative assumptions side by side.",
      illustration: <IllustrationScenarioSidebar />,
    },
    {
      title: "Add What-If Changes",
      subtitle: "Build the Hypothesis",
      description:
        "Add changes to your scenario — hire someone, move a team member to another project, block out PTO, or adjust a project timeline. The engine recalculates utilization, risk, and budget impact instantly after every change.",
      whyItMatters:
        "Each change reveals its downstream impact on utilization, budget, and project risk — so you see consequences before they happen, not after.",
      quickTip:
        "Try adding a PTO block first — it often reveals hidden capacity gaps you weren't tracking.",
      illustration: <IllustrationChangeForm />,
    },
    {
      title: "Compare Scenarios Side by Side",
      subtitle: "See All Options at Once",
      description:
        "Switch to the comparison view to see all your scenarios at once. Revenue impact, utilization change, and risk score for each option are surfaced immediately. The winning scenario gets a trophy badge — no interpretation needed.",
      whyItMatters:
        "The best decision isn't always obvious until you see them all together. Comparison reveals tradeoffs you'd otherwise miss entirely.",
      quickTip:
        "The scenario with the lowest risk score AND highest margin improvement is almost always your answer.",
      illustration: <IllustrationCompareCards />,
    },
    {
      title: "Read the Risk Radar",
      subtitle: "Know Your Risks Before They Hit",
      description:
        "The Risk Radar scores 5 key factors — Utilization, Budget, Timeline, Skills, and PTO Risk — from 0 to 100. The dashed green ring is the safe zone. Any factor spiking past it is a red flag. Hover any axis for a plain-English explanation.",
      whyItMatters:
        "A score above 75 on any single factor is a warning signal. The radar makes overstressed areas immediately visible — so you can fix them in the scenario, not in the real project.",
      quickTip:
        "If Utilization AND Timeline are both red, you're almost certainly understaffed for your timeline. That's the hiring signal.",
      illustration: <IllustrationRiskRadar />,
    },
    {
      title: "How the Engine Scores Scenarios",
      subtitle: "The System Tells You What to Do",
      description:
        "Each scenario gets a composite score using this formula: 100 − Risk Score + 20 (if avg utilization is 60–90%, the optimal 'sweet spot') − 10 × (number of over-allocated people). Risk Score is the average of 5 weighted factors: Utilization (critical overloads count 35pts, near-capacity 20pts), Budget (worsened projects as % of total), Timeline (avg utilization × 0.6 + riskScore × 0.3), Skills (100 − avg match score + gaps × 10), and PTO Risk (each PTO flag = 25pts, max 100). A scenario scoring ≥ 70 composite is green. Below 40 is red.",
      whyItMatters:
        "You don't have to interpret the charts yourself — the system surfaces the best next action in plain English, ranked by impact. Recommendations are tagged High, Medium, or Low Impact based on how many risk factors they resolve.",
      quickTip:
        "PTO Risk and Skills are the two factors most often overlooked. If either spikes past 75, a plan that looks fine on paper will fail in execution.",
      illustration: <IllustrationRiskRadar />,
    },
    {
      title: "Finalize & Take Action",
      subtitle: "Archive, Pin, and Ship",
      description:
        "When you've found your winning scenario, pin it to the top for reference, share a summary with your team, or export an executive summary to present to leadership. Archive old test runs to keep the builder clean without losing history.",
      whyItMatters:
        "A great decision isn't useful unless your team can act on it. C-CORE OS makes execution seamless — from data to decision to delivery.",
      quickTip:
        "Archive old test scenarios to keep your builder clean — they're never deleted and can always be restored from the archive view.",
      illustration: <IllustrationFinalizeActions />,
      confidenceNote:
        "Your first scenario takes about 2 minutes. Most firms uncover at least one critical insight on day one.",
    },
  ];
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function ScenarioBuilderGuide({ isOpen, onClose }: Props) {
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
      aria-label="Scenario Builder Guide"
      aria-modal="true"
    >
      {/* Backdrop */}
      <motion.div
        key="backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal panel */}
      <motion.div
        key="panel"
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
        {/* Accent glow bar at top — uses primary color */}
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
                  Scenario Builder Guide
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Crown jewel of C-CORE OS — master it in 7 steps
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Step progress dots */}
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
                    data-ocid={`scenario-guide.step-dot.${i + 1}`}
                    className={`rounded-full transition-all duration-300 border-0 outline-none cursor-pointer p-0 shrink-0 ${
                      i === step
                        ? "bg-primary"
                        : i < step
                          ? "bg-primary/40"
                          : "bg-muted border border-border"
                    }`}
                    style={{
                      width: i === step ? 24 : 8,
                      height: 8,
                    }}
                  />
                ))}
              </div>

              <button
                type="button"
                ref={closeRef}
                onClick={onClose}
                className="size-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                aria-label="Close guide"
                data-ocid="scenario-guide.close_button"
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

                {/* Illustration container — dark background intentional for mock-UI previews */}
                <div className="flex-1 rounded-xl border border-border p-4 flex flex-col justify-center overflow-y-auto bg-[oklch(0.15_0.01_240)]">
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
                data-ocid="scenario-guide.prev_button"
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

          {/* Next / Start Building */}
          <div className="w-32 flex justify-end">
            {step < total - 1 ? (
              <button
                type="button"
                onClick={goNext}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground transition-all hover:opacity-90 active:scale-95"
                data-ocid="scenario-guide.next_button"
              >
                Next
                <ChevronRight className="size-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-primary text-primary-foreground transition-all hover:opacity-90 hover:scale-105 active:scale-95"
                data-ocid="scenario-guide.start_building_button"
              >
                Start Building →
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </dialog>
  );
}
