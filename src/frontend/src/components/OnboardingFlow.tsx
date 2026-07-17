/**
 * OnboardingFlow.tsx
 *
 * Full-screen cinematic onboarding experience for new firms.
 * Apple-setup-meets-enterprise-SaaS style — warm, guided, non-technical.
 * Cara appears as a peaceful ghostly apparition throughout each step.
 */

import { useProjectsStore } from "@/store/appStore";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  ExternalLink,
  Gift,
  Info,
  LayoutGrid,
  Plus,
  Receipt,
  SkipForward,
  Sparkles,
  Target,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

// ── Storage keys ──────────────────────────────────────────────────────────────

export const ONBOARDING_KEYS = {
  complete: "ccore_onboarding_complete",
  progress: "ccore_onboarding_progress",
  firmProfile: "ccore_firm_profile",
  teamMembers: "ccore_onboarding_team_members",
} as const;

// ── Types ─────────────────────────────────────────────────────────────────────

interface OnboardingProgress {
  currentStep: number;
  completedSteps: number[];
  skippedSteps: number[];
  startedAt: string;
  lastActiveAt: string;
  firmData: Record<string, unknown>;
}

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface Team {
  id: string;
  name: string;
  managerId: string;
  memberIds: string[];
}

interface OnboardingProject {
  name: string;
  client: string;
  type: string;
  contractType: string;
  startDate: string;
  endDate: string;
  budget: string;
}

interface BillingSetup {
  model: string;
  defaultRate: string;
  invoiceTerm: string;
}

interface PtoPolicy {
  type: string;
  days: string;
  approver: string;
}

// ── Step definitions ──────────────────────────────────────────────────────────

const STEPS = [
  { id: 0, title: "Welcome", icon: Sparkles, time: "~1 min" },
  { id: 1, title: "Your Team", icon: Users, time: "~3 min" },
  { id: 2, title: "Teams & Structure", icon: LayoutGrid, time: "~2 min" },
  { id: 3, title: "First Project", icon: Briefcase, time: "~2 min" },
  { id: 4, title: "Time Tracking", icon: Clock, time: "~2 min" },
  { id: 5, title: "Expenses", icon: Receipt, time: "~1 min" },
  { id: 6, title: "Resource Planning", icon: Target, time: "~2 min" },
  { id: 7, title: "Time Off Policies", icon: Gift, time: "~1 min" },
  { id: 8, title: "Billing Setup", icon: DollarSign, time: "~1 min" },
  { id: 9, title: "You're Ready!", icon: BadgeCheck, time: "~1 min" },
];

const ROLES = [
  {
    value: "admin",
    label: "Principal / Owner",
    desc: "Runs the firm, sees everything",
  },
  {
    value: "project_manager",
    label: "Project Manager",
    desc: "Leads projects, manages staff hours",
  },
  { value: "staff", label: "Staff", desc: "Does the work, logs time" },
  {
    value: "finance",
    label: "Finance",
    desc: "Handles billing, invoices, money",
  },
  {
    value: "admin_role",
    label: "Admin",
    desc: "Manages settings and firm setup",
  },
  { value: "hr", label: "HR Manager", desc: "Handles people, PTO, hiring" },
];

const INDUSTRIES = [
  "AEC",
  "Consulting",
  "Pharma & Life Sciences",
  "Biotech & Research",
  "Legal Services",
  "Marketing & Creative",
  "Financial Services",
  "Other Professional Services",
];

// Full labels shown in tooltips/summaries
const INDUSTRY_FULL: Record<string, string> = {
  AEC: "Architecture, Engineering & Construction",
  Consulting: "Management & Strategy Consulting",
  "Pharma & Life Sciences": "Pharma & Life Sciences",
  "Biotech & Research": "Biotech & Research",
  "Legal Services": "Legal & Professional Services",
  "Marketing & Creative": "Marketing, Design & Creative",
  "Financial Services": "Financial Advisory Services",
  "Other Professional Services": "Other Professional Services",
};

// Short description shown under each industry pill
const INDUSTRY_DESC: Record<string, string> = {
  AEC: "Architecture, engineering & construction firms",
  Consulting: "Strategy, management & advisory practices",
  "Pharma & Life Sciences": "Drug development & clinical research firms",
  "Biotech & Research": "Biotech, R&D & laboratory operations",
  "Legal Services": "Law firms & professional legal services",
  "Marketing & Creative": "Agencies, design & creative studios",
  "Financial Services": "Advisory, wealth management & financial firms",
  "Other Professional Services": "Professional services not listed above",
};

const INDUSTRY_EMOJI: Record<string, string> = {
  AEC: "🏗️",
  Consulting: "🧠",
  "Pharma & Life Sciences": "💊",
  "Biotech & Research": "🔬",
  "Legal Services": "⚖️",
  "Marketing & Creative": "🎨",
  "Financial Services": "📊",
  "Other Professional Services": "💼",
};

const FIRM_SIZES = ["1–5", "6–15", "16–50", "50+"];
const PROJECT_TYPES = [
  "Design",
  "Construction",
  "Renovation",
  "Consulting",
  "Research",
  "Development",
  "Other",
];
const CONTRACT_TYPES = ["Fixed Fee", "Time & Materials", "Hourly"];

function mapContractType(
  ct: string,
): "fixed_fee" | "time_and_materials" | "hourly" {
  if (ct === "Fixed Fee") return "fixed_fee";
  if (ct === "Hourly") return "hourly";
  return "time_and_materials";
}
const INVOICE_TERMS = ["Net 15", "Net 30", "Net 45", "Custom"];
const DEFAULT_TIME_CATS = [
  "Billable Work",
  "Client Consultation",
  "Project Management",
  "Internal Meetings",
  "Administrative",
  "Business Development",
];
const DEFAULT_EXPENSE_CATS = [
  "Travel",
  "Meals",
  "Software & Licenses",
  "Office Supplies",
  "Professional Development",
  "Client Entertainment",
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function loadProgress(): OnboardingProgress {
  try {
    const raw = localStorage.getItem(ONBOARDING_KEYS.progress);
    if (raw) return JSON.parse(raw) as OnboardingProgress;
  } catch {
    /* empty */
  }
  return {
    currentStep: 0,
    completedSteps: [],
    skippedSteps: [],
    startedAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    firmData: {},
  };
}

function saveProgress(p: OnboardingProgress) {
  localStorage.setItem(
    ONBOARDING_KEYS.progress,
    JSON.stringify({ ...p, lastActiveAt: new Date().toISOString() }),
  );
}

function isNewFirm(): boolean {
  return localStorage.getItem(ONBOARDING_KEYS.complete) !== "true";
}

// ── Confetti ──────────────────────────────────────────────────────────────────

function Confetti() {
  const particles = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => ({
        id: i,
        x: 10 + Math.random() * 80,
        delay: Math.random() * 1.2,
        dur: 1.5 + Math.random() * 1.2,
        color: [
          "#22c55e",
          "#16a34a",
          "#15803d",
          "#4ade80",
          "#bbf7d0",
          "#86efac",
        ][i % 6],
        size: 6 + Math.random() * 8,
        rot: Math.random() * 360,
      })),
    [],
  );

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl"
      aria-hidden
    >
      {particles.map((p) => (
        <div
          key={p.id}
          className="absolute animate-confetti-fall"
          style={{
            left: `${p.x}%`,
            top: "-20px",
            width: `${p.size}px`,
            height: `${p.size}px`,
            background: p.color,
            borderRadius: "2px",
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            transform: `rotate(${p.rot}deg)`,
          }}
        />
      ))}
    </div>
  );
}

// ── Progress Arc ──────────────────────────────────────────────────────────────

function ProgressArc({ percent }: { percent: number }) {
  const r = 28;
  const circ = 2 * Math.PI * r;
  const offset = circ - (percent / 100) * circ;
  return (
    <svg
      width="72"
      height="72"
      viewBox="0 0 72 72"
      className="rotate-[-90deg]"
      role="img"
      aria-label={`${percent}% setup complete`}
    >
      <circle
        cx="36"
        cy="36"
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.1)"
        strokeWidth="5"
      />
      <circle
        cx="36"
        cy="36"
        r={r}
        fill="none"
        stroke="oklch(0.65 0.18 155)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        style={{
          transition: "stroke-dashoffset 0.6s cubic-bezier(0.4,0,0.2,1)",
        }}
      />
    </svg>
  );
}

// ── Sidebar timeline ──────────────────────────────────────────────────────────

function StepTimeline({
  current,
  completed,
  skipped,
  onJump,
}: {
  current: number;
  completed: number[];
  skipped: number[];
  onJump: (i: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1 w-48 shrink-0">
      {STEPS.map((s, i) => {
        const isDone = completed.includes(i);
        const isSkipped = skipped.includes(i);
        const isCurrent = i === current;
        const reachable = isDone || isSkipped || i <= current;
        return (
          <button
            type="button"
            key={s.id}
            onClick={() => reachable && onJump(i)}
            className={[
              "flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-all duration-200",
              isCurrent
                ? "bg-white/12 text-white"
                : "text-white/50 hover:text-white/80 hover:bg-white/6",
              reachable ? "cursor-pointer" : "cursor-default",
            ].join(" ")}
          >
            {/* dot */}
            <span
              className={[
                "w-2.5 h-2.5 rounded-full flex-shrink-0 transition-all duration-300",
                isDone
                  ? "bg-emerald-400 scale-110 shadow-[0_0_6px_rgba(74,222,128,0.6)]"
                  : isSkipped
                    ? "bg-amber-400"
                    : isCurrent
                      ? "bg-emerald-400 animate-pulse"
                      : "bg-white/20",
              ].join(" ")}
            />
            <span
              className={[
                "text-xs font-medium truncate",
                isCurrent ? "text-white" : "",
              ].join(" ")}
            >
              {s.title}
            </span>
            {isCurrent && (
              <ChevronRight
                size={12}
                className="ml-auto text-white/60 shrink-0"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Cara step messages ───────────────────────────────────────────────────────

const CARA_STEP_MESSAGES: Record<number, string> = {
  0: "Hello! I'm Cara — your firm's AI guide, built into C-CORE OS. I'm not just a chatbot. From the moment you finish setup, I'll know your projects, your team, and what needs attention. Let's get your firm configured together.",
  1: "Adding your team is how I get to know everyone. I'll remember each person's role, their capacity, and their preferences — and I'll start routing the right information to the right people from day one.",
  2: "Teams are how I understand your org chart. Once I know how your groups are structured, I can spot capacity conflicts before they happen and make sure approvals reach the right manager automatically.",
  3: "Your first project is where your firm's intelligence begins. The moment it's live, I'll start watching time logged, budget burn, and milestone progress — and I'll alert you before anything drifts.",
  4: "Time tracking is the heartbeat of your firm's data. I'll remind your team when they have unlogged days, spot patterns in how hours are actually being spent, and flag anything that doesn't add up.",
  5: "Every expense linked to a project gives me a clearer picture of your true cost-to-complete. I'll watch spend against budget in real time and warn you before you approach any thresholds.",
  6: "Resource planning is one of the most powerful things I do. Tell me your team's capacity now and I'll track utilization across every project — surfacing over-allocation before it causes a problem.",
  7: "A clear PTO policy means I can handle the logistics automatically. I'll track balances, route requests to the right approver, and make sure no one's capacity is forgotten when planning workloads.",
  8: "Almost there! Your billing model connects all the work to actual revenue. Once this is set, I can track invoice coverage against logged hours and alert you if billable work is slipping through.",
};

function CaraGhostOrb({
  size = "md",
  isFinal = false,
  celebrationPhase = 0,
  floating = false,
}: {
  size?: "sm" | "md" | "lg" | "xl";
  isFinal?: boolean;
  celebrationPhase?: number;
  floating?: boolean;
}) {
  const dims = {
    sm: "w-10 h-10 text-sm",
    md: "w-12 h-12 text-base",
    lg: "w-16 h-16 text-xl",
    xl: "w-24 h-24 text-3xl",
  }[size];

  return (
    <div
      className={`relative flex-shrink-0 ${floating ? "animate-cara-float" : ""}`}
    >
      {/* Outermost diffuse aura — breathes slowly */}
      <div
        className="absolute rounded-full pointer-events-none"
        style={{
          inset: "-16px",
          background: isFinal
            ? "radial-gradient(circle, rgba(52,211,153,0.18) 0%, rgba(16,185,129,0.06) 50%, transparent 70%)"
            : "radial-gradient(circle, rgba(110,231,183,0.15) 0%, rgba(52,211,153,0.05) 50%, transparent 70%)",
          animation: "cara-aura-pulse 4s ease-in-out infinite",
        }}
      />
      {/* Middle glow ring */}
      <div
        className="absolute rounded-full pointer-events-none"
        style={{
          inset: "-6px",
          background: isFinal
            ? "radial-gradient(circle, rgba(52,211,153,0.25) 0%, transparent 65%)"
            : "radial-gradient(circle, rgba(110,231,183,0.2) 0%, transparent 65%)",
          animation: "cara-glow-ring 3s ease-in-out infinite 0.5s",
        }}
      />
      {/* Pulsing outer ring border — appears on final step */}
      {isFinal && celebrationPhase >= 1 && (
        <div
          className="absolute inset-[-5px] rounded-full border-2 border-emerald-400/40 animate-ping opacity-40"
          style={{ animationDuration: "2.5s" }}
        />
      )}
      {/* Core orb */}
      <div
        className={`relative flex items-center justify-center rounded-full font-bold text-white overflow-hidden transition-all duration-700 ${dims}`}
        style={{
          background: isFinal
            ? "radial-gradient(circle at 35% 30%, rgba(167,243,208,0.95), rgba(52,211,153,0.8) 45%, rgba(16,185,129,0.65) 70%, rgba(5,150,105,0.5))"
            : "radial-gradient(circle at 35% 30%, rgba(167,243,208,0.9), rgba(110,231,183,0.75) 40%, rgba(52,211,153,0.6) 70%, rgba(16,185,129,0.45))",
          boxShadow: isFinal
            ? "0 0 32px rgba(52,211,153,0.55), 0 0 8px rgba(52,211,153,0.9) inset, 0 4px 16px rgba(0,0,0,0.25)"
            : "0 0 18px rgba(52,211,153,0.35), 0 0 6px rgba(110,231,183,0.6) inset, 0 4px 12px rgba(0,0,0,0.2)",
          animation: "cara-orb-breathe 4s ease-in-out infinite",
        }}
      >
        {/* Inner shimmer highlight — gives it depth */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 28% 28%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.1) 35%, transparent 55%)",
          }}
        />
        {/* Subtle shimmer sweep */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none opacity-30"
          style={{
            background:
              "linear-gradient(135deg, rgba(255,255,255,0.3) 0%, transparent 50%, rgba(255,255,255,0.1) 100%)",
            animation: "cara-shimmer-sweep 6s ease-in-out infinite",
          }}
        />
        <span className="relative z-10 select-none tracking-tight font-display">
          C
        </span>
      </div>
    </div>
  );
}

function CaraOnboardingPresence({
  stepIndex,
  firmName,
  isComplete,
  overrideMessage,
}: {
  stepIndex: number;
  firmName: string;
  isComplete: boolean;
  overrideMessage?: string;
}) {
  const [visible, setVisible] = useState(true);
  const [celebrationPhase, setCelebrationPhase] = useState(0);
  const [typedText, setTypedText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const typingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const getGreeting = useCallback(
    (idx: number, name: string, complete: boolean, override?: string) => {
      if (override) return override;
      if (idx === 9) {
        return complete && name
          ? `Welcome to C-CORE OS, ${name}! I'm Cara — your intelligent operations partner. I've already learned your firm's structure and I'm ready to help from day one. Let's build something exceptional together.`
          : "You're all set! Your firm is configured and ready to go. I'm already watching your data and ready to help whenever you need me.";
      }
      return CARA_STEP_MESSAGES[idx] ?? CARA_STEP_MESSAGES[0];
    },
    [],
  );

  useEffect(() => {
    setVisible(false);
    setCelebrationPhase(0);
    if (typingRef.current) clearTimeout(typingRef.current);

    const slideTimer = setTimeout(() => {
      const newGreeting = getGreeting(
        stepIndex,
        firmName,
        isComplete,
        overrideMessage,
      );
      setVisible(true);

      // Typewriter effect for Cara's message
      setTypedText("");
      setIsTyping(true);
      let idx = 0;
      const speed = 18; // ms per character

      const tick = () => {
        if (idx < newGreeting.length) {
          idx++;
          setTypedText(newGreeting.slice(0, idx));
          typingRef.current = setTimeout(tick, speed);
        } else {
          setIsTyping(false);
        }
      };

      // Short delay before typing starts to let slide-in finish
      typingRef.current = setTimeout(tick, 150);

      if (stepIndex === 9) {
        setTimeout(() => setCelebrationPhase(1), 400);
        setTimeout(() => setCelebrationPhase(2), 900);
      }
    }, 200);

    return () => {
      clearTimeout(slideTimer);
      if (typingRef.current) clearTimeout(typingRef.current);
    };
  }, [stepIndex, firmName, isComplete, overrideMessage, getGreeting]);

  const isFinal = stepIndex === 9;

  return (
    <div
      className={`transition-all duration-500 mb-4 ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}
      style={{ transitionTimingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)" }}
    >
      <div
        className={`relative flex items-start gap-4 p-4 rounded-2xl border backdrop-blur-md overflow-hidden transition-all duration-700 ${
          isFinal
            ? "bg-emerald-500/10 border-emerald-400/35 shadow-[0_0_50px_rgba(52,211,153,0.12),0_0_20px_rgba(52,211,153,0.08)]"
            : "bg-white/6 border-emerald-400/20 shadow-[0_0_24px_rgba(52,211,153,0.06)]"
        }`}
      >
        {/* Ambient glow sweep behind the card */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: isFinal
              ? "radial-gradient(ellipse at 8% 50%, rgba(52,211,153,0.1) 0%, transparent 55%)"
              : "radial-gradient(ellipse at 8% 50%, rgba(110,231,183,0.07) 0%, transparent 55%)",
          }}
        />

        {/* Cara ghost orb — floats gently */}
        <div className="mt-0.5 relative z-10 animate-cara-float">
          <CaraGhostOrb
            size={isFinal ? "md" : "sm"}
            isFinal={isFinal}
            celebrationPhase={celebrationPhase}
          />
        </div>

        {/* Message */}
        <div className="flex-1 min-w-0 relative z-10">
          <p
            className={`text-[10px] font-bold mb-1 uppercase tracking-widest transition-colors duration-500 ${
              isFinal ? "text-emerald-400/80" : "text-emerald-400/65"
            }`}
          >
            {isFinal ? "✦ Cara · Welcome to C-CORE OS" : "✦ Cara · Your Guide"}
          </p>
          <p
            className={`text-sm leading-relaxed transition-all duration-500 ${
              isFinal && celebrationPhase >= 1
                ? "text-white font-medium"
                : isFinal
                  ? "text-white/90"
                  : "text-white/80"
            }`}
          >
            {typedText}
            {isTyping && (
              <span className="inline-block w-0.5 h-3.5 bg-emerald-400/70 ml-0.5 animate-pulse align-middle" />
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Field components ──────────────────────────────────────────────────────────

function Field({
  label,
  htmlFor,
  children,
  hint,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="text-xs font-semibold text-gray-900 uppercase tracking-wider"
        style={{ color: "#1f2937" }}
      >
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  type = "text",
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  id?: string;
}) {
  return (
    <input
      id={id}
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition-all duration-200 focus:ring-2"
      style={{
        background: "#ffffff",
        color: "#111827",
        borderColor: "#d1d5db",
      }}
      onFocus={(e) => {
        e.target.style.borderColor = "#059669";
        e.target.style.boxShadow = "0 0 0 3px rgba(5,150,105,0.12)";
      }}
      onBlur={(e) => {
        e.target.style.borderColor = "#d1d5db";
        e.target.style.boxShadow = "none";
      }}
    />
  );
}

function SelectInput({
  value,
  onChange,
  options,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  id?: string;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition-all duration-200 appearance-none cursor-pointer"
      style={{
        background: "#ffffff",
        color: value ? "#111827" : "#6b7280",
        borderColor: "#d1d5db",
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236b7280' stroke-opacity='0.8'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'/%3E%3C/svg%3E\")",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 12px center",
        backgroundSize: "16px",
      }}
      onFocus={(e) => {
        e.target.style.borderColor = "#059669";
        e.target.style.boxShadow = "0 0 0 3px rgba(5,150,105,0.12)";
      }}
      onBlur={(e) => {
        e.target.style.borderColor = "#d1d5db";
        e.target.style.boxShadow = "none";
      }}
    >
      <option value="" disabled style={{ color: "#9ca3af" }}>
        Select…
      </option>
      {options.map((o) => (
        <option
          key={o}
          value={o}
          style={{ background: "white", color: "#111827" }}
        >
          {o}
        </option>
      ))}
    </select>
  );
}

function TogglePill({
  label,
  active,
  onToggle,
}: { label: string; active: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={[
        "px-3.5 py-1.5 rounded-full text-sm font-medium transition-all duration-200 border",
        active
          ? "bg-emerald-500/25 border-emerald-400/60 text-white shadow-[0_0_8px_rgba(52,211,153,0.25)]"
          : "bg-white/6 border-white/15 text-white/60 hover:text-white hover:bg-white/12",
      ].join(" ")}
    >
      {label}
    </button>
  );
}

// ── Step 0: Welcome ────────────────────────────────────────────────────────────

function Step0Welcome({
  firmName,
  setFirmName,
  industry,
  setIndustry,
  firmSize,
  setFirmSize,
  contactName,
  setContactName,
  contactEmail,
  setContactEmail,
}: {
  firmName: string;
  setFirmName: (v: string) => void;
  industry: string;
  setIndustry: (v: string) => void;
  firmSize: string;
  setFirmSize: (v: string) => void;
  contactName: string;
  setContactName: (v: string) => void;
  contactEmail: string;
  setContactEmail: (v: string) => void;
}) {
  // Reactive Cara message: changes when user picks an industry
  const caraMessage = industry
    ? `Great choice! C-CORE OS works beautifully for ${INDUSTRY_FULL[industry] ?? industry} firms. I'll tailor your experience once we're set up.`
    : undefined;

  return (
    <div className="flex flex-col gap-6 animate-onboard-in">
      <CaraOnboardingPresence
        stepIndex={0}
        firmName={firmName}
        isComplete={false}
        overrideMessage={caraMessage}
      />
      {/* Hero */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-emerald-500/30 to-emerald-400/20 border border-emerald-400/30 shadow-lg mb-2 animate-logo-drop">
          <Building2 size={38} className="text-white drop-shadow" />
        </div>
        <h1 className="text-3xl md:text-4xl font-display font-bold text-white tracking-tight leading-tight">
          Let's set up your firm
        </h1>
        <p className="text-white/60 text-base max-w-sm mx-auto leading-relaxed">
          We'll walk you through everything in about 15 minutes. You can pause
          and come back anytime.
        </p>
        <a
          href="/how-it-works"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-emerald-400 hover:text-emerald-300 transition-colors mt-1 underline underline-offset-2 font-medium"
          data-ocid="onboarding.how_it_works_link"
        >
          <ExternalLink size={13} />
          Curious how this works? See the full tour →
        </a>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
        <Field label="Firm Name" htmlFor="ob-firm-name">
          <TextInput
            id="ob-firm-name"
            value={firmName}
            onChange={setFirmName}
            placeholder="e.g. Meridian Architecture"
          />
        </Field>
        <Field label="Firm Size" htmlFor="ob-firm-size">
          <SelectInput
            id="ob-firm-size"
            value={firmSize}
            onChange={setFirmSize}
            options={FIRM_SIZES}
          />
        </Field>
        <Field label="Primary Contact Name" htmlFor="ob-contact-name">
          <TextInput
            id="ob-contact-name"
            value={contactName}
            onChange={setContactName}
            placeholder="Your full name"
          />
        </Field>
        <div>
          <Field label="Primary Contact Email" htmlFor="ob-contact-email">
            <TextInput
              id="ob-contact-email"
              value={contactEmail}
              onChange={setContactEmail}
              placeholder="you@yourfirm.com"
              type="email"
            />
          </Field>
        </div>
      </div>

      {/* Industry — pill buttons with descriptions */}
      <div>
        <p
          className="text-xs font-semibold uppercase tracking-wider mb-3"
          style={{ color: "#374151" }}
        >
          What industry is your firm in?
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {INDUSTRIES.map((ind) => {
            const active = industry === ind;
            return (
              <button
                key={ind}
                type="button"
                onClick={() => setIndustry(ind)}
                data-ocid={`onboarding.industry_pill.${ind.toLowerCase().replace(/[^a-z0-9]/g, "_")}`}
                className={[
                  "px-3 py-2.5 rounded-xl text-left text-sm font-medium transition-all duration-200 border",
                  active
                    ? "bg-emerald-500/25 border-emerald-400/60 text-white shadow-[0_0_12px_rgba(52,211,153,0.3)]"
                    : "bg-white/8 border-white/20 text-white/70 hover:text-white hover:bg-white/14 hover:border-white/30",
                ].join(" ")}
              >
                <span className="flex items-center gap-1.5 font-semibold leading-snug">
                  <span aria-hidden>{INDUSTRY_EMOJI[ind]}</span>
                  {INDUSTRY_FULL[ind] ?? ind}
                </span>
                <span
                  className={[
                    "block text-xs mt-0.5 leading-snug",
                    active ? "text-emerald-300/80" : "text-white/40",
                  ].join(" ")}
                >
                  {INDUSTRY_DESC[ind]}
                </span>
              </button>
            );
          })}
        </div>
        {industry && (
          <p className="mt-2 text-xs text-emerald-400/80 font-medium animate-fade-in">
            ✓ {INDUSTRY_FULL[industry]}
          </p>
        )}
      </div>

      {/* Secondary helper link */}
      <div className="flex justify-center mt-1">
        <a
          href="/how-it-works"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs text-white/40 hover:text-white/70 transition-colors underline underline-offset-2"
          data-ocid="onboarding.learn_more_link"
        >
          <ExternalLink size={11} />
          Not sure what C-CORE OS can do? Learn more →
        </a>
      </div>
    </div>
  );
}

// ── Step 1: Team Members ───────────────────────────────────────────────────────

function Step1Team({
  members,
  setMembers,
}: { members: TeamMember[]; setMembers: (m: TeamMember[]) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");

  function addMember() {
    if (!name.trim() || !role) return;
    const m: TeamMember = {
      id: `m-${Date.now()}`,
      name: name.trim(),
      email: email.trim(),
      role,
    };
    setMembers([...members, m]);
    setName("");
    setEmail("");
    setRole("");
  }

  return (
    <div className="flex flex-col gap-5 animate-onboard-in">
      <CaraOnboardingPresence stepIndex={1} firmName="" isComplete={false} />
      <div>
        <h2 className="text-2xl font-display font-bold text-white mb-1">
          Who's on your team?
        </h2>
        <p className="text-white/60 text-sm">
          Invite your colleagues so they can log time, manage projects, and
          collaborate right away.
        </p>
      </div>

      {/* Role legend */}
      <div className="grid grid-cols-2 gap-2">
        {ROLES.map((r) => (
          <div
            key={r.value}
            className="flex gap-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10"
          >
            <Users size={14} className="text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-white">{r.label}</p>
              <p className="text-xs text-white/45 leading-snug">{r.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Add member row */}
      <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl bg-white/5 border border-white/10">
        <input
          placeholder="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 px-3 py-2 rounded-lg text-sm outline-none transition-all"
          style={{
            background: "#ffffff",
            color: "#111827",
            border: "1px solid #d1d5db",
          }}
          onFocus={(e) => {
            e.target.style.borderColor = "#059669";
            e.target.style.boxShadow = "0 0 0 2px rgba(5,150,105,0.12)";
          }}
          onBlur={(e) => {
            e.target.style.borderColor = "#d1d5db";
            e.target.style.boxShadow = "none";
          }}
        />
        <input
          placeholder="Email (optional)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex-1 px-3 py-2 rounded-lg text-sm outline-none transition-all"
          style={{
            background: "#ffffff",
            color: "#111827",
            border: "1px solid #d1d5db",
          }}
          onFocus={(e) => {
            e.target.style.borderColor = "#059669";
            e.target.style.boxShadow = "0 0 0 2px rgba(5,150,105,0.12)";
          }}
          onBlur={(e) => {
            e.target.style.borderColor = "#d1d5db";
            e.target.style.boxShadow = "none";
          }}
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm outline-none transition-all"
          style={{
            minWidth: "160px",
            background: "#ffffff",
            color: role ? "#111827" : "#6b7280",
            border: "1px solid #d1d5db",
          }}
          onFocus={(e) => {
            e.target.style.borderColor = "#059669";
          }}
          onBlur={(e) => {
            e.target.style.borderColor = "#d1d5db";
          }}
        >
          <option value="" style={{ color: "#9ca3af" }}>
            Select role…
          </option>
          {ROLES.map((r) => (
            <option key={r.value} value={r.value} style={{ color: "#111827" }}>
              {r.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={addMember}
          disabled={!name.trim() || !role}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-sm font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        >
          <Plus size={14} /> Add
        </button>
      </div>

      {/* Member list */}
      {members.length > 0 && (
        <div className="flex flex-col gap-2 max-h-44 overflow-y-auto pr-1">
          <p className="text-xs font-semibold text-white/50 uppercase tracking-wider">
            Your team so far ({members.length})
          </p>
          {members.map((m, i) => (
            <div
              key={m.id}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/6 border border-white/10 animate-slide-in-left"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="w-8 h-8 rounded-full bg-emerald-500/25 flex items-center justify-center text-xs font-bold text-white shrink-0">
                {m.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">
                  {m.name}
                </p>
                <p className="text-xs text-white/40 truncate">
                  {ROLES.find((r) => r.value === m.role)?.label ?? m.role}
                  {m.email ? ` · ${m.email}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMembers(members.filter((_, j) => j !== i))}
                className="text-white/30 hover:text-white/70 transition-colors p-1"
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      {members.length === 0 && (
        <p className="text-xs text-white/35 text-center py-2">
          You can always add more people from the HR module later.
        </p>
      )}
    </div>
  );
}

// ── Step 2: Teams ──────────────────────────────────────────────────────────────

function Step2Teams({
  members,
  teams,
  setTeams,
}: { members: TeamMember[]; teams: Team[]; setTeams: (t: Team[]) => void }) {
  const [name, setName] = useState("");
  const [managerId, setManagerId] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);

  function addTeam() {
    if (!name.trim()) return;
    const t: Team = {
      id: `t-${Date.now()}`,
      name: name.trim(),
      managerId,
      memberIds,
    };
    setTeams([...teams, t]);
    setName("");
    setManagerId("");
    setMemberIds([]);
  }

  function toggleMember(id: string) {
    setMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  return (
    <div className="flex flex-col gap-5 animate-onboard-in">
      <CaraOnboardingPresence stepIndex={2} firmName="" isComplete={false} />
      <div>
        <h2 className="text-2xl font-display font-bold text-white mb-1">
          How is your firm organized?
        </h2>
        <p className="text-white/60 text-sm">
          Teams help you plan work, track capacity, and see who's doing what.
          You can always update this later.
        </p>
      </div>

      <div className="flex flex-col gap-3 p-4 rounded-xl bg-white/5 border border-white/10">
        <Field label="Team Name" htmlFor="ob-team-name">
          <TextInput
            id="ob-team-name"
            value={name}
            onChange={setName}
            placeholder="e.g. Design Studio A"
          />
        </Field>
        {members.length > 0 && (
          <Field label="Team Manager" htmlFor="ob-team-manager">
            <select
              id="ob-team-manager"
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none transition-all appearance-none"
              style={{
                background: "#ffffff",
                color: managerId ? "#111827" : "#6b7280",
                border: "1px solid #d1d5db",
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%236b7280'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'/%3E%3C/svg%3E\")",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "right 12px center",
                backgroundSize: "16px",
              }}
            >
              <option value="" style={{ color: "#9ca3af" }}>
                No manager yet
              </option>
              {members.map((m) => (
                <option key={m.id} value={m.id} style={{ color: "#111827" }}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {members.length > 0 && (
          <Field label="Team Members">
            <div className="flex flex-wrap gap-2 p-2 rounded-xl bg-white/5 border border-white/10 min-h-[48px]">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleMember(m.id)}
                  className={[
                    "px-2.5 py-1 rounded-full text-xs font-medium transition-all border",
                    memberIds.includes(m.id)
                      ? "bg-emerald-500/25 border-emerald-400/50 text-white"
                      : "bg-white/5 border-white/15 text-white/50 hover:text-white",
                  ].join(" ")}
                >
                  {m.name.split(" ")[0]}
                </button>
              ))}
            </div>
          </Field>
        )}
        <button
          type="button"
          onClick={addTeam}
          disabled={!name.trim()}
          className="self-start flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-sm font-semibold transition-all disabled:opacity-40"
        >
          <Plus size={14} /> Create Team
        </button>
      </div>

      {teams.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-white/50 uppercase tracking-wider">
            Teams created ({teams.length})
          </p>
          {teams.map((t) => {
            const manager = members.find((m) => m.id === t.managerId);
            const teamMembers = members.filter((m) =>
              t.memberIds.includes(m.id),
            );
            return (
              <div
                key={t.id}
                className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/6 border border-white/10"
              >
                <div>
                  <p className="text-sm font-semibold text-white">{t.name}</p>
                  <p className="text-xs text-white/45">
                    {manager ? `Manager: ${manager.name}` : "No manager"} ·{" "}
                    {teamMembers.length} member
                    {teamMembers.length !== 1 ? "s" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTeams(teams.filter((x) => x.id !== t.id))}
                  className="text-white/30 hover:text-white/60 p-1"
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {teams.length === 0 && members.length === 0 && (
        <p className="text-xs text-white/35 text-center py-1">
          Add team members in step 2 first, then build your teams here.
        </p>
      )}
    </div>
  );
}

// ── Step 3: First Project ─────────────────────────────────────────────────────

function Step3Project({
  project,
  setProject,
}: { project: OnboardingProject; setProject: (p: OnboardingProject) => void }) {
  function set(k: keyof OnboardingProject, v: string) {
    setProject({ ...project, [k]: v });
  }
  const preview = project.name || project.client;

  return (
    <div className="flex flex-col gap-5 animate-onboard-in">
      <CaraOnboardingPresence
        stepIndex={3}
        firmName=""
        isComplete={false}
        overrideMessage={
          project.name
            ? `Excellent — "${project.name}" is set up. I'll start tracking time and budget the moment your team logs in.`
            : undefined
        }
      />
      <div>
        <h2 className="text-2xl font-display font-bold text-white mb-1">
          What are you working on right now?
        </h2>
        <p className="text-white/60 text-sm">
          Add your first active project — this is where C-CORE OS starts
          tracking your work and budget.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Project Name" htmlFor="ob-proj-name">
          <TextInput
            id="ob-proj-name"
            value={project.name}
            onChange={(v) => set("name", v)}
            placeholder="e.g. Q3 Strategy Initiative"
          />
        </Field>
        <Field label="Client Name" htmlFor="ob-proj-client">
          <TextInput
            id="ob-proj-client"
            value={project.client}
            onChange={(v) => set("client", v)}
            placeholder="e.g. Acme Corporation"
          />
        </Field>
        <Field label="Contract Type" htmlFor="ob-proj-contract">
          <SelectInput
            id="ob-proj-contract"
            value={project.contractType}
            onChange={(v) => set("contractType", v)}
            options={CONTRACT_TYPES}
          />
        </Field>
        <Field label="Start Date" htmlFor="ob-proj-start">
          <TextInput
            id="ob-proj-start"
            value={project.startDate}
            onChange={(v) => set("startDate", v)}
            type="date"
          />
        </Field>
        <Field label="End Date (Est.)" htmlFor="ob-proj-end">
          <TextInput
            id="ob-proj-end"
            value={project.endDate}
            onChange={(v) => set("endDate", v)}
            type="date"
          />
        </Field>
        <Field
          label="Budget ($)"
          hint="Leave blank if using hourly billing"
          htmlFor="ob-proj-budget"
        >
          <input
            id="ob-proj-budget"
            type="number"
            value={project.budget}
            onChange={(e) => set("budget", e.target.value)}
            placeholder="e.g. 250000"
            className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition-all duration-200"
            style={{
              background: "#ffffff",
              color: "#111827",
              borderColor: "#d1d5db",
              fontFamily: "var(--font-mono, 'Geist Mono', monospace)",
            }}
            onFocus={(e) => {
              e.target.style.borderColor = "#059669";
              e.target.style.boxShadow = "0 0 0 3px rgba(5,150,105,0.12)";
            }}
            onBlur={(e) => {
              e.target.style.borderColor = "#d1d5db";
              e.target.style.boxShadow = "none";
            }}
          />
        </Field>
      </div>

      {/* Project type pills */}
      <div>
        <p
          className="text-xs font-semibold uppercase tracking-wider mb-2"
          style={{ color: "#374151" }}
        >
          Project Type
        </p>
        <div className="flex flex-wrap gap-2">
          {PROJECT_TYPES.map((pt) => {
            const active = project.type === pt;
            return (
              <button
                key={pt}
                type="button"
                onClick={() => set("type", pt)}
                data-ocid={`onboarding.project_type.${pt.toLowerCase()}`}
                className={[
                  "px-3.5 py-1.5 rounded-full text-sm font-medium transition-all duration-200 border",
                  active
                    ? "bg-emerald-500/25 border-emerald-400/60 text-white shadow-[0_0_8px_rgba(52,211,153,0.25)]"
                    : "bg-white/6 border-white/15 text-white/60 hover:text-white hover:bg-white/12",
                ].join(" ")}
              >
                {pt}
              </button>
            );
          })}
        </div>
      </div>

      {preview && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-400/25 animate-fade-in">
          <p className="text-xs text-emerald-400/80 font-semibold mb-2 uppercase tracking-wider">
            Preview
          </p>
          <div className="flex items-center gap-3">
            <Briefcase size={20} className="text-emerald-400 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-white">
                {project.name || "Untitled Project"}
              </p>
              <p className="text-xs text-white/50">
                {project.client || "No client yet"} ·{" "}
                {project.contractType || "Contract TBD"}{" "}
                {project.budget
                  ? `· $${Number(project.budget).toLocaleString()}`
                  : ""}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Step 4: Time Tracking ─────────────────────────────────────────────────────

function Step4TimeTracking({
  activeCats,
  setActiveCats,
  customCats,
  setCustomCats,
}: {
  activeCats: string[];
  setActiveCats: (c: string[]) => void;
  customCats: string[];
  setCustomCats: (c: string[]) => void;
}) {
  const [newCat, setNewCat] = useState("");

  function toggleCat(c: string) {
    setActiveCats(
      activeCats.includes(c)
        ? activeCats.filter((x) => x !== c)
        : [...activeCats, c],
    );
  }

  function addCustom() {
    if (!newCat.trim()) return;
    setCustomCats([...customCats, newCat.trim()]);
    setActiveCats([...activeCats, newCat.trim()]);
    setNewCat("");
  }

  return (
    <div className="flex flex-col gap-5 animate-onboard-in">
      <CaraOnboardingPresence stepIndex={4} firmName="" isComplete={false} />
      <div>
        <h2 className="text-2xl font-display font-bold text-white mb-1">
          How does your team track time?
        </h2>
        <p className="text-white/60 text-sm">
          Time tracking is the heartbeat of your firm — it tells you if you're
          on budget and helps you invoice accurately.
        </p>
      </div>

      <div>
        <p className="text-xs font-semibold text-white/50 uppercase tracking-wider mb-3">
          Select the categories your team uses
        </p>
        <div className="flex flex-wrap gap-2">
          {DEFAULT_TIME_CATS.map((c) => (
            <TogglePill
              key={c}
              label={c}
              active={activeCats.includes(c)}
              onToggle={() => toggleCat(c)}
            />
          ))}
          {customCats.map((c) => (
            <TogglePill
              key={c}
              label={c}
              active={activeCats.includes(c)}
              onToggle={() => toggleCat(c)}
            />
          ))}
        </div>
      </div>

      <div className="flex gap-2">
        <input
          placeholder="Add custom category…"
          value={newCat}
          onChange={(e) => setNewCat(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addCustom()}
          className="flex-1 px-3 py-2 rounded-lg text-sm outline-none transition-all"
          style={{
            background: "#ffffff",
            color: "#111827",
            border: "1px solid #d1d5db",
          }}
          onFocus={(e) => {
            e.target.style.borderColor = "#059669";
            e.target.style.boxShadow = "0 0 0 2px rgba(5,150,105,0.12)";
          }}
          onBlur={(e) => {
            e.target.style.borderColor = "#d1d5db";
            e.target.style.boxShadow = "none";
          }}
        />
        <button
          type="button"
          onClick={addCustom}
          className="px-4 py-2 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-sm font-semibold transition-all"
        >
          <Plus size={14} />
        </button>
      </div>

      {/* Mini preview */}
      <div className="p-4 rounded-xl bg-white/5 border border-white/10">
        <p className="text-xs text-white/50 mb-3">
          Here's what your team's weekly time grid looks like:
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-white/60">
            <thead>
              <tr>
                <th className="text-left py-1 pr-3 font-medium text-white/40">
                  Category
                </th>
                {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => (
                  <th
                    key={d}
                    className="text-center py-1 px-2 font-medium text-white/40 w-12"
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeCats.slice(0, 3).map((c) => (
                <tr key={c} className="border-t border-white/5">
                  <td className="py-1.5 pr-3 text-white/70 truncate max-w-[100px]">
                    {c}
                  </td>
                  {(["Mon-8", "Tue-7", "Wed-0", "Thu-6", "Fri-8"] as const).map(
                    (d) => {
                      const h = Number(d.split("-")[1]);
                      return (
                        <td key={`${c}-${d}`} className="text-center py-1 px-2">
                          <span
                            className={[
                              "inline-block w-8 rounded text-center",
                              h > 0
                                ? "bg-emerald-500/20 text-emerald-300/80"
                                : "text-white/20",
                            ].join(" ")}
                          >
                            {h > 0 ? h : "—"}
                          </span>
                        </td>
                      );
                    },
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-white/35 mt-3">
          Each week, your team fills in a simple grid — it takes about 5
          minutes.
        </p>
      </div>
    </div>
  );
}

// ── Step 5: Expenses ──────────────────────────────────────────────────────────

function Step5Expenses({
  activeCats,
  setActiveCats,
  approvalFlow,
  setApprovalFlow,
  customCats,
  setCustomCats,
}: {
  activeCats: string[];
  setActiveCats: (c: string[]) => void;
  approvalFlow: string;
  setApprovalFlow: (v: string) => void;
  customCats: string[];
  setCustomCats: (c: string[]) => void;
}) {
  const [newCat, setNewCat] = useState("");

  function toggleCat(c: string) {
    setActiveCats(
      activeCats.includes(c)
        ? activeCats.filter((x) => x !== c)
        : [...activeCats, c],
    );
  }

  function addCustom() {
    if (!newCat.trim()) return;
    setCustomCats([...customCats, newCat.trim()]);
    setActiveCats([...activeCats, newCat.trim()]);
    setNewCat("");
  }

  return (
    <div className="flex flex-col gap-5 animate-onboard-in">
      <CaraOnboardingPresence stepIndex={5} firmName="" isComplete={false} />
      <div>
        <h2 className="text-2xl font-display font-bold text-white mb-1">
          What kinds of expenses does your firm have?
        </h2>
        <p className="text-white/60 text-sm">
          Track what your team spends — from travel to software licenses.
          Expenses link directly to projects for accurate billing.
        </p>
      </div>

      <div>
        <p className="text-xs font-semibold text-white/50 uppercase tracking-wider mb-3">
          Select your expense categories
        </p>
        <div className="flex flex-wrap gap-2">
          {DEFAULT_EXPENSE_CATS.map((c) => (
            <TogglePill
              key={c}
              label={c}
              active={activeCats.includes(c)}
              onToggle={() => toggleCat(c)}
            />
          ))}
          {customCats.map((c) => (
            <TogglePill
              key={c}
              label={c}
              active={activeCats.includes(c)}
              onToggle={() => toggleCat(c)}
            />
          ))}
        </div>
      </div>

      <div className="flex gap-2">
        <input
          placeholder="Add custom category…"
          value={newCat}
          onChange={(e) => setNewCat(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addCustom()}
          className="flex-1 px-3 py-2 rounded-lg text-sm outline-none transition-all"
          style={{
            background: "#ffffff",
            color: "#111827",
            border: "1px solid #d1d5db",
          }}
          onFocus={(e) => {
            e.target.style.borderColor = "#059669";
            e.target.style.boxShadow = "0 0 0 2px rgba(5,150,105,0.12)";
          }}
          onBlur={(e) => {
            e.target.style.borderColor = "#d1d5db";
            e.target.style.boxShadow = "none";
          }}
        />
        <button
          type="button"
          onClick={addCustom}
          className="px-4 py-2 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-sm font-semibold transition-all"
        >
          <Plus size={14} />
        </button>
      </div>

      <Field label="Approval Workflow">
        <div className="flex gap-3">
          {["Auto-approve", "Require manager approval"].map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setApprovalFlow(opt)}
              className={[
                "flex-1 py-2.5 rounded-xl border text-sm font-medium transition-all",
                approvalFlow === opt
                  ? "bg-emerald-500/20 border-emerald-400/50 text-white"
                  : "bg-white/5 border-white/15 text-white/50 hover:text-white hover:bg-white/10",
              ].join(" ")}
            >
              {opt}
            </button>
          ))}
        </div>
      </Field>
    </div>
  );
}

// ── Step 6: Resource Planning ─────────────────────────────────────────────────

function Step6Resources({
  members,
  allocations,
  setAllocations,
  project,
}: {
  members: TeamMember[];
  allocations: Record<string, { hours: string; assigned: boolean }>;
  setAllocations: (
    a: Record<string, { hours: string; assigned: boolean }>,
  ) => void;
  project: OnboardingProject;
}) {
  function toggle(id: string) {
    setAllocations({
      ...allocations,
      [id]: {
        ...(allocations[id] ?? { hours: "40" }),
        assigned: !(allocations[id]?.assigned ?? false),
      },
    });
  }

  function setHours(id: string, h: string) {
    setAllocations({
      ...allocations,
      [id]: { ...(allocations[id] ?? { assigned: true }), hours: h },
    });
  }

  return (
    <div className="flex flex-col gap-5 animate-onboard-in">
      <CaraOnboardingPresence stepIndex={6} firmName="" isComplete={false} />
      <div>
        <h2 className="text-2xl font-display font-bold text-white mb-1">
          Let's make sure everyone has the right amount of work
        </h2>
        <p className="text-white/60 text-sm">
          Resource planning prevents burnout and keeps projects on track. You
          can refine this at any time.
        </p>
      </div>

      {members.length === 0 && (
        <div className="p-5 rounded-xl bg-white/5 border border-white/10 text-center">
          <Users size={28} className="text-white/30 mx-auto mb-2" />
          <p className="text-white/50 text-sm">
            Add team members in Step 2 to configure their capacity here.
          </p>
        </div>
      )}

      {members.map((m) => {
        const alloc = allocations[m.id] ?? { hours: "40", assigned: false };
        const used = alloc.assigned ? Number(alloc.hours) : 0;
        const total = 40;
        const pct = Math.min((used / total) * 100, 100);
        const barColor =
          pct >= 100
            ? "bg-red-500"
            : pct >= 80
              ? "bg-amber-400"
              : "bg-emerald-400";

        return (
          <div
            key={m.id}
            className="flex flex-col gap-2 p-4 rounded-xl bg-white/5 border border-white/10"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-500/25 flex items-center justify-center text-xs font-bold text-white shrink-0">
                  {m.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{m.name}</p>
                  <p className="text-xs text-white/45">
                    {ROLES.find((r) => r.value === m.role)?.label ?? m.role}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={alloc.hours}
                  onChange={(e) => setHours(m.id, e.target.value)}
                  className="w-16 px-2 py-1 rounded-lg text-sm text-center outline-none"
                  style={{
                    background: "#ffffff",
                    color: "#111827",
                    border: "1px solid #d1d5db",
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = "#059669";
                    e.target.style.boxShadow = "0 0 0 2px rgba(5,150,105,0.12)";
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = "#d1d5db";
                    e.target.style.boxShadow = "none";
                  }}
                />
                <span className="text-xs text-white/40">hrs/wk</span>
                <button
                  type="button"
                  onClick={() => toggle(m.id)}
                  className={[
                    "px-2.5 py-1 rounded-lg text-xs font-medium transition-all border",
                    alloc.assigned
                      ? "bg-emerald-500/25 border-emerald-400/50 text-white"
                      : "bg-white/5 border-white/15 text-white/50",
                  ].join(" ")}
                >
                  {alloc.assigned ? "Assigned" : "Assign"}
                  {alloc.assigned && project.name
                    ? ` to ${project.name.split(" ")[0]}…`
                    : ""}
                </button>
              </div>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-xs text-white/35">
              {used}h allocated / {total}h capacity ({Math.round(pct)}%
              utilization)
            </p>
          </div>
        );
      })}
    </div>
  );
}

// ── Step 7: PTO ───────────────────────────────────────────────────────────────

function Step7PTO({
  pto,
  setPto,
}: { pto: PtoPolicy; setPto: (p: PtoPolicy) => void }) {
  return (
    <div className="flex flex-col gap-5 animate-onboard-in">
      <CaraOnboardingPresence stepIndex={7} firmName="" isComplete={false} />
      <div>
        <h2 className="text-2xl font-display font-bold text-white mb-1">
          How does your firm handle time off?
        </h2>
        <p className="text-white/60 text-sm">
          Set your PTO policy once — your team will see their balance
          automatically.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          {
            type: "unlimited",
            label: "Unlimited PTO",
            desc: "No cap, used with good judgment",
          },
          {
            type: "fixed",
            label: "Fixed Days/Year",
            desc: "Set a specific number of days",
          },
          {
            type: "accrual",
            label: "Accrual-Based",
            desc: "Earns over time based on tenure",
          },
        ].map((opt) => (
          <button
            key={opt.type}
            type="button"
            onClick={() => setPto({ ...pto, type: opt.type })}
            className={[
              "p-4 rounded-xl border text-left transition-all",
              pto.type === opt.type
                ? "bg-emerald-500/15 border-emerald-400/50 text-white"
                : "bg-white/5 border-white/15 text-white/60 hover:text-white hover:bg-white/10",
            ].join(" ")}
          >
            <p className="text-sm font-semibold mb-1">{opt.label}</p>
            <p className="text-xs text-white/50">{opt.desc}</p>
          </button>
        ))}
      </div>

      {pto.type === "fixed" && (
        <Field label="Days per year" htmlFor="ob-pto-days">
          <TextInput
            id="ob-pto-days"
            value={pto.days}
            onChange={(v) => setPto({ ...pto, days: v })}
            placeholder="e.g. 15"
            type="number"
          />
        </Field>
      )}

      <Field label="Who approves PTO requests?" htmlFor="ob-pto-approver">
        <SelectInput
          id="ob-pto-approver"
          value={pto.approver}
          onChange={(v) => setPto({ ...pto, approver: v })}
          options={["Assigned Manager", "HR Manager", "Principal Only"]}
        />
      </Field>

      {/* Flow illustration */}
      <div className="p-4 rounded-xl bg-white/5 border border-white/10">
        <p className="text-xs text-white/50 mb-3">
          When someone requests PTO, here's what happens:
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { text: "Employee submits request", arrow: false },
            { text: "→", arrow: true },
            { text: "Manager is notified", arrow: false },
            { text: "→", arrow: true },
            { text: "Approved or denied", arrow: false },
            { text: "→", arrow: true },
            { text: "Balance updates automatically", arrow: false },
          ].map((item) => (
            <span
              key={item.text}
              className={
                item.arrow
                  ? "text-white/30 text-sm"
                  : "px-2.5 py-1 rounded-lg bg-emerald-500/15 text-white/80 text-xs font-medium"
              }
            >
              {item.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Step 8: Billing ───────────────────────────────────────────────────────────

function Step8Billing({
  billing,
  setBilling,
}: { billing: BillingSetup; setBilling: (b: BillingSetup) => void }) {
  const billingModels = [
    { key: "Time & Materials", desc: "Bill by hours logged" },
    { key: "Fixed Fee", desc: "Set price per project" },
    { key: "Retainer", desc: "Monthly recurring fee" },
    { key: "Hybrid", desc: "Mix of billing types" },
  ];

  return (
    <div className="flex flex-col gap-5 animate-onboard-in">
      <CaraOnboardingPresence
        stepIndex={8}
        firmName=""
        isComplete={false}
        overrideMessage={
          billing.model
            ? `Your billing model is set to ${billing.model}. Finance will have what they need from day one.`
            : undefined
        }
      />
      <div>
        <h2 className="text-2xl font-display font-bold text-white mb-1">
          How do you bill your clients?
        </h2>
        <p className="text-white/60 text-sm">
          Your first invoice is just a few clicks away once you've logged hours.
        </p>
      </div>

      {/* Billing model pills */}
      <div>
        <p
          className="text-xs font-semibold uppercase tracking-wider mb-3"
          style={{ color: "#374151" }}
        >
          Billing Model
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {billingModels.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setBilling({ ...billing, model: opt.key })}
              data-ocid={`onboarding.billing_model.${opt.key.toLowerCase().replace(/[^a-z]/g, "_")}`}
              className={[
                "p-3.5 rounded-xl border text-left transition-all duration-200",
                billing.model === opt.key
                  ? "bg-emerald-500/20 border-emerald-400/55 text-white shadow-[0_0_12px_rgba(52,211,153,0.2)]"
                  : "bg-white/5 border-white/15 text-white/60 hover:text-white hover:bg-white/10",
              ].join(" ")}
            >
              <DollarSign size={16} className="mb-1.5 text-current" />
              <p className="text-sm font-semibold leading-tight">{opt.key}</p>
              <p className="text-xs text-white/45 mt-0.5 leading-snug">
                {opt.desc}
              </p>
            </button>
          ))}
        </div>
      </div>

      <Field
        label="Default Billing Rate ($/hour)"
        hint="Can be overridden per project"
        htmlFor="ob-billing-rate"
      >
        <input
          id="ob-billing-rate"
          type="number"
          value={billing.defaultRate}
          onChange={(e) =>
            setBilling({ ...billing, defaultRate: e.target.value })
          }
          placeholder="e.g. 175"
          className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition-all duration-200"
          style={{
            background: "#ffffff",
            color: "#111827",
            borderColor: "#d1d5db",
            fontFamily: "var(--font-mono, 'Geist Mono', monospace)",
          }}
          onFocus={(e) => {
            e.target.style.borderColor = "#059669";
            e.target.style.boxShadow = "0 0 0 3px rgba(5,150,105,0.12)";
          }}
          onBlur={(e) => {
            e.target.style.borderColor = "#d1d5db";
            e.target.style.boxShadow = "none";
          }}
        />
      </Field>

      <Field label="Default Invoice Terms" htmlFor="ob-invoice-terms">
        <SelectInput
          id="ob-invoice-terms"
          value={billing.invoiceTerm}
          onChange={(v) => setBilling({ ...billing, invoiceTerm: v })}
          options={INVOICE_TERMS}
        />
      </Field>

      {/* Invoice preview */}
      <div className="p-4 rounded-xl bg-white/5 border border-white/10">
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-semibold text-white/60 uppercase">
            Invoice Preview
          </p>
          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
            Draft
          </span>
        </div>
        <div className="space-y-1.5 text-xs text-white/60">
          <div className="flex justify-between">
            <span>Consulting Services</span>
            <span
              style={{
                fontFamily: "var(--font-mono, 'Geist Mono', monospace)",
              }}
            >
              {billing.defaultRate ? `$${billing.defaultRate}/hr` : "—"}
            </span>
          </div>
          <div className="flex justify-between">
            <span>40 hours logged</span>
            <span
              style={{
                fontFamily: "var(--font-mono, 'Geist Mono', monospace)",
              }}
            >
              {billing.defaultRate
                ? `$${(Number(billing.defaultRate) * 40).toLocaleString()}`
                : "—"}
            </span>
          </div>
          <div className="border-t border-white/10 pt-1 flex justify-between font-semibold text-white">
            <span>Total Due</span>
            <span
              style={{
                fontFamily: "var(--font-mono, 'Geist Mono', monospace)",
              }}
            >
              {billing.defaultRate
                ? `$${(Number(billing.defaultRate) * 40).toLocaleString()}`
                : "—"}
            </span>
          </div>
          <p className="text-white/35">
            {billing.invoiceTerm || "Net 30"} · Sent via email
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Step 9: Done — Cinematic Cara Welcome ──────────────────────────────────────

// Typewriter hook for the welcome message
function useTypewriter(text: string, speed = 28, startDelay = 600) {
  const [displayed, setDisplayed] = useState("");
  const [done, setDone] = useState(false);
  const indexRef = useRef(0);

  useEffect(() => {
    setDisplayed("");
    setDone(false);
    indexRef.current = 0;
    let timer: ReturnType<typeof setTimeout>;

    const start = setTimeout(() => {
      const tick = () => {
        if (indexRef.current < text.length) {
          indexRef.current++;
          setDisplayed(text.slice(0, indexRef.current));
          timer = setTimeout(tick, speed);
        } else {
          setDone(true);
        }
      };
      tick();
    }, startDelay);

    return () => {
      clearTimeout(start);
      clearTimeout(timer);
    };
  }, [text, speed, startDelay]);

  return { displayed, done };
}

function Step9Done({
  firmName,
  industry,
  members,
  teams,
  project,
  activeCats,
  expenseCats,
  pto,
  billing,
  skipped,
  onJumpTo,
}: {
  firmName: string;
  industry: string;
  members: TeamMember[];
  teams: Team[];
  project: OnboardingProject;
  activeCats: string[];
  expenseCats: string[];
  pto: PtoPolicy;
  billing: BillingSetup;
  skipped: number[];
  onJumpTo: (i: number) => void;
}) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 300);
    const t2 = setTimeout(() => setPhase(2), 800);
    const t3 = setTimeout(() => setPhase(3), 1400);
    const t4 = setTimeout(() => setPhase(4), 2000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, []);

  const welcomeText = firmName
    ? `Welcome to C-CORE OS, ${firmName}. I'm Cara, and I'll be with you every step of the way. Let's build something great.`
    : "Welcome to C-CORE OS. I'm Cara, and I'll be with you every step of the way. Let's build something great.";

  const { displayed: typedWelcome, done: typingDone } = useTypewriter(
    welcomeText,
    30,
    900,
  );

  // 3 things Cara will help with — personalized to industry
  const caraCapabilities = useMemo(() => {
    const industryLower = (industry || "").toLowerCase();
    if (industryLower.includes("pharma") || industryLower.includes("biotech")) {
      return [
        "Track project budgets against trial and research timelines",
        "Manage staff allocation across concurrent research programs",
        "Surface compliance deadlines and regulatory milestone risks",
      ];
    }
    if (industryLower.includes("legal")) {
      return [
        "Track billable hours by matter and client with full audit trail",
        "Monitor retainer utilization and surface over-service risks",
        "Coordinate team capacity across active matters automatically",
      ];
    }
    if (industryLower.includes("consult")) {
      return [
        "Keep projects on budget and staff utilized at healthy levels",
        "Spot resource conflicts before they impact client deliverables",
        "Surface firm-wide health metrics so you always know where you stand",
      ];
    }
    if (
      industryLower.includes("market") ||
      industryLower.includes("creative")
    ) {
      return [
        "Track creative project hours against fixed-fee contracts",
        "Monitor sprint capacity and flag over-allocation early",
        "Connect campaign spend to project budgets in real time",
      ];
    }
    if (
      industryLower.includes("financial") ||
      industryLower.includes("finance")
    ) {
      return [
        "Track advisory engagement hours with full audit history",
        "Monitor retainer health and client billing automatically",
        "Alert you when project margins start to drift",
      ];
    }
    // Default / AEC / other
    return [
      "Remind you when time entries are overdue and help you log them",
      "Spot budget drift and resource conflicts before they become problems",
      "Give you a firm-wide health briefing every time you log in",
    ];
  }, [industry]);

  const summaryItems = [
    { label: "Firm", value: firmName || "Not set", icon: Building2 },
    { label: "Industry", value: industry || "Not set", icon: Briefcase },
    { label: "Team Members", value: `${members.length} invited`, icon: Users },
    { label: "Teams", value: `${teams.length} created`, icon: LayoutGrid },
    {
      label: "First Project",
      value: project.name || "Not set",
      icon: Briefcase,
    },
    {
      label: "Time Categories",
      value: `${activeCats.length} active`,
      icon: Clock,
    },
    {
      label: "Expense Categories",
      value: `${expenseCats.length} active`,
      icon: Receipt,
    },
    {
      label: "PTO Policy",
      value:
        pto.type === "unlimited"
          ? "Unlimited"
          : pto.type === "fixed"
            ? `${pto.days || "?"} days/year`
            : "Accrual-based",
      icon: Gift,
    },
    { label: "Billing", value: billing.model || "Not set", icon: DollarSign },
  ];

  return (
    <div className="flex flex-col gap-5 animate-onboard-in relative">
      <Confetti />

      {/* ── Cinematic Cara welcome ── */}
      <div
        className={`flex flex-col items-center text-center transition-all duration-700 ${phase >= 1 ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-90 translate-y-6"}`}
      >
        {/* Large Cara orb — grows and glows on phase 2 */}
        <div className="relative mb-5">
          {/* Expanding aura rings */}
          <div
            className={`absolute rounded-full pointer-events-none transition-all duration-1000 ${phase >= 2 ? "opacity-100" : "opacity-0"}`}
            style={{
              inset: phase >= 2 ? "-40px" : "-10px",
              background:
                "radial-gradient(circle, rgba(52,211,153,0.18) 0%, rgba(16,185,129,0.06) 50%, transparent 70%)",
              transition: "inset 1s ease-out, opacity 0.7s ease",
            }}
          />
          <div
            className={`absolute rounded-full pointer-events-none transition-all duration-700 delay-200 ${phase >= 2 ? "opacity-100" : "opacity-0"}`}
            style={{
              inset: phase >= 2 ? "-20px" : "-5px",
              background:
                "radial-gradient(circle, rgba(52,211,153,0.25) 0%, transparent 65%)",
              transition: "inset 0.8s ease-out, opacity 0.5s ease 0.2s",
            }}
          />
          {/* Pulsing outer ring — 3 pings as typing finishes, then settles */}
          {phase >= 2 && (
            <div
              className="absolute inset-[-6px] rounded-full border-2 border-emerald-400/40 animate-ping opacity-40"
              style={{ animationDuration: typingDone ? "3s" : "2s" }}
            />
          )}
          {/* Core orb — large final version */}
          <div
            className={`relative flex items-center justify-center rounded-full font-bold text-white overflow-hidden transition-all duration-700 ${phase >= 2 ? "w-24 h-24 text-3xl" : "w-16 h-16 text-xl"}`}
            style={{
              background:
                "radial-gradient(circle at 35% 30%, rgba(167,243,208,0.98), rgba(52,211,153,0.85) 45%, rgba(16,185,129,0.7) 70%, rgba(5,150,105,0.55))",
              boxShadow:
                "0 0 48px rgba(52,211,153,0.55), 0 0 12px rgba(52,211,153,0.9) inset, 0 8px 32px rgba(0,0,0,0.3)",
              animation:
                phase >= 2
                  ? "cara-orb-breathe 4s ease-in-out infinite"
                  : "none",
            }}
          >
            {/* Inner shimmer */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background:
                  "radial-gradient(circle at 28% 25%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.12) 35%, transparent 55%)",
              }}
            />
            <span className="relative z-10 select-none font-display">C</span>
          </div>
        </div>

        {/* Typewriter welcome text */}
        <div
          className={`transition-all duration-700 delay-300 ${phase >= 2 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}
        >
          <h2 className="text-2xl md:text-3xl font-display font-bold text-white mb-1 leading-tight min-h-[2.5rem]">
            {typedWelcome}
            {!typingDone && phase >= 2 && (
              <span className="inline-block w-0.5 h-6 bg-emerald-400 ml-1 animate-pulse align-middle" />
            )}
          </h2>
        </div>

        {/* 3 things Cara will help with — fade in after typing finishes */}
        <div
          className={`mt-4 w-full max-w-md transition-all duration-700 ${typingDone && phase >= 3 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"}`}
        >
          <p className="text-xs text-emerald-400/70 font-semibold uppercase tracking-wider mb-3">
            ✦ Here's what I'll do for you
          </p>
          <div className="flex flex-col gap-2">
            {caraCapabilities.map((cap, i) => (
              <div
                key={cap}
                className="flex items-start gap-3 px-4 py-2.5 rounded-xl bg-emerald-500/8 border border-emerald-400/20 text-left animate-fade-in"
                style={{ animationDelay: `${i * 150}ms` }}
              >
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                <p className="text-sm text-white/80 leading-snug">{cap}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Cara's self-introduction */}
        <div
          className={`mt-3 max-w-sm w-full transition-all duration-700 delay-500 ${typingDone && phase >= 4 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"}`}
        >
          <div className="relative p-4 rounded-2xl border bg-emerald-500/8 border-emerald-400/30 shadow-[0_0_30px_rgba(52,211,153,0.08)] overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  "radial-gradient(ellipse at 10% 50%, rgba(52,211,153,0.08) 0%, transparent 60%)",
              }}
            />
            <p className="text-sm text-white/80 leading-relaxed relative z-10">
              "Whenever you need guidance, analysis, or want to talk through a
              decision — I'll be right here. I never sleep and I never forget."
            </p>
            <p className="mt-2 text-xs text-emerald-400/75 font-semibold relative z-10">
              ✦ Cara · Always here, never in your way.
            </p>
          </div>
        </div>
      </div>

      {/* Summary grid */}
      <div
        className={`grid grid-cols-2 sm:grid-cols-3 gap-2 transition-all duration-700 delay-700 ${phase >= 4 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}
      >
        {summaryItems.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="p-3 rounded-xl bg-white/6 border border-white/10"
          >
            <Icon size={14} className="text-emerald-400 mb-1.5" />
            <p className="text-xs text-white/45 mb-0.5">{label}</p>
            <p className="text-xs font-semibold text-white truncate">{value}</p>
          </div>
        ))}
      </div>

      {skipped.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25">
          <p className="text-xs font-semibold text-amber-400 mb-2 flex items-center gap-1.5">
            <SkipForward size={12} />
            {skipped.length} step{skipped.length !== 1 ? "s" : ""} skipped —
            finish anytime
          </p>
          <div className="flex flex-col gap-1.5">
            {skipped.map((i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="text-xs text-white/60">{STEPS[i]?.title}</span>
                <button
                  type="button"
                  onClick={() => onJumpTo(i)}
                  className="text-xs text-amber-400 hover:text-amber-300 font-medium transition-colors"
                >
                  Complete Now →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── OnboardingFlow ─────────────────────────────────────────────────────────────

export function OnboardingFlow() {
  const { addItem: addProject } = useProjectsStore();
  const [isOpen, setIsOpen] = useState(false);
  const [progress, setProgress] = useState<OnboardingProgress>(loadProgress);
  const [dismissed, setDismissed] = useState(false);

  // Step state
  const [firmName, setFirmName] = useState("");
  const [industry, setIndustry] = useState("");
  const [firmSize, setFirmSize] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [project, setProject] = useState<OnboardingProject>({
    name: "",
    client: "",
    type: "",
    contractType: "",
    startDate: "",
    endDate: "",
    budget: "",
  });
  const [activeCats, setActiveCats] = useState<string[]>(
    DEFAULT_TIME_CATS.slice(0, 4),
  );
  const [customTimeCats, setCustomTimeCats] = useState<string[]>([]);
  const [expenseCats, setExpenseCats] = useState<string[]>(
    DEFAULT_EXPENSE_CATS.slice(0, 5),
  );
  const [customExpenseCats, setCustomExpenseCats] = useState<string[]>([]);
  const [expenseApproval, setExpenseApproval] = useState(
    "Require manager approval",
  );
  const [allocations, setAllocations] = useState<
    Record<string, { hours: string; assigned: boolean }>
  >({});
  const [pto, setPto] = useState<PtoPolicy>({
    type: "fixed",
    days: "15",
    approver: "Assigned Manager",
  });
  const [billing, setBilling] = useState<BillingSetup>({
    model: "Hourly",
    defaultRate: "150",
    invoiceTerm: "Net 30",
  });

  const step = progress.currentStep;

  // Auto-open for new firms — once per browser session only
  useEffect(() => {
    const SESSION_KEY = "ccore_onboarding_shown_this_session";
    if (isNewFirm() && sessionStorage.getItem(SESSION_KEY) !== "true") {
      sessionStorage.setItem(SESSION_KEY, "true");
      const t = setTimeout(() => setIsOpen(true), 600);
      return () => clearTimeout(t);
    }
  }, []);

  // Register global reopen function
  useEffect(() => {
    (
      window as Window & { __reopenOnboarding?: (stepIndex?: number) => void }
    ).__reopenOnboarding = (stepIndex?: number) => {
      if (stepIndex !== undefined) {
        setProgress((prev) => {
          const next = { ...prev, currentStep: stepIndex };
          saveProgress(next);
          return next;
        });
      }
      setDismissed(false);
      setIsOpen(true);
    };
    return () => {
      (
        window as Window & { __reopenOnboarding?: (stepIndex?: number) => void }
      ).__reopenOnboarding = undefined;
    };
  }, []);

  const pct = useMemo(() => {
    const done = progress.completedSteps.length;
    return Math.round((done / STEPS.length) * 100);
  }, [progress.completedSteps]);

  const persistProgress = useCallback((next: Partial<OnboardingProgress>) => {
    setProgress((prev) => {
      const merged = { ...prev, ...next };
      saveProgress(merged);
      return merged;
    });
  }, []);

  function goToStep(i: number) {
    persistProgress({ currentStep: i });
  }

  function markCompleted(i: number) {
    persistProgress({
      completedSteps: Array.from(new Set([...progress.completedSteps, i])),
      skippedSteps: progress.skippedSteps.filter((x) => x !== i),
    });
  }

  function next() {
    markCompleted(step);
    const nextStep = step + 1;
    if (nextStep >= STEPS.length) {
      handleFinish();
    } else {
      persistProgress({
        currentStep: nextStep,
        completedSteps: Array.from(new Set([...progress.completedSteps, step])),
      });
    }
  }

  function skip() {
    persistProgress({
      skippedSteps: Array.from(new Set([...progress.skippedSteps, step])),
      currentStep: step + 1 < STEPS.length ? step + 1 : step,
    });
  }

  function back() {
    if (step > 0) persistProgress({ currentStep: step - 1 });
  }

  function handleFinish() {
    // Save firm profile
    localStorage.setItem(
      ONBOARDING_KEYS.firmProfile,
      JSON.stringify({
        firmName,
        industry,
        firmSize,
        contactName,
        contactEmail,
      }),
    );
    localStorage.setItem(ONBOARDING_KEYS.teamMembers, JSON.stringify(members));

    // Create the project if filled in
    if (project.name) {
      addProject({
        id: `proj-onboard-${Date.now()}`,
        name: project.name,
        clientName: project.client || "Unknown Client",
        status: "active",
        contractType: mapContractType(project.contractType),
        budget: Number(project.budget) || 0,
        spent: 0,
        startDate: project.startDate || new Date().toISOString().split("T")[0],
        endDate: project.endDate || "",
        managerId: "user-1",
        firmId: "firm-1",
        description: "",
        contractHours: 0,
        isArchived: false,
      });
    }

    // Mark complete
    localStorage.setItem(ONBOARDING_KEYS.complete, "true");
    localStorage.removeItem(ONBOARDING_KEYS.progress);

    toast.success("Welcome to C-CORE OS! Your firm is all set up. 🎉", {
      duration: 4000,
    });
    setIsOpen(false);
  }

  function handleClose() {
    setDismissed(true);
    setIsOpen(false);
  }

  if (!isOpen) {
    if (!dismissed && isNewFirm()) return null;
    return null;
  }

  const isLastStep = step === STEPS.length - 1;
  const StepIcon = STEPS[step]?.icon ?? Sparkles;

  return (
    <>
      {/* Keyframe styles — Cara ghost animations + existing animations */}
      <style>{`
        @keyframes onboard-in {
          from { opacity: 0; transform: translateY(18px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes logo-drop {
          0% { opacity: 0; transform: translateY(-24px) scale(0.8); }
          60% { transform: translateY(4px) scale(1.05); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes slide-in-left {
          from { opacity: 0; transform: translateX(-16px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes confetti-fall {
          0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(120vh) rotate(720deg); opacity: 0; }
        }
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        /* Cara's breathing pulse — the orb scales very subtly, like breathing */
        @keyframes cara-orb-breathe {
          0%, 100% { transform: scale(1); filter: brightness(1); }
          50% { transform: scale(1.04); filter: brightness(1.08); }
        }
        /* The outer aura ring slowly expands and contracts */
        @keyframes cara-aura-pulse {
          0%, 100% { transform: scale(1); opacity: 0.7; }
          50% { transform: scale(1.12); opacity: 1; }
        }
        /* Middle glow ring — offset from main pulse */
        @keyframes cara-glow-ring {
          0%, 100% { transform: scale(1); opacity: 0.6; }
          50% { transform: scale(1.08); opacity: 0.9; }
        }
        /* Shimmer sweep across the orb surface */
        @keyframes cara-shimmer-sweep {
          0%, 100% { opacity: 0.15; transform: translateX(-10%) rotate(-15deg); }
          50% { opacity: 0.35; transform: translateX(10%) rotate(-15deg); }
        }
        /* Gentle floating animation for the orb */
        @keyframes cara-float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        .animate-cara-float { animation: cara-float 5s ease-in-out infinite; }
        .animate-onboard-in { animation: onboard-in 0.4s cubic-bezier(0.34,1.56,0.64,1) both; }
        .animate-logo-drop { animation: logo-drop 0.6s cubic-bezier(0.34,1.56,0.64,1) both; }
        .animate-slide-in-left { animation: slide-in-left 0.35s cubic-bezier(0.34,1.56,0.64,1) both; }
        .animate-confetti-fall { animation: confetti-fall linear both; }
        .animate-fade-in { animation: fade-in 0.4s ease both; }
      `}</style>

      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
        style={{
          background: "oklch(0.08 0.04 240 / 0.97)",
          backdropFilter: "blur(8px)",
        }}
      >
        <dialog
          open
          className="w-full max-w-4xl mx-auto bg-transparent border-none p-0"
          aria-label="Firm Onboarding"
        >
          {/* Card */}
          <div
            className="relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl overflow-hidden"
            style={{
              background: "oklch(1 0 0 / 0.06)",
              backdropFilter: "blur(24px)",
              border: "1px solid oklch(1 0 0 / 0.12)",
              boxShadow:
                "0 32px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08)",
            }}
          >
            {/* Top bar */}
            <div className="flex items-center justify-between px-6 pt-5 pb-4 shrink-0">
              <div className="flex items-center gap-4">
                <ProgressArc percent={pct} />
                <div>
                  <div className="flex items-center gap-2">
                    <StepIcon size={16} className="text-emerald-400" />
                    <span className="text-sm font-bold font-display text-white">
                      {STEPS[step]?.title}
                    </span>
                    <span className="text-xs text-white/40 font-mono">
                      ({STEPS[step]?.time})
                    </span>
                  </div>
                  <p className="text-xs text-white/40 mt-0.5">
                    Step {step + 1} of {STEPS.length} · {pct}% complete
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="/how-it-works"
                  target="_blank"
                  rel="noopener noreferrer"
                  data-ocid="onboarding.how_it_works_header_link"
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs text-white/50 hover:text-white/90 transition-colors px-3 py-1.5 rounded-lg hover:bg-white/8 border border-white/10 hover:border-white/20"
                  title="Learn how C-CORE OS works"
                >
                  <Info size={12} />
                  How It Works
                  <ExternalLink size={11} />
                </a>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close — save progress"
                  data-ocid="onboarding.close_button"
                  className="flex items-center justify-center w-8 h-8 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-all"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Body: sidebar + content */}
            <div className="flex flex-1 min-h-0 px-6 pb-0 gap-6">
              {/* Sidebar timeline — hidden on small screens */}
              <div className="hidden lg:flex shrink-0 py-2">
                <StepTimeline
                  current={step}
                  completed={progress.completedSteps}
                  skipped={progress.skippedSteps}
                  onJump={goToStep}
                />
              </div>

              {/* Divider */}
              <div className="hidden lg:block w-px bg-white/8 self-stretch" />

              {/* Step content */}
              <div className="flex-1 overflow-y-auto min-h-0 py-2 pr-1">
                <div key={step}>
                  {step === 0 && (
                    <Step0Welcome
                      firmName={firmName}
                      setFirmName={setFirmName}
                      industry={industry}
                      setIndustry={setIndustry}
                      firmSize={firmSize}
                      setFirmSize={setFirmSize}
                      contactName={contactName}
                      setContactName={setContactName}
                      contactEmail={contactEmail}
                      setContactEmail={setContactEmail}
                    />
                  )}
                  {step === 1 && (
                    <Step1Team members={members} setMembers={setMembers} />
                  )}
                  {step === 2 && (
                    <Step2Teams
                      members={members}
                      teams={teams}
                      setTeams={setTeams}
                    />
                  )}
                  {step === 3 && (
                    <Step3Project project={project} setProject={setProject} />
                  )}
                  {step === 4 && (
                    <Step4TimeTracking
                      activeCats={activeCats}
                      setActiveCats={setActiveCats}
                      customCats={customTimeCats}
                      setCustomCats={setCustomTimeCats}
                    />
                  )}
                  {step === 5 && (
                    <Step5Expenses
                      activeCats={expenseCats}
                      setActiveCats={setExpenseCats}
                      approvalFlow={expenseApproval}
                      setApprovalFlow={setExpenseApproval}
                      customCats={customExpenseCats}
                      setCustomCats={setCustomExpenseCats}
                    />
                  )}
                  {step === 6 && (
                    <Step6Resources
                      members={members}
                      allocations={allocations}
                      setAllocations={setAllocations}
                      project={project}
                    />
                  )}
                  {step === 7 && <Step7PTO pto={pto} setPto={setPto} />}
                  {step === 8 && (
                    <Step8Billing billing={billing} setBilling={setBilling} />
                  )}
                  {step === 9 && (
                    <Step9Done
                      firmName={firmName}
                      industry={industry}
                      members={members}
                      teams={teams}
                      project={project}
                      activeCats={activeCats}
                      expenseCats={expenseCats}
                      pto={pto}
                      billing={billing}
                      skipped={progress.skippedSteps}
                      onJumpTo={goToStep}
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Bottom navigation */}
            <div className="flex items-center justify-between px-6 py-4 shrink-0 border-t border-white/8 mt-2">
              <button
                type="button"
                onClick={back}
                disabled={step === 0}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-white/50 hover:text-white text-sm font-medium transition-all disabled:opacity-0 disabled:pointer-events-none"
                data-ocid="onboarding.back_button"
              >
                <ChevronLeft size={15} /> Back
              </button>

              <div className="flex items-center gap-3">
                {!isLastStep && (
                  <button
                    type="button"
                    onClick={skip}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-white/40 hover:text-white/70 text-sm font-medium transition-all"
                    data-ocid="onboarding.skip_button"
                  >
                    Skip this step <SkipForward size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={isLastStep ? handleFinish : next}
                  data-ocid={
                    isLastStep
                      ? "onboarding.finish_button"
                      : "onboarding.next_button"
                  }
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-white text-sm font-bold transition-all hover:brightness-110 active:scale-[0.97]"
                  style={{
                    background:
                      "linear-gradient(135deg, oklch(0.55 0.18 155), oklch(0.48 0.16 155))",
                    boxShadow:
                      "0 4px 20px rgba(16,185,129,0.4), 0 1px 0 rgba(255,255,255,0.1) inset",
                  }}
                >
                  {isLastStep ? (
                    <>
                      Take Me to My Dashboard <ArrowRight size={15} />
                    </>
                  ) : (
                    <>
                      Continue <ChevronRight size={15} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </dialog>
      </div>
    </>
  );
}

// ── SetupBanner — slim persistent banner when onboarding is dismissed but not complete ──

export function SetupBanner() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const stepsLeft = useMemo(() => {
    if (!isNewFirm()) return 0;
    try {
      const p = loadProgress();
      return STEPS.length - p.completedSteps.length;
    } catch {
      return STEPS.length;
    }
  }, []);

  useEffect(() => {
    const sessionDismissed =
      sessionStorage.getItem("ccore_banner_dismissed") === "true";
    setDismissed(sessionDismissed);
    setVisible(isNewFirm() && !sessionDismissed);
  }, []);

  function handleDismiss() {
    sessionStorage.setItem("ccore_banner_dismissed", "true");
    setDismissed(true);
    setVisible(false);
  }

  function handleContinue() {
    (
      window as Window & { __reopenOnboarding?: () => void }
    ).__reopenOnboarding?.();
  }

  if (!visible || dismissed || stepsLeft === 0) return null;

  return (
    <div
      className="shrink-0 flex items-center justify-between px-4 gap-3 border-b bg-emerald-500/12 border-emerald-400/25"
      style={{ height: "36px" }}
      data-ocid="onboarding.setup_banner"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles size={12} className="text-emerald-400 shrink-0" />
        <span className="text-xs text-white/80 font-medium truncate">
          🚀 Complete your firm setup · {stepsLeft} step
          {stepsLeft !== 1 ? "s" : ""} remaining
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleContinue}
          data-ocid="onboarding.continue_button"
          className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors flex items-center gap-1"
        >
          Continue <ArrowRight size={10} />
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="text-white/30 hover:text-white/60 transition-colors p-0.5"
          aria-label="Dismiss banner"
        >
          <X size={11} />
        </button>
      </div>
    </div>
  );
}

export default OnboardingFlow;
