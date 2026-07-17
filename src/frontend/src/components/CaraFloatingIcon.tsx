/**
 * CaraFloatingIcon.tsx
 *
 * A modern, non-creepy floating orb icon for CARA.
 * Design: crystal/gem facet with cool blue-white gradient, ambient glow, ripple ring.
 * Renders as a 56px fixed button, bottom-right corner.
 * Replaces the old "creepy" ghost icon.
 */

import { AnimatePresence, motion } from "motion/react";

interface CaraFloatingIconProps {
  onClick: () => void;
  isOpen: boolean;
  hasNotification?: boolean;
  notificationCount?: number;
}

export default function CaraFloatingIcon({
  onClick,
  isOpen,
  hasNotification = false,
  notificationCount,
}: CaraFloatingIconProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      data-ocid="cara-floating-icon.button"
      aria-label={isOpen ? "Close Cara AI" : "Open Cara AI"}
      title={
        isOpen ? "Close Cara" : "Open Cara — your operational intelligence"
      }
      className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full flex items-center justify-center focus:outline-none"
      style={{
        background: isOpen
          ? "radial-gradient(circle at 35% 35%, rgba(148,213,255,0.7) 0%, rgba(56,189,248,0.6) 40%, rgba(14,165,233,0.5) 100%)"
          : "radial-gradient(circle at 35% 35%, rgba(148,213,255,0.95) 0%, rgba(56,189,248,0.85) 35%, rgba(14,165,233,0.8) 65%, rgba(2,132,199,0.95) 100%)",
        boxShadow: isOpen
          ? "0 0 16px rgba(56,189,248,0.3), 0 2px 12px rgba(0,0,0,0.2)"
          : "0 0 28px rgba(56,189,248,0.5), 0 0 56px rgba(56,189,248,0.2), 0 4px 20px rgba(0,0,0,0.35)",
        border: "1.5px solid rgba(186,230,253,0.6)",
      }}
      animate={
        isOpen ? { scale: 0.9, opacity: 0.75 } : { scale: 1, opacity: 1 }
      }
      whileHover={isOpen ? {} : { scale: 1.1 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      {/* Ripple ring — only visible when closed */}
      <AnimatePresence>
        {!isOpen && (
          <motion.span
            key="ripple"
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{ border: "1.5px solid rgba(56,189,248,0.45)" }}
            animate={{ scale: [1, 1.55], opacity: [0.5, 0] }}
            transition={{
              duration: 2.8,
              repeat: Number.POSITIVE_INFINITY,
              ease: "easeOut",
            }}
          />
        )}
      </AnimatePresence>

      {/* Inner gem orb */}
      <motion.div
        className="relative w-8 h-8 rounded-full flex items-center justify-center overflow-hidden"
        style={{
          background:
            "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.98) 0%, rgba(186,230,253,0.92) 40%, rgba(56,189,248,0.82) 100%)",
        }}
        animate={
          isOpen
            ? { scale: 1 }
            : {
                scale: [1, 1.06, 1],
                filter: ["brightness(1)", "brightness(1.12)", "brightness(1)"],
              }
        }
        transition={
          isOpen
            ? {}
            : {
                duration: 3,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }
        }
      >
        {/* Crystal facet SVG */}
        <svg
          width="22"
          height="22"
          viewBox="0 0 22 22"
          fill="none"
          aria-hidden="true"
        >
          {/* Outer hexagon */}
          <polygon
            points="11,2 18,6.5 18,15.5 11,20 4,15.5 4,6.5"
            fill="rgba(14,165,233,0.18)"
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="0.6"
          />
          {/* Inner hexagon */}
          <polygon
            points="11,5.5 15.5,8.5 15.5,13.5 11,16.5 6.5,13.5 6.5,8.5"
            fill="rgba(56,189,248,0.25)"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="0.5"
          />
          {/* Facet lines for depth */}
          <line
            x1="11"
            y1="2"
            x2="11"
            y2="5.5"
            stroke="rgba(255,255,255,0.6)"
            strokeWidth="0.5"
          />
          <line
            x1="18"
            y1="6.5"
            x2="15.5"
            y2="8.5"
            stroke="rgba(255,255,255,0.6)"
            strokeWidth="0.5"
          />
          <line
            x1="18"
            y1="15.5"
            x2="15.5"
            y2="13.5"
            stroke="rgba(255,255,255,0.6)"
            strokeWidth="0.5"
          />
          <line
            x1="11"
            y1="20"
            x2="11"
            y2="16.5"
            stroke="rgba(255,255,255,0.6)"
            strokeWidth="0.5"
          />
          <line
            x1="4"
            y1="15.5"
            x2="6.5"
            y2="13.5"
            stroke="rgba(255,255,255,0.6)"
            strokeWidth="0.5"
          />
          <line
            x1="4"
            y1="6.5"
            x2="6.5"
            y2="8.5"
            stroke="rgba(255,255,255,0.6)"
            strokeWidth="0.5"
          />
          {/* Center gem */}
          <circle cx="11" cy="11" r="2.8" fill="rgba(255,255,255,0.96)" />
          <circle cx="9.8" cy="9.8" r="0.9" fill="rgba(255,255,255,1)" />
        </svg>
      </motion.div>

      {/* Notification badge */}
      {hasNotification && !isOpen && (
        <span
          className="absolute top-0.5 right-0.5 min-w-[16px] h-4 rounded-full text-[9px] font-bold flex items-center justify-center px-1"
          style={{
            background: "#ef4444",
            color: "#fff",
            border: "1.5px solid rgba(255,255,255,0.9)",
            boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
          }}
        >
          {notificationCount && notificationCount > 0
            ? notificationCount > 9
              ? "9+"
              : notificationCount
            : ""}
        </span>
      )}
    </motion.button>
  );
}
