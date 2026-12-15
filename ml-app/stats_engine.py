"""Data-quality checks and statistical tests for Olist delivery outcomes."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats
from scipy.special import log_ndtr
import statsmodels.api as sm

PRIMARY_KEYS = {
    "fact_orders": ["order_id"],
    "fact_order_items": ["order_id", "order_item_id"],
    "dim_customers": ["customer_id"],
    "dim_products": ["product_id"],
    "dim_sellers": ["seller_id"],
    "reviews_clean": ["order_id"],
}


def quality_audit(data: dict[str, pd.DataFrame]) -> pd.DataFrame:
    """Report table size, null cells, missing keys, duplicate keys, and sample checks."""
    rows: list[dict[str, Any]] = []
    for name, frame in data.items():
        if frame is None or frame.empty:
            rows.append({
                "table": name, "rows": 0, "columns": 0, "null_cells": 0,
                "missing_primary_key": None, "duplicate_primary_key_rows": None,
                "sample_check": "No rows loaded",
            })
            continue
        keys = PRIMARY_KEYS.get(name, [])
        keys = [column for column in keys if column in frame.columns]
        missing_keys = int(frame[keys].isna().any(axis=1).sum()) if keys else None
        duplicate_keys = int(frame.duplicated(keys).sum()) if keys else None
        enough = len(frame) >= 30
        rows.append({
            "table": name,
            "rows": int(len(frame)),
            "columns": int(frame.shape[1]),
            "null_cells": int(frame.isna().sum().sum()),
            "missing_primary_key": missing_keys,
            "duplicate_primary_key_rows": duplicate_keys,
            "sample_check": "At least 30 rows" if enough else "Small sample (<30 rows)",
        })
    return pd.DataFrame(rows).sort_values("table").reset_index(drop=True)


def _number(value: Any) -> float | None:
    return None if value is None or not np.isfinite(value) else float(value)


def _p_value_display(value: Any, test_statistic: Any = None) -> str:
    """Avoid presenting floating-point underflow as an exact zero probability."""
    if value is None or not np.isfinite(value):
        return "not estimable"
    if value == 0:
        if test_statistic is not None and np.isfinite(test_statistic):
            log10_p = (np.log(2.0) + log_ndtr(-abs(float(test_statistic)))) / np.log(10.0)
            return f"approximately 10^{log10_p:.1f} (p-value underflows float64)"
        return "<5e-324 (below double-precision range)"
    return f"{float(value):.6g}"


def _merge_review_outcomes(data: dict[str, pd.DataFrame]) -> pd.DataFrame:
    orders = data["fact_orders"].copy()
    reviews = data.get("reviews_clean", pd.DataFrame()).copy()
    if "review_score" not in reviews or "order_id" not in reviews:
        return pd.DataFrame()
    keep = [column for column in ("order_id", "review_score") if column in reviews]
    reviews = reviews[keep].drop_duplicates("order_id", keep="last")
    result = orders.merge(reviews, on="order_id", how="inner", validate="one_to_one")
    if "order_status" in result:
        result = result[result["order_status"].eq("delivered")]
    result["review_score"] = pd.to_numeric(result["review_score"], errors="coerce")
    if "delivery_delay_days" in result:
        result["delivery_delay_days"] = pd.to_numeric(result["delivery_delay_days"], errors="coerce")
    elif "is_late" in result:
        result["delivery_delay_days"] = pd.to_numeric(result["is_late"], errors="coerce")
    else:
        result["delivery_delay_days"] = np.nan
    return result.dropna(subset=["review_score", "delivery_delay_days"])


def run_delivery_statistics(data: dict[str, pd.DataFrame]) -> dict[str, Any]:
    """Compare review scores by lateness and estimate delay associations.

    OLS reports the score change associated with one more delivery-delay day.
    Logistic regression models the odds of a low score (1 or 2). Both are
    observational analyses and must not be interpreted as causal effects.
    """
    sample = _merge_review_outcomes(data)
    required = {"review_score", "delivery_delay_days"}
    if sample.empty or not required.issubset(sample.columns):
        return {"n": 0, "error": "No delivered orders have both a review score and delivery delay."}

    delay = sample["delivery_delay_days"].astype(float)
    score = sample["review_score"].astype(float)
    late_scores = score[delay > 0]
    on_time_scores = score[delay <= 0]
    result: dict[str, Any] = {
        "n": int(len(sample)),
        "late_n": int(len(late_scores)),
        "on_time_n": int(len(on_time_scores)),
        "late_mean_score": _number(late_scores.mean()),
        "on_time_mean_score": _number(on_time_scores.mean()),
        "mean_score_difference_late_minus_on_time": _number(late_scores.mean() - on_time_scores.mean()) if len(late_scores) and len(on_time_scores) else None,
        "delay_mean_days": _number(delay.mean()),
        "delay_median_days": _number(delay.median()),
    }
    if len(late_scores) >= 2 and len(on_time_scores) >= 2:
        mw = stats.mannwhitneyu(late_scores, on_time_scores, alternative="two-sided", method="auto")
        tt = stats.ttest_ind(late_scores, on_time_scores, equal_var=False, nan_policy="omit")
        result["mann_whitney"] = {
            "statistic": _number(mw.statistic), "p_value": _number(mw.pvalue),
            "p_value_display": _p_value_display(mw.pvalue),
        }
        result["welch_t_test"] = {
            "statistic": _number(tt.statistic), "p_value": _number(tt.pvalue),
            "p_value_display": _p_value_display(tt.pvalue),
        }
    else:
        result["mann_whitney"] = {"statistic": None, "p_value": None, "p_value_display": "not estimable"}
        result["welch_t_test"] = {"statistic": None, "p_value": None, "p_value_display": "not estimable"}

    x = sm.add_constant(delay.rename("delivery_delay_days"), has_constant="add")
    ols = sm.OLS(score, x, missing="drop").fit(cov_type="HC3")
    ols_ci = ols.conf_int().loc["delivery_delay_days"]
    result["ols"] = {
        "outcome": "review_score",
        "predictor": "delivery_delay_days",
        "coefficient_per_day": _number(ols.params["delivery_delay_days"]),
        "ci_95_low": _number(ols_ci.iloc[0]),
        "ci_95_high": _number(ols_ci.iloc[1]),
        "p_value": _number(ols.pvalues["delivery_delay_days"]),
        "p_value_display": _p_value_display(ols.pvalues["delivery_delay_days"], ols.tvalues["delivery_delay_days"]),
        "r_squared": _number(ols.rsquared),
        "n": int(ols.nobs),
        "covariance": "HC3 heteroskedasticity-robust",
    }

    low_score = (score <= 2).astype(int)
    logit = sm.GLM(low_score, x, family=sm.families.Binomial()).fit(cov_type="HC3", maxiter=100)
    ci = logit.conf_int().loc["delivery_delay_days"]
    coefficient = float(logit.params["delivery_delay_days"])
    result["low_score_logit"] = {
        "outcome": "review_score <= 2",
        "coefficient_per_day": _number(coefficient),
        "odds_ratio_per_day": _number(np.exp(np.clip(coefficient, -30, 30))),
        "odds_ratio_ci_95_low": _number(np.exp(np.clip(ci.iloc[0], -30, 30))),
        "odds_ratio_ci_95_high": _number(np.exp(np.clip(ci.iloc[1], -30, 30))),
        "p_value": _number(logit.pvalues["delivery_delay_days"]),
        "p_value_display": _p_value_display(logit.pvalues["delivery_delay_days"], logit.tvalues["delivery_delay_days"]),
        "n": int(logit.nobs),
    }
    return result


def plain_english_interpretation(results: dict[str, Any]) -> str:
    """Create careful, plain-language interpretation without causal claims."""
    if results.get("error"):
        return str(results["error"])
    ols = results.get("ols", {})
    coefficient = ols.get("coefficient_per_day")
    p_value = ols.get("p_value")
    lower, upper = ols.get("ci_95_low"), ols.get("ci_95_high")
    if coefficient is None or p_value is None:
        return "There are not enough complete observations to estimate the delay relationship."
    evidence = "statistically detectable" if p_value < 0.05 else "not statistically detectable at the 5% level"
    direction = "lower" if coefficient < 0 else "higher"
    return (
        f"In this reviewed delivered-order sample (n={results['n']:,}), each additional day of delivery delay "
        f"is associated with an estimated {abs(coefficient):.4f}-point {direction} review score "
        f"(95% CI {lower:.4f} to {upper:.4f}; p={p_value:.3g}). The relationship is {evidence}. "
        "This observational result does not establish that delay alone caused the score change."
    )
