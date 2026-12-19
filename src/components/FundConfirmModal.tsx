import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useWallet } from '@/context/WalletContext';
import { useTransaction } from '@/hooks/useTransaction';
import { Trans, useTranslation } from 'react-i18next';
import TokenSelector, { TokenAmount } from './TokenSelector';
import { useApprovedTokens } from '@/hooks/useApprovedTokens';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import {
  buildApproveTokenTransaction,
  fundInvoice,
  getTokenAllowance,
  Invoice,
  InvoiceStateChangedError,
  preflightInvoiceState,
  submitSignedTransaction,
} from '@/utils/soroban';
import { formatTokenAmount, calculateYield } from '@/utils/format';
import { PayerScoreResult } from '@/utils/soroban';
import { formatBpsPercent } from '@/utils/locale-number';
import { fetchProtocolParameters } from '@/utils/governance';
import FieldTooltip from './FieldTooltip';
import { trackFunnelStep } from '@/lib/funnel-tracking';

type FundingStep = 'approve' | 'fund';

interface FundConfirmModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onSuccess: () => void;
  payerScore?: PayerScoreResult | null;
}

export default function FundConfirmModal({
  invoice,
  onClose,
  onSuccess,
  payerScore,
}: FundConfirmModalProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;
  const { address } = useWallet();
  const { execute, loading: txLoading, signingModal } = useTransaction();
  const isApproving = txLoading; // or more specific state if needed
  const isFunding = txLoading;
  const { tokens, tokenMap, defaultToken } = useApprovedTokens();
  const [isCheckingAllowance, setIsCheckingAllowance] = useState(true);
  const [allowance, setAllowance] = useState<bigint | null>(null);
  const [fundingError, setFundingError] = useState<string | null>(null);
  const [faqExpanded, setFaqExpanded] = useState(false);
  const defaultSelectedTokenId = invoice?.token ?? defaultToken?.contractId ?? null;
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(defaultSelectedTokenId);
  const selectedTokenIdToUse = selectedTokenId ?? defaultSelectedTokenId;
  const [renderedAtSeconds] = useState(() => Date.now() / 1000);
  const [protocolFeeBps, setProtocolFeeBps] = useState<number | null>(null);
  const modalRef = useFocusTrap<HTMLDivElement>(true, onClose);

  const selectedToken = useMemo(() => {
    return selectedTokenIdToUse ? tokenMap.get(selectedTokenIdToUse) || null : null;
  }, [selectedTokenIdToUse, tokenMap]);

  const isTokenMismatch = !!(
    invoice &&
    selectedTokenIdToUse &&
    invoice.token &&
    selectedTokenIdToUse !== invoice.token
  );

  const selectedInvoiceToken = invoice
    ? (tokenMap.get(invoice.token ?? defaultToken?.contractId ?? '') ?? defaultToken ?? null)
    : null;

  const refreshAllowance = useCallback(
    async (inv: Invoice, walletAddress: string) => {
      setIsCheckingAllowance(true);
      setFundingError(null);

      try {
        const nextAllowance = await getTokenAllowance({
          owner: walletAddress,
          tokenId: inv.token ?? defaultToken?.contractId,
        });
        setAllowance(nextAllowance);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : t('moneyFlows.fund.allowanceFailed');
        setFundingError(message);
      } finally {
        setIsCheckingAllowance(false);
      }
    },
    [defaultToken, t]
  );

  useEffect(() => {
    let mounted = true;
    fetchProtocolParameters()
      .then((p) => {
        if (mounted) setProtocolFeeBps(p.feeRateBps ?? 0);
      })
      .catch(() => {
        if (mounted) setProtocolFeeBps(0);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!invoice || !address) return;
    trackFunnelStep('lp_funding', 'started', {
      token: selectedToken?.symbol ?? 'USDC',
      invoiceId: invoice.id.toString(),
    });
    const inv = invoice;
    const walletAddress = address;

    async function fetchAllowance() {
      await refreshAllowance(inv, walletAddress);
    }

    void fetchAllowance();
  }, [address, refreshAllowance, invoice, selectedToken?.symbol]);

  if (!invoice) return null;

  const requiredAmount = invoice.amount;
  const needsApproval = allowance === null || allowance < requiredAmount;
  const currentStep: FundingStep =
    allowance !== null && allowance >= requiredAmount ? 'fund' : 'approve';

  const approveToken = async () => {
    if (!address || !selectedInvoiceToken) return;
    setFundingError(null);
    trackFunnelStep('lp_funding', 'allowance_requested', {
      token: selectedToken?.symbol || 'token',
    });

    const result = await execute(
      async (signTx) => {
        const tx = await buildApproveTokenTransaction({
          owner: address,
          amount: invoice.amount,
          tokenId: selectedTokenId || invoice.token || '',
        });
        return submitSignedTransaction({ tx, signTx });
      },
      {
        expectedAction: 'approve',
        invoiceToken: selectedToken ?? selectedInvoiceToken ?? undefined,
        title: t('moneyFlows.fund.approvingTitle', {
          symbol: selectedToken?.symbol || t('moneyFlows.common.token'),
        }),
        pendingMessage: t('moneyFlows.common.waitingSignature'),
        successTitle: t('moneyFlows.fund.approvedTitle', {
          symbol: selectedToken?.symbol || t('moneyFlows.common.token'),
        }),
        successMessage: t('moneyFlows.fund.approvedMessage', {
          amount: formatTokenAmount(invoice.amount, selectedToken || selectedInvoiceToken!, locale),
        }),
      }
    );

    if (!result.ok) {
      if (result.kind !== 'cancelled') {
        trackFunnelStep('lp_funding', 'failed', {
          step: 'approve',
          reason: result.error,
        });
        setFundingError(result.error);
      }
      return;
    }

    trackFunnelStep('lp_funding', 'allowance_approved', {
      token: selectedToken?.symbol || 'token',
    });
    setAllowance(invoice.amount);
  };

  const confirmFunding = async () => {
    if (!address) return;
    setFundingError(null);
    trackFunnelStep('lp_funding', 'deposit_sign_requested', {
      token: selectedToken?.symbol || 'token',
      invoiceId: invoice.id.toString(),
    });

    let preflightedInvoice: Invoice;
    try {
      preflightedInvoice = await preflightInvoiceState(invoice);
    } catch (err) {
      const message = err instanceof Error ? err.message : t('moneyFlows.fund.verifyFailed');
      trackFunnelStep('lp_funding', 'failed', { step: 'preflight', reason: message });
      setFundingError(message);
      if (err instanceof InvoiceStateChangedError) {
        onSuccess();
      }
      return;
    }

    const result = await execute(
      async (signTx) => {
        const tx = await fundInvoice(address, invoice.id, { preflightedInvoice });
        return submitSignedTransaction({ tx, signTx });
      },
      {
        expectedAction: 'fund_invoice',
        invoiceToken: selectedToken ?? selectedInvoiceToken ?? undefined,
        title: t('moneyFlows.fund.funding'),
        pendingMessage: t('moneyFlows.common.waitingSignature'),
        successTitle: t('moneyFlows.fund.fundedTitle'),
        successMessage: t('moneyFlows.fund.fundedMessage'),
      }
    );

    if (result.ok) {
      trackFunnelStep('lp_funding', 'completed', {
        token: selectedToken?.symbol || 'token',
        invoiceId: invoice.id.toString(),
      });
      onSuccess();
    } else if (result.kind !== 'cancelled') {
      trackFunnelStep('lp_funding', 'failed', {
        step: 'fund',
        reason: result.error,
      });
      setFundingError(result.error);
    }
  };

  const tokenSymbol = selectedInvoiceToken?.symbol ?? 'USDC';

  return (
    <div
      ref={modalRef}
      className="fixed inset-0 z-[100] flex flex-col bg-surface-container-lowest overflow-y-auto animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      {signingModal}
      {/* Header with Step Tracker */}
      <div className="sticky top-0 bg-surface-container-low border-b border-surface-dim z-10 px-6 py-4 flex items-center justify-between">
        <h4 id="modal-title" className="text-xl font-bold">
          {t('moneyFlows.fund.title', { id: invoice.id.toString() })}
        </h4>

        {needsApproval && (
          <div className="flex items-center gap-4">
            <div
              className={`flex items-center gap-2 ${
                currentStep === 'approve' ? 'text-primary' : 'text-on-surface-variant line-through'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                  currentStep === 'approve'
                    ? 'bg-primary text-surface-container-lowest'
                    : 'bg-surface-variant text-on-surface-variant'
                }`}
              >
                1
              </div>
              <span className="text-sm font-bold">{t('moneyFlows.fund.stepApprove')}</span>
            </div>
            <div className="w-12 h-px bg-surface-variant"></div>
            <div
              className={`flex items-center gap-2 ${
                currentStep === 'fund' ? 'text-primary' : 'text-on-surface-variant opacity-50'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                  currentStep === 'fund'
                    ? 'bg-primary text-surface-container-lowest'
                    : 'bg-surface-variant text-on-surface-variant'
                }`}
              >
                2
              </div>
              <span className="text-sm font-bold">{t('moneyFlows.fund.stepFund')}</span>
            </div>
          </div>
        )}
        {!needsApproval && (
          <div className="flex items-center gap-2 text-primary">
            <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold bg-primary text-surface-container-lowest">
              ✓
            </div>
            <span className="text-sm font-bold">{t('moneyFlows.fund.allowanceSufficient')}</span>
          </div>
        )}

        <button
          onClick={onClose}
          className="p-2 hover:bg-surface-variant/20 rounded-full text-on-surface-variant"
          aria-label={t('moneyFlows.common.close')}
        >
          <span className="material-symbols-outlined shrink-0">close</span>
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl bg-surface-container-lowest">
          <div className="mb-6 space-y-4">
            <TokenSelector
              label={t('moneyFlows.fund.tokenLabel')}
              value={selectedTokenId || ''}
              tokens={tokens}
              onChange={(val) => setSelectedTokenId(val)}
              showBalances
              hint={isTokenMismatch ? '' : t('moneyFlows.fund.tokenHint')}
              error={isTokenMismatch ? t('moneyFlows.fund.currencyMismatchShort') : undefined}
            />
          </div>

          {fundingError && (
            <div className="mb-6 rounded-xl border border-error/15 bg-error-container/70 px-4 py-3 text-sm text-on-error-container">
              {fundingError}
            </div>
          )}

          {isTokenMismatch && (
            <div className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-4 flex items-center gap-4 text-amber-800">
              <span className="material-symbols-outlined text-amber-600">warning</span>
              <p className="text-sm font-medium">
                <Trans
                  i18nKey="moneyFlows.fund.mismatchWarning"
                  values={{
                    symbol:
                      tokenMap.get(invoice.token || '')?.symbol ||
                      t('moneyFlows.fund.anotherToken'),
                    required:
                      tokenMap.get(invoice.token || '')?.symbol ||
                      t('moneyFlows.fund.requiredToken'),
                  }}
                  components={{ b: <strong /> }}
                />
              </p>
            </div>
          )}

          {/* STEP 1 */}
          {currentStep === 'approve' && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <div className="mb-8">
                <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-bold tracking-wide">
                  {t('moneyFlows.fund.stepCount', { step: 1 })}
                </span>
                <h2 className="text-3xl font-bold mt-4 mb-2">
                  {t('moneyFlows.fund.approveToken', {
                    symbol: selectedToken?.symbol || tokenSymbol,
                  })}
                </h2>
                <p className="text-lg text-on-surface-variant">
                  {isCheckingAllowance
                    ? t('moneyFlows.fund.checkingAllowance')
                    : t('moneyFlows.fund.authorising', {
                        amount: selectedToken
                          ? formatTokenAmount(invoice.amount, selectedToken, locale)
                          : `${invoice.amount.toString()} ${tokenSymbol}`,
                      })}
                </p>
              </div>

              <div className="mb-8 border border-outline-variant/30 rounded-xl overflow-hidden">
                <button
                  onClick={() => setFaqExpanded(!faqExpanded)}
                  className="w-full px-6 py-4 flex items-center justify-between bg-surface-container-low hover:bg-surface-variant/20 transition-colors text-left"
                >
                  <span className="font-bold">{t('moneyFlows.fund.faqQuestion')}</span>
                  <span className="material-symbols-outlined">
                    {faqExpanded ? 'expand_less' : 'expand_more'}
                  </span>
                </button>
                {faqExpanded && (
                  <div className="px-6 py-4 bg-surface-container-lowest text-sm text-on-surface-variant border-t border-outline-variant/30">
                    {t('moneyFlows.fund.faqAnswer')}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4">
                <button
                  disabled={isApproving || isCheckingAllowance}
                  onClick={approveToken}
                  className="px-8 py-4 rounded-xl font-bold text-lg bg-primary text-surface-container-lowest hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3 w-full"
                >
                  {isApproving ? (
                    <>
                      <span className="w-5 h-5 border-2 border-surface-container-lowest border-t-transparent rounded-full animate-spin"></span>
                      {t('moneyFlows.fund.approving')}
                    </>
                  ) : (
                    t('moneyFlows.fund.approveToken', { symbol: tokenSymbol })
                  )}
                </button>
                <button
                  onClick={onClose}
                  disabled={isApproving}
                  className="px-8 py-4 rounded-xl font-bold text-lg border border-outline-variant hover:bg-surface-dim transition-colors disabled:opacity-50"
                >
                  {t('moneyFlows.common.cancel')}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {currentStep === 'fund' && (
            <div className="animate-in slide-in-from-right-8 duration-300">
              <div className="mb-8">
                {needsApproval ? (
                  <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-bold tracking-wide">
                    {t('moneyFlows.fund.stepCount', { step: 2 })}
                  </span>
                ) : null}
                <h2 className="text-3xl font-bold mt-4 mb-2">{t('moneyFlows.fund.fundInvoice')}</h2>
                <p className="text-lg text-on-surface-variant">{t('moneyFlows.fund.review')}</p>
              </div>

              <div className="bg-surface-container-low rounded-2xl p-6 mb-8 border border-outline-variant/20 space-y-4">
                <div className="flex justify-between items-center mb-2">
                  <div className="flex justify-between text-base flex-1">
                    <span className="text-on-surface-variant">
                      {t('moneyFlows.fund.selectedToken')}
                    </span>
                    <span className="font-bold">
                      {selectedToken?.symbol || t('moneyFlows.fund.unknownToken')}
                    </span>
                  </div>
                  {protocolFeeBps === 0 && (
                    <span className="ml-4 bg-green-100 text-green-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-green-200 uppercase tracking-wider whitespace-nowrap">
                      {t('moneyFlows.fund.zeroFee')}
                    </span>
                  )}
                </div>

                <div className="flex justify-between text-base">
                  <span className="text-on-surface-variant">{t('moneyFlows.fund.youSend')}</span>
                  <span className="font-bold text-xl">
                    {selectedInvoiceToken ? (
                      <TokenAmount
                        amount={formatTokenAmount(invoice.amount, selectedInvoiceToken, locale)}
                        token={selectedInvoiceToken}
                      />
                    ) : null}
                  </span>
                </div>
                <div className="h-px bg-surface-dim"></div>

                <div className="flex justify-between text-sm text-green-600 font-medium">
                  <span>{t('moneyFlows.fund.freelancerReceives')}</span>
                  <span className="text-base">
                    {selectedInvoiceToken ? (
                      <TokenAmount
                        amount={formatTokenAmount(
                          invoice.amount - calculateYield(invoice.amount, invoice.discount_rate),
                          selectedInvoiceToken,
                          locale
                        )}
                        token={selectedInvoiceToken}
                      />
                    ) : null}
                  </span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-on-surface-variant">{t('moneyFlows.fund.youReceive')}</span>
                  <span className="text-base font-bold">
                    {selectedInvoiceToken ? (
                      <TokenAmount
                        amount={formatTokenAmount(invoice.amount, selectedInvoiceToken, locale)}
                        token={selectedInvoiceToken}
                      />
                    ) : null}
                  </span>
                </div>

                <div className="flex justify-between text-sm border-t border-surface-dim pt-4">
                  <span className="text-on-surface-variant">{t('moneyFlows.fund.yourYield')}</span>
                  <span className="font-bold text-green-600 text-base">
                    {selectedInvoiceToken ? (
                      <div className="flex items-center gap-2">
                        <span>
                          {formatTokenAmount(
                            calculateYield(invoice.amount, invoice.discount_rate),
                            selectedInvoiceToken,
                            locale
                          )}{' '}
                          {selectedInvoiceToken.symbol}
                        </span>
                        <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-xs">
                          {formatBpsPercent(invoice.discount_rate, locale)}
                        </span>
                      </div>
                    ) : null}
                  </span>
                </div>

                {protocolFeeBps !== null && protocolFeeBps > 0 && (
                  <div className="flex justify-between text-sm">
                    <div className="flex items-center text-on-surface-variant text-sm">
                      <span>{t('moneyFlows.fund.protocolFee', { bps: protocolFeeBps })}</span>
                      <FieldTooltip
                        content={t('moneyFlows.fund.protocolFeeTooltip')}
                        trigger={
                          <span className="material-symbols-outlined text-[16px] cursor-help">
                            info
                          </span>
                        }
                      />
                    </div>
                    <span className="font-medium text-on-surface">
                      ≈{' '}
                      {formatTokenAmount(
                        (calculateYield(invoice.amount, invoice.discount_rate) *
                          BigInt(protocolFeeBps)) /
                          10000n,
                        selectedInvoiceToken!,
                        locale
                      )}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-sm border-t border-surface-dim pt-4">
                  <span className="text-on-surface-variant">
                    {t('moneyFlows.fund.daysUntilDue')}
                  </span>
                  <span className="font-bold text-on-surface">
                    {t('moneyFlows.fund.days', {
                      count: Math.max(
                        0,
                        Math.ceil((Number(invoice.due_date) - renderedAtSeconds) / 86400)
                      ),
                    })}
                  </span>
                </div>

                {payerScore !== undefined && payerScore !== null && (
                  <div className="flex justify-between text-sm">
                    <span className="text-on-surface-variant">
                      {t('moneyFlows.fund.payerReputation')}
                    </span>
                    <span className="font-bold text-on-surface">{payerScore.score} / 100</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4">
                <button
                  disabled={isFunding || isTokenMismatch}
                  onClick={confirmFunding}
                  className="px-8 py-4 rounded-xl font-bold text-lg bg-primary text-surface-container-lowest hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3 w-full"
                >
                  {isFunding ? (
                    <>
                      <span className="w-5 h-5 border-2 border-surface-container-lowest border-t-transparent rounded-full animate-spin"></span>
                      {t('moneyFlows.fund.funding')}
                    </>
                  ) : isTokenMismatch ? (
                    t('moneyFlows.fund.currencyMismatch')
                  ) : (
                    t('moneyFlows.fund.fundInvoice')
                  )}
                </button>
                <button
                  onClick={onClose}
                  disabled={isFunding}
                  className="px-8 py-4 rounded-xl font-bold text-lg border border-outline-variant hover:bg-surface-dim transition-colors disabled:opacity-50"
                >
                  {t('moneyFlows.common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
