import { describe, expect, it } from 'vitest';
import { validateWalletConnectConfig } from '../walletConnectGuard';

describe('validateWalletConnectConfig', () => {
  it('allows an unset project id in production', () => {
    expect(() => validateWalletConnectConfig({}, true)).not.toThrow();
    expect(() =>
      validateWalletConnectConfig({ NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: '   ' }, true)
    ).not.toThrow();
  });

  it('rejects a project id in production while the adapter is stubbed', () => {
    expect(() =>
      validateWalletConnectConfig({ NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: 'proj123' }, true)
    ).toThrow(/no real WalletConnect adapter/);
  });

  it('rejects a project id on mainnet even outside production builds', () => {
    expect(() =>
      validateWalletConnectConfig(
        {
          NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: 'proj123',
          NEXT_PUBLIC_NETWORK_PASSPHRASE: 'Public Global Stellar Network ; September 2015',
        },
        false
      )
    ).toThrow(/no real WalletConnect adapter/);
  });

  it('allows a project id in testnet development', () => {
    expect(() =>
      validateWalletConnectConfig(
        { NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: 'proj123' },
        false
      )
    ).not.toThrow();
  });
});
