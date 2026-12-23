import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ShapDriver } from "@/types";

interface ShapDriversChartProps {
  drivers: ShapDriver[];
  baseValue?: number;
  maxItems?: number;
  compact?: boolean;
}

export function ShapDriversChart({
  drivers,
  baseValue,
  maxItems = 8,
  compact = false,
}: ShapDriversChartProps) {
  const shown = drivers.slice(0, maxItems);
  const maxAbs = Math.max(0.05, ...shown.map((d) => Math.abs(d.contribution)));

  if (!shown.length) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        No SHAP feature attributions available for this record.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--shap-positive)]">
            <span className="size-2 rounded-xs bg-[var(--shap-positive)]" />
            Increases likelihood
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--shap-negative)]">
            <span className="size-2 rounded-xs bg-[var(--shap-negative)]" />
            Decreases likelihood
          </span>
        </div>
        {typeof baseValue === "number" && (
          <span className="tabular-nums">
            Baseline log-odds: <strong className="font-medium text-foreground">{baseValue.toFixed(2)}</strong>
          </span>
        )}
      </div>

      <div className="divide-y divide-border/70 rounded-xl border border-border bg-card">
        {shown.map((driver) => {
          const isPositive = driver.contribution >= 0;
          const pct = Math.min(100, (Math.abs(driver.contribution) / maxAbs) * 100);

          return (
            <div
              key={driver.feature}
              className={cn(
                "grid grid-cols-1 gap-2 px-3.5 transition-colors hover:bg-muted/35 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1.35fr)_auto] sm:items-center",
                compact ? "py-2.5" : "py-3",
              )}
            >
              {/* Feature name + customer value */}
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2 sm:block">
                  <p className="truncate text-[13px] font-medium text-foreground">
                    {driver.label}
                  </p>
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    {driver.displayValue}
                  </p>
                </div>
              </div>

              {/* Diverging center-zero horizontal bar */}
              <div className="flex items-center">
                <div className="relative grid h-5 w-full grid-cols-2 items-center">
                  {/* Left half: negative contributions */}
                  <div className="flex h-full items-center justify-end pr-1.5">
                    {!isPositive && (
                      <div
                        className="h-2.5 rounded-l-sm bg-[var(--shap-negative)]/85 transition-all duration-300"
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    )}
                  </div>
                  {/* Center hairline axis */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 bg-border"
                  />
                  {/* Right half: positive contributions */}
                  <div className="flex h-full items-center justify-start pl-1.5">
                    {isPositive && (
                      <div
                        className="h-2.5 rounded-r-sm bg-[var(--shap-positive)]/85 transition-all duration-300"
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Numeric SHAP impact */}
              <div className="flex items-center justify-end gap-1 sm:min-w-[74px]">
                {isPositive ? (
                  <ArrowUpRight className="size-3.5 shrink-0 text-[var(--shap-positive)]" />
                ) : (
                  <ArrowDownRight className="size-3.5 shrink-0 text-[var(--shap-negative)]" />
                )}
                <span
                  className={cn(
                    "text-xs font-semibold tabular-nums",
                    isPositive ? "text-[var(--shap-positive)]" : "text-[var(--shap-negative)]",
                  )}
                >
                  {isPositive ? "+" : ""}
                  {driver.contribution.toFixed(3)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        SHAP values quantify each feature&apos;s additive contribution to the model&apos;s raw log-odds score
        (the monotone input to isotonic probability calibration). Positive values reflect learned associations,
        not causal effects.
      </p>
    </div>
  );
}
