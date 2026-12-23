// Adapted from 21st.dev @mhjubayer910/components/kpi-card (id 52653)
// Harmonized to project shadcn tokens, institutional emerald accent, and tabular-nums.
import * as React from "react";
import { cn } from "@/lib/utils";

export type KpiTone = "positive" | "neutral" | "warning" | "negative";

export interface KpiCardProps {
  label: string;
  value: string;
  /** Short pill readout (e.g. "+1.53x", "Top 10%", "Pass"). */
  badgeText: string;
  tone?: KpiTone;
  /** Numeric series for the embedded sparkline. */
  series?: number[];
  caption?: string;
  icon?: React.ReactNode;
  className?: string;
}

const TONE_STYLES: Record<KpiTone, { chip: string; stroke: string }> = {
  positive: {
    chip: "bg-[var(--tier-high-bg)] text-[var(--tier-high)] ring-1 ring-[var(--tier-high-border)]",
    stroke: "#0f766e",
  },
  warning: {
    chip: "bg-[var(--tier-medium-bg)] text-[var(--tier-medium)] ring-1 ring-[var(--tier-medium-border)]",
    stroke: "#b45309",
  },
  negative: {
    chip: "bg-rose-50 text-[#be123c] ring-1 ring-rose-200",
    stroke: "#be123c",
  },
  neutral: {
    chip: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
    stroke: "#475569",
  },
};

export function KpiCard({
  label,
  value,
  badgeText,
  tone = "neutral",
  series,
  caption,
  icon,
  className,
}: KpiCardProps) {
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const style = TONE_STYLES[tone];

  const data = series && series.length >= 2 ? series : null;
  const W = 108;
  const H = 34;

  let line = "";
  if (data) {
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    const pts = data.map((v, i) => [
      (i / (data.length - 1)) * W,
      H - ((v - min) / span) * (H - 6) - 3,
    ]);
    line = pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
      .join(" ");
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3 text-card-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-slate-300/90",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-[12px] font-medium text-muted-foreground">
          {icon && (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border/80 bg-muted/70 text-foreground/80">
              {icon}
            </span>
          )}
          <span className="truncate">{label}</span>
        </div>
      </div>

      <div className="flex items-end justify-between gap-3 rounded-lg bg-muted/55 px-3 py-2.5 ring-1 ring-border/65">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="font-[var(--font-display)] text-2xl leading-none font-semibold tracking-[-0.03em] text-foreground tabular-nums">
            {value}
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <span
              className={cn(
                "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium tabular-nums",
                style.chip,
              )}
            >
              {badgeText}
            </span>
            {caption && <span className="truncate">{caption}</span>}
          </div>
        </div>

        {data && (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-8 w-20 shrink-0"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`kpi-${id}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={style.stroke} stopOpacity="0.2" />
                <stop offset="100%" stopColor={style.stroke} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={`url(#kpi-${id})`} />
            <path
              d={line}
              fill="none"
              stroke={style.stroke}
              strokeWidth="1.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
}
