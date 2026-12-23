import * as React from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import { ScoreHeader } from "@/components/ScoreHeader";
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
  onInspectRow,
}: BatchPrioritizerViewProps) {
  const [tierFilter, setTierFilter] = React.useState<"All" | PriorityTier>("All");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [sortKey, setSortKey] = React.useState<SortKey>("rank");
  const [sortAsc, setSortAsc] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [selectedRow, setSelectedRow] = React.useState<BatchRow | null>(null);
  const [showRejected, setShowRejected] = React.useState(false);
  const sheetHeaderRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setPage(1);
  }, [batchResult?.filename, tierFilter, searchQuery, sortKey, sortAsc]);

  React.useEffect(() => {
    if (sheetOpen) {
      const id = window.requestAnimationFrame(() => {
        sheetHeaderRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [sheetOpen, selectedRow?.rowIdx]);

  const rows = batchResult?.rows ?? [];
  const kpis = batchResult?.kpis;
  const isCustomUpload = Boolean(batchResult && batchResult.filename !== "sample_leads.csv");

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
    return [...list].sort((a, b) => {
      const diff = Number(a[sortKey]) - Number(b[sortKey]);
      return sortAsc ? diff : -diff;
    });
  }, [rows, tierFilter, searchQuery, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(key === "rank");
    }
  };

  const handleFileUpload = (filename: string, csvText: string) => {
    setUploadOpen(false);
    setSheetOpen(false);
    setSelectedRow(null);
    onUploadCsv(filename, csvText);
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
    <div className={cn("flex flex-col", sheetOpen && "min-h-[840px]")}>
      {/* Compact Top Toolbar */}
      <div className="flex flex-col gap-3 border-b border-zinc-200 px-6 py-5 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-950">Campaign Queue</h1>
            {isBatchLoading && <Loader2 className="size-3.5 animate-spin text-zinc-500" />}
          </div>
          <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
            {batchResult
              ? `${batchResult.filename} · ${(batchResult.validRows ?? 0).toLocaleString()} scored leads · delimiter "${batchResult.separator ?? ","}"`
              : "Ranked pre-call contact list sorted by calibrated acceptance probability"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 border-zinc-200 bg-white px-3 text-xs text-zinc-800 hover:bg-zinc-50"
              >
                <Upload className="size-3.5" />
                Upload CSV
              </Button>
            </DialogTrigger>
            <DialogContent className="border-zinc-200 bg-white sm:max-w-lg">
              <DialogHeader>
                <DialogTitle className="text-base font-semibold text-zinc-950">
                  Upload Campaign Leads CSV
                </DialogTitle>
                <DialogDescription className="text-xs text-zinc-500">
                  Drop a comma- or semicolon-delimited export containing the 15 pre-call features.
                </DialogDescription>
              </DialogHeader>
              <CsvDropzone onFileSelected={handleFileUpload} isLoading={isBatchLoading} />
            </DialogContent>
          </Dialog>

          {isCustomUpload && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBatchLoading}
              onClick={() => {
                setSheetOpen(false);
                setSelectedRow(null);
                onLoadDemo();
              }}
              className="h-8 gap-1.5 px-2.5 text-xs text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
            >
              <RotateCcw className="size-3.5" />
              Reset to Demo
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            disabled={!batchResult?.ok || !batchResult.exportCsv}
            onClick={handleDownloadCsv}
            className="h-8 gap-1.5 bg-zinc-900 px-3.5 text-xs text-white hover:bg-zinc-800"
          >
            <Download className="size-3.5" />
            Download Prioritized CSV
          </Button>
        </div>
      </div>

      {/* Flat 4-Column Hairline KPI Strip (Zero Nested Boxes, Zero Fake Sparklines) */}
      {batchResult?.ok && kpis && (
        <section
          aria-label="Campaign metrics"
          className="grid grid-cols-2 divide-y divide-zinc-200 border-b border-zinc-200 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
        >
          <div className="px-6 py-4 lg:px-8">
            <p className="text-[11px] font-medium text-zinc-500">Valid Leads</p>
            <p className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
              {kpis.validLeads.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
              {(batchResult.rejectedRowsCount ?? 0) === 0
                ? `100% valid of ${(batchResult.totalRawRows ?? kpis.validLeads).toLocaleString()}`
                : `${batchResult.rejectedRowsCount} rejected of ${batchResult.totalRawRows}`}
            </p>
          </div>

          <div className="px-6 py-4 lg:px-8">
            <p className="text-[11px] font-medium text-zinc-500">High-Priority Queue</p>
            <div className="mt-1 flex items-baseline gap-2">
              <p className="font-[var(--font-display)] text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                {kpis.highPriorityLeads.toLocaleString()}
              </p>
              <span className="text-xs font-medium text-[var(--sem-high)] tabular-nums">
                {(kpis.highPriorityShare * 100).toFixed(1)}%
              </span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
              Threshold ≥ {(metadata.thresholds.high * 100).toFixed(1)}%
            </p>
          </div>

          <div className="px-6 py-4 lg:px-8">
            <p className="text-[11px] font-medium text-zinc-500">Mean Propensity</p>
            <p className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
              {(kpis.avgProbability * 100).toFixed(1)}%
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
              Top 10% avg: {(kpis.top10AvgProbability * 100).toFixed(1)}% · ~{kpis.expectedConversionsTotal.toFixed(1)} accepts
            </p>
          </div>

          <div className="px-6 py-4 lg:px-8">
            <p className="text-[11px] font-medium text-zinc-500">Expected Top-10% Lift</p>
            <div className="mt-1 flex items-baseline gap-2">
              <p className="font-[var(--font-display)] text-2xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                {kpis.estimatedLift10.toFixed(2)}×
              </p>
              <span
                className={cn(
                  "text-xs font-medium tabular-nums",
                  kpis.estimatedLift10 >= 2.0 ? "text-[var(--sem-high)]" : "text-[var(--sem-medium)]",
                )}
              >
                {(kpis.estimatedCapture10 * 100).toFixed(1)}% capture
              </span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
              Dialing top {kpis.top10Count} ranked leads
            </p>
          </div>
        </section>
      )}

      {/* Validation & Leakage Guard Notice Strip */}
      {batchResult && (
        <div className="space-y-3 px-6 pt-4 lg:px-8">
          {!batchResult.ok && (
            <Alert variant="destructive" className="rounded-md border-rose-200 bg-rose-50/70 text-rose-950">
              <ShieldAlert className="size-4" />
              <AlertTitle className="text-xs font-semibold">Batch Validation Failed</AlertTitle>
              <AlertDescription className="text-xs">{batchResult.errors.join(" · ")}</AlertDescription>
            </Alert>
          )}

          {batchResult.ok &&
            ((batchResult.ignoredColumns && batchResult.ignoredColumns.length > 0) ||
              (batchResult.rejectedRowsCount ?? 0) > 0 ||
              batchResult.warnings.length > 0 ||
              batchResult.truncatedNotice) && (
              <div className="rounded-md border border-zinc-200 bg-zinc-50/70 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium text-zinc-900">
                    <Info className="size-3.5 text-zinc-500" />
                    <span>
                      Validation audit · delimiter{" "}
                      <code className="rounded bg-zinc-200/70 px-1 py-0.2 font-mono text-[11px]">
                        {batchResult.separator}
                      </code>
                    </span>
                  </div>

                  {(batchResult.rejectedRowsCount ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowRejected((v) => !v)}
                      className="text-xs font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-600"
                    >
                      {showRejected ? "Hide" : "View"} {batchResult.rejectedRowsCount} rejected row(s)
                    </button>
                  )}
                </div>

                <div className="mt-1.5 space-y-1 text-zinc-600">
                  {batchResult.ignoredColumns && batchResult.ignoredColumns.length > 0 && (
                    <p className="font-medium text-zinc-800">
                      Leakage guard stripped column(s):{" "}
                      {batchResult.ignoredColumns.map((c) => (
                        <code
                          key={c}
                          className="mx-0.5 rounded bg-zinc-200/70 px-1 py-0.2 font-mono text-[11px] text-zinc-900"
                        >
                          {c}
                        </code>
                      ))}
                    </p>
                  )}
                  {batchResult.warnings.map((w, idx) => (
                    <p key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[var(--sem-medium)]" />
                      <span>{w}</span>
                    </p>
                  ))}
                  {batchResult.truncatedNotice && <p>{batchResult.truncatedNotice}</p>}
                </div>
              </div>
            )}

          {showRejected && batchResult.rejectedPreview && batchResult.rejectedPreview.length > 0 && (
            <div className="overflow-hidden rounded-md border border-rose-200 bg-rose-50/30">
              <div className="border-b border-rose-200/70 px-4 py-2 text-xs font-semibold text-rose-950">
                Rejected Rows (up to 50)
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-24 text-xs">CSV Line</TableHead>
                    <TableHead className="text-xs">Age / Job / Month</TableHead>
                    <TableHead className="text-xs">Validation Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batchResult.rejectedPreview.map((r) => (
                    <TableRow key={r.rowNumber}>
                      <TableCell className="text-xs font-medium tabular-nums">Line {r.rowNumber}</TableCell>
                      <TableCell className="text-xs text-zinc-600">
                        {r.age} · {r.job} · {r.month}
                      </TableCell>
                      <TableCell className="text-xs text-[var(--sem-neg)]">{r.problem}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* Filter Segmented Control + Search + Full-Width Hairline Data Table */}
      {batchResult?.ok && kpis && (
        <div className="mt-4 flex flex-col">
          <div className="flex flex-col gap-3 px-6 pb-3 sm:flex-row sm:items-center sm:justify-between lg:px-8">
            <div
              role="group"
              aria-label="Filter by priority tier"
              className="inline-flex w-fit items-center rounded-md border border-zinc-200 bg-zinc-50 p-0.5"
            >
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
                    aria-pressed={active}
                    onClick={() => setTierFilter(item.key)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium transition-colors tabular-nums",
                      active
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-600 hover:text-zinc-950",
                    )}
                  >
                    <span>{item.key}</span>
                    <span className={cn("text-[10px]", active ? "text-zinc-300" : "text-zinc-400")}>
                      {item.count.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search job, month, outcome..."
                className="h-8 rounded-md border-zinc-200 pl-8 text-xs"
                aria-label="Search ranked leads"
              />
            </div>
          </div>

          <div className="overflow-x-auto border-y border-zinc-200">
            <Table>
              <TableHeader>
                <TableRow className="bg-zinc-50/70 hover:bg-zinc-50/70">
                  <TableHead className="w-20 pl-6 lg:pl-8">
                    <button
                      type="button"
                      onClick={() => handleSort("rank")}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase hover:text-zinc-900"
                    >
                      Rank
                      <ArrowUpDown className="size-3" />
                    </button>
                  </TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => handleSort("age")}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase hover:text-zinc-900"
                    >
                      Customer Profile
                      <ArrowUpDown className="size-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("balance")}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase hover:text-zinc-900"
                    >
                      Balance
                      <ArrowUpDown className="size-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Campaign Context
                  </TableHead>
                  <TableHead className="w-44">
                    <button
                      type="button"
                      onClick={() => handleSort("probability")}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase hover:text-zinc-900"
                    >
                      Propensity
                      <ArrowUpDown className="size-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Priority
                  </TableHead>
                  <TableHead className="w-24 pr-6 text-right text-[11px] font-semibold tracking-wider text-zinc-500 uppercase lg:pr-8">
                    SHAP
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {pagedRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-xs text-zinc-500">
                      No leads match the current filter and search query.
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedRows.map((row) => {
                    const pct = row.probability * 100;
                    const isSelected = selectedRow?.rowIdx === row.rowIdx && sheetOpen;
                    const barFill =
                      row.tier === "High"
                        ? "bg-[var(--sem-high)]"
                        : row.tier === "Medium"
                          ? "bg-[var(--sem-medium)]"
                          : "bg-zinc-400";

                    return (
                      <TableRow
                        key={row.rowIdx}
                        onClick={() => handleRowClick(row)}
                        className={cn(
                          "cursor-pointer border-zinc-100 transition-colors",
                          isSelected ? "bg-zinc-100/80" : "hover:bg-zinc-50/90",
                        )}
                      >
                        <TableCell className="pl-6 font-mono text-xs font-medium text-zinc-900 tabular-nums lg:pl-8">
                          #{row.rank}
                        </TableCell>

                        <TableCell>
                          <div className="space-y-0.5">
                            <p className="text-xs font-medium text-zinc-900 capitalize">
                              {row.job === "admin." ? "Admin" : row.job} · {row.age} yrs
                            </p>
                            <p className="text-[11px] text-zinc-500 capitalize">
                              {row.marital} · {row.education}
                              {row.housing === "yes" ? " · Mortgage" : ""}
                              {row.loan === "yes" ? " · Loan" : ""}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell
                          className={cn(
                            "text-right font-mono text-xs font-medium tabular-nums",
                            row.balance < 0 ? "text-[var(--sem-neg)]" : "text-zinc-900",
                          )}
                        >
                          {row.balance < 0 ? "-" : ""}€{Math.abs(row.balance).toLocaleString()}
                        </TableCell>

                        <TableCell>
                          <div className="space-y-0.5 text-[11px] text-zinc-500">
                            <p className="font-medium text-zinc-800 capitalize">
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
                          <div className="space-y-1.5">
                            <div className="flex items-baseline justify-between text-xs tabular-nums">
                              <span className="font-semibold text-zinc-950">{pct.toFixed(1)}%</span>
                              <span className="text-[10px] text-zinc-400">
                                raw {(row.rawScore * 100).toFixed(0)}%
                              </span>
                            </div>
                            <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-100">
                              <div
                                className={cn("h-full rounded-full", barFill)}
                                style={{ width: `${Math.max(pct, 2)}%` }}
                              />
                            </div>
                          </div>
                        </TableCell>

                        <TableCell>
                          <PriorityBadge tier={row.tier} size="sm" />
                        </TableCell>

                        <TableCell className="pr-6 text-right lg:pr-8">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRowClick(row);
                            }}
                            className="inline-flex h-7 items-center rounded-md px-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950"
                          >
                            Inspect
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Flat Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-xs text-zinc-500 lg:px-8">
            <span className="tabular-nums">
              Showing{" "}
              <strong className="font-medium text-zinc-900">
                {filteredRows.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredRows.length)}
              </strong>{" "}
              of <strong className="font-medium text-zinc-900">{filteredRows.length.toLocaleString()}</strong> leads
            </span>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 gap-1 border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 hover:bg-zinc-50"
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <span className="px-2 text-xs tabular-nums">
                {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 gap-1 border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 hover:bg-zinc-50"
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Sheet: Customer Snapshot + Live On-Demand SHAP Drivers */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="inset-y-auto top-4 right-4 max-h-[820px] w-[calc(100%-2rem)] overflow-y-auto rounded-lg border border-zinc-200 bg-white p-0 shadow-xl sm:max-w-xl"
        >
          {selectedRow && (
            <div ref={sheetHeaderRef} className="flex flex-col">
              <SheetHeader className="sticky top-0 z-10 border-b border-zinc-200 bg-white/95 px-6 py-4 backdrop-blur-xs">
                <div className="flex items-center gap-2 pr-10">
                  <span className="font-mono text-xs font-medium text-zinc-500 tabular-nums">
                    RANK #{selectedRow.rank}
                  </span>
                  <span className="text-zinc-300">/</span>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    Source row #{selectedRow.sourceRow}
                  </span>
                </div>
                <SheetTitle className="mt-1 text-base font-semibold text-zinc-950 capitalize">
                  {selectedRow.job === "admin." ? "Admin" : selectedRow.job} · Age {selectedRow.age}
                </SheetTitle>
                <SheetDescription className="sr-only">
                  Calibrated conversion propensity and live SHAP attribution for ranked lead #{selectedRow.rank}
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-6 p-6">
                <ScoreHeader
                  probability={selectedRow.probability}
                  rawScore={selectedRow.rawScore}
                  tier={selectedRow.tier}
                  highThreshold={metadata.thresholds.high}
                  mediumThreshold={metadata.thresholds.medium}
                  f1Threshold={metadata.thresholds.f1_optimal}
                  guidance={activeExplanationMatches ? rowExplanation?.guidance : undefined}
                  compact
                />

                {/* Flat Hairline Customer Attributes Grid */}
                <section className="space-y-2.5 border-t border-zinc-200 pt-5">
                  <h4 className="text-[11px] font-semibold tracking-[0.07em] text-zinc-500 uppercase">
                    Pre-Call Profile
                  </h4>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-3">
                    {[
                      ["Balance", `${selectedRow.balance < 0 ? "-" : ""}€${Math.abs(selectedRow.balance).toLocaleString()}`],
                      ["Marital", selectedRow.marital],
                      ["Education", selectedRow.education],
                      ["Housing Loan", selectedRow.housing],
                      ["Personal Loan", selectedRow.loan],
                      ["Credit Default", selectedRow.default],
                      ["Channel", selectedRow.contact],
                      ["Scheduled", `${selectedRow.month.toUpperCase()} ${selectedRow.day}`],
                      ["Campaign Calls", `#${selectedRow.campaign}`],
                      ["Prior Outcome", selectedRow.poutcome],
                      ["Days Since Prior", selectedRow.pdays === -1 ? "Never (-1)" : `${selectedRow.pdays}d`],
                      ["Prior Touches", String(selectedRow.previous)],
                    ].map(([k, v]) => (
                      <div key={k} className="border-b border-zinc-100 pb-1.5">
                        <dt className="text-[10px] font-medium text-zinc-400 uppercase">{k}</dt>
                        <dd className="mt-0.5 truncate font-medium text-zinc-900 capitalize tabular-nums">
                          {v}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>

                {/* Live SHAP Drivers */}
                <section className="space-y-3 border-t border-zinc-200 pt-5">
                  <div className="flex items-baseline justify-between">
                    <h4 className="text-[11px] font-semibold tracking-[0.07em] text-zinc-500 uppercase">
                      Live SHAP Score Drivers
                    </h4>
                    <span className="font-mono text-[10px] text-zinc-400">
                      mcp_utils.shap_contributions
                    </span>
                  </div>

                  {isRowLoading || !activeExplanationMatches ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs text-zinc-500">
                      <Loader2 className="size-4 animate-spin text-zinc-900" />
                      <span>Computing exact SHAP attributions for rank #{selectedRow.rank}...</span>
                    </div>
                  ) : (
                    <ShapDriversChart
                      drivers={rowExplanation?.drivers ?? []}
                      baseValue={rowExplanation?.baseValue}
                      maxItems={8}
                      compact
                    />
                  )}
                </section>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
