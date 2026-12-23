import { cn } from "@/lib/utils";
import type { PriorityTier } from "@/types";

interface PriorityBadgeProps {
  tier: PriorityTier;
  size?: "sm" | "md";
  className?: string;
}

const TIER_STYLES: Record<PriorityTier, { dot: string; classes: string; full: string }> = {
  High: {
    dot: "bg-[var(--sem-high)]",
    classes:
      "border-[var(--sem-high-border)] bg-[var(--sem-high-bg)] text-[var(--sem-high)]",
    full: "High Priority",
  },
  Medium: {
    dot: "bg-[var(--sem-medium)]",
    classes:
      "border-[var(--sem-medium-border)] bg-[var(--sem-medium-bg)] text-[var(--sem-medium)]",
    full: "Medium Priority",
  },
  Low: {
    dot: "bg-zinc-400",
    classes: "border-zinc-200 bg-zinc-50 text-zinc-600",
    full: "Low Priority",
  },
};

export function PriorityBadge({ tier, size = "sm", className }: PriorityBadgeProps) {
  const s = TIER_STYLES[tier];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border font-medium whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs",
        s.classes,
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", s.dot)} />
      {size === "sm" ? tier : s.full}
    </span>
  );
}
