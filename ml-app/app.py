"""Executive delivery-risk and statistical analytics dashboard."""
from __future__ import annotations

import os
import json
import re
from pathlib import Path
from typing import Any

APP_DIR = Path(__file__).resolve().parent
os.environ.setdefault("MPLCONFIGDIR", str(APP_DIR / ".mplconfig"))

import duckdb
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
import streamlit as st

from data_loader import executive_metrics, load_olist_data
from stats_engine import plain_english_interpretation, quality_audit, run_delivery_statistics

MODEL_PATH = APP_DIR / "artifacts" / "late_delivery_model.joblib"
METRICS_PATH = APP_DIR / "artifacts" / "metrics.json"
CREAM, CARD, GREEN, RED = "#EBE5DA", "#F5F1E8", "#1D3B2E", "#F0422A"
st.set_page_config(page_title="Olist Delivery Risk Analytics", page_icon="📦", layout="wide")
st.markdown(
    f"""
    <style>
    .stApp {{ background-color: {CREAM}; color: {GREEN}; }}
    [data-testid="stMetric"] {{ background: {CARD}; border: 1px solid #d9d1c4; padding: 1rem; border-radius: 12px; }}
    [data-testid="stMetricValue"], [data-testid="stMetricLabel"], [data-testid="stMetricDelta"] {{ color: {GREEN} !important; }}
    [data-testid="stMetricValue"] *, [data-testid="stMetricLabel"] *, [data-testid="stMetricDelta"] * {{ color: {GREEN} !important; }}
    [data-testid="stSidebar"] {{ background: {CARD}; }}
    [data-testid="stSidebar"] label,
    [data-testid="stSidebar"] label p,
    [data-testid="stSidebar"] label span,
    [data-testid="stSidebar"] [data-testid="stWidgetLabel"],
    [data-testid="stSidebar"] [data-testid="stWidgetLabel"] p {{ color: {GREEN} !important; }}
    button[data-baseweb="tab"],
    button[data-baseweb="tab"] *,
    .stTabs [data-baseweb="tab-list"] button [data-testid="stMarkdownContainer"] p {{ color: {GREEN} !important; }}
    h1, h2, h3, h4, h5, h6,
    [data-testid="stHeader"], [data-testid="stHeader"] *,
    [data-testid="stAppViewContainer"] > .main h1,
    [data-testid="stAppViewContainer"] > .main h2,
    [data-testid="stAppViewContainer"] > .main h3 {{ color: {GREEN} !important; }}
    .stApp, .stApp p, .stApp label {{ color: {GREEN}; }}
    .risk-low {{ background: #dce8df; color: {GREEN}; padding: 1rem; border-radius: 10px; font-weight: 700; }}
    .risk-high {{ background: #f9ddd7; color: {RED}; padding: 1rem; border-radius: 10px; font-weight: 700; }}
    .risk-neutral {{ background: #eee6d8; color: {GREEN}; padding: 1rem; border-radius: 10px; font-weight: 700; }}
    </style>
    """,
    unsafe_allow_html=True,
)


@st.cache_data(show_spinner="Loading Olist tables through DuckDB…")
def load_cached_data() -> tuple[dict[str, pd.DataFrame], dict[str, Any]]:
    return load_olist_data()


@st.cache_data(show_spinner=False)
def stats_cached(data: dict[str, pd.DataFrame]) -> dict[str, Any]:
    return run_delivery_statistics(data)


@st.cache_resource(show_spinner=False)
def load_model(path_string: str, modified_ns: int) -> dict[str, Any] | None:
    if not Path(path_string).is_file():
        return None
    import joblib
    return joblib.load(path_string)


@st.cache_data(show_spinner=False)
def load_training_metrics(path_string: str, modified_ns: int) -> dict[str, Any] | None:
    path = Path(path_string)
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def _format_brl(value: Any) -> str:
    if value is None or pd.isna(value):
        return "—"
    return f"R$ {float(value):,.2f}"


def _format_percent(value: Any) -> str:
    if value is None or pd.isna(value):
        return "—"
    return f"{float(value) * 100:.2f}%"


def _safe_sql(query: str, table_names: set[str]) -> tuple[bool, str]:
    """Allow one SELECT/WITH query against in-memory tables only."""
    sql = re.sub(r"/\*.*?\*/|--[^\r\n]*", " ", query, flags=re.S).strip()
    if not sql:
        return False, "Enter a read-only SELECT query."
    if ";" in sql.rstrip(";") or sql.count(";") > 1:
        return False, "Run one SQL statement at a time."
    sql = sql.rstrip(";").strip()
    if not re.match(r"^(SELECT|WITH)\b", sql, flags=re.I):
        return False, "Only SELECT queries and read-only CTEs are allowed."
    blocked = re.compile(
        r"\b(DROP|DELETE|UPDATE|INSERT|ALTER|CREATE|COPY|ATTACH|DETACH|CALL|PRAGMA|INSTALL|LOAD|"
        r"EXPORT|IMPORT|TRUNCATE|MERGE|GRANT|REVOKE|VACUUM|SET|RESET|NEXTVAL|SETVAL)\b",
        flags=re.I,
    )
    if blocked.search(sql):
        return False, "This query includes a blocked write or administrative keyword."
    if re.search(
        r"\b(read_[a-z0-9_]*|[a-z0-9_]*_scan|glob|query_table|query|"
        r"load_extension|install_extension|http_[a-z0-9_]*)\s*\(",
        sql,
        flags=re.I,
    ):
        return False, "External file, scan, and dynamic-query functions are disabled."
    ctes = set(re.findall(r"(?:\bWITH|,)\s*([A-Za-z_][A-Za-z0-9_]*)\s+AS\s*\(", sql, flags=re.I))
    references = re.findall(r"\b(?:FROM|JOIN)\s+([`\"A-Za-z_][`\"A-Za-z0-9_.]*)", sql, flags=re.I)
    for reference in references:
        name = reference.strip('`"').split(".")[-1].lower()
        if name in ctes:
            continue
        if name not in {table.lower() for table in table_names}:
            return False, f"Only loaded Olist tables are queryable; not allowed: {reference}."
    return True, sql


def _run_sql(query: str, data: dict[str, pd.DataFrame]) -> pd.DataFrame:
    allowed, result = _safe_sql(query, set(data))
    if not allowed:
        raise ValueError(result)
    with duckdb.connect(database=":memory:") as connection:
        for name, frame in data.items():
            connection.register(name, frame)
        bounded_query = f"SELECT * FROM ({result}) AS _safe_result LIMIT 1000"
        return connection.execute(bounded_query).fetchdf()


def _risk_recommendations(probability: float, scenario: dict[str, Any], *, model_validated: bool) -> list[str]:
    recommendations = []
    if model_validated and probability >= 0.5:
        recommendations.append("Prioritize this order for proactive shipment monitoring and customer updates.")
    if scenario["mean_zip_distance_km"] > 700:
        recommendations.append("Check the carrier route and promise buffer for the long estimated seller-to-customer distance.")
    if scenario["seller_handling_window_hours"] < 48:
        recommendations.append("Confirm inventory readiness because the seller handling window is short.")
    if scenario["freight_to_price_ratio"] > 0.35:
        recommendations.append("Review freight cost and packaging assumptions before confirming the delivery offer.")
    if not recommendations:
        if model_validated:
            recommendations.append("No rule-based alert fired; continue routine tracking and use the model score as a triage signal.")
        else:
            recommendations.append("No rule-based alert fired; follow routine tracking and do not rely on the unvalidated model score.")
    if model_validated:
        recommendations.append("Use the score for triage only; it is a historical estimate, not a delivery guarantee.")
    else:
        recommendations.append("The temporal test did not validate this model; do not use its probability to prioritize orders.")
    return recommendations


def _simulator_form(model_data: dict[str, Any] | None) -> dict[str, Any] | None:
    if model_data is None:
        st.sidebar.info("Train the model first: `.\\.venv\\Scripts\\python.exe ml-app\\train_model.py`.")
        return None
    profile = model_data["training_profile"]
    defaults = profile["numeric_defaults"]
    choices = profile["category_options"]
    states = choices.get("customer_state", ["SP", "RJ", "MG"])
    seller_states = sorted({route.split("_to_", 1)[0] for route in choices.get("seller_customer_route", []) if "_to_" in route}) or states
    weekdays = choices.get("purchase_weekday", ["Monday", "Tuesday"])
    payments = choices.get("main_payment_type", ["credit_card", "boleto"])
    st.sidebar.subheader("Scenario inputs")
    with st.sidebar.form("risk_scenario"):
        price = st.number_input("Item price total (BRL)", min_value=0.0, value=max(50.0, float(defaults.get("item_price_total") or 100)), step=10.0)
        freight = st.number_input("Freight total (BRL)", min_value=0.0, value=max(10.0, float(defaults.get("freight_total") or 25)), step=5.0)
        weight = st.number_input("Mean product weight (g)", min_value=0.0, value=max(500.0, float(defaults.get("mean_product_weight_g") or 1000)), step=250.0)
        handling = st.slider("Seller handling allowance (hours)", 1, 720, min(720, max(1, int(defaults.get("seller_handling_window_hours") or 96))))
        promise_days = st.slider("Promised delivery window (days)", 1, 90, min(90, max(1, int(defaults.get("promised_delivery_window_days") or 14))))
        dispatch = st.slider("Historical seller dispatch lag (hours)", 0, 720, min(720, max(0, int(defaults.get("historical_seller_dispatch_lag_hours") or 48))))
        distance = st.slider("Estimated ZIP-centroid distance (km)", 0, 5000, min(5000, max(0, int(defaults.get("mean_zip_distance_km") or 500))))
        state = st.selectbox("Customer state", states, index=states.index("SP") if "SP" in states else 0)
        seller_state = st.selectbox("Seller state", seller_states, index=0)
        weekday = st.selectbox("Purchase weekday", weekdays, index=0)
        payment = st.selectbox("Main payment type", payments, index=0)
        count = st.number_input("Order item count", min_value=1, max_value=30, value=max(1, int(defaults.get("order_item_count") or 1)))
        seller_count = st.number_input("Seller count", min_value=1, max_value=20, value=max(1, int(defaults.get("seller_count") or 1)))
        installments = st.number_input("Maximum installments", min_value=1, max_value=24, value=max(1, int(defaults.get("max_installments") or 1)))
        month = st.select_slider("Purchase month", options=list(range(1, 13)), value=int(defaults.get("purchase_month") or 6))
        hour = st.slider("Purchase hour", 0, 23, int(defaults.get("purchase_hour") or 12))
        cross_state = st.slider("Share of sellers in another state", 0.0, 1.0, 0.5, 0.05)
        is_shoes = st.checkbox("fashion_shoes order", value=False)
        submitted = st.form_submit_button("Estimate delivery risk", type="primary")
    if not submitted:
        return None
    defaults = {key: value for key, value in defaults.items()}
    scenario = {
        "item_price_total": price,
        "freight_total": freight,
        "freight_to_price_ratio": freight / price if price else 0.0,
        "order_item_count": count,
        "mean_product_weight_g": weight,
        "max_product_weight_g": weight,
        "total_product_volume_cm3": defaults.get("total_product_volume_cm3") or 25000,
        "seller_handling_window_hours": handling,
        "promised_delivery_window_days": promise_days,
        "historical_seller_dispatch_lag_hours": dispatch,
        "seller_count": seller_count,
        "cross_state_seller_share": cross_state,
        "mean_zip_distance_km": distance,
        "purchase_hour": hour,
        "purchase_month": month,
        "is_holiday_season": int(month in [11, 12]),
        "max_installments": installments,
        "fashion_shoes_order": int(is_shoes),
        "customer_state": state,
        "seller_customer_route": f"{seller_state}_to_{state}",
        "purchase_weekday": weekday,
        "main_payment_type": payment,
    }
    return scenario


def main() -> None:
    st.title("Olist Delivery Risk & Statistical Analytics")
    st.caption("Historical marketplace data, delivery-risk modeling, and review-score inference")
    data, source_info = load_cached_data()
    if source_info.get("is_synthetic"):
        st.warning("Demo mode: processed Olist CSV files were not found. All metrics and model results use a realistic synthetic fallback dataset.")
    else:
        st.success(f"Data source: real processed Olist CSVs · {source_info['data_directory']}")
    model_mtime = MODEL_PATH.stat().st_mtime_ns if MODEL_PATH.exists() else 0
    metrics_mtime = METRICS_PATH.stat().st_mtime_ns if METRICS_PATH.exists() else 0
    model_data = load_model(str(MODEL_PATH), model_mtime)
    tabs = st.tabs([
        "Executive KPIs & Audit",
        "Statistics & Econometrics",
        "Live Risk Simulator",
        "Read-only SQL Explorer",
    ])

    with tabs[0]:
        st.header("Delivery performance at a glance")
        metrics = executive_metrics(data)
        cards = st.columns(5)
        cards[0].metric("Delivered orders", f"{metrics['delivered_orders']:,}" if metrics["delivered_orders"] is not None else "—")
        cards[1].metric("Item revenue", _format_brl(metrics["item_revenue"]))
        cards[2].metric("Late delivery", _format_percent(metrics["late_rate"]))
        cards[3].metric("Average delivery days", f"{metrics['avg_delivery_days']:.1f}" if metrics["avg_delivery_days"] is not None else "—")
        cards[4].metric("Average review", f"{metrics['avg_review_score']:.2f}/5" if metrics["avg_review_score"] is not None else "—")
        left, right = st.columns([1.15, .85])
        orders = data["fact_orders"].copy()
        with left:
            st.subheader("Delivery delay distribution")
            delay_column = "delivery_delay_days" if "delivery_delay_days" in orders else "delivery_days"
            values = pd.to_numeric(orders[delay_column], errors="coerce").dropna()
            if len(values):
                fig, ax = plt.subplots(figsize=(8, 4), facecolor=CREAM)
                ax.set_facecolor(CARD)
                sns.histplot(values.clip(-60, 60), bins=40, color=GREEN, ax=ax)
                ax.axvline(0, color=RED, linestyle="--", linewidth=2, label="Estimated delivery date")
                ax.set(title="Delivery delay is concentrated near the estimated date", xlabel="Days after / before estimate", ylabel="Orders")
                ax.legend(frameon=False)
                sns.despine(ax=ax, top=True, right=True)
                fig.tight_layout()
                st.pyplot(fig, width="stretch")
                plt.close(fig)
            else:
                st.info("No delivery delay observations are available.")
        with right:
            st.subheader("Late share by customer state")
            if {"customer_state", "is_late"}.issubset(orders.columns):
                state_stats = orders[orders["order_status"].eq("delivered")].groupby("customer_state", dropna=False).agg(
                    late_share=("is_late", "mean"), orders=("order_id", "nunique")
                ).dropna().sort_values("late_share", ascending=False).head(10).reset_index()
                if not state_stats.empty:
                    fig, ax = plt.subplots(figsize=(7, 4), facecolor=CREAM)
                    ax.set_facecolor(CARD)
                    sns.barplot(data=state_stats, y="customer_state", x="late_share", color=GREEN, ax=ax)
                    ax.set(title="Late delivery risk varies by destination state", xlabel="Late share", ylabel="Customer state")
                    ax.xaxis.set_major_formatter(plt.FuncFormatter(lambda value, _: f"{value:.0%}"))
                    sns.despine(ax=ax, top=True, right=True)
                    fig.tight_layout()
                    st.pyplot(fig, width="stretch")
                    plt.close(fig)
        st.subheader("Data quality audit")
        audit = quality_audit(data)
        st.dataframe(audit, width="stretch", hide_index=True)
        st.caption("Primary-key duplicate checks use order_id, (order_id, order_item_id), or the dimension key as appropriate.")

    with tabs[1]:
        st.header("Does delivery delay move review scores?")
        with st.spinner("Running SciPy tests and robust Statsmodels regressions…"):
            result = stats_cached(data)
        if result.get("error"):
            st.warning(result["error"])
        else:
            st.info(plain_english_interpretation(result))
            a, b, c, d = st.columns(4)
            a.metric("Reviewed delivered orders", f"{result['n']:,}")
            b.metric("Late review mean", f"{result['late_mean_score']:.3f}/5" if result["late_mean_score"] is not None else "—")
            c.metric("On-time review mean", f"{result['on_time_mean_score']:.3f}/5" if result["on_time_mean_score"] is not None else "—")
            d.metric("Mean score difference", f"{result['mean_score_difference_late_minus_on_time']:.3f}" if result["mean_score_difference_late_minus_on_time"] is not None else "—")
            rows = []
            for test_name in ("mann_whitney", "welch_t_test"):
                test = result.get(test_name, {})
                rows.append({"Analysis": test_name.replace("_", " ").title(), "Statistic": test.get("statistic"), "P-value": test.get("p_value_display"), "N": result["n"]})
            ols = result.get("ols", {})
            rows.append({
                "Analysis": "HC3 robust OLS: review score ~ delay days",
                "Statistic": ols.get("coefficient_per_day"),
                "P-value": ols.get("p_value_display"),
                "N": ols.get("n"),
            })
            logit = result.get("low_score_logit", {})
            rows.append({
                "Analysis": "HC3 logistic: score <= 2 (odds ratio)",
                "Statistic": logit.get("odds_ratio_per_day"),
                "P-value": logit.get("p_value_display"),
                "N": logit.get("n"),
            })
            st.dataframe(pd.DataFrame(rows), width="stretch", hide_index=True)
            if ols:
                st.markdown(
                    f"**OLS effect:** {ols['coefficient_per_day']:.5f} review points per additional delay day "
                    f"(95% CI {ols['ci_95_low']:.5f} to {ols['ci_95_high']:.5f}; p={ols['p_value_display']}; "
                    f"R²={ols['r_squared']:.4f})."
                )
            if logit:
                st.markdown(
                    f"**Low-score odds:** odds ratio {logit['odds_ratio_per_day']:.4f} per delay day "
                    f"(95% CI {logit['odds_ratio_ci_95_low']:.4f} to {logit['odds_ratio_ci_95_high']:.4f}; "
                    f"p={logit['p_value_display']})."
                )
            st.caption("Mann–Whitney U and Welch t-test compare late versus on-time review scores. Regression estimates are observational and do not prove causation.")

    with tabs[2]:
        st.header("Order scenario risk estimate")
        if model_data is None:
            st.warning("The fitted model artifact is not present yet. Run `.\\.venv\\Scripts\\python.exe ml-app\\train_model.py` from the workspace root.")
        else:
            st.caption(f"Model: {model_data['model_name']} · source: {model_data['data_source']} · historical estimate, not a guarantee")
        training_metrics = load_training_metrics(str(METRICS_PATH), metrics_mtime)
        if training_metrics:
            heldout_auc = training_metrics.get("test_metrics", {}).get("roc_auc")
            auc_col, status_col = st.columns(2)
            auc_col.metric("Temporal holdout ROC-AUC", f"{heldout_auc:.3f}" if heldout_auc is not None else "—")
            if heldout_auc is not None and heldout_auc <= 0.5:
                status_col.error("Below random-ranking baseline: scenario scores are not validated for operational use.")
            else:
                status_col.success("Temporal holdout discrimination is above the random baseline; monitor live performance before deployment.")
        scenario = _simulator_form(model_data)
        if scenario and model_data:
            input_frame = pd.DataFrame([scenario])[model_data["feature_columns"]]
            probability = float(model_data["pipeline"].predict_proba(input_frame)[0, 1])
            is_validated = bool(training_metrics and training_metrics.get("test_metrics", {}).get("roc_auc", 0) > 0.5)
            label = ("HIGHER RISK" if probability >= 0.5 else "LOWER RISK") if is_validated else "UNVALIDATED MODEL SCORE"
            css_class = "risk-high" if probability >= 0.5 and is_validated else ("risk-low" if is_validated else "risk-neutral")
            st.markdown(f'<div class="{css_class}">{label} · {probability:.1%} estimated late-delivery probability</div>', unsafe_allow_html=True)
            st.progress(min(1.0, max(0.0, probability)), text="Estimated probability based on the temporal holdout-trained model")
            left, right = st.columns([1, 1])
            with left:
                st.subheader("Model drivers")
                importance = pd.DataFrame(model_data["feature_importance"]).head(8)
                importance["feature"] = importance["feature"].str.replace(r"^(numeric|categorical)__", "", regex=True)
                st.dataframe(importance, width="stretch", hide_index=True)
                st.caption("Global tree feature importance explains what the fitted model used overall; it is not a causal or case-specific attribution method.")
            with right:
                st.subheader("Operational checks")
                for recommendation in _risk_recommendations(probability, scenario, model_validated=is_validated):
                    st.markdown(f"- {recommendation}")

    with tabs[3]:
        st.header("Read-only DuckDB SQL explorer")
        st.caption("One SELECT or read-only CTE against loaded tables. External file reads and write/admin commands are blocked.")
        default_query = """SELECT order_status, COUNT(*) AS orders
FROM fact_orders
GROUP BY order_status
ORDER BY orders DESC"""
        query = st.text_area("SQL query", value=default_query, height=150)
        if st.button("Run read-only query", type="primary"):
            try:
                result = _run_sql(query, data)
                st.success(f"Returned {len(result):,} rows · showing up to 1,000")
                st.dataframe(result.head(1000), width="stretch", hide_index=True)
            except Exception as error:
                st.error(f"Query blocked or invalid: {error}")
        with st.expander("Loaded table names"):
            st.code("\n".join(sorted(data)))


if __name__ == "__main__":
    main()
