import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { cn } from "@/lib/utils";
import type { ShapDriver } from "@/types";

interface ShapDriversChartProps {
  drivers: ShapDriver[];
  baseValue?: number;
  maxItems?: number;
  compact?: boolean;
}

const CHART_CONFIG: ChartConfig = {
  contribution: {
    label: "SHAP log-odds delta",
    color: "#18181b",
  },
};

export function ShapDriversChart({
  drivers,
  baseValue,
  maxItems = 8,
  compact = false,
}: ShapDriversChartProps) {
  const shown = drivers.slice(0, maxItems);

  if (!shown.length) {
    return (
      <div className="border-t border-zinc-200 py-8 text-center text-xs text-muted-foreground">
        No SHAP feature attributions available for this record.
      </div>
    );
  }

  const maxAbs = Math.max(0.15, ...shown.map((d) => Math.abs(d.contribution)));
  const bound = Number((maxAbs * 1.15).toFixed(2));
  const chartHeight = Math.max(compact ? 220 : 256, shown.length * (compact ? 29 : 33));

  const chartData = shown.map((d) => ({
    feature: d.feature,
    label: d.label,
    displayValue: d.displayValue,
    contribution: d.contribution,
  }));

  return (
    <div className="space-y-4">
      {/* Header Legend + Baseline */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--sem-high)]">
            <span className="size-2 rounded-[2px] bg-[var(--sem-high)]" />
            Increases propensity
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--sem-neg)]">
            <span className="size-2 rounded-[2px] bg-[var(--sem-neg)]" />
            Decreases propensity
          </span>
        </div>
        {typeof baseValue === "number" && (
          <span className="tabular-nums">
            Base log-odds:{" "}
            <strong className="font-semibold text-zinc-900">{baseValue.toFixed(2)}</strong>
          </span>
        )}
      </div>

      {/* Sharp Recharts Diverging Horizontal Bar Chart */}
      <div className="w-full border-y border-zinc-200 py-2">
        <ChartContainer
          config={CHART_CONFIG}
          className="aspect-auto w-full"
          style={{ height: `${chartHeight}px` }}
        >
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 6, right: 16, left: 4, bottom: 6 }}
            barSize={compact ? 13 : 15}
          >
            <CartesianGrid horizontal={false} strokeDasharray="2 2" stroke="#e4e4e7" />
            <XAxis
              type="number"
              domain={[-bound, bound]}
              tickCount={5}
              tickFormatter={(v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1))}
              tick={{ fontSize: 10, fill: "#71717a" }}
              axisLine={{ stroke: "#e4e4e7" }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={126}
              tick={{ fontSize: 11, fill: "#18181b" }}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine x={0} stroke="#a1a1aa" strokeWidth={1} />
            <ChartTooltip
              cursor={{ fill: "#f4f4f5" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]?.payload as (typeof chartData)[number] | undefined;
                if (!row) return null;
                const pos = row.contribution >= 0;
                return (
                  <div className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs shadow-sm">
                    <p className="font-semibold text-zinc-950">{row.label}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      Value: <span className="font-medium text-zinc-800">{row.displayValue}</span>
                    </p>
                    <p
                      className={cn(
                        "mt-1 font-mono text-xs font-semibold tabular-nums",
                        pos ? "text-[var(--sem-high)]" : "text-[var(--sem-neg)]",
                      )}
                    >
                      {pos ? "+" : ""}
                      {row.contribution.toFixed(4)} log-odds
                    </p>
                  </div>
                );
              }}
            />
            <Bar dataKey="contribution" radius={[2, 2, 2, 2]} isAnimationActive={false}>
              {chartData.map((entry) => (
                <Cell
                  key={entry.feature}
                  fill={entry.contribution >= 0 ? "#047857" : "#be123c"}
                  fillOpacity={0.88}
                />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>

      {/* Crisp Hairline Ledger of Exact Customer Values + Log-Odds Deltas */}
      <div className="divide-y divide-zinc-100 text-xs">
        {shown.map((driver) => {
          const pos = driver.contribution >= 0;
          return (
            <div
              key={driver.feature}
              className="flex items-center justify-between gap-3 py-1.5"
            >
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="font-medium text-zinc-900">{driver.label}</span>
                <span className="truncate text-[11px] text-zinc-500 tabular-nums">
                  {driver.displayValue}
                </span>
              </div>
              <span
                className={cn(
                  "shrink-0 font-mono text-[11px] font-semibold tabular-nums",
                  pos ? "text-[var(--sem-high)]" : "text-[var(--sem-neg)]",
                )}
              >
                {pos ? "+" : ""}
                {driver.contribution.toFixed(3)}
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Exact <code className="font-mono text-[10px] text-zinc-700">LinearExplainer</code> attributions
        on raw log-odds (monotone input to isotonic calibration). Values reflect learned correlations,
        not causal effects.
      </p>
    </div>
  );
}
