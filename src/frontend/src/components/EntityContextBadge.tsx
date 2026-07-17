import { cn } from "@/lib/utils";

// ── Avatar color palette ────────────────────────────────────────────────────

const AVATAR_COLORS = [
  "bg-primary/20 text-primary",
  "bg-accent/20 text-accent",
  "bg-success/20 text-success",
  "bg-warning/20 text-warning",
  "bg-destructive/20 text-destructive",
];

function colorForName(name: string) {
  const idx =
    (name.charCodeAt(0) + (name.charCodeAt(1) || 0)) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}

function toInitials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// ── Component ────────────────────────────────────────────────────────────────

export interface EntityContextBadgeProps {
  /** Primary display name */
  name: string;
  /** Secondary label — role, title, department, etc. */
  role?: string;
  /** Optional tertiary line */
  subtitle?: string;
  /** Override initials (defaults to first two initials of name) */
  avatarInitials?: string;
  /** Optional status pill text */
  status?: string;
  /**
   * sm  — compact inline badge (fits inside a table cell or form header)
   * md  — modal-header size (default)
   * lg  — full page-context banner
   */
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * EntityContextBadge
 *
 * Shows "who is the admin acting on behalf of" in a visually prominent
 * badge. Use it at the top of every modal, drawer, or sub-panel that
 * acts on a specific person so admins always know whose record they're editing.
 */
export function EntityContextBadge({
  name,
  role,
  subtitle,
  avatarInitials,
  status,
  size = "md",
  className,
}: EntityContextBadgeProps) {
  const initials = avatarInitials ?? toInitials(name);
  const avatarColor = colorForName(name);

  // Size-specific classes
  const wrapCls = {
    sm: "flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200",
    md: "flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-blue-50 border border-blue-200",
    lg: "flex items-center gap-4 px-4 py-3 rounded-xl bg-blue-50 border border-blue-200",
  }[size];

  const avatarSzCls = {
    sm: "size-7 text-xs",
    md: "size-9 text-sm",
    lg: "size-11 text-base",
  }[size];

  const nameCls = {
    sm: "text-sm font-semibold text-blue-900",
    md: "text-base font-bold text-blue-900",
    lg: "text-lg font-bold text-blue-900",
  }[size];

  const roleCls = {
    sm: "text-xs text-blue-600",
    md: "text-sm text-blue-600",
    lg: "text-sm text-blue-700",
  }[size];

  return (
    <div className={cn(wrapCls, className)} data-ocid="entity-context-badge">
      {/* Avatar */}
      <div
        className={cn(
          "rounded-full flex items-center justify-center font-bold shrink-0 ring-2 ring-white",
          avatarSzCls,
          avatarColor,
        )}
        aria-hidden="true"
      >
        {initials}
      </div>

      {/* Text block */}
      <div className="min-w-0 flex-1">
        <p className={cn(nameCls, "truncate leading-tight")}>{name}</p>
        {role && (
          <p className={cn(roleCls, "truncate leading-tight")}>{role}</p>
        )}
        {subtitle && (
          <p className="text-xs text-blue-500 truncate leading-tight mt-0.5">
            {subtitle}
          </p>
        )}
      </div>

      {/* Status pill */}
      {status && (
        <span className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200 whitespace-nowrap">
          {status}
        </span>
      )}
    </div>
  );
}

export default EntityContextBadge;
