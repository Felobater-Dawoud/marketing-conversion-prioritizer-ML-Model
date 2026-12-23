# Marketing Conversion Prioritizer

Pre-call conversion propensity scoring, ranked outbound campaign prioritization, and local SHAP explainability for retail banking term-deposit campaigns.

- **Live Application:** [marketing-conversion-prioritizer-ml-model-vgomtz7v57zxe8aldwcb.streamlit.app](https://marketing-conversion-prioritizer-ml-model-vgomtz7v57zxe8aldwcb.streamlit.app/)
- **Repository:** [Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model](https://github.com/Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model)

### Technology Stack

| Layer | Technologies | Role |
| --- | --- | --- |
| ML Pipeline & Calibration | Python 3.12, `scikit-learn==1.10.0`, `pandas==3.1.2`, `numpy==2.5.5`, `scipy==1.18.1`, `joblib==1.6.0` | Chronological training, `Winsorizer`, `CalibratedModel` (isotonic), deterministic serialization (`SEED=42`) |
| Explainability | `shap==0.54.1` (`LinearExplainer`) | Per-lead and global log-odds feature attribution grouped to original features |
| Application Host | `streamlit==1.69.0` | Cached artifact loading, bidirectional JSON bridge, zero-Node cloud serving |
| Interactive Frontend | React 18, TypeScript, Vite 6, Tailwind CSS v4, `shadcn/ui`, Recharts, `streamlit-component-lib` | Full-bleed monochrome App Shell (`frontend/dist/`), interactive scoring, ranked queue, slide-over SHAP sheet |

---

## 1. Business Problem & Operational Objective

Outbound retail banking marketing teams face a structural capacity constraint: agents cannot call every customer in a campaign universe with equal attention, yet historical term-deposit acceptance is highly imbalanced (11.7% overall). Uniform or random dialing wastes call-center capacity on low-propensity clients while delaying outreach to customers likely to subscribe.

- **Target Users:** Marketing campaign managers planning call waves and call-center team leads prioritizing daily dialer queues.
- **ML Formulation:** Binary classification of term-deposit subscription (`y`: `yes = 1`, `no = 0`) using **strictly pre-call attributes**, outputting calibrated conversion probabilities to rank outbound contacts before dialing begins.
- **Required Operational Outputs:**
  1. A **ranked contact list** ordered descending by calibrated conversion probability.
  2. Fixed **High / Medium / Low** priority tiers tied to operational call-routing actions.
  3. **Per-lead SHAP feature attributions** explaining the main positive and negative drivers behind each score.

### Pre-Modeling Success Criteria

Defined prior to training and evaluated once on the untouched chronological test set:

| Criterion | Pre-Modeling Target | Purpose |
| --- | --- | --- |
| Discrimination | Test `ROC-AUC > 0.70` | Reliable ranking separation across prospective leads |
| Top-Decile Prioritization | Test `Lift@10% >= 2.0×` | Meaningful conversion concentration in the top 10% call budget |
| Probability Reliability | Test `ECE <= 0.05` after calibration | Predicted scores align with observed conversion frequencies |
| Reproducibility | Single serialized pipeline (`SEED = 42`) | Identical preprocessing, calibration, and inference locally and in cloud deployment |

---

## 2. Dataset Provenance, Schema & Data Quality Audit

### Provenance & Class Distribution

- **Source:** UCI Machine Learning Repository — Bank Marketing Dataset (`bank-full.csv`), Moro, Cortez & Rita (2014).
- **Collection Scope:** Direct phone-marketing campaigns of a Portuguese banking institution conducted from **May 2008 to November 2010** (records stored in chronological order).
- **License:** CC BY 4.0.
- **Dimensions:** `45,211` rows × `17` raw columns (`;` delimiter).
- **Target Imbalance (`y`):** `39,922` `no` (`88.30%`) vs. `5,289` `yes` (`11.70%`), a `7.55:1` overall negative-to-positive ratio (`16.2:1` inside the chronological training window).

### Pre-Call Feature Schema (15 Inputs)

`duration` (call length in seconds) is **strictly excluded** at both training and inference time because it is only known after a call concludes; `y` is the binary target.

| # | Feature | Type | Valid / Training Range or Categories | Business Meaning |
| ---: | --- | --- | --- | --- |
| 1 | `age` | Numeric (int) | Valid `18–120` · Train `19–94` | Customer age in years |
| 2 | `job` | Categorical (12) | `admin.`, `blue-collar`, `entrepreneur`, `housemaid`, `management`, `retired`, `self-employed`, `services`, `student`, `technician`, `unemployed`, `unknown` | Occupation category |
| 3 | `marital` | Categorical (3) | `divorced`, `married`, `single` | Marital status |
| 4 | `education` | Categorical (4) | `primary`, `secondary`, `tertiary`, `unknown` | Highest education attained |
| 5 | `default` | Categorical (2) | `no`, `yes` | Credit currently in default |
| 6 | `balance` | Numeric (int) | Train `-8,019` to `98,417` (full max `102,127`) | Average yearly account balance in euros (negative values denote valid overdrafts) |
| 7 | `housing` | Categorical (2) | `no`, `yes` | Active housing mortgage |
| 8 | `loan` | Categorical (2) | `no`, `yes` | Active personal loan |
| 9 | `contact` | Categorical (3) | `cellular`, `telephone`, `unknown` | Communication channel scheduled for outreach |
| 10 | `day` | Numeric (int) | Valid `1–31` (month-capped in UI) · Train `1–31` | Scheduled day of month for contact |
| 11 | `month` | Categorical (12) | `jan`, `feb`, `mar`, `apr`, `may`, `jun`, `jul`, `aug`, `sep`, `oct`, `nov`, `dec` | Campaign contact month |
| 12 | `campaign` | Numeric (int) | Valid `>= 1` · Train `1–63` | Number of contacts performed during the current campaign (including the scheduled call) |
| 13 | `pdays` | Numeric (int) | Valid `>= -1` · Train `-1` to `335` (full max `871`) | Days elapsed since prior campaign contact (`-1` = never contacted previously) |
| 14 | `previous` | Numeric (int) | Valid `>= 0` · Train `0–275` | Total contacts performed before this campaign |
| 15 | `poutcome` | Categorical (4) | `failure`, `other`, `success`, `unknown` | Outcome of the previous marketing campaign |

### Data Cleaning & Outlier Audit

| Quality Check | Raw Dataset (`17` cols) | Post-Cleaning (`16` cols, `duration` dropped) | Handling Decision |
| --- | ---: | ---: | --- |
| Total rows | 45,211 | 45,211 | All records retained; 0 hard-invalid rows removed |
| Missing cells (`NaN`) | 0 | 0 | Median imputation still included in pipeline for unseen inference gaps |
| Duplicate rows | 0 | 16 | 16 rows become identical pre-call profiles once `duration` is dropped; retained in chronological order |
| `'unknown'` category labels | 52,124 | 52,124 | Preserved explicitly as informative categories (e.g., `poutcome = unknown` matches `pdays = -1` in 99.99% of cases) |
| Negative balances (overdrafts) | 3,766 | 3,766 | Legitimate banking overdrafts retained; bounded via train-fitted winsorization |
| Invalid ranges (`age < 18`, impossible dates, `campaign < 1`, `pdays < -1`) | 0 | 0 | Enforced via `mcp_utils.validate_input()` on all live single and batch inputs |
| Heavy-tailed numeric outliers (`abs(z) > 3`) | `balance` (745), `campaign` (840), `pdays` (1,723), `previous` (582) | Handled in-pipeline | Rows kept; numeric features capped at training 1st/99th percentiles (`Winsorizer`) and standardized |

---

## 3. Application Preview & Core Workflows

### Lead Scorer (Pre-Call Simulator)

![Lead Scorer view showing the Loyal Subscriber preset at 75.0% High Priority with horizontal Threshold Calibration Track and Recharts diverging SHAP attributions](docs/screenshots/lead-scorer.png)

- **Horizontal Preset Bar:** One-click presets (`Loyal Subscriber` at `75.0%` High, `Active Salaried` at `14.9%` Medium, `Cold Overdraft` at `5.9%` Low, plus `Reset`). Active preset selection is computed from exact 15-field equality, so any manual edit immediately clears the preset highlight.
- **Pre-Call Validation & Controls:** Dynamically caps `Scheduled Day` to the selected month (`Feb <= 29`, `Apr/Jun/Sep/Nov <= 30`, others `<= 31`), supports negative overdraft balances with an inline status indicator, provides a `Never contacted previously (pdays = -1)` switch, and surfaces inline warnings/rejections directly from `mcp_utils.validate_input()`.
- **Precision Score Header & SHAP Panel:** Displays the isotonic-calibrated probability, raw model score, F1 classification cutoff (`15.0%`), a `0%–100%` horizontal Threshold Calibration Track with vertical markers at `13.5%` (Medium) and `23.4%` (High), call-center routing guidance, and a Recharts diverging horizontal bar chart paired with an exact value ledger.

### Campaign Queue (Batch Prioritizer)

![Campaign Queue view auto-loaded with 200 ranked leads, flat 4-column KPI strip, priority filter controls, and ranked contact table](docs/screenshots/campaign-queue.png)

- **Immediate Operational Queue:** Auto-loads the 200-lead `artifacts/sample_leads.csv` demo batch on startup so managers land directly on a live ranked dialer queue (`200` valid leads, `23` High-priority / `11.5%`, `16.1%` mean propensity, `4.84×` expected Top-10% lift capturing `48.4%` of expected conversions).
- **Leakage-Guarded CSV Upload & Export:** The `Upload CSV` dialog accepts comma- or semicolon-delimited files (auto-detected), automatically strips `duration` and `y` with an audit banner if uploaded, isolates invalid rows into an expandable rejection preview table, supports one-click `Reset to Demo`, and exports a sorted `<filename>_prioritized.csv` ready for dialer ingestion.
- **Row-Level On-Demand SHAP:** Clicking any row opens a slide-over `Sheet` displaying that lead's compact score header, 15-feature pre-call profile, and live `mcp_utils.shap_contributions()` attributions.

### Model & Governance

![Model & Governance view showing the 4-column test metric bar, Recharts Classification Quality and Global SHAP vs. EDA Spread charts, Confusion Matrix, and Benchmark tables](docs/screenshots/model-governance.png)

- **Audit Transparency:** Flat 4-column test metric bar against pre-modeling targets, Recharts visualizations for Precision/Recall/F1 and Global SHAP vs. training EDA spread, 4-cell confusion matrix, Priority Band Lift and Top-K% ranking tables, Candidate Model Benchmark, chronological drift profile, and formal leakage/caveat controls.

---

## 4. System Architecture

The repository uses a **Hybrid Streamlit Host + Pre-Built React Custom Component** architecture so Streamlit Community Cloud serves a full-bleed TypeScript/React interface with zero Node.js build step at deployment time.

```text
Browser (React / Vite / Tailwind / shadcn / Recharts inside iframe)
  │  1. User edits form, uploads CSV, or inspects row
  │     → Streamlit.setComponentValue({ type, ..., requestId })
  ▼
Streamlit Host (app.py)
  │  2. Deduplicates requestId in st.session_state
  │     → Calls src/inference.py (which strictly wraps top-level mcp_utils.py)
  │     → Loads cached artifacts/model_pipeline.joblib + shap_background.joblib + metadata.json
  │     → Updates st.session_state and triggers st.rerun()
  ▼
Browser (React Component receives updated payload via Streamlit.RENDER_EVENT)
  │  3. Resolves loading state when payload.lastRequestId === pending.requestId
  │     → Syncs exact content height via ResizeObserver → Streamlit.setFrameHeight()
```

### Architectural Guarantees

- **Pickle / Joblib Portability:** `mcp_utils.py` resides at the repository root and is imported as a top-level module by both `scripts/train_and_export.py` and `app.py`. Custom classes (`Winsorizer`, `CalibratedModel`) and functions (`select_raw`, `engineer`) are never defined under `__main__`, guaranteeing clean `joblib.load()` deserialization across Windows development and Linux cloud environments.
- **Zero-Clip Iframe Sizing:** Vite compiles with `base: "./"` so Streamlit serves relative bundle paths cleanly from `frontend/dist/`. `App.tsx` deliberately avoids `min-h-screen` (`100vh`) on its observed wrapper to prevent `ResizeObserver` feedback loops, maintaining exact bounded heights across `1440×900`, `1280×800`, and smaller viewports.
- **Zero Mock Data:** On initial session load, `app.py` executes live inference on both the default single lead and the 200-row `sample_leads.csv` queue through the same `src/inference.py` code paths used for custom uploads.

---

## 5. Modeling, Calibration & Evaluation

### Chronological Data Split (`SEED = 42`)

Because `bank-full.csv` is chronologically ordered, all partitioning preserves time order (no random shuffling) to prevent future-to-past leakage:

| Partition | Share | Rows | Positive Rate (`y = yes`) | Role |
| --- | ---: | ---: | ---: | --- |
| Training | 70% | 31,647 | 5.81% | Transformer fitting, 4-fold `TimeSeriesSplit` CV, hyperparameter search, model training |
| Validation | 10% | 4,521 | 13.12% | Model selection, calibrator selection & fitting, F1 threshold & quantile cut-offs |
| Test | 20% | 9,043 | 31.58% | Single untouched final evaluation |

### Production Pipeline (`USE_FE = False`) vs. Ablated Feature Engineering (`USE_FE = True`)

To prevent any ambiguity between what was evaluated in ablation and what runs in production:

| Pipeline Stage | Selected Production Pipeline (`USE_FE = False`, Active) | Ablated Feature-Engineered Candidate (`USE_FE = True`, Not Selected) |
| --- | --- | --- |
| Input Selection | `mcp_utils.select_raw()` validates and selects the 15 raw pre-call columns (`duration` strictly excluded) | `mcp_utils.engineer()` transforms raw inputs into `prior_contacts = campaign - 1`, `contacted_before = (pdays != -1)`, `pdays_clean` (`-1 -> NaN`), `log_balance = sign(balance) * log1p(abs(balance))`, `negative_balance`, `has_debt`, and `age_group` |
| Numeric Preprocessing | `SimpleImputer(median)` → train-fitted `Winsorizer(0.01, 0.99)` → `StandardScaler` on `age, balance, campaign, pdays, previous`; median impute + scale on `day` | Same winsorize + scale pipeline applied to `age, log_balance, prior_contacts, pdays_clean, previous`; passthrough on binary flags |
| Categorical Encoding | `OneHotEncoder(handle_unknown="ignore", sparse_output=False)` on 9 raw categoricals (preserving `'unknown'`) → **49 encoded features** | Same encoder on 9 raw categoricals + `age_group` |
| Role of `engineer()` in Production | Not in `model_pipeline.joblib` scoring path; used in `mcp_utils.shap_contributions()` and offline error/subgroup fairness diagnostics (`age_group`, `log_balance`, `prior_contacts`). `validate_input()` enforces raw `campaign >= 1` and `pdays >= -1` so no double-transformation ever occurs. | Evaluated in 4-fold `TimeSeriesSplit` ablation below |

### Feature-Engineering Ablation (4-Fold `TimeSeriesSplit` on Training Set)

| Model | `USE_FE` | 4-Fold CV ROC-AUC | CV Std |
| --- | --- | ---: | ---: |
| LogisticRegression | `False` (`select_raw`) | 0.5690 | 0.0390 |
| LogisticRegression | `True` (`engineer`) | 0.5768 | 0.0336 |
| RandomForest | `False` (`select_raw`) | 0.5589 | 0.0381 |
| RandomForest | `True` (`engineer`) | 0.5499 | 0.0400 |

Although `engineer()` improved Logistic Regression CV ROC-AUC (`0.5768` vs. `0.5690`), it lowered Random Forest CV ROC-AUC (`0.5499` vs. `0.5589`), making the aggregate cross-model CV mean marginally higher for `USE_FE = False` (`0.5640` vs. `0.5634`). Per the reproducible notebook selection rule (`scripts/train_and_export.py`), `USE_FE = False` was locked for model development.

### Candidate Model Benchmark (Validation Selection)

Class imbalance (`16.2:1` in training) was addressed without resampling (which distorts probability calibration); instead, `class_weight` was tuned inside CV folds. All figures below match `artifacts/metadata.json` verbatim:

| Model | Stage | 4-Fold CV ROC-AUC | CV Std | Validation ROC-AUC | Validation PR-AUC | Complexity |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **LogisticRegression** | **tuned (selected)** | **0.5696** | **0.0382** | **0.6891** | **0.3000** | 49 non-zero coefs (`C=10`, `class_weight=None`) |
| LogisticRegression | default | 0.5690 | 0.0390 | 0.6886 | 0.2991 | 49 non-zero coefs |
| RandomForest | tuned | 0.5579 | 0.0365 | 0.6541 | 0.2422 | 200 trees, 77,580 nodes |
| RandomForest | default | 0.5259 | 0.0152 | 0.6440 | 0.2266 | 100 trees, 682,754 nodes |
| DecisionTree | tuned | 0.5407 | 0.0304 | 0.5593 | 0.1475 | depth=5, leaves=13 |
| DecisionTree | default | 0.5008 | 0.0038 | 0.4937 | 0.1299 | depth=41, leaves=3,142 |

### Probability Calibration (Validation Set)

Platt scaling (`sigmoid`) and non-parametric `isotonic` regression were compared via 5-fold cross-validated Brier score on validation raw scores:

| Calibrator | 5-Fold Val CV Brier | Val Raw Brier / ECE | Val Calibrated Brier / ECE | Decision |
| --- | ---: | ---: | ---: | --- |
| Sigmoid (Platt) | 0.11413 | 0.1089 / 0.0491 | — | Not selected |
| **Isotonic Regression** | **0.11077** | **0.1089 / 0.0491** | **0.1042 / 0.0000** | **Selected & fitted on full validation set** |

### Untouched Test Set Results (`9,043` Leads)

Evaluated once using the validation-derived F1-optimal threshold (`>= 0.1500`) and fixed priority cut-offs:

| Metric | Test Result | Pre-Modeling Target | Assessment |
| --- | ---: | ---: | --- |
| ROC-AUC | **0.7066** | `> 0.70` | Met |
| PR-AUC | **0.4631** | — | Strong gain over `0.3158` test base rate |
| Accuracy | **0.7003** | — | Exceeds majority-class baseline (`0.6842`) |
| Precision | **0.5456** | — | At F1-optimal threshold `>= 0.1500` |
| Recall | **0.3060** | — | At F1-optimal threshold `>= 0.1500` |
| F1-Score | **0.3921** | — | Balanced binary decision metric |
| Lift@10% (Precision@10%) | **1.5341×** (`48.45%`) | `>= 2.0×` | Compressed by 31.58% test base rate (max theoretical lift `3.17×`) |
| Lift@20% (Recall@20%) | **1.7163×** (`34.31%`) | — | Top quintile captures `34.31%` of all test conversions |
| Brier Score (Before → After) | **0.2564 → 0.2595** | — | Slight post-shift Brier increase under isotonic step plateaus |
| Calibration ECE (Before → After) | **0.2350 → 0.2215** | `<= 0.05` | Improved over raw (`-0.0135`), but shifted above `0.05` due to base-rate drift |

**Test Confusion Matrix (`threshold = 0.1500`, `n = 9,043`):**

| | Predicted No (`< 0.1500`) | Predicted Yes (`>= 0.1500`) |
| --- | ---: | ---: |
| **Actual No (`y = 0`)** | True Negative: **5,459** | False Positive: **728** |
| **Actual Yes (`y = 1`)** | False Negative: **1,982** | True Positive: **874** |

### Priority Tiering & Ranking Performance

Priority cut-offs are fixed from validation score quantiles so batch assignments remain invariant across uploaded files:
- **High Priority:** Calibrated probability `>= 23.40%` (top 10% of validation scores, `90th` quantile).
- **Medium Priority:** Calibrated probability `13.48% – 23.39%` (next 20% of validation scores, `70th` quantile).
- **Low Priority:** Calibrated probability `< 13.48%` (bottom 70% of validation scores).

**Priority Band Lift (Test Set, base rate `31.58%`):**

| Priority Band | Cutoff | Customers | Acceptances | Acceptance Rate | Lift vs. Random |
| --- | --- | ---: | ---: | ---: | ---: |
| High | `>= 23.40%` | 1,393 | 745 | 53.48% | 1.6934× |
| Medium | `13.48% – 23.39%` | 514 | 293 | 57.00% | 1.8049× |
| Low | `< 13.48%` | 7,136 | 1,818 | 25.48% | 0.8067× |

**Top-K% Dialing Gains & Lift (Test Set, ranked descending by calibrated score):**

| Top K% Dialed | Customers Dialed | Precision@K | Recall@K (Conversions Captured) | Lift@K |
| --- | ---: | ---: | ---: | ---: |
| Top 5% | 452 | 46.24% | 7.32% | 1.4641× |
| Top 10% | 904 | 48.45% | 15.34% | 1.5341× |
| Top 20% | 1,808 | 54.20% | 34.31% | 1.7163× |
| Top 30% | 2,712 | 52.40% | 49.75% | 1.6590× |
| Top 50% | 4,521 | 45.63% | 72.23% | 1.4448× |

### Temporal Base-Rate Shift Analysis

Acceptance prevalence increased more than fivefold across the chronological horizon: **5.81%** (training) → **13.12%** (validation) → **31.58%** (test). This structural shift explains two test-set phenomena:

1. **Calibration ECE (`0.2215` on test vs. `0.0491` raw / `0.0000` calibrated on validation):** An isotonic calibrator anchored to a `13.12%` validation base rate systematically under-predicts probabilities when the downstream period converts at `31.58%`, adding ~`18–22` percentage points of calibration offset even while preserving ranking order (`ROC-AUC = 0.7066`).
2. **Lift@10% Ceiling:** Because `Lift@K = Precision@K / base_rate`, a `31.58%` base rate mathematically caps maximum achievable Lift@10% at `1 / 0.3158 = 3.17×` (even for a perfect oracle), compared with `17.2×` at a `5.81%` prevalence. Additionally, isotonic calibration produces tied top plateaus (notably October/March campaign bursts), explaining why `Lift@20%` (`1.7163×`) and the Medium band (`1.8049×`) outperform the raw top 10% (`1.5341×`).

---

## 6. Explainable AI (SHAP) Methodology

- **Explainer & Background:** Because the selected classifier is linear (`LogisticRegression`), `mcp_utils.shap_explain()` uses `shap.LinearExplainer` initialized with a 100-row transformed training background saved in `artifacts/shap_background.joblib` (baseline log-odds `= -3.0741`).
- **Feature Grouping:** One-hot encoded columns produced by `ColumnTransformer` (e.g., `cat__month_oct`, `cat__poutcome_success`) are summed back to their parent feature name via `mcp_utils._group()`, yielding one intuitive additive contribution per input attribute. When `USE_FE = False`, `src/inference.py` preserves exact `mcp_utils.shap_contributions()` calculations and resolves display values for raw `pdays`, `balance`, and `campaign` directly from the validated input row.
- **Global SHAP Importance vs. Training EDA Spread (`1,000` test leads, from `artifacts/metadata.json`):**

| Rank | Feature | Mean \|SHAP\| (Test Sample) | Training EDA Acceptance Spread | Interpretation |
| ---: | --- | ---: | ---: | --- |
| 1 | `month` | 0.7243 | 58.02 pp | Strongest learned signal; reflects campaign seasonality (`mar` 52.0% vs. `may` 6.7%) |
| 2 | `pdays` | 0.2756 | 0.00 pp | Quartile spread collapses because ~82% of training rows share `-1` (never contacted) |
| 3 | `poutcome` | 0.2241 | 14.70 pp | Prior campaign `success` strongly increases predicted log-odds |
| 4 | `marital` | 0.1704 | 2.55 pp | Secondary demographic signal |
| 5 | `age` | 0.0965 | 1.83 pp | Linear age weight (note `65+` and `<25` exhibit non-linear acceptance patterns) |
| 6 | `job` | 0.0929 | 6.96 pp | `retired` and `student` carry positive weights; `blue-collar` / `services` lower |
| 7 | `education` | 0.0834 | 2.68 pp | Tertiary education modestly lifts propensity |
| 8 | `loan` | 0.0594 | 1.42 pp | Active personal loan lowers conversion likelihood |
| 9 | `balance` | 0.0592 | 3.12 pp | Higher balances modestly raise propensity; overdrafts reduce it |
| 10 | `previous` | 0.0585 | 0.00 pp | Quartile spread collapses at `0`; prior contact count interacts with `pdays` and `poutcome` |

> **Interpretation Caveat:** SHAP attributions quantify additive contributions to the linear model's **raw log-odds** (the monotone input to isotonic calibration). They represent statistical associations learned from historical campaigns—not causal levers (for example, changing a scheduled call month does not causally guarantee higher conversion).

---

## 7. Limitations, Fairness & Production Governance

### Data & Modeling Limitations

- **Single Institution & Historical Window:** Trained exclusively on one Portuguese bank's campaigns from 2008–2010; macro interest-rate regimes, digital banking channels, and customer behavior differ in modern deployments.
- **Observational Selection Bias:** Only customers actually selected and contacted by the bank appear in `bank-full.csv`; unobserved marketing targeting rules are baked into historical labels.
- **Missing Identifiers & Explicit Year:** The dataset contains no unique customer ID (preventing repeat-customer entity grouping) and no explicit calendar year column.

### Subgroup Calibration & Top-20% Selection Audit (Test Set)

Quasi-sensitive attributes (`age`, `job`, `marital`, `balance`) are monitored across test subgroups (`n >= 50`, from `artifacts/metadata.json`):

| Dimension | Subgroup | Test Rows | Actual Rate | Mean Predicted | Share in Top 20% |
| --- | --- | ---: | ---: | ---: | ---: |
| Age Group | `<25` | 415 | 36.63% | 18.45% | 23.86% |
| Age Group | `25-34` | 3,190 | 28.84% | 17.39% | 19.75% |
| Age Group | `35-44` | 2,380 | 27.98% | 15.75% | 16.34% |
| Age Group | `45-54` | 1,383 | 32.32% | 16.99% | 16.92% |
| Age Group | `55-64` | 1,009 | 38.95% | 22.15% | 27.55% |
| Age Group | `65+` | 666 | 41.74% | 31.01% | 41.59% |
| Marital | `divorced` | 922 | 31.24% | 19.99% | 24.84% |
| Marital | `married` | 4,825 | 30.72% | 17.49% | 18.59% |
| Marital | `single` | 3,296 | 32.95% | 19.51% | 23.70% |
| Job (Highest / Lowest Top-20%) | `retired` | 897 | 41.92% | 30.15% | 42.14% |
| Job (Highest / Lowest Top-20%) | `unemployed` | 261 | 44.06% | 23.61% | 33.33% |
| Job (Highest / Lowest Top-20%) | `services` | 710 | 26.48% | 11.82% | 8.73% |
| Job (Highest / Lowest Top-20%) | `blue-collar` | 1,566 | 17.75% | 11.27% | 7.85% |

All subgroups are systematically under-predicted relative to actual test acceptance due to the temporal base-rate shift, and top-quintile selection concentrates heavily in `65+` (`41.6%`) and `retired` (`42.1%`) versus `blue-collar` (`7.9%`) and `services` (`8.7%`).

### Production Governance Recommendations

1. **Rolling Recalibration:** Refit the isotonic (or Platt) calibrator on the most recent 30–60 days of campaign outcomes whenever rolling ECE exceeds `0.05` or campaign prevalence shifts by more than `±3 pp`.
2. **Drift & Schema Monitoring:** Track Population Stability Index (PSI) across `month`, `contact`, `pdays`, and `poutcome` alongside `mcp_utils.validate_input()` out-of-range warning rates.
3. **Randomized Holdout Control:** Reserve a `5%–10%` unprioritized control slice during live campaigns to measure incremental lift cleanly and mitigate selection-bias feedback loops.
4. **Fairness Exposure Guardrails:** Audit top-decile/top-quintile outreach shares across demographic segments before deploying to regulated consumer lending or deposit campaigns.

---

## 8. Repository Structure, Local Development & Deployment

### Repository Structure

```text
.
├── app.py                        # Streamlit host (cached artifact load + bidirectional component bridge)
├── mcp_utils.py                  # Top-level preprocessing, Winsorizer, CalibratedModel, validation & SHAP
├── requirements.txt              # Pinned Python 3.12 dependencies matching exported joblib artifacts
├── .streamlit/
│   └── config.toml               # Monochrome theme and minimal server configuration
├── scripts/
│   └── train_and_export.py       # Reproducible training & artifact export script (SEED=42)
├── src/
│   ├── __init__.py
│   └── inference.py              # Single-lead scoring, batch CSV ranking, KPIs & row-level SHAP
├── artifacts/                    # Committed portable ML artifacts (total < 40 KB)
│   ├── model_pipeline.joblib     # 3.8 KB calibrated pipeline
│   ├── shap_background.joblib    # 3.8 KB LinearExplainer background
│   ├── metadata.json             # Complete test/val metrics, thresholds, categories & train ranges
│   └── sample_leads.csv          # 200-row pre-call demo campaign (no duration or y)
├── docs/
│   └── screenshots/              # 1440x900 live application screenshots embedded in README
│       ├── lead-scorer.png
│       ├── campaign-queue.png
│       └── model-governance.png
├── frontend/                     # Vite + React + TypeScript + Tailwind CSS + shadcn + Recharts
│   ├── src/
│   └── dist/                     # Committed static production bundle served directly by Streamlit
├── ml-final-project.ipynb        # Original end-to-end exploratory & modeling notebook
└── Idea.html                     # Project business context presentation
```

### Local Development Setup

#### 1. Clone and Run the Application (Python 3.12)

```bash
git clone https://github.com/Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model.git
cd marketing-conversion-prioritizer-ML-Model

python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements.txt
streamlit run app.py
```

#### 2. Re-Train and Export Artifacts (Optional)

Place `bank-full.csv` in `data/bank-full.csv` (or `bank+marketing.zip` in the repository root), then run:

```bash
python scripts/train_and_export.py
```

The script verifies `CalibratedModel.__module__ == "mcp_utils"`, exports all four files under `artifacts/`, reloads them, and asserts `validate_input`, `predict_proba`, and `shap_contributions` pass cleanly.

#### 3. Rebuild the React Custom Component (Optional, Node.js 20+)

```bash
cd frontend
npm install
npm run build
```

Commit the updated `frontend/dist/` output so Streamlit Community Cloud serves the latest UI without requiring Node.js.

### Streamlit Community Cloud Deployment

Both `artifacts/` and `frontend/dist/` are intentionally tracked in Git (while `frontend/node_modules/`, `.venv/`, and raw UCI archives are excluded via `.gitignore`):

1. Push updates to `Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model` on branch `main`.
2. In [share.streamlit.io](https://share.streamlit.io), point deployment to repository `Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model`, branch `main`, main file path `app.py`.
3. Under **Advanced settings**, select **Python 3.12** to match the exact package pins in `requirements.txt` (`streamlit==1.69.0`, `scikit-learn==1.10.0`, `pandas==3.1.2`, `numpy==2.5.5`, `scipy==1.18.1`, `joblib==1.6.0`, `shap==0.54.1`).
4. Deploy and verify the live app at [marketing-conversion-prioritizer-ml-model-vgomtz7v57zxe8aldwcb.streamlit.app](https://marketing-conversion-prioritizer-ml-model-vgomtz7v57zxe8aldwcb.streamlit.app/).
