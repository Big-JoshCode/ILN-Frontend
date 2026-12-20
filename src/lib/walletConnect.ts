'use client';

/**
 * WalletConnect v2 connector interface.
 *
 * The previous stub connector was a security risk: it could "connect" to any
 * address and its signer returned the unsigned XDR (#1464). It now lives only
 * in test utilities. Production offers WalletConnect only after a real
 * `@walletconnect/sign-client` adapter is registered; until then every entry
 * point reports unavailable.
 */

export class WalletConnectUnavailableError extends Error {
  constructor(
    message = 'WalletConnect is not available until the real WalletConnect SDK integration ships.'
  ) {
    super(message);
    this.name = 'WalletConnectUnavailableError';
  }
}

export interface WalletConnectSession {
  topic: string;
  address: string;
  network?: string;
}

export interface WalletConnectAdapter {
  connect: (opts?: { address?: string; network?: string }) => Promise<WalletConnectSession>;
  signTransaction: (txXdr: string, options?: { networkPassphrase?: string }) => Promise<string>;
  disconnect: () => Promise<void>;
}

/** True only when a real @walletconnect/sign-client adapter is present. */
export const REAL_WALLETCONNECT_ADAPTER_AVAILABLE = false;

let activeSession: WalletConnectSession | null = null;
let testAdapter: WalletConnectAdapter | null = null;

/** Read at call time so configuration is picked up at runtime (and in tests). */
export function walletConnectProjectId(): string {
  return (process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? '').trim();
}

export function isWalletConnectConfigured(): boolean {
  return REAL_WALLETCONNECT_ADAPTER_AVAILABLE && walletConnectProjectId().length > 0;
}

export function isWalletConnectAvailable(): boolean {
  return isWalletConnectConfigured() || testAdapter !== null;
}

/**
 * Pairing URI to render as a QR code. Throws
 * {@link WalletConnectUnavailableError} until a real adapter can create a
 * valid `wc:` URI with topic and symmetric key.
 */
export function getWalletConnectPairingUri(): string {
  throw new WalletConnectUnavailableError(
    'WalletConnect pairing needs the real SDK adapter; no pairing URI exists yet.'
  );
}

export function getWalletConnectSession(): WalletConnectSession | null {
  return activeSession;
}

export function getWalletConnectAddress(): string | null {
  return activeSession?.address ?? null;
}

export function isWalletConnectConnected(): boolean {
  return activeSession !== null;
}

export async function connectWalletConnect(): Promise<WalletConnectSession> {
  if (!testAdapter) {
    throw new WalletConnectUnavailableError();
  }
  const session = await testAdapter.connect();
  activeSession = session;
  return session;
}

export async function signTransactionWithWalletConnect(
  txXdr: string,
  options?: { networkPassphrase?: string }
): Promise<string> {
  if (!activeSession) {
    throw new Error('WalletConnect session not connected');
  }
  if (!testAdapter) {
    throw new WalletConnectUnavailableError();
  }
  if (!txXdr || typeof txXdr !== 'string') {
    throw new Error('Invalid transaction XDR supplied to WalletConnect signer');
  }

  const signed = await testAdapter.signTransaction(txXdr, options);
  if (typeof signed !== 'string' || signed.trim().length === 0) {
    throw new Error('WalletConnect signer did not return a signed transaction');
  }
  return signed;
}

export async function disconnectWalletConnect(): Promise<void> {
  const adapter = testAdapter;
  activeSession = null;
  if (adapter) {
    await adapter.disconnect().catch(() => undefined);
  }
}

/**
 * Test-only adapter registration. Tests live in `src/test-utils/walletConnect.ts`
 * and this function refuses to run in production builds.
 */
export function __setWalletConnectTestAdapter(adapter: WalletConnectAdapter | null): void {
  if (process.env.NODE_ENV === 'production') {
    throw new WalletConnectUnavailableError(
      'WalletConnect test adapter is unavailable in production builds.'
    );
  }
  testAdapter = adapter;
}
