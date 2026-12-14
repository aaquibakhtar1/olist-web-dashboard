import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useCurrency } from '../context/useCurrency';
import { toNum } from '../utils/dataLoader';

export default function StrategicRecommendations({ data }) {
  const { formatExact } = useCurrency();
  const medianShoePriceBRL = toNum(data?.shoesPriceFreight?.[0]?.median_price, 77.4);

  const recommendations = [
    {
      priority: 'P1 · Retention',
      title: '1. Fix 30-Day Retention',
      action:
        'Launch post-delivery email/WhatsApp win-back campaigns and a second-order voucher triggered 14–30 days after delivery to convert single-order buyers.',
      impact: 'Targets the 97.00% one-time buyer base (90,315 customers)',
      accent: 'emerald',
    },
    {
      priority: 'P2 · Logistics',
      title: '2. Optimize Freight Burden',
      action:
        'Introduce bundled cart shipping thresholds and regional warehouse routing for categories where freight exceeds 20% of item price.',
      impact: 'Addresses 25%–54% shipping drag in electronics, furniture & home goods',
      accent: 'amber',
    },
    {
      priority: 'P3 · Supply Risk',
      title: '3. De-Risk Seller Concentration',
      action:
        'Onboard 5–8 mid-tier footwear sellers and diversify catalog pricing across core Brazilian states to eliminate single-vendor supply shocks.',
      impact: 'Reduces 79.14% two-seller concentration in Footwear',
      accent: 'coral',
    },
    {
      priority: 'P4 · Category Growth',
      title: '4. Footwear Growth Playbook',
      action: `Keep median price competitive (~${formatExact(medianShoePriceBRL)}), highlight EMI/installment options at checkout (61.09% adoption), and test promos around peak Wed 08–12 block & tied hourly peaks (Tue 15:00 & Wed 11:00).`,
      impact: 'Builds on 4.26/5 rating (n = 230) while improving 15.75-day transit SLAs',
      accent: 'emerald',
    },
  ];

  return (
    <section className="recommendations-section" aria-label="Strategic recommendations">
      <div className="recommendations-header">
        <div>
          <span className="story-eyebrow" style={{ marginBottom: '0.25rem' }}>
            <CheckCircle2 size={14} />
            <span>Executive Action Plan</span>
          </span>
          <h2 className="page-title" style={{ fontSize: '1.45rem', marginBottom: '0.15rem' }}>
            Strategic Recommendations
          </h2>
          <p className="page-subtitle">
            Four prioritized interventions derived from Olist revenue concentration, retention
            cohorts, freight economics, and footwear benchmarks.
          </p>
        </div>
      </div>

      <div className="recommendations-grid">
        {recommendations.map((rec) => (
          <article key={rec.title} className={`rec-card accent-${rec.accent}`}>
            <div className="rec-top">
              <span className={`badge badge-${rec.accent}`}>{rec.priority}</span>
              <ArrowUpRight size={15} style={{ color: 'var(--text-muted)' }} />
            </div>
            <h3 className="rec-title">{rec.title}</h3>
            <p className="rec-action">{rec.action}</p>
            <div className="rec-impact">{rec.impact}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
