// Adapted from 21st.dev @xevrion/components/xevrion-gauge (id 50438)
// Harmonized to project shadcn tokens and banking priority thresholds.
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  useTransform,
  type AnimationPlaybackControls,
} from "motion/react";
import { cn } from "@/lib/utils";
import type { PriorityTier } from "@/types";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => (typeof window !== "undefined" ? window.matchMedia(REDUCED_MOTION_QUERY).matches : false),
    () => false,
  );
}

const FILL_SPRING = { visualDuration: 0.55, bounce: 0 };
const CX = 100;
const CY = 100;
const R = 84;
const TICKS = 41;
const TICK_IN = R - 8;
const TICK_OUT = R + 8;
const PEAK_IN = R - 13;
const PEAK_OUT = R + 13;
const PEAK_HOLD = 850;
const PEAK_FALL = { duration: 0.42, ease: [0.55, 0, 1, 0.45] } as const;

function pointAt(percent: number, radius: number): [number, number] {
  const angle = Math.PI * (1 - percent / 100);
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return [round(CX + radius * Math.cos(angle)), round(CY - radius * Math.sin(angle))];
}

const TICK_PERCENTS = Array.from({ length: TICKS }, (_, i) => (i / (TICKS - 1)) * 100);

export interface ProbabilityGaugeProps {
  /** Calibrated probability percentage in [0, 100]. */
  value: number;
  label?: string;
  tier: PriorityTier;
  highThresholdPct: number;
  mediumThresholdPct: number;
  className?: string;
}

export function ProbabilityGauge({
  value,
  label = "Calibrated Acceptance Probability",
  tier,
  highThresholdPct,
  mediumThresholdPct,
  className,
}: ProbabilityGaugeProps) {
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const tickRefs = useRef<(SVGLineElement | null)[]>([]);
  const lit = useRef(0);
  const inView = useInView(rootRef, { once: true });

  const clamped = Math.min(Math.max(value, 0), 100);
  const progress = useSpring(0, FILL_SPRING);
  const shown = useTransform(progress, (v) => v.toFixed(1));
  const peak = useMotionValue(0);
  const fall = useRef<AnimationPlaybackControls | undefined>(undefined);

  useEffect(() => {
    if (!inView) return;
    if (reduceMotion) progress.jump(clamped);
    else progress.set(clamped);
    if (clamped >= peak.get()) return;
    const timer = setTimeout(() => {
      fall.current?.stop();
      if (reduceMotion) peak.jump(clamped);
      else fall.current = animate(peak, clamped, PEAK_FALL);
    }, PEAK_HOLD);
    return () => clearTimeout(timer);
  }, [clamped, inView, reduceMotion, progress, peak]);

  useEffect(() => () => fall.current?.stop(), []);

  useMotionValueEvent(progress, "change", (v) => {
    if (v > peak.get()) {
      fall.current?.stop();
      peak.set(v);
    }
    const count = v < 0.3 ? 0 : TICK_PERCENTS.filter((p) => p <= v + 0.5).length;
    const before = lit.current;
    if (count === before) return;
    for (let i = Math.min(count, before); i < Math.max(count, before); i++) {
      const tick = tickRefs.current[i];
      if (tick) tick.dataset.lit = String(i < count);
    }
    lit.current = count;
  });

  const peakOpacity = useTransform([peak, progress], ([p, v]: number[]) =>
    Math.min(Math.max((p - v - 1.2) / 3, 0), 1),
  );
  const px1 = useTransform(peak, (p) => pointAt(p, PEAK_IN)[0]);
  const py1 = useTransform(peak, (p) => pointAt(p, PEAK_IN)[1]);
  const px2 = useTransform(peak, (p) => pointAt(p, PEAK_OUT)[0]);
  const py2 = useTransform(peak, (p) => pointAt(p, PEAK_OUT)[1]);

  const tierStrokeLit =
    tier === "High"
      ? "data-[lit=true]:stroke-[var(--tier-high)]"
      : tier === "Medium"
        ? "data-[lit=true]:stroke-[var(--tier-medium)]"
        : "data-[lit=true]:stroke-foreground";

  return (
    <div
      ref={rootRef}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Number(clamped.toFixed(1))}
      aria-valuetext={`${clamped.toFixed(1)}%, ${tier} priority`}
      className={cn("flex w-full max-w-[300px] flex-col items-center", className)}
    >
      <div className="relative w-full">
        <svg viewBox="0 0 200 108" className="block w-full overflow-visible" fill="none" aria-hidden="true">
          {TICK_PERCENTS.map((p, i) => {
            const [x1, y1] = pointAt(p, TICK_IN);
            const [x2, y2] = pointAt(p, TICK_OUT);
            const isHighZone = p >= highThresholdPct;
            const isMedZone = p >= mediumThresholdPct && p < highThresholdPct;
            return (
              <line
                key={i}
                ref={(el) => {
                  tickRefs.current[i] = el;
                }}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                data-lit="false"
                strokeWidth={2.5}
                strokeLinecap="round"
                className={cn(
                  "transition-[stroke] duration-150 ease-out motion-reduce:transition-none",
                  isHighZone
                    ? "stroke-[#0f766e]/20 data-[lit=true]:stroke-[var(--tier-high)]"
                    : isMedZone
                      ? "stroke-[#b45309]/20"
                      : "stroke-border",
                  !isHighZone && tierStrokeLit,
                )}
              />
            );
          })}
          <motion.line
            x1={px1}
            y1={py1}
            x2={px2}
            y2={py2}
            style={{ opacity: peakOpacity }}
            strokeWidth={2}
            strokeLinecap="round"
            className="stroke-foreground/75"
          />
        </svg>

        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 flex items-baseline justify-center font-[var(--font-display)] text-[44px] leading-none font-semibold tracking-[-0.03em] text-foreground tabular-nums"
        >
          <motion.span>{shown}</motion.span>
          <span className="ml-0.5 text-xl font-medium text-muted-foreground">%</span>
        </span>
      </div>

      <p className="mt-2.5 text-center text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
        <span className="inline-flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-slate-400" />
          Low &lt;{mediumThresholdPct.toFixed(1)}%
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-[var(--tier-medium)]" />
          Med {mediumThresholdPct.toFixed(1)}–{highThresholdPct.toFixed(1)}%
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-[var(--tier-high)]" />
          High ≥{highThresholdPct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}
