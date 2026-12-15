"""Build leak-aware Olist features, tune classifiers, and save model artifacts."""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import optuna
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    average_precision_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.utils.class_weight import compute_sample_weight

from data_loader import load_olist_data

APP_DIR = Path(__file__).resolve().parent
ARTIFACT_DIR = APP_DIR / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "late_delivery_model.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"
RANDOM_STATE = 42

NUMERIC_FEATURES = [
    "item_price_total",
    "freight_total",
    "freight_to_price_ratio",
    "order_item_count",
    "mean_product_weight_g",
    "max_product_weight_g",
    "total_product_volume_cm3",
    "seller_handling_window_hours",
    "promised_delivery_window_days",
    "historical_seller_dispatch_lag_hours",
    "seller_count",
    "cross_state_seller_share",
    "mean_zip_distance_km",
    "purchase_hour",
    "purchase_month",
    "is_holiday_season",
    "max_installments",
    "fashion_shoes_order",
]
CATEGORICAL_FEATURES = ["customer_state", "seller_customer_route", "purchase_weekday", "main_payment_type"]
FEATURE_COLUMNS = NUMERIC_FEATURES + CATEGORICAL_FEATURES


def _numeric(frame: pd.DataFrame, column: str) -> pd.Series:
    if column not in frame:
        return pd.Series(np.nan, index=frame.index, dtype="float64")
    return pd.to_numeric(frame[column], errors="coerce")


def _timestamps(frame: pd.DataFrame, column: str) -> pd.Series:
    if column not in frame:
        return pd.Series(pd.NaT, index=frame.index, dtype="datetime64[ns]")
    return pd.to_datetime(frame[column], errors="coerce")


def _most_common_value(values: pd.Series) -> str:
    """Pick a stable representative seller route for multi-seller orders."""
    modes = values.dropna().astype(str).mode()
    return modes.iloc[0] if not modes.empty else "unknown_to_unknown"


def _historical_seller_dispatch(items: pd.DataFrame, orders: pd.DataFrame) -> pd.DataFrame:
    """Create seller history features from earlier orders only (no current-label leakage)."""
    needed = {"order_id", "seller_id"}
    order_columns = [
        column for column in (
            "order_id", "order_purchase_timestamp", "order_approved_at",
            "order_delivered_carrier_date",
        ) if column in orders
    ]
    if not needed.issubset(items.columns) or len(order_columns) < 4:
        return pd.DataFrame(columns=["order_id", "historical_seller_dispatch_lag_hours"])
    seller_orders = items[["order_id", "seller_id"]].dropna().drop_duplicates()
    seller_orders = seller_orders.merge(orders[order_columns], on="order_id", how="left", validate="many_to_one")
    seller_orders["order_purchase_timestamp"] = _timestamps(seller_orders, "order_purchase_timestamp")
    approved = _timestamps(seller_orders, "order_approved_at")
    carrier = _timestamps(seller_orders, "order_delivered_carrier_date")
    seller_orders["observed_dispatch_lag_hours"] = (carrier - approved).dt.total_seconds() / 3600
    seller_orders.loc[
        (seller_orders["observed_dispatch_lag_hours"] < 0)
        | (seller_orders["observed_dispatch_lag_hours"] > 24 * 45),
        "observed_dispatch_lag_hours",
    ] = np.nan
    prior_orders = seller_orders[["order_id", "seller_id", "order_purchase_timestamp"]].copy()
    dispatch_history = seller_orders.dropna(subset=["order_delivered_carrier_date", "observed_dispatch_lag_hours"])[
        ["seller_id", "order_delivered_carrier_date", "observed_dispatch_lag_hours"]
    ].copy()
    # A historical delay is eligible only after the carrier handoff actually
    # happened before the scenario order's purchase time.
    dispatch_history = dispatch_history.sort_values(["order_delivered_carrier_date", "seller_id"])
    dispatch_history["historical_seller_dispatch_lag_hours"] = dispatch_history.groupby(
        "seller_id", sort=False
    )["observed_dispatch_lag_hours"].transform(
        lambda values: values.rolling(window=100, min_periods=5).median()
    )
    prior_orders = prior_orders.dropna(subset=["order_purchase_timestamp"]).sort_values(
        ["order_purchase_timestamp", "seller_id"]
    )
    dispatch_history = dispatch_history.sort_values(["order_delivered_carrier_date", "seller_id"])
    merged = pd.merge_asof(
        prior_orders,
        dispatch_history[["seller_id", "order_delivered_carrier_date", "historical_seller_dispatch_lag_hours"]],
        left_on="order_purchase_timestamp",
        right_on="order_delivered_carrier_date",
        by="seller_id",
        direction="backward",
        allow_exact_matches=False,
    )
    return merged.groupby("order_id", as_index=False)["historical_seller_dispatch_lag_hours"].median()


def _zip_distance_features(items: pd.DataFrame, orders: pd.DataFrame, data: dict[str, pd.DataFrame]) -> pd.DataFrame:
    """Estimate seller-to-customer distance from cleaned ZIP-prefix centroids."""
    if "geolocation_clean" not in data or data["geolocation_clean"].empty:
        return pd.DataFrame(columns=["order_id", "mean_zip_distance_km"])
    if "customer_zip_code_prefix" not in orders or "seller_zip_code_prefix" not in items:
        return pd.DataFrame(columns=["order_id", "mean_zip_distance_km"])
    geo = data["geolocation_clean"].copy()
    if not {"geolocation_zip_code_prefix", "geolocation_lat", "geolocation_lng"}.issubset(geo.columns):
        return pd.DataFrame(columns=["order_id", "mean_zip_distance_km"])
    geo["zip_key"] = pd.to_numeric(geo["geolocation_zip_code_prefix"], errors="coerce")
    geo = geo.dropna(subset=["zip_key"]).drop_duplicates("zip_key")
    geo["geolocation_lat"] = pd.to_numeric(geo["geolocation_lat"], errors="coerce")
    geo["geolocation_lng"] = pd.to_numeric(geo["geolocation_lng"], errors="coerce")
    seller_geo = geo[["zip_key", "geolocation_lat", "geolocation_lng"]].rename(columns={
        "zip_key": "seller_zip_key", "geolocation_lat": "seller_lat", "geolocation_lng": "seller_lng",
    })
    customer_geo = geo[["zip_key", "geolocation_lat", "geolocation_lng"]].rename(columns={
        "zip_key": "customer_zip_key", "geolocation_lat": "customer_lat", "geolocation_lng": "customer_lng",
    })
    order_zip = orders[["order_id", "customer_zip_code_prefix"]].drop_duplicates("order_id").copy()
    order_zip["customer_zip_key"] = pd.to_numeric(order_zip["customer_zip_code_prefix"], errors="coerce")
    item_zip = items[["order_id", "seller_zip_code_prefix"]].copy()
    item_zip["seller_zip_key"] = pd.to_numeric(item_zip["seller_zip_code_prefix"], errors="coerce")
    joined = item_zip.merge(order_zip[["order_id", "customer_zip_key"]], on="order_id", how="left")
    joined = joined.merge(seller_geo, on="seller_zip_key", how="left").merge(customer_geo, on="customer_zip_key", how="left")
    lat1 = np.radians(joined["seller_lat"])
    lat2 = np.radians(joined["customer_lat"])
    dlat = lat2 - lat1
    dlon = np.radians(joined["customer_lng"] - joined["seller_lng"])
    haversine = np.sin(dlat / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin(dlon / 2) ** 2
    joined["distance_km"] = 6371.0 * 2 * np.arcsin(np.sqrt(haversine.clip(0, 1)))
    joined.loc[joined["distance_km"] > 6000, "distance_km"] = np.nan
    return joined.groupby("order_id", as_index=False)["distance_km"].mean().rename(
        columns={"distance_km": "mean_zip_distance_km"}
    )


def engineer_features(data: dict[str, pd.DataFrame]) -> pd.DataFrame:
    """Build one prediction row per delivered order using checkout-time features."""
    orders = data["fact_orders"].copy()
    items = data["fact_order_items"].copy()
    if "order_id" not in orders or "order_id" not in items:
        raise ValueError("fact_orders and fact_order_items must include order_id.")

    orders["order_purchase_timestamp"] = _timestamps(orders, "order_purchase_timestamp")
    for column in (
        "order_approved_at", "order_delivered_carrier_date", "order_estimated_delivery_date",
    ):
        orders[column] = _timestamps(orders, column)
    if "customer_state" not in orders:
        orders["customer_state"] = "unknown"
    if "seller_state" not in items and "seller_id" in items and "dim_sellers" in data:
        sellers = data["dim_sellers"]
        if {"seller_id", "seller_state"}.issubset(sellers.columns):
            items = items.merge(
                sellers[["seller_id", "seller_state"]].drop_duplicates("seller_id"),
                on="seller_id", how="left", validate="many_to_one",
            )
    items["shipping_limit_date"] = _timestamps(items, "shipping_limit_date")
    numeric_item_fields = [
        "price", "freight_value", "product_weight_g", "product_length_cm",
        "product_height_cm", "product_width_cm",
    ]
    for column in numeric_item_fields:
        items[column] = _numeric(items, column)

    items["product_volume_cm3"] = (
        items["product_length_cm"] * items["product_height_cm"] * items["product_width_cm"]
    )
    if "order_approved_at" in orders:
        approval_lookup = orders.set_index("order_id")["order_approved_at"]
        item_approval = items["order_id"].map(approval_lookup)
        items["seller_handling_window_hours"] = (
            items["shipping_limit_date"] - item_approval
        ).dt.total_seconds() / 3600
    else:
        items["seller_handling_window_hours"] = np.nan
    items.loc[
        (items["seller_handling_window_hours"] < 0)
        | (items["seller_handling_window_hours"] > 24 * 60),
        "seller_handling_window_hours",
    ] = np.nan

    customer_state_by_order = orders.drop_duplicates("order_id").set_index("order_id")["customer_state"].astype("string")
    items["customer_state_for_route"] = items["order_id"].map(customer_state_by_order).fillna("unknown")
    if "seller_state" not in items:
        items["seller_state"] = "unknown"
    items["seller_state"] = items["seller_state"].fillna("unknown").astype("string")
    items["is_cross_state"] = (
        items["seller_state"] != items["customer_state_for_route"].astype("string")
    ).astype("float64")
    items["seller_customer_route"] = (
        items["seller_state"].astype(str) + "_to_" + items["customer_state_for_route"].astype(str)
    )
    if "product_category_name_english" in items:
        items["is_fashion_shoes"] = items["product_category_name_english"].eq("fashion_shoes").astype(float)
    elif "product_category_name" in items:
        items["is_fashion_shoes"] = items["product_category_name"].eq("fashion_shoes").astype(float)
    else:
        items["is_fashion_shoes"] = 0.0

    aggregations: dict[str, tuple[str, str]] = {
        "item_price_total": ("price", "sum"),
        "freight_total": ("freight_value", "sum"),
        "order_item_count": ("order_id", "size"),
        "mean_product_weight_g": ("product_weight_g", "mean"),
        "max_product_weight_g": ("product_weight_g", "max"),
        "total_product_volume_cm3": ("product_volume_cm3", "sum"),
        "seller_handling_window_hours": ("seller_handling_window_hours", "median"),
        "seller_customer_route": ("seller_customer_route", _most_common_value),
        "seller_count": ("seller_id", "nunique"),
        "cross_state_seller_share": ("is_cross_state", "mean"),
        "fashion_shoes_order": ("is_fashion_shoes", "max"),
    }
    aggregations = {name: agg for name, agg in aggregations.items() if agg[0] in items.columns}
    item_features = items.groupby("order_id", as_index=False).agg(**aggregations)
    item_features = item_features.merge(_historical_seller_dispatch(items, orders), on="order_id", how="left")
    item_features = item_features.merge(_zip_distance_features(items, orders, data), on="order_id", how="left")

    keep_orders = [
        "order_id", "order_status", "order_purchase_timestamp", "order_approved_at",
        "order_estimated_delivery_date",
        "customer_state", "purchase_weekday", "purchase_hour", "main_payment_type",
        "max_installments", "is_late", "delivery_delay_days",
    ]
    if "order_status" not in orders:
        orders["order_status"] = "unknown"
    if "customer_state" not in orders:
        orders["customer_state"] = "unknown"
    if "purchase_weekday" not in orders:
        orders["purchase_weekday"] = orders["order_purchase_timestamp"].dt.day_name()
    if "main_payment_type" not in orders:
        orders["main_payment_type"] = "unknown"
    if "is_late" not in orders:
        delay = _numeric(orders, "delivery_delay_days")
        orders["is_late"] = np.where(delay.notna(), (delay > 0).astype(int), np.nan)
    order_features = orders[[column for column in keep_orders if column in orders]].copy()
    features = order_features.merge(item_features, on="order_id", how="inner", validate="one_to_one")
    features["is_late"] = pd.to_numeric(features["is_late"], errors="coerce")
    features["freight_to_price_ratio"] = features["freight_total"] / features["item_price_total"].replace(0, np.nan)
    features["purchase_month"] = features["order_purchase_timestamp"].dt.month
    promised_days = (
        features["order_estimated_delivery_date"] - features["order_purchase_timestamp"]
    ).dt.total_seconds() / 86400
    features["promised_delivery_window_days"] = promised_days.where(promised_days.between(0, 180))
    features["is_holiday_season"] = features["purchase_month"].isin([11, 12]).astype(int)
    features["purchase_hour"] = pd.to_numeric(features.get("purchase_hour"), errors="coerce")
    features["max_installments"] = pd.to_numeric(features.get("max_installments"), errors="coerce")
    features["customer_state"] = features["customer_state"].fillna("unknown").astype(str)
    features["seller_customer_route"] = features["seller_customer_route"].fillna("unknown_to_unknown").astype(str)
    features["purchase_weekday"] = features["purchase_weekday"].fillna("unknown").astype(str)
    features["main_payment_type"] = features["main_payment_type"].fillna("unknown").astype(str)
    features = features[features["order_status"].eq("delivered") & features["is_late"].isin([0, 1])]
    features["is_late"] = features["is_late"].astype(int)
    return features.sort_values("order_purchase_timestamp").reset_index(drop=True)


def _make_preprocessor() -> ColumnTransformer:
    numeric = Pipeline([("imputer", SimpleImputer(strategy="median", add_indicator=True))])
    categorical = Pipeline([
        ("imputer", SimpleImputer(strategy="constant", fill_value="unknown")),
        ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=True)),
    ])
    return ColumnTransformer(
        [("numeric", numeric, NUMERIC_FEATURES), ("categorical", categorical, CATEGORICAL_FEATURES)],
        remainder="drop",
        sparse_threshold=0.3,
    )


def _score_model(model: Any, x: Any, y: pd.Series) -> dict[str, float]:
    probability = model.predict_proba(x)[:, 1]
    predicted = probability >= 0.5
    return {
        "roc_auc": float(roc_auc_score(y, probability)),
        "average_precision": float(average_precision_score(y, probability)),
        "f1": float(f1_score(y, predicted, zero_division=0)),
        "precision": float(precision_score(y, predicted, zero_division=0)),
        "recall": float(recall_score(y, predicted, zero_division=0)),
    }


def train_model(
    data: dict[str, pd.DataFrame] | None = None,
    metadata: dict[str, Any] | None = None,
    *,
    n_trials: int | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Tune on earlier orders, evaluate on a later temporal holdout, save outputs."""
    if data is None:
        data, metadata = load_olist_data()
    metadata = metadata or {"source": "provided_data", "is_synthetic": False}
    frame = engineer_features(data)
    if len(frame) < 100:
        raise ValueError(f"Need at least 100 labeled delivered orders to train; found {len(frame)}.")
    if frame["is_late"].nunique() < 2:
        raise ValueError("Training labels contain only one late-delivery class.")

    x = frame[FEATURE_COLUMNS].copy()
    y = frame["is_late"].astype(int)
    outer_split = int(len(frame) * 0.8)
    outer_split = min(max(outer_split, 50), len(frame) - 20)
    x_train, x_test = x.iloc[:outer_split], x.iloc[outer_split:]
    y_train, y_test = y.iloc[:outer_split], y.iloc[outer_split:]
    inner_split = int(len(x_train) * 0.8)
    x_core, x_validation = x_train.iloc[:inner_split], x_train.iloc[inner_split:]
    y_core, y_validation = y_train.iloc[:inner_split], y_train.iloc[inner_split:]
    if y_core.nunique() < 2 or y_validation.nunique() < 2 or y_test.nunique() < 2:
        raise ValueError("A chronological split has one class only; reduce the holdout period or inspect the source labels.")

    preprocessor = _make_preprocessor()
    x_core_ready = preprocessor.fit_transform(x_core)
    x_validation_ready = preprocessor.transform(x_validation)

    optuna.logging.set_verbosity(optuna.logging.WARNING)
    trial_count = n_trials or int(os.getenv("OLIST_OPTUNA_TRIALS", "4"))
    study = optuna.create_study(
        direction="maximize",
        study_name="olist_late_delivery_rf",
        sampler=optuna.samplers.TPESampler(seed=RANDOM_STATE),
    )

    def objective(trial: optuna.Trial) -> float:
        parameters = {
            "n_estimators": trial.suggest_int("n_estimators", 60, 120, step=30),
            "max_depth": trial.suggest_categorical("max_depth", [4, 6, 10]),
            "min_samples_leaf": trial.suggest_int("min_samples_leaf", 10, 30, step=10),
            "max_features": trial.suggest_float("max_features", 0.15, 0.5),
            "max_samples": 0.8,
        }
        model = RandomForestClassifier(
            **parameters, class_weight="balanced_subsample", n_jobs=min(os.cpu_count() or 1, 4),
            random_state=RANDOM_STATE,
        )
        model.fit(x_core_ready, y_core)
        return float(roc_auc_score(y_validation, model.predict_proba(x_validation_ready)[:, 1]))

    study.optimize(objective, n_trials=max(1, trial_count), show_progress_bar=False)
    tuned_rf = RandomForestClassifier(
        **study.best_params,
        max_samples=0.8,
        class_weight="balanced_subsample",
        n_jobs=min(os.cpu_count() or 1, 4),
        random_state=RANDOM_STATE,
    )
    tuned_rf.fit(x_core_ready, y_core)
    rf_validation_auc = float(roc_auc_score(y_validation, tuned_rf.predict_proba(x_validation_ready)[:, 1]))

    gb_candidate = GradientBoostingClassifier(
        n_estimators=100, learning_rate=0.05, max_depth=2,
        min_samples_leaf=20, subsample=0.8, random_state=RANDOM_STATE,
    )
    weights = compute_sample_weight(class_weight="balanced", y=y_core)
    gb_candidate.fit(x_core_ready, y_core, sample_weight=weights)
    gb_validation_auc = float(roc_auc_score(y_validation, gb_candidate.predict_proba(x_validation_ready)[:, 1]))
    chosen_name = "RandomForestClassifier" if rf_validation_auc >= gb_validation_auc else "GradientBoostingClassifier"

    final_preprocessor = _make_preprocessor()
    final_train_x = final_preprocessor.fit_transform(x_train)
    if chosen_name == "RandomForestClassifier":
        final_classifier: Any = RandomForestClassifier(
            **study.best_params, max_samples=0.8, class_weight="balanced_subsample",
            n_jobs=min(os.cpu_count() or 1, 4), random_state=RANDOM_STATE,
        )
        final_classifier.fit(final_train_x, y_train)
    else:
        final_classifier = GradientBoostingClassifier(
            n_estimators=100, learning_rate=0.05, max_depth=2,
            min_samples_leaf=20, subsample=0.8, random_state=RANDOM_STATE,
        )
        final_classifier.fit(final_train_x, y_train, sample_weight=compute_sample_weight("balanced", y_train))
    del final_train_x
    del x_core_ready, x_validation_ready
    pipeline = Pipeline([("preprocessor", final_preprocessor), ("classifier", final_classifier)])
    test_metrics = _score_model(pipeline, x_test, y_test)
    feature_names = final_preprocessor.get_feature_names_out()
    importances = final_classifier.feature_importances_
    importance_rows = sorted(
        ({"feature": str(name), "importance": float(value)} for name, value in zip(feature_names, importances)),
        key=lambda row: row["importance"], reverse=True,
    )

    profiles = {
        "numeric_defaults": {
            column: (None if pd.isna(x_train[column].median()) else float(x_train[column].median()))
            for column in NUMERIC_FEATURES
        },
        "category_options": {
            column: sorted(x_train[column].dropna().astype(str).unique().tolist())
            for column in CATEGORICAL_FEATURES
        },
    }
    payload = {
        "pipeline": pipeline,
        "feature_columns": FEATURE_COLUMNS,
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "feature_importance": importance_rows[:30],
        "training_profile": profiles,
        "model_name": chosen_name,
        "threshold": 0.5,
        "data_source": metadata.get("source", "provided_data"),
    }
    metrics: dict[str, Any] = {
        "data_source": metadata.get("source", "provided_data"),
        "is_synthetic": bool(metadata.get("is_synthetic", False)),
        "target": "is_late from delivered orders with known delivery outcome",
        "feature_timing": "Checkout-time promise window, seller-to-customer state route, calendar features, and historical dispatch features using only carrier handoffs completed before the order purchase.",
        "split_strategy": "Chronological: earliest 80% for training, latest 20% held out for evaluation.",
        "n_labeled_orders": int(len(frame)),
        "n_train": int(len(x_train)),
        "n_test": int(len(x_test)),
        "test_date_start": str(frame.iloc[outer_split]["order_purchase_timestamp"].date()),
        "test_date_end": str(frame.iloc[-1]["order_purchase_timestamp"].date()),
        "late_rate_all": float(y.mean()),
        "late_rate_test": float(y_test.mean()),
        "optuna_trials": int(len(study.trials)),
        "optuna_best_validation_roc_auc": float(study.best_value),
        "validation_roc_auc_random_forest": rf_validation_auc,
        "validation_roc_auc_gradient_boosting": gb_validation_auc,
        "selected_model": chosen_name,
        "test_metrics": test_metrics,
        "operational_status": (
            "not_validated_for_operational_use"
            if test_metrics["roc_auc"] <= 0.5
            else "historical_holdout_discrimination_above_random"
        ),
        "feature_importance": importance_rows[:20],
        "notes": [
            "Only delivered orders with a known is_late label are used for training.",
            "The model estimates historical association and is not a causal model.",
            "Review and delivery outcome columns are excluded from predictors.",
            "The temporal test metrics estimate performance on a later historical slice, not a live guarantee.",
            "If temporal holdout ROC-AUC is at or below 0.5, do not use scenario probabilities for operational prioritization.",
        ],
    }
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(payload, MODEL_PATH, compress=3)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2, allow_nan=False), encoding="utf-8")
    return payload, metrics


if __name__ == "__main__":
    loaded, source_info = load_olist_data()
    _, output = train_model(loaded, source_info)
    print(json.dumps(output, indent=2))
    print(f"Saved model: {MODEL_PATH}")
    print(f"Saved metrics: {METRICS_PATH}")
