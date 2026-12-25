import { describe, expect, it } from 'vitest';
import { convertMinorAmount, describePrice, findRate, formatApproxMinor } from './displayCurrency.js';
import { formatMinor } from './money.js';

const inrRates = {
  quoteCurrency: 'INR',
  rates: [
    { baseCurrency: 'EUR', rate: 90.5, rateDate: '2026-12-24', fetchedAt: '2026-12-24T10:00:00.000Z', provider: 'Frankfurter', stale: false },
    { baseCurrency: 'JPY', rate: 0.5567, rateDate: '2026-12-24', fetchedAt: '2026-12-24T10:00:00.000Z', provider: 'Frankfurter', stale: true },
  ],
};

describe('display currency conversion', () => {
  it('converts minor units across currencies with different exponents and rounds to the nearest minor unit', () => {
    expect(convertMinorAmount(102000, 'EUR', 'INR', 90.5)).toBe(9231000);
    expect(convertMinorAmount(1999, 'JPY', 'INR', 0.5567)).toBe(111284);
    expect(convertMinorAmount(333, 'EUR', 'JPY', 1.5)).toBe(5);
    expect(convertMinorAmount(1, 'EUR', 'INR', 0.004)).toBe(0);
  });

  it('rejects unusable amounts and rates', () => {
    expect(convertMinorAmount(10.5, 'EUR', 'INR', 90)).toBeNull();
    expect(convertMinorAmount(100, 'EUR', 'INR', 0)).toBeNull();
    expect(convertMinorAmount(100, 'EUR', 'INR', Number.NaN)).toBeNull();
  });

  it('formats approximate amounts in whole units from 100 upwards', () => {
    expect(formatApproxMinor(9231049, 'INR')).toBe(new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(92310.49));
    expect(formatApproxMinor(4550, 'INR')).toBe(formatMinor(4550, 'INR'));
  });

  it('keeps the original price primary and adds the converted amount with a rate timestamp title', () => {
    const price = describePrice(102000, 'EUR', { displayCurrency: 'INR', rates: inrRates });
    expect(price.original).toBe(formatMinor(102000, 'EUR'));
    expect(price.convertedMinor).toBe(9231000);
    expect(price.converted).toBe(formatApproxMinor(9231000, 'INR'));
    expect(price.title).toContain('1 EUR = 90.5 INR');
    expect(price.title).toContain('2026-12-24');
  });

  it('marks stored fallback rates in the title', () => {
    expect(describePrice(1999, 'JPY', { displayCurrency: 'INR', rates: inrRates }).title).toContain('last stored rate');
  });

  it('shows the original only for the same currency, missing rates, mismatched rates or no preference', () => {
    const original = formatMinor(50000, 'INR');
    expect(describePrice(50000, 'INR', { displayCurrency: 'INR', rates: inrRates })).toMatchObject({ original, converted: null, title: null });
    expect(describePrice(50000, 'GBP', { displayCurrency: 'INR', rates: inrRates }).converted).toBeNull();
    expect(describePrice(50000, 'EUR', { displayCurrency: 'USD', rates: inrRates }).converted).toBeNull();
    expect(describePrice(50000, 'EUR', { displayCurrency: 'INR', rates: null }).converted).toBeNull();
    expect(describePrice(50000, 'EUR', {}).converted).toBeNull();
    expect(describePrice(null, 'EUR', { displayCurrency: 'INR', rates: inrRates })).toMatchObject({ original: '', converted: null });
  });

  it('finds only valid positive rates', () => {
    expect(findRate(inrRates, 'EUR').rate).toBe(90.5);
    expect(findRate({ quoteCurrency: 'INR', rates: [{ baseCurrency: 'EUR', rate: -1 }] }, 'EUR')).toBeNull();
    expect(findRate(undefined, 'EUR')).toBeNull();
  });
});
