import * as React from "react";
import { Streamlit, type RenderData } from "streamlit-component-lib";
import { ListOrdered, Loader2, ShieldCheck, Sliders } from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SingleScorerView } from "@/components/SingleScorerView";
import { BatchPrioritizerView } from "@/components/BatchPrioritizerView";
import { ModelCardView } from "@/components/ModelCardView";
import { cn } from "@/lib/utils";
import type { HostPayload, RawLead } from "@/types";

type ActiveView = "single" | "batch" | "governance";

interface PendingAction {
  requestId: string;
  kind: "single" | "batch" | "row";
}

export default function App() {
  const [payload, setPayload] = React.useState<HostPayload | null>(null);
  const [activeView, setActiveView] = React.useState<ActiveView>("single");
  const [pending, setPending] = React.useState<PendingAction | null>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const lastSentHeightRef = React.useRef<number>(0);
  const reqSeqRef = React.useRef(0);

  // Bidirectional Streamlit host handshake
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
    Streamlit.setFrameHeight(860);

    return () => {
      Streamlit.events.removeEventListener(Streamlit.RENDER_EVENT, onRender);
    };
  }, []);

  // Deterministic ResizeObserver height sync (never uses 100vh on observed node; prevents top/bottom clipping)
  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    let rafId = 0;
    const syncHeight = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const measured = Math.ceil(el.getBoundingClientRect().height);
        const nextHeight = Math.max(820, measured + 8);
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
  }, [activeView, payload]);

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

  const handleInspectRow = React.useCallback(
    (rowIdx: number) => dispatch("row", { type: "explain_batch_row", rowIdx }),
    [dispatch],
  );

  if (!payload) {
    return (
      <div
        ref={rootRef}
        className="flex min-h-[820px] flex-col items-center justify-center gap-2.5 bg-white text-zinc-500"
      >
        <Loader2 className="size-5 animate-spin text-zinc-900" />
        <p className="text-xs font-medium text-zinc-900">Loading Conversion Prioritizer...</p>
      </div>
    );
  }

  const { metadata, personas, singleLead, singleResult, batchResult, rowExplanation } = payload;
  const queueCount = batchResult?.ok && batchResult.kpis ? batchResult.kpis.validLeads : null;

  const navItems: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | null;
  }> = [
    { id: "single", label: "Lead Scorer", icon: Sliders },
    {
      id: "batch",
      label: "Campaign Queue",
      icon: ListOrdered,
      badge: queueCount !== null ? queueCount.toLocaleString() : null,
    },
    { id: "governance", label: "Model & Governance", icon: ShieldCheck },
  ];

  return (
    <TooltipProvider delayDuration={180}>
      <div
        ref={rootRef}
        className="flex w-full flex-col bg-white text-zinc-950 lg:min-h-[820px] lg:flex-row"
      >
        {/* Mobile / Tablet Compact Top Bar (< lg) */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-[#f8f9fa] px-4 py-3 lg:hidden">
          <div>
            <span className="font-mono text-[10px] tracking-[0.08em] text-zinc-400 uppercase">
              Propensity / v1
            </span>
            <p className="text-sm font-semibold tracking-tight text-zinc-950">
              Conversion Prioritizer
            </p>
          </div>
          <nav aria-label="Primary navigation" className="flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950",
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Desktop Fixed Slim Sidebar Rail (232px) */}
        <aside className="hidden w-[232px] shrink-0 flex-col justify-between border-r border-zinc-200 bg-[#f8f9fa] lg:flex">
          <div className="flex flex-col">
            {/* Minimalist Typographic Wordmark (Zero icon box, zero pulsing pill) */}
            <div className="border-b border-zinc-200 px-5 py-5">
              <p className="font-mono text-[10px] font-medium tracking-[0.1em] text-zinc-400 uppercase">
                Propensity / v1
              </p>
              <p className="mt-1 font-[var(--font-display)] text-[15px] font-semibold tracking-tight text-zinc-950">
                Conversion Prioritizer
              </p>
            </div>

            {/* Primary Navigation */}
            <nav aria-label="Workspace navigation" className="space-y-0.5 px-3 py-4">
              <p className="px-2.5 pb-2 text-[10px] font-semibold tracking-[0.08em] text-zinc-400 uppercase">
                Workspace
              </p>
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setActiveView(item.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] transition-colors",
                      active
                        ? "bg-white font-medium text-zinc-950 ring-1 ring-zinc-200/90"
                        : "font-normal text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-950",
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={cn(
                          "size-4",
                          active ? "text-zinc-950" : "text-zinc-400",
                        )}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && (
                      <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Quiet Bottom Metadata Block */}
          <div className="border-t border-zinc-200 px-5 py-4 text-[11px] text-zinc-500">
            <p className="font-mono text-[10px] font-semibold tracking-[0.06em] text-zinc-400 uppercase">
              Active Pipeline
            </p>
            <p className="mt-1.5 font-medium text-zinc-900">
              LogReg · Isotonic · AUC {metadata.metrics.test.roc_auc.toFixed(3)}
            </p>
            <div className="mt-2 space-y-1 text-[11px] text-zinc-500 tabular-nums">
              <div className="flex justify-between">
                <span>High tier</span>
                <span className="font-mono text-zinc-700">
                  ≥ {(metadata.thresholds.high * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span>Medium tier</span>
                <span className="font-mono text-zinc-700">
                  ≥ {(metadata.thresholds.medium * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span>Leakage guard</span>
                <span className="font-mono text-zinc-700">Pre-call only</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="min-w-0 flex-1 bg-white pb-6">
          {activeView === "single" && (
            <SingleScorerView
              lead={singleLead}
              result={singleResult}
              personas={personas}
              metadata={metadata}
              isScoring={pending?.kind === "single"}
              onScoreLead={handleScoreLead}
            />
          )}

          {activeView === "batch" && (
            <BatchPrioritizerView
              batchResult={batchResult}
              rowExplanation={rowExplanation}
              metadata={metadata}
              isBatchLoading={pending?.kind === "batch"}
              isRowLoading={pending?.kind === "row"}
              onUploadCsv={handleUploadCsv}
              onLoadDemo={handleLoadDemo}
              onInspectRow={handleInspectRow}
            />
          )}

          {activeView === "governance" && <ModelCardView metadata={metadata} />}
        </main>
      </div>
    </TooltipProvider>
  );
}
