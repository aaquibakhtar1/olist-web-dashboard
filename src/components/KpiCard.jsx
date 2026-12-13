export default function KpiCard({
  label,
  value,
  subtitle,
  icon: Icon,
  accent = 'emerald',
}) {
  return (
    <article className={`kpi-card accent-${accent}`}>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {Icon ? (
          <span className="kpi-icon" aria-hidden="true">
            <Icon size={16} />
          </span>
        ) : null}
      </div>
      <div className="kpi-value">{value}</div>
      {subtitle ? <div className="kpi-sub">{subtitle}</div> : null}
    </article>
  );
}
