import { useEffect } from "react";
import { motion, useSpring, useTransform } from "motion/react";
import { PriorityBadge } from "@/components/PriorityBadge";
import { cn } from "@/lib/utils";
import type { ActionGuidance, PriorityTier } from "@/types";

interface ScoreHeaderProps {
  probability: number; // [0, 1]
  rawScore: number; // [0, 1]
  tier: PriorityTier;
  highThreshold: number; // [0, 1]
  mediumThreshold: number; // [0, 1]
  f1Threshold: number; // [0, 1]
  guidance?: ActionGuidance;
  compact?: boolean;
}

export function ScoreHeader({
  probability,
  rawScore,
  tier,
  highThreshold,
  mediumThreshold,
  f1Threshold,
  guidance,
  compact = false,
}: ScoreHeaderProps) {
  const pct = Math.min(100, Math.max(0, probability * 100));
  const medPct = mediumThreshold * 100;
  const highPct = highThreshold * 100;
  const f1Pct = f1Threshold * 100;

  const springVal = useSpring(pct, { visualDuration: 0.4, bounce: 0 });
  const formattedPct = useTransform(springVal, (v) => v.toFixed(1));

  useEffect(() => {
    springVal.set(pct);
  }, [pct, springVal]);

  const barColor =
    tier === "High"
      ? "bg-[var(--sem-high)]"
      : tier === "Medium"
        ? "bg-[var(--sem-medium)]"
        : "bg-zinc-700";

  const guidanceBorder =
    tier === "High"
      ? "border-l-[var(--sem-high)]"
      : tier === "Medium"
        ? "border-l-[var(--sem-medium)]"
        : "border-l-zinc-400";

  return (
    <div className="space-y-5">
      {/* Top Label + Semantic Status */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
            Calibrated Acceptance Probability
          </p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              className={cn(
                "font-[var(--font-display)] leading-none font-semibold tracking-[-0.04em] text-zinc-950 tabular-nums",
                compact ? "text-4xl" : "text-[52px]",
              )}
            >
              <motion.span>{formattedPct}</motion.span>
              <span className="ml-0.5 text-2xl font-normal text-zinc-400">%</span>
            </span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <PriorityBadge tier={tier} size="md" />
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {probability >= f1Threshold ? "Target Yes" : "Hold / No"} · F1 ≥ {f1Pct.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Horizontal Threshold Calibration Track (0% – 100%) */}
      <div className="space-y-2">
        <div
          role="meter"
          aria-label="Calibrated conversion probability track"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Number(pct.toFixed(1))}
          className="relative pt-1 pb-1"
        >
          {/* Base 0–100 track */}
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-zinc-100 ring-1 ring-zinc-200/80">
            <div
              className={cn("h-full rounded-full transition-all duration-300 ease-out", barColor)}
              style={{ width: `${Math.max(pct, 1.5)}%` }}
            />
          </div>

          {/* Crisp vertical threshold markers at Medium (13.5%) and High (23.4%) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-amber-600/80"
            style={{ left: `${medPct}%` }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-emerald-700/90"
            style={{ left: `${highPct}%` }}
          />
        </div>

        {/* Scale & Threshold Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
          <span>0%</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-0.5 bg-amber-600/80" />
              Med {medPct.toFixed(1)}%
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-0.5 bg-emerald-700/90" />
              High {highPct.toFixed(1)}%
            </span>
          </div>
          <span>100%</span>
        </div>
      </div>

      {/* Flat Hairline Telemetry Row */}
      <div className="grid grid-cols-3 divide-x divide-zinc-200 border-y border-zinc-200 py-2.5 text-left tabular-nums">
        <div className="pr-3">
          <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
            Raw Score
          </p>
          <p className="mt-0.5 text-sm font-semibold text-zinc-900">
            {(rawScore * 100).toFixed(1)}%
          </p>
        </div>
        <div className="px-3">
          <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
            F1 Cutoff
          </p>
          <p className="mt-0.5 text-sm font-semibold text-zinc-900">{f1Pct.toFixed(1)}%</p>
        </div>
        <div className="pl-3">
          <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
            Calibration
          </p>
          <p className="mt-0.5 text-sm font-semibold text-zinc-900">Isotonic</p>
        </div>
      </div>

      {/* Concise Editorial Call-Center Recommendation */}
      {guidance && (
        <div className={cn("border-l-2 py-0.5 pl-3.5", guidanceBorder)}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[13px] font-semibold text-zinc-900">{guidance.headline}</p>
            <span className="text-[11px] font-medium text-muted-foreground">{guidance.sla}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-zinc-600">{guidance.detail}</p>
        </div>
      )}
    </div>
  );
}
