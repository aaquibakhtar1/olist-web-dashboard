export const BRL_TO_INR = 16;

export const CURRENCIES = {
  INR: {
    code: 'INR',
    symbol: '₹',
    label: 'INR',
    locale: 'en-IN',
  },
  BRL: {
    code: 'BRL',
    symbol: 'R$',
    label: 'BRL',
    locale: 'en-US',
  },
};

function toFiniteNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

/**
 * Convert a raw BRL amount (from CSV) into the active display currency.
 */
export function convertFromBRL(brlValue, currency = 'INR') {
  const num = toFiniteNumber(brlValue);
  if (num === null) return null;
  return currency === 'INR' ? num * BRL_TO_INR : num;
}

/**
 * Standardized compact currency formatter for KPI cards and large-number summaries.
 * - INR: Indian numbering system (₹21.15 Cr, ₹1.58 Cr, ₹9.80 L, ₹1,238)
 * - BRL: Consistent compact format (R$ 13.22M, R$ 987.8K, R$ 77.40)
 */
export function formatCompactCurrency(brlValue, currency = 'INR') {
  const val = convertFromBRL(brlValue, currency);
  if (val === null) return '—';

  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';

  if (currency === 'INR') {
    if (abs === 0) return '₹0';
    if (abs >= 10_000_000) {
      return `${sign}₹${(abs / 10_000_000).toFixed(2)} Cr`;
    }
    if (abs >= 100_000) {
      return `${sign}₹${(abs / 100_000).toFixed(2)} L`;
    }
    if (abs >= 1_000) {
      return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
    }
    return `${sign}₹${Math.round(abs)}`;
  }

  // BRL compact mode: consistent 2 decimals for M, 1 decimal for K, 2 decimals below 1,000
  if (abs === 0) return 'R$ 0.00';
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${(abs / 1_000).toFixed(1)}K`;
  }
  return `${sign}R$ ${abs.toFixed(2)}`;
}

/**
 * Standardized exact currency formatter for tooltips, tables, and unit prices.
 * - INR: Indian comma grouping, whole rupees (₹1,238, ₹1,97,30,108)
 * - BRL: US comma grouping with 2 decimals (R$ 77.40, R$ 1,233,131.72)
 */
export function formatExactCurrency(brlValue, currency = 'INR') {
  const val = convertFromBRL(brlValue, currency);
  if (val === null) return '—';

  if (currency === 'INR') {
    const rounded = Math.round(val);
    const sign = rounded < 0 ? '-' : '';
    return `${sign}₹${Math.abs(rounded).toLocaleString('en-IN')}`;
  }

  const sign = val < 0 ? '-' : '';
  return `${sign}R$ ${Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Concise currency formatter for chart X/Y axis ticks.
 */
export function formatAxisCurrency(brlValue, currency = 'INR') {
  const val = convertFromBRL(brlValue, currency);
  if (val === null) return '';

  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';

  if (currency === 'INR') {
    if (abs === 0) return '₹0';
    if (abs >= 10_000_000) {
      return `${sign}₹${(abs / 10_000_000).toFixed(1)} Cr`;
    }
    if (abs >= 100_000) {
      return `${sign}₹${(abs / 100_000).toFixed(1)} L`;
    }
    return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
  }

  if (abs === 0) return 'R$ 0';
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${(abs / 1_000).toFixed(0)}K`;
  }
  return `${sign}R$ ${Math.round(abs)}`;
}
