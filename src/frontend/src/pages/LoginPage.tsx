import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type UserRole, useAuth } from "@/contexts/AuthContext";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  CheckCircle2,
  DollarSign,
  KeyRound,
  Shield,
  Sparkles,
  User,
  Users,
  Zap,
} from "lucide-react";
import { useState } from "react";

interface RoleCard {
  role: UserRole;
  label: string;
  name: string;
  title: string;
  initials: string;
  icon: React.ReactNode;
  badge: string;
  description: string;
  color: string;
  bg: string;
  border: string;
}

const DEMO_ROLES: RoleCard[] = [
  {
    role: "principal",
    label: "Principal / Owner",
    name: "Jordan Ellis",
    title: "Principal & Owner",
    initials: "JE",
    icon: <Briefcase className="size-3.5" />,
    badge: "Principal",
    description: "Firm-wide KPIs, financials & strategic scenarios",
    color: "oklch(0.58 0.22 280)",
    bg: "oklch(0.58 0.22 280 / 0.10)",
    border: "oklch(0.58 0.22 280 / 0.35)",
  },
  {
    role: "project_manager",
    label: "Project Manager",
    name: "Marcus Chen",
    title: "Project Manager",
    initials: "MC",
    icon: <BarChart3 className="size-3.5" />,
    badge: "PM",
    description: "Team approvals, budgets & project health",
    color: "oklch(0.52 0.20 240)",
    bg: "oklch(0.52 0.20 240 / 0.10)",
    border: "oklch(0.52 0.20 240 / 0.35)",
  },
  {
    role: "staff",
    label: "Staff / Team Member",
    name: "Sofia Alvarez",
    title: "Senior Architect",
    initials: "SA",
    icon: <User className="size-3.5" />,
    badge: "Staff",
    description: "Log hours, expenses, PTO & schedule",
    color: "oklch(0.52 0.18 162)",
    bg: "oklch(0.52 0.18 162 / 0.10)",
    border: "oklch(0.52 0.18 162 / 0.35)",
  },
  {
    role: "finance",
    label: "Finance",
    name: "Rachel Torres",
    title: "Finance Director",
    initials: "RT",
    icon: <DollarSign className="size-3.5" />,
    badge: "Finance",
    description: "Revenue, WIP, invoicing & cost analysis",
    color: "oklch(0.58 0.20 55)",
    bg: "oklch(0.58 0.20 55 / 0.10)",
    border: "oklch(0.58 0.20 55 / 0.35)",
  },
  {
    role: "admin",
    label: "System Administrator",
    name: "Alexandra Reid",
    title: "System Administrator",
    initials: "AR",
    icon: <Shield className="size-3.5" />,
    badge: "Admin",
    description: "Full access — users, modules & settings",
    color: "oklch(0.50 0.12 240)",
    bg: "oklch(0.50 0.12 240 / 0.10)",
    border: "oklch(0.50 0.12 240 / 0.30)",
  },
  {
    role: "hr",
    label: "HR Manager",
    name: "Devon Park",
    title: "HR Manager",
    initials: "DP",
    icon: <BookOpen className="size-3.5" />,
    badge: "HR",
    description: "People data, PTO approvals & org chart",
    color: "oklch(0.58 0.22 340)",
    bg: "oklch(0.58 0.22 340 / 0.10)",
    border: "oklch(0.58 0.22 340 / 0.35)",
  },
];

const FEATURES = [
  "RPO = 0 — zero data loss, ever",
  "RTO ≤ 5 min — always back online fast",
  "Six role-specific dashboards",
  "11 modules, fully integrated",
  "Cara AI — on-chain, always free",
];

export default function LoginPage() {
  const { loginAsDemo } = useAuth();
  const [selected, setSelected] = useState<UserRole | null>(null);

  const handleContinue = () => {
    if (selected) loginAsDemo(selected);
  };

  const selectedRole = DEMO_ROLES.find((r) => r.role === selected);

  return (
    <div
      className="min-h-screen flex"
      style={{
        background:
          "linear-gradient(150deg, oklch(0.97 0.006 240) 0%, oklch(0.95 0.010 235) 100%)",
      }}
    >
      {/* ── Left panel — branding ──────────────────────────────────────────── */}
      <div
        className="hidden lg:flex flex-col justify-between w-[440px] shrink-0 p-12 relative overflow-hidden"
        style={{
          background:
            "linear-gradient(160deg, oklch(0.14 0.08 265) 0%, oklch(0.18 0.12 250) 55%, oklch(0.15 0.09 240) 100%)",
        }}
      >
        {/* Grid texture */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(oklch(0.9 0.01 240 / 0.04) 1px, transparent 1px), linear-gradient(90deg, oklch(0.9 0.01 240 / 0.04) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        {/* Glow blobs */}
        <div
          className="absolute -top-20 -left-20 w-80 h-80 rounded-full blur-3xl pointer-events-none"
          style={{ background: "oklch(0.55 0.20 240 / 0.14)" }}
        />
        <div
          className="absolute bottom-10 right-0 w-64 h-64 rounded-full blur-3xl pointer-events-none"
          style={{ background: "oklch(0.52 0.18 200 / 0.12)" }}
        />

        {/* Content */}
        <div className="relative z-10">
          {/* Logo */}
          <div className="flex items-center gap-3 mb-12">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background:
                  "linear-gradient(135deg, oklch(0.55 0.20 240), oklch(0.52 0.18 200))",
              }}
            >
              <Zap size={18} className="text-white" />
            </div>
            <span
              className="text-xl font-bold tracking-tight"
              style={{ color: "oklch(0.97 0.005 240)" }}
            >
              C-CORE OS
            </span>
          </div>

          <h2
            className="text-3xl font-bold leading-snug mb-4"
            style={{
              color: "oklch(0.97 0.005 240)",
              fontFamily: "var(--font-display)",
            }}
          >
            Operations intelligence
            <br />
            <span
              style={{
                background:
                  "linear-gradient(90deg, oklch(0.72 0.20 200), oklch(0.74 0.18 240))",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              built for precision firms.
            </span>
          </h2>
          <p
            className="text-sm leading-relaxed mb-10"
            style={{ color: "oklch(0.65 0.05 240)" }}
          >
            One platform for time, billing, projects, resources, HR, and
            analytics — designed for consulting, pharma, biotech, and AEC firms
            that run on data.
          </p>

          {/* Feature bullets */}
          <div className="space-y-3">
            {FEATURES.map((pt) => (
              <div key={pt} className="flex items-center gap-2.5">
                <CheckCircle2
                  size={14}
                  className="shrink-0"
                  style={{ color: "oklch(0.68 0.20 162)" }}
                />
                <span
                  className="text-xs"
                  style={{ color: "oklch(0.72 0.04 240)" }}
                >
                  {pt}
                </span>
              </div>
            ))}
          </div>

          {/* Role badges preview */}
          <div
            className="mt-10 rounded-xl p-4"
            style={{
              background: "oklch(0.22 0.01 240 / 0.8)",
              border: "1px solid oklch(0.35 0.02 240)",
            }}
          >
            <p
              className="text-[10px] uppercase tracking-widest font-semibold mb-3"
              style={{ color: "oklch(0.5 0.04 240)" }}
            >
              6 role-specific experiences
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_ROLES.map((r) => (
                <span
                  key={r.role}
                  className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                  style={{
                    background: r.bg.replace("0.10", "0.20"),
                    color: r.color,
                    border: `1px solid ${r.border}`,
                  }}
                >
                  {r.badge}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <p className="text-xs" style={{ color: "oklch(0.45 0.03 240)" }}>
            © {new Date().getFullYear()} Data Driven Design Group, LLC
          </p>
        </div>
      </div>

      {/* ── Right panel — login / demo ─────────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 overflow-y-auto">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-8">
            <div
              className="inline-flex items-center justify-center w-12 h-12 rounded-xl mb-4"
              style={{
                background:
                  "linear-gradient(135deg, oklch(0.55 0.20 240), oklch(0.52 0.18 200))",
              }}
            >
              <Zap size={22} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              C-CORE OS
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Professional Services Platform
            </p>
          </div>

          {/* ── Main card ─────────────────────────────────────────────────── */}
          <div
            className="rounded-2xl shadow-lg overflow-hidden"
            style={{
              background: "oklch(1 0 0)",
              border: "1px solid oklch(0.88 0.008 240)",
            }}
          >
            {/* Internet Identity section */}
            <div className="px-8 pt-8 pb-6">
              <h2 className="text-xl font-bold text-foreground mb-1">
                Sign in
              </h2>
              <p className="text-sm text-muted-foreground mb-5">
                Secure, passwordless login via Internet Identity — no password
                required.
              </p>
              <Button
                className="w-full"
                size="lg"
                variant="default"
                data-ocid="login.ii_login_button"
              >
                <KeyRound className="size-4 mr-2" />
                Sign in with Internet Identity
              </Button>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3 px-8 py-1">
              <div className="flex-1 h-px bg-border" />
              <span className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider">
                or explore a demo
              </span>
              <div className="flex-1 h-px bg-border" />
            </div>

            {/* ── Demo Access ────────────────────────────────────────────── */}
            <div
              className="mx-6 my-5 rounded-xl p-5"
              style={{
                background: "oklch(0.97 0.006 162 / 0.5)",
                border: "1px solid oklch(0.82 0.08 162 / 0.4)",
              }}
              data-ocid="login.demo_section"
            >
              {/* Header */}
              <div className="flex items-start gap-3 mb-3">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                  style={{ background: "oklch(0.52 0.18 162 / 0.15)" }}
                >
                  <Users size={15} style={{ color: "oklch(0.45 0.18 162)" }} />
                </div>
                <div className="min-w-0">
                  <p
                    className="text-sm font-semibold leading-tight"
                    style={{ color: "oklch(0.25 0.02 240)" }}
                  >
                    Explore without signing up
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                    Pick any role to tour C-CORE OS with real sample data from{" "}
                    <strong className="font-medium text-foreground">
                      Meridian AE
                    </strong>
                    . Each role reveals a different view.
                  </p>
                </div>
                <Badge
                  variant="secondary"
                  className="text-[10px] shrink-0 ml-auto"
                  style={{
                    background: "oklch(0.52 0.18 162 / 0.12)",
                    color: "oklch(0.40 0.15 162)",
                    border: "1px solid oklch(0.52 0.18 162 / 0.25)",
                  }}
                >
                  No login
                </Badge>
              </div>

              {/* 2×3 role grid */}
              <div className="grid grid-cols-2 gap-2.5 mb-4">
                {DEMO_ROLES.map((r, i) => {
                  const isSelected = selected === r.role;
                  return (
                    <button
                      type="button"
                      key={r.role}
                      onClick={() => setSelected(r.role)}
                      data-ocid={`login.demo_role.${i + 1}`}
                      aria-label={`Try as ${r.label} — ${r.name}`}
                      aria-pressed={isSelected}
                      className="relative flex flex-col gap-2 p-3.5 rounded-xl text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      style={{
                        background: isSelected ? r.bg : "oklch(1 0 0 / 0.75)",
                        border: `1.5px solid ${isSelected ? r.border : "oklch(0.88 0.008 240)"}`,
                        boxShadow: isSelected
                          ? `0 0 0 2px ${r.border}`
                          : "none",
                        transform: isSelected ? "scale(1.01)" : undefined,
                      }}
                    >
                      {/* Avatar + badge row */}
                      <div className="flex items-center justify-between gap-1">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                          style={{ background: r.color }}
                        >
                          {r.initials}
                        </div>
                        <div
                          className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                          style={{
                            background: r.bg,
                            color: r.color,
                            border: `1px solid ${r.border}`,
                          }}
                        >
                          {r.badge}
                        </div>
                      </div>

                      {/* Name + title */}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate leading-tight">
                          {r.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground truncate mt-0.5 leading-snug">
                          {r.description}
                        </p>
                      </div>

                      {/* Selected checkmark */}
                      {isSelected && (
                        <div
                          className="absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center"
                          style={{ background: r.color }}
                          aria-hidden="true"
                        >
                          <span className="text-white text-[8px] font-bold">
                            ✓
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Continue button */}
              <Button
                className="w-full font-semibold"
                size="lg"
                disabled={!selected}
                onClick={handleContinue}
                data-ocid="login.demo_continue_button"
                style={
                  selected && selectedRole
                    ? {
                        background: selectedRole.color,
                        color: "white",
                        border: "none",
                      }
                    : undefined
                }
              >
                {selected && selectedRole ? (
                  <>
                    <ArrowRight className="size-4 mr-2" />
                    Enter as {selectedRole.badge} — {selectedRole.name}
                  </>
                ) : (
                  "Select a role above to continue"
                )}
              </Button>
            </div>
          </div>

          {/* Footer links */}
          <div className="mt-5 flex flex-col items-center gap-2">
            <p className="text-center text-xs text-muted-foreground">
              © {new Date().getFullYear()} C-CORE OS · Data Driven Design Group,
              LLC
              {" · "}
              <a
                href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(
                  typeof window !== "undefined" ? window.location.hostname : "",
                )}`}
                className="underline hover:text-foreground transition-colors"
                target="_blank"
                rel="noopener noreferrer"
              >
                caffeine.ai
              </a>
            </p>
            <a
              href="/how-it-works"
              target="_blank"
              rel="noopener noreferrer"
              data-ocid="login.how_it_works_link"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors group"
            >
              <Sparkles className="size-3 text-primary group-hover:text-primary" />
              See how C-CORE OS &amp; Cara AI work
              <ArrowRight className="size-3 group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
