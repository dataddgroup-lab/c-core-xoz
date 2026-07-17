import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { motion } from "motion/react";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { getRiskLabel } from "./engine";
import type { ImpactAnalysis, RiskRadarData } from "./types";

export interface RiskGaugeProps {
  score: number;
  compact?: boolean;
  analysis?: ImpactAnalysis;
}

/* ── Color helpers ─────────────────────────────────────────────────── */

function factorColor(s: number): string {
  if (s <= 40) return "#10b981"; // emerald
  if (s <= 65) return "#f59e0b"; // amber
  return "#ef4444"; // red
}

function factorTextClass(s: number): string {
  if (s <= 40) return "text-emerald-600";
  if (s <= 65) return "text-amber-600";
  return "text-red-600";
}

function scoreBgClass(s: number): string {
  if (s <= 33) return "bg-emerald-500/10 border-emerald-500/30";
  if (s <= 66) return "bg-amber-500/10 border-amber-500/30";
  return "bg-red-500/10 border-red-500/30";
}

function scoreTextClass(s: number): string {
  if (s <= 33) return "text-emerald-600";
  if (s <= 66) return "text-amber-600";
  return "text-red-600";
}

/* ── Factor context hints ───────────────────────────────────────────── */

const FACTOR_HINTS: Record<string, string> = {
  Utilization: "Team capacity vs. workload",
  Budget: "Projected spend vs. budget",
  Timeline: "Delivery schedule pressure",
  Skills: "Skill gap across assignments",
  "PTO Risk": "PTO conflicts with deadlines",
};

/* ── METRIC TOOLTIPS (inline info) ─────────────────────────────────── */

export const METRIC_TOOLTIP_HINTS: Record<string, string> = {
  "Risk Assessment":
    "Composite score of 5 risk factors. Below 50 is safe; above 75 needs immediate attention.",
  "Utilization Rate":
    "How much of each person's available time is allocated to projects. Over 85% means they may be overloaded.",
  "Project Timeline":
    "Tracks progress vs. planned deadlines. Red bars indicate projects at risk of delay.",
  "Scenario Comparison":
    "Side-by-side view of key metrics across scenarios. Higher utilization and lower risk flags = better outcome.",
};

/* ── buildRadarData (unchanged logic, extended with safeZone) ─────── */

interface RadarDataPoint extends RiskRadarData {
  safeZone: number;
}

function buildRadarData(
  score: number,
  analysis?: ImpactAnalysis,
): RadarDataPoint[] {
  const toPoint = (factor: string, s: number): RadarDataPoint => ({
    factor,
    score: s,
    safeZone: 50,
    fullMark: 100,
  });

  if (!analysis) {
    const b = score;
    return [
      toPoint("Utilization", Math.min(100, Math.round(b * 1.1))),
      toPoint("Budget", Math.min(100, Math.round(b * 0.9))),
      toPoint("Timeline", Math.min(100, Math.round(b * 0.8))),
      toPoint("Skills", Math.min(100, Math.round(b * 0.75))),
      toPoint("PTO Risk", Math.min(100, Math.round(b * 0.6))),
    ];
  }

  const overloaded = analysis.utilizationDeltas.filter((d) => d.after > 90);
  const critical = analysis.utilizationDeltas.filter((d) => d.after > 110);
  const utilizationScore = Math.min(
    100,
    critical.length * 35 + overloaded.length * 20,
  );

  const worsened = analysis.projectHealth.filter(
    (ph) => ph.riskDelta === "worsened",
  ).length;
  const total = Math.max(1, analysis.projectHealth.length);
  const budgetScore = Math.min(
    100,
    Math.round((worsened / total) * 100) + score * 0.2,
  );

  const avgUtil =
    analysis.utilizationDeltas.length > 0
      ? analysis.utilizationDeltas.reduce((s, d) => s + d.after, 0) /
        analysis.utilizationDeltas.length
      : 0;
  const timelineScore = Math.min(100, Math.round(avgUtil * 0.6 + score * 0.3));

  const gapsCount = analysis.skillGaps.filter(
    (sg) => sg.missingSkills.length > 0,
  ).length;
  const avgMatchScore =
    analysis.skillGaps.length > 0
      ? analysis.skillGaps.reduce((s, sg) => s + sg.matchScore, 0) /
        analysis.skillGaps.length
      : 100;
  const skillScore = Math.min(
    100,
    Math.round(100 - avgMatchScore + gapsCount * 10),
  );

  const ptoFlags = analysis.riskFlags.filter((f) => f.id.startsWith("pto-"));
  const ptoScore = Math.min(100, ptoFlags.length * 25);

  return [
    toPoint("Utilization", utilizationScore),
    toPoint("Budget", Math.round(budgetScore)),
    toPoint("Timeline", timelineScore),
    toPoint("Skills", skillScore),
    toPoint("PTO Risk", ptoScore),
  ];
}

/* ── Custom Tooltip — WHITE bg, dark text ───────────────────────────── */

function RadarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload: RadarDataPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const first = payload[0];
  if (!first) return null;
  const factor = first.payload.factor;
  const val = first.payload.score;
  const hint = FACTOR_HINTS[factor] ?? "";
  return (
    <div className="rounded-xl border border-border px-3 py-2 shadow-xl text-xs min-w-[170px] bg-card text-foreground">
      <div className="font-bold mb-0.5" style={{ color: factorColor(val) }}>
        {factor}
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">{hint}</span>
        <span
          className="font-black tabular-nums text-sm"
          style={{ color: factorColor(val) }}
        >
          {val}
          <span className="text-muted-foreground text-[10px] font-normal">
            /100
          </span>
        </span>
      </div>
      <div className="mt-1.5 text-[10px] font-medium text-muted-foreground">
        {val <= 40
          ? "✓ Safe zone"
          : val <= 65
            ? "⚠ Monitor"
            : "⛔ Action needed"}
      </div>
    </div>
  );
}

/* ── Custom angle axis tick — BRIGHT labels on the dark radar ─────── */

function CustomAngleTick(props: {
  x?: number;
  y?: number;
  cx?: number;
  cy?: number;
  payload?: { value: string };
  radarData: RadarDataPoint[];
}) {
  const { x = 0, y = 0, cx = 0, cy = 0, payload, radarData } = props;
  if (!payload) return null;

  const factor = payload.value;
  const point = radarData.find((d) => d.factor === factor);
  const score = point?.score ?? 0;

  // Nudge labels away from center
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const nx = dist > 0 ? dx / dist : 0;
  const ny = dist > 0 ? dy / dist : 0;
  const nudge = 12;
  const tx = x + nx * nudge;
  const ty = y + ny * nudge;

  const anchor = Math.abs(dx) < 8 ? "middle" : dx > 0 ? "start" : "end";

  return (
    <g>
      {/* Factor name — bright white so it's readable on the dark radar bg */}
      <text
        x={tx}
        y={ty}
        textAnchor={anchor}
        dominantBaseline="central"
        fontSize={10}
        fontWeight={700}
        fill="#f1f5f9"
      >
        {factor}
      </text>
      {/* Score sub-label — color-coded */}
      <text
        x={tx}
        y={ty + 14}
        textAnchor={anchor}
        dominantBaseline="central"
        fontSize={9}
        fontWeight={700}
        fill={factorColor(score)}
      >
        {score}
      </text>
    </g>
  );
}

/* ── Compact mode ───────────────────────────────────────────────────── */

function CompactRiskBadge({ score }: { score: number }) {
  const label = getRiskLabel(score);
  return (
    <div className="flex flex-col items-center gap-1 py-1">
      <div className={`text-2xl font-black kpi-value ${scoreTextClass(score)}`}>
        {score}
      </div>
      <div className="text-[9px] text-muted-foreground">/100</div>
      <div
        className={`text-[9px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full border ${scoreBgClass(score)}`}
      >
        <span className={scoreTextClass(score)}>{label}</span>
      </div>
    </div>
  );
}

/* ── Main component ─────────────────────────────────────────────────── */

export default function RiskGauge({
  score,
  compact = false,
  analysis,
}: RiskGaugeProps) {
  const label = getRiskLabel(score);
  const radarData = buildRadarData(score, analysis);
  const highFactors = radarData.filter((d) => d.score > 50).length;

  if (compact) {
    return <CompactRiskBadge score={score} />;
  }

  const gradientId = "risk-radar-gradient";
  const safeZoneGradientId = "safe-zone-gradient";

  return (
    <div className="space-y-3 pb-4" data-ocid="risk-gauge-panel">
      {/* ── Header: score + label ─────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-2">
          <div
            className={`size-8 rounded-xl flex items-center justify-center ${scoreBgClass(score)}`}
          >
            {score > 66 ? (
              <AlertTriangle className={`size-4 ${scoreTextClass(score)}`} />
            ) : score > 33 ? (
              <Info className={`size-4 ${scoreTextClass(score)}`} />
            ) : (
              <CheckCircle2 className={`size-4 ${scoreTextClass(score)}`} />
            )}
          </div>
          <div>
            <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
              Risk Analysis
              <span
                className="text-[10px] text-muted-foreground font-normal cursor-help"
                title={METRIC_TOOLTIP_HINTS["Risk Assessment"]}
              >
                ℹ
              </span>
            </div>
            <div className="text-[10px] text-muted-foreground">
              5-factor assessment
            </div>
          </div>
        </div>

        {/* Animated score number */}
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.15, type: "spring", stiffness: 200 }}
          className={`text-center px-3 py-1.5 rounded-xl border ${scoreBgClass(score)}`}
        >
          <div
            className={`text-2xl font-black kpi-value leading-none ${scoreTextClass(score)}`}
          >
            {score}
          </div>
          <div className="text-[9px] text-muted-foreground leading-tight">
            /100
          </div>
        </motion.div>
      </div>

      {/* ── Risk label badge ──────────────────────────────────────── */}
      <div className="px-4 pb-1">
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-bold tracking-widest uppercase ${scoreBgClass(score)}`}
        >
          <span
            className="size-1.5 rounded-full animate-pulse"
            style={{
              background: factorColor(score > 66 ? 100 : score > 33 ? 50 : 10),
            }}
          />
          <span className={scoreTextClass(score)}>{label}</span>
          {highFactors > 0 && (
            <span className={`ml-1 ${scoreTextClass(score)}`}>
              · {highFactors} factor{highFactors > 1 ? "s" : ""} elevated
            </span>
          )}
        </motion.div>
      </div>

      {/* ── Radar chart ───────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, scale: 0.87 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1, duration: 0.55, ease: "easeOut" }}
        className="px-2"
      >
        <ResponsiveContainer width="100%" height={280}>
          <RadarChart
            data={radarData}
            margin={{ top: 28, right: 40, bottom: 28, left: 40 }}
          >
            {/* SVG gradient defs */}
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.75} />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.3} />
              </linearGradient>
              <linearGradient
                id={safeZoneGradientId}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#64748b" stopOpacity={0.15} />
                <stop offset="100%" stopColor="#64748b" stopOpacity={0.05} />
              </linearGradient>
            </defs>

            {/* Polar grid — slightly brighter so rings are visible */}
            <PolarGrid
              gridType="polygon"
              stroke="#475569"
              strokeOpacity={0.5}
              radialLines={true}
            />

            {/* Angle axis — custom tick with factor name + score */}
            <PolarAngleAxis
              dataKey="factor"
              tick={(tickProps: {
                x?: number;
                y?: number;
                cx?: number;
                cy?: number;
                payload?: { value: string };
              }) => <CustomAngleTick {...tickProps} radarData={radarData} />}
            />

            {/* Radius axis — bright enough to read */}
            <PolarRadiusAxis
              domain={[0, 100]}
              tick={{ fontSize: 8, fill: "#94a3b8" }}
              tickCount={5}
              axisLine={false}
              tickLine={false}
            />

            {/* Safe-zone polygon at 50 — dashed */}
            <Radar
              name="Safe Zone"
              dataKey="safeZone"
              stroke="#10b981"
              strokeWidth={1.5}
              strokeDasharray="5 3"
              fill={`url(#${safeZoneGradientId})`}
              fillOpacity={1}
              dot={false}
              isAnimationActive={false}
            />

            {/* Risk score polygon — gradient fill, animated */}
            <Radar
              name="Risk Score"
              dataKey="score"
              stroke="#06b6d4"
              strokeWidth={2.5}
              fill={`url(#${gradientId})`}
              fillOpacity={1}
              dot={{
                r: 4,
                fill: "#06b6d4",
                strokeWidth: 2,
                stroke: "#0f172a",
              }}
              activeDot={{
                r: 6,
                fill: "#06b6d4",
                stroke: "#0f172a",
                strokeWidth: 2,
              }}
              animationBegin={0}
              animationDuration={900}
              animationEasing="ease-out"
            />

            <Tooltip content={<RadarTooltip />} />
          </RadarChart>
        </ResponsiveContainer>

        {/* Safe zone legend */}
        <div className="flex items-center justify-center gap-4 mt-1 text-[10px]">
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-0 border-t-2 border-dashed border-emerald-500 opacity-70" />
            <span className="text-muted-foreground">Safe zone (≤50)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-0 border-t-2 border-cyan-400" />
            <span className="text-muted-foreground">Your scenario</span>
          </div>
        </div>
      </motion.div>

      {/* ── Factor score pills ────────────────────────────────────── */}
      <div className="px-4 pb-2">
        <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Factor Breakdown
        </div>
        <div className="grid grid-cols-2 gap-2">
          {radarData.map((factor, i) => (
            <motion.div
              key={factor.factor}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 + i * 0.08 }}
              className={`flex flex-col gap-1 rounded-lg border border-border/40 bg-card/40 px-2.5 py-2${i === radarData.length - 1 && radarData.length % 2 !== 0 ? " col-span-2" : ""}`}
              title={FACTOR_HINTS[factor.factor]}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="size-2 rounded-full shrink-0"
                    style={{ background: factorColor(factor.score) }}
                  />
                  <span className="text-[10px] font-semibold text-foreground truncate">
                    {factor.factor}
                  </span>
                </div>
                <span
                  className={`text-[11px] font-black num shrink-0 ${factorTextClass(factor.score)}`}
                >
                  {factor.score}
                </span>
              </div>
              {/* Mini progress bar */}
              <div className="h-1 rounded-full bg-muted/60 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${factor.score}%` }}
                  transition={{
                    delay: 0.35 + i * 0.08,
                    duration: 0.65,
                    ease: "easeOut",
                  }}
                  className="h-full rounded-full"
                  style={{ background: factorColor(factor.score) }}
                />
              </div>
              {/* Status label */}
              <div
                className="text-[9px] font-medium"
                style={{ color: factorColor(factor.score) }}
              >
                {factor.score <= 40
                  ? "✓ Safe"
                  : factor.score <= 65
                    ? "⚠ Monitor"
                    : "⛔ Action needed"}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
