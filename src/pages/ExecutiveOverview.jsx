import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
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
  shortId,
  toNum,
} from '../utils/dataLoader';

const YEARS = ['All', '2016', '2017', '2018'];

export default function ExecutiveOverview({ data }) {
  const [selectedYear, setSelectedYear] = useState('All');
  const [freightFilter, setFreightFilter] = useState('all'); // 'all' | 'major'
  const { currency, formatCompact, formatExact, formatAxis } = useCurrency();

  const {
    monthlySeries,
    totalItemRevenue,
    deliveredOrders,
    peakMonth,
    paretoRow,
    freightStats,
    customerStats,
    topCategories,
    sellerCurve,
    freightCategories,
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

    // Freight overall from 17_freight_share_category.csv
    const freightAll = data.freightShareCategory || [];
    const totalFreight = freightAll.reduce((acc, r) => acc + toNum(r.freight), 0);
    const totalItemPrice = freightAll.reduce((acc, r) => acc + toNum(r.item_price), 0);
    const overallFreightPct = totalItemPrice > 0 ? (totalFreight / totalItemPrice) * 100 : 0;

    // Customers from 11_new_repeat_customers.csv
    const nrRows = data.newRepeatCustomers || [];
    const totalCust = nrRows.reduce((acc, r) => acc + toNum(r.unique_customers), 0);
    const repeatCust = toNum(
      nrRows.find((r) => String(r.segment).toLowerCase() === 'repeat')?.unique_customers,
      0
    );
    const repeatPct = totalCust > 0 ? (repeatCust / totalCust) * 100 : 0;

    // Top categories enriched with share % from 03_category_share.csv
    const shareMap = new Map(
      (data.categoryShare || []).map((r) => [r.category, toNum(r.revenue_share_pct)])
    );
    const topCats = (data.topCategories || []).map((r) => ({
      category: r.category,
      label: formatCategory(r.category),
      revenue: toNum(r.revenue),
      sharePct: shareMap.get(r.category) ?? null,
    }));

    // Seller concentration curve
    const sellers = (data.topSellersConcentration || []).map((r, idx) => ({
      rank: idx + 1,
      sellerId: r.seller_id,
      shortSeller: shortId(r.seller_id, 7),
      revenue: toNum(r.revenue),
      cumulativeRevenue: toNum(r.cumulative_revenue),
      cumulativeSharePct: toNum(r.cumulative_share_pct),
    }));

    // Freight share categories
    const freightPool =
      freightFilter === 'major'
        ? freightAll.filter((r) => toNum(r.item_price) >= 10000)
        : freightAll;

    const topFreight = [...freightPool]
      .sort((a, b) => toNum(b.freight_pct_of_price) - toNum(a.freight_pct_of_price))
      .slice(0, 12)
      .map((r) => ({
        category: r.category,
        label: formatCategory(r.category),
        freight: toNum(r.freight),
        itemPrice: toNum(r.item_price),
        freightPct: toNum(r.freight_pct_of_price),
      }));

    return {
      monthlySeries: series,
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
    };
  }, [data, selectedYear, freightFilter]);

  const unreviewed2016 = useMemo(
    () =>
      (data.ordersWithoutReview || []).filter(
        (r) => extractYear(r.order_purchase_timestamp) === '2016'
      ).length,
    [data.ordersWithoutReview]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Executive Overview</h2>
          <p className="page-subtitle">
            Marketplace revenue velocity, category concentration, seller Pareto dynamics, and freight
            economics across delivered Olist orders.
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
            <strong>2016 Trend Scope Note:</strong> Per the SQL &amp; Power BI model specification,
            monthly trend exports (<code>01_monthly_revenue.csv</code> &amp;{' '}
            <code>18_running_revenue.csv</code>) start at <strong>January 2017</strong> through{' '}
            <strong>August 2018</strong>. Structural full-history metrics (Pareto, Freight Share,
            Categories, Sellers, and {formatCount(unreviewed2016)} unreviewed 2016 orders in Data
            Quality) remain visible below.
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
            title: 'Extreme SKU Concentration',
            description: `Top 20% of products generate ${formatPct(paretoRow.revenue_share_pct, { isDecimal: false, decimals: 1 })} (${formatCompact(paretoRow.top_20pct_revenue)}) of total item revenue (${formatCompact(paretoRow.total_revenue)}), while top 20 sellers hold ${formatPct(sellerCurve[sellerCurve.length - 1]?.cumulativeSharePct, { isDecimal: false, decimals: 1 })}.`,
          },
          {
            title: 'Freight Drag on Margins',
            description: `High-freight categories (e.g. electronics 29.5%, office furniture 25.0%) lose 25–31% of item value to shipping vs ${formatPct(freightStats.overallFreightPct, { isDecimal: false, decimals: 1 })} (${formatCompact(freightStats.totalFreight)}) overall, hurting low-ticket conversion.`,
          },
        ]}
      />

      {selectedYear === '2018' ? (
        <div className="info-banner" role="status">
          <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Partial-Year Notice (2018):</strong> 2018 includes{' '}
            <strong>Jan–Aug 2018 (8 months)</strong> only; September–October 2018 are excluded due
            to incomplete order capture. Full-history structural KPIs (Pareto, Freight Share) remain
            scoped to Oct 2016–Aug 2018.
          </div>
        </div>
      ) : null}

      {/* 6 KPI Cards */}
      <div className="kpi-grid-6">
        <KpiCard
          label="Total Item Revenue"
          value={selectedYear === '2016' ? formatCompact(0) : formatCompact(totalItemRevenue)}
          subtitle={
            selectedYear === 'All'
              ? `Full history (Oct '16–Aug '18) · Trend Jan '17–Aug '18: ${formatCompact(monthlySeries.reduce((s, r) => s + r.revenue, 0))}`
              : selectedYear === '2016'
                ? 'Excluded from Jan 2017–Aug 2018 trend CSV'
                : selectedYear === '2018'
                  ? 'Jan–Aug 2018 (8-mo partial year)'
                  : '2017 delivered item sales (12 mos)'
          }
          icon={DollarSign}
          accent="emerald"
        />
        <KpiCard
          label="Delivered Orders"
          value={formatCount(deliveredOrders)}
          subtitle={
            selectedYear === 'All'
              ? `Full history (${formatPct(customerStats.deliveredSharePct, { isDecimal: false, decimals: 2 })} of ${formatCount(customerStats.totalAllOrders)})`
              : selectedYear === '2016'
                ? 'No 2016 trend rows exported'
                : selectedYear === '2018'
                  ? 'Delivered orders (Jan–Aug 2018)'
                  : 'Delivered orders (Jan–Dec 2017)'
          }
          icon={PackageCheck}
          accent="emerald"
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
          label="Top 20% Product Pareto"
          value={formatPct(paretoRow.revenue_share_pct, { isDecimal: false, decimals: 2 })}
          subtitle={`${formatCompact(paretoRow.top_20pct_revenue)} of ${formatCompact(paretoRow.total_revenue)} (Full history)`}
          icon={Award}
          accent="emerald"
        />
        <KpiCard
          label="Overall Freight Share"
          value={formatPct(freightStats.overallFreightPct, { isDecimal: false, decimals: 2 })}
          subtitle={`${formatCompact(freightStats.totalFreight)} freight on ${formatCompact(freightStats.totalItemPrice)} (Full history)`}
          icon={Percent}
          accent="pachino"
        />
        <KpiCard
          label="Unique Customers"
          value={formatCount(customerStats.totalCust)}
          subtitle={`Jan '17–Aug '18 · ${formatCount(customerStats.repeatCust)} repeat (${formatPct(customerStats.repeatPct, { isDecimal: false, decimals: 2 })})`}
          icon={Users}
          accent="emerald"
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
              ? 'No monthly rows exported for 2016 (trend window starts Jan 2017)'
              : `${selectedYear} monthly revenue bars with year-to-date cumulative running total (${currency})`
        }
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
          <div style={{ width: '100%', height: 340 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlySeries} margin={{ top: 10, right: 18, left: 6, bottom: 8 }}>
                <CartesianGrid stroke="rgba(235, 229, 218, 0.08)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 12 }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  stroke="#4ea87e"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => formatAxis(v)}
                  width={78}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#e0a458"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => formatAxis(v)}
                  width={78}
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
                            color: '#4ea87e',
                          },
                          {
                            name: 'Running Revenue',
                            value: formatExact(row.runningRevenue),
                            color: '#e0a458',
                          },
                          {
                            name: 'Orders',
                            value: formatCount(row.orders),
                            color: '#b5a58d',
                          },
                        ];
                        if (row.momPct !== null) {
                          items.push({
                            name: 'MoM Change',
                            value: `${row.momPct >= 0 ? '+' : ''}${row.momPct.toFixed(2)}%`,
                            color: row.momPct >= 0 ? '#7ee0b0' : '#f0422a',
                          });
                        }
                        return items;
                      }}
                    />
                  }
                />
                <Bar
                  yAxisId="left"
                  dataKey="revenue"
                  name="Monthly Revenue"
                  fill="#4ea87e"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={38}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="runningRevenue"
                  name="Cumulative Revenue"
                  stroke="#e0a458"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#e0a458', strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: '#f5f1e8', stroke: '#e0a458', strokeWidth: 2 }}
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
          subtitle="Full-dataset item revenue & marketplace share (02_top_categories + 03_category_share)"
        >
          <div style={{ width: '100%', height: 340 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topCategories}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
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
                  width={138}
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
                            color: '#4ea87e',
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
                      fill={idx < 3 ? '#4ea87e' : '#688274'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Seller Concentration Curve (Top 20 Sellers)"
          subtitle="Cumulative revenue share across top 20 sellers (15_top_sellers_concentration.csv)"
        >
          <div style={{ width: '100%', height: 340 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sellerCurve} margin={{ top: 10, right: 20, left: 4, bottom: 8 }}>
                <defs>
                  <linearGradient id="sellerAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4ea87e" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#4ea87e" stopOpacity={0.04} />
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
                            color: '#4ea87e',
                          },
                          {
                            name: 'Cumulative Revenue',
                            value: formatExact(row.cumulativeRevenue),
                            color: '#e0a458',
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
                  stroke="#4ea87e"
                  strokeWidth={2.5}
                  fill="url(#sellerAreaGrad)"
                  dot={{ r: 3, fill: '#4ea87e', strokeWidth: 0 }}
                  activeDot={{ r: 5.5, fill: '#f5f1e8', stroke: '#4ea87e', strokeWidth: 2 }}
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
        subtitle="Freight remains separate from item revenue (17_freight_share_category.csv)"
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
        <div style={{ width: '100%', height: 370 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={freightCategories}
              layout="vertical"
              margin={{ top: 4, right: 28, left: 10, bottom: 4 }}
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
                width={195}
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
                          color: '#f0422a',
                        },
                        {
                          name: 'Freight Total',
                          value: formatExact(row.freight),
                          color: '#e0a458',
                        },
                        {
                          name: 'Item Revenue',
                          value: formatExact(row.itemPrice),
                          color: '#4ea87e',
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
                    fill={entry.freightPct >= 30 ? '#f0422a' : '#e0a458'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
    </div>
  );
}
