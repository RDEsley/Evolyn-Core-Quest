import { describe, expect, it } from 'vitest';
import { formatWalletAmount } from './format-wallet-amount';

describe('formatWalletAmount', () => {
  it.each([
    [102_098, '102.098'],
    [999_999, '999.999'],
    [1_000_000, '1.000.000'],
    [9_999_999, '9.999.999'],
  ])('keeps every wallet digit for %i', (value, expected) => {
    expect(formatWalletAmount(value)).toBe(expected);
  });

  it('formats whole amounts and protects non-finite values', () => {
    expect(formatWalletAmount(12_345.9)).toBe('12.345');
    expect(formatWalletAmount(Number.NaN)).toBe('0');
    expect(formatWalletAmount(Number.POSITIVE_INFINITY)).toBe('0');
  });
});
