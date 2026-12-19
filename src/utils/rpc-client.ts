import { rpc, type Transaction } from '@stellar/stellar-sdk';
import { RPC_URL } from '@/constants';

/**
 * Shared Soroban RPC client (#1484).
 *
 * Every RPC read and build goes through one place so a hung endpoint cannot
 * freeze a money flow forever: each call is bounded by a timeout and timed-out
 * calls throw {@link RpcTimeoutError}, which `formatContractError` maps to a
 * user-facing message. The same wrapper is extended for multi-endpoint
 * failover in #1485.
 */

/** Per-call timeout for RPC reads (account, ledger, health, fee stats). */
export const RPC_READ_TIMEOUT_MS = 10_000;
/** Per-call timeout for simulation and transaction preparation. */
export const RPC_PREPARE_TIMEOUT_MS = 20_000;
/** Per-call timeout for submitting a signed transaction. */
export const RPC_WRITE_TIMEOUT_MS = 20_000;
/** Timeout for the bounded confirmation poll (many ledger polls). */
export const RPC_POLL_TIMEOUT_MS = 60_000;

/** Error thrown when a Soroban RPC call does not answer within its timeout. */
export class RpcTimeoutError extends Error {
  readonly method: string;
  readonly endpoint: string;
  readonly timeoutMs: number;

  constructor(method: string, endpoint: string, timeoutMs: number) {
    super(`RPC ${method} timed out after ${timeoutMs} ms (${endpoint})`);
    this.name = 'RpcTimeoutError';
    this.method = method;
    this.endpoint = endpoint;
    this.timeoutMs = timeoutMs;
  }
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  method: string,
  endpoint: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new RpcTimeoutError(method, endpoint, timeoutMs)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export class RpcClient {
  readonly endpoint: string;
  private readonly server: rpc.Server;

  constructor(endpoint: string = RPC_URL) {
    this.endpoint = endpoint;
    this.server = new rpc.Server(endpoint);
  }

  async getHealth() {
    return withTimeout(this.server.getHealth(), RPC_READ_TIMEOUT_MS, 'getHealth', this.endpoint);
  }

  async getAccount(address: string) {
    return withTimeout(
      this.server.getAccount(address),
      RPC_READ_TIMEOUT_MS,
      'getAccount',
      this.endpoint
    );
  }

  async getLatestLedger() {
    return withTimeout(
      this.server.getLatestLedger(),
      RPC_READ_TIMEOUT_MS,
      'getLatestLedger',
      this.endpoint
    );
  }

  async getFeeStats() {
    return withTimeout(
      this.server.getFeeStats(),
      RPC_READ_TIMEOUT_MS,
      'getFeeStats',
      this.endpoint
    );
  }

  async simulateTransaction(tx: Transaction) {
    return withTimeout(
      this.server.simulateTransaction(tx),
      RPC_PREPARE_TIMEOUT_MS,
      'simulateTransaction',
      this.endpoint
    );
  }

  async prepareTransaction(tx: Transaction) {
    return withTimeout(
      this.server.prepareTransaction(tx),
      RPC_PREPARE_TIMEOUT_MS,
      'prepareTransaction',
      this.endpoint
    );
  }

  async sendTransaction(tx: Transaction) {
    return withTimeout(
      this.server.sendTransaction(tx),
      RPC_WRITE_TIMEOUT_MS,
      'sendTransaction',
      this.endpoint
    );
  }

  async getTransaction(hash: string) {
    return withTimeout(
      this.server.getTransaction(hash),
      RPC_READ_TIMEOUT_MS,
      'getTransaction',
      this.endpoint
    );
  }

  async pollTransaction(hash: string, options?: { attempts?: number }) {
    return withTimeout(
      this.server.pollTransaction(hash, options),
      RPC_POLL_TIMEOUT_MS,
      'pollTransaction',
      this.endpoint
    );
  }
}

let defaultClient: RpcClient | null = null;

/** Returns the shared RPC client for the configured endpoint(s). */
export function getRpcClient(): RpcClient {
  if (!defaultClient) {
    defaultClient = new RpcClient(RPC_URL);
  }
  return defaultClient;
}

/** Clears the cached client so tests or env changes get a fresh instance. */
export function resetRpcClient(): void {
  defaultClient = null;
}
