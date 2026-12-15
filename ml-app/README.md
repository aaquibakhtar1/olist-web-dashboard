# Olist Delivery Risk & Statistical Analytics

A standalone Streamlit application for delivery performance, inferential statistics, temporal late-delivery modeling, scenario scoring, and read-only DuckDB exploration. All application code, dependency pins, documentation, and generated model artifacts live under `ml-app/`.

## Architecture

- `data_loader.py` reads the existing `data/processed/*.csv` files with DuckDB and reports whether the run uses real Olist data or the synthetic deployment fallback.
- `stats_engine.py` audits nulls, duplicate keys, and sample sizes; it runs Mann–Whitney U, Welch's t-test, HC3 robust OLS, and a binomial model for low review scores.
- `train_model.py` builds checkout-time and historical seller features, tunes a Random Forest with Optuna, compares a Gradient Boosting model, uses a chronological holdout, and writes artifacts under `artifacts/`.
- `app.py` exposes four tabs: executive KPIs and audit, statistics/econometrics, a risk simulator, and an allow-listed read-only DuckDB SQL explorer.
- `requirements.txt` pins the Python analytics and UI dependencies used by the app.

The loader prefers the real processed tables in `../data/processed/`. If required files are absent (as may happen in a hosted checkout that does not include the data), it creates a small reproducible synthetic demo and labels every screen as demo mode. Synthetic fallback results are not Olist findings.

## Features and target

The prediction target is `fact_orders.is_late` for orders with `order_status == "delivered"` and a known delivery outcome. This represents whether the observed delivery timestamp was later than its estimate. Training excludes undelivered orders and rows without a label.

Order-item features aggregate item price, freight, count, product weight and volume, category presence, seller count, seller handling allowance (`shipping_limit_date` less approval time), promised delivery window (`order_estimated_delivery_date` less purchase time), customer-to-seller ZIP-centroid distance, cross-state seller share, and seller-to-customer state route. Seller dispatch history uses only carrier handoffs completed before the current purchase. Customer state, weekday, hour, month, November–December holiday season, payment type, and installments provide additional order context. Delivery outcome fields, review scores, and post-order timestamps are not predictors.

The model uses an 80/20 chronological split: older orders train the model and the latest slice is held out for evaluation. Optuna tunes a Random Forest; a Gradient Boosting baseline is compared on a validation slice. The better validation ROC-AUC model is refit on the training period. Metrics include ROC-AUC, average precision, F1, precision, and recall at a 0.5 threshold. See `artifacts/metrics.json` for the actual run's sample counts, split dates, metrics, and feature importance.

### Current real-data validation run

The current artifact was trained on **96,470** labeled delivered orders (77,176 train; 19,294 temporal holdout). The holdout covers 26 May–29 August 2018 and has a late-order rate of **5.29%**. After adding the promised-window, holiday-season, and state-route predictors, the selected Random Forest scored **ROC-AUC 0.571**, average precision **0.064**, F1 **0.091**, precision **0.068**, and recall **0.136** at threshold 0.5. Ranking is above the 0.5 baseline, but average precision remains modest on this imbalanced target; treat this as exploratory and validate/calibrate on newer operational data before prioritization.

## Statistical method

The app joins deduplicated reviews to delivered orders with observed `delivery_delay_days`. It compares review scores for late and on-time orders with a two-sided Mann–Whitney U test and Welch t-test. HC3-robust OLS estimates the association between delay days and review score, with a 95% confidence interval and p-value. A binomial GLM estimates the odds of a low review (score 1–2) per delay day. These are observational associations; they do not prove delivery delay caused a review change.

## Run locally with the existing workspace environment

From the workspace root in PowerShell:

```powershell
.\.venv\Scripts\python.exe -m pip install -r ml-app\requirements.txt
.\.venv\Scripts\python.exe ml-app\train_model.py
.\.venv\Scripts\python.exe -m streamlit run ml-app\app.py
```

To shorten tuning during iteration, set a smaller number of Optuna trials:

```powershell
$env:OLIST_OPTUNA_TRIALS = "3"
.\.venv\Scripts\python.exe ml-app\train_model.py
```

Artifacts are created at `ml-app/artifacts/late_delivery_model.joblib` and `ml-app/artifacts/metrics.json`. Training requires labeled data with both late and on-time delivered orders.

## Streamlit Community Cloud

Deploy `ml-app/` as the app directory (or set the entry point to `ml-app/app.py`) and install `ml-app/requirements.txt`. If the deployment does not include the Olist CSVs and trained artifacts, the dashboard uses the clearly labeled synthetic fallback; model scoring stays unavailable until a model has been trained and its artifact is included. Do not present synthetic fallback metrics as observed marketplace results.

## Read-only SQL explorer

The explorer accepts one `SELECT` or read-only CTE against the loaded in-memory Olist tables. It rejects write/administrative keywords, external file scan functions, and references to tables that were not loaded. DuckDB executes the query against registered DataFrames in a fresh in-memory connection; SQL errors are shown without terminating the app.

## Limitations

- The historical marketplace is not the user's store and does not establish current carrier performance.
- `mean_zip_distance_km` is estimated from ZIP-prefix centroids and is not actual route distance.
- Seller dispatch lag is a trailing historical feature; first-time or sparse sellers receive an imputed value.
- Late delivery is defined from completed orders, so predictions are triage estimates built from historical labels, not guarantees.
- Tree feature importance is global model importance, not a causal effect or a per-order explanation.
- The simulator takes user-entered scenario values. Validate units and compare predictions with current operational data before any intervention.
