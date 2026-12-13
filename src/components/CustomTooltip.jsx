export default function CustomTooltip({ active, payload, label, labelFormatter, rowsBuilder }) {
  if (!active || !payload || payload.length === 0) return null;

  const formattedLabel = labelFormatter ? labelFormatter(label, payload) : label;
  const rows = rowsBuilder
    ? rowsBuilder(payload)
    : payload.map((entry) => ({
        name: entry.name,
        value: entry.value,
        color: entry.color || entry.fill || '#4ea87e',
      }));

  return (
    <div className="custom-tooltip">
      {formattedLabel ? <div className="custom-tooltip-title">{formattedLabel}</div> : null}
      {rows.map((row, idx) => (
        <div key={`${row.name}-${idx}`} className="custom-tooltip-row">
          <span className="custom-tooltip-label">
            <span className="custom-tooltip-dot" style={{ backgroundColor: row.color }} />
            <span>{row.name}</span>
          </span>
          <span className="custom-tooltip-val">{row.value}</span>
        </div>
      ))}
    </div>
  );
}
