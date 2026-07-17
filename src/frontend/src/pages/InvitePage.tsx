import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type PendingInvite, inviteService } from "@/contexts/TeamContext";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

// ─── Types ────────────────────────────────────────────────────────────────────

interface InviteSearch {
  token?: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrator",
  project_manager: "Project Manager",
  staff: "Team Member",
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function InvitePage() {
  const search = useSearch({ strict: false }) as InviteSearch;
  const token = search.token ?? "";
  const navigate = useNavigate();

  // ── Invite lookup state ──────────────────────────────────────────────────
  const [invite, setInvite] = useState<PendingInvite | null>(null);
  const [lookupDone, setLookupDone] = useState(false);
  const [invalidReason, setInvalidReason] = useState<string>("");

  // On mount: look up invite by token via inviteService (backend getInviteByToken)
  useEffect(() => {
    if (!token) {
      setInvalidReason("No invite token provided.");
      setLookupDone(true);
      return;
    }
    // Simulate async backend call with a brief loading pulse
    const timer = setTimeout(() => {
      const found = inviteService.getInviteByToken(token);
      if (!found) {
        setInvalidReason("This invite link is invalid or has been cancelled.");
      } else if (found.status === "Accepted") {
        setInvalidReason("This invite has already been accepted.");
      } else if (
        found.status === "Expired" ||
        new Date(found.expiresAt).getTime() < Date.now()
      ) {
        setInvalidReason(
          "This invite link has expired. Invite links are valid for 72 hours.",
        );
      } else {
        setInvite(found);
      }
      setLookupDone(true);
    }, 400);
    return () => clearTimeout(timer);
  }, [token]);

  // ── Form state ──────────────────────────────────────────────────────────
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: invite?.email ?? "",
    password: "",
    confirmPassword: "",
  });
  const [showPw, setShowPw] = useState(false);
  const [showCpw, setShowCpw] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Keep email in sync when invite loads
  useEffect(() => {
    if (invite?.email) {
      setForm((f) => ({ ...f, email: invite.email }));
    }
  }, [invite?.email]);

  // ── Validation ──────────────────────────────────────────────────────────

  function validate() {
    const errs: Record<string, string> = {};
    if (!form.firstName.trim()) errs.firstName = "First name is required.";
    if (!form.lastName.trim()) errs.lastName = "Last name is required.";
    if (!form.email.trim()) errs.email = "Email is required.";
    if (form.password.length < 8)
      errs.password = "Password must be at least 8 characters.";
    if (form.password !== form.confirmPassword)
      errs.confirmPassword = "Passwords do not match.";
    return errs;
  }

  // ── Submit ──────────────────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setSubmitting(true);

    // Simulate async backend acceptInvite call
    await new Promise((r) => setTimeout(r, 800));

    const result = inviteService.acceptInvite(
      token,
      form.firstName.trim(),
      form.lastName.trim(),
    );

    setSubmitting(false);

    if ("err" in result) {
      toast.error(result.err);
      // Re-check token validity in case it expired during form fill
      const recheck = inviteService.getInviteByToken(token);
      if (!recheck || recheck.status !== "Pending") {
        setInvite(null);
        setInvalidReason(result.err);
      }
      return;
    }

    setSubmitted(true);
    // Redirect after success celebration
    setTimeout(() => {
      navigate({ to: "/" });
    }, 2200);
  }

  // ─── Loading State ──────────────────────────────────────────────────────

  if (!lookupDone) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-sm">Validating invite link…</p>
        </div>
      </div>
    );
  }

  // ─── Invalid / Expired State ────────────────────────────────────────────

  if (!invite) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          {/* Logo */}
          <div className="flex items-center gap-2.5 justify-center mb-10">
            <div className="size-9 rounded-lg bg-primary flex items-center justify-center">
              <Building2 className="size-5 text-primary-foreground" />
            </div>
            <span className="text-xl font-display font-bold text-foreground tracking-tight">
              C-CORE OS
            </span>
          </div>

          <div className="bg-card border border-border rounded-xl p-8 text-center shadow-lg">
            <div className="size-14 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="size-7 text-destructive" />
            </div>
            <h1 className="text-xl font-display font-semibold text-foreground mb-2">
              Invite Link Invalid or Expired
            </h1>
            <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
              {invalidReason ||
                "This invite link is no longer valid. Invite links expire after 72 hours for security reasons."}
            </p>
            <div className="bg-muted/40 rounded-lg p-4 text-left space-y-1.5 mb-6">
              <p className="text-xs font-semibold text-foreground uppercase tracking-wide">
                What to do next
              </p>
              <p className="text-xs text-muted-foreground">
                • Ask your administrator to resend the invite from C-CORE OS
              </p>
              <p className="text-xs text-muted-foreground">
                • Make sure you're using the most recent email link
              </p>
              <p className="text-xs text-muted-foreground">
                • If you have an existing account, sign in at the login page
              </p>
            </div>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => navigate({ to: "/" })}
              data-ocid="btn-back-to-login"
            >
              Back to Login
            </Button>
          </div>

          <p className="text-xs text-center text-muted-foreground mt-6">
            Need help?{" "}
            <a
              href="https://caffeine.ai"
              target="_blank"
              rel="noreferrer"
              className="text-accent hover:underline"
            >
              Contact Support
            </a>
          </p>
        </div>
      </div>
    );
  }

  // ─── Success State ──────────────────────────────────────────────────────

  if (submitted) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md text-center">
          <div className="bg-card border border-border rounded-xl p-10 shadow-lg">
            <div className="size-16 rounded-full bg-success/15 flex items-center justify-center mx-auto mb-5">
              <BadgeCheck className="size-8 text-success" />
            </div>
            <h1 className="text-2xl font-display font-bold text-foreground mb-2">
              Welcome to C-CORE OS!
            </h1>
            <p className="text-sm text-muted-foreground mb-1">
              Account created successfully,{" "}
              <span className="font-semibold text-foreground">
                {form.firstName}
              </span>
              .
            </p>
            <p className="text-xs text-muted-foreground">
              Redirecting to login…
            </p>
            <div className="mt-6 h-1 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-accent rounded-full animate-[progress_2.2s_linear_forwards]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── Invite Form ────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Brand */}
        <div className="flex items-center gap-2.5 justify-center mb-3">
          <div className="size-9 rounded-lg bg-primary flex items-center justify-center">
            <Building2 className="size-5 text-primary-foreground" />
          </div>
          <span className="text-xl font-display font-bold text-foreground tracking-tight">
            C-CORE OS
          </span>
        </div>

        {/* Invite context banner */}
        <div className="bg-accent/10 border border-accent/25 rounded-lg px-4 py-3 mb-6 flex items-start gap-3">
          <div className="size-8 rounded-full bg-accent/20 flex items-center justify-center shrink-0 mt-0.5">
            <Mail className="size-4 text-accent" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">
              You've been invited by{" "}
              <span className="font-semibold text-foreground">
                {invite.invitedBy}
              </span>{" "}
              to join as
            </p>
            <p className="text-sm font-semibold text-foreground mt-0.5">
              {ROLE_LABELS[invite.role] ?? invite.role} at C-CORE OS
            </p>
          </div>
        </div>

        {/* Card */}
        <div
          className="bg-card border border-border rounded-xl shadow-lg overflow-hidden"
          data-ocid="invite-form-card"
        >
          <div className="px-7 pt-7 pb-2">
            <h1 className="text-xl font-display font-semibold text-foreground">
              Create your account
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Set up your profile to get started with C-CORE OS.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="px-7 pb-7 pt-4 space-y-4">
            {/* Name row */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="invite-first-name">First Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <Input
                    id="invite-first-name"
                    autoFocus
                    placeholder="First"
                    value={form.firstName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, firstName: e.target.value }))
                    }
                    className="pl-9"
                    data-ocid="input-invite-first-name"
                  />
                </div>
                {errors.firstName && (
                  <p className="text-xs text-destructive">{errors.firstName}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-last-name">Last Name</Label>
                <Input
                  id="invite-last-name"
                  placeholder="Last"
                  value={form.lastName}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, lastName: e.target.value }))
                  }
                  data-ocid="input-invite-last-name"
                />
                {errors.lastName && (
                  <p className="text-xs text-destructive">{errors.lastName}</p>
                )}
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, email: e.target.value }))
                  }
                  className="pl-9"
                  data-ocid="input-invite-email"
                />
              </div>
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email}</p>
              )}
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <Label htmlFor="invite-password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  id="invite-password"
                  type={showPw ? "text" : "password"}
                  placeholder="Min. 8 characters"
                  value={form.password}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, password: e.target.value }))
                  }
                  className="pl-9 pr-10"
                  data-ocid="input-invite-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password}</p>
              )}
            </div>

            {/* Confirm Password */}
            <div className="space-y-1.5">
              <Label htmlFor="invite-confirm-password">Confirm Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  id="invite-confirm-password"
                  type={showCpw ? "text" : "password"}
                  placeholder="Re-enter password"
                  value={form.confirmPassword}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, confirmPassword: e.target.value }))
                  }
                  className="pl-9 pr-10"
                  data-ocid="input-invite-confirm-password"
                />
                <button
                  type="button"
                  onClick={() => setShowCpw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={showCpw ? "Hide password" : "Show password"}
                >
                  {showCpw ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="text-xs text-destructive">
                  {errors.confirmPassword}
                </p>
              )}
            </div>

            {/* Invite expiry notice */}
            <p className="text-xs text-muted-foreground">
              This invite expires on{" "}
              <span className="font-medium text-foreground">
                {new Date(invite.expiresAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              .
            </p>

            <Button
              type="submit"
              className="w-full mt-2"
              disabled={submitting}
              data-ocid="btn-invite-submit"
            >
              {submitting ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="animate-spin size-4" />
                  Creating account…
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  Create Account
                  <ArrowRight className="size-4" />
                </span>
              )}
            </Button>
          </form>
        </div>

        <p className="text-xs text-center text-muted-foreground mt-6">
          Already have an account?{" "}
          <button
            type="button"
            className="text-accent hover:underline"
            onClick={() => navigate({ to: "/" })}
          >
            Sign in instead
          </button>
        </p>
      </div>
    </div>
  );
}
