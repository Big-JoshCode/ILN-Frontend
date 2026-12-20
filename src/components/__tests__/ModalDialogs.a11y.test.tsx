/**
 * Guard test (#1503): every modal that confirms a money action must expose
 * dialog semantics, trap focus, close on Escape when idle and restore focus.
 * Add new modals to `MODALS`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { useState, type ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { describe, expect, it, vi } from 'vitest';
import CancelInvoiceButton from '../CancelInvoiceButton';
import ChangeInvoiceTokenModal from '../ChangeInvoiceTokenModal';
import LPOnboardingModal from '../LPOnboardingModal';
import LPSettingsModal from '../LPSettingsModal';
import Dialog from '../ui/Dialog';
import type { Invoice } from '@/utils/soroban';

vi.mock('@/context/WalletContext', () => ({
  useWallet: () => ({ address: null, isConnected: false, isInstalled: true, connect: vi.fn() }),
}));
vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn(), updateToast: vi.fn() }),
}));
vi.mock('@/hooks/useTransaction', () => ({
  useTransaction: () => ({ execute: vi.fn(), loading: false, signingModal: null }),
}));
vi.mock('@/hooks/useApprovedTokens', () => ({
  useApprovedTokens: () => ({ tokens: [], tokenMap: new Map(), defaultToken: null }),
}));

const FREELANCER = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const invoice = {
  id: 7n,
  freelancer: FREELANCER,
  payer: FREELANCER,
  amount: 10n,
  due_date: 1_893_456_000n,
  discount_rate: 300,
  status: 'Pending',
} as Invoice;

/** Renders a controlled modal behind the button that opens it. */
function Harness({ children }: { children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && children(() => setOpen(false))}
    </>
  );
}

const controlled = (modal: (close: () => void) => ReactNode) => ({
  ui: <Harness>{modal}</Harness>,
  trigger: 'Open',
});

const MODALS = {
  CancelInvoiceButton: {
    ui: <CancelInvoiceButton invoice={invoice} walletAddress={FREELANCER} />,
    trigger: /Cancel Invoice/,
  },
  ChangeInvoiceTokenModal: controlled((close) => (
    <ChangeInvoiceTokenModal invoice={invoice} onClose={close} onSuccess={vi.fn()} />
  )),
  LPSettingsModal: controlled((close) => <LPSettingsModal isOpen onClose={close} />),
  LPOnboardingModal: controlled((close) => (
    <LPOnboardingModal isOpen onClose={close} onGoToMarketplace={vi.fn()} />
  )),
};

describe.each(Object.entries(MODALS))('%s', (_name, { ui, trigger }) => {
  async function open() {
    const user = userEvent.setup();
    const view = render(ui);
    const opener = screen.getByRole('button', { name: trigger });
    await user.click(opener);
    return { user, opener, view, dialog: screen.getByRole('dialog') };
  }

  it('is a labelled modal dialog with no axe violations', async () => {
    const { dialog, view } = await open();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(await axe(view.container)).toHaveNoViolations();
  });

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    const { user, dialog } = await open();

    for (let i = 0; i < 12; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 12; i++) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    const { user, opener } = await open();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('Dialog while a transaction is in flight', () => {
  it('ignores Escape and keeps Tab inside even when focus was lost', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <>
        <Dialog aria-labelledby="title" onClose={onClose} isBusy>
          <h2 id="title">Busy</h2>
          <button disabled>Confirm</button>
          <button>Details</button>
        </Dialog>
        <button>Behind</button>
      </>
    );
    (document.activeElement as HTMLElement).blur();

    await user.tab();
    expect(screen.getByRole('button', { name: 'Details' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('modal inventory', () => {
  // The appeal modal is private to its page, so guard it at source level.
  it('renders the payer appeal modal through Dialog', () => {
    const source = fs.readFileSync(path.resolve('app/payer/page.tsx'), 'utf8');

    expect(source).toContain('<Dialog');
    expect(source).not.toMatch(/<div className="fixed inset-0/);
  });
});
