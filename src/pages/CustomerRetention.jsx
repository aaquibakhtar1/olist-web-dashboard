import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowUpDown,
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
import CopyableId from '../components/CopyableId';
import CustomTooltip from '../components/CustomTooltip';
import KeyInsightsStrip from '../components/KeyInsightsStrip';
import KpiCard from '../components/KpiCard';
import { useCurrency } from '../context/useCurrency';
import {
  formatCount,
  formatMonthLabel,
  formatPct,
  formatStateName,
  toNum,
} from '../utils/dataLoader';

const RFM_ORDER = ['Champions', 'Loyal', 'At risk', 'Lost'];
const RFM_META = {
  Champions: {
    displayLabel: 'Champions (Top R/F Tier)',
    shortLabel: 'Champions (Top Tier)',
    recommendedAction: 'VIP early access, loyalty perks & referral rewards',
    color: '#2dd4bf',
  },
  Loyal: {
    displayLabel: 'High-Value / Recent One-Time',
    shortLabel: 'High-Value One-Time',
    recommendedAction: '14-day post-delivery cross-sell voucher',
    color: '#38bdf8',
  },
  'At risk': {
    displayLabel: 'Mid-Recency One-Time (At Risk)',
    shortLabel: 'At Risk (Mid-Recency)',
    recommendedAction: '30–60 day category-matched win-back campaign',
    color: '#f59e0b',
  },
  Lost: {
    displayLabel: 'Low-Recency One-Time (Lost)',
    shortLabel: 'Lost (Low-Recency)',
    recommendedAction: 'Automated reactivation offer or suppress ad spend',
    color: '#94a3b8',
  },
};
const PAGE_SIZE = 10;

export default function CustomerRetention({ data }) {
  const { formatExact, formatAxis } = useCurrency();
  const [rfmMetric, setRfmMetric] = useState('customers'); // 'customers' | 'avgMonetary'
  const [rfmSort, setRfmSort] = useState({ key: 'default', dir: 'desc' });
  const [hoveredCohortCell, setHoveredCohortCell] = useState(null);
  const [scaleExcludeM0, setScaleExcludeM0] = useState(true);

  // Unreviewed orders summary + sorting + optional raw records drawer
  const [reviewSummaryMode, setReviewSummaryMode] = useState('state'); // 'state' | 'month'
  const [reviewSummarySort, setReviewSummarySort] = useState({ key: 'count', dir: 'desc' });
  const [showRawReviews, setShowRawReviews] = useState(false);
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewStateFilter, setReviewStateFilter] = useState('All');
  const [reviewPage, setReviewPage] = useState(1);

  // Multi-Order Clusters (Same-Minute Checkouts)
  const [suspSearch, setSuspSearch] = useState('');
  const [suspMinOrders, setSuspMinOrders] = useState('all'); // 'all' | '3plus'
  const [suspSort, setSuspSort] = useState({ key: 'orders', dir: 'desc' });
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
      const isRepeat = String(r.segment).toLowerCase() === 'repeat';
      return {
        segment: isRepeat ? 'Repeat Buyers (2+ Orders)' : 'One-Time Buyers (1 Order)',
        isRepeat,
        count,
        sharePct: totalCust > 0 ? (count / totalCust) * 100 : 0,
        color: isRepeat ? '#f97316' : '#38bdf8',
      };
    });
    const repRow = nrFormatted.find((r) => r.isRepeat);

    const rfmRaw = data.rfmSegments || [];
    const rfmFormatted = [...rfmRaw]
      .sort((a, b) => {
        const idxA = RFM_ORDER.indexOf(a.segment);
        const idxB = RFM_ORDER.indexOf(b.segment);
        return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
      })
      .map((r) => {
        const count = toNum(r.customers);
        const avgMon = toNum(r.avg_monetary);
        const sharePct = totalCust > 0 ? (count / totalCust) * 100 : 0;
        const meta = RFM_META[r.segment] || {
          displayLabel: r.segment,
          shortLabel: r.segment,
          recommendedAction: 'Targeted lifecycle campaign',
          color: '#94a3b8',
        };
        return {
          rawSegment: r.segment,
          segment: meta.shortLabel,
          displayLabel: meta.displayLabel,
          recommendedAction: meta.recommendedAction,
          customers: count,
          sharePct,
          avgMonetary: avgMon,
          customersLabel: `${formatCount(count)} (${sharePct.toFixed(1)}%)`,
          spendLabel: formatExact(avgMon),
          color: meta.color,
        };
      });
    const champ = rfmFormatted.find((r) => r.rawSegment === 'Champions');
    const lost = rfmFormatted.find((r) => r.rawSegment === 'Lost');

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
      const sharePct = toNum(r.retention_share) * 100;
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
        stateLabel: formatStateName(st),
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

    const suspRaw = data.suspiciousOrders || [];
    let twoOrders = 0;
    let threePlusOrders = 0;
    suspRaw.forEach((r) => {
      const o = toNum(r.orders);
      if (o >= 3) threePlusOrders += 1;
      else twoOrders += 1;
    });

    const suspSearchLower = suspSearch.trim().toLowerCase();
    const suspFiltered = suspRaw.filter((r) => {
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
    });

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
  }, [data, reviewSearch, reviewStateFilter, suspSearch, suspMinOrders, formatExact]);

  const sortedRfmRows = useMemo(() => {
    if (rfmSort.key === 'default') return rfmData;
    const copy = [...rfmData];
    copy.sort((a, b) => {
      const valA = a[rfmSort.key];
      const valB = b[rfmSort.key];
      if (typeof valA === 'string') {
        return rfmSort.dir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return rfmSort.dir === 'asc' ? valA - valB : valB - valA;
    });
    return copy;
  }, [rfmData, rfmSort]);

  const sortedReviewSummary = useMemo(() => {
    const source = reviewSummaryMode === 'state' ? [...reviewStates] : [...reviewMonths];
    source.sort((a, b) => {
      const k =
        reviewSummarySort.key === 'label'
          ? reviewSummaryMode === 'state'
            ? 'stateLabel'
            : 'month'
          : reviewSummarySort.key;
      const valA = a[k];
      const valB = b[k];
      if (typeof valA === 'string') {
        return reviewSummarySort.dir === 'asc'
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      }
      return reviewSummarySort.dir === 'asc' ? valA - valB : valB - valA;
    });
    return source;
  }, [reviewSummaryMode, reviewStates, reviewMonths, reviewSummarySort]);

  const sortedSuspicious = useMemo(() => {
    const copy = [...filteredSuspicious];
    copy.sort((a, b) => {
      if (suspSort.key === 'purchase_minute') {
        const va = String(a.purchase_minute || '');
        const vb = String(b.purchase_minute || '');
        return suspSort.dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return suspSort.dir === 'asc'
        ? toNum(a.orders) - toNum(b.orders)
        : toNum(b.orders) - toNum(a.orders);
    });
    return copy;
  }, [filteredSuspicious, suspSort]);

  const unrevTotalPages = Math.max(1, Math.ceil(filteredUnreviewed.length / PAGE_SIZE));
  const safeRevPage = Math.min(reviewPage, unrevTotalPages);
  const unrevPageRows = filteredUnreviewed.slice(
    (safeRevPage - 1) * PAGE_SIZE,
    safeRevPage * PAGE_SIZE
  );

  const suspTotalPages = Math.max(1, Math.ceil(sortedSuspicious.length / PAGE_SIZE));
  const safeSuspPage = Math.min(suspPage, suspTotalPages);
  const suspPageRows = sortedSuspicious.slice(
    (safeSuspPage - 1) * PAGE_SIZE,
    safeSuspPage * PAGE_SIZE
  );

  function toggleRfmSort(key) {
    setRfmSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  }

  function toggleReviewSummarySort(key) {
    setReviewSummarySort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  }

  function toggleSuspSort(key) {
    setSuspSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  }

  function getCohortCellStyle(cell, monthNum) {
    if (!cell) {
      return {
        backgroundColor: 'rgba(235, 229, 218, 0.03)',
        color: '#6d7b73',
      };
    }
    if (monthNum === 0) {
      return {
        backgroundColor: scaleExcludeM0 ? 'rgba(181, 165, 141, 0.22)' : 'rgba(45, 212, 191, 0.92)',
        color: scaleExcludeM0 ? '#f5f1e8' : '#06120c',
        fontWeight: 600,
      };
    }
    const denom = scaleExcludeM0 ? maxNonZeroRetentionPct : 100;
    const ratio = Math.min(1, Math.max(0.08, cell.retentionPct / denom));
    const alpha = (0.14 + ratio * 0.72).toFixed(2);
    return {
      backgroundColor: `rgba(45, 212, 191, ${alpha})`,
      color: ratio > 0.55 ? '#06120c' : '#f5f1e8',
      fontWeight: ratio > 0.55 ? 600 : 400,
    };
  }

  const oneTimeBuyerRow = newRepeatData.find((r) => !r.isRepeat);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Customer &amp; Retention Analytics</h2>
          <p className="page-subtitle">
            Person-level repeat purchase behavior, recency &amp; spend segmentation, and monthly
            cohort retention across delivered marketplace orders (Jan 2017 – Aug 2018).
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
            description: `Only ${formatCount(repeatCustomers)} repeat buyers exist across the marketplace (${formatPct(repeatRatePct, { isDecimal: false, decimals: 2 })} rate), with Month-1 cohort retention averaging ~${avgM1RetentionPct.toFixed(2)}%.`,
          },
          {
            title: 'High-Value Buyer Upside',
            description: `Top-tier buyers (${formatCount(championsRow?.customers)} in Champions R/F quartile) average ${championsRow ? formatExact(championsRow.avgMonetary) : '—'} vs ${lostRow ? formatExact(lostRow.avgMonetary) : '—'} for Low-Recency buyers, showing strong upside from win-back flows.`,
          },
          {
            title: 'Frequency Skewed to 1 Order',
            description: `Because ${formatPct(100 - repeatRatePct, { isDecimal: false, decimals: 1 })} of buyers ordered once, RFM quartile cutoffs collapse into recency/monetary tiers; retention must convert buyers within 30–60 days.`,
          },
        ]}
      />

      {/* Summary KPIs */}
      <div className="kpi-grid-4">
        <KpiCard
          label="Unique Buyers"
          value={formatCount(totalCustomers)}
          subtitle="Deduplicated buyers · Jan '17–Aug '18"
          icon={Users}
          accent="teal"
        />
        <KpiCard
          label="Repeat Purchase Rate"
          value={formatPct(repeatRatePct, { isDecimal: false, decimals: 2 })}
          subtitle={`${formatCount(repeatCustomers)} repeat vs ${formatCount(totalCustomers - repeatCustomers)} one-time`}
          icon={Repeat}
          accent="amber"
        />
        <KpiCard
          label="Top-Tier (Champions) Avg Spend"
          value={championsRow ? formatExact(championsRow.avgMonetary) : '—'}
          subtitle={
            championsRow
              ? `${formatCount(championsRow.customers)} buyers in top R/F quartile`
              : ''
          }
          icon={Crown}
          accent="teal"
        />
        <KpiCard
          label="Avg Month-1 Cohort Retention"
          value={`${avgM1RetentionPct.toFixed(2)}%`}
          subtitle="Mean M+1 active share across 19 cohorts"
          icon={Activity}
          accent="amber"
        />
      </div>

      {/* Row 1: New vs Repeat (Stacked Bar + Hero) & RFM Segments (Log-Scale Horizontal Bar + Actions) */}
      <div className="charts-grid-asym">
        <ChartCard
          title="New vs Repeat Customers"
          subtitle="Person-level repeat purchase breakdown (Jan 2017–Aug 2018)"
          sourceFile="11_new_repeat_customers.csv"
        >
          <div className="repeat-hero">
            <h3 className="repeat-hero-headline">
              <span>{formatPct(repeatRatePct, { isDecimal: false, decimals: 2 })}</span> Repeat
              Purchase Rate — {formatCount(repeatCustomers)} of {formatCount(totalCustomers)}{' '}
              buyers
            </h3>
            <div
              className="stacked-bar-track"
              role="img"
              aria-label={`${formatPct(oneTimeBuyerRow?.sharePct ?? 97)} one-time buyers vs ${formatPct(repeatRatePct)} repeat buyers`}
            >
              <div
                className="stacked-bar-primary"
                style={{ width: `${oneTimeBuyerRow?.sharePct ?? 97}%` }}
                title={`One-Time Buyers: ${formatCount(oneTimeBuyerRow?.count)} (${formatPct(oneTimeBuyerRow?.sharePct)})`}
              />
              <div
                className="stacked-bar-repeat"
                style={{ width: `${Math.max(repeatRatePct, 1.5)}%` }}
                title={`Repeat Buyers: ${formatCount(repeatCustomers)} (${formatPct(repeatRatePct)})`}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '0.75rem',
                marginTop: '0.55rem',
                fontSize: '0.77rem',
                color: 'var(--text-secondary)',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <span className="freight-legend-swatch" style={{ backgroundColor: '#38bdf8' }} />
                One-Time ({formatPct(oneTimeBuyerRow?.sharePct ?? 97, { isDecimal: false, decimals: 2 })})
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <span className="freight-legend-swatch" style={{ backgroundColor: '#f97316' }} />
                Repeat ({formatPct(repeatRatePct, { isDecimal: false, decimals: 2 })})
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: '0.85rem',
            }}
          >
            {newRepeatData.map((seg) => (
              <div
                key={seg.segment}
                style={{
                  padding: '0.95rem 1rem',
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderTop: `2px solid ${seg.color}`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    marginBottom: '0.35rem',
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--cream-bright)' }}>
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
                    fontSize: '1.45rem',
                    fontWeight: 600,
                    color: 'var(--cream-bright)',
                  }}
                >
                  {formatCount(seg.count)}
                </div>
              </div>
            ))}
          </div>

          <p style={{ margin: '0.85rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Marketplace growth is overwhelmingly driven by first-time acquisition; even lifting
            repeat conversion by 2 percentage points would add nearly 1,900 returning customers
            without extra acquisition spend.
          </p>
        </ChartCard>

        <ChartCard
          title="RFM Recency & Spend Tiers"
          subtitle="Horizontal log scale keeps smaller Champions tier visible alongside one-time cohorts"
          sourceFile="12_rfm_segments.csv"
          action={
            <div className="segmented-control" role="group" aria-label="RFM metric toggle">
              <button
                type="button"
                className={`segmented-btn ${rfmMetric === 'customers' ? 'active' : ''}`}
                onClick={() => setRfmMetric('customers')}
              >
                Customer Count (Log)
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
              traditional &apos;Loyal&apos; cutoffs collapse into recency/monetary tiers (quartile
              ranking splits identical 1-order buyers across buckets).
            </div>
          </div>

          <div style={{ width: '100%', height: 215 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rfmData}
                layout="vertical"
                margin={{ top: 4, right: 112, left: 6, bottom: 4 }}
              >
                <CartesianGrid stroke="rgba(235, 229, 218, 0.08)" horizontal={false} />
                <XAxis
                  type="number"
                  scale={rfmMetric === 'customers' ? 'log' : 'linear'}
                  domain={rfmMetric === 'customers' ? [200, 100000] : [0, 'dataMax + 40']}
                  ticks={rfmMetric === 'customers' ? [200, 1000, 5000, 25000, 50000] : undefined}
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 10.5 }}
                  tickFormatter={(v) =>
                    rfmMetric === 'customers' ? formatCount(v) : formatAxis(v)
                  }
                />
                <YAxis
                  type="category"
                  dataKey="segment"
                  width={158}
                  stroke="#8f9e95"
                  tick={{ fill: '#f5f1e8', fontSize: 11.5 }}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <CustomTooltip
                      labelFormatter={(_, payload) => {
                        const row = payload?.[0]?.payload;
                        return row ? `${row.displayLabel}` : '';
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
                            color: '#f59e0b',
                          },
                          {
                            name: 'Recommended Action',
                            value: row.recommendedAction,
                            color: '#2dd4bf',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Bar dataKey={rfmMetric} radius={[0, 6, 6, 0]} maxBarSize={24}>
                  {rfmData.map((entry) => (
                    <Cell key={entry.rawSegment} fill={entry.color} />
                  ))}
                  <LabelList
                    dataKey={rfmMetric === 'customers' ? 'customersLabel' : 'spendLabel'}
                    position="right"
                    fill="#f5f1e8"
                    fontSize={11}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="table-wrap" style={{ marginTop: '0.85rem' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" className="sort-th-btn" onClick={() => toggleRfmSort('segment')}>
                      <span>Segment</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sort-th-btn" onClick={() => toggleRfmSort('customers')}>
                      <span>Buyers</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sort-th-btn" onClick={() => toggleRfmSort('avgMonetary')}>
                      <span>Avg Spend</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>Recommended Business Action</th>
                </tr>
              </thead>
              <tbody>
                {sortedRfmRows.map((row) => (
                  <tr key={row.rawSegment}>
                    <td style={{ fontWeight: 600, color: 'var(--cream-bright)' }}>{row.segment}</td>
                    <td className="num">{formatCount(row.customers)}</td>
                    <td className="num">{formatExact(row.avgMonetary)}</td>
                    <td style={{ whiteSpace: 'normal', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {row.recommendedAction}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      </div>

      {/* Cohort Retention Heatmap */}
      <ChartCard
        className="chart-card-full"
        title="Monthly Cohort Retention Heatmap"
        subtitle="M1 retention averages ~0.48% (~0.4%), confirming a heavily acquisition-driven, one-time marketplace."
        sourceFile="13_cohort_retention.csv"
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
                <th style={{ textAlign: 'right', paddingRight: '0.6rem', whiteSpace: 'nowrap' }}>
                  Cohort Size (n)
                </th>
                {monthNumbers.map((m) => (
                  <th key={m}>M{m}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohorts.map((cohort, cIdx) => {
                const cohortSize = cohortGrid.get(`${cohort}|0`)?.activeCustomers ?? 0;
                return (
                  <tr key={cohort}>
                    <th className="row-label">{formatMonthLabel(cohort, false)}</th>
                    <td
                      className="tabular-nums"
                      style={{
                        textAlign: 'right',
                        paddingRight: '0.6rem',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--sand)',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatCount(cohortSize)}
                    </td>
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
                );
              })}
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
                  <strong style={{ color: '#5eead4', fontFamily: 'var(--font-mono)' }}>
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

      {/* Data Hygiene & Marketplace Behavior Section */}
      <div className="charts-grid-2">
        <ChartCard
          title="Delivered Orders Without Review (Normal Non-Response)"
          subtitle="646 delivered orders without a submitted review (~0.67% of 96,478 delivered · Oct 2016–Aug 2018)"
          sourceFile="19_orders_without_review.csv"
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
              not a pipeline defect. Summary below aggregates all {formatCount(filteredUnreviewed.length)} records.
            </div>
          </div>

          <div className="table-wrap" style={{ maxHeight: 270, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => toggleReviewSummarySort('label')}
                    >
                      <span>{reviewSummaryMode === 'state' ? 'Customer State' : 'Purchase Month'}</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => toggleReviewSummarySort('count')}
                    >
                      <span>Unreviewed Orders</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => toggleReviewSummarySort('sharePct')}
                    >
                      <span>Share</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedReviewSummary.map((row) => (
                  <tr key={reviewSummaryMode === 'state' ? row.state : row.month}>
                    <td>
                      {reviewSummaryMode === 'state' ? (
                        <span className="badge badge-slate">{row.stateLabel}</span>
                      ) : (
                        <span style={{ fontWeight: 500 }}>{row.label}</span>
                      )}
                    </td>
                    <td className="num">{formatCount(row.count)}</td>
                    <td className="num">{formatPct(row.sharePct, { isDecimal: false, decimals: 1 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
                    placeholder="Search order ID…"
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
                        {s.stateLabel} ({s.count})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Order ID (Click to Copy)</th>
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
                            <td>
                              <CopyableId value={row.order_id} />
                            </td>
                            <td>
                              <span className="badge badge-slate">{formatStateName(row.customer_state)}</span>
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
          sourceFile="20_suspicious_orders.csv"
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
              separate order IDs in the same minute—this is standard cart splitting,{' '}
              <strong>NOT proof of fraud</strong>. Item-level audit of all 748 clusters:{' '}
              <strong>504 (67.4%)</strong> span different sellers,{' '}
              <strong>191 (25.5%)</strong> contain different products from the same seller, and
              only <strong>50 (6.7%)</strong> share identical seller &amp; product (3 lack item rows).
            </div>
          </div>

          <div className="table-controls">
            <input
              type="search"
              className="input-box"
              placeholder="Search buyer ID or timestamp…"
              value={suspSearch}
              onChange={(e) => {
                setSuspSearch(e.target.value);
                setSuspPage(1);
              }}
              aria-label="Search multi-order cluster buyer IDs or timestamps"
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
                  <th>Buyer ID (Click to Copy)</th>
                  <th>
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => toggleSuspSort('purchase_minute')}
                    >
                      <span>Checkout Minute</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => toggleSuspSort('orders')}
                    >
                      <span>Split Orders</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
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
                      <td>
                        <CopyableId value={row.customer_unique_id} />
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
              Showing {suspPageRows.length} of {formatCount(sortedSuspicious.length)} clusters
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
