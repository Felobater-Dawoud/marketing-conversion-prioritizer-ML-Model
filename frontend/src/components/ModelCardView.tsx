import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Gauge,
  Scale,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiCard } from "@/components/ui/kpi-card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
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

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, i) =>
    part.startsWith("`") && part.endsWith("`") ? (
      <code
        key={i}
        className="mx-0.5 rounded bg-muted px-1 py-0.5 font-mono text-[11px] font-medium text-foreground"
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

  const maxGlobalShap = Math.max(
    0.05,
    ...metadata.metrics.global_shap.map((item) => item.mean_abs_shap),
  );

  const rankingLifts = metadata.metrics.ranking_table.map((r) => r.lift_at_k);
  const rankingRecalls = metadata.metrics.ranking_table.map((r) => r.recall_at_k * 100);
  const splitRates = [
    metadata.dataset.splits.train.positive_rate * 100,
    metadata.dataset.splits.val.positive_rate * 100,
    metadata.dataset.splits.test.positive_rate * 100,
  ];

  return (
    <div className="space-y-6">
      {/* Executive Evaluation KPI Bento Strip */}
      <section aria-label="Untouched Test Evaluation Metrics">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Untouched Test Set Performance vs. Pre-Modeling Targets
            </h2>
            <p className="text-xs text-muted-foreground">
              Chronological evaluation ({metadata.dataset.splits.test.rows.toLocaleString()} final rows,{" "}
              {(metadata.dataset.splits.test.positive_rate * 100).toFixed(1)}% acceptance rate · SEED={metadata.seed})
            </p>
          </div>
          <Badge variant="outline" className="bg-card text-xs font-medium">
            {metadata.model.name} ({metadata.model.stage}) · {metadata.model.calibration} calibration
          </Badge>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Test ROC-AUC"
            value={test.roc_auc.toFixed(4)}
            badgeText={rocMet ? `Target > ${targets.roc_auc_min.toFixed(2)} ✓` : `Target > ${targets.roc_auc_min}`}
            tone={rocMet ? "positive" : "warning"}
            caption={`PR-AUC ${test.pr_auc.toFixed(3)}`}
            series={rankingRecalls}
            icon={<Activity className="size-3.5" />}
          />

          <KpiCard
            label="Test Lift@10%"
            value={`${test.lift_at_10.toFixed(2)}×`}
            badgeText={liftMet ? `Target ≥ ${targets.lift_at_10_min.toFixed(1)}× ✓` : `Target ≥ ${targets.lift_at_10_min.toFixed(1)}×`}
            tone={liftMet ? "positive" : "warning"}
            caption={`Lift@20%: ${test.lift_at_20.toFixed(2)}×`}
            series={rankingLifts}
            icon={<TrendingUp className="size-3.5" />}
          />

          <KpiCard
            label="Calibration ECE (Test)"
            value={test.ece_after.toFixed(4)}
            badgeText={eceMet ? `≤ ${targets.ece_max} ✓` : `Raw ${test.ece_before.toFixed(3)} → ${test.ece_after.toFixed(3)}`}
            tone={eceMet ? "positive" : "warning"}
            caption={`Val Raw ECE ${val.ece_before.toFixed(3)}`}
            series={splitRates}
            icon={<Gauge className="size-3.5" />}
          />

          <KpiCard
            label="F1-Score (Test)"
            value={test.f1.toFixed(4)}
            badgeText={`P ${(test.precision * 100).toFixed(1)}% · R ${(test.recall * 100).toFixed(1)}%`}
            tone="neutral"
            caption={`Cutoff ≥ ${(metadata.thresholds.f1_optimal * 100).toFixed(1)}%`}
            series={[test.precision * 100, test.f1 * 100, test.recall * 100, test.accuracy * 100]}
            icon={<Scale className="size-3.5" />}
          />
        </div>
      </section>

      {/* Classification Metrics & Confusion Matrix (Idea.html Alignment) */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-border/70 pb-3.5">
            <CardTitle className="text-sm font-semibold">
              Classification Quality (Precision / Recall / F1)
            </CardTitle>
            <CardDescription className="text-xs">
              Evaluated at validation F1-optimal threshold ({(metadata.thresholds.f1_optimal * 100).toFixed(1)}%).
              Accuracy ({(test.accuracy * 100).toFixed(1)}%) beats majority baseline (
              {(test.majority_class_accuracy * 100).toFixed(1)}%).
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-5">
            {[
              {
                label: "Precision",
                value: test.precision,
                desc: "Share of predicted target leads who genuinely subscribed.",
              },
              {
                label: "Recall",
                value: test.recall,
                desc: "Share of all actual subscribers captured above the F1 threshold.",
              },
              {
                label: "F1-Score",
                value: test.f1,
                desc: "Harmonic balance between precision and recall on the shifted test period.",
              },
              {
                label: "Precision@20% (Top Quintile)",
                value: metadata.metrics.ranking_table.find((r) => r.top_k_pct === 20)?.precision_at_k ?? 0,
                desc: "Observed acceptance rate when calling only the top 20% ranked customers.",
              },
            ].map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">{item.label}</span>
                  <span className="text-xs font-semibold text-foreground tabular-nums">
                    {(item.value * 100).toFixed(2)}%
                  </span>
                </div>
                <Progress value={item.value * 100} className="h-2 bg-muted" />
                <p className="text-[11px] text-muted-foreground">{item.desc}</p>
              </div>
            ))}

            <Separator />

            {/* Compact Confusion Matrix Grid */}
            <div>
              <p className="mb-2 text-xs font-semibold text-foreground">
                Test Confusion Matrix ({totalTest.toLocaleString()} customers)
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4">
                {[
                  { label: "True Positives", value: cm.tp, tone: "bg-[var(--tier-high-bg)] border-[var(--tier-high-border)] text-[var(--tier-high)]" },
                  { label: "False Positives", value: cm.fp, tone: "bg-[var(--tier-medium-bg)] border-[var(--tier-medium-border)] text-[var(--tier-medium)]" },
                  { label: "False Negatives", value: cm.fn, tone: "bg-rose-50 border-rose-200 text-rose-800" },
                  { label: "True Negatives", value: cm.tn, tone: "bg-muted/60 border-border text-foreground" },
                ].map((cell) => (
                  <div key={cell.label} className={cn("rounded-lg border px-3 py-2.5", cell.tone)}>
                    <p className="text-[10px] font-medium uppercase opacity-80">{cell.label}</p>
                    <p className="mt-1 font-[var(--font-display)] text-lg font-semibold tabular-nums">
                      {cell.value.toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Global SHAP Importance vs EDA Spread */}
        <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-border/70 pb-3.5">
            <CardTitle className="text-sm font-semibold">Global SHAP Importance vs. EDA Spread</CardTitle>
            <CardDescription className="text-xs">
              Mean |SHAP| across 1,000 test leads compared with training acceptance-rate spread.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3 pt-5">
            {metadata.metrics.global_shap.slice(0, 8).map((item) => {
              const widthPct = Math.min(100, (item.mean_abs_shap / maxGlobalShap) * 100);
              return (
                <div key={item.feature} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground capitalize">
                      {item.feature.replace("_", " ")}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="text-[11px] text-muted-foreground">
                        EDA spread:{" "}
                        {item.eda_spread !== null ? `${(item.eda_spread * 100).toFixed(1)}pp` : "—"}
                      </span>
                      <span className="w-12 text-right font-semibold text-foreground">
                        {item.mean_abs_shap.toFixed(3)}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary/85"
                      style={{ width: `${Math.max(widthPct, 3)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Ranking Lift & Model Selection Benchmark */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Priority Band & Top-K Lift */}
        <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-border/70 pb-3.5">
            <CardTitle className="text-sm font-semibold">Contact Prioritization &amp; Band Lift (Test)</CardTitle>
            <CardDescription className="text-xs">
              Calling the top 20% ranked leads captures {(test.recall_at_20 * 100).toFixed(1)}% of all test
              acceptances (1.73× random dialing).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="text-xs">Priority Band</TableHead>
                  <TableHead className="text-right text-xs">Customers</TableHead>
                  <TableHead className="text-right text-xs">Accepts</TableHead>
                  <TableHead className="text-right text-xs">Rate</TableHead>
                  <TableHead className="text-right text-xs">Lift</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metadata.metrics.priority_bands.map((b) => (
                  <TableRow key={b.band}>
                    <TableCell>
                      <PriorityBadge tier={b.band} size="sm" />
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {b.customers.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {b.acceptances.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {(b.acceptance_rate * 100).toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold text-primary tabular-nums">
                      {b.lift.toFixed(2)}×
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <Separator />

            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="text-xs">Top K%</TableHead>
                  <TableHead className="text-right text-xs">Dialed</TableHead>
                  <TableHead className="text-right text-xs">Precision@K</TableHead>
                  <TableHead className="text-right text-xs">Recall@K</TableHead>
                  <TableHead className="text-right text-xs">Lift@K</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metadata.metrics.ranking_table.map((r) => (
                  <TableRow key={r.top_k_pct}>
                    <TableCell className="text-xs font-semibold tabular-nums">Top {r.top_k_pct}%</TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {r.customers.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {(r.precision_at_k * 100).toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {(r.recall_at_k * 100).toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {r.lift_at_k.toFixed(2)}×
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Model Selection Benchmark */}
        <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-border/70 pb-3.5">
            <CardTitle className="text-sm font-semibold">Candidate Model Benchmark (Validation)</CardTitle>
            <CardDescription className="text-xs">
              Selected strictly on chronological validation ROC-AUC with 4-fold TimeSeriesSplit tuning.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="text-xs">Model</TableHead>
                  <TableHead className="text-right text-xs">CV AUC</TableHead>
                  <TableHead className="text-right text-xs">Val AUC</TableHead>
                  <TableHead className="text-right text-xs">Val PR</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metadata.metrics.model_comparison.map((row, idx) => (
                  <TableRow key={`${row.model}-${row.stage}`} className={idx === 0 ? "bg-accent/45" : ""}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground">{row.model}</span>
                        <Badge variant={idx === 0 ? "default" : "secondary"} className="text-[10px]">
                          {idx === 0 ? `Selected · ${row.stage}` : row.stage}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">{row.complexity}</p>
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">{row.cv_auc.toFixed(4)}</TableCell>
                    <TableCell className="text-right text-xs font-semibold tabular-nums">
                      {row.val_auc.toFixed(4)}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">{row.val_pr_auc.toFixed(4)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-xs">
              <p className="font-semibold text-foreground">Chronological Split &amp; Drift Profile</p>
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-center tabular-nums">
                {[
                  ["Train (70%)", metadata.dataset.splits.train],
                  ["Validation (10%)", metadata.dataset.splits.val],
                  ["Test (20%)", metadata.dataset.splits.test],
                ].map(([title, split]) => {
                  const s = split as { rows: number; positive_rate: number };
                  return (
                    <div key={title as string} className="rounded-lg border border-border bg-card px-2 py-2">
                      <p className="text-[10px] text-muted-foreground">{title as string}</p>
                      <p className="mt-0.5 text-xs font-semibold text-foreground">{s.rows.toLocaleString()} rows</p>
                      <p className="text-[11px] font-medium text-primary">{(s.positive_rate * 100).toFixed(1)}% yes</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Governance, Leakage Prevention & Caveats */}
      <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <CardHeader className="border-b border-border/70 pb-3.5">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="size-4 text-primary" />
            Data Integrity, Leakage Prevention &amp; Risk Governance
          </CardTitle>
          <CardDescription className="text-xs">
            Source: {metadata.dataset.source} · {metadata.dataset.citation} ({metadata.dataset.period}) ·{" "}
            {metadata.dataset.license}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 pt-5 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-primary uppercase">
              <CheckCircle2 className="size-3.5" />
              Leakage &amp; Preprocessing Controls
            </h3>
            <ul className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
              {metadata.governance.leakage_controls.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  <span>{renderInlineCode(item)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--tier-medium)] uppercase">
              <AlertCircle className="size-3.5" />
              Model Limitations &amp; Bias Caveats
            </h3>
            <ul className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
              {metadata.governance.caveats.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--tier-medium)]" />
                  <span>{renderInlineCode(item)}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
