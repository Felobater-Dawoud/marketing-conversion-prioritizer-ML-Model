import * as React from "react";
import {
  AlertTriangle,
  HelpCircle,
  Loader2,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ScoreHeader } from "@/components/ScoreHeader";
import { ShapDriversChart } from "@/components/ShapDriversChart";
import { cn } from "@/lib/utils";
import type { Metadata, Persona, RawLead, SingleResult } from "@/types";

interface SingleScorerViewProps {
  lead: RawLead;
  result: SingleResult;
  personas: Persona[];
  metadata: Metadata;
  isScoring: boolean;
  onScoreLead: (lead: RawLead) => void;
}

const MONTH_LABELS: Record<string, string> = {
  jan: "January",
  feb: "February",
  mar: "March",
  apr: "April",
  may: "May",
  jun: "June",
  jul: "July",
  aug: "August",
  sep: "September",
  oct: "October",
  nov: "November",
  dec: "December",
};

const DAYS_IN_MONTH: Record<string, number> = {
  jan: 31,
  feb: 29,
  mar: 31,
  apr: 30,
  may: 31,
  jun: 30,
  jul: 31,
  aug: 31,
  sep: 30,
  oct: 31,
  nov: 30,
  dec: 31,
};

const MONTHS_ORDERED = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

const PRESET_SHORT_LABELS: Record<string, string> = {
  high_loyal: "Loyal Subscriber",
  mid_active: "Active Salaried",
  low_cold: "Cold Overdraft",
};

const LEAD_KEYS: Array<keyof RawLead> = [
  "age",
  "job",
  "marital",
  "education",
  "default",
  "balance",
  "housing",
  "loan",
  "contact",
  "day",
  "month",
  "campaign",
  "pdays",
  "previous",
  "poutcome",
];

function isSameLead(a: RawLead, b: RawLead): boolean {
  return LEAD_KEYS.every((k) => String(a[k]) === String(b[k]));
}

function formatOption(val: string): string {
  if (val === "unknown") return "Unknown";
  if (val === "admin.") return "Admin";
  if (val === "yes") return "Yes";
  if (val === "no") return "No";
  return val
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function SingleScorerView({
  lead,
  result,
  personas,
  metadata,
  isScoring,
  onScoreLead,
}: SingleScorerViewProps) {
  const [draft, setDraft] = React.useState<RawLead>(lead);
  const [lastValidPdays, setLastValidPdays] = React.useState<number>(
    lead.pdays >= 0 ? lead.pdays : 90,
  );
  const debounceRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    setDraft(lead);
    if (lead.pdays >= 0) setLastValidPdays(lead.pdays);
  }, [lead]);

  // Derived directly from exact 15-field equality so ANY manual edit instantly clears preset highlight
  const activePersonaId = React.useMemo(
    () => personas.find((p) => isSameLead(draft, p.lead))?.id ?? null,
    [draft, personas],
  );

  const maxDayForMonth = DAYS_IN_MONTH[draft.month] ?? 31;

  const scheduleScore = React.useCallback(
    (next: RawLead, immediate = false) => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
      if (immediate) {
        onScoreLead(next);
        return;
      }
      debounceRef.current = window.setTimeout(() => {
        onScoreLead(next);
      }, 260);
    },
    [onScoreLead],
  );

  React.useEffect(() => {
    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const updateField = <K extends keyof RawLead>(
    key: K,
    value: RawLead[K],
    immediate = false,
  ) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "month") {
        const cap = DAYS_IN_MONTH[String(value)] ?? 31;
        if (next.day > cap) {
          next.day = cap;
        }
      }
      if (key === "day") {
        const cap = DAYS_IN_MONTH[prev.month] ?? 31;
        const num = Number(value);
        if (!Number.isNaN(num)) {
          next.day = Math.min(cap, Math.max(1, Math.round(num)));
        }
      }
      scheduleScore(next, immediate);
      return next;
    });
  };

  const neverContacted = draft.pdays === -1;

  const handleNeverContactedToggle = (checked: boolean) => {
    setDraft((prev) => {
      let next: RawLead;
      if (checked) {
        if (prev.pdays >= 0) setLastValidPdays(prev.pdays);
        next = {
          ...prev,
          pdays: -1,
          previous: 0,
          poutcome: "unknown",
        };
      } else {
        next = {
          ...prev,
          pdays: lastValidPdays >= 0 ? lastValidPdays : 90,
          previous: prev.previous === 0 ? 1 : prev.previous,
          poutcome: prev.poutcome === "unknown" ? "success" : prev.poutcome,
        };
      }
      scheduleScore(next, true);
      return next;
    });
  };

  const handleSelectPersona = (persona: Persona) => {
    setDraft(persona.lead);
    if (persona.lead.pdays >= 0) setLastValidPdays(persona.lead.pdays);
    scheduleScore(persona.lead, true);
  };

  const handleReset = () => {
    const defaultPersona = personas[1] ?? personas[0];
    if (defaultPersona) handleSelectPersona(defaultPersona);
  };

  return (
    <div className="flex flex-col">
      {/* Top Workspace Header + Horizontal Preset Bar */}
      <div className="flex flex-col gap-3 border-b border-zinc-200 px-6 py-5 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-950">Lead Scorer</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Pre-call acceptance simulator · 15 inputs · <code className="font-mono text-[11px] text-zinc-700">duration</code> excluded
          </p>
        </div>

        {/* Sleek Horizontal Segmented Preset Bar */}
        <div
          role="group"
          aria-label="Customer presets"
          className="flex flex-wrap items-center gap-1.5"
        >
          <div className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
            {personas.map((persona) => {
              const isSelected = activePersonaId === persona.id;
              const shortLabel = PRESET_SHORT_LABELS[persona.id] ?? persona.name;
              return (
                <button
                  key={persona.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectPersona(persona)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium transition-colors",
                    isSelected
                      ? "bg-zinc-900 text-white shadow-2xs"
                      : "text-zinc-600 hover:text-zinc-950",
                  )}
                >
                  <span>{shortLabel}</span>
                  <span
                    className={cn(
                      "text-[10px] tabular-nums",
                      isSelected ? "text-zinc-300" : "text-zinc-400",
                    )}
                  >
                    {(persona.previewProbability * 100).toFixed(0)}%
                  </span>
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="h-8 gap-1 px-2.5 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
        </div>
      </div>

      {/* Hairline-Divided 2-Column Editorial Split */}
      <div className="grid items-start lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:divide-x lg:divide-zinc-200">
        {/* LEFT PANE: Flat Pre-Call Form */}
        <div className="space-y-6 px-6 py-6 lg:px-8">
          {/* Validation Notices */}
          {!result.ok && result.errors.length > 0 && (
            <Alert variant="destructive" className="rounded-md border-rose-200 bg-rose-50/70 text-rose-950">
              <ShieldAlert className="size-4" />
              <AlertTitle className="text-xs font-semibold">Input Rejected</AlertTitle>
              <AlertDescription className="text-xs">
                {result.validationProblem || result.errors.join(" · ")}
              </AlertDescription>
            </Alert>
          )}

          {result.warnings.length > 0 && (
            <Alert className="rounded-md border-amber-200 bg-amber-50/60 text-amber-950">
              <AlertTriangle className="size-4 text-[var(--sem-medium)]" />
              <AlertTitle className="text-xs font-semibold">Validation Notice</AlertTitle>
              <AlertDescription className="text-xs text-amber-900/90">
                <ul className="list-disc space-y-0.5 pl-4">
                  {result.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* Section 01: Customer Profile */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold tracking-[0.07em] text-zinc-500 uppercase">
                01 / Customer Profile
              </h2>
              <span className="text-[11px] text-zinc-400 tabular-nums">
                Train age: {metadata.train_ranges.age[0]}–{metadata.train_ranges.age[1]}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="age-input" className="text-xs font-medium text-zinc-800">
                    Age
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="age-input"
                      type="number"
                      min={18}
                      max={120}
                      value={draft.age}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (!Number.isNaN(v)) updateField("age", v);
                      }}
                      className="h-7 w-18 rounded-md border-zinc-200 text-right text-xs tabular-nums"
                    />
                    <span className="text-xs text-zinc-400">yrs</span>
                  </div>
                </div>
                <Slider
                  min={18}
                  max={95}
                  step={1}
                  value={[Math.min(95, Math.max(18, draft.age || 18))]}
                  onValueChange={([v]) => updateField("age", v)}
                  aria-label="Customer Age"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-800">Occupation</label>
                <Select value={draft.job} onValueChange={(v) => updateField("job", v, true)}>
                  <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {metadata.categories.job.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {formatOption(opt)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-800">Marital Status</label>
                <Select value={draft.marital} onValueChange={(v) => updateField("marital", v, true)}>
                  <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {metadata.categories.marital.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {formatOption(opt)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-zinc-800">Education Level</label>
                <Select value={draft.education} onValueChange={(v) => updateField("education", v, true)}>
                  <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {metadata.categories.education.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {formatOption(opt)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>

          {/* Section 02: Financial Status */}
          <section className="space-y-4 border-t border-zinc-200 pt-6">
            <h2 className="text-[11px] font-semibold tracking-[0.07em] text-zinc-500 uppercase">
              02 / Financial Status
            </h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="balance-input" className="text-xs font-medium text-zinc-800">
                    Average Yearly Balance (€)
                  </label>
                  {draft.balance < 0 && (
                    <span className="text-[11px] font-medium text-[var(--sem-medium)]">
                      Overdraft balance
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-zinc-400">
                    €
                  </span>
                  <Input
                    id="balance-input"
                    type="number"
                    step={50}
                    value={draft.balance}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v)) updateField("balance", v);
                    }}
                    className="h-8.5 rounded-md border-zinc-200 pl-7 text-xs tabular-nums"
                  />
                </div>
                <p className="text-[11px] text-zinc-400 tabular-nums">
                  Negative overdrafts supported · train range €{metadata.train_ranges.balance[0].toLocaleString()} to €
                  {metadata.train_ranges.balance[1].toLocaleString()}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-800">Housing Mortgage</label>
                <Select value={draft.housing} onValueChange={(v) => updateField("housing", v, true)}>
                  <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no" className="text-xs">No</SelectItem>
                    <SelectItem value="yes" className="text-xs">Yes</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-800">Personal Loan</label>
                <Select value={draft.loan} onValueChange={(v) => updateField("loan", v, true)}>
                  <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no" className="text-xs">No</SelectItem>
                    <SelectItem value="yes" className="text-xs">Yes</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-800">Credit Default</label>
                <Select value={draft.default} onValueChange={(v) => updateField("default", v, true)}>
                  <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no" className="text-xs">No</SelectItem>
                    <SelectItem value="yes" className="text-xs">Yes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>

          {/* Section 03: Campaign History & Timing */}
          <section className="space-y-4 border-t border-zinc-200 pt-6">
            <h2 className="text-[11px] font-semibold tracking-[0.07em] text-zinc-500 uppercase">
              03 / Campaign History &amp; Timing
            </h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-800">Contact Channel</label>
                <Select value={draft.contact} onValueChange={(v) => updateField("contact", v, true)}>
                  <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {metadata.categories.contact.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {formatOption(opt)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-800">Campaign Month</label>
                <Select value={draft.month} onValueChange={(v) => updateField("month", v, true)}>
                  <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS_ORDERED.map((m) => (
                      <SelectItem key={m} value={m} className="text-xs">
                        {MONTH_LABELS[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="day-input" className="text-xs font-medium text-zinc-800 tabular-nums">
                  Scheduled Day (1–{maxDayForMonth})
                </label>
                <Input
                  id="day-input"
                  type="number"
                  min={1}
                  max={maxDayForMonth}
                  value={draft.day}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isNaN(v)) updateField("day", v);
                  }}
                  className="h-8.5 rounded-md border-zinc-200 text-xs tabular-nums"
                />
              </div>
            </div>

            {/* Raw Campaign Contacts */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="campaign-input" className="text-xs font-medium text-zinc-800">
                    Current Campaign Contacts (<code className="font-mono text-[11px] text-zinc-600">campaign</code>)
                  </label>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className="text-zinc-400 hover:text-zinc-700"
                        aria-label="Campaign feature definition"
                      >
                        <HelpCircle className="size-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs text-xs">
                      Passed raw (&ge; 1 including the upcoming call) so{" "}
                      <code className="font-mono">mcp_utils.engineer()</code> derives{" "}
                      <code className="font-mono">prior_contacts = campaign - 1</code> cleanly.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Input
                  id="campaign-input"
                  type="number"
                  min={1}
                  max={63}
                  value={draft.campaign}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isNaN(v)) updateField("campaign", v);
                  }}
                  className="h-7 w-18 rounded-md border-zinc-200 text-right text-xs tabular-nums"
                />
              </div>
              <Slider
                min={1}
                max={25}
                step={1}
                value={[Math.min(25, Math.max(1, draft.campaign || 1))]}
                onValueChange={([v]) => updateField("campaign", v)}
                aria-label="Current Campaign Contacts"
              />
            </div>

            {/* Never Contacted Previously (pdays = -1) Flat Hairline Row */}
            <div className="border-t border-zinc-200 pt-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <label htmlFor="never-contacted-switch" className="text-xs font-medium text-zinc-900">
                    Never contacted previously (<code className="font-mono text-[11px] text-zinc-600">pdays = -1</code>)
                  </label>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Switch off to enter prior campaign recency, touch count, and historical outcome.
                  </p>
                </div>
                <Switch
                  id="never-contacted-switch"
                  checked={neverContacted}
                  onCheckedChange={handleNeverContactedToggle}
                />
              </div>

              {!neverContacted && (
                <div className="mt-4 grid gap-3.5 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label htmlFor="pdays-input" className="text-xs font-medium text-zinc-800">
                      Days Since Prior (<code className="font-mono text-[11px] text-zinc-500">pdays</code>)
                    </label>
                    <Input
                      id="pdays-input"
                      type="number"
                      min={0}
                      max={900}
                      value={draft.pdays}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (!Number.isNaN(v)) {
                          setLastValidPdays(v);
                          updateField("pdays", v);
                        }
                      }}
                      className="h-8.5 rounded-md border-zinc-200 bg-white text-xs tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="previous-input" className="text-xs font-medium text-zinc-800">
                      Prior Touches (<code className="font-mono text-[11px] text-zinc-500">previous</code>)
                    </label>
                    <Input
                      id="previous-input"
                      type="number"
                      min={0}
                      max={275}
                      value={draft.previous}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (!Number.isNaN(v)) updateField("previous", v);
                      }}
                      className="h-8.5 rounded-md border-zinc-200 bg-white text-xs tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-800">Previous Outcome</label>
                    <Select value={draft.poutcome} onValueChange={(v) => updateField("poutcome", v, true)}>
                      <SelectTrigger className="h-8.5 w-full rounded-md border-zinc-200 bg-white text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {metadata.categories.poutcome.map((opt) => (
                          <SelectItem key={opt} value={opt} className="text-xs">
                            {formatOption(opt)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Compact Footer Action Row */}
          <div className="flex items-center justify-between border-t border-zinc-200 pt-4">
            <span className="text-[11px] text-zinc-500">
              {isScoring ? "Recalculating calibrated score & SHAP..." : "Auto-scoring on change"}
            </span>
            <Button
              type="button"
              size="sm"
              disabled={isScoring}
              onClick={() => scheduleScore(draft, true)}
              className="h-8 gap-1.5 bg-zinc-900 px-4 text-xs text-white hover:bg-zinc-800"
            >
              {isScoring && <Loader2 className="size-3.5 animate-spin" />}
              {isScoring ? "Scoring..." : "Score Lead"}
            </Button>
          </div>
        </div>

        {/* RIGHT PANE: Institutional Score Header + Recharts Diverging SHAP Panel */}
        <div className="space-y-6 border-t border-zinc-200 px-6 py-6 lg:border-t-0 lg:px-8">
          {result.ok && result.tier ? (
            <>
              <ScoreHeader
                probability={result.probability ?? 0}
                rawScore={result.rawScore ?? 0}
                tier={result.tier}
                highThreshold={metadata.thresholds.high}
                mediumThreshold={metadata.thresholds.medium}
                f1Threshold={metadata.thresholds.f1_optimal}
                guidance={result.guidance}
              />

              {result.drivers && (
                <section className="space-y-3 border-t border-zinc-200 pt-6">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-950">
                        Feature Attributions (SHAP)
                      </h2>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Top 8 drivers pushing this lead above or below baseline
                      </p>
                    </div>
                  </div>

                  <ShapDriversChart
                    drivers={result.drivers}
                    baseValue={result.baseValue}
                    maxItems={8}
                  />
                </section>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-xs text-zinc-500">
              Resolve the highlighted validation error to compute a calibrated score.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
