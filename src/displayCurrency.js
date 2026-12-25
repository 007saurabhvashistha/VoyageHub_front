import { currencyFractionDigits, formatMinor, fromMinorUnits } from './money.js';

// Display-only currency conversion. Stored amounts are never converted: the original price stays
// primary and the converted amount is an approximate secondary figure.
export const DEFAULT_DISPLAY_CURRENCY = 'INR';
export const RATES_STALE_TIME_MS = 60 * 60 * 1000;

/** The rate entry for converting `fromCurrency` into the rates' quote currency, or null. */
export function findRate(rates, fromCurrency) {
  if (!rates?.quoteCurrency || !Array.isArray(rates.rates)) return null;
  const rate = rates.rates.find((entry) => entry.baseCurrency === fromCurrency);
  return rate && Number.isFinite(rate.rate) && rate.rate > 0 ? rate : null;
}

/** Converts an integer minor-unit amount between currencies with a base->quote rate. */
export function convertMinorAmount(amountMinor, fromCurrency, toCurrency, rate) {
  if (!Number.isSafeInteger(amountMinor) || !Number.isFinite(rate) || rate <= 0) return null;
  const converted = Math.round((amountMinor / 10 ** currencyFractionDigits(fromCurrency)) * rate * 10 ** currencyFractionDigits(toCurrency));
  return Number.isSafeInteger(converted) ? converted : null;
}

/** An approximate amount: whole units from 100 upwards, full precision below that. */
export function formatApproxMinor(minor, currency) {
  const major = fromMinorUnits(minor, currency);
  const options = Math.abs(major) >= 100 ? { maximumFractionDigits: 0, minimumFractionDigits: 0 } : {};
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, ...options }).format(major);
}

/**
 * Describes a price for display: `original` is always the stored amount in its own currency;
 * `converted` and `title` are null when no conversion applies (same currency, no rate, no preference).
 */
export function describePrice(amountMinor, currency, { displayCurrency, rates } = {}) {
  const original = amountMinor == null || !currency ? '' : formatMinor(amountMinor, currency);
  const none = { original, converted: null, convertedMinor: null, title: null };
  if (!original || !displayCurrency || displayCurrency === currency || rates?.quoteCurrency !== displayCurrency) return none;
  const rate = findRate(rates, currency);
  if (!rate) return none;
  const convertedMinor = convertMinorAmount(Number(amountMinor), currency, displayCurrency, rate.rate);
  if (convertedMinor == null) return none;
  const fetched = rate.fetchedAt ? new Date(rate.fetchedAt) : null;
  const fetchedText = fetched && !Number.isNaN(fetched.getTime()) ? `, updated ${fetched.toLocaleString()}` : '';
  return {
    original,
    converted: formatApproxMinor(convertedMinor, displayCurrency),
    convertedMinor,
    title: `Approximate, for display only. 1 ${currency} = ${rate.rate} ${displayCurrency} (rate date ${rate.rateDate}${fetchedText}${rate.stale ? ', last stored rate' : ''}). The price is set in ${currency}.`,
  };
}
