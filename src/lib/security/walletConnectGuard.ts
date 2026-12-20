/**
 * Build-time guard for the WalletConnect integration (#1464).
 *
 * The old WalletConnect connector was a stub that could "connect" to any
 * address without a signature. Until a real `@walletconnect/sign-client`
 * adapter exists, production builds must fail if someone enables it.
 */

export const REAL_WALLETCONNECT_ADAPTER_AVAILABLE = false;

const MAINNET_PASSPHRASE = 'Public Global Stellar Network ; September 2015';

export type WalletConnectEnvironment = Record<string, string | undefined>;

export function validateWalletConnectConfig(
  source: WalletConnectEnvironment,
  production = false
): void {
  const projectId = source.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();
  if (!projectId || REAL_WALLETCONNECT_ADAPTER_AVAILABLE) return;

  const mainnet = source.NEXT_PUBLIC_NETWORK_PASSPHRASE === MAINNET_PASSPHRASE;
  if (production || mainnet) {
    throw new Error(
      'Invalid WalletConnect configuration: NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is set but no real WalletConnect adapter is available. Remove the variable until the SDK integration ships.'
    );
  }
}
