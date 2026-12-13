export default function ChartCard({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`chart-card ${className}`.trim()}>
      <div className="chart-header">
        <div>
          <h2 className="chart-title">{title}</h2>
          {subtitle ? <p className="chart-subtitle">{subtitle}</p> : null}
        </div>
        {action ? <div>{action}</div> : null}
      </div>
      <div className="chart-body">{children}</div>
    </section>
  );
}
