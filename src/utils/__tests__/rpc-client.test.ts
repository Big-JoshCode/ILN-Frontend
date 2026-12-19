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
  },
}));

vi.mock('@stellar/stellar-sdk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@stellar/stellar-sdk')>();
  return {
    ...actual,
    rpc: {
      ...actual.rpc,
      Server: class {
        constructor(_endpoint: string) {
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
  RPC_CIRCUIT_COOLDOWN_MS,
  RPC_CIRCUIT_FAILURE_THRESHOLD,
  RPC_PREPARE_TIMEOUT_MS,
  RPC_READ_TIMEOUT_MS,
  parseRpcUrls,
} from '../rpc-client';
import { formatContractError } from '../contractErrorFormatter';

const PRIMARY = 'https://rpc-primary.example.org';
const SECONDARY = 'https://rpc-secondary.example.org';
const ADDRESS = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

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
    const client = new RpcClient(PRIMARY);
    const tx = {} as Parameters<RpcClient['simulateTransaction']>[0];

    const pending = client.simulateTransaction(tx);
    const assertion = expect(pending).rejects.toBeInstanceOf(RpcTimeoutError);
    await vi.advanceTimersByTimeAsync(RPC_PREPARE_TIMEOUT_MS);

    await assertion;
  });

  it('rejects a stalled read within the read timeout', async () => {
    serverMock.getAccount.mockImplementation(() => new Promise(() => {}));
    const client = new RpcClient(PRIMARY);

    const pending = client.getAccount(ADDRESS);
    const assertion = expect(pending).rejects.toBeInstanceOf(RpcTimeoutError);
    await vi.advanceTimersByTimeAsync(RPC_READ_TIMEOUT_MS);

    await assertion;
  });

  it('maps an RpcTimeoutError to a clear user-facing message', () => {
    const result = formatContractError(
      new RpcTimeoutError('simulateTransaction', PRIMARY, 20_000)
    );
    expect(result.code).toBe('RPC_TIMEOUT');
    expect(result.userFriendlyMessage).toMatch(/slow to respond/i);
  });
});

describe('RpcClient endpoint failover (#1485)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('parses and validates an ordered endpoint list', () => {
    expect(parseRpcUrls(`${PRIMARY}, ${SECONDARY}`, '', false)).toEqual([
      `${PRIMARY}/`,
      `${SECONDARY}/`,
    ]);
    expect(parseRpcUrls('', PRIMARY, false)).toEqual([`${PRIMARY}/`]);
    expect(() => parseRpcUrls('http://insecure.example.org', '', true)).toThrow(/https/i);
    expect(() => parseRpcUrls('not-a-url', '', false)).toThrow(/Invalid/i);
  });

  it('fails a read over to the next endpoint on a network error', async () => {
    const client = new RpcClient([PRIMARY, SECONDARY]);
    serverMock.getAccount
      .mockRejectedValueOnce(new Error('fetch failed'))
      .mockResolvedValueOnce({ accountId: () => 'GAAA' });

    await expect(client.getAccount(ADDRESS)).resolves.toBeDefined();
    expect(client.getActiveEndpoint()).toBe(SECONDARY);
  });

  it('does not fail over on contract simulation errors', async () => {
    const client = new RpcClient([PRIMARY, SECONDARY]);
    serverMock.simulateTransaction.mockRejectedValue(
      new Error('HostError: Error(Contract, #12)')
    );
    const tx = {} as Parameters<RpcClient['simulateTransaction']>[0];

    await expect(client.simulateTransaction(tx)).rejects.toThrow(/HostError/);
    expect(serverMock.simulateTransaction).toHaveBeenCalledTimes(1);
    expect(client.getActiveEndpoint()).toBe(PRIMARY);
  });

  it('skips an endpoint whose circuit is open until the cooldown passes', async () => {
    const client = new RpcClient([PRIMARY, SECONDARY]);
    for (let i = 0; i < RPC_CIRCUIT_FAILURE_THRESHOLD; i++) {
      serverMock.getAccount.mockRejectedValueOnce(new Error('fetch failed'));
      await expect(client.getAccount(ADDRESS)).rejects.toThrow();
    }
    expect(client.getEndpointStatuses().some((s) => s.circuitOpen)).toBe(true);

    serverMock.getAccount.mockReset();
    serverMock.getAccount.mockResolvedValue({ accountId: () => 'GAAA' });
    await expect(client.getAccount(ADDRESS)).resolves.toBeDefined();
    expect(client.getActiveEndpoint()).toBe(SECONDARY);

    await vi.advanceTimersByTimeAsync(RPC_CIRCUIT_COOLDOWN_MS);
    expect(client.getEndpointStatuses().some((s) => s.circuitOpen)).toBe(false);
  });

  it('pins prepare, send and poll to one endpoint', async () => {
    const client = new RpcClient([PRIMARY, SECONDARY]);
    const tx = {} as Parameters<RpcClient['prepareTransaction']>[0];
    serverMock.prepareTransaction.mockResolvedValue(tx);
    serverMock.sendTransaction.mockResolvedValue({ status: 'PENDING', hash: 'abc' });
    serverMock.pollTransaction.mockResolvedValue({ status: 'SUCCESS' });

    await client.prepareTransaction(tx);
    await client.sendTransaction(tx);
    await client.pollTransaction('abc');

    expect(serverMock.prepareTransaction).toHaveBeenCalled();
    expect(serverMock.sendTransaction).toHaveBeenCalled();
    expect(serverMock.pollTransaction).toHaveBeenCalled();
  });
});
