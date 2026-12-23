import * as React from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Info,
  Loader2,
  Percent,
  Search,
  ShieldAlert,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { KpiCard } from "@/components/ui/kpi-card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CsvDropzone } from "@/components/CsvDropzone";
import { PriorityBadge } from "@/components/PriorityBadge";
import { ShapDriversChart } from "@/components/ShapDriversChart";
import { cn } from "@/lib/utils";
import type { BatchResult, BatchRow, Metadata, PriorityTier, RowExplanation } from "@/types";

interface BatchPrioritizerViewProps {
  batchResult: BatchResult | null;
  rowExplanation: RowExplanation | null;
  metadata: Metadata;
  isBatchLoading: boolean;
  isRowLoading: boolean;
  onUploadCsv: (filename: string, csvText: string) => void;
  onLoadDemo: () => void;
  onClearBatch: () => void;
  onInspectRow: (rowIdx: number) => void;
}

type SortKey = "rank" | "probability" | "balance" | "age" | "campaign";
const PAGE_SIZE = 15;

export function BatchPrioritizerView({
  batchResult,
  rowExplanation,
  metadata,
  isBatchLoading,
  isRowLoading,
  onUploadCsv,
  onLoadDemo,
  onClearBatch,
  onInspectRow,
}: BatchPrioritizerViewProps) {
  const [tierFilter, setTierFilter] = React.useState<"All" | PriorityTier>("All");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [sortKey, setSortKey] = React.useState<SortKey>("rank");
  const [sortAsc, setSortAsc] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [selectedRow, setSelectedRow] = React.useState<BatchRow | null>(null);
  const [showRejected, setShowRejected] = React.useState(false);
  const sheetHeaderRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (sheetOpen) {
      const id = window.requestAnimationFrame(() => {
        sheetHeaderRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [sheetOpen, selectedRow?.rowIdx]);

  // Reset pagination when batch or filters change
  React.useEffect(() => {
    setPage(1);
  }, [batchResult?.filename, tierFilter, searchQuery, sortKey, sortAsc]);

  const rows = batchResult?.rows ?? [];
  const kpis = batchResult?.kpis;

  const filteredRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (tierFilter !== "All" && r.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        String(r.rank).includes(q) ||
        r.job.toLowerCase().includes(q) ||
        r.education.toLowerCase().includes(q) ||
        r.marital.toLowerCase().includes(q) ||
        r.month.toLowerCase().includes(q) ||
        r.poutcome.toLowerCase().includes(q) ||
        r.contact.toLowerCase().includes(q) ||
        r.tier.toLowerCase().includes(q)
      );
    });

    const sorted = [...list].sort((a, b) => {
      const diff = Number(a[sortKey]) - Number(b[sortKey]);
      return sortAsc ? diff : -diff;
    });
    return sorted;
  }, [rows, tierFilter, searchQuery, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === "rank");
    }
  };

  const handleRowClick = (row: BatchRow) => {
    setSelectedRow(row);
    setSheetOpen(true);
    onInspectRow(row.rowIdx);
  };

  const handleDownloadCsv = () => {
    if (!batchResult?.exportCsv) return;
    const blob = new Blob([batchResult.exportCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stem = batchResult.filename.replace(/\.csv$/i, "");
    a.href = url;
    a.download = `${stem}_prioritized.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const activeExplanationMatches =
    selectedRow && rowExplanation?.ok && rowExplanation.rowIdx === selectedRow.rowIdx;

  return (
    <div className={cn("space-y-6", sheetOpen && "min-h-[760px]")}>
      {/* Upload Dropzone */}
      <CsvDropzone
        onFileSelected={onUploadCsv}
        onLoadDemo={onLoadDemo}
        isLoading={isBatchLoading}
        activeFilename={batchResult?.filename ?? null}
        onClear={
          batchResult
            ? () => {
                setSheetOpen(false);
                setSelectedRow(null);
                onClearBatch();
              }
            : undefined
        }
      />

      {/* Empty State Prompt before first upload/demo */}
      {!batchResult && (
        <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardContent className="grid gap-6 py-8 md:grid-cols-3">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">Step 1 · Upload</p>
              <h3 className="text-sm font-semibold text-foreground">Drop Any Campaign Export</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Supports both standard comma (<code className="font-mono">,</code>) and UCI semicolon (
                <code className="font-mono">;</code>) CSV exports. Post-call columns like{" "}
                <code className="font-mono">duration</code> or <code className="font-mono">y</code> are stripped with a
                notice.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">Step 2 · Rank</p>
              <h3 className="text-sm font-semibold text-foreground">Calibrated Tier Assignment</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Every valid record is scored via isotonic calibration and assigned fixed validation cut-offs: High (&ge;
                {(metadata.thresholds.high * 100).toFixed(1)}%), Medium (&ge;
                {(metadata.thresholds.medium * 100).toFixed(1)}%), or Low.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">Step 3 · Explain &amp; Export</p>
              <h3 className="text-sm font-semibold text-foreground">Row-Level SHAP &amp; Dialer CSV</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Click any lead in the ranked table to inspect individual SHAP drivers in a slide-over drawer, then
                download the prioritized list for call-center dialing.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Validation Banners */}
      {batchResult && (
        <div className="space-y-3">
          {!batchResult.ok && (
            <Alert variant="destructive" className="border-rose-200 bg-rose-50/80 text-rose-950">
              <ShieldAlert className="size-4" />
              <AlertTitle className="text-xs font-semibold">Batch Validation Failed</AlertTitle>
              <AlertDescription className="text-xs">
                {batchResult.errors.join(" · ")}
              </AlertDescription>
            </Alert>
          )}

          {batchResult.ok &&
            ((batchResult.ignoredColumns && batchResult.ignoredColumns.length > 0) ||
              (batchResult.rejectedRowsCount ?? 0) > 0 ||
              batchResult.warnings.length > 0 ||
              batchResult.truncatedNotice) && (
              <Alert className="border-border bg-card">
                <Info className="size-4 text-primary" />
                <AlertTitle className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-foreground">
                  <span>
                    Validation Summary · {batchResult.filename} (delimiter:{" "}
                    <code className="rounded bg-muted px-1 font-mono">{batchResult.separator}</code>)
                  </span>
                  {(batchResult.rejectedRowsCount ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowRejected((v) => !v)}
                      className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                    >
                      {showRejected ? "Hide" : "Inspect"} {batchResult.rejectedRowsCount} rejected row(s)
                    </button>
                  )}
                </AlertTitle>
                <AlertDescription className="mt-1.5 space-y-1 text-xs text-muted-foreground">
                  {batchResult.ignoredColumns && batchResult.ignoredColumns.length > 0 && (
                    <p className="font-medium text-foreground">
                      Leakage guard active: ignored column(s){" "}
                      {batchResult.ignoredColumns.map((c) => (
                        <code key={c} className="mx-0.5 rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
                          {c}
                        </code>
                      ))}
                      before scoring.
                    </p>
                  )}
                  {batchResult.warnings.map((w, idx) => (
                    <p key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[var(--tier-medium)]" />
                      <span>{w}</span>
                    </p>
                  ))}
                  {batchResult.truncatedNotice && <p>{batchResult.truncatedNotice}</p>}
                </AlertDescription>
              </Alert>
            )}

          {showRejected && batchResult.rejectedPreview && batchResult.rejectedPreview.length > 0 && (
            <Card className="border-rose-200/80 bg-rose-50/35">
              <CardHeader className="py-3">
                <CardTitle className="text-xs font-semibold text-rose-950">
                  Rejected Rows Preview (showing up to 50)
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-24 text-xs">CSV Line</TableHead>
                      <TableHead className="text-xs">Age / Job / Month</TableHead>
                      <TableHead className="text-xs">Validation Reason</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {batchResult.rejectedPreview.map((r) => (
                      <TableRow key={r.rowNumber}>
                        <TableCell className="text-xs font-medium tabular-nums">Line {r.rowNumber}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {r.age} · {r.job} · {r.month}
                        </TableCell>
                        <TableCell className="text-xs text-rose-800">{r.problem}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* KPI Bento Strip (4 Harmonized 21st.dev KpiCard Tiles) */}
      {batchResult?.ok && kpis && (
        <section aria-label="Campaign KPIs" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Total Valid Leads"
            value={kpis.validLeads.toLocaleString()}
            badgeText={
              (batchResult.rejectedRowsCount ?? 0) === 0
                ? "100% valid"
                : `${batchResult.rejectedRowsCount} rejected`
            }
            tone={(batchResult.rejectedRowsCount ?? 0) === 0 ? "positive" : "warning"}
            caption={`of ${(batchResult.totalRawRows ?? kpis.validLeads).toLocaleString()} uploaded`}
            series={kpis.probHistogram}
            icon={<Users className="size-3.5" />}
          />

          <KpiCard
            label="High-Priority Leads"
            value={kpis.highPriorityLeads.toLocaleString()}
            badgeText={`${(kpis.highPriorityShare * 100).toFixed(1)}% of list`}
            tone="positive"
            caption={`≥ ${(metadata.thresholds.high * 100).toFixed(1)}% cutoff`}
            series={kpis.probCurve}
            icon={<Target className="size-3.5" />}
          />

          <KpiCard
            label="Avg. Conversion Prob."
            value={`${(kpis.avgProbability * 100).toFixed(1)}%`}
            badgeText={`Top 10%: ${(kpis.top10AvgProbability * 100).toFixed(1)}%`}
            tone="neutral"
            caption={`~${kpis.expectedConversionsTotal.toFixed(1)} exp. accepts`}
            series={kpis.probCurve}
            icon={<Percent className="size-3.5" />}
          />

          <KpiCard
            label="Expected Top-10% Lift"
            value={`${kpis.estimatedLift10.toFixed(2)}×`}
            badgeText={`${(kpis.estimatedCapture10 * 100).toFixed(1)}% capture`}
            tone={kpis.estimatedLift10 >= 2.0 ? "positive" : "warning"}
            caption={`calling top ${kpis.top10Count} leads`}
            series={kpis.cumGainCurve}
            icon={<TrendingUp className="size-3.5" />}
          />
        </section>
      )}

      {/* Ranked Contact List Table */}
      {batchResult?.ok && kpis && (
        <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-border/70 pb-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle className="text-base font-semibold">Ranked Contact List</CardTitle>
                <CardDescription className="mt-0.5 text-xs">
                  Sorted descending by calibrated acceptance probability. Click any row to inspect live SHAP drivers.
                </CardDescription>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleDownloadCsv}
                className="h-9 gap-1.5 self-start px-4 lg:self-auto"
              >
                <Download className="size-3.5" />
                Download Prioritized CSV
              </Button>
            </div>

            {/* Filter Pills + Search */}
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "All", count: kpis.validLeads },
                    { key: "High", count: kpis.highPriorityLeads },
                    { key: "Medium", count: kpis.mediumPriorityLeads },
                    { key: "Low", count: kpis.lowPriorityLeads },
                  ] as const
                ).map((item) => {
                  const active = tierFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setTierFilter(item.key)}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors tabular-nums",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:border-slate-300 hover:text-foreground",
                      )}
                    >
                      <span>{item.key}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.2 text-[10px]",
                          active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {item.count.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search job, month, outcome..."
                  className="h-8 pl-8 text-xs"
                  aria-label="Search ranked leads"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-20 pl-4">
                      <button
                        type="button"
                        onClick={() => handleSort("rank")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Rank
                        <ArrowUpDown className="size-3" />
                      </button>
                    </TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => handleSort("age")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Customer Profile
                        <ArrowUpDown className="size-3" />
                      </button>
                    </TableHead>
                    <TableHead className="text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("balance")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Balance
                        <ArrowUpDown className="size-3" />
                      </button>
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-muted-foreground">
                      Campaign Context
                    </TableHead>
                    <TableHead className="w-44">
                      <button
                        type="button"
                        onClick={() => handleSort("probability")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Calibrated Prob.
                        <ArrowUpDown className="size-3" />
                      </button>
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-muted-foreground">Priority</TableHead>
                    <TableHead className="w-24 pr-4 text-right text-xs font-semibold text-muted-foreground">
                      SHAP
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {pagedRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                        No leads match the current filter and search query.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pagedRows.map((row) => {
                      const pct = row.probability * 100;
                      const isSelected = selectedRow?.rowIdx === row.rowIdx && sheetOpen;
                      return (
                        <TableRow
                          key={row.rowIdx}
                          onClick={() => handleRowClick(row)}
                          className={cn(
                            "cursor-pointer transition-colors",
                            isSelected ? "bg-accent/55" : "hover:bg-muted/35",
                          )}
                        >
                          <TableCell className="pl-4 text-xs font-semibold text-foreground tabular-nums">
                            #{row.rank}
                          </TableCell>

                          <TableCell>
                            <div className="space-y-0.5">
                              <p className="text-xs font-medium text-foreground capitalize">
                                {row.job === "admin." ? "Admin" : row.job} · {row.age} yrs
                              </p>
                              <p className="text-[11px] text-muted-foreground capitalize">
                                {row.marital} · {row.education}
                                {row.housing === "yes" ? " · Mortgage" : ""}
                                {row.loan === "yes" ? " · Loan" : ""}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell
                            className={cn(
                              "text-right text-xs font-medium tabular-nums",
                              row.balance < 0 ? "text-rose-700" : "text-foreground",
                            )}
                          >
                            {row.balance < 0 ? "-" : ""}€{Math.abs(row.balance).toLocaleString()}
                          </TableCell>

                          <TableCell>
                            <div className="space-y-0.5 text-[11px] text-muted-foreground">
                              <p className="font-medium text-foreground capitalize">
                                {row.month} {row.day} · {row.contact}
                              </p>
                              <p className="tabular-nums">
                                Call #{row.campaign} ·{" "}
                                {row.pdays === -1
                                  ? "New prospect"
                                  : `Prior: ${row.poutcome} (${row.pdays}d)`}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs tabular-nums">
                                <span className="font-semibold text-foreground">{pct.toFixed(1)}%</span>
                                <span className="text-[10px] text-muted-foreground">
                                  raw {(row.rawScore * 100).toFixed(0)}%
                                </span>
                              </div>
                              <Progress
                                value={pct}
                                className="h-1.5 bg-muted"
                              />
                            </div>
                          </TableCell>

                          <TableCell>
                            <PriorityBadge tier={row.tier} size="sm" />
                          </TableCell>

                          <TableCell className="pr-4 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRowClick(row);
                              }}
                              className="h-7 gap-1 px-2.5 text-xs text-primary hover:bg-primary/10 hover:text-primary"
                            >
                              <Eye className="size-3.5" />
                              Inspect
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 py-3 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Showing{" "}
                <strong className="font-medium text-foreground">
                  {filteredRows.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredRows.length)}
                </strong>{" "}
                of <strong className="font-medium text-foreground">{filteredRows.length.toLocaleString()}</strong>{" "}
                leads
              </span>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 gap-1 px-2.5 text-xs"
                >
                  <ChevronLeft className="size-3.5" />
                  Prev
                </Button>
                <span className="px-2 text-xs tabular-nums">
                  Page {safePage} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 gap-1 px-2.5 text-xs"
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Slide-Over Sheet: Lead Profile & Live On-Demand SHAP Explanation */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="inset-y-auto top-4 right-4 max-h-[860px] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border border-border bg-background p-0 shadow-2xl sm:max-w-xl"
        >
          {selectedRow && (
            <div ref={sheetHeaderRef} className="flex flex-col">
              <SheetHeader className="sticky top-0 z-10 border-b border-border bg-card/95 px-6 py-5 backdrop-blur-xs">
                <div className="flex items-center justify-between gap-3 pr-10">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs tabular-nums">
                      Rank #{selectedRow.rank}
                    </Badge>
                    <PriorityBadge tier={selectedRow.tier} size="sm" />
                  </div>
                  <span className="font-[var(--font-display)] text-2xl font-semibold text-foreground tabular-nums">
                    {(selectedRow.probability * 100).toFixed(1)}%
                  </span>
                </div>
                <SheetTitle className="mt-2 text-base font-semibold capitalize">
                  {selectedRow.job === "admin." ? "Admin" : selectedRow.job} · Age {selectedRow.age}
                </SheetTitle>
                <SheetDescription className="text-xs">
                  Source row #{selectedRow.sourceRow} · Calibrated conversion score &amp; live SHAP attribution
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-5 p-6">
                {/* Action Guidance */}
                {activeExplanationMatches && rowExplanation?.guidance && (
                  <div
                    className={cn(
                      "rounded-xl border p-3.5",
                      selectedRow.tier === "High"
                        ? "border-[var(--tier-high-border)] bg-[var(--tier-high-bg)]/65"
                        : selectedRow.tier === "Medium"
                          ? "border-[var(--tier-medium-border)] bg-[var(--tier-medium-bg)]/65"
                          : "border-border bg-card",
                    )}
                  >
                    <p className="text-xs font-semibold text-foreground">{rowExplanation.guidance.headline}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {rowExplanation.guidance.detail}
                    </p>
                  </div>
                )}

                {/* Customer Profile Snapshot */}
                <div>
                  <h4 className="mb-2.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Customer Snapshot (15 Pre-Call Inputs)
                  </h4>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {[
                      ["Balance", `${selectedRow.balance < 0 ? "-" : ""}€${Math.abs(selectedRow.balance).toLocaleString()}`],
                      ["Marital", selectedRow.marital],
                      ["Education", selectedRow.education],
                      ["Housing Loan", selectedRow.housing],
                      ["Personal Loan", selectedRow.loan],
                      ["Default", selectedRow.default],
                      ["Contact", selectedRow.contact],
                      ["Scheduled", `${selectedRow.month.toUpperCase()} ${selectedRow.day}`],
                      ["Campaign Calls", `#${selectedRow.campaign}`],
                      ["Prior Outcome", selectedRow.poutcome],
                      ["Days Since Prior", selectedRow.pdays === -1 ? "Never (-1)" : `${selectedRow.pdays}d`],
                      ["Prior Touches", String(selectedRow.previous)],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-lg border border-border bg-card px-3 py-2">
                        <p className="text-[10px] font-medium text-muted-foreground uppercase">{k}</p>
                        <p className="mt-0.5 truncate text-xs font-semibold text-foreground capitalize tabular-nums">
                          {v}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* Live SHAP Drivers */}
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      Live SHAP Score Drivers
                    </h4>
                    <span className="text-[11px] text-muted-foreground">
                      via <code className="font-mono">mcp_utils.shap_contributions</code>
                    </span>
                  </div>

                  {isRowLoading || !activeExplanationMatches ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card py-10 text-xs text-muted-foreground">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span>Computing exact SHAP attributions for lead #{selectedRow.rank}...</span>
                    </div>
                  ) : (
                    <ShapDriversChart
                      drivers={rowExplanation?.drivers ?? []}
                      baseValue={rowExplanation?.baseValue}
                      maxItems={8}
                      compact
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
