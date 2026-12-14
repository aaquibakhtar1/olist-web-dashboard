# Olist E-Commerce Analytics Dashboard

An interactive, dark-themed executive analytics portfolio combining **SQL warehousing**, **Power BI star-schema modeling (`.pbix`)**, and a **React 19 + Vite** web application deployed on Vercel.  
Built to answer real marketplace and retail-expansion questions across revenue Pareto, customer retention cohorts, delivery SLA penalties, payment installments, and a dedicated **Z.N Footwear** (`fashion_shoes`) category benchmark.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=flat-square&logo=vercel)](https://olist-web-dashboard.vercel.app)
[![React](https://img.shields.io/badge/React-19.3.1-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.4.0-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Power BI](https://img.shields.io/badge/Power%20BI-.pbix%20Included-F2C811?style=flat-square&logo=powerbi&logoColor=black)](https://olist-web-dashboard.vercel.app/olist_dashboard.pbix)
[![SQL](https://img.shields.io/badge/SQL-Star%20Schema%20%26%20CTEs-4EA87E?style=flat-square)](#architecture--data-pipeline)

> **Live Dashboard:** [https://olist-web-dashboard.vercel.app](https://olist-web-dashboard.vercel.app) · **In-App Engineering Docs:** Click **View SQL & Docs** in the top navigation bar for the Data Cleaning Audit, SVG Pipeline Diagram, Power BI Star Schema + DAX Measures, and SQL Queries. · **Power BI Workbook:** Click **Download .pbix** (`/olist_dashboard.pbix`, original BRL dataset).

---

## Business Problem

> *"How can a multi-seller e-commerce marketplace grow sustainably when 97% of buyers never return, freight eats up to 30%+ of item price in key categories, and niche verticals like Footwear rely heavily on just two sellers?"*

**Why Footwear?** I operate **Z.N Footwear** (a retail footwear store expanding online) and built the Footwear Deep Dive to benchmark real marketplace footwear unit economics—ticket size, installment adoption, freight drag, and supplier concentration—before scaling our own e-commerce catalog.

---

## Executive Summary & Key Findings

All dashboard values are computed dynamically from pre-aggregated SQL exports in `public/data/`. A global **`₹ INR | R$ BRL`** toggle in the header defaults to **INR (`1 R$ = ₹16`, as of Dec 2026)** while keeping counts, percentages, ratios, and review scores strictly unconverted.

| KPI | Verified Value (BRL) | Converted (INR @ ₹16) | Scope / Benchmark |
|---|---|---|---|
| **Total Item Revenue** | **R$ 13.22M** (`R$ 13,221,498.11`) | **₹21.15 Cr** | Full history (`R$ 13.18M` / `₹21.09 Cr` in Jan '17–Aug '18) |
| **Delivered Orders** | **96,478** (`97.02%`) | `96,478` | Out of `99,441` total orders across statuses |
| **Peak Revenue Month** | **Nov 2017** (`R$ 987.8K`) | **₹1.58 Cr** | `7,289` delivered orders (+52.37% MoM) |
| **Top 20% Product Pareto** | **74.82%** | `₹15.83 Cr / ₹21.15 Cr` | `R$ 9.89M` of `R$ 13.22M` total item revenue |
| **Overall Freight Share** | **16.63%** | `₹3.52 Cr / ₹21.15 Cr` | `R$ 2.20M` freight vs `R$ 13.22M` item sales |
| **Unique Customers** | **93,104** | `93,104` | `90,315` one-order (`97.00%`) · `2,789` repeat (`3.00%`) |
| **Late Delivery Review Drop** | **2.57 vs 4.29 / 5** | `-1.73★` penalty | `7,658` late vs `87,902` on-time reviewed orders |
| **Footwear (`fashion_shoes`)** | **R$ 23.0K** (`234` orders) | **₹3.68 L** | Median price `R$ 77.40` (`₹1,238`) · `79.14%` top-2 seller share |

### Core Analytical Takeaways

- **Acquisition-Driven Revenue & Thin Retention:** `97.00%` of deduplicated buyers (`customer_unique_id`) ordered only once, and Month-1 cohort retention averages **0.48%**, making 14–30 day post-delivery win-back flows the highest-ROI growth lever.
- **SQL RFM Caveat Explicitly Addressed:** Because `97%` of buyers have `Frequency = 1`, `NTILE(4) OVER (ORDER BY frequency)` splits single-order buyers across quartiles (`45,773` in the raw `"Loyal"` export). The UI relabels these tiers transparently (`High-Value / Recent One-Time`, etc.) and pairs each tier with a recommended business action.
- **Marketplace Cart Splitting vs. Fraud:** All `748` same-minute multi-order clusters were audited at the item level: **504 (67.4%)** span distinct `seller_id`s and **191 (25.5%)** span distinct `product_id`s from the same seller—confirming Olist's multi-seller checkout architecture rather than fraud.
- **Late Fulfillment Hurts Reviews (`-1.73★`):** On-time deliveries average **4.29 / 5**, whereas late deliveries drop to **2.57 / 5**, while credit cards drive **75.36%** (`74,935`) of checkouts at **3.56×** average max installments.
- **Footwear Supplier Risk (Directional Small Sample):** Across `234` delivered orders and `12` sellers, the **top 2 sellers generate 79.14%** of footwear revenue (vs. `21.28%` for the top 20 marketplace sellers), with **61.09%** installment adoption (`146/239` payment records) and `20.91%` freight share.

---

## Architecture & Data Pipeline

```text
Raw Olist Kaggle CSVs (9 tables, Oct 2016 – Oct 2018)
   │
   ▼  SQL & Python Cleaning (2,965 null delivery flags · 1,098 review dedups · Sep–Oct 2018 excluded)
Star Schema Warehouse (fact_order_items · fact_orders · dim_customers · dim_products · dim_sellers · dim_date · order_payments_agg)
   │
   ├──▶ Power BI Desktop Workbook (DAX Measures & Editorial Theme) ──▶ public/olist_dashboard.pbix
   │
   └──▶ Pre-Aggregated SQL Export CSVs (28 files in public/data/)
           │
           ▼  Client-Side PapaParse Loader (23 aggregated CSVs parsed in parallel)
        React 19 + Recharts SPA (Currency Toggle, Interactive Heatmaps & SQL/DAX Modal on Vercel)
```

---

## Interactive Dashboard Walkthrough

1. **Top Bar & Storytelling Layer:**
   - **`₹ INR | R$ BRL` Currency Toggle:** Converts all monetary KPIs, chart axes, tooltips, tables, and insight cards at `1 R$ = ₹16` without scaling counts, percentages, or review scores.
   - **View SQL & Docs Modal:** 4-tab technical showcase covering Data Cleaning & Quality (`data_quality_report.csv`), SVG Pipeline Diagram, Power BI Star Schema & DAX Measures, and SQL Snippets.
   - **Business Problem & Methodology Accordion:** Documents Kaggle source (CC BY-NC-SA 4.0), Jan 2017–Aug 2018 trend scope, freight isolation, and denominator reconciliations (`96,478` vs `98,853`; `146/239` vs `234`).
   - **Download `.pbix`:** Direct download of `/olist_dashboard.pbix` (original BRL dataset).
2. **Executive Overview (`src/pages/ExecutiveOverview.jsx`):**
   - Scoped Year Filter (`All`, `2016`, `2017`, `2018`) with partial-year warning badges, 6 KPI cards with explicit date scopes, Monthly + Cumulative Running Revenue combo chart, Top 10 Categories, Seller Concentration Curve (top 20 sellers), Freight-Share Categories (with `≥ ₹1.60 L` / `≥ R$ 10.0K` toggle), **Delivery Delay vs. Review Score**, and **Payment Method Mix & Installments**.
3. **Customer & Retention (`src/pages/CustomerRetention.jsx`):**
   - New vs. Repeat Donut, Relabeled RFM Recency & Spend Tiers with **Recommended Business Action** table and RFM Caveat, Monthly Cohort Retention Heatmap with dedicated **`Cohort Size (n)`** column (`M0`–`M19`), **Delivered Orders Without Review** (By State / By Month summary + collapsible sample record inspector), and **Multi-Order Clusters (Same-Minute Checkouts)**.
4. **Footwear Deep Dive (`src/pages/FootwearDeepDive.jsx`):**
   - Z.N Footwear story card, small-sample directional badge (`234 orders, 12 sellers`), headline `79.14%` two-seller dependency callout, Monthly Footwear Revenue & Orders, Footwear vs. Marketplace Benchmark Table, Top Footwear States, **4-Hour Time Block Heatmap** (`7 × 6` with tied hourly peak `Tue 15:00 & Wed 11:00`), and 12-seller concentration table.

---

## Aggregated CSV File Map (`public/data/`)

Files retain their original SQL-export prefixes (`01_`–`20_`, `f01_`–`f08_`) so fetch paths match `powerbi/dax_and_model_guide.md` and `/sql` queries 1:1.

| CSV File | Dashboard Usage | Scope |
|---|---|---|
| `01_monthly_revenue.csv` & `18_running_revenue.csv` | Executive monthly bars, MoM %, running total | Jan 2017–Aug 2018 |
| `02_top_categories.csv` & `03_category_share.csv` | Top 10 categories by revenue & marketplace share | Full history |
| `07_payment_split.csv` | Payment method mix & avg max installments | Full history |
| `08_status_funnel.csv` | Delivered (`96,478`) vs total (`99,441`) order denominator | Full history |
| `10_late_review_score.csv` | Delivery delay (`Late` vs `On time`) review penalty | Jan 2017–Aug 2018 |
| `11_new_repeat_customers.csv` | One-order vs repeat unique buyers (`93,104`) | Jan 2017–Aug 2018 |
| `12_rfm_segments.csv` | RFM segments, avg spend & business action matrix | Jan 2017–Aug 2018 |
| `13_cohort_retention.csv` | Cohort size (`n`) & M0–M19 retention heatmap | Jan 2017–Aug 2018 |
| `15_top_sellers_concentration.csv` | Top 20 sellers cumulative share (`21.28%`) | Full history |
| `16_product_pareto.csv` | Top 20% product Pareto share (`74.82%`) | Full history |
| `17_freight_share_category.csv` | Category freight-to-price % & overall `16.63%` | Full history |
| `19_orders_without_review.csv` | Delivered orders without review (State/Month summary) | Oct 2016–Aug 2018 |
| `20_suspicious_orders.csv` | Same-minute multi-order checkout clusters (`748`) | Full history |
| `f01_monthly_shoes.csv` – `f08_shoes_seller_concentration.csv` | Footwear monthly, price/freight, states, reviews, delivery, 4h heatmap, installments, sellers | Jan 2017–Aug 2018 |
| `04_state_performance.csv`, `05_weekday_hour.csv`, `06_monthly_aov_items.csv`, `09_delivery_by_state.csv`, `14_best_product_category.csv` | Archived Power BI SQL exports bundled in `/data` | Reference |

---

## Tech Stack & Project Structure

| Package | Version | Role |
|---|---|---|
| `react` / `react-dom` | `^19.3.1` | Component UI & state management |
| `recharts` | `^3.11.3` | Composed, Bar, Area, and Pie/Donut charts |
| `papaparse` | `^5.7.1` | Client-side CSV fetching & type-safe parsing |
| `lucide-react` | `^1.91.0` | UI & KPI iconography |
| `vite` / `@vitejs/plugin-react` | `^8.4.0` / `^6.3.0` | Dev server & production bundler |
| `oxlint` | `^1.94.0` | Fast static linting |

```text
olist-web-dashboard/
├── index.html
├── package.json
├── vite.config.js
├── public/
│   ├── favicon.svg
│   ├── olist_dashboard.pbix                # Downloadable Power BI Desktop workbook
│   ├── images/screenshots.json             # Optional Power BI screenshot manifest
│   └── data/                               # 28 aggregated SQL/Power BI export CSVs
└── src/
    ├── main.jsx
    ├── App.jsx                             # App shell, disclosures, modal & recommendations
    ├── index.css                           # Dark editorial theme, modal & responsive grids
    ├── context/
    │   ├── CurrencyContext.jsx             # INR / BRL state provider (1 R$ = ₹16)
    │   └── useCurrency.js                  # Currency hook
    ├── utils/
    │   ├── currency.js                     # Standardized INR & BRL formatters
    │   └── dataLoader.js                   # PapaParse loader & non-currency formatters
    ├── components/
    │   ├── AuthorLinks.jsx                 # GitHub, LinkedIn & Email attribution links
    │   ├── BusinessContextBanner.jsx       # Business problem & collapsible methodology drawer
    │   ├── ChartCard.jsx                   # Chart container with action controls
    │   ├── CustomTooltip.jsx               # Unified dark Recharts tooltip
    │   ├── KeyInsightsStrip.jsx            # 3-card per-tab insight summary
    │   ├── KpiCard.jsx                     # Reusable KPI metric card
    │   ├── Navbar.jsx                      # Tabs, currency toggle, SQL modal & .pbix buttons
    │   ├── SqlArchitectureModal.jsx        # Cleaning, SVG pipeline, Star Schema, DAX & SQL
    │   └── StrategicRecommendations.jsx    # 4 prioritized executive action cards
    └── pages/
        ├── ExecutiveOverview.jsx           # Tab 1: Revenue, Pareto, freight, SLA & payments
        ├── CustomerRetention.jsx           # Tab 2: Loyalty, RFM, cohorts & data hygiene
        └── FootwearDeepDive.jsx            # Tab 3: Z.N Footwear (fashion_shoes) vertical
```

---

## Local Setup & Verification

```bash
# 1. Clone the repository
git clone https://github.com/aaquibakhtar1/olist-web-dashboard.git
cd olist-web-dashboard

# 2. Install dependencies
npm install

# 3. Start local development server
npm run dev

# 4. Run linter
npm run lint

# 5. Create production build & preview locally
npm run build
npm run preview
```

---

## Author & Contact

**Aaquib Akhtar**

- **Live Dashboard:** [https://olist-web-dashboard.vercel.app](https://olist-web-dashboard.vercel.app)
- **GitHub Repository:** [https://github.com/aaquibakhtar1/olist-web-dashboard](https://github.com/aaquibakhtar1/olist-web-dashboard)
- **LinkedIn:** [https://www.linkedin.com/in/aaquib-akhtar-2b277822a](https://www.linkedin.com/in/aaquib-akhtar-2b277822a)
- **Email:** [aaquibakhtar.96@gmail.com](mailto:aaquibakhtar.96@gmail.com)
