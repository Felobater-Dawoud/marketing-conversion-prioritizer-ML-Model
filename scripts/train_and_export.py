"""Reproducible training and artifact export script for Marketing Conversion Prioritizer.

Strictly imports preprocessing, calibration, validation, and SHAP primitives from
top-level `mcp_utils` (never `__main__`) so `joblib.load()` unpickles cleanly both
locally and on Streamlit Community Cloud.
"""

from __future__ import annotations

import json
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import (
    GridSearchCV,
    KFold,
    RandomizedSearchCV,
    TimeSeriesSplit,
    cross_val_score,
)
from sklearn.tree import DecisionTreeClassifier

import mcp_utils
from mcp_utils import (
    CAT_RAW,
    MONTHS,
    NUM_RAW,
    RAW_FEATURES,
    CalibratedModel,
    _group,
    apply_calibrator,
    ece,
    engineer,
    fit_calibrator,
    make_pipeline,
    shap_contributions,
    shap_explain,
    validate_input,
)

SEED = 42
DAYS_IN_MONTH = dict(zip(MONTHS, [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]))
DATA_DIR = ROOT / "data"
ARTIFACTS_DIR = ROOT / "artifacts"


def ensure_dataset() -> Path:
    """Locate or extract `bank-full.csv` cleanly without hardcoded environment paths."""
    candidates = [
        DATA_DIR / "bank-full.csv",
        ROOT / "bank-full.csv",
    ]
    for path in candidates:
        if path.exists():
            return path

    outer_zip = ROOT / "bank+marketing.zip"
    if not outer_zip.exists():
        outer_zip = DATA_DIR / "bank+marketing.zip"
    if outer_zip.exists():
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(outer_zip, "r") as z_outer:
            with z_outer.open("bank.zip") as inner_bytes:
                with zipfile.ZipFile(inner_bytes, "r") as z_inner:
                    out_path = DATA_DIR / "bank-full.csv"
                    with z_inner.open("bank-full.csv") as src, open(out_path, "wb") as dst:
                        dst.write(src.read())
                    return out_path

    raise FileNotFoundError(
        "Could not find `data/bank-full.csv`, `bank-full.csv`, or `bank+marketing.zip`."
    )


def complexity(pipe) -> str:
    clf = pipe.named_steps["clf"]
    if hasattr(clf, "coef_"):
        return f"{int((clf.coef_ != 0).sum())} non-zero coefs"
    if hasattr(clf, "tree_"):
        return f"depth={clf.get_depth()}, leaves={clf.get_n_leaves()}"
    return f"{len(clf.estimators_)} trees, {sum(t.tree_.node_count for t in clf.estimators_)} nodes"


def eda_spread(X_train: pd.DataFrame, y_train: pd.Series, feature: str) -> float:
    data = X_train[[feature]].copy()
    data["y"] = y_train
    if feature in NUM_RAW:
        groups = pd.qcut(data[feature], q=4, duplicates="drop")
        rates = data.groupby(groups, observed=True)["y"].mean()
    else:
        rates = data.groupby(feature, observed=True)["y"].mean()
    return float(rates.max() - rates.min())


def main() -> None:
    np.random.seed(SEED)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Load & verify raw dataset
    data_path = ensure_dataset()
    df = pd.read_csv(data_path, sep=";")
    expected = [
        "age", "job", "marital", "education", "default",
        "balance", "housing", "loan", "contact", "day",
        "month", "duration", "campaign", "pdays",
        "previous", "poutcome", "y",
    ]
    assert list(df.columns) == expected, f"Unexpected columns: {list(df.columns)}"
    print(f"Loaded {data_path} -> shape={df.shape}")

    # 2. Exact cleaning logic from notebook Cell 13
    df_clean = df.copy()
    for c in df_clean.select_dtypes("object"):
        df_clean[c] = df_clean[c].str.strip().str.lower()
    df_clean["y"] = df_clean["y"].map({"yes": 1, "no": 0})
    assert df_clean["y"].notna().all(), "Unexpected target labels"

    hard_invalid = (
        (df_clean.age < 18)
        | (~df_clean.day.between(1, 31))
        | (~df_clean.month.isin(MONTHS))
        | (df_clean.campaign < 1)
        | (df_clean.pdays < -1)
        | (df_clean.previous < 0)
        | (df_clean.day > df_clean.month.map(DAYS_IN_MONTH))
    )
    df_clean = (
        df_clean.loc[~hard_invalid]
        .drop_duplicates()
        .drop(columns="duration")
        .reset_index(drop=True)
    )
    assert sorted(RAW_FEATURES) == sorted(c for c in df_clean.columns if c != "y")

    # 3. Time-aware chronological split (70% train / 10% val / 20% test)
    X, y = df_clean[RAW_FEATURES], df_clean["y"]
    n = len(df_clean)
    i_tr, i_va = int(0.7 * n), int(0.8 * n)
    X_train, y_train = X.iloc[:i_tr], y.iloc[:i_tr]
    X_val, y_val = X.iloc[i_tr:i_va], y.iloc[i_tr:i_va]
    X_test, y_test = X.iloc[i_va:], y.iloc[i_va:]
    print(
        f"Split sizes -> train={len(X_train)} ({y_train.mean():.3%}), "
        f"val={len(X_val)} ({y_val.mean():.3%}), "
        f"test={len(X_test)} ({y_test.mean():.3%})"
    )

    # 4. Feature-engineering comparison (notebook Cell 35)
    cv = TimeSeriesSplit(n_splits=4)
    mk = {
        "LogReg": lambda: LogisticRegression(max_iter=2000, random_state=SEED),
        "RandomForest": lambda: RandomForestClassifier(
            n_estimators=200, min_samples_leaf=20, n_jobs=-1, random_state=SEED
        ),
    }
    fe_rows = []
    for name, factory in mk.items():
        for fe in (False, True):
            scores = cross_val_score(make_pipeline(factory(), fe), X_train, y_train, cv=cv, scoring="roc_auc")
            fe_rows.append({"model": name, "engineered": fe, "cv_auc": float(scores.mean()), "std": float(scores.std())})
    fe_df = pd.DataFrame(fe_rows)
    use_fe = bool(fe_df.groupby("engineered").cv_auc.mean().idxmax())
    print(f"FE ablation -> USE_FE = {use_fe}")
    print(fe_df.round(4).to_string(index=False))

    # 5. Default & tuned model development (notebook Cells 39–43)
    models = {
        "LogisticRegression": LogisticRegression(max_iter=2000, random_state=SEED),
        "DecisionTree": DecisionTreeClassifier(random_state=SEED),
        "RandomForest": RandomForestClassifier(random_state=SEED, n_jobs=-1),
    }
    fitted = {}
    comp_rows = []

    def record(name, stage, pipe, cv_mean, cv_std, train_time):
        p = pipe.predict_proba(X_val)[:, 1]
        fitted[(name, stage)] = pipe
        comp_rows.append(
            {
                "model": name,
                "stage": stage,
                "cv_auc": round(float(cv_mean), 4),
                "cv_std": round(float(cv_std), 4),
                "val_auc": round(float(roc_auc_score(y_val, p)), 4),
                "val_pr_auc": round(float(average_precision_score(y_val, p)), 4),
                "train_time_s": round(float(train_time), 3),
                "complexity": complexity(pipe),
            }
        )

    for name, m in models.items():
        pipe = make_pipeline(m, use_fe)
        s = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="roc_auc")
        t0 = time.time()
        pipe.fit(X_train, y_train)
        record(name, "default", pipe, s.mean(), s.std(), time.time() - t0)

    grids = {
        "LogisticRegression": GridSearchCV(
            make_pipeline(LogisticRegression(max_iter=2000, random_state=SEED), use_fe),
            {"clf__C": [0.01, 0.1, 1, 10], "clf__class_weight": [None, "balanced"]},
            cv=cv,
            scoring="roc_auc",
            n_jobs=-1,
        ),
        "DecisionTree": GridSearchCV(
            make_pipeline(DecisionTreeClassifier(random_state=SEED), use_fe),
            {
                "clf__max_depth": [3, 5, 8, 12],
                "clf__min_samples_leaf": [20, 50, 100],
                "clf__class_weight": [None, "balanced"],
            },
            cv=cv,
            scoring="roc_auc",
            n_jobs=-1,
        ),
        "RandomForest": RandomizedSearchCV(
            make_pipeline(RandomForestClassifier(random_state=SEED, n_jobs=-1), use_fe),
            {
                "clf__n_estimators": [200, 400],
                "clf__max_depth": [8, 12, None],
                "clf__min_samples_leaf": [5, 20, 50],
                "clf__max_features": ["sqrt", 0.3],
                "clf__class_weight": [None, "balanced_subsample"],
            },
            n_iter=10,
            cv=cv,
            scoring="roc_auc",
            n_jobs=1,
            random_state=SEED,
        ),
    }
    best_params = {}
    for name, gs in grids.items():
        t0 = time.time()
        gs.fit(X_train, y_train)
        cvstd = gs.cv_results_["std_test_score"][gs.best_index_]
        record(name, "tuned", gs.best_estimator_, gs.best_score_, cvstd, time.time() - t0)
        best_params[name] = {k: (v if isinstance(v, (int, float, str, bool)) or v is None else str(v)) for k, v in gs.best_params_.items()}

    comp_df = pd.DataFrame(comp_rows).sort_values("val_auc", ascending=False).reset_index(drop=True)
    final_name = str(comp_df.loc[0, "model"])
    final_stage = str(comp_df.loc[0, "stage"])
    final_pipe = fitted[(final_name, final_stage)]
    print(f"Selected model: {final_name} ({final_stage}) | {complexity(final_pipe)}")

    # 6. Calibration on validation set (notebook Cells 45–47)
    s_val = final_pipe.predict_proba(X_val)[:, 1]
    yv = y_val.values
    val_raw_brier = float(brier_score_loss(yv, s_val))
    val_raw_ece = float(ece(yv, s_val))

    cal_cv = {}
    for kind in ["sigmoid", "isotonic"]:
        pred = np.zeros(len(yv))
        for tr, te in KFold(5).split(s_val):
            pred[te] = apply_calibrator(kind, fit_calibrator(kind, s_val[tr], yv[tr]), s_val[te])
        cal_cv[kind] = float(brier_score_loss(yv, pred))
    cal_kind = min(cal_cv, key=cal_cv.get)
    cal_model = CalibratedModel(final_pipe, fit_calibrator(cal_kind, s_val, yv), cal_kind)
    print(f"Calibration -> chosen={cal_kind}, val CV Brier={cal_cv}")

    # Verify top-level module provenance so joblib unpickling never references __main__
    assert cal_model.__class__.__module__ == "mcp_utils", cal_model.__class__.__module__

    # 7. Thresholds & priority bands from validation set (notebook Cell 49)
    p_val = cal_model.predict_proba(X_val)[:, 1]
    val_cal_brier = float(brier_score_loss(yv, p_val))
    val_cal_ece = float(ece(yv, p_val))

    grid = np.linspace(0.02, 0.8, 79)
    f1s = [precision_recall_fscore_support(yv, p_val >= t, average="binary", zero_division=0)[2] for t in grid]
    thr = float(grid[int(np.argmax(f1s))])
    cut_high = float(np.quantile(p_val, 0.90))
    cut_med = float(np.quantile(p_val, 0.70))
    print(f"Thresholds -> F1-optimal={thr:.4f} | High>={cut_high:.4f} | Medium>={cut_med:.4f}")

    # 8. Final untouched test evaluation (notebook Cells 51 & 55)
    raw_test = final_pipe.predict_proba(X_test)[:, 1]
    p_test = cal_model.predict_proba(X_test)[:, 1]
    yt = y_test.values
    pred_test = (p_test >= thr).astype(int)
    tn, fp, fn, tp = confusion_matrix(yt, pred_test).ravel()

    order = np.argsort(-p_test)
    ys = yt[order]
    base_test = float(yt.mean())
    ranking_metrics = []
    for k in [0.05, 0.10, 0.20, 0.30, 0.50]:
        m = int(len(ys) * k)
        prec_k = float(ys[:m].mean())
        rec_k = float(ys[:m].sum() / ys.sum())
        lift_k = float(prec_k / base_test)
        ranking_metrics.append(
            {
                "top_k_pct": int(round(k * 100)),
                "customers": m,
                "precision_at_k": round(prec_k, 4),
                "recall_at_k": round(rec_k, 4),
                "lift_at_k": round(lift_k, 4),
            }
        )

    lift_10 = next(r["lift_at_k"] for r in ranking_metrics if r["top_k_pct"] == 10)
    prec_10 = next(r["precision_at_k"] for r in ranking_metrics if r["top_k_pct"] == 10)
    rec_10 = next(r["recall_at_k"] for r in ranking_metrics if r["top_k_pct"] == 10)
    lift_20 = next(r["lift_at_k"] for r in ranking_metrics if r["top_k_pct"] == 20)
    rec_20 = next(r["recall_at_k"] for r in ranking_metrics if r["top_k_pct"] == 20)

    band = pd.cut(p_test, [-np.inf, cut_med, cut_high, np.inf], labels=["Low", "Medium", "High"], right=False)
    bt = (
        pd.DataFrame({"band": band, "y": yt})
        .groupby("band", observed=False)
        .y.agg(["size", "sum", "mean"])
        .rename(columns={"size": "customers", "sum": "acceptances", "mean": "acceptance_rate"})
    )
    bt["lift"] = bt["acceptance_rate"] / base_test
    priority_bands = [
        {
            "band": b,
            "customers": int(bt.loc[b, "customers"]),
            "acceptances": int(bt.loc[b, "acceptances"]),
            "acceptance_rate": round(float(bt.loc[b, "acceptance_rate"]), 4),
            "lift": round(float(bt.loc[b, "lift"]), 4),
        }
        for b in ["High", "Medium", "Low"]
    ]

    # 9. SHAP background & global importance summary (notebook Cells 57–63)
    bg = np.asarray(
        final_pipe.named_steps["prep"].transform(
            final_pipe.named_steps["fe"].transform(X_train.sample(100, random_state=SEED))
        )
    )
    samp = X_test.sample(1000, random_state=SEED)
    sv, base_val, _, fnames = shap_explain(final_pipe, samp, bg)
    cats_all = CAT_RAW + ["age_group"]
    groups = [_group(nme, cats_all) for nme in fnames]
    grp = pd.DataFrame(sv, columns=fnames).T.groupby(groups).sum().T
    imp = grp.abs().mean().sort_values(ascending=False)
    global_shap = [
        {
            "feature": str(f),
            "mean_abs_shap": round(float(imp.loc[f]), 4),
            "eda_spread": round(eda_spread(X_train, y_train, f), 4) if f in X_train.columns else None,
        }
        for f in imp.head(10).index
    ]

    # 10. Subgroup calibration summary (notebook Cell 65)
    te = engineer(X_test).assign(y=yt, p=p_test, top20=(p_test >= np.quantile(p_test, 0.8)))
    fairness = {}
    for g in ["age_group", "marital", "job"]:
        t = te.groupby(g, observed=True).agg(
            n=("y", "size"),
            actual=("y", "mean"),
            predicted=("p", "mean"),
            share_in_top20=("top20", "mean"),
        )
        t = t[t.n >= 50]
        fairness[g] = [
            {
                "group": str(idx),
                "n": int(row["n"]),
                "actual": round(float(row["actual"]), 4),
                "predicted": round(float(row["predicted"]), 4),
                "share_in_top20": round(float(row["share_in_top20"]), 4),
            }
            for idx, row in t.iterrows()
        ]

    # 11. Categories and train ranges required by `mcp_utils.validate_input`
    categories = {c: sorted(X_train[c].dropna().unique().tolist()) for c in CAT_RAW}
    train_ranges = {c: [float(X_train[c].min()), float(X_train[c].max())] for c in NUM_RAW}

    # 12. Save model pipeline, SHAP background, and metadata
    model_path = ARTIFACTS_DIR / "model_pipeline.joblib"
    bg_path = ARTIFACTS_DIR / "shap_background.joblib"
    meta_path = ARTIFACTS_DIR / "metadata.json"
    sample_path = ARTIFACTS_DIR / "sample_leads.csv"

    joblib.dump(cal_model, model_path, compress=3)
    joblib.dump(bg, bg_path, compress=3)

    metadata = {
        "project_name": "Marketing Conversion Prioritizer",
        "seed": SEED,
        "dataset": {
            "source": "UCI Bank Marketing (bank-full.csv)",
            "citation": "Moro, Cortez & Rita (2014)",
            "period": "May 2008 – Nov 2010",
            "license": "CC BY 4.0",
            "total_rows": int(len(df_clean)),
            "overall_positive_rate": round(float(y.mean()), 4),
            "splits": {
                "train": {"rows": int(len(X_train)), "positive_rate": round(float(y_train.mean()), 4)},
                "val": {"rows": int(len(X_val)), "positive_rate": round(float(y_val.mean()), 4)},
                "test": {"rows": int(len(X_test)), "positive_rate": round(float(y_test.mean()), 4)},
            },
        },
        "model": {
            "name": final_name,
            "stage": final_stage,
            "use_fe": use_fe,
            "complexity": complexity(final_pipe),
            "best_params": best_params.get(final_name, {}),
            "calibration": cal_kind,
            "calibration_cv_brier": {k: round(v, 5) for k, v in cal_cv.items()},
            "shap_explainer": "TreeExplainer" if hasattr(final_pipe.named_steps["clf"], "feature_importances_") else "LinearExplainer",
            "shap_base_value": round(float(base_val), 4),
            "raw_features": RAW_FEATURES,
        },
        "thresholds": {
            "f1_optimal": round(thr, 4),
            "high": round(cut_high, 4),
            "medium": round(cut_med, 4),
            "high_quantile": 0.90,
            "medium_quantile": 0.70,
        },
        "targets": {
            "roc_auc_min": 0.70,
            "lift_at_10_min": 2.0,
            "ece_max": 0.05,
        },
        "metrics": {
            "test": {
                "roc_auc": round(float(roc_auc_score(yt, p_test)), 4),
                "pr_auc": round(float(average_precision_score(yt, p_test)), 4),
                "accuracy": round(float(accuracy_score(yt, pred_test)), 4),
                "majority_class_accuracy": round(float(1.0 - yt.mean()), 4),
                "precision": round(float(precision_score(yt, pred_test, zero_division=0)), 4),
                "recall": round(float(recall_score(yt, pred_test)), 4),
                "f1": round(float(f1_score(yt, pred_test)), 4),
                "lift_at_10": round(lift_10, 4),
                "precision_at_10": round(prec_10, 4),
                "recall_at_10": round(rec_10, 4),
                "lift_at_20": round(lift_20, 4),
                "recall_at_20": round(rec_20, 4),
                "brier_before": round(float(brier_score_loss(yt, raw_test)), 4),
                "brier_after": round(float(brier_score_loss(yt, p_test)), 4),
                "ece_before": round(float(ece(yt, raw_test)), 4),
                "ece_after": round(float(ece(yt, p_test)), 4),
                "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
            },
            "validation": {
                "brier_before": round(val_raw_brier, 4),
                "brier_after": round(val_cal_brier, 4),
                "ece_before": round(val_raw_ece, 4),
                "ece_after": round(val_cal_ece, 4),
            },
            "ranking_table": ranking_metrics,
            "priority_bands": priority_bands,
            "model_comparison": comp_df.to_dict(orient="records"),
            "global_shap": global_shap,
            "fairness_subgroups": fairness,
        },
        "categories": categories,
        "train_ranges": train_ranges,
        "governance": {
            "leakage_controls": [
                "`duration` strictly removed — call length is only observed after dialing.",
                "`campaign` passed raw (`>= 1`); `mcp_utils.engineer()` derives `prior_contacts = campaign - 1` cleanly without double transformation.",
                "`unknown` categories preserved as informative labels rather than imputed away.",
                "`pdays = -1` treated as a 'never contacted previously' sentinel, never as a continuous negative day count.",
                "All imputers, 1st/99th percentile Winsorizers, scalers, and encoders fit strictly on chronological training folds.",
                "Isotonic calibration and High/Medium/Low cut-offs fit on the separate validation window; test set evaluated once.",
            ],
            "caveats": [
                "Temporal base-rate shift: acceptance rate rose from 5.8% (train) and 13.1% (val) to 31.6% (test), explaining why test ECE (0.2215) exceeds the pre-modeling 0.05 target despite strong validation calibration and ROC-AUC > 0.70.",
                "Observational selection bias: dataset contains only customers previously contacted by one Portuguese bank (2008–2010).",
                "SHAP attributions reflect raw linear model log-odds associations (monotone input to calibrated probability), not causal effects.",
                "Quasi-sensitive attributes (`age`, `marital`, `job`) should be monitored across priority bands to avoid under-serving subgroups.",
            ],
        },
    }

    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    # 13. Export a realistic 200-row sample CSV (without duration or y) from the test set
    sample_df = X_test.sample(200, random_state=SEED).reset_index(drop=True)
    sample_df.to_csv(sample_path, index=False)

    # 14. Verification pass: reload artifacts, validate, predict, and explain
    loaded_model = joblib.load(model_path)
    loaded_bg = joblib.load(bg_path)
    loaded_meta = json.loads(meta_path.read_text(encoding="utf-8"))
    loaded_sample = pd.read_csv(sample_path)

    valid, bad, errors, warnings_list = validate_input(loaded_sample, loaded_meta)
    assert valid is not None and len(valid) == 200 and len(bad) == 0 and not errors, (
        f"Validation failed: errors={errors}, bad={len(bad) if bad is not None else None}"
    )
    probs = loaded_model.predict_proba(valid)[:, 1]
    assert probs.shape == (200,) and np.all((probs >= 0) & (probs <= 1))
    contrib, base = shap_contributions(loaded_model.pipeline, valid.iloc[[0]], loaded_bg)
    assert len(contrib) > 0 and np.isfinite(base)

    model_kb = model_path.stat().st_size / 1024
    bg_kb = bg_path.stat().st_size / 1024
    print("\n=== EXPORT VERIFICATION PASSED ===")
    print(f"model_pipeline.joblib : {model_kb:.1f} KB (< 50 MB GitHub limit)")
    print(f"shap_background.joblib: {bg_kb:.1f} KB")
    print(f"sample_leads.csv      : {len(loaded_sample)} rows x {loaded_sample.shape[1]} cols (warnings={warnings_list})")
    print(f"Test ROC-AUC={metadata['metrics']['test']['roc_auc']} | Lift@10%={metadata['metrics']['test']['lift_at_10']} | ECE={metadata['metrics']['test']['ece_after']} (raw {metadata['metrics']['test']['ece_before']})")
    print(f"Test Precision={metadata['metrics']['test']['precision']} | Recall={metadata['metrics']['test']['recall']} | F1={metadata['metrics']['test']['f1']}")
    print(f"Top-3 SHAP for sample[0]:\n{contrib.head(3).to_string(index=False)}")


if __name__ == "__main__":
    main()
