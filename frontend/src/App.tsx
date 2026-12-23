import * as React from "react";
import { Streamlit, type RenderData } from "streamlit-component-lib";
import { FileBarChart2, Layers, Loader2, ShieldCheck, Sliders } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SingleScorerView } from "@/components/SingleScorerView";
import { BatchPrioritizerView } from "@/components/BatchPrioritizerView";
import { ModelCardView } from "@/components/ModelCardView";
import type { HostPayload, RawLead } from "@/types";

type ActiveTab = "single" | "batch" | "governance";

interface PendingAction {
  requestId: string;
  kind: "single" | "batch" | "row";
}

function BrandMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="8" fill="#0F766E" />
      <path
        d="M7.5 18.5V12.5M14 18.5V8.5M20.5 18.5V14.5"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="14" cy="8.5" r="1.5" fill="#A7F3D0" />
    </svg>
  );
}

export default function App() {
  const [payload, setPayload] = React.useState<HostPayload | null>(null);
  const [activeTab, setActiveTab] = React.useState<ActiveTab>("single");
  const [pending, setPending] = React.useState<PendingAction | null>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const lastSentHeightRef = React.useRef<number>(0);
  const reqSeqRef = React.useRef(0);

  // Connect bidirectionally to Streamlit host
  React.useEffect(() => {
    const onRender = (event: Event) => {
      const renderEvent = event as CustomEvent<RenderData>;
      const incoming = renderEvent.detail?.args?.payload as HostPayload | undefined;
      if (incoming) {
        setPayload(incoming);
        setPending((curr) =>
          curr && incoming.lastRequestId === curr.requestId ? null : curr,
        );
      }
    };

    Streamlit.events.addEventListener(Streamlit.RENDER_EVENT, onRender);
    Streamlit.setComponentReady();
    Streamlit.setFrameHeight();

    return () => {
      Streamlit.events.removeEventListener(Streamlit.RENDER_EVENT, onRender);
    };
  }, []);

  // Smooth iframe height synchronization via ResizeObserver.
  // IMPORTANT: rootRef must NOT use `min-h-screen` (100vh), which would create a feedback loop inside an iframe.
  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    let rafId = 0;
    const syncHeight = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const measured = Math.ceil(el.getBoundingClientRect().height);
        const nextHeight = Math.max(760, measured);
        if (Math.abs(nextHeight - lastSentHeightRef.current) > 2) {
          lastSentHeightRef.current = nextHeight;
          Streamlit.setFrameHeight(nextHeight);
        }
      });
    };

    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    window.addEventListener("resize", syncHeight);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("resize", syncHeight);
    };
  }, [activeTab, payload]);

  const dispatch = React.useCallback(
    (kind: PendingAction["kind"], action: Record<string, unknown>) => {
      reqSeqRef.current += 1;
      const requestId = `req_${Date.now()}_${reqSeqRef.current}`;
      setPending({ requestId, kind });
      Streamlit.setComponentValue({ ...action, requestId });
    },
    [],
  );

  const handleScoreLead = React.useCallback(
    (lead: RawLead) => dispatch("single", { type: "score_single", lead }),
    [dispatch],
  );

  const handleUploadCsv = React.useCallback(
    (filename: string, csvText: string) =>
      dispatch("batch", { type: "score_batch", filename, csvText }),
    [dispatch],
  );

  const handleLoadDemo = React.useCallback(
    () => dispatch("batch", { type: "load_demo_batch" }),
    [dispatch],
  );

  const handleClearBatch = React.useCallback(
    () => dispatch("batch", { type: "clear_batch" }),
    [dispatch],
  );

  const handleInspectRow = React.useCallback(
    (rowIdx: number) => dispatch("row", { type: "explain_batch_row", rowIdx }),
    [dispatch],
  );

  if (!payload) {
    return (
      <div
        ref={rootRef}
        className="flex min-h-[760px] flex-col items-center justify-center gap-3 bg-background text-muted-foreground"
      >
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm font-medium text-foreground">
          Initializing Marketing Conversion Prioritizer...
        </p>
        <p className="text-xs">Loading calibrated pipeline and SHAP explainer</p>
      </div>
    );
  }

  const { metadata, personas, singleLead, singleResult, batchResult, rowExplanation } = payload;

  return (
    <TooltipProvider delayDuration={180}>
      <div ref={rootRef} className="w-full bg-background pb-4 text-foreground">
        {/* Executive Institutional Header */}
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 pt-5 pb-0 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <BrandMark />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                      Marketing Conversion Prioritizer
                    </h1>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--tier-high-border)] bg-[var(--tier-high-bg)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--tier-high)] uppercase">
                      <span className="size-1.5 rounded-full bg-[var(--tier-high)]" />
                      Live Calibrated Model
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Pre-call propensity scoring, ranked outbound campaign prioritization, and SHAP explainability
                  </p>
                </div>
              </div>

              {/* Compact Executive Model Readout */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/45 px-3 py-1.5 tabular-nums">
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase">Test AUC</span>
                    <p className="font-semibold text-foreground">
                      {metadata.metrics.test.roc_auc.toFixed(3)}
                    </p>
                  </div>
                  <div className="h-6 w-px bg-border" />
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase">High Cutoff</span>
                    <p className="font-semibold text-[var(--tier-high)]">
                      ≥{(metadata.thresholds.high * 100).toFixed(1)}%
                    </p>
                  </div>
                  <div className="h-6 w-px bg-border" />
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase">Pipeline</span>
                    <p className="font-semibold text-foreground">LogReg · Isotonic</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Top Navigation Tabs */}
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ActiveTab)}>
              <TabsList className="h-auto w-full justify-start gap-1 rounded-none bg-transparent p-0">
                <TabsTrigger
                  value="single"
                  className="relative h-10 gap-2 rounded-none border-b-2 border-transparent bg-transparent px-3.5 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
                >
                  <Sliders className="size-3.5" />
                  <span>Single Customer Scorer</span>
                </TabsTrigger>

                <TabsTrigger
                  value="batch"
                  className="relative h-10 gap-2 rounded-none border-b-2 border-transparent bg-transparent px-3.5 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
                >
                  <Layers className="size-3.5" />
                  <span>Batch Campaign Prioritizer</span>
                  {batchResult?.ok && batchResult.kpis && (
                    <span className="ml-0.5 rounded-full bg-primary/10 px-1.5 py-0.2 text-[10px] font-semibold text-primary tabular-nums">
                      {batchResult.kpis.validLeads.toLocaleString()}
                    </span>
                  )}
                </TabsTrigger>

                <TabsTrigger
                  value="governance"
                  className="relative h-10 gap-2 rounded-none border-b-2 border-transparent bg-transparent px-3.5 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
                >
                  <ShieldCheck className="size-3.5" />
                  <span>Model Card &amp; Governance</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </header>

        {/* Active View Surface */}
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ActiveTab)}>
            <TabsContent value="single" className="mt-0 focus-visible:outline-none">
              <SingleScorerView
                lead={singleLead}
                result={singleResult}
                personas={personas}
                metadata={metadata}
                isScoring={pending?.kind === "single"}
                onScoreLead={handleScoreLead}
              />
            </TabsContent>

            <TabsContent value="batch" className="mt-0 focus-visible:outline-none">
              <BatchPrioritizerView
                batchResult={batchResult}
                rowExplanation={rowExplanation}
                metadata={metadata}
                isBatchLoading={pending?.kind === "batch"}
                isRowLoading={pending?.kind === "row"}
                onUploadCsv={handleUploadCsv}
                onLoadDemo={handleLoadDemo}
                onClearBatch={handleClearBatch}
                onInspectRow={handleInspectRow}
              />
            </TabsContent>

            <TabsContent value="governance" className="mt-0 focus-visible:outline-none">
              <ModelCardView metadata={metadata} />
            </TabsContent>
          </Tabs>
        </main>

        {/* Quiet Institutional Footer */}
        <footer className="mt-4 border-t border-border/80 bg-card/60">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-[11px] text-muted-foreground sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              <FileBarChart2 className="size-3.5 text-primary" />
              <span>
                Marketing Conversion Prioritizer · UCI Bank Marketing ({metadata.dataset.total_rows.toLocaleString()} records) ·{" "}
                <code className="font-mono">mcp_utils.py</code> verified pipeline
              </span>
            </div>
            <span className="tabular-nums">
              SEED={metadata.seed} · Zero post-call leakage (<code className="font-mono">duration</code> excluded)
            </span>
          </div>
        </footer>
      </div>
    </TooltipProvider>
  );
}
