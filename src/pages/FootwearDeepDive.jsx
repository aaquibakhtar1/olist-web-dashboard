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
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowUpDown,
  DollarSign,
  Footprints,
  Percent,
  ShoppingBag,
  Tag,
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
  shortMiddleId,
  toNum,
  WEEKDAY_ORDER,
} from '../utils/dataLoader';

const TIME_BLOCKS = [
  { key: '00–04', label: '00:00–03:59', start: 0, end: 3 },
  { key: '04–08', label: '04:00–07:59', start: 4, end: 7 },
  { key: '08–12', label: '08:00–11:59', start: 8, end: 11 },
  { key: '12–16', label: '12:00–15:59', start: 12, end: 15 },
  { key: '16–20', label: '16:00–19:59', start: 16, end: 19 },
  { key: '20–24', label: '20:00–23:59', start: 20, end: 23 },
];

export default function FootwearDeepDive({ data }) {
  const { currency, currencyMeta, formatCompact, formatExact, formatAxis } = useCurrency();
  const [stateMetric, setStateMetric] = useState('shoeOrders'); // 'shoeOrders' | 'penetrationPct'
  const [sellerSort, setSellerSort] = useState({ key: 'rank', dir: 'asc' });
  const [hoveredHeatCell, setHoveredHeatCell] = useState(null);

  const {
    monthlySeries,
    totalRevenue,
    totalOrders,
    priceFreight,
    benchmarkRows,
    statesData,
    blockHeatGrid,
    maxBlockOrders,
    peakBlockSummary,
    tiedHourlySummary,
    sellerData,
    top2SellerSharePct,
    shoeInstPct,
    shoePaidOrders,
    shoeInstOrders,
    mktTop20SellerPct,
    shoeReviewsCount,
    shoeAvgScore,
    allAvgScore,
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

    const freightAll = data.freightShareCategory || [];
    const mktFreight = freightAll.reduce((acc, r) => acc + toNum(r.freight), 0);
    const mktItemPrice = freightAll.reduce((acc, r) => acc + toNum(r.item_price), 0);
    const mktFreightPct = mktItemPrice > 0 ? (mktFreight / mktItemPrice) * 100 : 0;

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
    const shoeRevCount = toNum(shoeRevRow?.reviews, 230);
    const shoeDays = toNum(shoeDelRow?.avg_delivery_days);
    const allDays = toNum(allDelRow?.avg_delivery_days);
    const shoeLatePct = toNum(shoeDelRow?.late_share) * 100;
    const allLatePct = toNum(allDelRow?.late_share) * 100;
    const shoeInst = toNum(shoeInstRow?.installment_share) * 100;
    const allInst = toNum(allInstRow?.installment_share) * 100;
    const shoeFreightPct = toNum(pf.freight_pct);
    const mktTop20Pct = toNum(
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
        sample: `n = ${formatCount(shoeRevCount)} vs ${formatCount(allRevRow?.reviews)} reviews (modest small-sample diff)`,
      },
      {
        metric: 'Avg Delivery Days',
        footwear: `${shoeDays.toFixed(2)} days`,
        marketplace: `${allDays.toFixed(2)} days`,
        delta: `+${(shoeDays - allDays).toFixed(2)} d`,
        favorable: shoeDays <= allDays,
        sample: `${formatCount(shoeDelRow?.orders)} vs ${formatCount(allDelRow?.orders)} delivered orders`,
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
        footwear: `${shoeInst.toFixed(2)}%`,
        marketplace: `${allInst.toFixed(2)}%`,
        delta: `+${(shoeInst - allInst).toFixed(2)} pp`,
        favorable: null,
        sample: `${formatCount(shoeInstRow?.installment_orders)}/${formatCount(shoeInstRow?.paid_orders)} payment records across 234 orders`,
      },
      {
        metric: 'Freight % of Price',
        footwear: `${shoeFreightPct.toFixed(2)}%`,
        marketplace: `${mktFreightPct.toFixed(2)}%`,
        delta: `+${(shoeFreightPct - mktFreightPct).toFixed(2)} pp`,
        favorable: shoeFreightPct <= mktFreightPct,
        sample: 'Jan 2017–Aug 2018 footwear vs all-history marketplace',
      },
    ];

    const statesFormatted = (data.shoesStates || []).map((r) => {
      const orders = toNum(r.shoe_orders);
      const penetration = toNum(r.shoe_share_of_state_orders_pct);
      return {
        state: r.customer_state,
        stateLabel: formatStateName(r.customer_state),
        shoeOrders: orders,
        ordersLabel: formatCount(orders),
        shoeSharePct: toNum(r.shoe_order_share_pct),
        allOrders: toNum(r.all_orders),
        penetrationPct: penetration,
        penetrationLabel: `${penetration.toFixed(2)}%`,
      };
    });

    const whRaw = data.shoesWeekdayHour || [];
    const blockGrid = new Map();
    let maxHourlyOrd = 0;
    whRaw.forEach((r) => {
      const wd = r.purchase_weekday;
      const hr = toNum(r.purchase_hour);
      const ord = toNum(r.orders);
      if (ord > maxHourlyOrd) maxHourlyOrd = ord;
      const bIdx = Math.min(5, Math.max(0, Math.floor(hr / 4)));
      const block = TIME_BLOCKS[bIdx];
      const key = `${wd}|${block.key}`;
      blockGrid.set(key, (blockGrid.get(key) || 0) + ord);
    });

    const hourlyTies = whRaw
      .filter((r) => toNum(r.orders) === maxHourlyOrd && maxHourlyOrd > 0)
      .sort(
        (a, b) =>
          WEEKDAY_ORDER.indexOf(a.purchase_weekday) - WEEKDAY_ORDER.indexOf(b.purchase_weekday) ||
          toNum(a.purchase_hour) - toNum(b.purchase_hour)
      );

    const tiedHourlyLabel =
      hourlyTies.length > 1
        ? `Tied Hourly Peak: ${hourlyTies
            .map((t) => `${t.purchase_weekday} ${String(t.purchase_hour).padStart(2, '0')}:00`)
            .join(' & ')} (${maxHourlyOrd} orders each)`
        : hourlyTies.length === 1
          ? `Hourly Peak: ${hourlyTies[0].purchase_weekday} ${String(hourlyTies[0].purchase_hour).padStart(2, '0')}:00 (${maxHourlyOrd} orders)`
          : 'No hourly peak';

    let maxBlkOrd = 0;
    blockGrid.forEach((val) => {
      if (val > maxBlkOrd) maxBlkOrd = val;
    });
    const blockTies = [];
    WEEKDAY_ORDER.forEach((wd) => {
      TIME_BLOCKS.forEach((blk) => {
        const val = blockGrid.get(`${wd}|${blk.key}`) || 0;
        if (val === maxBlkOrd && maxBlkOrd > 0) {
          blockTies.push(`${wd} ${blk.key}`);
        }
      });
    });
    const peakBlockLabel =
      blockTies.length > 1
        ? `Tied Peak Block: ${blockTies.join(' & ')} (${maxBlkOrd} orders each)`
        : blockTies.length === 1
          ? `Peak 4h Block: ${blockTies[0]} (${maxBlkOrd} orders)`
          : 'No block peak';

    const sellers = (data.shoesSellerConcentration || []).map((r, idx) => ({
      rank: idx + 1,
      sellerId: r.seller_id,
      shortSeller: shortMiddleId(r.seller_id, 6, 4),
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
      blockHeatGrid: blockGrid,
      maxBlockOrders: maxBlkOrd || 1,
      peakBlockSummary: peakBlockLabel,
      tiedHourlySummary: tiedHourlyLabel,
      sellerData: sellers,
      top2SellerSharePct: sellers[1]?.cumulativeSharePct ?? 79.14,
      shoeInstPct: shoeInst,
      shoePaidOrders: toNum(shoeInstRow?.paid_orders, 239),
      shoeInstOrders: toNum(shoeInstRow?.installment_orders, 146),
      mktTop20SellerPct: mktTop20Pct,
      shoeReviewsCount: shoeRevCount,
      shoeAvgScore: shoeScore,
      allAvgScore: allScore,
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

  const sortedSellers = useMemo(() => {
    const copy = [...sellerData];
    copy.sort((a, b) => {
      const valA = a[sellerSort.key];
      const valB = b[sellerSort.key];
      return sellerSort.dir === 'asc' ? valA - valB : valB - valA;
    });
    return copy;
  }, [sellerData, sellerSort]);

  function toggleSellerSort(key) {
    setSellerSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
    );
  }

  function getBlockHeatStyle(orders) {
    if (!orders) {
      return {
        backgroundColor: 'rgba(235, 229, 218, 0.04)',
        color: '#6d7b73',
      };
    }
    const ratio = Math.min(1, Math.max(0.18, orders / maxBlockOrders));
    const alpha = (0.22 + ratio * 0.75).toFixed(2);
    return {
      backgroundColor: `rgba(249, 115, 22, ${alpha})`,
      color: ratio > 0.5 ? '#07120e' : '#ffedd5',
      fontWeight: ratio > 0.5 ? 700 : 500,
    };
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
            <h2 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', margin: 0 }}>
              <Footprints size={24} color="#f97316" />
              <span>Footwear Deep Dive</span>
            </h2>
            <span className="badge badge-amber">
              <AlertCircle size={13} />
              Small Sample ({formatCount(totalOrders)} orders, {formatCount(sellerData.length)} sellers) — Directional Insights Only
            </span>
          </div>
          <p className="page-subtitle">
            Dedicated vertical benchmark for the Footwear category across the{' '}
            <strong>Jan 2017 – Aug 2018</strong> window (pre-aggregated; independent of Executive
            Overview year filter).
          </p>
        </div>
        <span className="badge badge-slate">Scope: Jan 2017 – Aug 2018 (All-Time Pre-Aggregated)</span>
      </div>

      {/* Z.N Footwear Context Banner */}
      <div className="zn-story-card">
        <div className="story-eyebrow" style={{ color: '#fdba74', marginBottom: 0 }}>
          <Footprints size={14} />
          <span>Real-World Business Context · Z.N Footwear</span>
        </div>
        <p>
          <strong>Why Footwear?</strong> I operate <strong>Z.N Footwear</strong> (a retail footwear
          store expanding online) and built this deep dive to benchmark real marketplace footwear
          unit economics—ticket size, installment adoption, freight drag, and seller
          concentration—before scaling our own e-commerce catalog.
        </p>
      </div>

      {/* Prominent Headline Metric Callout */}
      <div className="callout-box callout-pachino">
        <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Headline Supplier Risk:</strong>{' '}
          <span style={{ color: '#ffffff', fontWeight: 700 }}>
            Top 2 Sellers = {formatPct(top2SellerSharePct, { isDecimal: false, decimals: 2 })} of
            Footwear Revenue
          </span>{' '}
          (vs. {formatPct(mktTop20SellerPct, { isDecimal: false, decimals: 2 })} for Top 20
          Marketplace Sellers). Category performance is heavily exposed to just two vendors.
        </div>
      </div>

      {/* 3 Key Insights Strip */}
      <KeyInsightsStrip
        title="Footwear Deep Dive · 3 Key Insights"
        accent="pachino"
        insights={[
          {
            title: 'Severe Two-Seller Dependency',
            description: `Top 2 sellers = ${formatPct(top2SellerSharePct, { isDecimal: false, decimals: 2 })} of footwear revenue (${formatExact(totalRevenue)} total) vs ${formatPct(mktTop20SellerPct, { isDecimal: false, decimals: 2 })} for the top 20 sellers marketplace-wide.`,
          },
          {
            title: 'Installments Power Checkout',
            description: `Credit-card installments drive conversion (${formatPct(shoeInstPct, { isDecimal: false, decimals: 2 })} across ${formatCount(shoeInstOrders)}/${formatCount(shoePaidOrders)} payment records covering 234 orders) at a median price of ${formatExact(priceFreight.median_price)}.`,
          },
          {
            title: 'Modest Rating Edge on Small Sample',
            description: `Slightly higher avg rating (${shoeAvgScore.toFixed(2)} vs ${allAvgScore.toFixed(2)} across n = ${formatCount(shoeReviewsCount)} reviews; +${(shoeAvgScore - allAvgScore).toFixed(2)} difference is modest given small sample size).`,
          },
        ]}
      />

      {/* 4 Footwear KPIs */}
      <div className="kpi-grid-4">
        <KpiCard
          label="Total Footwear Revenue"
          value={formatCompact(totalRevenue)}
          subtitle={`Exact ${formatExact(totalRevenue)} · Jan '17–Aug '18`}
          icon={DollarSign}
          accent="coral"
        />
        <KpiCard
          label="Shoe Orders"
          value={formatCount(totalOrders)}
          subtitle={`Avg ${formatExact(totalOrders > 0 ? totalRevenue / totalOrders : 0)}/order · Jan '17–Aug '18`}
          icon={ShoppingBag}
          accent="coral"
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
          subtitle="vs 16.63% all-history marketplace"
          icon={Percent}
          accent="coral"
        />
      </div>

      {/* Monthly Footwear Revenue & Orders (Linear segments for discrete counts + Axis titles + Legend) */}
      <ChartCard
        className="chart-card-full"
        title="Monthly Footwear Revenue & Order Volume"
        subtitle="Jan 2017 – Aug 2018 delivered footwear sales and discrete monthly order counts"
        sourceFile="f01_monthly_shoes.csv"
      >
        <div style={{ width: '100%', height: 345 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={monthlySeries} margin={{ top: 18, right: 24, left: 10, bottom: 10 }}>
              <CartesianGrid stroke="rgba(235, 229, 218, 0.08)" strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                stroke="#8f9e95"
                tick={{ fill: '#c9c1b2', fontSize: 12 }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                stroke="#f97316"
                tick={{ fill: '#c9c1b2', fontSize: 11 }}
                tickFormatter={(v) => formatAxis(v)}
                width={76}
                label={{
                  value: `Revenue (${currencyMeta.symbol})`,
                  angle: -90,
                  position: 'insideLeft',
                  fill: '#fdba74',
                  fontSize: 11,
                  dx: -4,
                }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#38bdf8"
                tick={{ fill: '#c9c1b2', fontSize: 11 }}
                width={58}
                label={{
                  value: 'Order Count',
                  angle: 90,
                  position: 'insideRight',
                  fill: '#7dd3fc',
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
                      return [
                        {
                          name: 'Footwear Revenue',
                          value: formatExact(row.revenue),
                          color: '#f97316',
                        },
                        {
                          name: 'Order Count',
                          value: formatCount(row.orders),
                          color: '#38bdf8',
                        },
                      ];
                    }}
                  />
                }
              />
              <Legend
                verticalAlign="top"
                height={32}
                wrapperStyle={{ fontSize: '12px', color: '#c9c1b2' }}
              />
              <Bar
                yAxisId="left"
                dataKey="revenue"
                name={`Footwear Revenue (${currency})`}
                fill="#f97316"
                radius={[6, 6, 0, 0]}
                maxBarSize={32}
              />
              <Line
                yAxisId="right"
                type="linear"
                dataKey="orders"
                name="Order Count"
                stroke="#38bdf8"
                strokeWidth={2.4}
                dot={{ r: 3.5, fill: '#38bdf8', strokeWidth: 0 }}
                activeDot={{ r: 6, fill: '#f5f1e8', stroke: '#38bdf8', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Benchmark Table + Top Footwear States */}
      <div className="charts-grid-2">
        <ChartCard
          title="Footwear vs Marketplace Benchmark"
          subtitle="Service quality, logistics, payment installments, and freight comparison"
          sourceFile="f02_shoes_price_freight.csv + f04 + f05 + f07"
        >
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th className="num">Footwear</th>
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
                    <td className="num" style={{ color: '#fdba74', fontWeight: 600 }}>
                      {row.footwear}
                    </td>
                    <td className="num" style={{ color: 'var(--text-secondary)' }}>
                      {row.marketplace}
                    </td>
                    <td className="num">
                      <span
                        className={`badge ${
                          row.favorable === true
                            ? 'badge-teal'
                            : row.favorable === false
                              ? 'badge-coral'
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
            Slightly higher avg rating ({shoeAvgScore.toFixed(2)} vs {allAvgScore.toFixed(2)} across
            n = {formatCount(shoeReviewsCount)} reviews; +{(shoeAvgScore - allAvgScore).toFixed(2)}{' '}
            difference is modest given small sample size), paired with heavier installment usage (
            {formatPct(shoeInstPct, { isDecimal: false, decimals: 2 })}) and longer transit times.
          </p>
        </ChartCard>

        <ChartCard
          title="Top Footwear States"
          subtitle={
            stateMetric === 'shoeOrders'
              ? 'Top 10 Brazilian states ranked by absolute footwear order volume'
              : "Top 10 states ranked by footwear's % share of each state's total orders"
          }
          sourceFile="f03_shoes_states.csv"
          action={
            <div className="segmented-control" role="group" aria-label="State metric toggle">
              <button
                type="button"
                className={`segmented-btn ${stateMetric === 'shoeOrders' ? 'active pachino' : ''}`}
                onClick={() => setStateMetric('shoeOrders')}
              >
                Absolute Shoe Orders
              </button>
              <button
                type="button"
                className={`segmented-btn ${stateMetric === 'penetrationPct' ? 'active pachino' : ''}`}
                onClick={() => setStateMetric('penetrationPct')}
              >
                % of State&apos;s Total Orders
              </button>
            </div>
          }
        >
          <div style={{ width: '100%', height: 340 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sortedStates}
                layout="vertical"
                margin={{ top: 4, right: 56, left: 4, bottom: 4 }}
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
                  dataKey="stateLabel"
                  width={142}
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
                            name: 'Absolute Shoe Orders',
                            value: `${formatCount(row.shoeOrders)} (${formatPct(row.shoeSharePct, { isDecimal: false, decimals: 2 })} of national footwear)`,
                            color: '#f97316',
                          },
                          {
                            name: "% of State's Total Orders",
                            value: formatPct(row.penetrationPct, { isDecimal: false, decimals: 2 }),
                            color: '#f59e0b',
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
                      fill={idx < 3 ? '#f97316' : '#38bdf8'}
                    />
                  ))}
                  <LabelList
                    dataKey={stateMetric === 'shoeOrders' ? 'ordersLabel' : 'penetrationLabel'}
                    position="right"
                    fill="#f5f1e8"
                    fontSize={11}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Aggregated 4-Hour Time Block Heatmap */}
      <ChartCard
        className="chart-card-full"
        title="Footwear Purchase Timing: Weekday × 4-Hour Time Blocks"
        subtitle="234 orders grouped into 4-hour blocks (7 × 6 = 42 cells) to avoid over-interpreting sparse hourly noise"
        sourceFile="f06_shoes_weekday_hour.csv"
        action={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span className="badge badge-coral">{peakBlockSummary}</span>
            <span className="badge badge-amber">{tiedHourlySummary}</span>
          </div>
        }
      >
        <div className="heatmap-scroll">
          <table className="heatmap-table" aria-label="Weekday by 4-hour block footwear order heatmap">
            <thead>
              <tr>
                <th className="row-label">Weekday</th>
                {TIME_BLOCKS.map((blk) => (
                  <th key={blk.key}>{blk.key}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {WEEKDAY_ORDER.map((wd) => (
                <tr key={wd}>
                  <th className="row-label">{wd}</th>
                  {TIME_BLOCKS.map((blk) => {
                    const orders = blockHeatGrid.get(`${wd}|${blk.key}`) || 0;
                    return (
                      <td
                        key={`${wd}-${blk.key}`}
                        className="heatmap-cell"
                        style={getBlockHeatStyle(orders)}
                        onMouseEnter={() =>
                          setHoveredHeatCell({ weekday: wd, block: blk, orders })
                        }
                        onClick={() =>
                          setHoveredHeatCell({ weekday: wd, block: blk, orders })
                        }
                        title={`${wd} ${blk.label} — ${orders} shoe orders`}
                      >
                        {orders}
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
                · <code>{hoveredHeatCell.block.label}</code>
              </div>
              <div>
                Footwear Orders:{' '}
                <strong style={{ color: '#fdba74', fontFamily: 'var(--font-mono)' }}>
                  {formatCount(hoveredHeatCell.orders)}
                </strong>
              </div>
            </>
          ) : (
            <span>
              Hover or tap any 4-hour block above to inspect weekday purchase volume. {tiedHourlySummary}.
            </span>
          )}
        </div>
      </ChartCard>

      {/* Footwear Seller Concentration */}
      <ChartCard
        className="chart-card-full"
        title="Footwear Seller Concentration (All 12 Shoe Sellers)"
        subtitle={`Top 2 sellers capture ${formatPct(top2SellerSharePct, { isDecimal: false, decimals: 2 })} of footwear revenue vs ${formatPct(mktTop20SellerPct, { isDecimal: false, decimals: 2 })} for top 20 marketplace sellers`}
        sourceFile="f08_shoes_seller_concentration.csv"
      >
        <div className="charts-grid-2" style={{ marginBottom: 0 }}>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sellerData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <defs>
                  <linearGradient id="shoeSellerGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.48} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.05} />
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
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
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
                            color: '#f97316',
                          },
                          {
                            name: 'Seller Revenue',
                            value: formatExact(row.revenue),
                            color: '#f59e0b',
                          },
                        ];
                      }}
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeSharePct"
                  stroke="#f97316"
                  strokeWidth={2.5}
                  fill="url(#shoeSellerGrad)"
                  dot={{ r: 3.5, fill: '#f97316', strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="table-wrap" style={{ maxHeight: 270, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => toggleSellerSort('rank')}
                    >
                      <span>Rank</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>Seller ID (Click to Copy)</th>
                  <th className="num">
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => toggleSellerSort('revenue')}
                    >
                      <span>Revenue</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th className="num">
                    <button
                      type="button"
                      className="sort-th-btn"
                      onClick={() => toggleSellerSort('cumulativeSharePct')}
                    >
                      <span>Cum. Share</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedSellers.map((s) => (
                  <tr key={s.sellerId}>
                    <td className="tabular-nums">#{s.rank}</td>
                    <td>
                      <CopyableId value={s.sellerId} />
                    </td>
                    <td className="num">{formatExact(s.revenue)}</td>
                    <td className="num">
                      <span className={`badge ${s.rank <= 2 ? 'badge-coral' : 'badge-neutral'}`}>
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
