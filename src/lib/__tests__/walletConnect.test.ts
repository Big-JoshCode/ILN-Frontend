import { afterEach, describe, expect, it } from 'vitest';
import {
  __setWalletConnectTestAdapter,
  connectWalletConnect,
  disconnectWalletConnect,
  getWalletConnectAddress,
  getWalletConnectPairingUri,
  isWalletConnectConfigured,
  isWalletConnectConnected,
  signTransactionWithWalletConnect,
  WalletConnectUnavailableError,
} from '../walletConnect';
import {
  resetWalletConnectTestAdapter,
  setWalletConnectMock,
  setWalletConnectTestAddress,
} from '@/test-utils/walletConnect';

afterEach(() => {
  resetWalletConnectTestAdapter();
  __setWalletConnectTestAdapter(null);
});

describe('walletConnect connector (#1464)', () => {
  it('is disabled in production builds even when a project id is set', () => {
    expect(isWalletConnectConfigured()).toBe(false);
    expect(() => getWalletConnectPairingUri()).toThrow(WalletConnectUnavailableError);
  });

  it('refuses to connect without a real adapter', async () => {
    await expect(connectWalletConnect()).rejects.toThrow(WalletConnectUnavailableError);
    expect(isWalletConnectConnected()).toBe(false);
    expect(getWalletConnectAddress()).toBeNull();
  });

  it('never returns unsigned XDR from the production signer', async () => {
    await expect(signTransactionWithWalletConnect('tx-xdr')).rejects.toThrow(
      'WalletConnect session not connected'
    );
  });

  it('supports a test-only adapter for connect, sign, and disconnect', async () => {
    setWalletConnectTestAddress('GBCONNECT1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123456');
    const session = await connectWalletConnect();
    expect(session.address).toBe('GBCONNECT1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123456');
    expect(isWalletConnectConnected()).toBe(true);
    expect(getWalletConnectAddress()).toBe(session.address);

    setWalletConnectMock(async (xdr) => `mock-signed-${xdr}`);
    expect(await signTransactionWithWalletConnect('custom-xdr')).toBe('mock-signed-custom-xdr');

    await disconnectWalletConnect();
    expect(isWalletConnectConnected()).toBe(false);
    expect(getWalletConnectAddress()).toBeNull();
  });
});
