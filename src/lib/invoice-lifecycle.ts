/**
 * Pure helpers for invoice lifecycle gating. They take times and ledgers as
 * arguments so callers can pass chain values (latest ledger close time, ledger
 * sequence) instead of the browser clock.
 */

/** True when an unfunded invoice's due date has passed on the ledger clock. */
export function isPastDue(dueDateSeconds: bigint | number, ledgerCloseTimeSeconds: number): boolean {
  return ledgerCloseTimeSeconds > Number(dueDateSeconds);
}

/**
 * True once a dispute opened at `disputeLedger` has been open for at least
 * `timeoutLedgers`. Mirrors the contract's time-gate for `auto_resolve_dispute`.
 */
export function isAutoResolveEligible(
  disputeLedger: number,
  timeoutLedgers: number,
  currentLedger: number
): boolean {
  return currentLedger >= disputeLedger + timeoutLedgers;
}

/** Ledgers left before a dispute becomes auto-resolvable (0 when eligible). */
export function ledgersUntilAutoResolve(
  disputeLedger: number,
  timeoutLedgers: number,
  currentLedger: number
): number {
  return Math.max(0, disputeLedger + timeoutLedgers - currentLedger);
}
