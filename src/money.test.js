import { describe, expect, it } from 'vitest';
import { currencyFractionDigits, fromMinorUnits, toMinorUnits } from './money.js';

describe('money', () => {
  it('uses the currency minor unit', () => {
    expect(currencyFractionDigits('INR')).toBe(2);
    expect(currencyFractionDigits('JPY')).toBe(0);
    expect(currencyFractionDigits('BHD')).toBe(3);
  });

  it('converts to and from minor units without float drift', () => {
    expect(toMinorUnits('1234.56', 'INR')).toBe(123456);
    expect(toMinorUnits(0.1 + 0.2, 'USD')).toBe(30);
    expect(toMinorUnits(1500, 'JPY')).toBe(1500);
    expect(fromMinorUnits(123456, 'INR')).toBe(1234.56);
  });
});
