import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PriorityBadge } from "@/components/PriorityBadge";
import { cn } from "@/lib/utils";
import type { Metadata } from "@/types";

interface ModelCardViewProps {
  metadata: Metadata;
}

const CLS_CHART_CONFIG: ChartConfig = {
  value: {
    label: "Test Score (%)",
    color: "#18181b",
  },
};

const SHAP_CHART_CONFIG: ChartConfig = {
  meanAbsShap: {
    label: "Mean |SHAP|",
    color: "#18181b",
  },
  edaSpread: {
    label: "Train EDA Spread",
    color: "#a1a1aa",
  },
};

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, i) =>
    part.startsWith("`") && part.endsWith("`") ? (
      <code
        key={i}
        className="mx-0.5 rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px] font-medium text-zinc-900"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export function ModelCardView({ metadata }: ModelCardViewProps) {
  const test = metadata.metrics.test;
  const val = metadata.metrics.validation;
  const targets = metadata.targets;
  const cm = test.confusion_matrix;
  const totalTest = cm.tn + cm.fp + cm.fn + cm.tp;

  const rocMet = test.roc_auc > targets.roc_auc_min;
  const liftMet = test.lift_at_10 >= targets.lift_at_10_min;
  const eceMet = test.ece_after <= targets.ece_max;

  const precision20 =
    metadata.metrics.ranking_table.find((r) => r.top_k_pct === 20)?.precision_at_k ?? 0;

  const classificationData = [
    { metric: "Accuracy", pct: Number((test.accuracy * 100).toFixed(2)), accent: false },
    { metric: "Precision", pct: Number((test.precision * 100).toFixed(2)), accent: true },
    { metric: "Prec@20%", pct: Number((precision20 * 100).toFixed(2)), accent: false },
    { metric: "PR-AUC", pct: Number((test.pr_auc * 100).toFixed(2)), accent: false },
    { metric: "F1-Score", pct: Number((test.f1 * 100).toFixed(2)), accent: true },
    { metric: "Recall", pct: Number((test.recall * 100).toFixed(2)), accent: true },
  ];

  const globalShapData = metadata.metrics.global_shap.slice(0, 8).map((item) => ({
    feature: item.feature.replace("_", " "),
    meanAbsShap: Number(item.mean_abs_shap.toFixed(3)),
    edaSpread: item.eda_spread !== null ? Number(item.eda_spread.toFixed(3)) : 0,
  }));

  return (
    <div className="flex flex-col">
      {/* Top Workspace Header */}
      <div className="flex flex-col gap-2 border-b border-zinc-200 px-6 py-5 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-950">
            Model &amp; Governance
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
            Untouched chronological test window · {metadata.dataset.splits.test.rows.toLocaleString()} leads ·{" "}
            {(metadata.dataset.splits.test.positive_rate * 100).toFixed(1)}% base rate · SEED={metadata.seed}
          </p>
        </div>
        <span className="font-mono text-xs text-zinc-500">
          {metadata.model.name} ({metadata.model.stage}) · {metadata.model.calibration}
        </span>
      </div>

      {/* Flat 4-Column Hairline Executive Metric Bar */}
      <section
        aria-label="Test evaluation targets"
        className="grid grid-cols-2 divide-y divide-zinc-200 border-b border-zinc-200 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      >
        <div className="px-6 py-4 lg:px-8">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-zinc-500">Test ROC-AUC</p>
            <span
              className={cn(
                "text-[11px] font-medium",
                rocMet ? "text-[var(--sem-high)]" : "text-[var(--sem-medium)]",
              )}
            >
              {rocMet ? "Pass" : "Below"}
            </span>
          </div>
          <p className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            {test.roc_auc.toFixed(4)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            Target &gt; {targets.roc_auc_min.toFixed(2)} · PR-AUC {test.pr_auc.toFixed(3)}
          </p>
        </div>

        <div className="px-6 py-4 lg:px-8">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-zinc-500">Test Lift@10%</p>
            <span
              className={cn(
                "text-[11px] font-medium",
                liftMet ? "text-[var(--sem-high)]" : "text-[var(--sem-medium)]",
              )}
            >
              {liftMet ? "Pass" : "Shifted base"}
            </span>
          </div>
          <p className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            {test.lift_at_10.toFixed(2)}×
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            Target ≥ {targets.lift_at_10_min.toFixed(1)}× · Lift@20% {test.lift_at_20.toFixed(2)}×
          </p>
        </div>

        <div className="px-6 py-4 lg:px-8">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-zinc-500">Calibration ECE</p>
            <span
              className={cn(
                "text-[11px] font-medium",
                eceMet ? "text-[var(--sem-high)]" : "text-[var(--sem-medium)]",
              )}
            >
              {eceMet ? "Pass" : "Drift"}
            </span>
          </div>
          <p className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            {test.ece_after.toFixed(4)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            Raw {test.ece_before.toFixed(3)} → {test.ece_after.toFixed(3)} · Val {val.ece_before.toFixed(3)}
          </p>
        </div>

        <div className="px-6 py-4 lg:px-8">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-zinc-500">Test F1-Score</p>
            <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
              ≥ {(metadata.thresholds.f1_optimal * 100).toFixed(1)}%
            </span>
          </div>
          <p className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
            {test.f1.toFixed(4)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            Precision {(test.precision * 100).toFixed(1)}% · Recall {(test.recall * 100).toFixed(1)}%
          </p>
        </div>
      </section>

      {/* Row 1: Recharts Classification Metrics + Global SHAP vs EDA Spread */}
      <section className="grid border-b border-zinc-200 lg:grid-cols-2 lg:divide-x lg:divide-zinc-200">
        {/* Left: Precision / Recall / F1 Chart + Confusion Matrix */}
        <div className="space-y-5 px-6 py-6 lg:px-8">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              Classification Quality (Precision / Recall / F1)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Threshold {(metadata.thresholds.f1_optimal * 100).toFixed(1)}% (validation F1-optimal) · Test accuracy{" "}
              {(test.accuracy * 100).toFixed(1)}% vs. {(test.majority_class_accuracy * 100).toFixed(1)}% majority baseline
            </p>
          </div>

          <ChartContainer config={CLS_CHART_CONFIG} className="aspect-auto h-[230px] w-full">
            <BarChart
              data={classificationData}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
              barSize={16}
            >
              <CartesianGrid horizontal={false} strokeDasharray="2 2" stroke="#e4e4e7" />
              <XAxis
                type="number"
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 10, fill: "#71717a" }}
                axisLine={{ stroke: "#e4e4e7" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="metric"
                width={76}
                tick={{ fontSize: 11, fill: "#18181b" }}
                axisLine={false}
                tickLine={false}
              />
              <ChartTooltip
                cursor={{ fill: "#f4f4f5" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0]?.payload as (typeof classificationData)[number] | undefined;
                  if (!row) return null;
                  return (
                    <div className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs shadow-sm">
                      <span className="font-medium text-zinc-900">{row.metric}: </span>
                      <span className="font-mono font-semibold text-zinc-950 tabular-nums">
                        {row.pct.toFixed(2)}%
                      </span>
                    </div>
                  );
                }}
              />
              <Bar dataKey="pct" radius={[0, 2, 2, 0]} isAnimationActive={false}>
                {classificationData.map((entry) => (
                  <Cell key={entry.metric} fill={entry.accent ? "#18181b" : "#a1a1aa"} />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>

          {/* Flat Confusion Matrix Strip */}
          <div className="border-t border-zinc-200 pt-4">
            <p className="mb-2.5 text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
              Confusion Matrix ({totalTest.toLocaleString()} test leads)
            </p>
            <div className="grid grid-cols-2 divide-y divide-zinc-200 border border-zinc-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              {[
                { label: "True Positive", val: cm.tp, tone: "text-[var(--sem-high)]" },
                { label: "False Positive", val: cm.fp, tone: "text-[var(--sem-medium)]" },
                { label: "False Negative", val: cm.fn, tone: "text-[var(--sem-neg)]" },
                { label: "True Negative", val: cm.tn, tone: "text-zinc-900" },
              ].map((cell) => (
                <div key={cell.label} className="px-3 py-2.5">
                  <p className="text-[10px] font-medium text-zinc-500 uppercase">{cell.label}</p>
                  <p className={cn("mt-1 font-mono text-base font-semibold tabular-nums", cell.tone)}>
                    {cell.val.toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Global SHAP Importance vs Training EDA Spread (Recharts) */}
        <div className="space-y-5 border-t border-zinc-200 px-6 py-6 lg:border-t-0 lg:px-8">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950">
                Global SHAP Importance vs. EDA Spread
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Mean |SHAP| across 1,000 test leads vs. training acceptance-rate spread
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-[2px] bg-zinc-900" />
                Mean |SHAP|
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-[2px] bg-zinc-400" />
                EDA spread
              </span>
            </div>
          </div>

          <ChartContainer config={SHAP_CHART_CONFIG} className="aspect-auto h-[295px] w-full">
            <BarChart
              data={globalShapData}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
              barGap={2}
              barSize={9}
            >
              <CartesianGrid horizontal={false} strokeDasharray="2 2" stroke="#e4e4e7" />
              <XAxis
                type="number"
                tick={{ fontSize: 10, fill: "#71717a" }}
                axisLine={{ stroke: "#e4e4e7" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="feature"
                width={82}
                tick={{ fontSize: 11, fill: "#18181b" }}
                axisLine={false}
                tickLine={false}
              />
              <ChartTooltip
                cursor={{ fill: "#f4f4f5" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0]?.payload as (typeof globalShapData)[number] | undefined;
                  if (!row) return null;
                  return (
                    <div className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs shadow-sm">
                      <p className="font-semibold text-zinc-950 capitalize">{row.feature}</p>
                      <p className="mt-1 font-mono text-[11px] text-zinc-800 tabular-nums">
                        Mean |SHAP|: {row.meanAbsShap.toFixed(3)}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        EDA spread: {(row.edaSpread * 100).toFixed(1)}pp
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="meanAbsShap" fill="#18181b" radius={[0, 2, 2, 0]} isAnimationActive={false} />
              <Bar dataKey="edaSpread" fill="#a1a1aa" radius={[0, 2, 2, 0]} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        </div>
      </section>

      {/* Row 2: Priority Band Lift & Top-K Ranking + Candidate Model Benchmark */}
      <section className="grid border-b border-zinc-200 lg:grid-cols-2 lg:divide-x lg:divide-zinc-200">
        {/* Left: Priority Bands & Top-K */}
        <div className="space-y-5 px-6 py-6 lg:px-8">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              Priority Band Lift &amp; Top-K Ranking (Test)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Calling the top 20% captures {(test.recall_at_20 * 100).toFixed(1)}% of all test conversions
              ({test.lift_at_20.toFixed(2)}× random dialing)
            </p>
          </div>

          <div className="overflow-x-auto border-y border-zinc-200">
            <Table>
              <TableHeader>
                <TableRow className="bg-zinc-50/70 hover:bg-zinc-50/70">
                  <TableHead className="text-[11px] uppercase">Band</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Leads</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Accepts</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Rate</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Lift</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metadata.metrics.priority_bands.map((b) => (
                  <TableRow key={b.band} className="border-zinc-100">
                    <TableCell>
                      <PriorityBadge tier={b.band} size="sm" />
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {b.customers.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {b.acceptances.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {(b.acceptance_rate * 100).toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                      {b.lift.toFixed(2)}×
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="overflow-x-auto border-y border-zinc-200">
            <Table>
              <TableHeader>
                <TableRow className="bg-zinc-50/70 hover:bg-zinc-50/70">
                  <TableHead className="text-[11px] uppercase">Top K%</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Dialed</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Prec@K</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Recall@K</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Lift@K</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metadata.metrics.ranking_table.map((r) => (
                  <TableRow key={r.top_k_pct} className="border-zinc-100">
                    <TableCell className="text-xs font-medium tabular-nums">Top {r.top_k_pct}%</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {r.customers.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {(r.precision_at_k * 100).toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {(r.recall_at_k * 100).toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {r.lift_at_k.toFixed(2)}×
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Right: Candidate Model Benchmark + Chronological Split */}
        <div className="space-y-5 border-t border-zinc-200 px-6 py-6 lg:border-t-0 lg:px-8">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              Candidate Model Benchmark (Validation)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Selected strictly on chronological validation ROC-AUC with 4-fold TimeSeriesSplit tuning
            </p>
          </div>

          <div className="overflow-x-auto border-y border-zinc-200">
            <Table>
              <TableHeader>
                <TableRow className="bg-zinc-50/70 hover:bg-zinc-50/70">
                  <TableHead className="text-[11px] uppercase">Model</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">CV AUC</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Val AUC</TableHead>
                  <TableHead className="text-right text-[11px] uppercase">Val PR</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metadata.metrics.model_comparison.map((row, idx) => (
                  <TableRow
                    key={`${row.model}-${row.stage}`}
                    className={cn("border-zinc-100", idx === 0 && "bg-zinc-50/90")}
                  >
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-zinc-950">{row.model}</span>
                        <span
                          className={cn(
                            "rounded border px-1.5 py-0.2 text-[10px] font-medium",
                            idx === 0
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-zinc-200 bg-white text-zinc-500",
                          )}
                        >
                          {idx === 0 ? `Selected · ${row.stage}` : row.stage}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-zinc-400">{row.complexity}</p>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {row.cv_auc.toFixed(4)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {row.val_auc.toFixed(4)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {row.val_pr_auc.toFixed(4)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="pt-1">
            <p className="mb-2.5 text-[11px] font-semibold tracking-[0.06em] text-zinc-500 uppercase">
              Chronological Split &amp; Base-Rate Drift
            </p>
            <div className="grid grid-cols-3 divide-x divide-zinc-200 border border-zinc-200 tabular-nums">
              {[
                ["Train (70%)", metadata.dataset.splits.train],
                ["Validation (10%)", metadata.dataset.splits.val],
                ["Test (20%)", metadata.dataset.splits.test],
              ].map(([title, split]) => {
                const s = split as { rows: number; positive_rate: number };
                return (
                  <div key={title as string} className="px-3.5 py-3">
                    <p className="text-[10px] font-medium text-zinc-500 uppercase">{title as string}</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-zinc-950">
                      {s.rows.toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-zinc-600">
                      {(s.positive_rate * 100).toFixed(1)}% accepted
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Data Integrity, Leakage Prevention & Limitations Audit Ledger */}
      <section className="px-6 py-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-950">
            Data Integrity, Leakage Prevention &amp; Risk Governance
          </h2>
          <span className="text-xs text-zinc-500">
            {metadata.dataset.source} · {metadata.dataset.citation} ({metadata.dataset.period}) · {metadata.dataset.license}
          </span>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-[11px] font-semibold tracking-[0.07em] text-zinc-500 uppercase">
              Leakage &amp; Preprocessing Controls
            </h3>
            <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-600">
              {metadata.governance.leakage_controls.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-zinc-900" />
                  <span>{renderInlineCode(item)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-[11px] font-semibold tracking-[0.07em] text-zinc-500 uppercase">
              Limitations &amp; Selection-Bias Caveats
            </h3>
            <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-600">
              {metadata.governance.caveats.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[var(--sem-medium)]" />
                  <span>{renderInlineCode(item)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
