/**
 * CaraPills.tsx
 *
 * Tappable pill selector for use inside Cara message bubbles.
 * Used for project selection, PTO types, expense categories, activity types, etc.
 * Eliminates the need for users to type or spell things correctly.
 */

import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import { useState } from "react";

export interface PillOption {
  label: string;
  value: string;
  icon?: string;
}

interface CaraPillsProps {
  options: PillOption[];
  onSelect: (value: string, label: string) => void;
  multi?: boolean;
  selected?: string | string[];
  className?: string;
  size?: "sm" | "md";
}

export function CaraPills({
  options,
  onSelect,
  multi = false,
  selected,
  className,
  size = "sm",
}: CaraPillsProps) {
  const [localSelected, setLocalSelected] = useState<string[]>(
    selected ? (Array.isArray(selected) ? selected : [selected]) : [],
  );

  const isSelected = (value: string) => localSelected.includes(value);

  const handleClick = (option: PillOption) => {
    if (multi) {
      const next = isSelected(option.value)
        ? localSelected.filter((v) => v !== option.value)
        : [...localSelected, option.value];
      setLocalSelected(next);
      onSelect(option.value, option.label);
    } else {
      setLocalSelected([option.value]);
      onSelect(option.value, option.label);
    }
  };

  return (
    <div
      className={cn("flex flex-wrap gap-1.5 mt-1.5", className)}
      data-ocid="cara-pills.container"
    >
      {options.map((option) => {
        const sel = isSelected(option.value);
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => handleClick(option)}
            data-ocid={`cara-pills.option.${option.value.toLowerCase().replace(/\s+/g, "_")}`}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border transition-all",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
              "active:scale-95",
              size === "sm"
                ? "px-2.5 py-1 text-[11px] font-medium"
                : "px-3.5 py-1.5 text-xs font-medium",
              sel
                ? "border-accent bg-accent text-accent-foreground shadow-sm"
                : "border-accent/30 bg-accent/5 text-foreground/80 hover:border-accent/60 hover:bg-accent/10 hover:text-foreground",
            )}
          >
            {option.icon && <span className="text-[10px]">{option.icon}</span>}
            {option.label}
            {sel && <Check className="size-2.5 shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}

/** Inline date shortcut pills for date selection in Cara flows */
export function CaraDatePills({
  onSelect,
}: {
  onSelect: (dateStr: string, label: string) => void;
}) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const dayBefore = new Date(today);
  dayBefore.setDate(dayBefore.getDate() - 2);

  const fmt = (d: Date) => d.toISOString().split("T")[0];
  const dayName = (d: Date) =>
    d.toLocaleDateString("en-US", { weekday: "short" });

  const options: PillOption[] = [
    { label: `Today (${dayName(today)})`, value: fmt(today) },
    { label: `Yesterday (${dayName(yesterday)})`, value: fmt(yesterday) },
    { label: `${dayName(dayBefore)} (2 days ago)`, value: fmt(dayBefore) },
  ];

  return <CaraPills options={options} onSelect={onSelect} className="mt-1" />;
}

/** Hour shortcut pills */
export function CaraHourPills({
  onSelect,
}: {
  onSelect: (hours: string) => void;
}) {
  const options: PillOption[] = [
    { label: "1h", value: "1" },
    { label: "1.5h", value: "1.5" },
    { label: "2h", value: "2" },
    { label: "3h", value: "3" },
    { label: "4h", value: "4" },
    { label: "6h", value: "6" },
    { label: "8h", value: "8" },
  ];

  return <CaraPills options={options} onSelect={(v) => onSelect(v)} />;
}
