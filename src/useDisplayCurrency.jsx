import { useQuery } from '@tanstack/react-query';
import { getDisplayPreferences, getExchangeRates } from './api.js';
import { describePrice, RATES_STALE_TIME_MS } from './displayCurrency.js';

export const displayPreferencesKey = ['display-preferences'];

/** The signed-in user's display currency and the latest rates into it (cached for an hour). */
export function useDisplayCurrency() {
  const preferences = useQuery({ queryKey: displayPreferencesKey, queryFn: getDisplayPreferences, staleTime: RATES_STALE_TIME_MS });
  const displayCurrency = preferences.data?.preferences?.displayCurrency ?? null;
  const rates = useQuery({
    queryKey: ['exchange-rates', displayCurrency],
    queryFn: () => getExchangeRates(displayCurrency),
    enabled: Boolean(displayCurrency),
    staleTime: RATES_STALE_TIME_MS,
  });
  return { displayCurrency, rates: rates.data ?? null, supportedCurrencies: preferences.data?.supportedCurrencies ?? [] };
}

/** A price in its original currency, followed by "(≈ converted)" in the user's display currency when a rate exists. */
export function Price({ amountMinor, currency, suffix = '', className = '' }) {
  const { displayCurrency, rates } = useDisplayCurrency();
  const price = describePrice(amountMinor, currency, { displayCurrency, rates });
  return (
    <span className={`price-display ${className}`.trim()} title={price.title ?? undefined}>
      {price.original}{suffix}
      {price.converted && <span className="price-converted"> (≈ {price.converted})</span>}
    </span>
  );
}

/** An offer's headline price: per room per night for hotel offers, total for packages. */
export function OfferPrice({ offer, className = '' }) {
  return offer.kind === 'hotel_room'
    ? <Price amountMinor={offer.ratePerNightMinor} currency={offer.currency} suffix=" / room / night" className={className} />
    : <Price amountMinor={offer.totalMinor} currency={offer.currency} className={className} />;
}
