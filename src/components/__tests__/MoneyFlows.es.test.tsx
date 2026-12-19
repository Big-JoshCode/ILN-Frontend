/** Spanish rendering of the fund modal, signing preview and contract errors (#1504). */
import { render, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import FundConfirmModal from '../FundConfirmModal';
import TransactionPreviewModal from '../TransactionPreviewModal';
import i18n from '@/i18n';
import { CONTRACT_ERROR_MAP } from '@/lib/contract/errors';
import type { DecodedTransaction } from '@/utils/decodeTransaction';
import type { Invoice } from '@/utils/soroban';

const USDC = 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75';
const WALLET = 'GCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC6';

vi.mock('@/context/WalletContext', () => ({ useWallet: () => ({ address: null }) }));
vi.mock('@/hooks/useTransaction', () => ({
  useTransaction: () => ({ execute: vi.fn(), loading: false, signingModal: null }),
}));
vi.mock('@/hooks/useApprovedTokens', () => {
  const token = {
    contractId: 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75',
    symbol: 'USDC',
    decimals: 6,
    name: 'USD Coin',
  };
  return {
    useApprovedTokens: () => ({
      tokens: [token],
      tokenMap: new Map([[token.contractId, token]]),
      defaultToken: token,
    }),
  };
});
vi.mock('@/utils/governance', () => ({
  fetchProtocolParameters: () => new Promise(() => {}),
}));

beforeAll(() => i18n.changeLanguage('es'));
afterAll(() => i18n.changeLanguage('en'));

const invoice = {
  id: 7n,
  freelancer: WALLET,
  payer: WALLET,
  amount: 12_345_000_000n,
  due_date: 1_893_456_000n,
  discount_rate: 300,
  status: 'Pending',
  token: USDC,
} as Invoice;

const decoded: DecodedTransaction = {
  sourceAccount: WALLET,
  fee: '100',
  operations: [
    {
      contract: USDC,
      functionName: 'mark_paid',
      args: [
        { name: 'arg0', type: 'u64', value: '7' },
        { name: 'arg1', type: 'i128', value: '12345000000' },
      ],
    },
  ],
} as DecodedTransaction;

describe('money flows in Spanish', () => {
  it('renders the fund modal', () => {
    render(<FundConfirmModal invoice={invoice} onClose={vi.fn()} onSuccess={vi.fn()} />);

    expect(screen.getByRole('dialog').textContent).toMatchInlineSnapshot(
      `"Financiar factura #71Aprobar2FinanciarcloseToken de financiaciónUSUSDCUSD CoinBalance unavailableexpand_moreToken de financiacióncloseUSUSDCUSD CoinBalance unavailablecheckLa financiación debe usar la moneda de la factura.1 de 2Aprobar USDCComprobando la autorización actual...¿Por qué tengo que hacer esto?expand_moreAprobar USDCCancelar"`
    );
  });

  it('renders the signing preview with technical values protected', () => {
    render(
      <TransactionPreviewModal
        decoded={decoded}
        expectedAction="mark_paid"
        rawXdr="AAAAAgXDR"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const dialog = screen.getByRole('dialog');

    for (const technical of ['mark_paid', 'u64', 'i128', '#7', 'AAAAAgXDR']) {
      expect(screen.getByText(technical, { selector: '[translate="no"]' })).toBeInTheDocument();
    }
    expect(dialog.textContent).toMatchInlineSnapshot(
      `"visibilityVista previa de la transaccióncloseCuenta de origen:GCCCCCCC...CCCCC6Comisión de la transacción:100 stroops1 operación#1mark_paidContrato:CCW67TSZ...SJMI75Argumentos:ID de factura:u64#7Sin procesar: 7Importe pagado:i12812.345 USDCSin procesar: 12345000000Ver XDR sin procesar (avanzado)AAAAAgXDRAviso de seguridad: Esta vista previa decodifica el contenido real de la transacción. Si algo te parece inesperado, pulsa Cancelar. Nunca firmes una transacción que no reconozcas.CancelarcheckFirmar transacción"`
    );
  });

  it('translates contract error copy on read', () => {
    expect(CONTRACT_ERROR_MAP.AlreadyFunded.title).toBe('Factura ya financiada');
    expect(CONTRACT_ERROR_MAP.Reentrancy.remediation).toMatch(/^No repitas/);
  });

  it('has no raw translation keys in any contract error', () => {
    for (const { title, message, remediation } of Object.values(CONTRACT_ERROR_MAP)) {
      expect(`${title}${message}${remediation}`).not.toMatch(/contractError/);
    }
  });
});
