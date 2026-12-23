import numpy as np, pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
CAT_RAW = ['job','marital','education','default','housing','loan','contact','month','poutcome']
NUM_RAW = ['age','balance','day','campaign','pdays','previous']
RAW_FEATURES = ['age','job','marital','education','default','balance','housing','loan','contact',
                'day','month','campaign','pdays','previous','poutcome']

def select_raw(df):
    missing = [c for c in RAW_FEATURES if c not in df.columns]
    if missing: raise ValueError(f"Missing columns: {missing}")
    return df[RAW_FEATURES].copy()

def engineer(df):
    d = select_raw(df)
    d['prior_contacts'] = (d['campaign'] - 1).clip(lower=0)          # excludes the current call
    d['contacted_before'] = (d['pdays'] != -1).astype(int)
    d['pdays_clean'] = d['pdays'].astype(float).where(d['pdays'] != -1, np.nan)
    d['log_balance'] = np.sign(d['balance']) * np.log1p(d['balance'].abs())
    d['negative_balance'] = (d['balance'] < 0).astype(int)
    d['has_debt'] = ((d['housing'] == 'yes') | (d['loan'] == 'yes')).astype(int)
    d['age_group'] = pd.cut(d['age'], [0, 24, 34, 44, 54, 64, 200],
                            labels=['<25', '25-34', '35-44', '45-54', '55-64', '65+']).astype(str)
    return d.drop(columns=['campaign', 'balance', 'pdays'])

class Winsorizer(BaseEstimator, TransformerMixin):
    def __init__(self, lower=0.01, upper=0.99):
        self.lower, self.upper = lower, upper
    def fit(self, X, y=None):
        X = np.asarray(X, float)
        self.lo_ = np.nanquantile(X, self.lower, axis=0); self.hi_ = np.nanquantile(X, self.upper, axis=0)
        self.n_features_in_ = X.shape[1]
        return self
    def transform(self, X):
        return np.clip(np.asarray(X, float), self.lo_, self.hi_)
    def get_feature_names_out(self, input_features=None):
        return np.asarray(input_features, dtype=object)

def build_preprocessor(use_fe=True):
    if use_fe:
        wins = ['age', 'log_balance', 'prior_contacts', 'pdays_clean', 'previous']
        plain = ['day']; binary = ['contacted_before', 'negative_balance', 'has_debt']
        cats = CAT_RAW + ['age_group']
    else:
        wins = ['age', 'balance', 'campaign', 'pdays', 'previous']; plain = ['day']; binary = []; cats = CAT_RAW
    return ColumnTransformer([
        ('win', Pipeline([('imp', SimpleImputer(strategy='median')), ('cap', Winsorizer()), ('sc', StandardScaler())]), wins),
        ('num', Pipeline([('imp', SimpleImputer(strategy='median')), ('sc', StandardScaler())]), plain),
        ('bin', 'passthrough', binary),
        ('cat', OneHotEncoder(handle_unknown='ignore', sparse_output=False), cats)],
        sparse_threshold=0)

def make_pipeline(model, use_fe=True):
    return Pipeline([('fe', FunctionTransformer(engineer if use_fe else select_raw, validate=False)),
                     ('prep', build_preprocessor(use_fe)), ('clf', model)])

# ---------- calibration ----------
def logit(s):
    s = np.clip(np.asarray(s, float), 1e-6, 1 - 1e-6)
    return np.log(s / (1 - s))

def fit_calibrator(kind, s, y):
    if kind == 'isotonic':
        return IsotonicRegression(out_of_bounds='clip', y_min=0, y_max=1).fit(s, y)
    return LogisticRegression(C=1e6, max_iter=1000).fit(logit(s).reshape(-1, 1), y)

def apply_calibrator(kind, cal, s):
    if kind == 'isotonic': return cal.predict(s)
    return cal.predict_proba(logit(s).reshape(-1, 1))[:, 1]

def ece(y, p, bins=10):
    y, p = np.asarray(y), np.asarray(p)
    idx = np.clip(np.digitize(p, np.linspace(0, 1, bins + 1)[1:-1]), 0, bins - 1)
    return float(sum((idx == b).mean() * abs(y[idx == b].mean() - p[idx == b].mean()) for b in range(bins) if (idx == b).any()))

class CalibratedModel:
    def __init__(self, pipeline, calibrator, kind):
        self.pipeline, self.calibrator, self.kind = pipeline, calibrator, kind
    def raw_scores(self, X):
        return self.pipeline.predict_proba(X)[:, 1]
    def predict_proba(self, X):
        p = apply_calibrator(self.kind, self.calibrator, self.raw_scores(X))
        return np.c_[1 - p, p]

# ---------- input validation ----------
def validate_input(df, meta):
    errors, warnings = [], []
    df = df.copy(); df.columns = [str(c).strip() for c in df.columns]
    missing = [c for c in RAW_FEATURES if c not in df.columns]
    if missing:
        return None, None, [f"Missing required columns: {missing}"], warnings
    for c in ['duration', 'y']:
        if c in df.columns: warnings.append(f"Column '{c}' is ignored (not available before the call / not an input).")
    d = df[RAW_FEATURES].copy()
    problems = pd.Series('', index=d.index)
    def flag(mask, msg):
        mask = mask.fillna(True) if hasattr(mask, 'fillna') else mask
        problems.loc[mask] = problems.loc[mask] + msg + '; '
    for c in NUM_RAW:
        d[c] = pd.to_numeric(d[c], errors='coerce'); flag(d[c].isna(), f"{c} missing or not numeric")
    for c in CAT_RAW:
        s = d[c].astype('string').str.strip().str.lower(); flag(s.isna(), f"{c} missing"); d[c] = s
    flag(~d['age'].between(18, 120), 'age outside 18-120')
    flag(~d['day'].between(1, 31), 'day outside 1-31')
    flag(~d['month'].isin(MONTHS), 'invalid month')
    flag(d['campaign'] < 1, 'campaign < 1'); flag(d['pdays'] < -1, 'pdays < -1'); flag(d['previous'] < 0, 'previous < 0')
    for c in CAT_RAW:
        if c == 'month': continue
        unseen = sorted(set(d[c].dropna().unique()) - set(meta['categories'][c]))
        if unseen: warnings.append(f"Unseen categories in '{c}': {unseen} (encoded as all-zero, so predictions may be less reliable).")
    for c in NUM_RAW:
        lo, hi = meta['train_ranges'][c]
        n_out = int(((d[c] < lo) | (d[c] > hi)).sum())
        if n_out: warnings.append(f"{n_out} value(s) of '{c}' outside training range [{lo:g}, {hi:g}].")
    ok = problems == ''
    valid = d.loc[ok].copy()
    for c in CAT_RAW: valid[c] = valid[c].astype(object)
    bad = df.loc[~ok].assign(validation_problem=problems[~ok])
    if len(bad): errors.append(f"{len(bad)} row(s) rejected (see table).")
    return valid, bad, errors, warnings

# ---------- SHAP helpers ----------
def _group(name, cat_cols):
    base = name.split('__', 1)[1]
    return next((c for c in cat_cols if base.startswith(c + '_')), base)

def shap_explain(pipe, X_raw, background=None):
    import shap
    fe, prep, clf = pipe.named_steps['fe'], pipe.named_steps['prep'], pipe.named_steps['clf']
    Xt = prep.transform(fe.transform(X_raw)); Xt = np.asarray(Xt)
    names = list(prep.get_feature_names_out())
    if hasattr(clf, 'feature_importances_'):
        ex = shap.TreeExplainer(clf); sv = ex.shap_values(Xt); ev = ex.expected_value
        if isinstance(sv, list): sv = sv[1]
        elif sv.ndim == 3: sv = sv[:, :, 1]
        base = float(np.ravel(ev)[-1])
    else:
        ex = shap.LinearExplainer(clf, background); sv = ex.shap_values(Xt); base = float(np.ravel(ex.expected_value)[-1])
    return np.asarray(sv), base, Xt, names

def shap_contributions(pipe, X_raw, background=None):
    sv, base, Xt, names = shap_explain(pipe, X_raw.iloc[[0]], background)
    cats = CAT_RAW + ['age_group']
    groups = [_group(n, cats) for n in names]
    s = pd.Series(sv[0], index=names).groupby(groups).sum()
    eng = engineer(X_raw.iloc[[0]])
    out = pd.DataFrame({'feature': s.index, 'contribution': s.values})
    out['value'] = [eng[g].iloc[0] if g in eng.columns else '' for g in out.feature]
    return out.reindex(out.contribution.abs().sort_values(ascending=False).index).reset_index(drop=True), base