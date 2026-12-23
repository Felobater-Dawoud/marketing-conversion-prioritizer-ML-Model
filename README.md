# Marketing Conversion Prioritizer

Production-grade pre-call propensity scoring, ranked outbound campaign prioritization, and Explainable AI (SHAP) dashboard built for banking marketing and call-center operations.

> **Live App:** _Deploy on Streamlit Community Cloud → `https://<your-app>.streamlit.app`_

---

## Architecture

This repository uses a **Hybrid Streamlit + Full-Bleed React Custom Component** architecture so Streamlit Community Cloud can serve a modern institutional React UI with zero Node.js build step at deploy time:

```text
├── app.py                        # Lightweight Streamlit host (cached artifacts + bidirectional bridge)
├── mcp_utils.py                  # Shared preprocessing, Winsorizer, CalibratedModel, validation & SHAP
├── src/
│   └── inference.py              # Single-lead scoring, batch CSV ranking, KPIs & on-demand SHAP
├── scripts/
│   └── train_and_export.py       # Reproducible training & artifact export (SEED=42, chronological split)
├── artifacts/                    # Tracked portable ML artifacts (<10 KB total + 200-row demo CSV)
│   ├── model_pipeline.joblib
│   ├── shap_background.joblib
│   ├── metadata.json
│   └── sample_leads.csv
├── frontend/                     # Vite + React + TypeScript + Tailwind CSS + shadcn + 21st.dev UI
│   ├── src/
│   └── dist/                     # Pre-built static bundle served directly by Streamlit
├── .streamlit/config.toml        # Neutral theme & minimal toolbar configuration
└── requirements.txt              # Pinned Python 3.12 dependencies matching exported joblib artifacts
```

---

## Model & Evaluation Summary (Untouched Chronological Test Set)

Trained on the **UCI Bank Marketing** dataset (`bank-full.csv`, 45,211 records, May 2008 – Nov 2010) with a strict chronological `70% / 10% / 20%` split (`SEED=42`) and **15 pre-call features only** (`duration` excluded to eliminate post-call leakage):

| Metric | Test Result | Pre-Modeling Target | Notes |
| --- | ---: | ---: | --- |
| **Selected Pipeline** | Tuned Logistic Regression (`C=10`) + Isotonic Calibration | Reproducible pipeline | 49 non-zero coefficients (`USE_FE=False`) |
| **ROC-AUC** | **0.7066** | `> 0.70` | Met on untouched test window |
| **PR-AUC** | **0.4631** | Secondary check | Test base rate `31.6%` |
| **Precision / Recall / F1** | **54.6% / 30.6% / 39.2%** | Balanced F1 threshold | Val F1-optimal cutoff `≥ 15.0%` |
| **Lift@10% (Lift@20%)** | **1.53×** (`1.73×` @ 20%) | `≥ 2.0×` | Shifted 31.6% test base rate caps theoretical max lift at `3.17×` |
| **Calibration ECE** | **0.2215** (raw `0.2350`) | `≤ 0.05` | Val raw ECE `0.0491`; temporal base-rate shift (5.8% → 13.1% → 31.6%) drives test drift |
| **Priority Cut-offs** | **High ≥ 23.4% · Medium ≥ 13.5% · Low < 13.5%** | Fixed val quantiles | Top 10% / Next 20% / Bottom 70% of validation scores |

---

## Interactive Capabilities

1. **Single Customer Scorer (Pre-Call Simulator):** Grouped 15-feature form with overdraft balance support, `Never Contacted Previously (pdays = -1)` toggle, inline `mcp_utils.validate_input` notices, 3 live personas, animated radial probability gauge, call-center action guidance, and diverging SHAP top-driver bars.
2. **Batch Campaign Prioritizer:** Drag-and-drop CSV upload (auto-detecting `;` or `,`), one-click **Load Demo Campaign**, automatic exclusion notice for `duration`/`y`, executive KPI Bento strip, searchable/sortable/paginated **Ranked Contact List**, slide-over `Sheet` with live on-demand row-level SHAP attributions, and **Download Prioritized CSV**.
3. **Model Card & Governance:** Untouched test metrics vs. pre-modeling targets, Precision/Recall/F1 & confusion matrix, Top-K lift table, global SHAP vs. EDA spread, model benchmark comparison, and leakage/selection-bias governance controls.

---

## Local Development

### 1. Run the App Locally
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
streamlit run app.py
```

### 2. Re-train & Export ML Artifacts (Optional)
Place `bank-full.csv` in `data/bank-full.csv` (or `bank+marketing.zip` in the repo root), then run:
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

## Deploying to Streamlit Community Cloud

1. Push this repository to GitHub (keeping `artifacts/` and `frontend/dist/` committed).
2. Open [share.streamlit.io](https://share.streamlit.io), select your repository and branch, set **Main file path** to `app.py`, and select **Python 3.12** under Advanced Settings.
3. Click **Deploy** — Streamlit Cloud installs `requirements.txt` and serves the pre-built React frontend seamlessly.
