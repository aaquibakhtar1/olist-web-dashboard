import { useCallback, useMemo, useState } from 'react';
import {
  BRL_TO_INR,
  CURRENCIES,
  convertFromBRL,
  formatAxisCurrency,
  formatCompactCurrency,
  formatExactCurrency,
} from '../utils/currency';
import { CurrencyContext } from './useCurrency';

export function CurrencyProvider({ children }) {
  const [currency, setCurrency] = useState('INR');

  const formatCompact = useCallback(
    (brlValue) => formatCompactCurrency(brlValue, currency),
    [currency]
  );

  const formatExact = useCallback(
    (brlValue) => formatExactCurrency(brlValue, currency),
    [currency]
  );

  const formatAxis = useCallback(
    (brlValue) => formatAxisCurrency(brlValue, currency),
    [currency]
  );

  const convert = useCallback(
    (brlValue) => convertFromBRL(brlValue, currency),
    [currency]
  );

  const value = useMemo(
    () => ({
      currency,
      setCurrency,
      currencyMeta: CURRENCIES[currency],
      rate: BRL_TO_INR,
      convert,
      formatCompact,
      formatExact,
      formatAxis,
    }),
    [currency, convert, formatCompact, formatExact, formatAxis]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}
