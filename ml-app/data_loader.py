"""Load the processed Olist tables with DuckDB, or a labeled cloud demo fallback."""
from __future__ import annotations

from pathlib import Path
from typing import Any

import duckdb
import numpy as np
import pandas as pd

APP_DIR = Path(__file__).resolve().parent
WORKSPACE_ROOT = APP_DIR.parent
PROCESSED_DIR = WORKSPACE_ROOT / "data" / "processed"

TABLE_FILES = {
    "fact_orders": "fact_orders.csv",
    "fact_order_items": "fact_order_items.csv",
    "dim_customers": "dim_customers.csv",
    "dim_products": "dim_products.csv",
    "dim_sellers": "dim_sellers.csv",
    "dim_date": "dim_date.csv",
    "order_payments_agg": "order_payments_agg.csv",
    "reviews_clean": "reviews_clean.csv",
    "geolocation_clean": "geolocation_clean.csv",
    "data_quality_report": "data_quality_report.csv",
}
REQUIRED_TABLES = {
    "fact_orders", "fact_order_items", "dim_customers", "dim_products",
    "dim_sellers", "reviews_clean",
}


def _read_csv_with_duckdb(path: Path) -> pd.DataFrame:
    """Use DuckDB's CSV reader so types and nulls are inferred consistently."""
    with duckdb.connect(database=":memory:") as connection:
        return connection.execute(
            "SELECT * FROM read_csv_auto(?, header = true, sample_size = -1)",
            [str(path)],
        ).fetchdf()


def _synthetic_demo_data(seed: int = 2026, rows: int = 5000) -> dict[str, pd.DataFrame]:
    """Generate a coherent demo only when workspace CSVs are unavailable."""
    rng = np.random.default_rng(seed)
    order_ids = [f"DEMO-{i:06d}" for i in range(rows)]
    customer_count, seller_count, product_count = 1800, 90, 220
    states = np.array(["SP", "RJ", "MG", "RS", "PR", "BA", "SC", "PE"])
    customer_state = rng.choice(states, rows, p=[.36, .16, .14, .09, .08, .07, .06, .04])
    seller_state = rng.choice(states, rows)
    price = np.clip(rng.lognormal(4.4, .75, rows), 18, 1500)
    weight = np.clip(rng.lognormal(7.3, .8, rows), 100, 30000)
    distance = np.where(customer_state == seller_state, rng.gamma(2, 70, rows), rng.gamma(4, 180, rows))
    freight = np.clip(8 + distance * .035 + weight * .0012 + rng.normal(0, 10, rows), 5, 260)
    handling_window = rng.integers(24, 192, rows)
    month = rng.integers(1, 9, rows)
    weekday = rng.choice(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], rows)
    logits = -2.4 + distance / 1200 + handling_window / 240 + freight / 190 + (customer_state != seller_state) * .55
    late = rng.binomial(1, 1 / (1 + np.exp(-logits)), rows)
    purchase = pd.Series(
        pd.Timestamp("2017-01-01") + pd.to_timedelta(rng.integers(0, 608, rows), unit="D")
    )
    dispatch_days = np.clip(rng.gamma(1.6, 1.3, rows) + late * .7, .1, 15)
    delivery_days = np.clip(4 + distance / 420 + dispatch_days + rng.normal(0, 2, rows), 1, 60)
    delay_days = np.where(late == 1, rng.uniform(.2, 9, rows), -rng.uniform(.1, 12, rows))
    customer_ids = rng.integers(0, customer_count, rows)
    seller_ids = rng.integers(0, seller_count, rows)
    product_ids = rng.integers(0, product_count, rows)
    categories = np.array(["fashion_shoes", "health_beauty", "sports_leisure", "bed_bath_table", "unknown"])
    category_for_product = rng.choice(categories, product_count, p=[.08, .24, .23, .40, .05])
    cat = category_for_product[product_ids]

    orders = pd.DataFrame({
        "order_id": order_ids,
        "customer_id": [f"C-{i:05d}" for i in customer_ids],
        "customer_unique_id": [f"U-{i:05d}" for i in customer_ids],
        "order_status": "delivered",
        "order_purchase_timestamp": purchase,
        "order_approved_at": purchase + pd.to_timedelta(rng.integers(1, 24, rows), unit="h"),
        "order_delivered_carrier_date": purchase + pd.to_timedelta(dispatch_days, unit="D"),
        "order_delivered_customer_date": purchase + pd.to_timedelta(delivery_days, unit="D"),
        "order_estimated_delivery_date": purchase + pd.to_timedelta(delivery_days - delay_days, unit="D"),
        "delivery_days": delivery_days,
        "delivery_delay_days": delay_days,
        "is_late": late,
        "purchase_date": purchase.dt.date,
        "purchase_year_month": purchase.dt.strftime("%Y-%m"),
        "purchase_weekday": weekday,
        "purchase_hour": rng.integers(0, 24, rows),
        "customer_state": customer_state,
        "customer_city": "demo_city",
        "customer_zip_code_prefix": rng.integers(1000, 99999, rows),
        "total_payment_value": price + freight,
        "max_installments": rng.integers(1, 8, rows),
        "main_payment_type": rng.choice(["credit_card", "boleto", "debit_card"], rows),
    })
    items = pd.DataFrame({
        "order_id": order_ids,
        "order_item_id": 1,
        "product_id": [f"P-{i:04d}" for i in product_ids],
        "seller_id": [f"S-{i:03d}" for i in seller_ids],
        "shipping_limit_date": purchase + pd.to_timedelta(handling_window, unit="h"),
        "price": price,
        "freight_value": freight,
        "product_category_name": cat,
        "product_category_name_english": cat,
        "product_weight_g": weight,
        "product_length_cm": rng.uniform(10, 80, rows),
        "product_height_cm": rng.uniform(3, 50, rows),
        "product_width_cm": rng.uniform(5, 60, rows),
        "seller_state": seller_state,
        "seller_zip_code_prefix": rng.integers(1000, 99999, rows),
    })
    reviews = pd.DataFrame({
        "review_id": [f"R-{i:06d}" for i in range(rows)],
        "order_id": order_ids,
        "review_score": np.clip(np.rint(4.6 - late * 1.5 - np.maximum(delay_days, 0) * .1 + rng.normal(0, .9, rows)), 1, 5).astype(int),
        "review_comment_title": None,
        "review_comment_message": None,
        "review_creation_date": purchase + pd.to_timedelta(delivery_days + 2, unit="D"),
        "review_answer_timestamp": purchase + pd.to_timedelta(delivery_days + 4, unit="D"),
    })
    customers = orders[["customer_id", "customer_unique_id", "customer_zip_code_prefix", "customer_city", "customer_state"]].drop_duplicates("customer_id")
    sellers = items[["seller_id", "seller_zip_code_prefix", "seller_state"]].drop_duplicates("seller_id").assign(seller_city="demo_city")
    products = items[["product_id", "product_category_name", "product_category_name_english", "product_weight_g", "product_length_cm", "product_height_cm", "product_width_cm"]].drop_duplicates("product_id")
    return {
        "fact_orders": orders,
        "fact_order_items": items,
        "dim_customers": customers,
        "dim_products": products,
        "dim_sellers": sellers,
        "reviews_clean": reviews,
    }


def load_olist_data(
    processed_dir: str | Path | None = None,
    *,
    allow_synthetic: bool = True,
) -> tuple[dict[str, pd.DataFrame], dict[str, Any]]:
    """Load the workspace's processed tables through DuckDB.

    If one of the required processed CSVs is absent (for example, in a hosted
    checkout where large data files are not committed), return a labeled demo
    dataset when ``allow_synthetic`` is enabled. Never combine real and fake
    tables in the same run.
    """
    folder = Path(processed_dir) if processed_dir else PROCESSED_DIR
    alternate_folder = WORKSPACE_ROOT / "data"
    paths = {
        name: next((candidate for candidate in (folder / TABLE_FILES[name], alternate_folder / TABLE_FILES[name]) if candidate.is_file()), None)
        for name in TABLE_FILES
    }
    missing = [name for name in REQUIRED_TABLES if paths[name] is None]
    if missing:
        if not allow_synthetic:
            raise FileNotFoundError(f"Missing processed Olist CSVs in {folder}: {', '.join(sorted(missing))}")
        raw_orders = WORKSPACE_ROOT / "data" / "raw" / "olist_orders_dataset.csv"
        if raw_orders.is_file():
            raise FileNotFoundError(
                f"Processed tables are incomplete in {folder}, but raw Olist files are present. "
                "Run the existing cleaning step before launching the ML app; synthetic fallback is only for data-free deployments."
            )
        return _synthetic_demo_data(), {
            "source": "synthetic_demo",
            "is_synthetic": True,
            "data_directory": str(folder),
            "missing_tables": sorted(missing),
            "message": "Workspace CSVs were unavailable; displayed metrics are synthetic demo data.",
        }

    frames: dict[str, pd.DataFrame] = {}
    for table_name, filename in TABLE_FILES.items():
        path = paths[table_name]
        if path is not None:
            frames[table_name] = _read_csv_with_duckdb(path)
    return frames, {
        "source": "olist_processed_csv",
        "is_synthetic": False,
        "data_directory": str(folder),
        "missing_tables": [],
        "message": "Loaded real processed Olist CSV files using DuckDB.",
    }


def executive_metrics(data: dict[str, pd.DataFrame]) -> dict[str, float | int | None]:
    """Use DuckDB SQL over registered pandas tables for top-line metrics."""
    orders = data["fact_orders"]
    items = data["fact_order_items"]
    reviews = data.get("reviews_clean", pd.DataFrame())
    with duckdb.connect(database=":memory:") as connection:
        connection.register("orders", orders)
        connection.register("items", items)
        if not reviews.empty:
            connection.register("reviews", reviews)
        row = connection.execute(
            """
            WITH delivered AS (
                SELECT order_id, is_late, delivery_days
                FROM orders
                WHERE order_status = 'delivered'
            ), item_summary AS (
                SELECT SUM(i.price) AS item_revenue,
                       SUM(i.freight_value) AS freight_total
                FROM items i JOIN delivered d USING (order_id)
            ), review_summary AS (
                SELECT AVG(r.review_score) AS avg_review_score
                FROM reviews r JOIN delivered d USING (order_id)
            )
            SELECT (SELECT COUNT(DISTINCT order_id) FROM delivered) AS delivered_orders,
                   (SELECT AVG(CAST(is_late AS DOUBLE)) FROM delivered WHERE is_late IS NOT NULL) AS late_rate,
                   (SELECT AVG(delivery_days) FROM delivered WHERE delivery_days IS NOT NULL) AS avg_delivery_days,
                   item_summary.item_revenue,
                   item_summary.freight_total,
                   review_summary.avg_review_score
            FROM item_summary CROSS JOIN review_summary
            """
        ).fetchone()
    keys = ["delivered_orders", "late_rate", "avg_delivery_days", "item_revenue", "freight_total", "avg_review_score"]
    return {key: (None if value is None else (int(value) if key == "delivered_orders" else float(value))) for key, value in zip(keys, row)}
