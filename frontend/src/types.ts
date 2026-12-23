export type PriorityTier = "High" | "Medium" | "Low";

export interface RawLead {
  age: number;
  job: string;
  marital: string;
  education: string;
  default: string;
  balance: number;
  housing: string;
  loan: string;
  contact: string;
  day: number;
  month: string;
  campaign: number;
  pdays: number;
  previous: number;
  poutcome: string;
}

export interface ShapDriver {
  feature: string;
  label: string;
  contribution: number;
  direction: "positive" | "negative";
  rawValue: string | number | null;
  displayValue: string;
}

export interface ActionGuidance {
  headline: string;
  detail: string;
  sla: string;
}

export interface SingleResult {
  ok: boolean;
  probability?: number;
  rawScore?: number;
  tier?: PriorityTier;
  guidance?: ActionGuidance;
  warnings: string[];
  errors: string[];
  validationProblem?: string;
  drivers?: ShapDriver[];
  baseValue?: number;
  normalizedLead?: RawLead;
}

export interface Persona {
  id: string;
  name: string;
  subtitle: string;
  lead: RawLead;
  previewProbability: number;
  previewTier: PriorityTier;
}

export interface BatchRow extends RawLead {
  rowIdx: number;
  rank: number;
  sourceRow: number;
  probability: number;
  rawScore: number;
  tier: PriorityTier;
}

export interface RejectedRowPreview {
  rowNumber: number;
  problem: string;
  age: string;
  job: string;
  month: string;
}

export interface BatchKpis {
  validLeads: number;
  highPriorityLeads: number;
  highPriorityShare: number;
  mediumPriorityLeads: number;
  lowPriorityLeads: number;
  avgProbability: number;
  medianProbability: number;
  maxProbability: number;
  top10Count: number;
  top10AvgProbability: number;
  estimatedLift10: number;
  estimatedCapture10: number;
  expectedConversionsTotal: number;
  expectedConversionsTop10: number;
  probCurve: number[];
  cumGainCurve: number[];
  probHistogram: number[];
}

export interface BatchResult {
  ok: boolean;
  filename: string;
  separator?: string;
  totalRawRows?: number;
  validRows?: number;
  rejectedRowsCount?: number;
  rejectedPreview?: RejectedRowPreview[];
  ignoredColumns?: string[];
  errors: string[];
  warnings: string[];
  truncatedNotice?: string | null;
  kpis?: BatchKpis;
  rows?: BatchRow[];
  exportCsv?: string;
}

export interface RowExplanation {
  ok: boolean;
  error?: string;
  rowIdx?: number;
  rank?: number;
  sourceRow?: number;
  probability?: number;
  rawScore?: number;
  tier?: PriorityTier;
  guidance?: ActionGuidance;
  baseValue?: number;
  drivers?: ShapDriver[];
  profile?: RawLead;
}

export interface Metadata {
  project_name: string;
  seed: number;
  dataset: {
    source: string;
    citation: string;
    period: string;
    license: string;
    total_rows: number;
    overall_positive_rate: number;
    splits: {
      train: { rows: number; positive_rate: number };
      val: { rows: number; positive_rate: number };
      test: { rows: number; positive_rate: number };
    };
  };
  model: {
    name: string;
    stage: string;
    use_fe: boolean;
    complexity: string;
    best_params: Record<string, string | number | boolean | null>;
    calibration: string;
    calibration_cv_brier: Record<string, number>;
    shap_explainer: string;
    shap_base_value: number;
    raw_features: string[];
  };
  thresholds: {
    f1_optimal: number;
    high: number;
    medium: number;
    high_quantile: number;
    medium_quantile: number;
  };
  targets: {
    roc_auc_min: number;
    lift_at_10_min: number;
    ece_max: number;
  };
  metrics: {
    test: {
      roc_auc: number;
      pr_auc: number;
      accuracy: number;
      majority_class_accuracy: number;
      precision: number;
      recall: number;
      f1: number;
      lift_at_10: number;
      precision_at_10: number;
      recall_at_10: number;
      lift_at_20: number;
      recall_at_20: number;
      brier_before: number;
      brier_after: number;
      ece_before: number;
      ece_after: number;
      confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
    };
    validation: {
      brier_before: number;
      brier_after: number;
      ece_before: number;
      ece_after: number;
    };
    ranking_table: Array<{
      top_k_pct: number;
      customers: number;
      precision_at_k: number;
      recall_at_k: number;
      lift_at_k: number;
    }>;
    priority_bands: Array<{
      band: PriorityTier;
      customers: number;
      acceptances: number;
      acceptance_rate: number;
      lift: number;
    }>;
    model_comparison: Array<{
      model: string;
      stage: string;
      cv_auc: number;
      cv_std: number;
      val_auc: number;
      val_pr_auc: number;
      train_time_s: number;
      complexity: string;
    }>;
    global_shap: Array<{
      feature: string;
      mean_abs_shap: number;
      eda_spread: number | null;
    }>;
    fairness_subgroups: Record<
      string,
      Array<{
        group: string;
        n: number;
        actual: number;
        predicted: number;
        share_in_top20: number;
      }>
    >;
  };
  categories: Record<string, string[]>;
  train_ranges: Record<string, [number, number]>;
  governance: {
    leakage_controls: string[];
    caveats: string[];
  };
}

export interface HostPayload {
  lastRequestId: string | null;
  metadata: Metadata;
  personas: Persona[];
  singleLead: RawLead;
  singleResult: SingleResult;
  batchResult: BatchResult | null;
  rowExplanation: RowExplanation | null;
}
