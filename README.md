# Olist E-Commerce Analytics Dashboard

An interactive, dark-themed executive analytics web application built on Brazilian Olist marketplace data, pairing SQL & Power BI modeling with a fast React + Vite portfolio interface.  
Designed for rapid exploration of marketplace revenue, customer retention cohorts, data-quality anomalies, and a dedicated `fashion_shoes` category deep dive—with a one-click **Download .pbix** button in the top bar for the full Power BI Desktop workbook.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=flat-square&logo=vercel)](https://olist-web-dashboard.vercel.app)
[![React](https://img.shields.io/badge/React-19.3.1-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.4.0-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Power BI](https://img.shields.io/badge/Power%20BI-.pbix%20Included-F2C811?style=flat-square&logo=powerbi&logoColor=black)](https://olist-web-dashboard.vercel.app/olist_dashboard.pbix)
[![SQL](https://img.shields.io/badge/SQL-Aggregated%20Exports-4EA87E?style=flat-square)](#architecture--data-pipeline)
[![Deployment](https://img.shields.io/badge/Hosted%20on-Vercel-15231D?style=flat-square&logo=vercel)](https://olist-web-dashboard.vercel.app)

> **Live Dashboard:** [https://olist-web-dashboard.vercel.app](https://olist-web-dashboard.vercel.app) · **Power BI Workbook:** Click **Download .pbix** in the navigation bar (`/olist_dashboard.pbix`) to inspect the full star schema and DAX measures locally.

---

## Executive Summary & Key Business Insights

All metrics below are computed directly at runtime from pre-aggregated SQL/Power BI export CSVs in `public/data/`, keeping freight isolated from item revenue and using delivered orders for service-level metrics.

| KPI | Verified Value | Scope / Benchmark |
|---|---|---|
| **Total Item Revenue** | **R$ 13.22M** (`R$ 13,221,498.11`) | Full history (`R$ 13.18M` across Jan 2017–Aug 2018 trend) |
| **Delivered Orders** | **96,478** (`97.02%`) | Out of `99,441` total orders across all statuses |
| **Peak Revenue Month** | **Nov 2017** (`R$ 987.77K`) | `7,289` delivered orders (+52.37% MoM) |
| **Top 20% Product Pareto** | **74.82%** | `R$ 9.89M` of `R$ 13.22M` total item revenue |
| **Overall Freight Share** | **16.63%** | `R$ 2.20M` freight vs `R$ 13.22M` item sales |
| **Unique Customers** | **93,104** | `90,315` one-order (`97.00%`) · `2,789` repeat (`3.00%`) |
| **Footwear (`fashion_shoes`)** | **R$ 22.97K** (`234` orders) | Median price `R$ 77.40` (`R$ 25.90`–`R$ 365.00`) · `20.91%` freight |

### Key Takeaways

- **Strong Pareto Concentration Without Single-Seller Monopoly:** The top 20% of products generate **74.82%** (`R$ 9.89M`) of marketplace item revenue, whereas the top 20 sellers account for **21.28%** (`R$ 2.81M`), indicating a broad long-tail seller base across Brazil.
- **Black Friday Demand Surge:** Monthly revenue climbed steadily from `R$ 111.80K` (Jan 2017) to a peak of **`R$ 987.77K` in November 2017** (`+52.37%` MoM), sustaining `R$ 826K–R$ 978K/month` throughout Jan–Aug 2018.
- **Freight Burden Varies Sharply by Category:** Marketplace freight averages **16.63%** of item price, but exceeds **25%–54%** in bulky or low-ticket categories such as `home_comfort_2` (`53.97%`), `flowers` (`44.04%`), `electronics` (`29.46%`), and `office_furniture` (`25.01%`).
- **Acquisition-Heavy Retention Profile:** Only **3.00%** (`2,789` of `93,104`) of `customer_unique_id` buyers placed repeat orders, with `Champions` (`779` customers) spending nearly double (`R$ 278.16` avg) compared to `Loyal` (`R$ 141.80`) and `At risk` (`R$ 140.74`) buyers.
- **Footwear Outperforms on Satisfaction Despite Higher Freight & Transit Time:** `fashion_shoes` achieves a higher review score (**4.26 vs 4.16**) and lower late-delivery rate (**6.41% vs 8.13%**) than the marketplace average—even with longer delivery times (**15.75 vs 12.53 days**), heavier freight (**20.91% vs 16.63%**), higher installment usage (**61.09% vs 51.41%**), and **79.14%** of category revenue concentrated in just its top 2 sellers.

---

## Interactive Dashboard Walkthrough

### 1. Executive Overview (`src/pages/ExecutiveOverview.jsx`)
- **Year Filter (`All` | `2016` | `2017` | `2018`):** Dynamically recalculates Total Item Revenue, Delivered Orders, Peak Revenue Month, and the monthly/cumulative revenue series (displaying an explicit scope banner when `2016` is selected, since the SQL monthly trend window starts Jan 2017).
- **6 KPI Cards:** Total Item Revenue, Delivered Orders, Peak Revenue Month, Top 20% Product Pareto, Overall Freight Share, and Unique Customers.
- **Interactive Visualizations:**
  - **Monthly Item Revenue & Cumulative Running Revenue:** Dual-axis `ComposedChart` (bars + running-total line) with MoM % change in hover tooltips.
  - **Top 10 Categories by Revenue:** Horizontal `BarChart` enriched with `%` share of marketplace revenue.
  - **Seller Concentration Curve:** `AreaChart` tracking cumulative revenue share across the top 20 sellers (`1.72%` → `21.28%`).
  - **Highest Freight-Share Categories:** Horizontal `BarChart` with an **All Categories** vs **Item Sales ≥ R$ 10K** toggle to separate tiny niche categories from major revenue lines.

### 2. Customer & Retention (`src/pages/CustomerRetention.jsx`)
- **Summary KPI Strip:** Unique Customers (`93,104`), Repeat Customer Rate (`3.00%`), Champions Avg Spend (`R$ 278.16`), and Data Quality Flags (`1,394` combined records).
- **New vs Repeat Customers:** Interactive Donut (`PieChart`) and breakdown cards comparing `One order` (`90,315`) vs `Repeat` (`2,789`) buyers.
- **RFM Customer Segments:** `BarChart` with a **Customer Count** / **Avg Spend** toggle across `Champions`, `Loyal`, `At risk`, and `Lost`.
- **Monthly Cohort Retention Heatmap:** Interactive `20 × 20` matrix (`Jan 2017`–`Aug 2018` × `M0`–`M19`) with a **Highlight M1–M19** vs **Include M0 (100%)** color-scale toggle and hover/tap inspector showing exact retention `%` and active customer count.
- **Data Quality & Risk Explorer:**
  - **Orders Without Review (`646` rows):** Searchable by `order_id`, filterable by `customer_state`, with paginated inspection.
  - **Suspicious Same-Minute Order Bursts (`748` clusters):** Searchable by `customer_unique_id` or timestamp, with an **All (≥2)** / **3+ Orders/Min** burst filter and pagination.

### 3. Footwear Deep Dive (`src/pages/FootwearDeepDive.jsx`)
- **Pachino Red (`#F0422A`) Category Focus:** Follows the editorial visual specification for `fashion_shoes`.
- **4 Footwear KPI Cards:** Total Footwear Revenue (`R$ 22.97K`), Shoe Orders (`234`), Median Shoe Price (`R$ 77.40`, `R$ 25.90 – R$ 365.00` range), and Footwear Freight % (`20.91%`).
- **Interactive Visualizations & Benchmarks:**
  - **Monthly Footwear Revenue & Order Volume:** Dual-axis `ComposedChart` from `Jan 2017` to `Aug 2018`.
  - **Footwear vs Marketplace Benchmark Table:** Side-by-side comparison with delta badges for Avg Review Score, Avg Delivery Days, Late Delivery %, Installment Share %, and Freight % of Price.
  - **Top Footwear States:** Horizontal `BarChart` with a **Shoe Orders** vs **State Share %** penetration toggle.
  - **Weekday × Hour Order Heatmap:** Interactive `7 × 24` timing grid highlighting peak demand slots (`Wednesday 11:00` and `Tuesday 15:00`, `6` orders each).
  - **Footwear Seller Concentration:** `AreaChart` + ranked seller table covering all `12` `fashion_shoes` sellers.

---

## Architecture & Data Pipeline

```text
Raw Olist Relational Tables (PostgreSQL / Python Cleaning)
   │
   ├──▶ Power BI Star Schema & DAX Measures ──▶ public/olist_dashboard.pbix
   │
   └──▶ Pre-Aggregated SQL Export CSVs (28 files in public/data/)
           │
           └──▶ Client-Side PapaParse Loader (21 CSVs loaded in parallel)
                   │
                   └──▶ React 19 + Recharts Static SPA (Deployed on Vercel)
```

- **Zero Backend Overhead:** Raw transaction tables (`fact_orders`, `fact_order_items`) stay out of the browser. Only lightweight pre-aggregated CSVs (`public/data/*.csv`) are fetched and parsed in parallel via `Papa.parse(..., { download: true, header: true, dynamicTyping: true, skipEmptyLines: true })`.
- **Single Source of Truth:** Percentage columns are normalized consistently in `src/utils/dataLoader.js` (`isDecimal: true` for `0–1` share columns vs `isDecimal: false` for `0–100` `*_pct` columns), preventing double-scaling bugs.
- **Static Edge Hosting:** Built as a static Vite bundle with `public/olist_dashboard.pbix` and `public/data/*.csv` served directly from Vercel's CDN.

---

## Tech Stack & Project Structure

### Dependencies (`package.json`)

| Package | Version | Role |
|---|---|---|
| `react` / `react-dom` | `^19.3.1` | Component UI & state management |
| `recharts` | `^3.11.3` | Composed, Bar, Area, and Pie/Donut charts |
| `papaparse` | `^5.7.1` | Client-side CSV fetching & type-safe parsing |
| `lucide-react` | `^1.91.0` | UI & KPI iconography |
| `vite` / `@vitejs/plugin-react` | `^8.4.0` / `^6.3.0` | Dev server & production bundler |
| `oxlint` | `^1.94.0` | Fast static linting |

### Directory Tree

```text
olist-web-dashboard/
├── index.html
├── package.json
├── vite.config.js
├── public/
│   ├── favicon.svg
│   ├── olist_dashboard.pbix          # Downloadable Power BI Desktop workbook
│   └── data/                         # 28 aggregated SQL/Power BI export CSVs
│       ├── 01_monthly_revenue.csv ... 20_suspicious_orders.csv
│       └── f01_monthly_shoes.csv  ... f08_shoes_seller_concentration.csv
└── src/
    ├── main.jsx
    ├── App.jsx                       # Parallel CSV bootstrap & tab routing
    ├── index.css                     # Dark editorial theme & responsive grid
    ├── utils/
    │   └── dataLoader.js             # CSV registry, PapaParse loader & formatters
    ├── components/
    │   ├── Navbar.jsx                # Tab navigation + .pbix download button
    │   ├── KpiCard.jsx               # Reusable metric card
    │   ├── ChartCard.jsx             # Chart container with action slot
    │   └── CustomTooltip.jsx         # Unified dark Recharts tooltip
    └── pages/
        ├── ExecutiveOverview.jsx     # Tab 1: Revenue, Pareto, sellers & freight
        ├── CustomerRetention.jsx     # Tab 2: New/Repeat, RFM, cohorts & risk
        └── FootwearDeepDive.jsx      # Tab 3: fashion_shoes vertical deep dive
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
- **GitHub Profile:** [https://github.com/aaquibakhtar1](https://github.com/aaquibakhtar1)
- **LinkedIn:** [https://www.linkedin.com/in/aaquib-akhtar-2b277822a](https://www.linkedin.com/in/aaquib-akhtar-2b277822a)
