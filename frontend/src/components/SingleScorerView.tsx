import * as React from "react";
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  HelpCircle,
  Loader2,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProbabilityGauge } from "@/components/ui/probability-gauge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PriorityBadge } from "@/components/PriorityBadge";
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
  const [activePersonaId, setActivePersonaId] = React.useState<string | null>("mid_active");
  const [lastValidPdays, setLastValidPdays] = React.useState<number>(lead.pdays >= 0 ? lead.pdays : 90);
  const debounceRef = React.useRef<number | null>(null);

  // Sync if host initializes with a different lead
  React.useEffect(() => {
    setDraft(lead);
    if (lead.pdays >= 0) setLastValidPdays(lead.pdays);
  }, [lead]);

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
      }, 280);
    },
    [onScoreLead],
  );

  React.useEffect(() => {
    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const updateField = <K extends keyof RawLead>(key: K, value: RawLead[K], immediate = false) => {
    setActivePersonaId(null);
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      scheduleScore(next, immediate);
      return next;
    });
  };

  const neverContacted = draft.pdays === -1;

  const handleNeverContactedToggle = (checked: boolean) => {
    setActivePersonaId(null);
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
    setActivePersonaId(persona.id);
    setDraft(persona.lead);
    if (persona.lead.pdays >= 0) setLastValidPdays(persona.lead.pdays);
    scheduleScore(persona.lead, true);
  };

  const handleReset = () => {
    const defaultPersona = personas[1] ?? personas[0];
    if (defaultPersona) {
      handleSelectPersona(defaultPersona);
    }
  };

  const probPct = (result.probability ?? 0) * 100;
  const highPct = metadata.thresholds.high * 100;
  const medPct = metadata.thresholds.medium * 100;
  const f1Pct = metadata.thresholds.f1_optimal * 100;

  return (
    <div className="space-y-6">
      {/* One-Click Realistic Personas */}
      <section aria-label="Quick customer presets">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Quick Pre-Call Personas</h2>
            <p className="text-xs text-muted-foreground">
              Load a representative retail banking profile to inspect live calibrated scoring and SHAP attribution.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3.5" />
            Reset default
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {personas.map((persona) => {
            const isSelected = activePersonaId === persona.id;
            return (
              <button
                key={persona.id}
                type="button"
                onClick={() => handleSelectPersona(persona)}
                className={cn(
                  "group flex flex-col justify-between gap-2.5 rounded-xl border bg-card p-3.5 text-left transition-all",
                  isSelected
                    ? "border-primary/60 bg-accent/35 ring-1 ring-primary/25"
                    : "border-border hover:border-slate-300 hover:bg-card/80",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-foreground group-hover:text-primary">
                      {persona.name}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {persona.subtitle}
                    </p>
                  </div>
                  <PriorityBadge tier={persona.previewTier} size="sm" />
                </div>

                <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground tabular-nums">
                  <span>
                    Age {persona.lead.age} · €{persona.lead.balance.toLocaleString()} ·{" "}
                    {persona.lead.month.toUpperCase()}
                  </span>
                  <span className="font-semibold text-foreground">
                    {(persona.previewProbability * 100).toFixed(1)}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Asymmetric Split: Form (Left) + Live Readout & SHAP (Right) */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.22fr)_minmax(0,0.98fr)]">
        {/* LEFT: Pre-Call Input Form */}
        <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-border/70 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base font-semibold">
                  <SlidersHorizontal className="size-4 text-primary" />
                  Pre-Call Customer Attributes
                </CardTitle>
                <CardDescription className="mt-1 text-xs">
                  15 verified pre-call inputs · <code className="rounded bg-muted px-1 py-0.5 text-[11px]">duration</code>{" "}
                  strictly excluded to prevent post-call leakage.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => scheduleScore(draft, true)}
                disabled={isScoring}
                className="h-8 gap-1.5 px-3.5 text-xs"
              >
                {isScoring ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                {isScoring ? "Scoring..." : "Score Lead"}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-5">
            {/* Inline Validation Alerts */}
            {!result.ok && result.errors.length > 0 && (
              <Alert variant="destructive" className="border-rose-200 bg-rose-50/70 text-rose-900">
                <ShieldAlert className="size-4" />
                <AlertTitle className="text-xs font-semibold">Input Validation Rejected</AlertTitle>
                <AlertDescription className="text-xs">
                  {result.validationProblem || result.errors.join(" · ")}
                </AlertDescription>
              </Alert>
            )}

            {result.warnings.length > 0 && (
              <Alert className="border-[var(--tier-medium-border)] bg-[var(--tier-medium-bg)]/80 text-amber-950">
                <AlertTriangle className="size-4 text-[var(--tier-medium)]" />
                <AlertTitle className="text-xs font-semibold text-amber-950">
                  Out-of-Range / Validation Notice
                </AlertTitle>
                <AlertDescription className="text-xs text-amber-900/90">
                  <ul className="list-disc space-y-0.5 pl-4">
                    {result.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {/* GROUP 1: Customer Profile */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <UserCheck className="size-4 text-primary" />
                <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  1 · Customer Profile
                </h3>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Age Slider + Numeric */}
                <div className="space-y-2.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="age-input" className="text-xs font-medium text-foreground">
                      Customer Age
                    </label>
                    <div className="flex items-center gap-2">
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
                        className="h-7 w-20 text-right text-xs tabular-nums"
                      />
                      <span className="text-xs text-muted-foreground">yrs</span>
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
                  <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                    <span>18</span>
                    <span>
                      Training range: {metadata.train_ranges.age[0]}–{metadata.train_ranges.age[1]}
                    </span>
                    <span>95</span>
                  </div>
                </div>

                {/* Job */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Occupation</label>
                  <Select value={draft.job} onValueChange={(v) => updateField("job", v, true)}>
                    <SelectTrigger className="h-9 w-full bg-card text-xs">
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

                {/* Marital */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Marital Status</label>
                  <Select value={draft.marital} onValueChange={(v) => updateField("marital", v, true)}>
                    <SelectTrigger className="h-9 w-full bg-card text-xs">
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

                {/* Education */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium text-foreground">Education Level</label>
                  <Select value={draft.education} onValueChange={(v) => updateField("education", v, true)}>
                    <SelectTrigger className="h-9 w-full bg-card text-xs">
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
            </div>

            <Separator />

            {/* GROUP 2: Financial Status */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Banknote className="size-4 text-primary" />
                <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  2 · Financial Status
                </h3>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="balance-input" className="text-xs font-medium text-foreground">
                      Average Yearly Balance (€)
                    </label>
                    {draft.balance < 0 && (
                      <Badge
                        variant="outline"
                        className="border-amber-200 bg-amber-50 text-[10px] font-medium text-amber-800"
                      >
                        Overdraft Balance
                      </Badge>
                    )}
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-muted-foreground">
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
                      className="h-9 pl-7 text-xs tabular-nums"
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    Negative overdrafts supported (training range: €{metadata.train_ranges.balance[0].toLocaleString()} to €
                    {metadata.train_ranges.balance[1].toLocaleString()}).
                  </p>
                </div>

                {/* Housing */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Housing Mortgage</label>
                  <Select value={draft.housing} onValueChange={(v) => updateField("housing", v, true)}>
                    <SelectTrigger className="h-9 w-full bg-card text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="no" className="text-xs">
                        No Housing Loan
                      </SelectItem>
                      <SelectItem value="yes" className="text-xs">
                        Active Housing Loan
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Personal Loan */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Personal Loan</label>
                  <Select value={draft.loan} onValueChange={(v) => updateField("loan", v, true)}>
                    <SelectTrigger className="h-9 w-full bg-card text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="no" className="text-xs">
                        No Personal Loan
                      </SelectItem>
                      <SelectItem value="yes" className="text-xs">
                        Active Personal Loan
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Default */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium text-foreground">Credit in Default</label>
                  <Select value={draft.default} onValueChange={(v) => updateField("default", v, true)}>
                    <SelectTrigger className="h-9 w-full bg-card text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="no" className="text-xs">
                        No — Good Standing
                      </SelectItem>
                      <SelectItem value="yes" className="text-xs">
                        Yes — Credit Default Recorded
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <Separator />

            {/* GROUP 3: Campaign History & Timing */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <CalendarClock className="size-4 text-primary" />
                <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  3 · Campaign History &amp; Timing
                </h3>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {/* Contact Channel */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Contact Channel</label>
                  <Select value={draft.contact} onValueChange={(v) => updateField("contact", v, true)}>
                    <SelectTrigger className="h-9 w-full bg-card text-xs">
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

                {/* Month */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Campaign Month</label>
                  <Select value={draft.month} onValueChange={(v) => updateField("month", v, true)}>
                    <SelectTrigger className="h-9 w-full bg-card text-xs">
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

                {/* Day of Month */}
                <div className="space-y-1.5">
                  <label htmlFor="day-input" className="text-xs font-medium text-foreground">
                    Scheduled Day (1–31)
                  </label>
                  <Input
                    id="day-input"
                    type="number"
                    min={1}
                    max={31}
                    value={draft.day}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v)) updateField("day", v);
                    }}
                    className="h-9 text-xs tabular-nums"
                  />
                </div>
              </div>

              {/* Campaign contacts (raw >= 1) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="campaign-input" className="text-xs font-medium text-foreground">
                      Current Campaign Contacts (raw <code className="rounded bg-muted px-1">campaign</code>)
                    </label>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-foreground"
                          aria-label="Campaign feature definition"
                        >
                          <HelpCircle className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs text-xs">
                        Passed raw (&ge; 1 including the upcoming call) so <code className="font-mono">mcp_utils.engineer()</code>{" "}
                        derives <code className="font-mono">prior_contacts = campaign - 1</code> cleanly without double-subtracting.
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
                    className="h-7 w-20 text-right text-xs tabular-nums"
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

              {/* Never Contacted Previously (pdays = -1) Switch */}
              <div className="rounded-xl border border-border bg-muted/45 p-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <label htmlFor="never-contacted-switch" className="text-xs font-semibold text-foreground">
                      Never Contacted Previously (<code className="font-mono text-[11px]">pdays = -1</code>)
                    </label>
                    <p className="text-[11px] text-muted-foreground">
                      Toggle off if this client was reached during an earlier marketing campaign.
                    </p>
                  </div>
                  <Switch
                    id="never-contacted-switch"
                    checked={neverContacted}
                    onCheckedChange={handleNeverContactedToggle}
                  />
                </div>

                {!neverContacted && (
                  <div className="mt-4 grid gap-3.5 border-t border-border/70 pt-3.5 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <label htmlFor="pdays-input" className="text-xs font-medium text-foreground">
                        Days Since Prior (<code className="font-mono text-[11px]">pdays</code>)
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
                        className="h-9 bg-card text-xs tabular-nums"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="previous-input" className="text-xs font-medium text-foreground">
                        Prior Contacts (<code className="font-mono text-[11px]">previous</code>)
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
                        className="h-9 bg-card text-xs tabular-nums"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">Previous Outcome</label>
                      <Select value={draft.poutcome} onValueChange={(v) => updateField("poutcome", v, true)}>
                        <SelectTrigger className="h-9 w-full bg-card text-xs">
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
            </div>
          </CardContent>
        </Card>

        {/* RIGHT: Real-Time Calibrated Score + Guidance + Diverging SHAP Chart */}
        <div className="space-y-5 lg:sticky lg:top-4">
          <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <CardHeader className="border-b border-border/70 pb-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold">Conversion Propensity</CardTitle>
                  <CardDescription className="text-xs">
                    Isotonic-calibrated probability from live pipeline
                  </CardDescription>
                </div>
                {result.ok && result.tier && <PriorityBadge tier={result.tier} size="md" />}
              </div>
            </CardHeader>

            <CardContent className="space-y-5 pt-5">
              {result.ok && result.tier ? (
                <>
                  <div className="flex flex-col items-center justify-center rounded-xl border border-border/70 bg-muted/35 px-4 py-5">
                    <ProbabilityGauge
                      value={probPct}
                      tier={result.tier}
                      highThresholdPct={highPct}
                      mediumThresholdPct={medPct}
                    />
                  </div>

                  {/* Compact Numeric Telemetry Row */}
                  <div className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-muted/30 text-center">
                    <div className="px-2 py-2.5">
                      <p className="text-[11px] text-muted-foreground">Raw Score</p>
                      <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                        {((result.rawScore ?? 0) * 100).toFixed(1)}%
                      </p>
                    </div>
                    <div className="px-2 py-2.5">
                      <p className="text-[11px] text-muted-foreground">F1 Threshold</p>
                      <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                        {f1Pct.toFixed(1)}%
                      </p>
                    </div>
                    <div className="px-2 py-2.5">
                      <p className="text-[11px] text-muted-foreground">Classification</p>
                      <p className="mt-0.5 text-sm font-semibold text-foreground">
                        {(result.probability ?? 0) >= metadata.thresholds.f1_optimal ? "Target Yes" : "Hold / No"}
                      </p>
                    </div>
                  </div>

                  {/* Call-Center Action Guidance */}
                  {result.guidance && (
                    <div
                      className={cn(
                        "rounded-xl border p-4",
                        result.tier === "High"
                          ? "border-[var(--tier-high-border)] bg-[var(--tier-high-bg)]/60"
                          : result.tier === "Medium"
                            ? "border-[var(--tier-medium-border)] bg-[var(--tier-medium-bg)]/60"
                            : "border-border bg-muted/45",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-foreground">{result.guidance.headline}</p>
                        <span className="rounded-md bg-card/85 px-2 py-0.5 text-[11px] font-medium text-muted-foreground ring-1 ring-border/70">
                          {result.guidance.sla}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {result.guidance.detail}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  Correct the highlighted validation errors on the left to compute a live calibrated prediction.
                </div>
              )}
            </CardContent>
          </Card>

          {/* SHAP Drivers Card */}
          {result.ok && result.drivers && (
            <Card className="border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <CardHeader className="border-b border-border/70 pb-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-semibold">Top Score Drivers (SHAP)</CardTitle>
                    <CardDescription className="text-xs">
                      Real-time feature attributions via <code className="font-mono text-[11px]">LinearExplainer</code>
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="text-[11px] font-medium tabular-nums">
                    Top 8 Factors
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <ShapDriversChart
                  drivers={result.drivers}
                  baseValue={result.baseValue}
                  maxItems={8}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
