import { Lightbulb } from 'lucide-react';

export default function KeyInsightsStrip({ title = 'Key Insights', insights, accent = 'emerald' }) {
  if (!insights || insights.length === 0) return null;

  return (
    <section className="insights-strip" aria-label={title}>
      <div className="insights-header">
        <Lightbulb
          size={15}
          style={{ color: accent === 'pachino' ? 'var(--pachino)' : 'var(--emerald)' }}
        />
        <span>{title}</span>
      </div>
      <div className="insights-grid">
        {insights.map((item, idx) => (
          <article key={item.title} className={`insight-card accent-${accent}`}>
            <div className="insight-top">
              <span className="insight-num">0{idx + 1}</span>
              <h3 className="insight-title">{item.title}</h3>
            </div>
            <p className="insight-text">{item.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
