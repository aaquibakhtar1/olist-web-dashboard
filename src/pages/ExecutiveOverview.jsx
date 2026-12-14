import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpDown,
  Award,
  CalendarRange,
  DollarSign,
  Info,
  PackageCheck,
  Percent,
  Users,
} from 'lucide-react';
import ChartCard from '../components/ChartCard';
import CustomTooltip from '../components/CustomTooltip';
import KeyInsightsStrip from '../components/KeyInsightsStrip';
import KpiCard from '../components/KpiCard';
import { useCurrency } from '../context/useCurrency';
import {
  extractYear,
  formatCategory,
  formatCount,
  formatMonthLabel,
  formatPct,
  shortMiddleId,
  toNum,
} from '../utils/dataLoader';

const YEARS = ['All', '2016', '2017', '2018'];

export default function ExecutiveOverview({ data }) {
  const [selectedYear, setSelectedYear] = useState('All');
  const [freightFilter, setFreightFilter] = useState('all'); // 'all' | 'major'
  const [paySort, setPaySort] = useState({ key: 'orders', dir: 'desc' });
  const { currency, currencyMeta, formatCompact, formatExact, formatAxis } = useCurrency();

  const {
    monthlySeries,
    hasNov2017,
    totalItemRevenue,
    deliveredOrders,
    peakMonth,
    paretoRow,
    freightStats,
    customerStats,
    topCategories,
    sellerCurve,
    freightCategories,
    lateReviewRows,
    lateGapStars,
    paymentRows,
    totalPaymentOrders,
  } = useMemo(() => {
    const monthlyRaw = data.monthlyRevenue || [];
    const runningRaw = data.runningRevenue || [];
    const runningMap = new Map(runningRaw.map((r) => [r.month, toNum(r.running_revenue)]));

    const filteredMonthly =
      selectedYear === 'All'
        ? monthlyRaw
        : monthlyRaw.filter((row) => extractYear(row.month) === selectedYear);

    let ytdRunning = 0;
    const series = filteredMonthly.map((row) => {
      const rev = toNum(row.revenue);
      ytdRunning += rev;
      return {
        month: row.month,
        label: formatMonthLabel(row.month, true),
        fullLabel: formatMonthLabel(row.month, false),
        revenue: rev,
        orders: toNum(row.orders),
        momPct: row.revenue_mom_pct === null || row.revenue_mom_pct === '' ? null : toNum(row.revenue_mom_pct, null),
        runningRevenue:
          selectedYear === 'All' ? runningMap.get(row.month) ?? ytdRunning : ytdRunning,
      };
    });

    const pareto = (data.productPareto && data.productPareto[0]) || {};
    const statusFunnel = data.statusFunnel || [];
    const deliveredRow = statusFunnel.find((r) => r.order_status === 'delivered');
    const totalAllOrders = statusFunnel.reduce((acc, r) => acc + toNum(r.orders), 0);

    const trendRevSum = series.reduce((acc, r) => acc + r.revenue, 0);
    const trendOrdersSum = series.reduce((acc, r) => acc + r.orders, 0);

    const itemRevenue =
      selectedYear === 'All' ? toNum(pareto.total_revenue, trendRevSum) : trendRevSum;

    const delivOrders =
      selectedYear === 'All'
        ? toNum(deliveredRow?.orders, trendOrdersSum)
        : trendOrdersSum;

    let peak = null;
    series.forEach((row) => {
      if (!peak || row.revenue > peak.revenue) peak = row;
    });

    const freightAll = data.freightShareCategory || [];
    const totalFreight = freightAll.reduce((acc, r) => acc + toNum(r.freight), 0);
    const totalItemPrice = freightAll.reduce((acc, r) => acc + toNum(r.item_price), 0);
    const overallFreightPct = totalItemPrice > 0 ? (totalFreight / totalItemPrice) * 100 : 0;

    const nrRows = data.newRepeatCustomers || [];
    const totalCust = nrRows.reduce((acc, r) => acc + toNum(r.unique_customers), 0);
    const repeatCust = toNum(
      nrRows.find((r) => String(r.segment).toLowerCase() === 'repeat')?.unique_customers,
      0
    );
    const repeatPct = totalCust > 0 ? (repeatCust / totalCust) * 100 : 0;

    const shareMap = new Map(
      (data.categoryShare || []).map((r) => [r.category, toNum(r.revenue_share_pct)])
    );
    const topCats = (data.topCategories || []).map((r) => {
      const rev = toNum(r.revenue);
      return {
        category: r.category,
        label: formatCategory(r.category),
        revenue: rev,
        compactLabel: formatCompact(rev),
        sharePct: shareMap.get(r.category) ?? null,
      };
    });

    const sellers = (data.topSellersConcentration || []).map((r, idx) => ({
      rank: idx + 1,
      sellerId: r.seller_id,
      shortSeller: shortMiddleId(r.seller_id, 6, 4),
      revenue: toNum(r.revenue),
      cumulativeRevenue: toNum(r.cumulative_revenue),
      cumulativeSharePct: toNum(r.cumulative_share_pct),
    }));

    const freightPool =
      freightFilter === 'major'
        ? freightAll.filter((r) => toNum(r.item_price) >= 10000)
        : freightAll;

    const topFreight = [...freightPool]
      .sort((a, b) => toNum(b.freight_pct_of_price) - toNum(a.freight_pct_of_price))
      .slice(0, 12)
      .map((r) => {
        const pct = toNum(r.freight_pct_of_price);
        return {
          category: r.category,
          label: formatCategory(r.category),
          freight: toNum(r.freight),
          itemPrice: toNum(r.item_price),
          freightPct: pct,
          pctLabel: `${pct.toFixed(1)}%`,
        };
      });

    const lateRaw = data.lateReviewScore || [];
    const lateFormatted = lateRaw.map((r) => ({
      group: r.delivery_group,
      reviewedOrders: toNum(r.reviewed_orders),
      avgScore: toNum(r.avg_review_score),
      scoreLabel: `${toNum(r.avg_review_score).toFixed(2)}★`,
    }));
    const onTimeScore = lateFormatted.find((r) => r.group === 'On time')?.avgScore ?? 4.29;
    const lateScore = lateFormatted.find((r) => r.group === 'Late')?.avgScore ?? 2.57;

    const payRaw = data.paymentSplit || [];
    const totalPay = payRaw.reduce((acc, r) => acc + toNum(r.orders), 0);
    const payFormatted = payRaw.map((r) => {
      const ord = toNum(r.orders);
      return {
        type: formatCategory(r.main_payment_type),
        rawType: r.main_payment_type,
        orders: ord,
        sharePct: totalPay > 0 ? (ord / totalPay) * 100 : 0,
        avgInstallments: toNum(r.avg_installments),
      };
    });

    return {
      monthlySeries: series,
      hasNov2017: series.some((s) => s.month === '2017-11-01'),
      totalItemRevenue: itemRevenue,
      deliveredOrders: delivOrders,
      peakMonth: peak,
      paretoRow: pareto,
      freightStats: {
        totalFreight,
        totalItemPrice,
        overallFreightPct,
      },
      customerStats: {
        totalCust,
        repeatCust,
        repeatPct,
        totalAllOrders,
        deliveredSharePct: toNum(deliveredRow?.share_pct, null),
      },
      topCategories: topCats,
      sellerCurve: sellers,
      freightCategories: topFreight,
      lateReviewRows: lateFormatted,
      lateGapStars: onTimeScore - lateScore,
      paymentRows: payFormatted,
      totalPaymentOrders: totalPay,
    };
  }, [data, selectedYear, freightFilter, formatCompact]);

  const sortedPayments = useMemo(() => {
    const copy = [...paymentRows];
    copy.sort((a, b) => {
      const valA = a[paySort.key];
      const valB = b[paySort.key];
      if (typeof valA === 'string') {
        return paySort.dir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return paySort.dir === 'asc' ? valA - valB : valB - valA;
    });
    return copy;
  }, [paymentRows, paySort]);

  function togglePaySort(key) {
    setPaySort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  }

  const unreviewed2016 = useMemo(
    () =>
      (data.ordersWithoutReview || []).filter(
        (r) => extractYear(r.order_purchase_timestamp) === '2016'
      ).length,
    [data.ordersWithoutReview]
  );

  const paretoShareNum = toNum(paretoRow.revenue_share_pct, 74.82);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Executive Overview</h2>
          <p className="page-subtitle">
            Marketplace revenue velocity, category and product concentration, seller distribution,
            and shipping economics across delivered orders.
          </p>
        </div>

        <div className="filter-stack">
          <span className="filter-label">Year Filter (Executive Overview)</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {selectedYear === '2018' ? (
              <span className="badge badge-amber">Partial Year: Jan–Aug 2018 only (8 mos)</span>
            ) : selectedYear === '2016' ? (
              <span className="badge badge-amber">Partial Year: Pre-2017 excluded from trends</span>
            ) : null}
            <div className="segmented-control" role="group" aria-label="Year Filter (Executive Overview)">
              {YEARS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  className={`segmented-btn ${selectedYear === yr ? 'active' : ''}`}
                  onClick={() => setSelectedYear(yr)}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {selectedYear === '2016' ? (
        <div className="info-banner" role="status">
          <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>2016 Trend Scope Note:</strong> Monthly trend series start at{' '}
            <strong>January 2017</strong> through <strong>August 2018</strong>. Full-history
            structural metrics (Revenue Concentration, Freight Share, Categories, Sellers, and{' '}
            {formatCount(unreviewed2016)} unreviewed 2016 orders) remain visible below.
          </div>
        </div>
      ) : null}

      {selectedYear === '2018' ? (
        <div className="info-banner" role="status">
          <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Partial-Year Notice (2018):</strong> 2018 includes{' '}
            <strong>Jan–Aug 2018 (8 months)</strong> only; September–October 2018 are excluded due
            to incomplete order capture. Full-history structural KPIs remain scoped to Oct
            2016–Aug 2018.
          </div>
        </div>
      ) : null}

      {/* 3 Key Insights Strip */}
      <KeyInsightsStrip
        title="Executive Overview · 3 Key Insights"
        insights={[
          {
            title: 'Acquisition-Driven Revenue',
            description: `${formatPct(100 - customerStats.repeatPct, { isDecimal: false, decimals: 1 })} of buyers (${formatCount(customerStats.totalCust - customerStats.repeatCust)} of ${formatCount(customerStats.totalCust)}) purchase only once, making repeat retention the largest untapped growth lever.`,
          },
          {
            title: 'Extreme Product Concentration',
            description: `Top 20% of products = ${formatPct(paretoShareNum, { isDecimal: false, decimals: 1 })} of revenue (${formatCompact(paretoRow.top_20pct_revenue)} of ${formatCompact(paretoRow.total_revenue)}), while top 20 sellers hold ${formatPct(sellerCurve[sellerCurve.length - 1]?.cumulativeSharePct, { isDecimal: false, decimals: 1 })}.`,
          },
          {
            title: 'Freight Drag on Margins',
            description: `High-freight categories (e.g. Electronics 29.5%, Office Furniture 25.0%) lose 25–31% of item value to shipping vs ${formatPct(freightStats.overallFreightPct, { isDecimal: false, decimals: 1 })} (${formatCompact(freightStats.totalFreight)}) overall.`,
          },
        ]}
      />

      {/* 6 KPI Cards with aligned baselines */}
      <div className="kpi-grid-6">
        <KpiCard
          label="Total Item Revenue"
          value={selectedYear === '2016' ? formatCompact(0) : formatCompact(totalItemRevenue)}
          subtitle={
            selectedYear === 'All'
              ? `Full history (Oct '16–Aug '18) · Trend: ${formatCompact(monthlySeries.reduce((s, r) => s + r.revenue, 0))}`
              : selectedYear === '2016'
                ? 'Excluded from Jan 2017–Aug 2018 trend'
                : selectedYear === '2018'
                  ? 'Jan–Aug 2018 (8-mo partial year)'
                  : '2017 delivered item sales (12 mos)'
          }
          icon={DollarSign}
          accent="teal"
        />
        <KpiCard
          label="Delivered Orders"
          value={formatCount(deliveredOrders)}
          subtitle={
            selectedYear === 'All'
              ? `Full history (${formatPct(customerStats.deliveredSharePct, { isDecimal: false, decimals: 2 })} of ${formatCount(customerStats.totalAllOrders)})`
              : selectedYear === '2016'
                ? 'Pre-2017 excluded from trend'
                : selectedYear === '2018'
                  ? 'Delivered orders (Jan–Aug 2018)'
                  : 'Delivered orders (Jan–Dec 2017)'
          }
          icon={PackageCheck}
          accent="teal"
        />
        <KpiCard
          label="Peak Revenue Month"
          value={peakMonth ? peakMonth.fullLabel : '—'}
          subtitle={
            peakMonth
              ? `${formatCompact(peakMonth.revenue)} · ${formatCount(peakMonth.orders)} orders (${selectedYear === 'All' ? "Jan '17–Aug '18" : selectedYear})`
              : 'No monthly rows for 2016'
          }
          icon={CalendarRange}
          accent="amber"
        />
        <KpiCard
          label={`Top 20% Products = ${paretoShareNum.toFixed(1)}% of Revenue`}
          value={formatPct(paretoShareNum, { isDecimal: false, decimals: 2 })}
          subtitle={`${formatCompact(paretoRow.top_20pct_revenue)} of ${formatCompact(paretoRow.total_revenue)} (Full history)`}
          icon={Award}
          accent="teal"
        />
        <KpiCard
          label="Overall Freight Share"
          value={formatPct(freightStats.overallFreightPct, { isDecimal: false, decimals: 2 })}
          subtitle={`${formatCompact(freightStats.totalFreight)} freight on ${formatCompact(freightStats.totalItemPrice)} (Full history)`}
          icon={Percent}
          accent="coral"
        />
        <KpiCard
          label="Unique Buyers"
          value={formatCount(customerStats.totalCust)}
          subtitle={`Jan '17–Aug '18 · ${formatCount(customerStats.repeatCust)} repeat (${formatPct(customerStats.repeatPct, { isDecimal: false, decimals: 2 })})`}
          icon={Users}
          accent="teal"
        />
      </div>

      {/* Main Combo Chart: Monthly + Cumulative Running Revenue */}
      <ChartCard
        className="chart-card-full"
        title="Monthly Item Revenue & Cumulative Running Revenue"
        subtitle={
          selectedYear === 'All'
            ? `Jan 2017 – Aug 2018 monthly revenue bars with cumulative running total (${currency})`
            : selectedYear === '2016'
              ? 'No monthly trend rows for 2016 (trend window starts Jan 2017)'
              : `${selectedYear} monthly revenue bars with year-to-date cumulative running total (${currency})`
        }
        sourceFile="01_monthly_revenue.csv + 18_running_revenue.csv"
      >
        {monthlySeries.length === 0 ? (
          <div className="state-screen" style={{ minHeight: 260 }}>
            <p style={{ margin: 0, color: 'var(--cream)' }}>
              No monthly trend rows for {selectedYear}.
            </p>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Select <strong>All</strong>, <strong>2017</strong>, or <strong>2018</strong> to inspect
              the 20-month revenue trajectory.
            </p>
          </div>
        ) : (
          <div style={{ width: '100%', height: 365 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlySeries} margin={{ top: 24, right: 24, left: 12, bottom: 12 }}>
                <CartesianGrid stroke="rgba(235, 229, 218, 0.08)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 12 }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  stroke="#2dd4bf"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => formatAxis(v)}
                  width={84}
                  label={{
                    value: `Monthly Revenue (${currencyMeta.symbol})`,
                    angle: -90,
                    position: 'insideLeft',
                    fill: '#5eead4',
                    fontSize: 11,
                    dx: -4,
                  }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#f59e0b"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => formatAxis(v)}
                  width={86}
                  label={{
                    value: `Cumulative (${currencyMeta.symbol})`,
                    angle: 90,
                    position: 'insideRight',
                    fill: '#fcd34d',
                    fontSize: 11,
                    dx: 6,
                  }}
                />
                <Tooltip
                  content={
                    <CustomTooltip
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel}
                      rowsBuilder={(payload) => {
                        const row = payload?.[0]?.payload;
                        if (!row) return [];
                        const items = [
                          {
                            name: 'Monthly Revenue',
                            value: formatExact(row.revenue),
                            color: '#2dd4bf',
                          },
                          {
                            name: 'Running Revenue',
                            value: formatExact(row.runningRevenue),
                            color: '#f59e0b',
                          },
                          {
                            name: 'Delivered Orders',
                            value: formatCount(row.orders),
                            color: '#b5a58d',
                          },
                        ];
                        if (row.momPct !== null) {
                          items.push({
                            name: 'MoM Change',
                            value: `${row.momPct >= 0 ? '+' : ''}${row.momPct.toFixed(2)}%`,
                            color: row.momPct >= 0 ? '#5eead4' : '#fb923c',
                          });
                        }
                        return items;
                      }}
                    />
                  }
                />
                <Legend
                  verticalAlign="top"
                  height={32}
                  wrapperStyle={{ fontSize: '12px', color: '#c9c1b2' }}
                />
                {hasNov2017 ? (
                  <ReferenceLine
                    x="Nov '17"
                    yAxisId="left"
                    stroke="#f97316"
                    strokeDasharray="4 4"
                    strokeWidth={1.6}
                    label={{
                      value: 'Nov 2017 Peak (Black Friday)',
                      position: 'top',
                      fill: '#fdba74',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  />
                ) : null}
                <Bar
                  yAxisId="left"
                  dataKey="revenue"
                  name={`Monthly Revenue (${currency})`}
                  fill="#2dd4bf"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="runningRevenue"
                  name={`Cumulative Running Revenue (${currency})`}
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: '#f5f1e8', stroke: '#f59e0b', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      {/* Row of 2 Charts: Top Categories + Seller Concentration */}
      <div className="charts-grid-2">
        <ChartCard
          title="Top 10 Categories by Revenue"
          subtitle="Full-dataset delivered item revenue and marketplace share"
          sourceFile="02_top_categories.csv + 03_category_share.csv"
        >
          <div style={{ width: '100%', height: 350 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topCategories}
                layout="vertical"
                margin={{ top: 4, right: 86, left: 10, bottom: 4 }}
              >
                <CartesianGrid stroke="rgba(235, 229, 218, 0.07)" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => formatAxis(v)}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={156}
                  stroke="#8f9e95"
                  tick={{ fill: '#f5f1e8', fontSize: 11.5 }}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <CustomTooltip
                      labelFormatter={(lbl) => lbl}
                      rowsBuilder={(payload) => {
                        const row = payload?.[0]?.payload;
                        if (!row) return [];
                        return [
                          {
                            name: 'Item Revenue',
                            value: formatExact(row.revenue),
                            color: '#2dd4bf',
                          },
                          {
                            name: 'Marketplace Share',
                            value: formatPct(row.sharePct, { isDecimal: false, decimals: 2 }),
                            color: '#b5a58d',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Bar dataKey="revenue" radius={[0, 6, 6, 0]} maxBarSize={22}>
                  {topCategories.map((entry, idx) => (
                    <Cell
                      key={entry.category}
                      fill={idx < 3 ? '#2dd4bf' : '#38bdf8'}
                    />
                  ))}
                  <LabelList
                    dataKey="compactLabel"
                    position="right"
                    fill="#f5f1e8"
                    fontSize={11}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Seller Concentration Curve (Top 20 Sellers)"
          subtitle="Cumulative revenue share across the top 20 marketplace sellers (Full history)"
          sourceFile="15_top_sellers_concentration.csv"
        >
          <div style={{ width: '100%', height: 350 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sellerCurve} margin={{ top: 10, right: 20, left: 6, bottom: 8 }}>
                <defs>
                  <linearGradient id="sellerAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2dd4bf" stopOpacity={0.48} />
                    <stop offset="95%" stopColor="#2dd4bf" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(235, 229, 218, 0.08)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="rank"
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => `#${v}`}
                />
                <YAxis
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => `${Math.round(v)}%`}
                  domain={[0, 28]}
                  ticks={[0, 7, 14, 21, 28]}
                  width={48}
                />
                <Tooltip
                  content={
                    <CustomTooltip
                      labelFormatter={(_, payload) => {
                        const row = payload?.[0]?.payload;
                        return row ? `Seller #${row.rank} (${row.shortSeller})` : '';
                      }}
                      rowsBuilder={(payload) => {
                        const row = payload?.[0]?.payload;
                        if (!row) return [];
                        return [
                          {
                            name: 'Cumulative Share',
                            value: formatPct(row.cumulativeSharePct, { isDecimal: false, decimals: 2 }),
                            color: '#2dd4bf',
                          },
                          {
                            name: 'Cumulative Revenue',
                            value: formatExact(row.cumulativeRevenue),
                            color: '#f59e0b',
                          },
                          {
                            name: 'Seller Revenue',
                            value: formatExact(row.revenue),
                            color: '#b5a58d',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeSharePct"
                  stroke="#2dd4bf"
                  strokeWidth={2.5}
                  fill="url(#sellerAreaGrad)"
                  dot={{ r: 3, fill: '#2dd4bf', strokeWidth: 0 }}
                  activeDot={{ r: 5.5, fill: '#f5f1e8', stroke: '#2dd4bf', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Highest Freight-Share Categories */}
      <ChartCard
        className="chart-card-full"
        title="Highest Freight-Share Categories (% of Item Price)"
        subtitle="Shipping charges tracked separately from product revenue (Full history)"
        sourceFile="17_freight_share_category.csv"
        action={
          <div className="segmented-control" role="group" aria-label="Freight category volume filter">
            <button
              type="button"
              className={`segmented-btn ${freightFilter === 'all' ? 'active pachino' : ''}`}
              onClick={() => setFreightFilter('all')}
            >
              All Categories
            </button>
            <button
              type="button"
              className={`segmented-btn ${freightFilter === 'major' ? 'active pachino' : ''}`}
              onClick={() => setFreightFilter('major')}
            >
              Item Sales ≥ {formatCompact(10000)}
            </button>
          </div>
        }
      >
        <div className="freight-legend" aria-label="Freight threshold legend">
          <span className="freight-legend-item">
            <span className="freight-legend-swatch" style={{ backgroundColor: '#f97316' }} />
            <span>Highlighted: Freight ≥ 25% of item price</span>
          </span>
          <span className="freight-legend-item">
            <span className="freight-legend-swatch" style={{ backgroundColor: '#38bdf8' }} />
            <span>Moderate (&lt; 25% of item price)</span>
          </span>
        </div>

        <div style={{ width: '100%', height: 375 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={freightCategories}
              layout="vertical"
              margin={{ top: 4, right: 62, left: 10, bottom: 4 }}
            >
              <CartesianGrid stroke="rgba(235, 229, 218, 0.07)" horizontal={false} />
              <XAxis
                type="number"
                stroke="#8f9e95"
                tick={{ fill: '#c9c1b2', fontSize: 11 }}
                tickFormatter={(v) => `${v}%`}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={185}
                stroke="#8f9e95"
                tick={{ fill: '#f5f1e8', fontSize: 11.5 }}
                tickLine={false}
              />
              <Tooltip
                content={
                  <CustomTooltip
                    labelFormatter={(lbl) => lbl}
                    rowsBuilder={(payload) => {
                      const row = payload?.[0]?.payload;
                      if (!row) return [];
                      return [
                        {
                          name: 'Freight % of Price',
                          value: formatPct(row.freightPct, { isDecimal: false, decimals: 2 }),
                          color: row.freightPct >= 25 ? '#f97316' : '#38bdf8',
                        },
                        {
                          name: 'Total Freight',
                          value: formatExact(row.freight),
                          color: '#f59e0b',
                        },
                        {
                          name: 'Total Item Sales',
                          value: formatExact(row.itemPrice),
                          color: '#2dd4bf',
                        },
                      ];
                    }}
                  />
                }
              />
              <Bar dataKey="freightPct" radius={[0, 6, 6, 0]} maxBarSize={22}>
                {freightCategories.map((entry) => (
                  <Cell
                    key={entry.category}
                    fill={entry.freightPct >= 25 ? '#f97316' : '#38bdf8'}
                  />
                ))}
                <LabelList
                  dataKey="pctLabel"
                  position="right"
                  fill="#f5f1e8"
                  fontSize={11}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Additional Data-Driven Angles: Delivery Delay vs Review Score & Payment Method Mix */}
      <div className="charts-grid-2">
        <ChartCard
          title="Delivery Delay vs. Review Score"
          subtitle="Customer satisfaction impact of late deliveries (Jan 2017–Aug 2018)"
          sourceFile="10_late_review_score.csv"
          action={
            <span className="badge badge-coral">
              -{lateGapStars.toFixed(2)}★ penalty when late
            </span>
          }
        >
          <div style={{ width: '100%', height: 245 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lateReviewRows} margin={{ top: 24, right: 20, left: 6, bottom: 8 }}>
                <CartesianGrid stroke="rgba(235, 229, 218, 0.08)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="group"
                  stroke="#8f9e95"
                  tick={{ fill: '#f5f1e8', fontSize: 12, fontWeight: 600 }}
                  tickLine={false}
                />
                <YAxis
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  domain={[0, 5]}
                  ticks={[0, 1, 2, 3, 4, 5]}
                  width={36}
                />
                <Tooltip
                  content={
                    <CustomTooltip
                      labelFormatter={(lbl) => `Delivery SLA: ${lbl}`}
                      rowsBuilder={(payload) => {
                        const row = payload?.[0]?.payload;
                        if (!row) return [];
                        return [
                          {
                            name: 'Avg Review Score',
                            value: `${row.avgScore.toFixed(2)} / 5`,
                            color: row.group === 'Late' ? '#f97316' : '#2dd4bf',
                          },
                          {
                            name: 'Reviewed Orders',
                            value: formatCount(row.reviewedOrders),
                            color: '#b5a58d',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Bar dataKey="avgScore" radius={[8, 8, 0, 0]} maxBarSize={74}>
                  {lateReviewRows.map((entry) => (
                    <Cell
                      key={entry.group}
                      fill={entry.group === 'Late' ? '#f97316' : '#2dd4bf'}
                    />
                  ))}
                  <LabelList
                    dataKey="scoreLabel"
                    position="top"
                    fill="#f5f1e8"
                    fontSize={12}
                    fontWeight={600}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.79rem', color: 'var(--text-muted)' }}>
            On-time orders average <strong>4.29 / 5</strong> across{' '}
            {formatCount(lateReviewRows.find((r) => r.group === 'On time')?.reviewedOrders)}{' '}
            reviews, whereas late deliveries drop to <strong>2.57 / 5</strong> across{' '}
            {formatCount(lateReviewRows.find((r) => r.group === 'Late')?.reviewedOrders)} reviews.
          </p>
        </ChartCard>

        <ChartCard
          title="Payment Method Mix & Installments"
          subtitle={`Primary checkout method across ${formatCount(totalPaymentOrders)} orders (Full history)`}
          sourceFile="07_payment_split.csv"
        >
          <div style={{ width: '100%', height: 205 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={paymentRows}
                layout="vertical"
                margin={{ top: 4, right: 64, left: 6, bottom: 4 }}
              >
                <CartesianGrid stroke="rgba(235, 229, 218, 0.07)" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => formatCount(v)}
                />
                <YAxis
                  type="category"
                  dataKey="type"
                  width={120}
                  stroke="#8f9e95"
                  tick={{ fill: '#f5f1e8', fontSize: 11.5 }}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <CustomTooltip
                      labelFormatter={(lbl) => `Payment: ${lbl}`}
                      rowsBuilder={(payload) => {
                        const row = payload?.[0]?.payload;
                        if (!row) return [];
                        return [
                          {
                            name: 'Orders',
                            value: `${formatCount(row.orders)} (${formatPct(row.sharePct, { isDecimal: false, decimals: 2 })})`,
                            color: '#2dd4bf',
                          },
                          {
                            name: 'Avg Max Installments',
                            value: `${row.avgInstallments.toFixed(2)}×`,
                            color: '#f59e0b',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Bar dataKey="orders" radius={[0, 6, 6, 0]} maxBarSize={20}>
                  {paymentRows.map((entry, idx) => (
                    <Cell
                      key={entry.rawType}
                      fill={idx === 0 ? '#2dd4bf' : idx === 1 ? '#f59e0b' : '#38bdf8'}
                    />
                  ))}
                  <LabelList
                    dataKey="orders"
                    position="right"
                    fill="#f5f1e8"
                    fontSize={11}
                    formatter={(v) => formatCount(v)}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="table-wrap" style={{ marginTop: '0.65rem' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" className="sort-th-btn" onClick={() => togglePaySort('type')}>
                      <span>Method</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sort-th-btn" onClick={() => togglePaySort('orders')}>
                      <span>Orders</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button type="button" className="sort-th-btn" onClick={() => togglePaySort('sharePct')}>
                      <span>Share</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => togglePaySort('avgInstallments')}
                    >
                      <span>Avg Installments</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedPayments.map((p) => (
                  <tr key={p.rawType}>
                    <td style={{ fontWeight: 500 }}>{p.type}</td>
                    <td className="num">{formatCount(p.orders)}</td>
                    <td className="num">{formatPct(p.sharePct, { isDecimal: false, decimals: 2 })}</td>
                    <td className="num">{p.avgInstallments.toFixed(2)}×</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
