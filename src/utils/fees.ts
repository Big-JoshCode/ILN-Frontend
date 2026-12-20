import { BASE_FEE } from '@stellar/stellar-sdk';
import { getRpcClient } from './rpc-client';

/**
 * Adaptive transaction inclusion fee helper (#1486).
 *
 * Reads `getFeeStats` and picks the Soroban inclusion fee p70, bounded by a
 * floor (BASE_FEE) and a hard cap. Results are cached briefly so a burst of
 * transaction builds does not hammer the RPC endpoint. A fee-stats failure
 * falls back to {@link FEE_FALLBACK_STROOPS}.
 */

/** Minimum inclusion fee in stroops (the network base fee). */
export const FEE_FLOOR_STROOPS = Number(BASE_FEE) || 100;
/** Maximum inclusion fee in stroops (0.1 XLM) to avoid overpaying. */
export const FEE_CAP_STROOPS = 1_000_000;
/** Fallback inclusion fee when fee stats cannot be read. */
export const FEE_FALLBACK_STROOPS = 10_000;
/** Percentile of the Soroban inclusion fee distribution we target. */
export const FEE_TARGET_PERCENTILE = 'p70';
/** How long a fetched fee estimate is reused. */
export const FEE_CACHE_TTL_MS = 30_000;
/** Stroops per XLM. */
export const STROOPS_PER_XLM = 10_000_000;

export interface FeeStatsLike {
  sorobanInclusionFee?: Record<string, string | number | undefined>;
}

/** Clamp a raw stroop fee into the configured floor/cap range. */
export function boundInclusionFee(raw: number): number {
  if (!Number.isFinite(raw)) return FEE_FALLBACK_STROOPS;
  return Math.min(FEE_CAP_STROOPS, Math.max(FEE_FLOOR_STROOPS, Math.round(raw)));
}

/** Pick the inclusion fee from a `getFeeStats` response, within floor and cap. */
export function pickInclusionFeeFromStats(stats: FeeStatsLike | null | undefined): number {
  const distribution = stats?.sorobanInclusionFee;
  const preferred = Number(distribution?.[FEE_TARGET_PERCENTILE]);
  if (Number.isFinite(preferred) && preferred > 0) {
    return boundInclusionFee(preferred);
  }
  const mode = Number(distribution?.mode);
  if (Number.isFinite(mode) && mode > 0) {
    return boundInclusionFee(mode);
  }
  return FEE_FALLBACK_STROOPS;
}

let cachedFee: { value: string; timestamp: number } | null = null;

/** Returns the inclusion fee in stroops as a string for TransactionBuilder. */
export async function getInclusionFee(): Promise<string> {
  const now = Date.now();
  if (cachedFee && now - cachedFee.timestamp < FEE_CACHE_TTL_MS) {
    return cachedFee.value;
  }

  let value: string;
  try {
    const stats = await getRpcClient().getFeeStats();
    value = String(pickInclusionFeeFromStats(stats as FeeStatsLike));
  } catch {
    value = String(FEE_FALLBACK_STROOPS);
  }

  cachedFee = { value, timestamp: now };
  return value;
}

/** Clears the cached fee estimate (used by tests). */
export function clearInclusionFeeCache(): void {
  cachedFee = null;
}

/** Formats a stroop amount as XLM for transaction previews. */
export function formatStroopsAsXlm(stroops: string, locale = 'en-US'): string {
  let amount: bigint;
  try {
    amount = BigInt(stroops);
  } catch {
    return `${stroops} stroops`;
  }
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const divisor = BigInt(STROOPS_PER_XLM);
  const whole = absolute / divisor;
  const fraction = absolute % divisor;
  const fractionPart =
    fraction === 0n ? '' : fraction.toString().padStart(7, '0').replace(/0+$/, '');
  const wholeText = whole.toLocaleString(locale);
  const decimal = fractionPart ? `${wholeText}.${fractionPart}` : wholeText;
  return `${negative ? '-' : ''}${decimal} XLM`;
}
