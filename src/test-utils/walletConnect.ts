/**
 * Test-only WalletConnect mock. Production code never imports this module.
 * Keeps the `setWalletConnectMock` API that existing unit and e2e tests use.
 */
import { __setWalletConnectTestAdapter } from '@/lib/walletConnect';

export const TEST_WALLETCONNECT_ADDRESS = 'GDTESTWALLETCONNECTACCOUNT1234567890ABCDEFGHIJKLMNOPQRS';

let testAddress = TEST_WALLETCONNECT_ADDRESS;
let mockHandler: ((txXdr: string) => Promise<string>) | null = null;

function installTestAdapter() {
  __setWalletConnectTestAdapter({
    connect: async (opts) => ({
      topic: `test_topic_${Date.now()}`,
      address: opts?.address ?? testAddress,
      network: opts?.network ?? 'TESTNET',
    }),
    signTransaction: async (txXdr) => {
      if (mockHandler) return await mockHandler(txXdr);
      return `test-signed:${txXdr}`;
    },
    disconnect: async () => undefined,
  });
}

export function setWalletConnectMock(handler: ((txXdr: string) => Promise<string>) | null) {
  mockHandler = handler;
  installTestAdapter();
}

export function setWalletConnectTestAddress(address: string) {
  testAddress = address;
  installTestAdapter();
}

export function resetWalletConnectTestAdapter() {
  mockHandler = null;
  testAddress = TEST_WALLETCONNECT_ADDRESS;
  __setWalletConnectTestAdapter(null);
}
