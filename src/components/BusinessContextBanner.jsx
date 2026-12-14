import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Compass, ExternalLink } from 'lucide-react';

export default function BusinessContextBanner() {
  const [methodOpen, setMethodOpen] = useState(false);

  return (
    <section className="story-hero" aria-label="Business problem and methodology">
      <div className="story-problem-card">
        <div className="story-eyebrow">
          <Compass size={15} />
          <span>Business Problem &amp; Analytical Scope</span>
        </div>
        <p className="story-problem-text">
          How can a multi-seller e-commerce marketplace grow sustainably when{' '}
          <strong>97% of buyers never return</strong>, freight eats up to{' '}
          <strong>30%+ of item price</strong> in key categories, and niche verticals like Footwear
          rely heavily on <strong>just two sellers</strong>?
        </p>
      </div>

      <div className="methodology-drawer">
        <button
          type="button"
          className="methodology-toggle"
          onClick={() => setMethodOpen((prev) => !prev)}
          aria-expanded={methodOpen}
          aria-controls="methodology-panel"
        >
          <span className="methodology-toggle-left">
            <BookOpen size={15} style={{ color: 'var(--emerald)', flexShrink: 0 }} />
            <span className="methodology-title">Methodology &amp; Metric Definitions</span>
            <span className="methodology-pills">
              <span className="badge badge-neutral">Kaggle Olist (CC BY-NC-SA 4.0)</span>
              <span className="badge badge-neutral">Trend: Jan 2017–Aug 2018</span>
              <span className="badge badge-neutral">96,478 Delivered vs 98,853 Analyzed</span>
            </span>
          </span>
          <span className="methodology-chevron">
            <span>{methodOpen ? 'Hide details' : 'View definitions'}</span>
            {methodOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </button>

        {methodOpen ? (
          <div id="methodology-panel" className="methodology-body">
            <div className="methodology-grid">
              <div className="methodology-block">
                <h3>Dataset Source &amp; Date Scope</h3>
                <ul>
                  <li>
                    <strong>Dataset Source:</strong>{' '}
                    <a
                      href="https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-link"
                    >
                      Kaggle Brazilian E-Commerce Public Dataset by Olist (CC BY-NC-SA 4.0)
                      <ExternalLink size={12} />
                    </a>
                  </li>
                  <li>
                    <strong>Trend Date Scope (Jan 2017 – Aug 2018):</strong> September–October 2018
                    (and partial late-2016 months) are excluded from monthly trend charts because
                    they are partial/incomplete order-capture months that create artificial
                    drop-offs.
                  </li>
                </ul>
              </div>

              <div className="methodology-block">
                <h3>Core Metric Definitions</h3>
                <ul>
                  <li>
                    <strong>Item Revenue:</strong> Product price only (<code>price</code>); freight
                    charges (<code>freight_value</code>) are strictly isolated from revenue.
                  </li>
                  <li>
                    <strong>Delivered Orders:</strong> Orders with{' '}
                    <code>order_status = &apos;delivered&apos;</code> are used for delivery SLA,
                    late-rate, and review KPIs.
                  </li>
                  <li>
                    <strong>Unique Customer:</strong> Deduplicated at the person level via{' '}
                    <code>customer_unique_id</code> (not order-scoped <code>customer_id</code>).
                  </li>
                </ul>
              </div>

              <div className="methodology-block">
                <h3>Denominator Reconciliation</h3>
                <ul>
                  <li>
                    <strong>Marketplace Orders (98,853 vs 96,478):</strong> <code>98,853</code>{' '}
                    represents total analyzed paid orders across statuses, whereas{' '}
                    <code>96,478</code> represents delivered orders only (the difference comes from
                    cancelled, shipped/in-transit, unavailable, or invoiced orders; total status
                    funnel rows = <code>99,441</code>).
                  </li>
                  <li>
                    <strong>Footwear Installments (146 / 239 vs 234):</strong> <code>146/239</code>{' '}
                    tracks payment installment records across <code>234</code> unique footwear
                    orders (a single order can have split or multiple payment records).
                  </li>
                </ul>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
