"""Modular inference engine wrapping top-level `mcp_utils` for single-lead scoring,
batch campaign prioritization, and on-demand SHAP explainability.
"""

from __future__ import annotations

import csv
import io
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import joblib
import numpy as np
import pandas as pd

import mcp_utils  # noqa: F401 - ensure top-level module registered for joblib unpickling
from mcp_utils import (
    CAT_RAW,
    MONTHS,
    NUM_RAW,
    RAW_FEATURES,
    shap_contributions,
    validate_input,
)

ARTIFACTS_DIR = ROOT / "artifacts"

FEATURE_LABELS: dict[str, str] = {
    "age": "Customer Age",
    "age_group": "Age Bracket",
    "job": "Occupation",
    "marital": "Marital Status",
    "education": "Education Level",
    "default": "Credit in Default",
    "balance": "Account Balance",
    "log_balance": "Account Balance (Log)",
    "negative_balance": "Overdraft Flag",
    "housing": "Housing Mortgage",
    "loan": "Personal Loan",
    "has_debt": "Active Debt",
    "contact": "Contact Channel",
    "day": "Scheduled Day of Month",
    "month": "Campaign Month",
    "campaign": "Campaign Contacts",
    "prior_contacts": "Prior Campaign Contacts",
    "pdays": "Days Since Contact",
    "pdays_clean": "Days Since Contact",
    "contacted_before": "Previously Contacted",
    "previous": "Prior Campaign Touches",
    "poutcome": "Previous Outcome",
}

DEFAULT_PERSONAS: list[dict[str, Any]] = [
    {
        "id": "high_loyal",
        "name": "High-Potential Loyal Client",
        "subtitle": "Prior campaign subscriber · debt-free · April cellular outreach",
        "expected_tier": "High",
        "lead": {
            "age": 68,
            "job": "retired",
            "marital": "married",
            "education": "tertiary",
            "default": "no",
            "balance": 4250,
            "housing": "no",
            "loan": "no",
            "contact": "cellular",
            "day": 16,
            "month": "apr",
            "campaign": 1,
            "pdays": 92,
            "previous": 2,
            "poutcome": "success",
        },
    },
    {
        "id": "mid_active",
        "name": "Mid-Tier Active Lead",
        "subtitle": "Debt-free salaried client · never contacted before · April window",
        "expected_tier": "Medium",
        "lead": {
            "age": 41,
            "job": "admin.",
            "marital": "married",
            "education": "secondary",
            "default": "no",
            "balance": 1950,
            "housing": "no",
            "loan": "no",
            "contact": "cellular",
            "day": 18,
            "month": "apr",
            "campaign": 2,
            "pdays": -1,
            "previous": 0,
            "poutcome": "unknown",
        },
    },
    {
        "id": "low_cold",
        "name": "Low-Priority Cold Lead",
        "subtitle": "Overdraft balance · dual loans · repeated May contacts",
        "expected_tier": "Low",
        "lead": {
            "age": 44,
            "job": "blue-collar",
            "marital": "married",
            "education": "secondary",
            "default": "no",
            "balance": -320,
            "housing": "yes",
            "loan": "yes",
            "contact": "unknown",
            "day": 18,
            "month": "may",
            "campaign": 6,
            "pdays": -1,
            "previous": 0,
            "poutcome": "unknown",
        },
    },
]


def load_artifacts(artifacts_dir: Path | None = None) -> tuple[Any, Any, dict[str, Any], Path]:
    """Load calibrated model pipeline, SHAP background, metadata, and demo CSV path."""
    base = artifacts_dir or ARTIFACTS_DIR
    model = joblib.load(base / "model_pipeline.joblib")
    bg_path = base / "shap_background.joblib"
    background = joblib.load(bg_path) if bg_path.exists() else None
    metadata = json.loads((base / "metadata.json").read_text(encoding="utf-8"))
    sample_csv_path = base / "sample_leads.csv"
    return model, background, metadata, sample_csv_path


def assign_tier(probability: float, meta: dict[str, Any]) -> str:
    """Assign High / Medium / Low priority tier using fixed validation cut-offs."""
    high_cut = float(meta["thresholds"]["high"])
    med_cut = float(meta["thresholds"]["medium"])
    if probability >= high_cut:
        return "High"
    if probability >= med_cut:
        return "Medium"
    return "Low"


def action_guidance(tier: str, probability: float, meta: dict[str, Any]) -> dict[str, str]:
    """Return institutional call-center guidance aligned with calibrated probability tier."""
    high_pct = meta["thresholds"]["high"] * 100
    med_pct = meta["thresholds"]["medium"] * 100
    if tier == "High":
        return {
            "headline": "Priority 1 — Route to Senior Relationship Advisor",
            "detail": (
                f"Calibrated probability ({probability * 100:.1f}%) clears the Top-10% "
                f"High-priority threshold (≥ {high_pct:.1f}%). Schedule immediate outbound call "
                f"with tailored term-deposit offer."
            ),
            "sla": "Immediate queue · Same-day outreach",
        }
    if tier == "Medium":
        return {
            "headline": "Priority 2 — Standard Outbound Queue",
            "detail": (
                f"Calibrated probability ({probability * 100:.1f}%) falls in the Medium band "
                f"({med_pct:.1f}%–{high_pct:.1f}%). Include in secondary call waves or pair "
                f"with a low-cost digital pre-touch."
            ),
            "sla": "Secondary wave · 24–72h window",
        }
    return {
        "headline": "Priority 3 — Defer Direct Calling",
        "detail": (
            f"Calibrated probability ({probability * 100:.1f}%) is below the Medium cut-off "
            f"(< {med_pct:.1f}%). Preserve agent capacity for higher-lift tiers; consider "
            f"automated email/in-app nurture instead."
        ),
        "sla": "Automated nurture · Hold voice budget",
    }


def _format_feature_value(feature: str, raw_val: Any) -> str:
    if raw_val is None or (isinstance(raw_val, float) and np.isnan(raw_val)):
        return "—"
    if feature == "pdays":
        try:
            v = int(float(raw_val))
            return "Never contacted (-1)" if v == -1 else f"{v} days"
        except (ValueError, TypeError):
            return str(raw_val)
    if feature == "balance":
        try:
            v = float(raw_val)
            sign = "-" if v < 0 else ""
            return f"{sign}€{abs(v):,.0f}"
        except (ValueError, TypeError):
            return str(raw_val)
    if feature == "age":
        try:
            return f"{int(float(raw_val))} yrs"
        except (ValueError, TypeError):
            return str(raw_val)
    if feature in ("campaign", "prior_contacts", "previous"):
        try:
            v = int(float(raw_val))
            return f"{v} call{'s' if v != 1 else ''}"
        except (ValueError, TypeError):
            return str(raw_val)
    if feature == "day":
        try:
            return f"Day {int(float(raw_val))}"
        except (ValueError, TypeError):
            return str(raw_val)
    if feature == "month":
        return str(raw_val).capitalize()
    if isinstance(raw_val, str):
        return raw_val.replace("-", " ").title() if raw_val != "unknown" else "Unknown"
    return str(raw_val)


def explain_valid_row(
    valid_row_df: pd.DataFrame,
    model: Any,
    background: Any,
    top_n: int = 10,
) -> tuple[list[dict[str, Any]], float]:
    """Compute per-feature SHAP contributions directly via `mcp_utils.shap_contributions`."""
    contrib_df, base_val = shap_contributions(model.pipeline, valid_row_df.iloc[[0]], background)
    raw_series = valid_row_df.iloc[0]

    drivers: list[dict[str, Any]] = []
    for _, row in contrib_df.head(top_n).iterrows():
        feat = str(row["feature"])
        val = row["value"]
        # When USE_FE=False, mcp_utils.shap_contributions looks up engineered cols,
        # leaving raw `pdays`/`balance`/`campaign` blank — fall back cleanly to raw_series.
        if (val == "" or pd.isna(val)) and feat in raw_series.index:
            val = raw_series[feat]
        contrib = float(row["contribution"])
        drivers.append(
            {
                "feature": feat,
                "label": FEATURE_LABELS.get(feat, feat.replace("_", " ").title()),
                "contribution": round(contrib, 4),
                "direction": "positive" if contrib >= 0 else "negative",
                "rawValue": None if pd.isna(val) else (val.item() if hasattr(val, "item") else val),
                "displayValue": _format_feature_value(feat, val),
            }
        )
    return drivers, round(float(base_val), 4)


def score_single_lead(
    lead: dict[str, Any],
    model: Any,
    background: Any,
    meta: dict[str, Any],
) -> dict[str, Any]:
    """Validate, score, tier, and SHAP-explain a single pre-call customer profile."""
    df_in = pd.DataFrame([{col: lead.get(col) for col in RAW_FEATURES}])
    valid, bad, errors, warnings_list = validate_input(df_in, meta)

    if valid is None or len(valid) == 0:
        bad_reason = ""
        if bad is not None and len(bad) > 0 and "validation_problem" in bad.columns:
            bad_reason = str(bad["validation_problem"].iloc[0]).rstrip("; ")
        return {
            "ok": False,
            "errors": errors or ([bad_reason] if bad_reason else ["Invalid customer input."]),
            "warnings": warnings_list,
            "validationProblem": bad_reason,
        }

    prob = float(model.predict_proba(valid)[0, 1])
    raw_score = float(model.raw_scores(valid)[0])
    tier = assign_tier(prob, meta)
    drivers, base_value = explain_valid_row(valid, model, background, top_n=10)

    normalized = {}
    for col in RAW_FEATURES:
        v = valid.iloc[0][col]
        normalized[col] = v.item() if hasattr(v, "item") else v

    return {
        "ok": True,
        "probability": round(prob, 4),
        "rawScore": round(raw_score, 4),
        "tier": tier,
        "guidance": action_guidance(tier, prob, meta),
        "warnings": warnings_list,
        "errors": [],
        "drivers": drivers,
        "baseValue": base_value,
        "normalizedLead": normalized,
    }


def detect_csv_separator(csv_text: str) -> str:
    """Auto-detect `;` or `,` delimiter from the first non-empty line."""
    for line in csv_text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        semi = stripped.count(";")
        comma = stripped.count(",")
        if semi > comma:
            return ";"
        if comma > 0:
            return ","
        try:
            dialect = csv.Sniffer().sniff(stripped, delimiters=";,")
            return dialect.delimiter
        except csv.Error:
            return ","
    return ","


def score_batch_csv(
    csv_text: str,
    filename: str,
    model: Any,
    meta: dict[str, Any],
    max_table_rows: int = 5000,
) -> tuple[dict[str, Any], pd.DataFrame | None]:
    """Validate, score, rank, and summarize a batch campaign CSV using `mcp_utils`."""
    cleaned_text = csv_text.lstrip("\ufeff").strip()
    if not cleaned_text:
        return {
            "ok": False,
            "filename": filename,
            "errors": ["Uploaded CSV file is empty."],
            "warnings": [],
        }, None

    sep = detect_csv_separator(cleaned_text)
    try:
        raw_df = pd.read_csv(io.StringIO(cleaned_text), sep=sep)
    except Exception as exc:
        return {
            "ok": False,
            "filename": filename,
            "errors": [f"Could not parse CSV (detected delimiter '{sep}'): {exc}"],
            "warnings": [],
        }, None

    cleaned_cols = [str(c).strip() for c in raw_df.columns]
    ignored_columns = [c for c in ("duration", "y") if c in cleaned_cols]

    valid, bad, errors, warnings_list = validate_input(raw_df, meta)

    rejected_preview: list[dict[str, Any]] = []
    rejected_count = 0
    if bad is not None and len(bad) > 0:
        rejected_count = int(len(bad))
        for idx, row in bad.head(50).iterrows():
            rejected_preview.append(
                {
                    "rowNumber": int(idx) + 2,  # 1-based + header line
                    "problem": str(row.get("validation_problem", "")).rstrip("; "),
                    "age": str(row.get("age", "")),
                    "job": str(row.get("job", "")),
                    "month": str(row.get("month", "")),
                }
            )

    if valid is None or len(valid) == 0:
        return {
            "ok": False,
            "filename": filename,
            "separator": sep,
            "totalRawRows": int(len(raw_df)),
            "validRows": 0,
            "rejectedRowsCount": rejected_count,
            "rejectedPreview": rejected_preview,
            "ignoredColumns": ignored_columns,
            "errors": errors or ["No valid rows remained after validation."],
            "warnings": warnings_list,
        }, None

    probs = model.predict_proba(valid)[:, 1]
    raw_scores = model.raw_scores(valid)
    high_cut = float(meta["thresholds"]["high"])
    med_cut = float(meta["thresholds"]["medium"])

    tiers = np.where(probs >= high_cut, "High", np.where(probs >= med_cut, "Medium", "Low"))

    ranked = valid.copy()
    ranked["_orig_row"] = valid.index.to_numpy() + 1
    ranked["_prob"] = probs
    ranked["_raw_score"] = raw_scores
    ranked["_tier"] = tiers
    ranked = ranked.sort_values(by=["_prob", "_raw_score"], ascending=[False, False]).reset_index(drop=True)
    ranked["_rank"] = np.arange(1, len(ranked) + 1)

    n_valid = len(ranked)
    high_count = int((ranked["_tier"] == "High").sum())
    med_count = int((ranked["_tier"] == "Medium").sum())
    low_count = int((ranked["_tier"] == "Low").sum())

    avg_prob = float(ranked["_prob"].mean())
    median_prob = float(ranked["_prob"].median())
    max_prob = float(ranked["_prob"].max())

    top10_n = max(1, int(round(n_valid * 0.10)))
    top10_probs = ranked["_prob"].iloc[:top10_n]
    top10_avg = float(top10_probs.mean())
    total_exp_conv = float(ranked["_prob"].sum())
    top10_exp_conv = float(top10_probs.sum())

    est_lift_10 = float(top10_avg / avg_prob) if avg_prob > 1e-9 else 1.0
    est_capture_10 = float(top10_exp_conv / total_exp_conv) if total_exp_conv > 1e-9 else 0.10

    # Compact 16-point score curve (sorted descending by rank) for sparklines
    sample_idx = np.linspace(0, n_valid - 1, min(16, n_valid), dtype=int)
    prob_curve = [round(float(ranked["_prob"].iloc[i]) * 100, 2) for i in sample_idx]
    cum_gain_curve = [
        round(float(ranked["_prob"].iloc[: i + 1].sum() / total_exp_conv) * 100, 1)
        if total_exp_conv > 1e-9
        else 0.0
        for i in sample_idx
    ]
    # Histogram of probabilities in 12 buckets for High-priority density sparkline
    hist_counts, _ = np.histogram(ranked["_prob"].to_numpy(), bins=12, range=(0.0, 1.0))
    prob_histogram = [int(x) for x in hist_counts]

    # Build prioritized CSV export string
    export_df = pd.DataFrame(
        {
            "rank": ranked["_rank"],
            "priority_tier": ranked["_tier"],
            "conversion_probability": ranked["_prob"].round(4),
            "raw_score": ranked["_raw_score"].round(4),
        }
    )
    for col in RAW_FEATURES:
        export_df[col] = ranked[col]
    prioritized_csv = export_df.to_csv(index=False)

    # Convert top `max_table_rows` to compact JSON rows for interactive client table
    display_df = ranked.iloc[:max_table_rows]
    rows_payload: list[dict[str, Any]] = []
    for pos, row in display_df.iterrows():
        rec: dict[str, Any] = {
            "rowIdx": int(pos),
            "rank": int(row["_rank"]),
            "sourceRow": int(row["_orig_row"]),
            "probability": round(float(row["_prob"]), 4),
            "rawScore": round(float(row["_raw_score"]), 4),
            "tier": str(row["_tier"]),
        }
        for col in RAW_FEATURES:
            v = row[col]
            rec[col] = v.item() if hasattr(v, "item") else v
        rows_payload.append(rec)

    truncated_notice = None
    if n_valid > max_table_rows:
        truncated_notice = (
            f"Showing top {max_table_rows:,} ranked leads in the interactive table; "
            f"all {n_valid:,} valid leads are included in the downloadable CSV."
        )

    result = {
        "ok": True,
        "filename": filename,
        "separator": sep,
        "totalRawRows": int(len(raw_df)),
        "validRows": n_valid,
        "rejectedRowsCount": rejected_count,
        "rejectedPreview": rejected_preview,
        "ignoredColumns": ignored_columns,
        "errors": errors,
        "warnings": warnings_list,
        "truncatedNotice": truncated_notice,
        "kpis": {
            "validLeads": n_valid,
            "highPriorityLeads": high_count,
            "highPriorityShare": round(high_count / n_valid, 4),
            "mediumPriorityLeads": med_count,
            "lowPriorityLeads": low_count,
            "avgProbability": round(avg_prob, 4),
            "medianProbability": round(median_prob, 4),
            "maxProbability": round(max_prob, 4),
            "top10Count": top10_n,
            "top10AvgProbability": round(top10_avg, 4),
            "estimatedLift10": round(est_lift_10, 2),
            "estimatedCapture10": round(est_capture_10, 4),
            "expectedConversionsTotal": round(total_exp_conv, 1),
            "expectedConversionsTop10": round(top10_exp_conv, 1),
            "probCurve": prob_curve,
            "cumGainCurve": cum_gain_curve,
            "probHistogram": prob_histogram,
        },
        "rows": rows_payload,
        "exportCsv": prioritized_csv,
    }

    # Keep only RAW_FEATURES + scores in cached DataFrame for on-demand SHAP
    cache_df = ranked[RAW_FEATURES + ["_rank", "_prob", "_raw_score", "_tier", "_orig_row"]].copy()
    return result, cache_df


def explain_batch_row(
    cached_ranked_df: pd.DataFrame,
    row_idx: int,
    model: Any,
    background: Any,
    meta: dict[str, Any],
) -> dict[str, Any]:
    """Compute live SHAP explanation for a selected lead from the ranked batch table."""
    if cached_ranked_df is None or row_idx < 0 or row_idx >= len(cached_ranked_df):
        return {"ok": False, "error": "Selected lead is no longer available in session."}

    row_slice = cached_ranked_df.iloc[[row_idx]]
    valid_only = row_slice[RAW_FEATURES].copy()
    prob = float(row_slice["_prob"].iloc[0])
    raw_score = float(row_slice["_raw_score"].iloc[0])
    tier = str(row_slice["_tier"].iloc[0])
    rank = int(row_slice["_rank"].iloc[0])
    source_row = int(row_slice["_orig_row"].iloc[0])

    drivers, base_value = explain_valid_row(valid_only, model, background, top_n=10)
    profile = {}
    for col in RAW_FEATURES:
        v = valid_only.iloc[0][col]
        profile[col] = v.item() if hasattr(v, "item") else v

    return {
        "ok": True,
        "rowIdx": row_idx,
        "rank": rank,
        "sourceRow": source_row,
        "probability": round(prob, 4),
        "rawScore": round(raw_score, 4),
        "tier": tier,
        "guidance": action_guidance(tier, prob, meta),
        "baseValue": base_value,
        "drivers": drivers,
        "profile": profile,
    }


def get_personas_with_scores(
    model: Any,
    background: Any,
    meta: dict[str, Any],
) -> list[dict[str, Any]]:
    """Return the 3 realistic presets annotated with live model probabilities & tiers."""
    out = []
    for p in DEFAULT_PERSONAS:
        res = score_single_lead(p["lead"], model, background, meta)
        out.append(
            {
                "id": p["id"],
                "name": p["name"],
                "subtitle": p["subtitle"],
                "lead": p["lead"],
                "previewProbability": res.get("probability", 0.0),
                "previewTier": res.get("tier", p["expected_tier"]),
            }
        )
    return out
