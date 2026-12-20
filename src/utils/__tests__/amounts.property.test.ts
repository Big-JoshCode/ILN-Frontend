/**
 * Property-based tests for amount parsing, formatting and yield math (#1506),
 * over token decimals 0-18 and the contract's i128 range.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatFinancialUsd } from '../financial-display';
import { formatTokenAmount } from '../formatTokenAmount';
import { formatAmountFromUnits, getYieldPreview, parseAmountToUnits } from '../invoiceSubmission';
import {
  formatAmountEntryPreview,
  getTokenInputDecimals,
  sanitizeAmountInput,
} from '../token-amount-input';

const I128_MAX = 2n ** 127n - 1n;
const units = fc.bigInt({ min: 0n, max: I128_MAX });
const decimals = fc.integer({ min: 0, max: 18 });
const digits = (minLength: number, maxLength: number) =>
  fc.string({ unit: fc.constantFrom(...'0123456789'), minLength, maxLength });

/** A valid user entry with at most `places` fraction digits. */
const amountEntry = decimals.chain((places) =>
  fc.record({
    places: fc.constant(places),
    whole: digits(1, 20),
    fraction: digits(0, places),
  })
);

const ungroup = (formatted: string) => formatted.replace(/,/g, '');
const toEntry = (whole: string, fraction: string) => (fraction ? `${whole}.${fraction}` : whole);
const normalize = (whole: string, fraction: string) =>
  toEntry(BigInt(whole).toString(), fraction.replace(/0+$/, ''));

describe('amount round-trips', () => {
  it('parse(format(x)) = x', () => {
    fc.assert(
      fc.property(units, decimals, (value, places) => {
        const formatted = ungroup(formatAmountFromUnits(value, places));
        expect(parseAmountToUnits(formatted, places)).toBe(value);
      })
    );
  });

  it('format(parse(input)) = normalized input', () => {
    fc.assert(
      fc.property(amountEntry, ({ places, whole, fraction }) => {
        const parsed = parseAmountToUnits(toEntry(whole, fraction), places)!;
        expect(ungroup(formatAmountFromUnits(parsed, places))).toBe(normalize(whole, fraction));
      })
    );
  });

  it('formats values beyond 2^53 exactly', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 2n ** 53n, max: I128_MAX }), (value) => {
        expect(ungroup(formatAmountFromUnits(value, 0))).toBe(value.toString());
        expect(formatAmountFromUnits(value, 0, 'es').replace(/\./g, '')).toBe(value.toString());
        expect(ungroup(formatTokenAmount(value, { symbol: 'T', decimals: 0 }))).toBe(`${value} T`);
        expect(ungroup(formatFinancialUsd(value, { exact: true }))).toBe(`$${value}`);
      })
    );
  });

  it('shows the largest 18-decimal i128 amount exactly', () => {
    expect(formatAmountFromUnits(I128_MAX, 18)).toBe(
      '170,141,183,460,469,231,731.687303715884105727'
    );
  });

  it('uses the locale decimal separator', () => {
    expect(formatAmountFromUnits(12_345_678_900n, 6, 'es')).toBe('12.345,6789');
  });
});

describe('yield math', () => {
  const rate = fc.integer({ min: 0, max: 5_000 }).map((bps) => (bps / 100).toString());
  const amount = fc.tuple(units, decimals).map(([value, places]) => ({
    places,
    entry: ungroup(formatAmountFromUnits(value, places)),
    value,
  }));

  it('yield + payout = amount', () => {
    fc.assert(
      fc.property(amount, rate, ({ entry, places, value }, discount) => {
        const preview = getYieldPreview(entry, discount, places);
        expect(preview.amountUnits).toBe(value);
        expect(preview.yieldUnits + preview.payoutUnits).toBe(value);
        expect(preview.yieldUnits >= 0n && preview.payoutUnits >= 0n).toBe(true);
      })
    );
  });

  it('never decreases as the amount or the rate grows', () => {
    fc.assert(
      fc.property(units, units, rate, rate, (a, b, r1, r2) => {
        const [small, large] = a < b ? [a, b] : [b, a];
        const [low, high] = Number(r1) < Number(r2) ? [r1, r2] : [r2, r1];
        const yieldOf = (value: bigint, discount: string) =>
          getYieldPreview(value.toString(), discount, 0).yieldUnits;

        expect(yieldOf(small, low) <= yieldOf(large, low)).toBe(true);
        expect(yieldOf(small, low) <= yieldOf(small, high)).toBe(true);
      })
    );
  });
});

describe('invalid input', () => {
  const invalid = fc.oneof(
    fc.string().filter((value) => !/^\s*\d+(\.\d*)?\s*$/.test(value)),
    fc.tuple(digits(1, 10), digits(1, 10)).map(([a, b]) => `-${a}.${b}`),
    fc.tuple(digits(1, 10), digits(19, 25)).map(([a, b]) => `${a}.${b}`)
  );

  it('is rejected by the parser', () => {
    fc.assert(
      fc.property(invalid, decimals, (value, places) => {
        expect(parseAmountToUnits(value, places)).toBeNull();
      })
    );
  });

  it('is sanitized to an idempotent, well-formed entry', () => {
    fc.assert(
      fc.property(fc.string(), decimals, (value, places) => {
        const clean = sanitizeAmountInput(value, places);
        expect(clean).toMatch(new RegExp(`^\\d*(\\.\\d{0,${places}})?$`));
        expect(sanitizeAmountInput(clean, places)).toBe(clean);
      })
    );
  });
});

describe('formatAmountEntryPreview', () => {
  it('pads a valid entry to the token precision without changing its value', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('USDC', 'EURC', 'XLM'),
        digits(1, 20),
        digits(0, 6),
        (symbol, whole, fraction) => {
          const places = getTokenInputDecimals(symbol);
          expect(formatAmountEntryPreview(toEntry(whole, fraction), symbol)).toBe(
            `You entered: ${BigInt(whole)}.${fraction.padEnd(places, '0')} ${symbol}`
          );
        }
      )
    );
  });
});
