/**
 * CaraPillSelector.tsx — Reusable pill selector for Cara guided flows.
 *
 * Shows a searchable, animated list of options as tappable pills.
 * Used for project selection, employee selection, categories, etc.
 * Never asks the user to type something they should pick from a list.
 */

import { motion } from "motion/react";
import { useState } from "react";

export interface PillOption {
  id: string;
  label: string;
  sublabel?: string;
  icon?: string;
}

interface CaraPillSelectorProps {
  options: PillOption[];
  onSelect: (id: string, label: string) => void;
  selectedId?: string;
  multiSelect?: boolean;
  searchable?: boolean;
  placeholder?: string;
}

export default function CaraPillSelector({
  options,
  onSelect,
  selectedId,
  multiSelect = false,
  searchable = false,
  placeholder = "Search...",
}: CaraPillSelectorProps) {
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    selectedId ? new Set([selectedId]) : new Set(),
  );

  const filtered = query.trim()
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(query.toLowerCase()) ||
          (o.sublabel?.toLowerCase().includes(query.toLowerCase()) ?? false),
      )
    : options;

  function handleSelect(opt: PillOption) {
    if (multiSelect) {
      const next = new Set(selectedIds);
      if (next.has(opt.id)) next.delete(opt.id);
      else next.add(opt.id);
      setSelectedIds(next);
      onSelect(opt.id, opt.label);
    } else {
      setSelectedIds(new Set([opt.id]));
      onSelect(opt.id, opt.label);
    }
  }

  return (
    <div className="space-y-2">
      {searchable && options.length > 8 && (
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full text-xs px-3 py-2 rounded-lg focus:outline-none focus:ring-1"
          style={{
            background: "rgba(255,255,255,0.97)",
            border: "1.5px solid rgba(16,185,129,0.3)",
            color: "#111827",
          }}
          data-ocid="cara-pill-selector.search_input"
        />
      )}
      <div className="flex flex-wrap gap-1.5">
        {filtered.map((opt, i) => {
          const isSelected = selectedIds.has(opt.id);
          return (
            <motion.button
              key={opt.id}
              type="button"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.18 }}
              onClick={() => handleSelect(opt)}
              data-ocid={`cara-pill-selector.pill.${opt.id.replace(/[^a-z0-9]/gi, "_").toLowerCase()}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold transition-all active:scale-95 hover:scale-105"
              style={{
                background: isSelected
                  ? "oklch(0.52 0.2 162)"
                  : "rgba(255,255,255,0.97)",
                border: isSelected
                  ? "1.5px solid oklch(0.52 0.2 162)"
                  : "1.5px solid rgba(16,185,129,0.4)",
                color: isSelected ? "#fff" : "#111827",
                boxShadow: isSelected
                  ? "0 0 8px oklch(0.52 0.2 162 / 0.3)"
                  : undefined,
              }}
            >
              {opt.icon && <span>{opt.icon}</span>}
              {isSelected && <span className="text-[10px]">✓</span>}
              {opt.label}
              {opt.sublabel && (
                <span
                  className="text-[9px] opacity-70"
                  style={{
                    color: isSelected ? "rgba(255,255,255,0.8)" : "#6b7280",
                  }}
                >
                  {opt.sublabel}
                </span>
              )}
            </motion.button>
          );
        })}
        {filtered.length === 0 && query && (
          <p className="text-[11px] text-muted-foreground px-1">
            No matches for "{query}"
          </p>
        )}
      </div>
    </div>
  );
}
