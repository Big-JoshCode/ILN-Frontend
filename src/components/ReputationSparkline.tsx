'use client';

/**
 * Shows the payer's current reputation score. The 30-day trend needs indexed reputation
 * events, which the indexer does not expose yet (#1462), so the sparkline shows an honest
 * "Not enough history" state instead of a flat, fabricated line.
 */
export default function ReputationSparkline({
  payerAddress: _payerAddress,
  currentScore,
}: {
  payerAddress: string;
  currentScore: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-col items-start">
        <div className="text-sm text-on-surface-variant">Reputation</div>
        <div className="text-lg font-bold text-on-surface">{Math.round(currentScore ?? 0)}</div>
      </div>

      <div className="text-xs text-on-surface-variant">Not enough history</div>
    </div>
  );
}
