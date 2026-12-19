import { formatExactDecimal } from './locale-number';

export interface TokenConfig {
  symbol: string;
  decimals: number;
}

export function formatTokenAmount(
  amount: bigint,
  token: TokenConfig = { symbol: 'USDC', decimals: 6 },
  locale = 'en-US'
): string {
  const decimals = Math.max(0, token.decimals);
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const divisor = 10n ** BigInt(decimals);
  const whole = absolute / divisor;
  const fraction = absolute % divisor;
  let fractionPart = '';
  if (decimals > 0 && fraction !== 0n) {
    const rawFraction = fraction.toString().padStart(decimals, '0');
    fractionPart = whole === 0n ? rawFraction : rawFraction.replace(/0+$/, '');
  }

  return `${negative ? '-' : ''}${formatExactDecimal(whole, fractionPart, locale)} ${token.symbol}`;
}

export function tokenAmountToNumber(
  amount: bigint,
  token: Pick<TokenConfig, 'decimals'> = { decimals: 6 }
): number {
  return Number(amount) / 10 ** token.decimals;
}
