import { describe, expect, it } from 'vitest';
import { formatPriceList, parsePriceList } from './AdminBilling.jsx';

describe('admin price lists', () => {
  it('turns major-unit prices into integer minor units per currency', () => {
    expect(parsePriceList('INR 999, usd 12.50, JPY=1200')).toEqual([
      { currency: 'INR', amountMinor: 99900 },
      { currency: 'USD', amountMinor: 1250 },
      { currency: 'JPY', amountMinor: 1200 },
    ]);
  });

  it('rejects malformed or empty lists', () => {
    expect(() => parsePriceList('999 rupees')).toThrow(/INR 999/);
    expect(() => parsePriceList(' , ')).toThrow(/at least one/);
  });

  it('formats stored prices back for editing', () => {
    expect(formatPriceList([{ currency: 'INR', amountMinor: 99900 }, { currency: 'USD', amountMinor: 1250 }])).toBe('INR 999, USD 12.5');
  });
});
