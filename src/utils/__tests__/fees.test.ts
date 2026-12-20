import { describe, expect, it } from 'vitest';
import {
  FEE_CAP_STROOPS,
  FEE_FALLBACK_STROOPS,
  FEE_FLOOR_STROOPS,
  boundInclusionFee,
  formatStroopsAsXlm,
  pickInclusionFeeFromStats,
} from '../fees';

describe('adaptive inclusion fee (#1486)', () => {
  it('picks the p70 Soroban inclusion fee', () => {
    const stats = {
      sorobanInclusionFee: { p70: '500', mode: '300' },
    };
    expect(pickInclusionFeeFromStats(stats)).toBe(500);
  });

  it('keeps the fee within the floor and cap', () => {
    expect(boundInclusionFee(1)).toBe(FEE_FLOOR_STROOPS);
    expect(boundInclusionFee(999_999_999)).toBe(FEE_CAP_STROOPS);
    expect(boundInclusionFee(FEE_CAP_STROOPS + 1)).toBe(FEE_CAP_STROOPS);
  });

  it('falls back to the documented default when fee stats are unavailable', () => {
    expect(pickInclusionFeeFromStats(null)).toBe(FEE_FALLBACK_STROOPS);
    expect(pickInclusionFeeFromStats({})).toBe(FEE_FALLBACK_STROOPS);
    expect(
      pickInclusionFeeFromStats({ sorobanInclusionFee: { p70: 'not-a-number' } })
    ).toBe(FEE_FALLBACK_STROOPS);
  });

  it('formats stroops as XLM for the transaction preview', () => {
    expect(formatStroopsAsXlm('100')).toBe('0.00001 XLM');
    expect(formatStroopsAsXlm('10000000')).toBe('1 XLM');
    expect(formatStroopsAsXlm('15000000')).toBe('1.5 XLM');
  });
});
