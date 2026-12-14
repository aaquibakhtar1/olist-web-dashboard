import { Info } from 'lucide-react';

export default function ChartCard({
  title,
  subtitle,
  sourceFile,
  action,
  children,
  className = '',
}) {
  return (
    <section className={`chart-card ${className}`.trim()}>
      <div className="chart-header">
        <div className="chart-title-wrap">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <h2 className="chart-title">{title}</h2>
            {sourceFile ? (
              <span
                className="source-info-pill"
                title={`Source dataset: public/data/${sourceFile}`}
                aria-label={`Source dataset: ${sourceFile}`}
              >
                <Info size={13} />
              </span>
            ) : null}
          </div>
          {subtitle ? <p className="chart-subtitle">{subtitle}</p> : null}
        </div>
        {action ? <div className="chart-action-wrap">{action}</div> : null}
      </div>
      <div className="chart-body">{children}</div>
    </section>
  );
}
