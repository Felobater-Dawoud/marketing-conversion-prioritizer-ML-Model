# Marketing Conversion Prioritizer

Pre-call conversion propensity scoring, ranked outbound campaign prioritization, and local SHAP explainability for retail banking term-deposit campaigns.

**Live Application:** [marketing-conversion-prioritizer-ml-model-vgomtz7v57zxe8aldwcb.streamlit.app](https://marketing-conversion-prioritizer-ml-model-vgomtz7v57zxe8aldwcb.streamlit.app/)  
**Repository:** [Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model](https://github.com/Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model)

---

## Overview

Outbound banking marketing teams operate under finite call-center capacity. Calling every customer uniformly wastes agent hours on low-propensity leads while delaying outreach to high-intent clients.

Marketing Conversion Prioritizer trains a leak-free, calibrated binary classification pipeline on historical campaign interactions (UCI Bank Marketing, Moro et al., 2014) and serves three operational workflows:

1. **Lead Scorer:** Interactive pre-call simulator accepting all 15 pre-dial attributes, outputting isotonic-calibrated acceptance probabilities, High / Medium / Low priority tiers, call-center routing guidance, and exact per-feature SHAP log-odds attributions.
2. **Campaign Queue:** Ranked outbound dialing queue supporting comma- or semicolon-delimited CSV uploads with automated leakage guards (stripping `duration` and `y` if present), row-level validation reporting, campaign lift KPIs, slide-over SHAP inspection, and prioritized CSV export.
3. **Model & Governance:** Transparent audit view comparing untouched chronological test metrics against pre-modeling targets, alongside precision/recall/F1 breakdowns, global SHAP vs. EDA validation, model selection benchmarks, and risk governance controls.

---

## Architecture

The application uses a hybrid **Streamlit Host + Pre-Built React Custom Component** pattern designed for reliable deployment on Streamlit Community Cloud without requiring Node.js at runtime:

- **Streamlit Host (`app.py`):** Loads serialized model artifacts once via `@st.cache_resource`, auto-initializes the default lead and 200-row demo campaign queue in session state, handles bidirectional JSON events with request-ID deduplication, and renders the compiled React bundle edge-to-edge.
- **Inference & Explainability (`src/inference.py` + `mcp_utils.py`):** Top-level `mcp_utils.py` defines all custom transformers (`Winsorizer`), calibration wrappers (`CalibratedModel`), input validators (`validate_input`), and SHAP helpers (`shap_explain`, `shap_contributions`) so `joblib.load()` resolves identically across local and cloud environments. `src/inference.py` wraps `mcp_utils.py` for single-lead scoring, delimiter-aware batch ranking, KPI aggregation, and on-demand row-level SHAP attribution.
- **React / TypeScript Custom Component (`frontend/` → `frontend/dist/`):** Built with Vite, React, TypeScript, Tailwind CSS, `shadcn/ui`, Recharts, and `streamlit-component-lib`. The compiled static bundle in `frontend/dist/` is committed to Git and served directly by Streamlit.

---

## ML Pipeline & Evaluation Summary

### Chronological Data Split (`SEED = 42`)

Because `bank-full.csv` (45,211 rows, May 2008 – November 2010) is chronologically ordered, the dataset is split sequentially without shuffling to reflect forward-looking production deployment:

| Partition | Share | Rows | Positive Rate (`y = yes`) | Role |
| --- | ---: | ---: | ---: | --- |
| Training | 70% | 31,647 | 5.81% | Preprocessing fit, 4-fold `TimeSeriesSplit` CV, model training |
| Validation | 10% | 4,521 | 13.12% | Model selection, calibrator selection & fit, threshold cut-offs |
| Test | 20% | 9,043 | 31.58% | Single untouched final evaluation |

### Leakage Prevention & Data Integrity Controls

| Control | Implementation | Rationale |
| --- | --- | --- |
| Post-call duration removal | `duration` strictly dropped before modeling and auto-stripped at CSV upload | Call length is only observed after dialing |
| Prior campaign contact count | Raw `campaign` (`>= 1`) passed into pipeline; `mcp_utils.engineer()` derives `prior_contacts = campaign - 1` | Avoids counting the unplaced current call or double-subtracting |
| Sentinel recency encoding | `pdays = -1` preserved as "never contacted previously" | Prevents treating `-1` as a numeric day duration |
| Unknown category preservation | `unknown` kept as an explicit category (`OneHotEncoder(handle_unknown="ignore")`) | Missing contact/outcome labels carry predictive signal |
| Fold-safe outlier handling | Median imputation, train-fitted 1st/99th percentile `Winsorizer`, and scaling inside `ColumnTransformer` | Retains legitimate overdrafts and high balances without leakage |
| Validation-only calibration | Isotonic vs. Platt sigmoid compared via 5-fold CV Brier on validation; fixed quantile cut-offs (`90th` / `70th`) | Separates probability calibration from training fit and test evaluation |

### Candidate Model Benchmark (Validation Selection)

Feature-engineering ablation (`USE_FE in {False, True}`) over 4-fold `TimeSeriesSplit` selected `USE_FE = False`, and hyperparameter search selected **Tuned Logistic Regression (`C=10`, `class_weight=None`)** by validation ROC-AUC, paired with **Isotonic Calibration** (5-fold validation CV Brier `0.11077` vs. `0.11413` for sigmoid):

| Model | Stage | 4-Fold CV ROC-AUC | Validation ROC-AUC | Validation PR-AUC | Complexity |
| --- | --- | ---: | ---: | ---: | --- |
| **LogisticRegression** | **tuned (selected)** | **0.5696** | **0.6891** | **0.3000** | 49 non-zero coefs |
| LogisticRegression | default | 0.5690 | 0.6886 | 0.2991 | 49 non-zero coefs |
| RandomForest | default | 0.5259 | 0.6440 | 0.2266 | 100 trees, 682,754 nodes |
| RandomForest | tuned | 0.5590 | 0.6398 | 0.2187 | 200 trees, 88,178 nodes |
| DecisionTree | tuned | 0.5407 | 0.5593 | 0.1475 | depth=5, leaves=13 |
| DecisionTree | default | 0.5008 | 0.4937 | 0.1299 | depth=41, leaves=3,142 |

### Untouched Test Set Results

Evaluated once on the final 9,043 chronological test records (F1-optimal threshold `>= 0.150`; priority tiers `High >= 0.234`, `Medium >= 0.135`, `Low < 0.135`):

| Metric | Test Result | Pre-Modeling Target | Assessment |
| --- | ---: | ---: | --- |
| ROC-AUC | **0.7066** | `> 0.70` | Target met |
| PR-AUC | **0.4631** | — | Above 0.3158 test prevalence |
| Precision / Recall / F1 | **0.5456 / 0.3060 / 0.3921** | — | Confusion matrix: TP 874, FP 728, FN 1,982, TN 5,459 |
| Accuracy | **0.7003** | — | Beats majority baseline (0.6842) |
| Lift@10% (Precision@10%) | **1.534×** (48.5%) | `>= 2.0×` | Shifted 31.6% base rate caps theoretical max lift at 3.17× |
| Lift@20% (Recall@20%) | **1.716×** (34.3%) | — | Top quintile captures 34.3% of all test conversions |
| Calibration ECE | **0.2215** (raw `0.2350`) | `<= 0.05` | Validation raw ECE was 0.0491; drift driven by temporal base-rate shift |

**Temporal Base-Rate Shift Note:** Campaign acceptance rose sharply over the collection period from **5.81%** (training) and **13.12%** (validation) to **31.58%** (test). While ranking discrimination remains above target (`ROC-AUC = 0.7066`), probability calibration and top-decile lift naturally compress under severe upward prevalence shift, demonstrating the need for periodic recalibration in production.

---

## Repository Structure

```text
.
├── app.py                        # Streamlit host and bidirectional custom component bridge
├── mcp_utils.py                  # Shared preprocessing, Winsorizer, CalibratedModel, validation & SHAP
├── requirements.txt              # Pinned Python 3.12 dependencies matching exported joblib artifacts
├── .streamlit/config.toml        # Monochrome theme and minimal server configuration
├── scripts/
│   └── train_and_export.py       # Reproducible training and artifact export pipeline (SEED=42)
├── src/
│   └── inference.py              # Single-lead, batch CSV, KPI, and row-level SHAP engine
├── artifacts/                    # Committed portable ML artifacts (<10 KB model + 200-row demo CSV)
│   ├── model_pipeline.joblib
│   ├── shap_background.joblib
│   ├── metadata.json
│   └── sample_leads.csv
└── frontend/                     # Vite + React + TypeScript + Tailwind CSS + shadcn + Recharts
    ├── src/
    └── dist/                     # Pre-built production bundle served by Streamlit
```

---

## Local Development

### Prerequisites

- Python 3.12
- Node.js 20+ (only required if modifying the React frontend)

### 1. Clone & Run the Application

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

### 2. Reproduce Training & Artifacts (Optional)

Place `bank-full.csv` in `data/bank-full.csv` (or `bank+marketing.zip` in the repository root) and run:

```bash
python scripts/train_and_export.py
```

### 3. Rebuild the React Frontend (Optional)

```bash
cd frontend
npm install
npm run build
```

---

## Streamlit Community Cloud Deployment

Both `artifacts/` and `frontend/dist/` are intentionally committed so Streamlit Community Cloud serves the full React application without a Node.js build step:

1. Push `Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model` to GitHub (`main` branch).
2. In [share.streamlit.io](https://share.streamlit.io), create a new app pointing to `Felobater-Dawoud/marketing-conversion-prioritizer-ML-Model`, branch `main`, main file `app.py`.
3. Under **Advanced settings**, select **Python 3.12** to match the pinned versions in `requirements.txt`.
4. Deploy.
