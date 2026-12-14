import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Crown,
  Info,
  Layers,
  MessageSquareOff,
  Repeat,
  Users,
} from 'lucide-react';
import ChartCard from '../components/ChartCard';
import CustomTooltip from '../components/CustomTooltip';
import KeyInsightsStrip from '../components/KeyInsightsStrip';
import KpiCard from '../components/KpiCard';
import { useCurrency } from '../context/useCurrency';
import {
  formatCount,
  formatMonthLabel,
  formatPct,
  toNum,
} from '../utils/dataLoader';

const RFM_ORDER = ['Champions', 'Loyal', 'At risk', 'Lost'];
const RFM_META = {
  Champions: {
    displayLabel: 'Champions (Top R/F Tier)',
    shortLabel: 'Champions (Top Tier)',
    color: '#4ea87e',
  },
  Loyal: {
    displayLabel: 'High-Value / Recent One-Time',
    shortLabel: 'High-Value One-Time',
    color: '#688274',
  },
  'At risk': {
    displayLabel: 'Mid-Recency One-Time (At Risk)',
    shortLabel: 'At Risk (Mid-Recency)',
    color: '#e0a458',
  },
  Lost: {
    displayLabel: 'Low-Recency One-Time (Lost)',
    shortLabel: 'Lost (Low-Recency)',
    color: '#b5a58d',
  },
};
const PAGE_SIZE = 10;

export default function CustomerRetention({ data }) {
  const { formatExact, formatAxis } = useCurrency();
  const [rfmMetric, setRfmMetric] = useState('customers'); // 'customers' | 'avgMonetary'
  const [hoveredCohortCell, setHoveredCohortCell] = useState(null);
  const [scaleExcludeM0, setScaleExcludeM0] = useState(true);

  // Data Hygiene: Unreviewed orders summary + optional raw records drawer
  const [reviewSummaryMode, setReviewSummaryMode] = useState('state'); // 'state' | 'month'
  const [showRawReviews, setShowRawReviews] = useState(false);
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewStateFilter, setReviewStateFilter] = useState('All');
  const [reviewPage, setReviewPage] = useState(1);

  // Multi-Order Clusters (Same-Minute Checkouts)
  const [suspSearch, setSuspSearch] = useState('');
  const [suspMinOrders, setSuspMinOrders] = useState('all'); // 'all' | '3plus'
  const [suspPage, setSuspPage] = useState(1);

  const {
    newRepeatData,
    totalCustomers,
    repeatCustomers,
    repeatRatePct,
    rfmData,
    championsRow,
    lostRow,
    avgM1RetentionPct,
    cohorts,
    monthNumbers,
    cohortGrid,
    maxNonZeroRetentionPct,
    reviewStates,
    reviewMonths,
    filteredUnreviewed,
    unreviewedShareOfDeliveredPct,
    filteredSuspicious,
    clusterOrderBreakdown,
  } = useMemo(() => {
    const nrRaw = data.newRepeatCustomers || [];
    const totalCust = nrRaw.reduce((acc, r) => acc + toNum(r.unique_customers), 0);
    const nrFormatted = nrRaw.map((r) => {
      const count = toNum(r.unique_customers);
      return {
        segment: r.segment,
        count,
        sharePct: totalCust > 0 ? (count / totalCust) * 100 : 0,
        color: String(r.segment).toLowerCase() === 'repeat' ? '#4ea87e' : '#688274',
      };
    });
    const repRow = nrFormatted.find((r) => String(r.segment).toLowerCase() === 'repeat');

    const rfmRaw = data.rfmSegments || [];
    const rfmFormatted = [...rfmRaw]
      .sort((a, b) => {
        const idxA = RFM_ORDER.indexOf(a.segment);
        const idxB = RFM_ORDER.indexOf(b.segment);
        return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
      })
      .map((r) => {
        const count = toNum(r.customers);
        const meta = RFM_META[r.segment] || {
          displayLabel: r.segment,
          shortLabel: r.segment,
          color: '#b5a58d',
        };
        return {
          rawSegment: r.segment,
          segment: meta.shortLabel,
          displayLabel: meta.displayLabel,
          customers: count,
          sharePct: totalCust > 0 ? (count / totalCust) * 100 : 0,
          avgMonetary: toNum(r.avg_monetary),
          color: meta.color,
        };
      });
    const champ = rfmFormatted.find((r) => r.rawSegment === 'Champions');
    const lost = rfmFormatted.find((r) => r.rawSegment === 'Lost');

    // Cohort retention matrix
    const cohortRaw = data.cohortRetention || [];
    const cohortSet = new Set();
    let maxMonth = 0;
    const grid = new Map();
    let maxNonM0Pct = 0;
    let m1SumPct = 0;
    let m1Count = 0;

    cohortRaw.forEach((r) => {
      const c = r.cohort;
      const m = toNum(r.month_number);
      const active = toNum(r.active_customers);
      const sharePct = toNum(r.retention_share) * 100; // CSV column is 0..1 decimal
      cohortSet.add(c);
      if (m > maxMonth) maxMonth = m;
      grid.set(`${c}|${m}`, {
        cohort: c,
        cohortLabel: formatMonthLabel(c, false),
        monthNumber: m,
        activeCustomers: active,
        retentionPct: sharePct,
      });
      if (m === 1) {
        m1SumPct += sharePct;
        m1Count += 1;
      }
      if (m > 0 && sharePct > maxNonM0Pct) {
        maxNonM0Pct = sharePct;
      }
    });
    const avgM1Retention = m1Count > 0 ? m1SumPct / m1Count : 0;
    const sortedCohorts = Array.from(cohortSet).sort();
    const monthsArr = Array.from({ length: maxMonth + 1 }, (_, i) => i);

    // Unreviewed orders summary & filtering
    const unrevRaw = data.ordersWithoutReview || [];
    const totalUnrev = unrevRaw.length;
    const deliveredTotal = toNum(
      (data.statusFunnel || []).find((r) => r.order_status === 'delivered')?.orders,
      96478
    );
    const unrevDeliveredPct = deliveredTotal > 0 ? (totalUnrev / deliveredTotal) * 100 : 0;

    const stCounts = new Map();
    const moCounts = new Map();
    unrevRaw.forEach((r) => {
      const st = r.customer_state || 'N/A';
      stCounts.set(st, (stCounts.get(st) || 0) + 1);
      const mo = String(r.order_purchase_timestamp || '').slice(0, 7) || 'Unknown';
      moCounts.set(mo, (moCounts.get(mo) || 0) + 1);
    });

    const statesList = Array.from(stCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([st, cnt]) => ({
        state: st,
        count: cnt,
        sharePct: totalUnrev > 0 ? (cnt / totalUnrev) * 100 : 0,
      }));

    const monthsList = Array.from(moCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([mo, cnt]) => ({
        month: mo,
        label: formatMonthLabel(mo, false),
        count: cnt,
        sharePct: totalUnrev > 0 ? (cnt / totalUnrev) * 100 : 0,
      }));

    const revSearchLower = reviewSearch.trim().toLowerCase();
    const unrevFiltered = unrevRaw.filter((r) => {
      if (reviewStateFilter !== 'All' && r.customer_state !== reviewStateFilter) return false;
      if (revSearchLower && !String(r.order_id || '').toLowerCase().includes(revSearchLower)) {
        return false;
      }
      return true;
    });

    // Multi-order same-minute checkout clusters
    const suspRaw = data.suspiciousOrders || [];
    let twoOrders = 0;
    let threePlusOrders = 0;
    suspRaw.forEach((r) => {
      const o = toNum(r.orders);
      if (o >= 3) threePlusOrders += 1;
      else twoOrders += 1;
    });

    const suspSearchLower = suspSearch.trim().toLowerCase();
    const suspFiltered = suspRaw
      .filter((r) => {
        const ordersCount = toNum(r.orders);
        if (suspMinOrders === '3plus' && ordersCount < 3) return false;
        if (
          suspSearchLower &&
          !String(r.customer_unique_id || '').toLowerCase().includes(suspSearchLower) &&
          !String(r.purchase_minute || '').toLowerCase().includes(suspSearchLower)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => toNum(b.orders) - toNum(a.orders));

    return {
      newRepeatData: nrFormatted,
      totalCustomers: totalCust,
      repeatCustomers: repRow?.count ?? 0,
      repeatRatePct: repRow?.sharePct ?? 0,
      rfmData: rfmFormatted,
      championsRow: champ,
      lostRow: lost,
      avgM1RetentionPct: avgM1Retention,
      cohorts: sortedCohorts,
      monthNumbers: monthsArr,
      cohortGrid: grid,
      maxNonZeroRetentionPct: maxNonM0Pct || 1,
      reviewStates: statesList,
      reviewMonths: monthsList,
      filteredUnreviewed: unrevFiltered,
      unreviewedShareOfDeliveredPct: unrevDeliveredPct,
      filteredSuspicious: suspFiltered,
      clusterOrderBreakdown: {
        total: suspRaw.length,
        twoOrders,
        threePlusOrders,
      },
    };
  }, [data, reviewSearch, reviewStateFilter, suspSearch, suspMinOrders]);

  const unrevTotalPages = Math.max(1, Math.ceil(filteredUnreviewed.length / PAGE_SIZE));
  const safeRevPage = Math.min(reviewPage, unrevTotalPages);
  const unrevPageRows = filteredUnreviewed.slice(
    (safeRevPage - 1) * PAGE_SIZE,
    safeRevPage * PAGE_SIZE
  );

  const suspTotalPages = Math.max(1, Math.ceil(filteredSuspicious.length / PAGE_SIZE));
  const safeSuspPage = Math.min(suspPage, suspTotalPages);
  const suspPageRows = filteredSuspicious.slice(
    (safeSuspPage - 1) * PAGE_SIZE,
    safeSuspPage * PAGE_SIZE
  );

  function getCohortCellStyle(cell, monthNum) {
    if (!cell) {
      return {
        backgroundColor: 'rgba(235, 229, 218, 0.03)',
        color: '#6d7b73',
      };
    }
    if (monthNum === 0) {
      return {
        backgroundColor: scaleExcludeM0 ? 'rgba(181, 165, 141, 0.22)' : 'rgba(78, 168, 126, 0.92)',
        color: scaleExcludeM0 ? '#f5f1e8' : '#06120c',
        fontWeight: 600,
      };
    }
    const denom = scaleExcludeM0 ? maxNonZeroRetentionPct : 100;
    const ratio = Math.min(1, Math.max(0.08, cell.retentionPct / denom));
    const alpha = (0.14 + ratio * 0.72).toFixed(2);
    return {
      backgroundColor: `rgba(78, 168, 126, ${alpha})`,
      color: ratio > 0.55 ? '#06120c' : '#f5f1e8',
      fontWeight: ratio > 0.55 ? 600 : 400,
    };
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Customer &amp; Retention Analytics</h2>
          <p className="page-subtitle">
            Person-level repeat purchase behavior (<code>customer_unique_id</code>), RFM
            segmentation, and monthly cohort retention across pre-aggregated{' '}
            <strong>Jan 2017 – Aug 2018</strong> SQL exports.
          </p>
        </div>
        <span className="badge badge-slate">Scope: Jan 2017 – Aug 2018 (All-Time Pre-Aggregated)</span>
      </div>

      {/* 3 Key Insights Strip */}
      <KeyInsightsStrip
        title="Customer & Retention · 3 Key Insights"
        insights={[
          {
            title: 'Thin Repeat & M1 Retention',
            description: `Only ${formatCount(repeatCustomers)} repeat customers exist across the marketplace (${formatPct(repeatRatePct, { isDecimal: false, decimals: 2 })} rate), with Month-1 cohort retention averaging ~${avgM1RetentionPct.toFixed(2)}%.`,
          },
          {
            title: 'High-Value Buyer Upside',
            description: `Top-tier buyers (${formatCount(championsRow?.customers)} in Champions R/F quartile) average ${championsRow ? formatExact(championsRow.avgMonetary) : '—'} vs ${lostRow ? formatExact(lostRow.avgMonetary) : '—'} for Low-Recency buyers, showing strong upside from win-back flows.`,
          },
          {
            title: 'Frequency Skewed to F = 1',
            description: `Because ${formatPct(100 - repeatRatePct, { isDecimal: false, decimals: 1 })} of buyers ordered once, RFM quartile cutoffs collapse into recency/monetary tiers; retention must convert buyers within 30–60 days.`,
          },
        ]}
      />

      {/* Summary KPIs (Clean, Non-Alarmist) */}
      <div className="kpi-grid-4">
        <KpiCard
          label="Unique Customers"
          value={formatCount(totalCustomers)}
          subtitle="Distinct customer_unique_id · Jan '17–Aug '18"
          icon={Users}
          accent="emerald"
        />
        <KpiCard
          label="Repeat Customer Rate"
          value={formatPct(repeatRatePct, { isDecimal: false, decimals: 2 })}
          subtitle={`${formatCount(repeatCustomers)} repeat vs ${formatCount(totalCustomers - repeatCustomers)} one-time · Jan '17–Aug '18`}
          icon={Repeat}
          accent="amber"
        />
        <KpiCard
          label="Top-Tier (Champions) Avg Spend"
          value={championsRow ? formatExact(championsRow.avgMonetary) : '—'}
          subtitle={
            championsRow
              ? `${formatCount(championsRow.customers)} buyers in top R/F quartile · Jan '17–Aug '18`
              : ''
          }
          icon={Crown}
          accent="emerald"
        />
        <KpiCard
          label="Avg Month-1 Cohort Retention"
          value={`${avgM1RetentionPct.toFixed(2)}%`}
          subtitle="Mean M+1 active share across 19 cohorts · Jan '17–Jul '18"
          icon={Activity}
          accent="amber"
        />
      </div>

      {/* Row 1: New vs Repeat + RFM Segments */}
      <div className="charts-grid-asym">
        <ChartCard
          title="New vs Repeat Customers"
          subtitle="Customer loyalty split from 11_new_repeat_customers.csv (Jan 2017–Aug 2018)"
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              alignItems: 'center',
              gap: '1rem',
              minHeight: 290,
            }}
          >
            <div style={{ width: '100%', height: 270 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={newRepeatData}
                    dataKey="count"
                    nameKey="segment"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={98}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {newRepeatData.map((entry) => (
                      <Cell key={entry.segment} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={
                      <CustomTooltip
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.segment}
                        rowsBuilder={(payload) => {
                          const row = payload?.[0]?.payload;
                          if (!row) return [];
                          return [
                            {
                              name: 'Unique Customers',
                              value: formatCount(row.count),
                              color: row.color,
                            },
                            {
                              name: 'Customer Share',
                              value: formatPct(row.sharePct, { isDecimal: false, decimals: 2 }),
                              color: '#b5a58d',
                            },
                          ];
                        }}
                      />
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {newRepeatData.map((seg) => (
                <div
                  key={seg.segment}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 12,
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '0.3rem',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        fontWeight: 600,
                        color: 'var(--cream-bright)',
                      }}
                    >
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          backgroundColor: seg.color,
                        }}
                      />
                      {seg.segment}
                    </span>
                    <span className="badge badge-neutral">
                      {formatPct(seg.sharePct, { isDecimal: false, decimals: 2 })}
                    </span>
                  </div>
                  <div
                    className="tabular-nums"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '1.3rem',
                      fontWeight: 600,
                      color: 'var(--cream-bright)',
                    }}
                  >
                    {formatCount(seg.count)}
                  </div>
                </div>
              ))}
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                97.00% of Olist buyers placed a single order during the observed window, underscoring
                low organic marketplace repeat frequency.
              </p>
            </div>
          </div>
        </ChartCard>

        <ChartCard
          title="RFM Recency & Spend Tiers"
          subtitle="Relabeled from 12_rfm_segments.csv to reflect F = 1 quartile collapse (Jan 2017–Aug 2018)"
          action={
            <div className="segmented-control" role="group" aria-label="RFM metric toggle">
              <button
                type="button"
                className={`segmented-btn ${rfmMetric === 'customers' ? 'active' : ''}`}
                onClick={() => setRfmMetric('customers')}
              >
                Customer Count
              </button>
              <button
                type="button"
                className={`segmented-btn ${rfmMetric === 'avgMonetary' ? 'active' : ''}`}
                onClick={() => setRfmMetric('avgMonetary')}
              >
                Avg Spend
              </button>
            </div>
          }
        >
          <div className="callout-box callout-amber">
            <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>RFM Caveat:</strong> Because 97% of Olist buyers have Frequency = 1,
              traditional &apos;Loyal&apos; cutoffs collapse into recency/monetary tiers (SQL{' '}
              <code>NTILE(4) OVER (ORDER BY frequency)</code> splits identical F = 1 buyers across
              quartiles, placing 45,773 buyers into the raw &quot;Loyal&quot; bucket).
            </div>
          </div>

          <div style={{ width: '100%', height: 255 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rfmData} margin={{ top: 8, right: 16, left: 6, bottom: 8 }}>
                <CartesianGrid stroke="rgba(235, 229, 218, 0.08)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="segment"
                  stroke="#8f9e95"
                  tick={{ fill: '#f5f1e8', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) =>
                    rfmMetric === 'customers' ? formatCount(v) : formatAxis(v)
                  }
                  width={68}
                />
                <Tooltip
                  content={
                    <CustomTooltip
                      labelFormatter={(_, payload) => {
                        const row = payload?.[0]?.payload;
                        return row ? `${row.displayLabel} (CSV: "${row.rawSegment}")` : '';
                      }}
                      rowsBuilder={(payload) => {
                        const row = payload?.[0]?.payload;
                        if (!row) return [];
                        return [
                          {
                            name: 'Customers',
                            value: `${formatCount(row.customers)} (${formatPct(row.sharePct, { isDecimal: false, decimals: 2 })})`,
                            color: row.color,
                          },
                          {
                            name: 'Avg Spend',
                            value: formatExact(row.avgMonetary),
                            color: '#e0a458',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Bar
                  dataKey={rfmMetric}
                  radius={[7, 7, 0, 0]}
                  maxBarSize={56}
                >
                  {rfmData.map((entry) => (
                    <Cell key={entry.rawSegment} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Cohort Retention Heatmap */}
      <ChartCard
        className="chart-card-full"
        title="Monthly Cohort Retention Heatmap"
        subtitle="Percentage of cohort customers active in Month 0 through Month 19 (13_cohort_retention.csv · Jan 2017–Aug 2018)"
        action={
          <div className="segmented-control" role="group" aria-label="Heatmap color scaling">
            <button
              type="button"
              className={`segmented-btn ${scaleExcludeM0 ? 'active' : ''}`}
              onClick={() => setScaleExcludeM0(true)}
            >
              Highlight M1–M19
            </button>
            <button
              type="button"
              className={`segmented-btn ${!scaleExcludeM0 ? 'active' : ''}`}
              onClick={() => setScaleExcludeM0(false)}
            >
              Include M0 (100%)
            </button>
          </div>
        }
      >
        <div className="heatmap-scroll">
          <table className="heatmap-table" aria-label="Cohort retention matrix">
            <thead>
              <tr>
                <th className="row-label">Cohort</th>
                {monthNumbers.map((m) => (
                  <th key={m}>M{m}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohorts.map((cohort, cIdx) => (
                <tr key={cohort}>
                  <th className="row-label">{formatMonthLabel(cohort, false)}</th>
                  {monthNumbers.map((m) => {
                    const maxPossibleMonth = cohorts.length - 1 - cIdx;
                    const isWithinWindow = m <= maxPossibleMonth;
                    if (!isWithinWindow) {
                      return <td key={`${cohort}-${m}`} className="heatmap-cell-empty" aria-hidden="true" />;
                    }

                    const cell = cohortGrid.get(`${cohort}|${m}`);
                    const style = getCohortCellStyle(cell, m);
                    const displayText = !cell
                      ? '0%'
                      : m === 0
                        ? '100%'
                        : `${cell.retentionPct.toFixed(2)}%`;

                    return (
                      <td
                        key={`${cohort}-${m}`}
                        className="heatmap-cell"
                        style={style}
                        onMouseEnter={() => {
                          setHoveredCohortCell(
                            cell || {
                              cohort,
                              cohortLabel: formatMonthLabel(cohort, false),
                              monthNumber: m,
                              activeCustomers: 0,
                              retentionPct: 0,
                            }
                          );
                        }}
                        onClick={() => {
                          setHoveredCohortCell(
                            cell || {
                              cohort,
                              cohortLabel: formatMonthLabel(cohort, false),
                              monthNumber: m,
                              activeCustomers: 0,
                              retentionPct: 0,
                            }
                          );
                        }}
                        title={`${formatMonthLabel(cohort, false)} · M${m}: ${
                          cell
                            ? `${cell.retentionPct.toFixed(2)}% (${formatCount(cell.activeCustomers)} active)`
                            : '0.00% (0 active)'
                        }`}
                      >
                        {displayText}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="heatmap-inspector" aria-live="polite">
          {hoveredCohortCell ? (
            <>
              <div>
                <strong style={{ color: 'var(--cream-bright)' }}>
                  Cohort {hoveredCohortCell.cohortLabel}
                </strong>{' '}
                · Month Offset <code>M{hoveredCohortCell.monthNumber}</code>
              </div>
              <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
                <span>
                  Retention:{' '}
                  <strong style={{ color: '#7ee0b0', fontFamily: 'var(--font-mono)' }}>
                    {hoveredCohortCell.retentionPct.toFixed(2)}%
                  </strong>
                </span>
                <span>
                  Active Customers:{' '}
                  <strong style={{ color: 'var(--cream-bright)', fontFamily: 'var(--font-mono)' }}>
                    {formatCount(hoveredCohortCell.activeCustomers)}
                  </strong>
                </span>
              </div>
            </>
          ) : (
            <span>
              Hover or tap any cohort cell above to inspect exact retention % and active customer
              count.
            </span>
          )}
        </div>
      </ChartCard>

      {/* Data Hygiene & Marketplace Behavior Section (Neutral Slate/Amber) */}
      <div className="charts-grid-2">
        <ChartCard
          title="Delivered Orders Without Review (Normal Non-Response)"
          subtitle="646 delivered orders without a submitted review (~0.67% of 96,478 delivered · Oct 2016–Aug 2018)"
          action={
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span className="badge badge-slate">
                <MessageSquareOff size={13} /> {formatPct(unreviewedShareOfDeliveredPct, { isDecimal: false, decimals: 2 })} non-response
              </span>
              <div className="segmented-control" role="group" aria-label="Review summary grouping">
                <button
                  type="button"
                  className={`segmented-btn ${reviewSummaryMode === 'state' ? 'active' : ''}`}
                  onClick={() => setReviewSummaryMode('state')}
                >
                  By State
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${reviewSummaryMode === 'month' ? 'active' : ''}`}
                  onClick={() => setReviewSummaryMode('month')}
                >
                  By Month
                </button>
              </div>
            </div>
          }
        >
          <div className="callout-box callout-slate">
            <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              Missing reviews reflect normal customer non-response (~99.33% review completion),
              not a pipeline defect. Summary below aggregates all {formatCount(filteredUnreviewed.length)} records
              from <code>19_orders_without_review.csv</code>.
            </div>
          </div>

          <div className="table-wrap" style={{ maxHeight: 270, overflowY: 'auto' }}>
            {reviewSummaryMode === 'state' ? (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Customer State</th>
                    <th className="num">Unreviewed Orders</th>
                    <th className="num">Share of Unreviewed</th>
                  </tr>
                </thead>
                <tbody>
                  {reviewStates.map((s) => (
                    <tr key={s.state}>
                      <td>
                        <span className="badge badge-slate">{s.state}</span>
                      </td>
                      <td className="num">{formatCount(s.count)}</td>
                      <td className="num">{formatPct(s.sharePct, { isDecimal: false, decimals: 1 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Purchase Month</th>
                    <th className="num">Unreviewed Orders</th>
                    <th className="num">Share of Unreviewed</th>
                  </tr>
                </thead>
                <tbody>
                  {reviewMonths.map((m) => (
                    <tr key={m.month}>
                      <td style={{ fontWeight: 500 }}>{m.label}</td>
                      <td className="num">{formatCount(m.count)}</td>
                      <td className="num">{formatPct(m.sharePct, { isDecimal: false, decimals: 1 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div style={{ marginTop: '0.85rem' }}>
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setShowRawReviews((prev) => !prev)}
              aria-expanded={showRawReviews}
            >
              <span>Inspect Sample Records ({formatCount(data.ordersWithoutReview?.length || 0)} rows)</span>
              {showRawReviews ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {showRawReviews ? (
              <div style={{ marginTop: '0.75rem' }}>
                <div className="table-controls">
                  <input
                    type="search"
                    className="input-box"
                    placeholder="Search order_id…"
                    value={reviewSearch}
                    onChange={(e) => {
                      setReviewSearch(e.target.value);
                      setReviewPage(1);
                    }}
                    aria-label="Search unreviewed order IDs"
                    style={{ flex: '1 1 180px' }}
                  />
                  <select
                    className="input-box"
                    value={reviewStateFilter}
                    onChange={(e) => {
                      setReviewStateFilter(e.target.value);
                      setReviewPage(1);
                    }}
                    aria-label="Filter unreviewed orders by state"
                  >
                    <option value="All">All States ({data.ordersWithoutReview?.length || 0})</option>
                    {reviewStates.map((s) => (
                      <option key={s.state} value={s.state}>
                        {s.state} ({s.count})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Order ID</th>
                        <th>State</th>
                        <th>Purchase Timestamp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unrevPageRows.length === 0 ? (
                        <tr>
                          <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                            No matching records.
                          </td>
                        </tr>
                      ) : (
                        unrevPageRows.map((row) => (
                          <tr key={row.order_id}>
                            <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                              {row.order_id}
                            </td>
                            <td>
                              <span className="badge badge-slate">{row.customer_state}</span>
                            </td>
                            <td
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.78rem',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {row.order_purchase_timestamp}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="pagination">
                  <span>
                    Showing {unrevPageRows.length} of {formatCount(filteredUnreviewed.length)} matches
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="page-btn"
                      disabled={safeRevPage <= 1}
                      onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                    >
                      Prev
                    </button>
                    <span className="tabular-nums">
                      {safeRevPage} / {unrevTotalPages}
                    </span>
                    <button
                      type="button"
                      className="page-btn"
                      disabled={safeRevPage >= unrevTotalPages}
                      onClick={() => setReviewPage((p) => Math.min(unrevTotalPages, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </ChartCard>

        <ChartCard
          title="Multi-Order Clusters (Same-Minute Checkouts)"
          subtitle={`${formatCount(clusterOrderBreakdown.total)} customer-minute groups with 2–3 orders (${formatCount(clusterOrderBreakdown.twoOrders)} two-order · ${formatCount(clusterOrderBreakdown.threePlusOrders)} three-order)`}
          action={
            <span className="badge badge-amber">
              <Layers size={13} /> 67.4% multi-seller
            </span>
          }
        >
          <div className="callout-box callout-amber">
            <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Marketplace Cart-Splitting Behavior:</strong> In Olist&apos;s architecture, a
              single customer checking out items from multiple sellers automatically generates
              separate <code>order_id</code>s in the same minute—this is standard cart splitting,{' '}
              <strong>NOT proof of fraud</strong>. Item-level audit of all 748 clusters:{' '}
              <strong>504 (67.4%)</strong> span different <code>seller_id</code>s,{' '}
              <strong>191 (25.5%)</strong> contain different <code>product_id</code>s from the same
              seller, and only <strong>50 (6.7%)</strong> share identical seller &amp; product (3
              lack item rows).
            </div>
          </div>

          <div className="table-controls">
            <input
              type="search"
              className="input-box"
              placeholder="Search customer ID or timestamp…"
              value={suspSearch}
              onChange={(e) => {
                setSuspSearch(e.target.value);
                setSuspPage(1);
              }}
              aria-label="Search multi-order cluster customer IDs or timestamps"
              style={{ flex: '1 1 180px' }}
            />
            <div className="segmented-control" role="group" aria-label="Cluster size filter">
              <button
                type="button"
                className={`segmented-btn ${suspMinOrders === 'all' ? 'active' : ''}`}
                onClick={() => {
                  setSuspMinOrders('all');
                  setSuspPage(1);
                }}
              >
                All ({clusterOrderBreakdown.total})
              </button>
              <button
                type="button"
                className={`segmented-btn ${suspMinOrders === '3plus' ? 'active' : ''}`}
                onClick={() => {
                  setSuspMinOrders('3plus');
                  setSuspPage(1);
                }}
              >
                3 Orders/Min ({clusterOrderBreakdown.threePlusOrders})
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer Unique ID</th>
                  <th>Checkout Minute</th>
                  <th className="num">Split Orders</th>
                </tr>
              </thead>
              <tbody>
                {suspPageRows.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      No matching multi-order clusters.
                    </td>
                  </tr>
                ) : (
                  suspPageRows.map((row, idx) => (
                    <tr key={`${row.customer_unique_id}-${row.purchase_minute}-${idx}`}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                        {row.customer_unique_id}
                      </td>
                      <td
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.78rem',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {row.purchase_minute}
                      </td>
                      <td className="num">
                        <span className={`badge ${toNum(row.orders) >= 3 ? 'badge-amber' : 'badge-slate'}`}>
                          {toNum(row.orders)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <span>
              Showing {suspPageRows.length} of {formatCount(filteredSuspicious.length)} clusters
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                className="page-btn"
                disabled={safeSuspPage <= 1}
                onClick={() => setSuspPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <span className="tabular-nums">
                {safeSuspPage} / {suspTotalPages}
              </span>
              <button
                type="button"
                className="page-btn"
                disabled={safeSuspPage >= suspTotalPages}
                onClick={() => setSuspPage((p) => Math.min(suspTotalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
