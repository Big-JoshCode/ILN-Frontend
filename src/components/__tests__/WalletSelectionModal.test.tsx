import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WalletSelectionModal from '../WalletSelectionModal';

afterEach(() => vi.unstubAllEnvs());

describe('WalletSelectionModal (#2, #1464)', () => {
  it('offers Freighter and WalletConnect options', () => {
    render(
      <WalletSelectionModal
        onClose={vi.fn()}
        onSelectFreighter={vi.fn()}
        onSelectWalletConnect={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /freighter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /walletconnect/i })).toBeInTheDocument();
  });

  it('connects via Freighter when chosen', () => {
    const onSelectFreighter = vi.fn();
    render(
      <WalletSelectionModal
        onClose={vi.fn()}
        onSelectFreighter={onSelectFreighter}
        onSelectWalletConnect={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /freighter/i }));
    expect(onSelectFreighter).toHaveBeenCalledTimes(1);
  });

  it('disables WalletConnect and explains why it is unavailable', () => {
    render(
      <WalletSelectionModal
        onClose={vi.fn()}
        onSelectFreighter={vi.fn()}
        onSelectWalletConnect={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /walletconnect/i })).toBeDisabled();
    expect(screen.getByText(/not available yet/i)).toBeInTheDocument();
  });

  it('keeps WalletConnect disabled when a project id is set without a real adapter', () => {
    vi.stubEnv('NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID', 'proj123');
    const onSelectWalletConnect = vi.fn();
    render(
      <WalletSelectionModal
        onClose={vi.fn()}
        onSelectFreighter={vi.fn()}
        onSelectWalletConnect={onSelectWalletConnect}
      />
    );
    const button = screen.getByRole('button', { name: /walletconnect/i });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onSelectWalletConnect).not.toHaveBeenCalled();
    expect(screen.queryByText(/scan with a walletconnect wallet/i)).not.toBeInTheDocument();
  });
});
