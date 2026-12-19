import React, { useEffect, useRef, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { DecodedTransaction } from '@/utils/decodeTransaction';
import {
  findTransactionPatternMismatches,
  getTransactionArgumentSchemas,
  type ExpectedTransactionAction,
  type TransactionArgumentSchema,
  type TransactionPreviewContext,
} from '@/utils/transactionPattern';
import { formatTokenAmount } from '@/utils/formatTokenAmount';
import { formatStroopsAsXlm } from '@/utils/fees';
import { formatDueDate } from '@/utils/dates';
import { formatBpsPercent } from '@/utils/locale-number';

interface TransactionPreviewModalProps {
  decoded: DecodedTransaction | null;
  expectedAction?: ExpectedTransactionAction;
  rawXdr: string;
  previewContext?: TransactionPreviewContext;
  onConfirm: () => void;
  onCancel: () => void;
}

function truncateAddress(addr: string): string {
  if (addr.length <= 20) return addr;
  return `${addr.slice(0, 8)}...${addr.slice(-6)}`;
}

/** A technical value: browser translation must leave it intact. */
function technical(value: string): ReactNode {
  return <span translate="no">{value}</span>;
}

function truncateValue(val: string, t: TFunction): ReactNode {
  if (val.length <= 40) return technical(val);
  return technical(
    t('moneyFlows.preview.truncated', { value: val.slice(0, 30), count: val.length })
  );
}

function formatUtcTimestamp(value: string, locale?: string): string {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || Number.isNaN(new Date(timestamp * 1000).getTime())) {
    return value;
  }
  // A named month cannot be misread as day/month in any locale.
  return formatDueDate(timestamp, locale, { dateStyle: 'medium' });
}

function formatBps(value: string, locale: string): string {
  const basisPoints = Number(value);
  if (!Number.isFinite(basisPoints)) return value;
  return `${formatBpsPercent(basisPoints, locale)} (${value} bps)`;
}

function formatArgumentValue(
  value: string,
  schema: TransactionArgumentSchema | undefined,
  previewContext: TransactionPreviewContext | undefined,
  t: TFunction,
  locale = 'en'
): ReactNode {
  if (!schema) return truncateValue(value, t);

  switch (schema.kind) {
    case 'account':
      if (
        previewContext?.walletAddress &&
        value.toLowerCase() === previewContext.walletAddress.toLowerCase()
      ) {
        return technical(t('moneyFlows.preview.you', { address: truncateAddress(value) }));
      }
      return technical(truncateAddress(value));
    case 'invoiceId':
      return technical(`#${value}`);
    case 'tokenAmount':
      try {
        return technical(
          formatTokenAmount(
            BigInt(value),
            previewContext?.invoiceToken ?? { symbol: 'USDC', decimals: 6 },
            locale
          )
        );
      } catch {
        return truncateValue(value, t);
      }
    case 'bps':
      return technical(formatBps(value, locale));
    case 'timestamp':
      return technical(formatUtcTimestamp(value, locale));
    case 'hash':
    case 'text':
    case 'number':
    case 'boolean':
    case 'other':
      return truncateValue(value, t);
  }
}

export default function TransactionPreviewModal({
  decoded,
  expectedAction,
  rawXdr,
  previewContext,
  onConfirm,
  onCancel,
}: TransactionPreviewModalProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmBtnRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  const patternMismatches = findTransactionPatternMismatches(decoded, expectedAction);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-preview-title"
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-outline-variant/10 bg-surface-container-lowest px-6 py-4 z-10">
          <h3 id="tx-preview-title" className="flex items-center gap-2 text-lg font-bold">
            <span className="material-symbols-outlined text-amber-500">visibility</span>
            {t('moneyFlows.preview.title')}
          </h3>
          <button
            onClick={onCancel}
            aria-label={t('moneyFlows.preview.cancelTransaction')}
            className="p-2 hover:bg-surface-variant/20 rounded-full text-on-surface-variant"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {patternMismatches.length > 0 && (
            <div
              className="rounded-xl border-2 border-error/50 bg-error-container/70 px-4 py-3 flex items-start gap-3"
              role="alert"
            >
              <span className="material-symbols-outlined text-error mt-0.5">warning</span>
              <div>
                <p className="text-sm font-bold text-on-error-container">
                  {t('moneyFlows.preview.suspicious')}
                </p>
                <p className="text-xs text-on-error-container mt-1">
                  <Trans
                    i18nKey="moneyFlows.preview.suspiciousBody"
                    values={{ action: expectedAction }}
                    components={{ v: <span translate="no" /> }}
                  />
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-on-error-container">
                  {patternMismatches.map(({ key, values }) => (
                    <li key={key}>
                      <Trans
                        i18nKey={key}
                        values={values}
                        components={{ v: <span translate="no" /> }}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {!decoded && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 flex items-start gap-3">
              <span className="material-symbols-outlined text-amber-600 mt-0.5">warning</span>
              <div>
                <p className="text-sm font-semibold text-amber-800">
                  {t('moneyFlows.preview.undecodedTitle')}
                </p>
                <p className="text-xs text-amber-700 mt-1">
                  {t('moneyFlows.preview.undecodedBody')}
                </p>
              </div>
            </div>
          )}

          {decoded && (
            <>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-on-surface-variant">
                    {t('moneyFlows.preview.sourceAccount')}
                  </span>
                  <span
                    translate="no"
                    className="font-mono text-xs text-on-surface"
                    title={decoded.sourceAccount}
                  >
                    {truncateAddress(decoded.sourceAccount)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-on-surface-variant">{t('moneyFlows.preview.fee')}</span>
                  <span translate="no" className="font-mono text-xs text-on-surface">
                    {formatStroopsAsXlm(decoded.fee, locale)} ({decoded.fee} stroops)
                  </span>
                </div>
              </div>

              <div className="border-t border-outline-variant/10 pt-4">
                <h4 className="text-sm font-bold mb-3">
                  {t('moneyFlows.preview.operations', { count: decoded.operations.length })}
                </h4>

                <div className="space-y-4">
                  {decoded.operations.map((op, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-outline-variant/20 bg-surface-container-low p-4 space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="bg-primary/10 text-primary px-2 py-0.5 rounded text-xs font-bold">
                          #{i + 1}
                        </span>
                        <span translate="no" className="font-bold text-sm text-on-surface">
                          {op.functionName}
                        </span>
                      </div>

                      {op.contract && (
                        <div className="flex items-start gap-2 text-xs">
                          <span className="text-on-surface-variant shrink-0">
                            {t('moneyFlows.preview.contract')}
                          </span>
                          <span
                            translate="no"
                            className="font-mono text-on-surface break-all"
                            title={op.contract}
                          >
                            {truncateAddress(op.contract)}
                          </span>
                        </div>
                      )}

                      {op.args.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-xs font-semibold text-on-surface-variant">
                            {t('moneyFlows.preview.arguments')}
                          </span>
                          {op.args.map((arg, j) => {
                            const schemas = expectedAction
                              ? getTransactionArgumentSchemas(expectedAction, op.args.length)
                              : [];
                            const schema = schemas[j];
                            const displayValue = formatArgumentValue(
                              arg.value,
                              schema,
                              previewContext,
                              t,
                              locale
                            );

                            return (
                              <div key={j} className="flex items-start gap-2 pl-2 text-xs">
                                <span className="text-on-surface-variant shrink-0 min-w-[40px]">
                                  {schema ? (
                                    t(`moneyFlows.preview.args.${schema.name}`)
                                  ) : (
                                    <span translate="no">{arg.name}</span>
                                  )}
                                  :
                                </span>
                                <span
                                  translate="no"
                                  className="text-on-surface-variant shrink-0 bg-surface-variant/50 px-1 rounded"
                                >
                                  {arg.type}
                                </span>
                                <details className="min-w-0">
                                  <summary className="cursor-pointer font-mono text-on-surface break-all">
                                    {displayValue}
                                  </summary>
                                  <pre className="mt-1 whitespace-pre-wrap break-all font-mono text-[10px] text-on-surface-variant">
                                    {t('moneyFlows.preview.raw')}{' '}
                                    <span translate="no">{arg.value}</span>
                                  </pre>
                                </details>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="border-t border-outline-variant/10 pt-4">
            <details className="group">
              <summary className="cursor-pointer text-xs text-on-surface-variant hover:text-on-surface transition-colors">
                {t('moneyFlows.preview.rawXdr')}
              </summary>
              <div className="mt-2 rounded-lg bg-surface-container-low p-3 overflow-x-auto">
                <pre
                  translate="no"
                  className="text-[10px] font-mono text-on-surface-variant whitespace-pre-wrap break-all"
                >
                  {rawXdr}
                </pre>
              </div>
            </details>
          </div>

          <div className="rounded-xl border border-outline-variant/10 bg-surface-container-low px-4 py-3">
            <p className="text-xs text-on-surface-variant">
              <span className="font-semibold text-on-surface">
                {t('moneyFlows.preview.securityLabel')}
              </span>{' '}
              {t('moneyFlows.preview.securityBody')}
            </p>
          </div>
        </div>

        <div className="sticky bottom-0 flex justify-end gap-3 border-t border-outline-variant/10 bg-surface-container-low px-6 py-4">
          <button
            onClick={onCancel}
            className="rounded-xl px-5 py-2.5 text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-variant/50"
          >
            {t('moneyFlows.common.cancel')}
          </button>
          <button
            ref={confirmBtnRef}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-on-primary transition-colors hover:bg-primary/90"
          >
            <span className="material-symbols-outlined text-[18px]">check</span>
            {t('moneyFlows.preview.sign')}
          </button>
        </div>
      </div>
    </div>
  );
}
