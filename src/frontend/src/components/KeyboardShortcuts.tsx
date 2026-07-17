import { Keyboard, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

// ── Types ──────────────────────────────────────────────────────────────────

interface ShortcutRow {
  label: string;
  keys: string[];
}

interface ShortcutGroup {
  name: string;
  shortcuts: ShortcutRow[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    name: "Navigation",
    shortcuts: [
      { label: "Global search", keys: ["⌘", "K"] },
      { label: "Quick actions menu", keys: ["Alt", "N"] },
    ],
  },
  {
    name: "Help",
    shortcuts: [{ label: "Keyboard shortcuts", keys: ["⌘", "⇧", "?"] }],
  },
  {
    name: "In-page",
    shortcuts: [
      { label: "Close modal / panel", keys: ["Esc"] },
      { label: "Confirm / submit", keys: ["↵"] },
      { label: "Navigate fields", keys: ["Tab"] },
      { label: "Navigate fields (back)", keys: ["⇧", "Tab"] },
    ],
  },
];

// ── Kbd key component ──────────────────────────────────────────────────────

function Key({ k }: { k: string }) {
  return (
    <kbd className="inline-flex items-center justify-center min-w-[1.6rem] h-6 px-1.5 rounded-md border border-border bg-muted text-[11px] font-semibold text-foreground shadow-sm font-mono">
      {k}
    </kbd>
  );
}

// ── Trigger button ─────────────────────────────────────────────────────────

export function KeyboardShortcutsButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Keyboard shortcuts (⌘⇧?)"
      title="Keyboard shortcuts (⌘⇧?)"
      data-ocid="btn-keyboard-shortcuts"
      className="flex items-center justify-center size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
    >
      <Keyboard className="size-3.5" />
    </button>
  );
}

// ── Modal ──────────────────────────────────────────────────────────────────

interface KeyboardShortcutsProps {
  open: boolean;
  onClose: () => void;
}

export function KeyboardShortcuts({ open, onClose }: KeyboardShortcutsProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="ks-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            key="ks-panel"
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed z-[201] top-[15%] left-1/2 -translate-x-1/2 w-full max-w-md mx-auto px-4 md:px-0"
            aria-label="Keyboard shortcuts"
          >
            <div className="rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center justify-center size-8 rounded-lg bg-accent/10 text-accent">
                    <Keyboard className="size-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold font-display text-foreground">
                      Keyboard Shortcuts
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Speed up your workflow
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close shortcuts panel"
                  className="flex items-center justify-center size-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Groups */}
              <div className="divide-y divide-border">
                {SHORTCUT_GROUPS.map((group) => (
                  <div key={group.name} className="px-5 py-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                      {group.name}
                    </p>
                    <div className="space-y-2.5">
                      {group.shortcuts.map((s) => (
                        <div
                          key={s.label}
                          className="flex items-center justify-between gap-4"
                        >
                          <span className="text-sm text-foreground">
                            {s.label}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {s.keys.map((k) => (
                              <Key key={k} k={k} />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-border bg-muted/30">
                <p className="text-[11px] text-muted-foreground text-center">
                  Press{" "}
                  <kbd className="inline-flex items-center px-1 rounded border border-border bg-muted font-mono text-[10px]">
                    Esc
                  </kbd>{" "}
                  to close
                </p>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
