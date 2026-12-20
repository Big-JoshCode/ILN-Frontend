'use client';

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/context/ToastContext';
import { useTransaction } from '@/hooks/useTransaction';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { markPaid, type Invoice } from '@/utils/soroban';
import type { TokenConfig } from '@/utils/formatTokenAmount';

interface MarkPaidButtonProps {
  invoice: Invoice;
  walletAddress: string | null;
  onPaid?: (invoice: Invoice) => void;
  compact?: boolean;
  invoiceToken?: TokenConfig;
}

/** Statuses from which the payer may still settle the invoice. */
const PAYABLE_STATUSES = new Set(['Pending', 'Funded']);

/**
 * Payer-only action to settle an invoice (`mark_paid`). Renders nothing unless
 * the connected wallet is the invoice payer and the invoice is still payable —
 * mirroring {@link CancelInvoiceButton}'s role-aware pattern.
 */
export default function MarkPaidButton({
  invoice,
  walletAddress,
  onPaid,
  compact = false,
  invoiceToken,
}: MarkPaidButtonProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const { execute, signingModal } = useTransaction();
  const { addToast, updateToast } = useToast();
  const handleEscape = useCallback(() => {
    if (!isPaying) setOpen(false);
  }, [isPaying]);
  const modalRef = useFocusTrap<HTMLDivElement>(open, handleEscape);

  const canMarkPaid =
    Boolean(walletAddress) &&
    PAYABLE_STATUSES.has(invoice.status) &&
    invoice.payer.toLowerCase() === walletAddress?.toLowerCase();

  if (!canMarkPaid) return null;

  const confirmMarkPaid = async () => {
    if (!walletAddress) return;

    setIsPaying(true);
    const toastId = addToast({
      type: 'pending',
      title: t('moneyFlows.markPaid.pending', { id: invoice.id.toString() }),
      message: t('moneyFlows.common.confirmInWallet'),
    });

    try {
      const tx = await markPaid(walletAddress, invoice.id, invoice.amount);
      const txHash = await execute(tx, {
        expectedAction: 'mark_paid',
        invoiceToken,
        title: t('moneyFlows.markPaid.action'),
      });

      if (!txHash) throw new Error(t('moneyFlows.common.notSubmitted'));

      onPaid?.({ ...invoice, status: 'Paid' });
      updateToast(toastId, {
        type: 'success',
        title: t('moneyFlows.markPaid.successTitle'),
        message: t('moneyFlows.markPaid.successMessage', { id: invoice.id.toString() }),
        txHash,
      });
      setOpen(false);
    } catch (error) {
      updateToast(toastId, {
        type: 'error',
        title: t('moneyFlows.markPaid.failedTitle'),
        message: error instanceof Error ? error.message : t('moneyFlows.markPaid.failedMessage'),
      });
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={
          compact
            ? 'flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-primary transition-colors hover:bg-primary-container/50'
            : 'inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary shadow-sm transition-colors hover:bg-primary/90'
        }
      >
        <span className="material-symbols-outlined text-[18px]">paid</span>
        {t('moneyFlows.markPaid.trigger')}
      </button>

      {open ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mark-paid-title"
            className="w-full max-w-md rounded-2xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl"
          >
            <div className="border-b border-outline-variant/10 p-6">
              <h3
                id="mark-paid-title"
                className="flex items-center gap-2 text-xl font-bold text-primary"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  paid
                </span>
                {t('moneyFlows.markPaid.title')}
              </h3>
            </div>
            <div className="space-y-3 p-6 text-sm text-on-surface-variant">
              <p>{t('moneyFlows.markPaid.description')}</p>
              <p className="rounded-lg bg-surface-container-low px-3 py-2 font-mono text-on-surface">
                {t('moneyFlows.common.invoiceNumber', { id: invoice.id.toString() })}
              </p>
            </div>
            <div className="flex justify-end gap-3 border-t border-outline-variant/10 bg-surface-container-low p-4">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={isPaying}
                className="rounded-lg px-4 py-2 text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-variant/50 disabled:opacity-50"
              >
                {t('moneyFlows.common.goBack')}
              </button>
              <button
                type="button"
                onClick={confirmMarkPaid}
                disabled={isPaying}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {isPaying ? t('moneyFlows.common.submitting') : t('moneyFlows.markPaid.confirm')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {signingModal}
    </>
  );
}
