import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Database,
  ExternalLink,
  GitBranch,
  Image as ImageIcon,
  Layers,
  X,
} from 'lucide-react';

const MODAL_TABS = [
  { id: 'cleaning', label: 'Data Cleaning & Quality', icon: CheckCircle2 },
  { id: 'pipeline', label: 'Pipeline Diagram', icon: GitBranch },
  { id: 'powerbi', label: 'Star Schema & DAX', icon: Layers },
  { id: 'sql', label: 'SQL Snippets', icon: Code2 },
];

const DATA_QUALITY_STEPS = [
  {
    issue: 'Orders missing delivered date',
    count: '2,965',
    action: 'Flag via null delivery_days; retain orders so total order funnel stays intact',
  },
  {
    issue: 'Review rows in multi-review orders',
    count: '1,098',
    action: 'Deduplicate to keep latest review per order_id in reviews_clean',
  },
  {
    issue: 'Geolocation rows with duplicate ZIP prefix',
    count: '999,120',
    action: 'Average lat/lng coordinates by ZIP prefix; keep first city/state',
  },
  {
    issue: 'Products with null source category',
    count: '610',
    action: 'Impute missing category with "unknown"',
  },
  {
    issue: 'Products without English translation',
    count: '623',
    action: 'Map missing translations to "unknown" in dim_products',
  },
];

const DAX_MEASURES = [
  {
    name: 'Item Revenue',
    code: `Item Revenue =
CALCULATE (
    SUM ( fact_order_items[price] ),
    KEEPFILTERS ( fact_orders[order_status] = "delivered" )
)`,
  },
  {
    name: 'Freight Share %',
    code: `Freight Share % =
DIVIDE (
    CALCULATE (
        SUM ( fact_order_items[freight_value] ),
        KEEPFILTERS ( fact_orders[order_status] = "delivered" )
    ),
    [Item Revenue]
)`,
  },
  {
    name: 'Repeat Customer Rate',
    code: `Repeat Customer Rate =
VAR RepeatBuyers =
    COUNTROWS (
        FILTER (
            VALUES ( dim_customers[customer_unique_id] ),
            [Delivered Orders] > 1
        )
    )
RETURN
    DIVIDE ( RepeatBuyers, DISTINCTCOUNT ( dim_customers[customer_unique_id] ) )`,
  },
  {
    name: 'Late Delivery %',
    code: `Late Delivery % =
VAR LateDelivered =
    CALCULATE ( DISTINCTCOUNT ( fact_orders[order_id] ),
        KEEPFILTERS ( fact_orders[order_status] = "delivered" ),
        KEEPFILTERS ( fact_orders[is_late] = 1 ) )
VAR WithDeliveryStatus =
    CALCULATE ( DISTINCTCOUNT ( fact_orders[order_id] ),
        KEEPFILTERS ( fact_orders[order_status] = "delivered" ),
        FILTER ( ALL ( fact_orders[is_late] ), NOT ISBLANK ( fact_orders[is_late] ) ) )
RETURN
    DIVIDE ( LateDelivered, WithDeliveryStatus )`,
  },
  {
    name: 'Item Revenue (INR)',
    code: `Item Revenue (INR) =
[Item Revenue] * 16  -- Fixed BRL->INR conversion benchmark (Dec 2026)`,
  },
];

const SQL_SNIPPETS = [
  {
    title: 'RFM Customer Segmentation (12_rfm_segments.sql)',
    note: 'Illustrates why NTILE(4) on frequency splits F = 1 rows across quartiles—documented in the dashboard RFM caveat.',
    code: `WITH base AS (
  SELECT o.customer_unique_id,
         DATEDIFF('2018-08-31', MAX(o.order_purchase_timestamp)) AS recency_days,
         COUNT(DISTINCT o.order_id) AS frequency,
         SUM(i.price) AS monetary
  FROM fact_orders o
  JOIN fact_order_items i USING (order_id)
  WHERE o.order_status = 'delivered'
    AND o.order_purchase_timestamp >= '2017-01-01'
    AND o.order_purchase_timestamp < '2018-09-01'
  GROUP BY o.customer_unique_id
), scored AS (
  SELECT *,
         NTILE(4) OVER (ORDER BY recency_days DESC) AS r,
         NTILE(4) OVER (ORDER BY frequency) AS f,
         NTILE(4) OVER (ORDER BY monetary) AS m
  FROM base
)
SELECT CASE
         WHEN r = 4 AND f = 4 THEN 'Champions'
         WHEN f >= 3 THEN 'Loyal'
         WHEN r <= 2 AND f <= 2 THEN 'Lost'
         ELSE 'At risk'
       END AS segment,
       COUNT(*) AS customers,
       AVG(monetary) AS avg_monetary
FROM scored
GROUP BY segment;`,
  },
  {
    title: 'Monthly Cohort Retention (13_cohort_retention.sql)',
    note: 'Person-level retention deduplicated via customer_unique_id.',
    code: `WITH x AS (
  SELECT o.customer_unique_id,
         DATE_FORMAT(o.order_purchase_timestamp, '%Y-%m-01') AS month
  FROM fact_orders o
  WHERE o.order_status = 'delivered'
    AND o.order_purchase_timestamp >= '2017-01-01'
    AND o.order_purchase_timestamp < '2018-09-01'
), c AS (
  SELECT customer_unique_id, MIN(month) AS cohort
  FROM x
  GROUP BY customer_unique_id
), m AS (
  SELECT x.customer_unique_id, c.cohort,
         TIMESTAMPDIFF(MONTH, c.cohort, x.month) AS month_number
  FROM x JOIN c USING (customer_unique_id)
)
SELECT cohort, month_number,
       COUNT(DISTINCT customer_unique_id) AS active_customers,
       COUNT(DISTINCT customer_unique_id)
         / MAX(COUNT(DISTINCT customer_unique_id)) OVER (PARTITION BY cohort) AS retention_share
FROM m
GROUP BY cohort, month_number
ORDER BY cohort, month_number;`,
  },
  {
    title: 'Freight Share by Category (17_freight_share_category.sql)',
    note: 'Keeps freight_value strictly isolated from item price.',
    code: `SELECT product_category_name_english AS category,
       SUM(freight_value) AS freight,
       SUM(price) AS item_price,
       100 * SUM(freight_value) / NULLIF(SUM(price), 0) AS freight_pct_of_price
FROM fact_order_items i
JOIN fact_orders o USING (order_id)
WHERE o.order_status = 'delivered'
GROUP BY category
ORDER BY freight_pct_of_price DESC;`,
  },
  {
    title: 'Footwear Seller Concentration (f08_shoes_seller_concentration.sql)',
    note: 'Shows top 2 fashion_shoes sellers generating 79.14% of category revenue.',
    code: `WITH s AS (
  SELECT seller_id, SUM(price) AS revenue
  FROM fact_order_items i
  JOIN fact_orders o USING (order_id)
  WHERE o.order_status = 'delivered'
    AND i.product_category_name_english = 'fashion_shoes'
    AND o.order_purchase_timestamp >= '2017-01-01'
    AND o.order_purchase_timestamp < '2018-09-01'
  GROUP BY seller_id
), r AS (
  SELECT *,
         SUM(revenue) OVER (ORDER BY revenue DESC) AS cumulative_revenue,
         SUM(revenue) OVER () AS total_revenue
  FROM s
)
SELECT seller_id, revenue,
       100 * cumulative_revenue / NULLIF(total_revenue, 0) AS cumulative_share_pct
FROM r
ORDER BY revenue DESC
LIMIT 20;`,
  },
];

const SCREENSHOT_SLOTS = [
  {
    id: 'overview',
    file: 'pbi-overview.png',
    title: 'Power BI Page 1: Executive Overview',
    caption: 'Editorial cream theme (#EBE5DA) with Loden Green primary series and KPI cards.',
  },
  {
    id: 'customers',
    file: 'pbi-customers.png',
    title: 'Power BI Page 2: Customer & Retention',
    caption: 'Cohort retention matrix, RFM segments, and delivery SLA benchmarks.',
  },
  {
    id: 'footwear',
    file: 'pbi-footwear.png',
    title: 'Power BI Page 3: Footwear Deep Dive',
    caption: 'fashion_shoes vertical accented in Pachino Red (#F0422A) with seller Pareto.',
  },
];

export default function SqlArchitectureModal({ open, onClose }) {
  const [activeTab, setActiveTab] = useState('cleaning');
  const [availableScreenshots, setAvailableScreenshots] = useState([]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/images/screenshots.json')
      .then((res) => (res.ok ? res.json() : { screenshots: [] }))
      .then((json) => {
        if (!cancelled && Array.isArray(json?.screenshots)) {
          setAvailableScreenshots(json.screenshots);
        }
      })
      .catch(() => {
        if (!cancelled) setAvailableScreenshots([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sql-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="story-eyebrow" style={{ marginBottom: '0.2rem' }}>
              <Database size={14} />
              <span>Engineering &amp; BI Documentation</span>
            </div>
            <h2 id="sql-modal-title" className="modal-title">
              SQL Pipeline, Power BI Star Schema &amp; DAX Architecture
            </h2>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close SQL and Architecture documentation"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist" aria-label="Architecture documentation tabs">
          {MODAL_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`modal-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="modal-body">
          {activeTab === 'cleaning' ? (
            <div className="modal-section">
              <div className="callout-box callout-slate">
                <div>
                  <strong>Cleaning &amp; Filtering Principles:</strong> (1) <strong>Sep–Oct 2018</strong>{' '}
                  and late-2016 months are excluded from trend charts because incomplete order
                  capture creates artificial revenue cliffs; (2) <strong>Cancelled &amp; unavailable</strong>{' '}
                  orders are excluded from revenue and delivery SLA calculations via{' '}
                  <code>order_status = &apos;delivered&apos;</code>; (3) <strong>Freight</strong> (
                  <code>freight_value</code>) is always isolated from item revenue (
                  <code>price</code>); (4) Buyers are deduplicated via <code>customer_unique_id</code>.
                </div>
              </div>

              <h3 className="modal-subtitle">Verified Data Quality Report (`data_quality_report.csv`)</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Detected Issue</th>
                      <th className="num">Affected Rows</th>
                      <th>Remediation Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DATA_QUALITY_STEPS.map((row) => (
                      <tr key={row.issue}>
                        <td style={{ fontWeight: 600, color: 'var(--cream-bright)' }}>{row.issue}</td>
                        <td className="num">
                          <span className="badge badge-neutral">{row.count}</span>
                        </td>
                        <td style={{ whiteSpace: 'normal', color: 'var(--text-secondary)' }}>
                          {row.action}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {activeTab === 'pipeline' ? (
            <div className="modal-section">
              <p className="modal-desc">
                End-to-end analytics engineering flow separating heavy raw-table transformations from
                fast static edge delivery on Vercel.
              </p>

              <div className="pipeline-svg-wrap">
                <svg
                  viewBox="0 0 920 220"
                  width="100%"
                  height="auto"
                  role="img"
                  aria-label="Olist analytics engineering pipeline diagram"
                >
                  <defs>
                    <marker
                      id="arrowHead"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M0,0 L8,4 L0,8 Z" fill="#4ea87e" />
                    </marker>
                  </defs>

                  {/* Stage 1 */}
                  <rect x="16" y="34" width="196" height="148" rx="12" fill="#15231d" stroke="#4ea87e" strokeOpacity="0.45" />
                  <text x="114" y="64" textAnchor="middle" fill="#7ee0b0" fontSize="11" fontWeight="700">
                    1. RAW SOURCE
                  </text>
                  <text x="114" y="92" textAnchor="middle" fill="#f5f1e8" fontSize="13.5" fontWeight="600">
                    Raw Olist Kaggle CSVs
                  </text>
                  <text x="114" y="114" textAnchor="middle" fill="#c9c1b2" fontSize="11.5">
                    9 relational tables
                  </text>
                  <text x="114" y="134" textAnchor="middle" fill="#8f9e95" fontSize="10.5">
                    orders, items, payments,
                  </text>
                  <text x="114" y="150" textAnchor="middle" fill="#8f9e95" fontSize="10.5">
                    reviews, geo, sellers
                  </text>

                  <line x1="216" y1="108" x2="248" y2="108" stroke="#4ea87e" strokeWidth="2" markerEnd="url(#arrowHead)" />

                  {/* Stage 2 */}
                  <rect x="252" y="34" width="196" height="148" rx="12" fill="#15231d" stroke="#4ea87e" strokeOpacity="0.55" />
                  <text x="350" y="64" textAnchor="middle" fill="#7ee0b0" fontSize="11" fontWeight="700">
                    2. WAREHOUSE MODEL
                  </text>
                  <text x="350" y="92" textAnchor="middle" fill="#f5f1e8" fontSize="13.5" fontWeight="600">
                    SQL Cleaning &amp;
                  </text>
                  <text x="350" y="110" textAnchor="middle" fill="#f5f1e8" fontSize="13.5" fontWeight="600">
                    Star Schema Modeling
                  </text>
                  <text x="350" y="134" textAnchor="middle" fill="#8f9e95" fontSize="10.5">
                    Null imputation, review dedup,
                  </text>
                  <text x="350" y="150" textAnchor="middle" fill="#8f9e95" fontSize="10.5">
                    fact/dim tables (MySQL/Python)
                  </text>

                  <line x1="452" y1="108" x2="484" y2="108" stroke="#4ea87e" strokeWidth="2" markerEnd="url(#arrowHead)" />

                  {/* Stage 3 */}
                  <rect x="488" y="34" width="196" height="148" rx="12" fill="#15231d" stroke="#e0a458" strokeOpacity="0.55" />
                  <text x="586" y="64" textAnchor="middle" fill="#f2c483" fontSize="11" fontWeight="700">
                    3. EXPORT LAYER
                  </text>
                  <text x="586" y="92" textAnchor="middle" fill="#f5f1e8" fontSize="13.5" fontWeight="600">
                    Aggregated Views
                  </text>
                  <text x="586" y="110" textAnchor="middle" fill="#f5f1e8" fontSize="13.5" fontWeight="600">
                    &amp; Analytical CSVs
                  </text>
                  <text x="586" y="134" textAnchor="middle" fill="#8f9e95" fontSize="10.5">
                    28 lightweight CSVs in /data
                  </text>
                  <text x="586" y="150" textAnchor="middle" fill="#8f9e95" fontSize="10.5">
                    (RFM, Cohorts, Pareto, Shoes)
                  </text>

                  <line x1="688" y1="108" x2="720" y2="108" stroke="#4ea87e" strokeWidth="2" markerEnd="url(#arrowHead)" />

                  {/* Stage 4 */}
                  <rect x="724" y="34" width="180" height="148" rx="12" fill="#1d3b2e" stroke="#7ee0b0" strokeOpacity="0.65" />
                  <text x="814" y="64" textAnchor="middle" fill="#7ee0b0" fontSize="11" fontWeight="700">
                    4. PRESENTATION
                  </text>
                  <text x="814" y="92" textAnchor="middle" fill="#f5f1e8" fontSize="13.5" fontWeight="600">
                    Web Dashboard
                  </text>
                  <text x="814" y="110" textAnchor="middle" fill="#f5f1e8" fontSize="13.5" fontWeight="600">
                    + Power BI (.pbix)
                  </text>
                  <text x="814" y="134" textAnchor="middle" fill="#c9c1b2" fontSize="10.5">
                    React 19 + Recharts SPA
                  </text>
                  <text x="814" y="150" textAnchor="middle" fill="#c9c1b2" fontSize="10.5">
                    &amp; Interactive BI Workbook
                  </text>
                </svg>
              </div>
            </div>
          ) : null}

          {activeTab === 'powerbi' ? (
            <div className="modal-section">
              <h3 className="modal-subtitle">Power BI Star Schema</h3>
              <div className="schema-grid">
                <div className="schema-card schema-fact">
                  <span className="badge badge-emerald">Fact Tables</span>
                  <ul>
                    <li>
                      <strong>fact_order_items:</strong> <code>order_id</code>,{' '}
                      <code>product_id</code>, <code>seller_id</code>, <code>price</code>,{' '}
                      <code>freight_value</code>
                    </li>
                    <li>
                      <strong>fact_orders:</strong> <code>order_id</code>,{' '}
                      <code>customer_id</code>, <code>order_status</code>,{' '}
                      <code>purchase_date</code>, <code>delivery_days</code>, <code>is_late</code>
                    </li>
                  </ul>
                </div>

                <div className="schema-card">
                  <span className="badge badge-amber">Dimensions &amp; Bridges</span>
                  <ul>
                    <li>
                      <strong>dim_customers:</strong> <code>customer_id</code> →{' '}
                      <code>customer_unique_id</code>, city, state
                    </li>
                    <li>
                      <strong>dim_products:</strong> <code>product_id</code>,{' '}
                      <code>product_category_name_english</code>
                    </li>
                    <li>
                      <strong>dim_sellers:</strong> <code>seller_id</code>, seller city &amp; state
                    </li>
                    <li>
                      <strong>dim_date:</strong> <code>date</code>, year, month, weekday
                    </li>
                    <li>
                      <strong>order_payments_agg (dim_payments):</strong> <code>order_id</code> (1:1),{' '}
                      <code>main_payment_type</code>, <code>max_installments</code>
                    </li>
                  </ul>
                </div>
              </div>

              <h3 className="modal-subtitle" style={{ marginTop: '1.15rem' }}>
                Key DAX Measures
              </h3>
              <div className="code-grid">
                {DAX_MEASURES.map((m) => (
                  <div key={m.name} className="code-card">
                    <div className="code-card-head">{m.name}</div>
                    <pre className="code-pre">
                      <code>{m.code}</code>
                    </pre>
                  </div>
                ))}
              </div>

              <h3 className="modal-subtitle" style={{ marginTop: '1.15rem' }}>
                Power BI Desktop Report Previews
              </h3>
              <div className="screenshot-grid">
                {SCREENSHOT_SLOTS.map((slot) => {
                  const isAvailable = availableScreenshots.includes(slot.file);
                  return (
                    <div key={slot.id} className="screenshot-card">
                      {isAvailable ? (
                        <img
                          src={`/images/${slot.file}`}
                          alt={slot.title}
                          className="screenshot-img"
                        />
                      ) : (
                        <div className="screenshot-fallback">
                          <ImageIcon size={24} style={{ color: 'var(--sand)' }} />
                          <span style={{ fontWeight: 600, color: 'var(--cream-bright)' }}>
                            {slot.title}
                          </span>
                          <code>public/images/{slot.file}</code>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            Preview image not uploaded yet — download full `.pbix` from header to
                            inspect live Power BI visuals.
                          </span>
                        </div>
                      )}
                      <div className="screenshot-caption">{slot.caption}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {activeTab === 'sql' ? (
            <div className="modal-section">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                  marginBottom: '0.85rem',
                }}
              >
                <p className="modal-desc" style={{ margin: 0 }}>
                  Production MySQL queries powering the aggregated dashboard views.
                </p>
                <a
                  href="https://github.com/aaquibakhtar1/olist-web-dashboard/tree/main/sql"
                  target="_blank"
                  rel="noreferrer"
                  className="collapsible-trigger"
                  style={{ textDecoration: 'none' }}
                >
                  <span>Browse full /sql folder on GitHub</span>
                  <ExternalLink size={14} />
                </a>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {SQL_SNIPPETS.map((snip) => (
                  <div key={snip.title} className="code-card">
                    <div className="code-card-head">
                      <span>{snip.title}</span>
                      <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                        {snip.note}
                      </span>
                    </div>
                    <pre className="code-pre">
                      <code>{snip.code}</code>
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
