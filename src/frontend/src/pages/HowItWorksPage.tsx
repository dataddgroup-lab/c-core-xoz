/**
 * HowItWorksPage.tsx — CARA 2.0 World-Class Showcase
 *
 * A cinematic, section-by-section deep-dive into the CARA intelligence engine,
 * on-chain architecture, memory evolution, and role-aware workflows.
 */

import { Button } from "@/components/ui/button";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Brain,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cpu,
  DollarSign,
  Eye,
  FileText,
  FlaskConical,
  Globe,
  HeartHandshake,
  KeyRound,
  Layers,
  Lock,
  MemoryStick,
  Mic,
  RefreshCcw,
  Scale,
  Server,
  Settings2,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Workflow,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

// ─── Intersection Observer hook ───────────────────────────────────────────────

function useInView(threshold = 0.07) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, visible };
}

// ─── FadeIn wrapper ───────────────────────────────────────────────────────────

function FadeIn({
  children,
  delay = 0,
  direction = "up",
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  direction?: "up" | "left" | "right" | "none";
  className?: string;
}) {
  const { ref, visible } = useInView();
  const translate =
    direction === "up"
      ? "translateY(28px)"
      : direction === "left"
        ? "translateX(-28px)"
        : direction === "right"
          ? "translateX(28px)"
          : "none";

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "none" : translate,
        transition: `opacity 0.7s cubic-bezier(0.4,0,0.2,1) ${delay}ms, transform 0.7s cubic-bezier(0.4,0,0.2,1) ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

// ─── Particle Canvas ──────────────────────────────────────────────────────────

function ParticleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    canvas.width = W;
    canvas.height = H;

    const particles = Array.from({ length: 60 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      r: 1 + Math.random() * 1.5,
      a: 0.2 + Math.random() * 0.4,
    }));

    function draw() {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(52,211,153,${p.a})`;
        ctx.fill();
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > W) p.vx *= -1;
        if (p.y < 0 || p.y > H) p.vy *= -1;
      }
      animId = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(animId);
  }, []);
  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none opacity-60"
      aria-hidden
    />
  );
}

// ─── Section Heading ──────────────────────────────────────────────────────────

function SectionHeading({
  label,
  title,
  subtitle,
  light = false,
}: {
  label: string;
  title: string;
  subtitle?: string;
  light?: boolean;
}) {
  return (
    <div className="text-center mb-12">
      <span
        className={`inline-block text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full mb-4 ${
          light
            ? "bg-emerald-400/10 text-emerald-400"
            : "bg-primary/10 text-primary"
        }`}
      >
        {label}
      </span>
      <h2
        className={`text-3xl md:text-4xl font-display font-bold leading-tight ${
          light ? "text-white" : "text-foreground"
        }`}
      >
        {title}
      </h2>
      {subtitle && (
        <p
          className={`mt-4 text-base max-w-2xl mx-auto leading-relaxed ${
            light ? "text-white/60" : "text-muted-foreground"
          }`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
}

// ─── Step Flow ────────────────────────────────────────────────────────────────

const HOW_STEPS = [
  {
    icon: Mic,
    title: "You express intent",
    desc: "Type your request or tap a workflow pill. CARA understands natural language across all core workflows.",
    color: "oklch(0.65 0.18 245)",
  },
  {
    icon: Sparkles,
    title: "CARA collects inputs",
    desc: "Smart pills surface your live data — projects, employees, categories. No typing required.",
    color: "oklch(0.65 0.18 165)",
  },
  {
    icon: Eye,
    title: "CARA shows the diff",
    desc: "Before and after. You see exactly what will change before anything is committed.",
    color: "oklch(0.65 0.18 55)",
  },
  {
    icon: CheckCircle2,
    title: "You confirm",
    desc: "Click 'Make It So'. No accidents. No silent updates. Every action is explicit.",
    color: "oklch(0.65 0.18 145)",
  },
  {
    icon: Server,
    title: "CARA commits on-chain",
    desc: "Written to the ICP canister. Immutable audit trail. Cancel any time before 'Make It So'.",
    color: "oklch(0.65 0.18 195)",
  },
];

// ─── Workflow Cards ───────────────────────────────────────────────────────────

const WORKFLOWS = [
  {
    icon: Clock,
    name: "Log Time",
    roles: "Staff, PM, All",
    trigger: '"Walk me through logging time"',
    color: "oklch(0.65 0.18 245)",
  },
  {
    icon: Calendar,
    name: "Request PTO",
    roles: "Staff, All",
    trigger: '"I need to request time off"',
    color: "oklch(0.65 0.18 165)",
  },
  {
    icon: CheckCircle2,
    name: "Review Approvals",
    roles: "PM, Principal, Admin",
    trigger: '"Walk me through my approvals"',
    color: "oklch(0.65 0.18 35)",
  },
  {
    icon: DollarSign,
    name: "Submit Expenses",
    roles: "Staff, All",
    trigger: '"Help me submit my expenses"',
    color: "oklch(0.65 0.18 55)",
  },
  {
    icon: Briefcase,
    name: "Create Projects",
    roles: "PM, Principal, Admin",
    trigger: '"Create a new project"',
    color: "oklch(0.65 0.18 280)",
  },
  {
    icon: Users,
    name: "Assign Resources",
    roles: "PM, Principal",
    trigger: '"Who has capacity this week?"',
    color: "oklch(0.65 0.18 195)",
  },
  {
    icon: Zap,
    name: "Run Scenarios",
    roles: "PM, Principal",
    trigger: '"Model what happens if I lose Sofia"',
    color: "oklch(0.65 0.18 315)",
  },
  {
    icon: BarChart3,
    name: "Firm Health Brief",
    roles: "Principal, Admin",
    trigger: '"Give me a firm health briefing"',
    color: "oklch(0.65 0.18 145)",
  },
  {
    icon: UserCheck,
    name: "Employee Management",
    roles: "HR, Admin, PM",
    trigger: '"Show me Sarah\'s time entries"',
    color: "oklch(0.65 0.18 25)",
  },
];

// ─── Comparison Table ─────────────────────────────────────────────────────────

const COMPARISON_ROWS = [
  {
    feature: "Data sovereignty",
    ccore: "✓ On-chain, ICP",
    asana: "✗ Cloud SaaS",
    bqe: "✗ Cloud SaaS",
  },
  {
    feature: "AI cost",
    ccore: "✓ Zero",
    asana: "$10+/seat/mo",
    bqe: "$8+/seat/mo",
  },
  {
    feature: "Memory persistence",
    ccore: "✓ Canister (permanent)",
    asana: "✗ Session only",
    bqe: "✗ Limited",
  },
  {
    feature: "Preview before commit",
    ccore: "✓ Always — cancel anytime",
    asana: "✗ No",
    bqe: "✗ No",
  },
  {
    feature: "Immutable audit trail",
    ccore: "✓ Blockchain native",
    asana: "~ Limited",
    bqe: "~ Limited",
  },
  {
    feature: "Workflow graph",
    ccore: "✓ 44+ documented workflows",
    asana: "✗ None",
    bqe: "✗ None",
  },
  {
    feature: "Guided process spines",
    ccore: "✓ For core workflows",
    asana: "~ Partial",
    bqe: "✗ No",
  },
  {
    feature: "Resource conflict detection",
    ccore: "✓ Real-time",
    asana: "~ Basic",
    bqe: "~ Basic",
  },
  {
    feature: "Scenario modelling",
    ccore: "✓ Built-in, CARA-guided",
    asana: "✗ No",
    bqe: "~ Limited",
  },
];

// ─── Memory Phases ────────────────────────────────────────────────────────────

const MEMORY_PHASES = [
  {
    phase: 1,
    name: "Foundational",
    status: "Active",
    desc: "Tracks what every user does — time entries, approvals, workflow completions.",
    icon: MemoryStick,
    color: "oklch(0.65 0.18 145)",
  },
  {
    phase: 2,
    name: "Pattern Recognition",
    status: "Partial",
    desc: "Begins learning workflow usage — which actions are most common, which steps are skipped.",
    icon: Brain,
    color: "oklch(0.65 0.18 195)",
  },
  {
    phase: 3,
    name: "Predictive",
    status: "Coming",
    desc: "Will anticipate what you need before you ask, surfacing risks and missing actions proactively.",
    icon: TrendingUp,
    color: "oklch(0.65 0.18 245)",
  },
  {
    phase: 4,
    name: "Organizational",
    status: "Coming",
    desc: "Will learn the firm — billing patterns, project health norms, team capacity trends.",
    icon: Layers,
    color: "oklch(0.65 0.18 55)",
  },
  {
    phase: 5,
    name: "Strategic",
    status: "Coming",
    desc: "Forecasts business outcomes — pipeline, margin risk, talent gaps, and strategic pivots.",
    icon: Target,
    color: "oklch(0.65 0.18 315)",
  },
];

// ─── Role Cards ───────────────────────────────────────────────────────────────

const ROLE_CARDS = [
  {
    role: "Staff",
    icon: UserCheck,
    color: "oklch(0.65 0.18 245)",
    sees: "Unlogged time alerts, PTO balance, upcoming deadlines, expense drafts",
    brief: '"You have 4.5h unlogged from Thursday. Want to catch up now?"',
  },
  {
    role: "Project Manager",
    icon: Briefcase,
    color: "oklch(0.65 0.18 165)",
    sees: "Project health, pending approvals, resource conflicts, team capacity",
    brief:
      '"Project Alpha is at 84% budget. Two approvals are waiting and James is over-allocated."',
  },
  {
    role: "Principal / Owner",
    icon: BarChart3,
    color: "oklch(0.65 0.18 35)",
    sees: "Firm-wide health, revenue risk, top project alerts, utilization summary",
    brief:
      '"3 projects are over 80% budget. Utilization is at 91% — consider hiring before Q3."',
  },
  {
    role: "Admin",
    icon: Settings2,
    color: "oklch(0.65 0.18 55)",
    sees: "System health, CARA memory stats, audit trail, module config, all pending actions",
    brief:
      '"CARA processed 142 actions this week. 3 users have not logged time in 5+ days."',
  },
];

// ─── Demo Accounts ───────────────────────────────────────────────────────────

const DEMO_ACCOUNTS = [
  { role: "Principal", email: "principal@demo.ccore.io", password: "demo123" },
  { role: "Project Manager", email: "pm@demo.ccore.io", password: "demo123" },
  { role: "Staff", email: "staff@demo.ccore.io", password: "demo123" },
  { role: "Finance", email: "finance@demo.ccore.io", password: "demo123" },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HowItWorksPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* ── Hero ───────────────────────────────────────────────────────────── */}
      <section
        className="relative min-h-[92vh] flex flex-col items-center justify-center text-center px-6 overflow-hidden"
        style={{
          background:
            "linear-gradient(160deg, oklch(0.12 0.04 240) 0%, oklch(0.08 0.02 220) 40%, oklch(0.10 0.04 165) 100%)",
        }}
      >
        <ParticleCanvas />

        {/* Back button */}
        <button
          type="button"
          onClick={() => navigate({ to: "/dashboard" })}
          className="absolute top-6 left-6 flex items-center gap-2 text-sm text-white/50 hover:text-white/90 transition-colors"
          data-ocid="how-it-works.back_button"
        >
          <ArrowLeft className="size-4" />
          Back to App
        </button>

        {/* CARA badge */}
        <div
          className="relative z-10 mb-6 flex flex-col items-center"
          style={{ animation: "fadeInDown 0.8s ease both" }}
        >
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center mb-4 font-display font-bold text-3xl text-white"
            style={{
              background:
                "radial-gradient(circle at 35% 30%, rgba(167,243,208,0.95), rgba(52,211,153,0.8) 45%, rgba(16,185,129,0.65) 70%, rgba(5,150,105,0.5))",
              boxShadow:
                "0 0 48px rgba(52,211,153,0.5), 0 0 16px rgba(52,211,153,0.8) inset",
            }}
          >
            C
          </div>
          <span
            className="text-[10px] font-bold uppercase tracking-[0.25em] px-3 py-1 rounded-full"
            style={{
              background: "rgba(52,211,153,0.15)",
              color: "rgba(110,231,183,0.9)",
              border: "1px solid rgba(52,211,153,0.3)",
            }}
          >
            CARA 2.0 · Operational Intelligence Engine
          </span>
        </div>

        <h1
          className="relative z-10 text-4xl md:text-6xl font-display font-bold text-white leading-[1.05] tracking-tight max-w-4xl"
          style={{ animation: "fadeInUp 0.8s ease 0.15s both" }}
        >
          The AI Agent That{" "}
          <span
            style={{
              background:
                "linear-gradient(135deg, oklch(0.75 0.2 145), oklch(0.65 0.22 165))",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            Actually Executes
          </span>
        </h1>

        <p
          className="relative z-10 mt-6 text-lg md:text-xl text-white/60 max-w-2xl mx-auto leading-relaxed"
          style={{ animation: "fadeInUp 0.8s ease 0.3s both" }}
        >
          The world's first canister-resident intelligence engine that guides
          every workflow, commits to on-chain state, and gets smarter with every
          firm — at zero AI cost.
        </p>

        <div
          className="relative z-10 flex flex-wrap gap-3 mt-10 justify-center"
          style={{ animation: "fadeInUp 0.8s ease 0.45s both" }}
        >
          <Button
            onClick={() => navigate({ to: "/dashboard" })}
            className="h-12 px-8 text-sm font-semibold"
            data-ocid="how-it-works.hero_cta_primary"
          >
            <Sparkles className="size-4 mr-2" />
            See It In Action
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              document
                .getElementById("demo-accounts")
                ?.scrollIntoView({ behavior: "smooth" })
            }
            className="h-12 px-8 text-sm font-semibold border-white/20 text-white/80 hover:bg-white/10"
            style={{ background: "rgba(255,255,255,0.06)" }}
            data-ocid="how-it-works.hero_cta_secondary"
          >
            View Demo Accounts
          </Button>
        </div>

        {/* Scroll hint */}
        <div
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-white/30"
          style={{ animation: "fadeInUp 1s ease 1s both" }}
          aria-hidden
        >
          <span className="text-[10px] uppercase tracking-widest">Explore</span>
          <div
            className="w-px h-8"
            style={{
              background:
                "linear-gradient(to bottom, rgba(52,211,153,0.5), transparent)",
            }}
          />
        </div>
      </section>

      {/* ── Section 1: How CARA Works ─────────────────────────────────────── */}
      <section className="py-24 px-6 bg-muted/30">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <SectionHeading
              label="The Flow"
              title="How CARA Works"
              subtitle="Every action follows the same cinematic, deterministic loop — from intention to on-chain commit."
            />
          </FadeIn>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mt-8">
            {HOW_STEPS.map((step, i) => (
              <FadeIn key={step.title} delay={i * 80}>
                <div className="relative flex flex-col items-center text-center p-6 rounded-2xl bg-card border border-border hover:shadow-md transition-shadow">
                  {/* Step number */}
                  <div
                    className="absolute -top-3 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full text-xs font-bold text-white flex items-center justify-center"
                    style={{ background: step.color }}
                  >
                    {i + 1}
                  </div>
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 mt-2"
                    style={{ background: `${step.color}18` }}
                  >
                    <step.icon
                      className="size-6"
                      style={{ color: step.color }}
                    />
                  </div>
                  <h3 className="text-sm font-bold text-foreground mb-2">
                    {step.title}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {step.desc}
                  </p>
                  {i < HOW_STEPS.length - 1 && (
                    <ChevronRight
                      className="hidden md:block absolute -right-2 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
                      aria-hidden
                    />
                  )}
                </div>
              </FadeIn>
            ))}
          </div>

          {/* Live example */}
          <FadeIn delay={200} className="mt-10">
            <div
              className="rounded-2xl p-6 border"
              style={{
                background:
                  "linear-gradient(135deg, rgba(52,211,153,0.05) 0%, rgba(16,185,129,0.03) 100%)",
                borderColor: "rgba(52,211,153,0.2)",
              }}
            >
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-500/70 mb-3">
                ✦ Live Example — Time Entry Walk
              </p>
              <div className="flex flex-col sm:flex-row gap-3 text-sm">
                <div className="flex-1 p-3 rounded-xl bg-card border border-border">
                  <p className="text-xs text-muted-foreground mb-1">You say:</p>
                  <p className="font-medium text-foreground">
                    "Post 3 hours to Harbor District today"
                  </p>
                </div>
                <ChevronRight className="size-5 text-muted-foreground self-center hidden sm:block" />
                <div className="flex-1 p-3 rounded-xl bg-card border border-border">
                  <p className="text-xs text-muted-foreground mb-1">
                    CARA shows:
                  </p>
                  <p className="font-medium text-foreground">
                    Project pill · Hours · Activity pill · Notes field
                  </p>
                </div>
                <ChevronRight className="size-5 text-muted-foreground self-center hidden sm:block" />
                <div className="flex-1 p-3 rounded-xl bg-emerald-500/8 border border-emerald-400/25">
                  <p className="text-xs text-emerald-500/70 mb-1">Result:</p>
                  <p className="font-medium text-foreground">
                    Entry committed to canister. Visible on refresh.
                  </p>
                </div>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ── Section 2: Everything CARA Can Do ────────────────────────────── */}
      <section className="py-24 px-6 bg-background">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <SectionHeading
              label="Capabilities"
              title="Everything CARA Can Do"
              subtitle="Core workflows guided end-to-end with real backend commits — time entry, PTO, expenses, and approvals fully proven. Additional workflows documented in the Workflow Guide."
            />
          </FadeIn>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {WORKFLOWS.map((w, i) => (
              <FadeIn key={w.name} delay={i * 60}>
                <div className="group p-5 rounded-2xl bg-card border border-border hover:border-emerald-400/30 hover:shadow-md transition-all">
                  <div className="flex items-start gap-4">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: `${w.color}15` }}
                    >
                      <w.icon className="size-5" style={{ color: w.color }} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-foreground text-sm">
                        {w.name}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        For: {w.roles}
                      </p>
                      <p
                        className="text-xs mt-2 italic"
                        style={{ color: `${w.color}` }}
                      >
                        {w.trigger}
                      </p>
                    </div>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 3: On-Chain Intelligence ─────────────────────────────── */}
      <section
        className="py-24 px-6"
        style={{
          background:
            "linear-gradient(160deg, oklch(0.11 0.04 240) 0%, oklch(0.09 0.03 220) 100%)",
        }}
      >
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <SectionHeading
              label="Architecture"
              title="On-Chain Intelligence — Zero AI Cost"
              subtitle="Every byte of your firm's data lives in a sovereign ICP canister. No cloud. No API calls. No per-token billing."
              light
            />
          </FadeIn>

          {/* Comparison table */}
          <FadeIn delay={100}>
            <div className="rounded-2xl overflow-hidden border border-white/10">
              <table className="w-full text-sm">
                <thead>
                  <tr
                    style={{
                      background: "rgba(255,255,255,0.06)",
                    }}
                  >
                    <th className="text-left px-5 py-3.5 text-xs font-semibold text-white/60 uppercase tracking-wider">
                      Feature
                    </th>
                    <th className="text-center px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                      C-CORE OS
                    </th>
                    <th className="text-center px-5 py-3.5 text-xs font-semibold text-white/40 uppercase tracking-wider">
                      Asana AI
                    </th>
                    <th className="text-center px-5 py-3.5 text-xs font-semibold text-white/40 uppercase tracking-wider">
                      BQE AI
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row, i) => (
                    <tr
                      key={row.feature}
                      style={{
                        background:
                          i % 2 === 0
                            ? "rgba(255,255,255,0.02)"
                            : "transparent",
                        borderBottom: "1px solid rgba(255,255,255,0.06)",
                      }}
                    >
                      <td className="px-5 py-3 text-xs text-white/70 font-medium">
                        {row.feature}
                      </td>
                      <td className="px-5 py-3 text-center">
                        <span
                          className="text-xs font-semibold"
                          style={{ color: "rgba(52,211,153,0.9)" }}
                        >
                          {row.ccore}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-center text-xs text-white/35">
                        {row.asana}
                      </td>
                      <td className="px-5 py-3 text-center text-xs text-white/35">
                        {row.bqe}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </FadeIn>

          {/* On-chain pillars */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-10">
            {[
              {
                icon: Lock,
                label: "Sovereign Data",
                desc: "Your canister, your keys",
              },
              {
                icon: ShieldCheck,
                label: "Immutable Audit",
                desc: "Every action logged on-chain",
              },
              {
                icon: RefreshCcw,
                label: "Cancel Anytime",
                desc: "Preview every change before committing",
              },
              {
                icon: Globe,
                label: "Zero AI Cost",
                desc: "ICP LLM — no tokens billed",
              },
            ].map((p, i) => (
              <FadeIn key={p.label} delay={i * 80}>
                <div
                  className="p-5 rounded-2xl text-center border"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    borderColor: "rgba(52,211,153,0.15)",
                  }}
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center mx-auto mb-3"
                    style={{ background: "rgba(52,211,153,0.12)" }}
                  >
                    <p.icon
                      className="size-5"
                      style={{ color: "rgba(52,211,153,0.85)" }}
                    />
                  </div>
                  <p className="text-sm font-bold text-white">{p.label}</p>
                  <p className="text-xs text-white/45 mt-1">{p.desc}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 4: Memory Phases ─────────────────────────────────────── */}
      <section className="py-24 px-6 bg-muted/30">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <SectionHeading
              label="Memory Evolution"
              title="CARA Memory — 5 Phases"
              subtitle="Memory is deterministic, explainable, and reversible. CARA earns trust by being transparent about what she knows and why."
            />
          </FadeIn>

          <div className="relative">
            {/* Timeline bar */}
            <div className="hidden md:block absolute top-8 left-[5%] right-[5%] h-0.5 bg-border" />

            <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
              {MEMORY_PHASES.map((phase, i) => (
                <FadeIn key={phase.name} delay={i * 100}>
                  <div className="relative flex flex-col items-center text-center">
                    <div
                      className="relative z-10 w-16 h-16 rounded-2xl flex items-center justify-center mb-4 border-2"
                      style={{
                        background: `${phase.color}12`,
                        borderColor: `${phase.color}30`,
                      }}
                    >
                      <phase.icon
                        className="size-7"
                        style={{ color: phase.color }}
                      />
                    </div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="text-xs font-bold text-muted-foreground">
                        Phase {phase.phase}
                      </span>
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded-full font-semibold uppercase tracking-wide"
                        style={
                          phase.status === "Active"
                            ? {
                                background: "rgba(52,211,153,0.12)",
                                color: "oklch(0.45 0.18 145)",
                              }
                            : phase.status === "Partial"
                              ? {
                                  background: "rgba(250,204,21,0.12)",
                                  color: "oklch(0.65 0.15 85)",
                                }
                              : {
                                  background: "rgba(0,0,0,0.06)",
                                  color: "#9ca3af",
                                }
                        }
                      >
                        {phase.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-foreground mb-1.5">
                      {phase.name}
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {phase.desc}
                    </p>
                  </div>
                </FadeIn>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 5: Role-Aware Intelligence ───────────────────────────── */}
      <section className="py-24 px-6 bg-background">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <SectionHeading
              label="Role Intelligence"
              title="Role-Aware Intelligence"
              subtitle="CARA's opening briefing changes based on who you are. No one sees more than they need to — and everyone sees exactly what matters."
            />
          </FadeIn>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {ROLE_CARDS.map((r, i) => (
              <FadeIn key={r.role} delay={i * 80}>
                <div className="flex flex-col h-full p-6 rounded-2xl bg-card border border-border hover:shadow-md transition-shadow">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
                    style={{ background: `${r.color}15` }}
                  >
                    <r.icon className="size-6" style={{ color: r.color }} />
                  </div>
                  <h3 className="font-bold text-foreground text-sm mb-2">
                    {r.role}
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                    <span className="font-semibold text-foreground/70">
                      Sees:{" "}
                    </span>
                    {r.sees}
                  </p>
                  <div
                    className="mt-auto p-3 rounded-xl text-xs italic leading-relaxed"
                    style={{
                      background: `${r.color}08`,
                      borderLeft: `3px solid ${r.color}40`,
                      color: "var(--foreground)",
                      opacity: 0.8,
                    }}
                  >
                    {r.brief}
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 6: Industries ──────────────────────────────────────────── */}
      <section className="py-24 px-6 bg-muted/30">
        <div className="max-w-6xl mx-auto">
          <FadeIn>
            <SectionHeading
              label="Industries"
              title="Built for Every Professional Services Firm"
              subtitle="One platform, industry-aware intelligence. CARA adapts her language, workflows, and insights to your sector."
            />
          </FadeIn>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              {
                icon: Workflow,
                label: "Architecture, Engineering & Construction",
                short: "AEC",
              },
              {
                icon: Brain,
                label: "Management & Strategy Consulting",
                short: "Consulting",
              },
              {
                icon: FlaskConical,
                label: "Healthcare & Life Sciences",
                short: "Pharma / Biotech",
              },
              { icon: Scale, label: "Legal Services", short: "Legal" },
              {
                icon: BarChart3,
                label: "Accounting & Finance",
                short: "Finance",
              },
              { icon: Cpu, label: "Technology & IT Consulting", short: "Tech" },
              {
                icon: HeartHandshake,
                label: "Marketing & Creative Agencies",
                short: "Marketing",
              },
              {
                icon: Briefcase,
                label: "Other Professional Services",
                short: "Other",
              },
            ].map((ind, i) => (
              <FadeIn key={ind.short} delay={i * 60}>
                <div className="p-4 rounded-2xl bg-card border border-border text-center hover:border-primary/30 hover:shadow-sm transition-all">
                  <ind.icon className="size-6 text-primary mx-auto mb-2" />
                  <p className="text-xs font-bold text-foreground">
                    {ind.short}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5 leading-snug">
                    {ind.label}
                  </p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 7: Governance & Audit ────────────────────────────────── */}
      <section
        className="py-24 px-6"
        style={{
          background:
            "linear-gradient(160deg, oklch(0.11 0.04 240) 0%, oklch(0.09 0.03 220) 100%)",
        }}
      >
        <div className="max-w-4xl mx-auto text-center">
          <FadeIn>
            <SectionHeading
              label="Governance"
              title="CARA Constitution"
              subtitle="Every action CARA takes is governed by a strict set of rules. She never acts without explicit human approval."
              light
            />
          </FadeIn>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { icon: Shield, text: "Never executes without explicit commit" },
              { icon: Eye, text: "Always shows before/after diff" },
              { icon: KeyRound, text: "Role-based permission enforcement" },
              { icon: FileText, text: "Immutable on-chain audit trail" },
              {
                icon: RefreshCcw,
                text: "Cancel or skip any step before committing",
              },
              { icon: Lock, text: "Never exposes raw firm data" },
              { icon: UserCheck, text: "Multi-step approval chains respected" },
              {
                icon: BookOpen,
                text: "All CARA actions logged and explainable",
              },
            ].map((item, i) => (
              <FadeIn key={item.text} delay={i * 60}>
                <div
                  className="flex items-center gap-4 p-4 rounded-xl border text-left"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    borderColor: "rgba(52,211,153,0.15)",
                  }}
                >
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: "rgba(52,211,153,0.12)" }}
                  >
                    <item.icon
                      className="size-4"
                      style={{ color: "rgba(52,211,153,0.8)" }}
                    />
                  </div>
                  <p className="text-sm text-white/80">{item.text}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 8: Demo Accounts ──────────────────────────────────────── */}
      <section id="demo-accounts" className="py-24 px-6 bg-muted/30">
        <div className="max-w-4xl mx-auto text-center">
          <FadeIn>
            <SectionHeading
              label="Try It"
              title="Ready to See CARA in Action?"
              subtitle="Use any demo account to experience role-aware intelligence, guided workflows, and real on-chain commits."
            />
          </FadeIn>

          <FadeIn delay={100}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              {DEMO_ACCOUNTS.map((acc) => (
                <div
                  key={acc.role}
                  className="p-4 rounded-2xl bg-card border border-border text-left"
                >
                  <p className="text-xs font-bold text-foreground mb-2">
                    {acc.role}
                  </p>
                  <p className="text-[10px] text-muted-foreground font-mono break-all">
                    {acc.email}
                  </p>
                  <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                    {acc.password}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 justify-center">
              <Button
                onClick={() => navigate({ to: "/dashboard" })}
                className="h-12 px-8 text-sm font-semibold"
                data-ocid="how-it-works.footer_cta"
              >
                <Sparkles className="size-4 mr-2" />
                Launch C-CORE OS
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate({ to: "/workflow-guide" })}
                className="h-12 px-8 text-sm font-semibold"
                data-ocid="how-it-works.workflow_guide_button"
              >
                <BookOpen className="size-4 mr-2" />
                Workflow Guide
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate({ to: "/dashboard" })}
                className="h-12 px-8 text-sm font-semibold"
                data-ocid="how-it-works.back_to_app_button"
              >
                <ArrowLeft className="size-4 mr-2" />
                Back to App
              </Button>
            </div>
            <p className="mt-6 text-xs text-muted-foreground">
              Questions?{" "}
              <a
                href="mailto:dataddgroup@gmail.com"
                className="text-primary hover:underline"
              >
                dataddgroup@gmail.com
              </a>
            </p>
          </FadeIn>
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <footer className="py-10 px-6 bg-card border-t border-border text-center">
        <p className="text-xs text-muted-foreground">
          © {new Date().getFullYear()} C-CORE OS. Built with love using{" "}
          <a
            href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(typeof window !== "undefined" ? window.location.hostname : "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            caffeine.ai
          </a>
        </p>
      </footer>
    </div>
  );
}
