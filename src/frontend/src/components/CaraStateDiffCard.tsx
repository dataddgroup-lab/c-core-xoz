/**
 * CaraStateDiffCard.tsx — Cinematic Before/After preview card for Cara commits.
 *
 * Phases 5 & 7: State Diff Engine + Cinematic Flow
 * Shows exactly what will change, with animated before/after columns,
 * impact summary, warnings, and a pulsing "Make It So" commit button.
 */

import { CheckCircle, Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

interface CaraStateDiffCardProps {
  title: string;
  before?: Record<string, string>;
  after: Record<string, string>;
  warnings?: string[];
  impactSummary?: string;
  onCommit: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export default function CaraStateDiffCard({
  title,
  before,
  after,
  warnings = [],
  impactSummary,
  onCommit,
  onCancel,
  isLoading = false,
}: CaraStateDiffCardProps) {
  const committed = false; // Parent controls success state via isLoading
  const isCreate = !before;

  // Keys that changed value (for update mode highlight)
  const changedKeys = before
    ? Object.keys(after).filter((k) => after[k] !== before[k])
    : [];

  const allAfterKeys = Object.keys(after).filter(
    (k) => after[k] && after[k] !== "\u2014",
  );

  function handleCommit() {
    if (committed || isLoading) return;
    onCommit();
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      className="rounded-2xl border overflow-hidden mt-2"
      style={{
        border: "1.5px solid rgba(16,185,129,0.28)",
        background: "rgba(240,253,244,0.99)",
        boxShadow: "0 4px 24px rgba(16,185,129,0.08)",
      }}
      data-ocid="cara-state-diff-card.card"
    >
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <motion.div
        className="px-4 py-2.5 flex items-center gap-2"
        style={{ borderBottom: "1px solid rgba(16,185,129,0.15)" }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
      >
        <motion.span
          className="text-[10px] font-bold uppercase tracking-widest"
          style={{ color: "oklch(0.42 0.18 162)" }}
          animate={{ opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 2.5, repeat: 3, ease: "easeInOut" }}
        >
          {isCreate
            ? "✦ What will be created"
            : "✦ Here's exactly what will change"}
        </motion.span>
        <span
          className="ml-auto text-[10px] px-2 py-0.5 rounded-full font-semibold"
          style={{
            background: "rgba(16,185,129,0.12)",
            color: "oklch(0.42 0.18 162)",
          }}
        >
          {title}
        </span>
      </motion.div>

      {/* ── Impact summary ──────────────────────────────────────────────────── */}
      {impactSummary && (
        <motion.div
          className="px-4 py-2 text-[11px] leading-snug font-semibold"
          style={{
            background: "rgba(16,185,129,0.06)",
            color: "#111827",
            borderBottom: "1px solid rgba(16,185,129,0.1)",
          }}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
          {impactSummary}
        </motion.div>
      )}

      {/* ── Diff content ────────────────────────────────────────────────────── */}
      <div className="px-4 py-3">
        {isCreate ? (
          // Create mode: single column with all fields
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {allAfterKeys.map((key, i) => (
                <motion.div
                  key={key}
                  className="flex flex-col gap-0.5"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.12 + i * 0.04, duration: 0.22 }}
                >
                  <span
                    className="text-[9px] font-bold uppercase tracking-wide"
                    style={{ color: "#9ca3af" }}
                  >
                    {key}
                  </span>
                  <span
                    className="text-[11px] font-semibold break-words"
                    style={{ color: "#111827" }}
                  >
                    {after[key]}
                  </span>
                </motion.div>
              ))}
            </div>
          </div>
        ) : (
          // Update mode: before / after for changed fields only
          <div className="space-y-2">
            {/* Column headers */}
            <div className="grid grid-cols-[100px_1fr_1fr] gap-x-2 items-center mb-1">
              <span
                className="text-[9px] font-bold uppercase tracking-wide"
                style={{ color: "#d1d5db" }}
              >
                Field
              </span>
              <span
                className="text-[9px] font-bold uppercase tracking-wide text-center px-1.5 py-0.5 rounded"
                style={{ background: "rgba(239,68,68,0.08)", color: "#dc2626" }}
              >
                Before
              </span>
              <span
                className="text-[9px] font-bold uppercase tracking-wide text-center px-1.5 py-0.5 rounded"
                style={{
                  background: "rgba(16,185,129,0.08)",
                  color: "oklch(0.42 0.18 162)",
                }}
              >
                After
              </span>
            </div>

            {changedKeys.map((key, i) => {
              const isChanged = changedKeys.includes(key);
              return (
                <motion.div
                  key={key}
                  className="grid grid-cols-[100px_1fr_1fr] gap-x-2 items-start"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.05, duration: 0.22 }}
                >
                  <span
                    className="text-[10px] font-semibold leading-snug mt-0.5"
                    style={{ color: "#6b7280" }}
                  >
                    {key}
                  </span>
                  {/* Before */}
                  <div
                    className="text-[11px] py-1 px-2 rounded leading-snug"
                    style={{
                      background: isChanged
                        ? "rgba(254,226,226,0.6)"
                        : "transparent",
                      color: "#9ca3af",
                      textDecoration: isChanged ? "line-through" : "none",
                    }}
                  >
                    {before?.[key] ?? "—"}
                  </div>
                  {/* After */}
                  <motion.div
                    className="text-[11px] font-semibold py-1 px-2 rounded leading-snug"
                    style={{
                      background: isChanged
                        ? "rgba(209,250,229,0.7)"
                        : "transparent",
                      color: "oklch(0.35 0.16 162)",
                    }}
                    animate={
                      isChanged
                        ? {
                            boxShadow: [
                              "0 0 0 rgba(16,185,129,0)",
                              "0 0 6px rgba(16,185,129,0.3)",
                              "0 0 0 rgba(16,185,129,0)",
                            ],
                          }
                        : {}
                    }
                    transition={{ duration: 1.2, delay: 0.4 + i * 0.1 }}
                  >
                    {after[key]}
                  </motion.div>
                </motion.div>
              );
            })}

            {/* Unchanged fields (dimmed) */}
            {allAfterKeys
              .filter((k) => !changedKeys.includes(k))
              .map((key, i) => (
                <motion.div
                  key={key}
                  className="grid grid-cols-[100px_1fr_1fr] gap-x-2 items-start opacity-50"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.5 }}
                  transition={{ delay: 0.25 + i * 0.04 }}
                >
                  <span
                    className="text-[10px] font-semibold leading-snug mt-0.5"
                    style={{ color: "#9ca3af" }}
                  >
                    {key}
                  </span>
                  <div
                    className="text-[11px] py-1 px-2 rounded leading-snug"
                    style={{ color: "#9ca3af" }}
                  >
                    {before?.[key] ?? "—"}
                  </div>
                  <div
                    className="text-[11px] py-1 px-2 rounded leading-snug"
                    style={{ color: "#6b7280" }}
                  >
                    {after[key]}
                  </div>
                </motion.div>
              ))}
          </div>
        )}
      </div>

      {/* ── Warnings ─────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {warnings.length > 0 && (
          <motion.div
            className="px-4 py-2 space-y-1"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{
              borderTop: "1px solid rgba(245,158,11,0.2)",
              background: "rgba(255,251,235,0.8)",
            }}
          >
            {warnings.map((w) => (
              <p
                key={w}
                className="text-[10px] leading-snug"
                style={{ color: "#92400e" }}
              >
                ⚠️ {w}
              </p>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Action buttons ───────────────────────────────────────────────────── */}
      <div
        className="flex gap-2 px-4 pb-4 pt-3"
        style={{ borderTop: "1px solid rgba(16,185,129,0.12)" }}
      >
        <AnimatePresence mode="wait">
          {committed ? (
            <motion.div
              key="done"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-[11px] font-bold"
              style={{
                background: "rgba(16,185,129,0.12)",
                color: "oklch(0.42 0.18 162)",
              }}
            >
              <CheckCircle className="size-3.5" />
              Committed
            </motion.div>
          ) : (
            <motion.button
              key="commit"
              type="button"
              onClick={handleCommit}
              disabled={isLoading}
              data-ocid="cara-state-diff-card.confirm_button"
              className="flex-1 flex items-center justify-center gap-2 text-[11px] font-bold py-3 rounded-xl transition-all active:scale-95 disabled:opacity-60 relative overflow-hidden"
              style={{
                background: isLoading
                  ? "rgba(16,185,129,0.6)"
                  : "oklch(0.52 0.2 162)",
                color: "#fff",
              }}
              animate={
                !isLoading
                  ? {
                      boxShadow: [
                        "0 0 0 0 rgba(34,197,94,0.4)",
                        "0 0 0 8px rgba(34,197,94,0)",
                        "0 0 0 0 rgba(34,197,94,0)",
                      ],
                    }
                  : {}
              }
              transition={{ duration: 1.8, repeat: 3, delay: 0.6 }}
              whileHover={{
                scale: 1.01,
                boxShadow: "0 4px 20px rgba(34,197,94,0.35)",
              }}
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-3 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <motion.span
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 1.6, repeat: 2, delay: 0.8 }}
                  >
                    ✦
                  </motion.span>
                  Make It So
                </>
              )}
            </motion.button>
          )}
        </AnimatePresence>

        {!committed && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            data-ocid="cara-state-diff-card.cancel_button"
            className="text-[11px] font-medium py-3 px-4 rounded-xl transition-all hover:bg-black/10 disabled:opacity-40"
            style={{
              background: "rgba(0,0,0,0.05)",
              color: "#6b7280",
              border: "1px solid rgba(0,0,0,0.1)",
            }}
          >
            Cancel
          </button>
        )}
      </div>
    </motion.div>
  );
}
