import { describe, expect, it } from 'vitest';
import { formatWalletAmount } from './format-wallet-amount';

describe('formatWalletAmount', () => {
  it.each([
    [999, '999'],
    [1_000, '1\u00A0000'],
    [12_345, '12\u00A0345'],
    [100_000, '100\u00A0000'],
    [999_999, '999\u00A0999'],
    [1_000_000, '1\u00A0000\u00A0000'],
    [12_345_678, '12\u00A0345\u00A0678'],
  ])('keeps every wallet digit for %i', (value, expected) => {
    expect(formatWalletAmount(value)).toBe(expected);
  });

  it('formats whole amounts and protects non-finite values', () => {
    expect(formatWalletAmount(12_345.9)).toBe('12\u00A0345');
    expect(formatWalletAmount(Number.NaN)).toBe('0');
    expect(formatWalletAmount(Number.POSITIVE_INFINITY)).toBe('0');
  });
});
