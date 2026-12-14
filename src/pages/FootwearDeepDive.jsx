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
  DollarSign,
  Footprints,
  Percent,
  ShoppingBag,
  Tag,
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
  shortId,
  toNum,
  WEEKDAY_ORDER,
} from '../utils/dataLoader';

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export default function FootwearDeepDive({ data }) {
  const { formatCompact, formatExact, formatAxis } = useCurrency();
  const [stateMetric, setStateMetric] = useState('shoeOrders'); // 'shoeOrders' | 'penetrationPct'
  const [hoveredHeatCell, setHoveredHeatCell] = useState(null);

  const {
    monthlySeries,
    totalRevenue,
    totalOrders,
    priceFreight,
    benchmarkRows,
    statesData,
    heatMapGrid,
    maxHeatOrders,
    peakHeatSlot,
    sellerData,
    top2SellerSharePct,
    shoeInstPct,
    shoePaidOrders,
    shoeInstOrders,
    mktTop20SellerPct,
  } = useMemo(() => {
    const mRaw = data.shoesMonthly || [];
    let revSum = 0;
    let ordSum = 0;
    const mSeries = mRaw.map((r) => {
      const rev = toNum(r.revenue);
      const ord = toNum(r.orders);
      revSum += rev;
      ordSum += ord;
      return {
        month: r.month,
        label: formatMonthLabel(r.month, true),
        fullLabel: formatMonthLabel(r.month, false),
        revenue: rev,
        orders: ord,
      };
    });

    const pf = (data.shoesPriceFreight && data.shoesPriceFreight[0]) || {};

    // Marketplace freight % from 17_freight_share_category.csv
    const freightAll = data.freightShareCategory || [];
    const mktFreight = freightAll.reduce((acc, r) => acc + toNum(r.freight), 0);
    const mktItemPrice = freightAll.reduce((acc, r) => acc + toNum(r.item_price), 0);
    const mktFreightPct = mktItemPrice > 0 ? (mktFreight / mktItemPrice) * 100 : 0;

    // Benchmark comparisons
    const revRows = data.shoesReviews || [];
    const shoeRevRow = revRows.find((r) => String(r.group_name).toLowerCase().includes('shoe'));
    const allRevRow = revRows.find((r) => String(r.group_name).toLowerCase().includes('all'));

    const delRows = data.shoesDelivery || [];
    const shoeDelRow = delRows.find((r) => String(r.group_name).toLowerCase().includes('shoe'));
    const allDelRow = delRows.find((r) => String(r.group_name).toLowerCase().includes('all'));

    const instRows = data.shoesInstallments || [];
    const shoeInstRow = instRows.find((r) => String(r.group_name).toLowerCase().includes('shoe'));
    const allInstRow = instRows.find((r) => String(r.group_name).toLowerCase().includes('all'));

    const shoeScore = toNum(shoeRevRow?.avg_review_score);
    const allScore = toNum(allRevRow?.avg_review_score);
    const shoeDays = toNum(shoeDelRow?.avg_delivery_days);
    const allDays = toNum(allDelRow?.avg_delivery_days);
    const shoeLatePct = toNum(shoeDelRow?.late_share) * 100; // 0..1 decimal
    const allLatePct = toNum(allDelRow?.late_share) * 100;
    const shoeInstPct = toNum(shoeInstRow?.installment_share) * 100; // 0..1 decimal
    const allInstPct = toNum(allInstRow?.installment_share) * 100;
    const shoeFreightPct = toNum(pf.freight_pct); // already 0..100
    const mktTop20SellerPct = toNum(
      data.topSellersConcentration?.[data.topSellersConcentration.length - 1]
        ?.cumulative_share_pct,
      21.28
    );

    const benchmarks = [
      {
        metric: 'Avg Review Score',
        footwear: `${shoeScore.toFixed(2)} / 5`,
        marketplace: `${allScore.toFixed(2)} / 5`,
        delta: `${shoeScore - allScore >= 0 ? '+' : ''}${(shoeScore - allScore).toFixed(2)}`,
        favorable: shoeScore >= allScore,
        sample: `${formatCount(shoeRevRow?.reviews)} vs ${formatCount(allRevRow?.reviews)} reviews`,
      },
      {
        metric: 'Avg Delivery Days',
        footwear: `${shoeDays.toFixed(2)} days`,
        marketplace: `${allDays.toFixed(2)} days`,
        delta: `+${(shoeDays - allDays).toFixed(2)} d`,
        favorable: shoeDays <= allDays,
        sample: `${formatCount(shoeDelRow?.orders)} vs ${formatCount(allDelRow?.orders)} orders`,
      },
      {
        metric: 'Late Delivery %',
        footwear: `${shoeLatePct.toFixed(2)}%`,
        marketplace: `${allLatePct.toFixed(2)}%`,
        delta: `${(shoeLatePct - allLatePct).toFixed(2)} pp`,
        favorable: shoeLatePct <= allLatePct,
        sample: 'Delivered orders with delivery timestamps',
      },
      {
        metric: 'Installment Share %',
        footwear: `${shoeInstPct.toFixed(2)}%`,
        marketplace: `${allInstPct.toFixed(2)}%`,
        delta: `+${(shoeInstPct - allInstPct).toFixed(2)} pp`,
        favorable: null,
        sample: `${formatCount(shoeInstRow?.installment_orders)}/${formatCount(shoeInstRow?.paid_orders)} vs ${formatCount(allInstRow?.installment_orders)}/${formatCount(allInstRow?.paid_orders)}`,
      },
      {
        metric: 'Freight % of Price',
        footwear: `${shoeFreightPct.toFixed(2)}%`,
        marketplace: `${mktFreightPct.toFixed(2)}%`,
        delta: `+${(shoeFreightPct - mktFreightPct).toFixed(2)} pp`,
        favorable: shoeFreightPct <= mktFreightPct,
        sample: 'f02_shoes_price_freight vs 17_freight_share',
      },
    ];

    const statesFormatted = (data.shoesStates || []).map((r) => ({
      state: r.customer_state,
      shoeOrders: toNum(r.shoe_orders),
      shoeSharePct: toNum(r.shoe_order_share_pct),
      allOrders: toNum(r.all_orders),
      penetrationPct: toNum(r.shoe_share_of_state_orders_pct),
    }));

    // Weekday x Hour heatmap
    const whRaw = data.shoesWeekdayHour || [];
    const grid = new Map();
    let maxOrd = 0;
    let peakSlot = null;
    whRaw.forEach((r) => {
      const wd = r.purchase_weekday;
      const hr = toNum(r.purchase_hour);
      const ord = toNum(r.orders);
      grid.set(`${wd}|${hr}`, ord);
      if (ord > maxOrd) {
        maxOrd = ord;
        peakSlot = { weekday: wd, hour: hr, orders: ord };
      }
    });

    const sellers = (data.shoesSellerConcentration || []).map((r, idx) => ({
      rank: idx + 1,
      sellerId: r.seller_id,
      shortSeller: shortId(r.seller_id, 7),
      revenue: toNum(r.revenue),
      cumulativeSharePct: toNum(r.cumulative_share_pct),
    }));

    return {
      monthlySeries: mSeries,
      totalRevenue: revSum,
      totalOrders: ordSum,
      priceFreight: pf,
      benchmarkRows: benchmarks,
      statesData: statesFormatted,
      heatMapGrid: grid,
      maxHeatOrders: maxOrd || 1,
      peakHeatSlot: peakSlot,
      sellerData: sellers,
      top2SellerSharePct: sellers[1]?.cumulativeSharePct ?? 79.14,
      shoeInstPct,
      shoePaidOrders: toNum(shoeInstRow?.paid_orders, 239),
      shoeInstOrders: toNum(shoeInstRow?.installment_orders, 146),
      mktTop20SellerPct,
    };
  }, [data]);

  const sortedStates = useMemo(() => {
    const copy = [...statesData];
    copy.sort((a, b) =>
      stateMetric === 'shoeOrders'
        ? b.shoeOrders - a.shoeOrders
        : b.penetrationPct - a.penetrationPct
    );
    return copy;
  }, [statesData, stateMetric]);

  function getHeatStyle(orders) {
    if (!orders) {
      return {
        backgroundColor: 'rgba(235, 229, 218, 0.04)',
        color: 'transparent',
      };
    }
    const ratio = Math.min(1, Math.max(0.15, orders / maxHeatOrders));
    const alpha = (0.2 + ratio * 0.78).toFixed(2);
    return {
      backgroundColor: `rgba(240, 66, 42, ${alpha})`,
      color: ratio > 0.5 ? '#ffffff' : '#ffd9d3',
      fontWeight: ratio > 0.5 ? 600 : 400,
    };
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Footprints size={24} color="#f0422a" />
            <span>Footwear Deep Dive (fashion_shoes)</span>
          </h2>
          <p className="page-subtitle">
            Dedicated vertical analysis of the <code>fashion_shoes</code> category across monthly
            demand, marketplace benchmarks, regional adoption, purchase timing, and seller
            concentration.
          </p>
        </div>
      </div>

      {/* 3 Key Insights Strip */}
      <KeyInsightsStrip
        title="Footwear Deep Dive · 3 Key Insights"
        accent="pachino"
        insights={[
          {
            title: 'Severe Two-Seller Dependency',
            description: `Top 2 sellers control ${formatPct(top2SellerSharePct, { isDecimal: false, decimals: 2 })} of footwear revenue (${formatExact(totalRevenue)} total), compared to ${formatPct(mktTop20SellerPct, { isDecimal: false, decimals: 1 })} for the top 20 sellers marketplace-wide.`,
          },
          {
            title: 'Installments Power Checkout',
            description: `Credit-card installments drive conversion (${formatPct(shoeInstPct, { isDecimal: false, decimals: 2 })} across ${formatCount(shoeInstOrders)}/${formatCount(shoePaidOrders)} payment records) at a median shoe price of ${formatExact(priceFreight.median_price)}.`,
          },
          {
            title: 'Small-Sample Benchmark Caveat',
            description: `With ${formatCount(totalOrders)} delivered orders across ${formatCount(sellerData.length)} sellers (${formatCompact(totalRevenue)} total), findings act as directional category-entry benchmarks rather than mass-market guarantees.`,
          },
        ]}
      />

      {/* 4 Footwear KPIs */}
      <div className="kpi-grid-4">
        <KpiCard
          label="Total Footwear Revenue"
          value={formatCompact(totalRevenue)}
          subtitle={`Exact ${formatExact(totalRevenue)} across 20 months`}
          icon={DollarSign}
          accent="pachino"
        />
        <KpiCard
          label="Shoe Orders"
          value={formatCount(totalOrders)}
          subtitle={`Avg ${formatExact(totalOrders > 0 ? totalRevenue / totalOrders : 0)} per order`}
          icon={ShoppingBag}
          accent="pachino"
        />
        <KpiCard
          label="Median Shoe Price"
          value={formatExact(priceFreight.median_price)}
          subtitle={`Range: ${formatExact(priceFreight.min_price)} – ${formatExact(priceFreight.max_price)}`}
          icon={Tag}
          accent="amber"
        />
        <KpiCard
          label="Footwear Freight %"
          value={formatPct(priceFreight.freight_pct, { isDecimal: false, decimals: 2 })}
          subtitle="vs 16.63% overall marketplace freight"
          icon={Percent}
          accent="pachino"
        />
      </div>

      {/* Monthly Footwear Revenue & Orders */}
      <ChartCard
        className="chart-card-full"
        title="Monthly Footwear Revenue & Order Volume"
        subtitle="Jan 2017 – Aug 2018 delivered fashion_shoes performance (f01_monthly_shoes.csv)"
      >
        <div style={{ width: '100%', height: 320 }}>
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
                stroke="#f0422a"
                tick={{ fill: '#c9c1b2', fontSize: 11 }}
                tickFormatter={(v) => formatAxis(v)}
                width={68}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#ebe5da"
                tick={{ fill: '#c9c1b2', fontSize: 11 }}
                width={42}
              />
              <Tooltip
                content={
                  <CustomTooltip
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel}
                    rowsBuilder={(payload) => {
                      const row = payload?.[0]?.payload;
                      if (!row) return [];
                      return [
                        {
                          name: 'Footwear Revenue',
                          value: formatExact(row.revenue),
                          color: '#f0422a',
                        },
                        {
                          name: 'Shoe Orders',
                          value: formatCount(row.orders),
                          color: '#f5f1e8',
                        },
                      ];
                    }}
                  />
                }
              />
              <Bar
                yAxisId="left"
                dataKey="revenue"
                name="Footwear Revenue"
                fill="#f0422a"
                radius={[6, 6, 0, 0]}
                maxBarSize={34}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="orders"
                name="Shoe Orders"
                stroke="#f5f1e8"
                strokeWidth={2.3}
                dot={{ r: 3.5, fill: '#f5f1e8', strokeWidth: 0 }}
                activeDot={{ r: 6, fill: '#f0422a', stroke: '#f5f1e8', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Benchmark Table + Top Footwear States */}
      <div className="charts-grid-2">
        <ChartCard
          title="Footwear vs Marketplace Benchmark"
          subtitle="Service quality, logistics, payment installments, and freight comparison (f02, f04, f05, f07)"
        >
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th className="num">Fashion Shoes</th>
                  <th className="num">All Marketplace</th>
                  <th className="num">Delta</th>
                </tr>
              </thead>
              <tbody>
                {benchmarkRows.map((row) => (
                  <tr key={row.metric}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--cream-bright)' }}>{row.metric}</div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{row.sample}</div>
                    </td>
                    <td className="num" style={{ color: '#ff9c8e', fontWeight: 600 }}>
                      {row.footwear}
                    </td>
                    <td className="num" style={{ color: 'var(--text-secondary)' }}>
                      {row.marketplace}
                    </td>
                    <td className="num">
                      <span
                        className={`badge ${
                          row.favorable === true
                            ? 'badge-emerald'
                            : row.favorable === false
                              ? 'badge-pachino'
                              : 'badge-amber'
                        }`}
                      >
                        {row.delta}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ margin: '0.85rem 0 0', fontSize: '0.79rem', color: 'var(--text-muted)' }}>
            Footwear buyers pay via installments more frequently (61.09% vs 51.41%) and leave
            higher ratings (4.26 vs 4.16) despite longer average transit times (+3.22 days).
          </p>
        </ChartCard>

        <ChartCard
          title="Top Footwear States"
          subtitle="Top 10 states by shoe order volume or local order penetration (f03_shoes_states.csv)"
          action={
            <div className="segmented-control" role="group" aria-label="State metric toggle">
              <button
                type="button"
                className={`segmented-btn ${stateMetric === 'shoeOrders' ? 'active pachino' : ''}`}
                onClick={() => setStateMetric('shoeOrders')}
              >
                Shoe Orders
              </button>
              <button
                type="button"
                className={`segmented-btn ${stateMetric === 'penetrationPct' ? 'active pachino' : ''}`}
                onClick={() => setStateMetric('penetrationPct')}
              >
                State Share %
              </button>
            </div>
          }
        >
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sortedStates}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 4, bottom: 4 }}
              >
                <CartesianGrid stroke="rgba(235, 229, 218, 0.07)" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#8f9e95"
                  tick={{ fill: '#c9c1b2', fontSize: 11 }}
                  tickFormatter={(v) => (stateMetric === 'shoeOrders' ? v : `${v.toFixed(2)}%`)}
                />
                <YAxis
                  type="category"
                  dataKey="state"
                  width={42}
                  stroke="#8f9e95"
                  tick={{ fill: '#f5f1e8', fontSize: 12, fontWeight: 600 }}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <CustomTooltip
                      labelFormatter={(lbl) => `State: ${lbl}`}
                      rowsBuilder={(payload) => {
                        const row = payload?.[0]?.payload;
                        if (!row) return [];
                        return [
                          {
                            name: 'Shoe Orders',
                            value: `${formatCount(row.shoeOrders)} (${formatPct(row.shoeSharePct, { isDecimal: false, decimals: 2 })} of shoes)`,
                            color: '#f0422a',
                          },
                          {
                            name: 'State Footwear Share',
                            value: formatPct(row.penetrationPct, { isDecimal: false, decimals: 2 }),
                            color: '#e0a458',
                          },
                          {
                            name: 'All State Orders',
                            value: formatCount(row.allOrders),
                            color: '#b5a58d',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Bar dataKey={stateMetric} radius={[0, 6, 6, 0]} maxBarSize={22}>
                  {sortedStates.map((entry, idx) => (
                    <Cell
                      key={entry.state}
                      fill={idx < 3 ? '#f0422a' : '#c8644c'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Weekday x Hour Heatmap */}
      <ChartCard
        className="chart-card-full"
        title="Footwear Purchase Timing: Weekday × Hour Heatmap"
        subtitle="Order density across 7 weekdays and 24 hours (f06_shoes_weekday_hour.csv)"
        action={
          peakHeatSlot ? (
            <span className="badge badge-pachino">
              Peak: {peakHeatSlot.weekday} {String(peakHeatSlot.hour).padStart(2, '0')}:00 ({peakHeatSlot.orders} orders)
            </span>
          ) : null
        }
      >
        <div className="heatmap-scroll">
          <table className="heatmap-table" aria-label="Weekday by hour footwear order heatmap">
            <thead>
              <tr>
                <th className="row-label">Weekday</th>
                {HOURS.map((hr) => (
                  <th key={hr}>{String(hr).padStart(2, '0')}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {WEEKDAY_ORDER.map((wd) => (
                <tr key={wd}>
                  <th className="row-label">{wd}</th>
                  {HOURS.map((hr) => {
                    const orders = heatMapGrid.get(`${wd}|${hr}`) || 0;
                    return (
                      <td
                        key={`${wd}-${hr}`}
                        className="heatmap-cell-sm"
                        style={getHeatStyle(orders)}
                        onMouseEnter={() => setHoveredHeatCell({ weekday: wd, hour: hr, orders })}
                        onClick={() => setHoveredHeatCell({ weekday: wd, hour: hr, orders })}
                        title={`${wd} ${String(hr).padStart(2, '0')}:00 — ${orders} shoe orders`}
                      >
                        {orders > 0 ? orders : ''}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="heatmap-inspector" aria-live="polite">
          {hoveredHeatCell ? (
            <>
              <div>
                <strong style={{ color: 'var(--cream-bright)' }}>
                  {hoveredHeatCell.weekday}
                </strong>{' '}
                ·{' '}
                <code>
                  {String(hoveredHeatCell.hour).padStart(2, '0')}:00 –{' '}
                  {String(hoveredHeatCell.hour).padStart(2, '0')}:59
                </code>
              </div>
              <div>
                Footwear Orders:{' '}
                <strong style={{ color: '#ff8e7d', fontFamily: 'var(--font-mono)' }}>
                  {formatCount(hoveredHeatCell.orders)}
                </strong>
              </div>
            </>
          ) : (
            <span>
              Hover or tap any hour slot above to inspect weekday purchase activity for footwear.
            </span>
          )}
        </div>
      </ChartCard>

      {/* Footwear Seller Concentration (f08) */}
      <ChartCard
        className="chart-card-full"
        title="Footwear Seller Concentration (All 12 Shoe Sellers)"
        subtitle="Top 2 sellers capture 79.14% of all fashion_shoes revenue (f08_shoes_seller_concentration.csv)"
      >
        <div className="charts-grid-2" style={{ marginBottom: 0 }}>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sellerData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <defs>
                  <linearGradient id="shoeSellerGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f0422a" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#f0422a" stopOpacity={0.05} />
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
                  tickFormatter={(v) => `${v}%`}
                  domain={[0, 100]}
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
                            color: '#f0422a',
                          },
                          {
                            name: 'Seller Revenue',
                            value: formatExact(row.revenue),
                            color: '#e0a458',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeSharePct"
                  stroke="#f0422a"
                  strokeWidth={2.5}
                  fill="url(#shoeSellerGrad)"
                  dot={{ r: 3.5, fill: '#f0422a', strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="table-wrap" style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Seller ID</th>
                  <th className="num">Revenue</th>
                  <th className="num">Cum. Share</th>
                </tr>
              </thead>
              <tbody>
                {sellerData.map((s) => (
                  <tr key={s.sellerId}>
                    <td className="tabular-nums">#{s.rank}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.77rem' }}>
                      {s.shortSeller}
                    </td>
                    <td className="num">{formatExact(s.revenue)}</td>
                    <td className="num">
                      <span className={`badge ${s.rank <= 2 ? 'badge-pachino' : 'badge-neutral'}`}>
                        {formatPct(s.cumulativeSharePct, { isDecimal: false, decimals: 2 })}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </ChartCard>
    </div>
  );
}
