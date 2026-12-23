import { cn } from "@/lib/utils";
import type { PriorityTier } from "@/types";

interface PriorityBadgeProps {
  tier: PriorityTier;
  size?: "sm" | "md";
  className?: string;
}

const TIER_CONFIG: Record<PriorityTier, { dot: string; classes: string; label: string }> = {
  High: {
    dot: "bg-[var(--tier-high)]",
    classes:
      "bg-[var(--tier-high-bg)] text-[var(--tier-high)] border-[var(--tier-high-border)]",
    label: "High Priority",
  },
  Medium: {
    dot: "bg-[var(--tier-medium)]",
    classes:
      "bg-[var(--tier-medium-bg)] text-[var(--tier-medium)] border-[var(--tier-medium-border)]",
    label: "Medium Priority",
  },
  Low: {
    dot: "bg-slate-400",
    classes: "bg-[var(--tier-low-bg)] text-[var(--tier-low)] border-[var(--tier-low-border)]",
    label: "Low Priority",
  },
};

export function PriorityBadge({ tier, size = "sm", className }: PriorityBadgeProps) {
  const cfg = TIER_CONFIG[tier];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        size === "sm" ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs",
        cfg.classes,
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", cfg.dot)} />
      {size === "sm" ? tier : cfg.label}
    </span>
  );
}
