import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { serverMock } = vi.hoisted(() => ({
  serverMock: {
    getHealth: vi.fn(),
    getAccount: vi.fn(),
    getLatestLedger: vi.fn(),
    getFeeStats: vi.fn(),
    simulateTransaction: vi.fn(),
    prepareTransaction: vi.fn(),
    sendTransaction: vi.fn(),
    getTransaction: vi.fn(),
    pollTransaction: vi.fn(),
    constructorEndpoint: '',
  },
}));

vi.mock('@stellar/stellar-sdk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@stellar/stellar-sdk')>();
  return {
    ...actual,
    rpc: {
      ...actual.rpc,
      Server: class {
        constructor(endpoint: string) {
          serverMock.constructorEndpoint = endpoint;
          return serverMock as unknown as InstanceType<typeof actual.rpc.Server>;
        }
      },
    },
  };
});

vi.mock('@/constants', () => ({
  RPC_URL: 'https://rpc-primary.example.org',
}));

import {
  RpcClient,
  RpcTimeoutError,
  RPC_PREPARE_TIMEOUT_MS,
  RPC_READ_TIMEOUT_MS,
} from '../rpc-client';
import { formatContractError } from '../contractErrorFormatter';

describe('RpcClient timeout guard (#1484)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects a stalled simulateTransaction within the configured timeout', async () => {
    serverMock.simulateTransaction.mockImplementation(() => new Promise(() => {}));
    const client = new RpcClient('https://rpc-primary.example.org');
    const tx = {} as Parameters<RpcClient['simulateTransaction']>[0];

    const pending = client.simulateTransaction(tx);
    const assertion = expect(pending).rejects.toBeInstanceOf(RpcTimeoutError);
    await vi.advanceTimersByTimeAsync(RPC_PREPARE_TIMEOUT_MS);

    await assertion;
  });

  it('rejects a stalled read within the read timeout', async () => {
    serverMock.getAccount.mockImplementation(() => new Promise(() => {}));
    const client = new RpcClient('https://rpc-primary.example.org');

    const pending = client.getAccount('GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF');
    const assertion = expect(pending).rejects.toBeInstanceOf(RpcTimeoutError);
    await vi.advanceTimersByTimeAsync(RPC_READ_TIMEOUT_MS);

    await assertion;
  });

  it('maps an RpcTimeoutError to a clear user-facing message', () => {
    const result = formatContractError(
      new RpcTimeoutError('simulateTransaction', 'https://rpc-primary.example.org', 20_000)
    );
    expect(result.code).toBe('RPC_TIMEOUT');
    expect(result.userFriendlyMessage).toMatch(/slow to respond/i);
  });
});
