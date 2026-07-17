import ProjectLink from "@/components/ProjectLink";
import {
  type AppNotification,
  type NotificationType,
  useNotifications,
} from "@/hooks/useNotifications";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Flag,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

// ── Type icon + color map ─────────────────────────────────────────────────────

function notifIcon(type: NotificationType) {
  const cls = "size-3.5 shrink-0 mt-0.5";
  switch (type) {
    case "resource_assigned":
      return <Users className={`${cls} text-accent`} />;
    case "budget_alert":
      return <AlertTriangle className={`${cls} text-amber-400`} />;
    case "pto_approved":
      return <CheckCircle2 className={`${cls} text-emerald-400`} />;
    case "pto_rejected":
      return <XCircle className={`${cls} text-destructive`} />;
    case "expense_approved":
      return <CheckCircle2 className={`${cls} text-emerald-400`} />;
    case "expense_rejected":
      return <AlertCircle className={`${cls} text-amber-400`} />;
    case "time_reminder":
      return <Clock className={`${cls} text-amber-400`} />;
    case "over_allocation":
      return <AlertTriangle className={`${cls} text-destructive`} />;
    case "milestone":
      return <Flag className={`${cls} text-accent`} />;
    default:
      return <Bell className={`${cls} text-muted-foreground`} />;
  }
}

function notifDotColor(type: NotificationType): string {
  switch (type) {
    case "budget_alert":
    case "time_reminder":
    case "expense_rejected":
      return "bg-amber-400";
    case "pto_rejected":
    case "over_allocation":
      return "bg-destructive";
    case "pto_approved":
    case "expense_approved":
      return "bg-emerald-400";
    default:
      return "bg-accent";
  }
}

// ── Time ago formatter ────────────────────────────────────────────────────────

function timeAgo(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 60) return diffMins <= 1 ? "just now" : `${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  return `${diffDays}d ago`;
}

// ── Map notification type → deep link route ───────────────────────────────────

function notifRoute(notif: AppNotification): string {
  switch (notif.type) {
    case "budget_alert":
    case "over_allocation":
      return "/resources";
    case "pto_approved":
    case "pto_rejected":
      return "/pto";
    case "expense_approved":
    case "expense_rejected":
      return "/expenses";
    case "time_reminder":
      return "/time-entry";
    case "resource_assigned":
      return notif.projectId ? "/projects" : "/resources";
    case "milestone":
      return notif.projectId ? "/projects" : "/dashboard";
    default:
      return "/dashboard";
  }
}

// ── Notification Item ─────────────────────────────────────────────────────────

function NotifItem({
  notif,
  onRead,
  onClose,
}: {
  notif: AppNotification;
  onRead: (id: string) => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();

  function handleClick() {
    onRead(notif.id);
    onClose();
    const route = notifRoute(notif);
    void navigate({ to: route as "/" });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`w-full text-left flex gap-2.5 px-4 py-3 hover:bg-muted/40 transition-colors ${
        !notif.read ? "bg-accent/5" : ""
      }`}
      data-ocid={`notif-item-${notif.id}`}
    >
      {/* Unread dot */}
      <span className="relative flex-shrink-0 mt-1">
        {!notif.read && (
          <span
            className={`absolute -left-1.5 top-1 size-1.5 rounded-full ${notifDotColor(notif.type)}`}
          />
        )}
        {notifIcon(notif.type)}
      </span>

      <div className="flex-1 min-w-0">
        <p
          className={`text-xs font-semibold leading-snug ${
            notif.read ? "text-muted-foreground" : "text-foreground"
          }`}
        >
          {notif.title}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-2">
          {" "}
          {notif.message}
        </p>
        {notif.projectId && notif.projectName && (
          <div
            className="mt-1"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <ProjectLink
              projectId={notif.projectId}
              projectName={notif.projectName}
              className="text-[10px]"
            />
          </div>
        )}
        <p className="text-[10px] text-muted-foreground mt-1">
          {timeAgo(notif.timestamp)}
        </p>
      </div>
    </button>
  );
}

// ── NotificationBell ──────────────────────────────────────────────────────────

export function NotificationBell() {
  const { notifications, unreadCount, markAllRead, markRead } =
    useNotifications();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      {/* Bell trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        data-ocid="btn-notification-bell"
        className="relative flex items-center justify-center size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex items-center justify-center min-w-[14px] h-[14px] rounded-full bg-destructive text-[9px] font-bold text-destructive-foreground px-0.5 leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="notif-panel"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
            className="absolute right-0 top-full mt-2 w-80 max-h-[440px] flex flex-col rounded-xl border border-border bg-card shadow-2xl z-50 overflow-hidden"
            aria-label="Notifications"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
              <div className="flex items-center gap-2">
                <Bell className="size-3.5 text-accent" />
                <span className="text-sm font-semibold text-foreground">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <span className="text-[10px] bg-accent/15 text-accent border border-accent/25 rounded-full px-1.5 py-0.5 font-semibold">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="text-[10px] text-accent hover:text-accent/80 transition-colors px-2 py-1 rounded hover:bg-accent/10"
                    data-ocid="btn-mark-all-read"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close notifications"
                  className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Notification list */}
            <div className="overflow-y-auto flex-1 divide-y divide-border/50">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Bell className="size-8 text-muted-foreground mb-3" />
                  <p className="text-sm font-medium text-foreground mb-1">
                    All caught up
                  </p>
                  <p className="text-xs text-muted-foreground">
                    No new notifications
                  </p>
                </div>
              ) : (
                notifications.map((notif) => (
                  <NotifItem
                    key={notif.id}
                    notif={notif}
                    onRead={markRead}
                    onClose={() => setOpen(false)}
                  />
                ))
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-border px-4 py-2.5 bg-muted/20">
              <p className="text-[10px] text-muted-foreground text-center">
                Showing last {notifications.length} notifications
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
