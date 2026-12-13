import Papa from 'papaparse';

export const CSV_FILES = {
  monthlyRevenue: '01_monthly_revenue.csv',
  topCategories: '02_top_categories.csv',
  categoryShare: '03_category_share.csv',
  statusFunnel: '08_status_funnel.csv',
  newRepeatCustomers: '11_new_repeat_customers.csv',
  rfmSegments: '12_rfm_segments.csv',
  cohortRetention: '13_cohort_retention.csv',
  topSellersConcentration: '15_top_sellers_concentration.csv',
  productPareto: '16_product_pareto.csv',
  freightShareCategory: '17_freight_share_category.csv',
  runningRevenue: '18_running_revenue.csv',
  ordersWithoutReview: '19_orders_without_review.csv',
  suspiciousOrders: '20_suspicious_orders.csv',
  shoesMonthly: 'f01_monthly_shoes.csv',
  shoesPriceFreight: 'f02_shoes_price_freight.csv',
  shoesStates: 'f03_shoes_states.csv',
  shoesReviews: 'f04_shoes_reviews.csv',
  shoesDelivery: 'f05_shoes_delivery.csv',
  shoesWeekdayHour: 'f06_shoes_weekday_hour.csv',
  shoesInstallments: 'f07_shoes_installments.csv',
  shoesSellerConcentration: 'f08_shoes_seller_concentration.csv',
};

/**
 * Fetch and parse a single CSV from /data/ using PapaParse.
 */
export function loadCsv(filename) {
  return new Promise((resolve, reject) => {
    Papa.parse(`/data/${filename}`, {
      download: true,
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors && results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(`Failed to parse ${filename}: ${results.errors[0].message}`));
          return;
        }
        resolve(results.data || []);
      },
      error: (err) => {
        reject(new Error(`Network error loading ${filename}: ${err?.message || err}`));
      },
    });
  });
}

/**
 * Load all aggregated dashboard CSVs in parallel.
 */
export async function loadAllDashboardData() {
  const entries = Object.entries(CSV_FILES);
  const results = await Promise.all(entries.map(([, file]) => loadCsv(file)));
  const dataset = {};
  entries.forEach(([key], idx) => {
    dataset[key] = results[idx];
  });
  return dataset;
}

/**
 * Safely convert a value to a finite number or fallback.
 */
export function toNum(val, fallback = 0) {
  if (val === null || val === undefined || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Format Brazilian Real in compact notation (e.g. R$ 13.22M, R$ 22.97K, R$ 137.04).
 */
export function formatCompactBRL(value) {
  const num = toNum(value, null);
  if (num === null) return '—';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 10_000) {
    return `${sign}R$ ${(abs / 1_000).toFixed(2)}K`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${abs.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }
  return `${sign}R$ ${abs.toFixed(2)}`;
}

/**
 * Format exact Brazilian Real currency with 2 decimals (e.g. R$ 1,233,131.72 or R$ 77.40).
 */
export function formatBRL(value, decimals = 2) {
  const num = toNum(value, null);
  if (num === null) return '—';
  return `R$ ${num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/**
 * Format integer counts with commas (e.g. 96,478).
 */
export function formatCount(value) {
  const num = toNum(value, null);
  if (num === null) return '—';
  return Math.round(num).toLocaleString('en-US');
}

/**
 * Format percentage safely.
 * Pass isDecimal=true when source CSV column is 0..1 (e.g. late_share, retention_share, installment_share).
 * Pass isDecimal=false when source CSV column is already 0..100 (e.g. *_pct columns).
 */
export function formatPct(value, { isDecimal = false, decimals = 2 } = {}) {
  const num = toNum(value, null);
  if (num === null) return '—';
  const pct = isDecimal ? num * 100 : num;
  return `${pct.toFixed(decimals)}%`;
}

/**
 * Format snake_case category names nicely (e.g. health_beauty -> Health Beauty).
 */
export function formatCategory(name) {
  if (!name || typeof name !== 'string') return 'Unknown';
  return name
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Format YYYY-MM or YYYY-MM-DD month string into "Jan 2017" or "Jan '17".
 */
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonthLabel(monthStr, shortYear = true) {
  if (!monthStr || typeof monthStr !== 'string') return '—';
  const parts = monthStr.split('-');
  if (parts.length < 2) return monthStr;
  const year = parts[0];
  const mIdx = Number(parts[1]) - 1;
  const abbr = MONTH_ABBR[mIdx] || parts[1];
  return shortYear ? `${abbr} '${year.slice(-2)}` : `${abbr} ${year}`;
}

export function extractYear(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  return dateStr.slice(0, 4);
}

export const WEEKDAY_ORDER = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export function shortId(id, len = 8) {
  if (!id || typeof id !== 'string') return '—';
  return id.length > len ? `${id.slice(0, len)}…` : id;
}
