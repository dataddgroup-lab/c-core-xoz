/**
 * ApplyScenarioModal — beautifully designed confirmation modal
 * before applying a scenario to the firm's resource plan.
 * Hold-to-confirm UX, animated impact sections, pro number typography.
 *
 * SCROLL ARCHITECTURE:
 *   dialog (fixed overlay, flex center)
 *   └── motion.div (flex flex-col, max-h-[90vh], NO overflow-hidden on wrapper)
 *       ├── gradient bar       (shrink-0)
 *       ├── header             (shrink-0)
 *       ├── scroll content     (flex-1 min-h-0, overflow-y-auto)
 *       └── footer             (shrink-0)
 */

import { Badge } from "@/components/ui/badge";
import type { ImpactAnalysis } from "@/pages/scenario/types";
import type { Scenario } from "@/pages/scenario/types";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DollarSign,
  FolderOpen,
  Lightbulb,
  Shield,
  TrendingUp,
  Users,
  Users2,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ApplyScenarioModalProps {
  scenarioName: string;
  scenarioId: string;
  scenario: Scenario;
  analysis: ImpactAnalysis | null;
  riskScore: number;
  onClose: () => void;
  onApplied: () => void;
}

// ── Animated counter for financial impacts ────────────────────────────────────

function AnimatedCounter({
  target,
  prefix = "",
  suffix = "",
  color = "text-foreground",
}: {
  target: number;
  prefix?: string;
  suffix?: string;
  color?: string;
}) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let start = 0;
    const step = target / 40;
    const timer = setInterval(() => {
      start += step;
      if ((step > 0 && start >= target) || (step < 0 && start <= target)) {
        setValue(target);
        clearInterval(timer);
      } else {
        setValue(Math.round(start));
      }
    }, 25);
    return () => clearInterval(timer);
  }, [target]);

  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(Math.abs(value));

  return (
    <span className={`kpi-value ${color}`}>
      {prefix}
      {value < 0 ? "-" : ""}
      {formatted}
      {suffix}
    </span>
  );
}

// ── Collapsible section ───────────────────────────────────────────────────────

function ImpactSection({
  icon,
  title,
  summary,
  borderColor,
  children,
  defaultOpen = false,
  badge,
}: {
  icon: React.ReactNode;
  title: string;
  summary: string;
  borderColor: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  badge?: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-xl border bg-white/60 overflow-hidden ${borderColor}`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50/80 transition-colors"
      >
        <div className="size-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-800">
              {title}
            </span>
            {badge}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 leading-snug">
            {summary}
          </p>
        </div>
        <div className="shrink-0 text-slate-400">
          {open ? (
            <ChevronUp className="size-4" />
          ) : (
            <ChevronDown className="size-4" />
          )}
        </div>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-slate-100 px-4 py-3 space-y-2"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Scroll fade indicator ─────────────────────────────────────────────────────

function ScrollFade() {
  return (
    <div
      className="pointer-events-none absolute bottom-0 left-0 right-0 h-8 rounded-b"
      style={{
        background:
          "linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,0.85))",
      }}
      aria-hidden
    />
  );
}

// ── Hold-to-confirm button ────────────────────────────────────────────────────

function HoldConfirmButton({
  onConfirm,
  riskScore,
}: {
  onConfirm: () => void;
  riskScore: number;
}) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function startHold() {
    if (confirmed) return;
    setHolding(true);
    let p = 0;
    intervalRef.current = setInterval(() => {
      p += 2.5;
      setProgress(p);
      if (p >= 100) {
        clearInterval(intervalRef.current!);
        setConfirmed(true);
        setHolding(false);
        setTimeout(onConfirm, 300);
      }
    }, 25);
  }

  function stopHold() {
    if (confirmed) return;
    clearInterval(intervalRef.current!);
    setHolding(false);
    setProgress(0);
  }

  const gradientStyle =
    riskScore <= 33
      ? "from-cyan-500 to-blue-600"
      : riskScore <= 66
        ? "from-amber-500 to-orange-600"
        : "from-rose-500 to-red-700";

  return (
    <button
      type="button"
      onMouseDown={startHold}
      onMouseUp={stopHold}
      onMouseLeave={stopHold}
      onTouchStart={startHold}
      onTouchEnd={stopHold}
      data-ocid="apply-scenario.confirm_button"
      className={`relative flex-1 h-12 rounded-xl overflow-hidden text-white text-sm font-bold flex items-center justify-center gap-2 select-none transition-opacity bg-gradient-to-r ${gradientStyle} ${confirmed ? "opacity-80" : "hover:opacity-95"}`}
      style={{ boxShadow: "0 4px 20px rgba(6,182,212,0.35)" }}
    >
      {/* Progress bar */}
      <motion.div
        className="absolute inset-0 origin-left bg-white/20"
        style={{ scaleX: progress / 100 }}
        transition={{ ease: "linear" }}
      />
      {/* Label */}
      <div className="relative flex items-center gap-2">
        {confirmed ? (
          <>
            <CheckCircle2 className="size-4 animate-pulse" />
            <span>Applying…</span>
          </>
        ) : holding ? (
          <>
            <div className="size-4 rounded-full border-2 border-white/60 border-t-white animate-spin" />
            <span>Hold to confirm… {Math.round(progress)}%</span>
          </>
        ) : (
          <>
            <Zap className="size-4" />
            <span>Hold to Confirm & Apply</span>
          </>
        )}
      </div>
    </button>
  );
}

// ── Main Modal ────────────────────────────────────────────────────────────────

export default function ApplyScenarioModal({
  scenarioName,
  scenario,
  analysis,
  riskScore,
  onClose,
  onApplied,
}: ApplyScenarioModalProps) {
  // Trap focus / Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Derived data
  const overAllocated =
    analysis?.utilizationDeltas.filter((d) => d.after > 110) ?? [];
  const relieved =
    analysis?.utilizationDeltas.filter((d) => d.delta < -10) ?? [];
  const burdened =
    analysis?.utilizationDeltas.filter((d) => d.delta > 10 && d.after <= 110) ??
    [];
  const worsenedProjects =
    analysis?.projectHealth.filter((ph) => ph.riskDelta === "worsened") ?? [];
  const improvedProjects =
    analysis?.projectHealth.filter((ph) => ph.riskDelta === "improved") ?? [];
  const criticalFlags =
    analysis?.riskFlags.filter((f) => f.severity === "Critical") ?? [];
  const highFlags =
    analysis?.riskFlags.filter((f) => f.severity === "High") ?? [];
  const skillGaps =
    analysis?.skillGaps.filter((sg) => sg.missingSkills.length > 0) ?? [];

  // Simulated financial deltas (realistic for demo)
  const changeMult = scenario.changes.length;
  const revenueDelta =
    (improvedProjects.length - worsenedProjects.length) * changeMult * 4800;
  const costDelta = changeMult * 3200 + overAllocated.length * 1800;
  const netImpact = revenueDelta - costDelta;
  const marginChange =
    changeMult > 0
      ? Math.round(((revenueDelta - costDelta) / Math.max(netImpact, 1)) * 8)
      : 0;

  // Overall impact score
  const impactLevel =
    criticalFlags.length > 0 || overAllocated.length > 1
      ? "high"
      : highFlags.length > 0 ||
          overAllocated.length > 0 ||
          worsenedProjects.length > 1
        ? "moderate"
        : "low";

  const impactConfig = {
    low: {
      icon: <Shield className="size-5 text-emerald-600" />,
      label: "Low Impact — Safe to apply",
      pill: "bg-emerald-100 text-emerald-700 border-emerald-300",
      dot: "bg-emerald-500",
    },
    moderate: {
      icon: <AlertTriangle className="size-5 text-amber-600" />,
      label: "Moderate Impact — Review carefully",
      pill: "bg-amber-100 text-amber-700 border-amber-300",
      dot: "bg-amber-500",
    },
    high: {
      icon: <XCircle className="size-5 text-rose-600" />,
      label: "High Impact — Significant changes ahead",
      pill: "bg-rose-100 text-rose-700 border-rose-300",
      dot: "bg-rose-500",
    },
  }[impactLevel];

  // Decision summary sentence
  const changeCount = scenario.changes.length;
  const reassigned = burdened.length + overAllocated.length;
  const summaryLine = [
    changeCount > 0
      ? `${changeCount} staffing change${changeCount > 1 ? "s" : ""} modeled`
      : null,
    reassigned > 0
      ? `${reassigned} team member${reassigned > 1 ? "s" : ""} affected`
      : null,
    worsenedProjects.length > 0
      ? `${worsenedProjects.length} project${worsenedProjects.length > 1 ? " timelines" : " timeline"} at risk`
      : improvedProjects.length > 0
        ? `${improvedProjects.length} project${improvedProjects.length > 1 ? "s" : ""} improving in health`
        : null,
    riskScore > 0 ? `risk score ${riskScore}/100` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const accentBar =
    riskScore <= 33
      ? "from-cyan-400 via-blue-500 to-cyan-400"
      : riskScore <= 66
        ? "from-amber-400 via-orange-500 to-amber-400"
        : "from-rose-500 via-red-600 to-rose-500";

  return (
    // Overlay — fixed full-screen, transparent, flex-center
    <dialog
      open
      className="fixed inset-0 z-[300] w-full h-full flex items-center justify-center p-4 bg-transparent border-0 m-0 max-w-none max-h-none"
      aria-label="Apply Scenario Confirmation"
      data-ocid="apply-scenario.dialog"
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/*
        Modal container:
        - flex flex-col ensures header + scroll-area + footer stack vertically
        - max-h-[90vh] caps the total height
        - NO overflow-hidden on this element — that would trap the scroll
        - rounded-2xl is applied via a separate ring div below
      */}
      <motion.div
        initial={{ opacity: 0, y: 50, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.97 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full flex flex-col rounded-2xl"
        style={{
          maxWidth: "min(85vw, 780px)",
          maxHeight: "90vh",
          background: "rgba(255,255,255,0.97)",
          backdropFilter: "blur(20px)",
          // Inset ring achieves the border without overflow-hidden clipping the scroll
          boxShadow:
            "0 32px 80px rgba(15,23,42,0.35), 0 0 0 1px rgba(6,182,212,0.12) inset",
        }}
      >
        {/* Animated gradient top bar — shrink-0 never scrolls */}
        <motion.div
          className={`h-1 bg-gradient-to-r ${accentBar} shrink-0 rounded-t-2xl`}
          animate={{ backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"] }}
          transition={{
            duration: 3,
            repeat: Number.POSITIVE_INFINITY,
            ease: "linear",
          }}
          style={{ backgroundSize: "200% 100%" }}
        />

        {/* ── HEADER — shrink-0, never scrolls away ──────────────────────── */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div
                className="text-xl font-bold text-slate-900 leading-tight mb-1"
                style={{
                  borderLeft: "3px solid #06b6d4",
                  paddingLeft: "0.75rem",
                }}
              >
                {scenarioName}
              </div>
              {summaryLine && (
                <p className="text-sm text-slate-500 ml-3 leading-snug">
                  Applying this scenario will affect your firm: {summaryLine}.
                </p>
              )}
              {/* Impact Score pill */}
              <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm font-bold mt-3 ml-3 ${impactConfig.pill}`}
              >
                <span className={`size-2 rounded-full ${impactConfig.dot}`} />
                {impactConfig.icon}
                {impactConfig.label}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              data-ocid="apply-scenario.close_button"
              className="shrink-0 size-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Quick stats row */}
          <div className="flex items-center gap-4 mt-4 ml-3 text-xs text-slate-500">
            <span>
              <span className="num font-semibold text-slate-700">
                {scenario.changes.length}
              </span>{" "}
              change{scenario.changes.length !== 1 ? "s" : ""} modeled
            </span>
            <span className="text-slate-300">·</span>
            <span>
              <span className="num font-semibold text-slate-700">
                {analysis?.riskFlags.length ?? 0}
              </span>{" "}
              risk flag{(analysis?.riskFlags.length ?? 0) !== 1 ? "s" : ""}
            </span>
            <span className="text-slate-300">·</span>
            <span>
              Risk score:{" "}
              <span
                className={`num font-semibold ${riskScore <= 33 ? "text-emerald-600" : riskScore <= 66 ? "text-amber-600" : "text-rose-600"}`}
              >
                {riskScore}/100
              </span>
            </span>
          </div>
        </div>

        {/* ── SCROLLABLE IMPACT SECTIONS ──────────────────────────────────── */}
        {/*
          flex-1 min-h-0: takes remaining vertical space, allows shrinking
          overflow-y-auto: enables vertical scroll
          No overflow-hidden anywhere on this or parent elements
        */}
        <div className="flex-1 min-h-0 overflow-y-auto relative">
          <div className="px-6 py-4 space-y-2.5">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-widest mb-3">
              Full Impact Across the Firm
            </p>

            {/* 1. Resource Impacts */}
            <ImpactSection
              icon={<Users className="size-4 text-blue-600" />}
              title="Resource Impacts"
              borderColor="border-blue-200 border-l-[3px] border-l-blue-500"
              summary={
                overAllocated.length > 0
                  ? `⚠ ${overAllocated.length} person${overAllocated.length > 1 ? "s" : ""} will exceed 100% utilization — immediate attention needed`
                  : burdened.length > 0
                    ? `${burdened.length} team member${burdened.length > 1 ? "s" : ""} will take on additional workload`
                    : relieved.length > 0
                      ? `${relieved.length} member${relieved.length > 1 ? "s" : ""} will see a lighter workload — capacity opens up`
                      : "No direct resource allocation changes detected"
              }
              defaultOpen={true}
              badge={
                overAllocated.length > 0 ? (
                  <Badge className="bg-rose-100 text-rose-700 border-rose-300 text-[10px] px-1.5">
                    {overAllocated.length} over capacity
                  </Badge>
                ) : undefined
              }
            >
              {[...overAllocated, ...burdened, ...relieved].length === 0 ? (
                <p className="text-xs text-slate-400 py-1">
                  No direct utilization changes detected under this scenario.
                </p>
              ) : (
                [
                  ...overAllocated.map((d) => ({
                    d,
                    type: "critical" as const,
                  })),
                  ...burdened.map((d) => ({ d, type: "warning" as const })),
                  ...relieved.map((d) => ({ d, type: "success" as const })),
                ].map(({ d, type }) => (
                  <div
                    key={d.user.id}
                    className={`flex items-center justify-between py-2 px-3 rounded-lg text-sm ${type === "critical" ? "bg-rose-50 border border-rose-200" : type === "warning" ? "bg-amber-50 border border-amber-200" : "bg-emerald-50 border border-emerald-200"}`}
                  >
                    <span className="font-medium text-slate-800">
                      {d.user.name}
                    </span>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="num">{d.before}%</span>
                      <span className="text-slate-400">→</span>
                      <span
                        className={`num font-bold ${type === "critical" ? "text-rose-700" : type === "warning" ? "text-amber-700" : "text-emerald-700"}`}
                      >
                        {d.after}%
                      </span>
                      <span
                        className={`num text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${type === "critical" ? "bg-rose-100 text-rose-700" : type === "warning" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}
                      >
                        {d.delta > 0 ? "+" : ""}
                        {d.delta}%
                      </span>
                    </div>
                  </div>
                ))
              )}
            </ImpactSection>

            {/* 2. Project Impacts */}
            <ImpactSection
              icon={<FolderOpen className="size-4 text-purple-600" />}
              title="Project Impacts"
              borderColor="border-purple-200 border-l-[3px] border-l-purple-500"
              summary={
                worsenedProjects.length > 0
                  ? `${worsenedProjects.length} project${worsenedProjects.length > 1 ? "s" : ""} will carry elevated delivery risk`
                  : improvedProjects.length > 0
                    ? `${improvedProjects.length} project${improvedProjects.length > 1 ? "s" : ""} become healthier — better budget headroom`
                    : "No project health changes under this scenario"
              }
              defaultOpen={true}
            >
              {[...worsenedProjects, ...improvedProjects].length === 0 ? (
                <p className="text-xs text-slate-400 py-1">
                  No project health changes detected.
                </p>
              ) : (
                [
                  ...worsenedProjects.map((ph) => ({
                    ph,
                    type: "worse" as const,
                  })),
                  ...improvedProjects.map((ph) => ({
                    ph,
                    type: "better" as const,
                  })),
                ].map(({ ph, type }) => (
                  <div
                    key={ph.project.id}
                    className={`flex items-center justify-between py-2 px-3 rounded-lg text-sm ${type === "worse" ? "bg-rose-50 border border-rose-200" : "bg-emerald-50 border border-emerald-200"}`}
                  >
                    <span className="font-medium text-slate-800 truncate mr-4">
                      {ph.project.name}
                    </span>
                    <div className="flex items-center gap-2 text-xs shrink-0">
                      <span
                        className={`font-semibold ${type === "worse" ? "text-rose-700" : "text-emerald-700"}`}
                      >
                        {type === "worse"
                          ? "↓ Risk rises"
                          : "↑ Health improves"}
                      </span>
                      <span className="num text-slate-400">
                        ({ph.budgetBefore}% → {ph.budgetAfter}%)
                      </span>
                    </div>
                  </div>
                ))
              )}
            </ImpactSection>

            {/* 3. Financial Impacts */}
            <ImpactSection
              icon={<DollarSign className="size-4 text-emerald-600" />}
              title="Financial Impacts"
              borderColor="border-emerald-200 border-l-[3px] border-l-emerald-500"
              summary={`Projected net firm impact: ${netImpact >= 0 ? "+" : ""}$${Math.abs(netImpact).toLocaleString()} — based on current staffing changes`}
            >
              <div className="grid grid-cols-3 gap-3 py-1">
                {[
                  {
                    label: "Revenue Delta",
                    value: revenueDelta,
                    prefix: "$",
                    positive: revenueDelta > 0,
                    hint: "Change in projected billable revenue",
                  },
                  {
                    label: "Cost Delta",
                    value: costDelta,
                    prefix: "$",
                    positive: costDelta < 0,
                    hint: "Change in resource and overhead costs",
                  },
                  {
                    label: "Margin Change",
                    value: marginChange,
                    suffix: "%",
                    positive: marginChange > 0,
                    hint: "Net change to firm profit margin",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-center"
                    title={item.hint}
                  >
                    <div className="text-[10px] text-slate-500 mb-1">
                      {item.label}
                    </div>
                    <div
                      className={`text-lg font-bold kpi-value ${item.positive ? "text-emerald-700" : "text-rose-700"}`}
                    >
                      <AnimatedCounter
                        target={item.value}
                        prefix={item.prefix}
                        suffix={item.suffix}
                        color={
                          item.positive ? "text-emerald-700" : "text-rose-700"
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                <TrendingUp className="size-3 inline mr-1 text-slate-400" />
                Net firm impact:{" "}
                <span
                  className={`num font-semibold ${netImpact >= 0 ? "text-emerald-700" : "text-rose-700"}`}
                >
                  {netImpact >= 0 ? "+" : ""}$
                  {Math.abs(netImpact).toLocaleString()}
                </span>{" "}
                projected{" "}
                {netImpact >= 0 ? "additional revenue" : "cost increase"} with a{" "}
                <span className="num font-semibold">
                  {Math.abs(marginChange)}%
                </span>{" "}
                margin {marginChange >= 0 ? "improvement" : "reduction"}.
              </p>
            </ImpactSection>

            {/* 4. Risk Score Change */}
            <ImpactSection
              icon={
                <Shield
                  className={`size-4 ${riskScore <= 33 ? "text-emerald-600" : riskScore <= 66 ? "text-amber-600" : "text-rose-600"}`}
                />
              }
              title="Risk Score"
              borderColor={`border-l-[3px] ${riskScore <= 33 ? "border-emerald-500 border-emerald-200" : riskScore <= 66 ? "border-amber-500 border-amber-200" : "border-rose-500 border-rose-200"}`}
              summary={`Overall firm risk: ${riskScore}/100 — ${criticalFlags.length} critical${highFlags.length > 0 ? `, ${highFlags.length} high-severity` : ""} flag${(criticalFlags.length + highFlags.length) !== 1 ? "s" : ""}`}
            >
              <div className="space-y-3 py-1">
                <div className="flex items-center gap-3">
                  <div className="text-sm text-slate-600">Risk Score:</div>
                  <div
                    className={`kpi-value text-xl font-black ${riskScore <= 33 ? "text-emerald-600" : riskScore <= 66 ? "text-amber-600" : "text-rose-600"}`}
                  >
                    {riskScore}/100
                  </div>
                  <Badge
                    className={`text-[10px] ${riskScore <= 33 ? "bg-emerald-100 text-emerald-700" : riskScore <= 66 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"}`}
                  >
                    {riskScore <= 33
                      ? "LOW RISK"
                      : riskScore <= 66
                        ? "MODERATE RISK"
                        : "HIGH RISK"}
                  </Badge>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${riskScore}%` }}
                    transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
                    className={`h-full rounded-full ${riskScore <= 33 ? "bg-emerald-500" : riskScore <= 66 ? "bg-amber-500" : "bg-rose-500"}`}
                  />
                </div>
                {criticalFlags.length > 0 && (
                  <div className="text-xs text-rose-700 font-medium bg-rose-50 rounded-lg px-3 py-2.5 border border-rose-200 leading-relaxed">
                    ⚠ {criticalFlags.length} critical flag
                    {criticalFlags.length > 1 ? "s" : ""} require attention
                    before applying:{" "}
                    {criticalFlags.map((f) => f.title).join("; ")}.
                  </div>
                )}
                {highFlags.length > 0 && (
                  <div className="text-xs text-amber-700 font-medium bg-amber-50 rounded-lg px-3 py-2.5 border border-amber-200 leading-relaxed">
                    {highFlags.length} high-severity flag
                    {highFlags.length > 1 ? "s" : ""}:{" "}
                    {highFlags.map((f) => f.title).join("; ")}.
                  </div>
                )}
              </div>
            </ImpactSection>

            {/* 5. Skills & Capacity */}
            <ImpactSection
              icon={<Users2 className="size-4 text-amber-600" />}
              title="Skills & Capacity"
              borderColor="border-amber-200 border-l-[3px] border-l-amber-500"
              summary={
                skillGaps.length > 0
                  ? `${skillGaps.length} skill gap${skillGaps.length > 1 ? "s" : ""} introduced — projects may need additional expertise`
                  : "All skill requirements remain covered after this change"
              }
            >
              {skillGaps.length === 0 ? (
                <div className="flex items-center gap-2 text-sm text-emerald-700 py-1 bg-emerald-50 rounded-lg px-3 border border-emerald-200">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>
                    All required skills stay covered — no gaps introduced by
                    this scenario.
                  </span>
                </div>
              ) : (
                skillGaps.map((sg) => (
                  <div
                    key={sg.projectId}
                    className="py-2.5 px-3 rounded-lg bg-amber-50 border border-amber-200"
                  >
                    <div className="text-xs font-semibold text-slate-700 mb-1.5">
                      {sg.projectName}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {sg.missingSkills.map((sk) => (
                        <span
                          key={sk}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200"
                        >
                          ✗ {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </ImpactSection>

            {/* 6. Timeline Effects */}
            <ImpactSection
              icon={<Calendar className="size-4 text-slate-600" />}
              title="Timeline Effects"
              borderColor="border-slate-200 border-l-[3px] border-l-slate-400"
              summary={
                worsenedProjects.length > 0
                  ? `${worsenedProjects.length} project delivery date${worsenedProjects.length > 1 ? "s" : ""} may be at risk — budget utilization rises`
                  : "No delivery date shifts expected under this scenario"
              }
            >
              {worsenedProjects.length === 0 ? (
                <p className="text-xs text-slate-400 py-1">
                  No delivery date shifts projected — your timelines stay
                  intact.
                </p>
              ) : (
                worsenedProjects.slice(0, 4).map((ph) => (
                  <div
                    key={ph.project.id}
                    className="flex items-center justify-between py-2 px-3 rounded-lg bg-rose-50 border border-rose-200 text-sm"
                  >
                    <span className="text-slate-700 font-medium truncate mr-3">
                      {ph.project.name}
                    </span>
                    <span className="text-xs text-rose-700 shrink-0">
                      Budget usage:{" "}
                      <span className="num font-semibold">
                        {ph.budgetBefore}% → {ph.budgetAfter}%
                      </span>
                    </span>
                  </div>
                ))
              )}
            </ImpactSection>

            {/* Top Recommendation */}
            {analysis?.recommendations[0] && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-cyan-200 bg-cyan-50/80 p-4"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <Lightbulb className="size-4 text-cyan-600 shrink-0" />
                  <span className="text-[11px] font-semibold text-cyan-700 uppercase tracking-wide">
                    Advisor Recommendation
                  </span>
                </div>
                <p className="text-sm text-cyan-800 leading-relaxed">
                  <strong>{analysis.recommendations[0].title}:</strong>{" "}
                  {analysis.recommendations[0].detail}
                </p>
              </motion.div>
            )}

            {/* Bottom spacer so last item isn't flush against the fade */}
            <div className="h-2" />
          </div>

          {/* Scroll fade hint at bottom of content area */}
          <ScrollFade />
        </div>

        {/* ── FOOTER — shrink-0, always visible ───────────────────────────── */}
        <div className="px-6 py-4 border-t border-slate-100 shrink-0 bg-white/80">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              data-ocid="apply-scenario.cancel_button"
              className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-medium px-4 py-2 rounded-lg hover:bg-slate-100"
            >
              Cancel — Go Back
            </button>
            <HoldConfirmButton onConfirm={onApplied} riskScore={riskScore} />
          </div>
          <p className="text-[10px] text-slate-400 mt-2 text-center leading-relaxed">
            Hold the button for 1 second to confirm. No changes are applied
            until you do. This will update plans across your entire firm.
          </p>
        </div>
      </motion.div>
    </dialog>
  );
}
