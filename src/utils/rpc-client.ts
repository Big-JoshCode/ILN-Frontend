import { rpc, type Transaction } from '@stellar/stellar-sdk';
import { RPC_URL } from '@/constants';

/**
 * Shared Soroban RPC client (#1484, #1485).
 *
 * - Every read and build is bounded by a per-call timeout. Timed-out calls
 *   throw {@link RpcTimeoutError}, which `formatContractError` maps to a
 *   user-facing message (#1484).
 * - Reads rotate across an ordered list of endpoints on transport/timeout
 *   failures only. Contract simulation errors never trigger failover. Each
 *   endpoint has an in-memory circuit breaker that skips it for a cooldown
 *   after repeated transport failures (#1485).
 * - Writes stay pinned to the endpoint that started the transaction across
 *   prepare, send and poll so sequence numbers and confirmation semantics do
 *   not drift between providers (#1485).
 */

/** Per-call timeout for RPC reads (account, ledger, health, fee stats). */
export const RPC_READ_TIMEOUT_MS = 10_000;
/** Per-call timeout for simulation and transaction preparation. */
export const RPC_PREPARE_TIMEOUT_MS = 20_000;
/** Per-call timeout for submitting a signed transaction. */
export const RPC_WRITE_TIMEOUT_MS = 20_000;
/** Timeout for the bounded confirmation poll (many ledger polls). */
export const RPC_POLL_TIMEOUT_MS = 60_000;
/** Consecutive transport failures before an endpoint's circuit opens. */
export const RPC_CIRCUIT_FAILURE_THRESHOLD = 3;
/** How long an open circuit skips its endpoint before retrying it. */
export const RPC_CIRCUIT_COOLDOWN_MS = 30_000;

const DEFAULT_RPC_URL = 'https://soroban-testnet.stellar.org';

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

/** Parse and validate an ordered RPC endpoint list from env values. */
export function parseRpcUrls(
  listRaw: string | undefined,
  fallbackUrl: string = DEFAULT_RPC_URL,
  isProduction: boolean = process.env.NODE_ENV === 'production'
): string[] {
  const rawCandidates = (listRaw ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const candidates = rawCandidates.length > 0 ? rawCandidates : [fallbackUrl.trim()];

  const seen = new Set<string>();
  const urls: string[] = [];
  for (const candidate of candidates) {
    if (!candidate) continue;
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      throw new Error(`Invalid Soroban RPC URL: "${candidate}".`);
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`Unsupported Soroban RPC protocol in "${candidate}". Use https.`);
    }
    if (isProduction && parsed.protocol !== 'https:') {
      throw new Error(`Soroban RPC URL must use https in production: "${candidate}".`);
    }
    const normalized = parsed.toString();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    urls.push(normalized);
  }

  if (urls.length === 0) {
    throw new Error(
      'No Soroban RPC endpoint is configured. Set NEXT_PUBLIC_RPC_URLS or NEXT_PUBLIC_RPC_URL.'
    );
  }
  return urls;
}

/** Endpoints from `NEXT_PUBLIC_RPC_URLS` (comma-separated), else `NEXT_PUBLIC_RPC_URL`. */
export function getRpcUrls(): string[] {
  return parseRpcUrls(process.env.NEXT_PUBLIC_RPC_URLS, RPC_URL);
}

/**
 * True when a failure is a transport failure (network or timeout) that may be
 * retried on another endpoint. Contract/simulation errors return false.
 */
export function isTransportFailure(error: unknown): boolean {
  if (error instanceof RpcTimeoutError) return true;
  const message = error instanceof Error ? error.message : String(error);
  if (/HostError|Error\(Contract|ContractError|simulation failed/i.test(message)) return false;
  return /fetch failed|failed to fetch|network|econn|enotfound|etimedout|eai_again|timed out|timeout|socket|unavailable|bad gateway|service unavailable|gateway timeout|\b(429|502|503|504)\b/i.test(
    message
  );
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

interface EndpointState {
  endpoint: string;
  server: rpc.Server;
  consecutiveFailures: number;
  circuitOpenUntil: number;
}

export interface RpcEndpointStatus {
  endpoint: string;
  active: boolean;
  circuitOpen: boolean;
  consecutiveFailures: number;
}

export class RpcClient {
  private readonly states: EndpointState[];
  private activeIndex = 0;
  private pinnedEndpoint: string | null = null;

  constructor(endpoints: string | string[] = getRpcUrls()) {
    const list = Array.isArray(endpoints) ? endpoints : [endpoints];
    if (list.length === 0) {
      throw new Error('At least one Soroban RPC endpoint is required.');
    }
    this.states = list.map((endpoint) => ({
      endpoint,
      server: new rpc.Server(endpoint),
      consecutiveFailures: 0,
      circuitOpenUntil: 0,
    }));
  }

  getActiveEndpoint(): string {
    return this.states[this.activeIndex].endpoint;
  }

  getEndpoints(): string[] {
    return this.states.map((state) => state.endpoint);
  }

  getEndpointStatuses(now: number = Date.now()): RpcEndpointStatus[] {
    return this.states.map((state, index) => ({
      endpoint: state.endpoint,
      active: index === this.activeIndex,
      circuitOpen: state.circuitOpenUntil > now,
      consecutiveFailures: state.consecutiveFailures,
    }));
  }

  private isCircuitOpen(state: EndpointState, now: number): boolean {
    return state.circuitOpenUntil > now;
  }

  private recordSuccess(state: EndpointState): void {
    state.consecutiveFailures = 0;
    state.circuitOpenUntil = 0;
  }

  private recordFailure(state: EndpointState, now: number): void {
    state.consecutiveFailures += 1;
    if (state.consecutiveFailures >= RPC_CIRCUIT_FAILURE_THRESHOLD) {
      state.circuitOpenUntil = now + RPC_CIRCUIT_COOLDOWN_MS;
    }
  }

  private orderedCandidates(): EndpointState[] {
    return [...this.states.slice(this.activeIndex), ...this.states.slice(0, this.activeIndex)];
  }

  /** Runs a read with failover across healthy endpoints on transport errors. */
  private async read<T>(
    method: string,
    invoke: (server: rpc.Server) => Promise<T>,
    timeoutMs: number
  ): Promise<T> {
    const now = Date.now();
    const ordered = this.orderedCandidates();
    const healthy = ordered.filter((state) => !this.isCircuitOpen(state, now));
    const candidates = healthy.length > 0 ? healthy : ordered;
    let lastError: unknown;

    for (const state of candidates) {
      try {
        const result = await withTimeout(invoke(state.server), timeoutMs, method, state.endpoint);
        this.activeIndex = this.states.indexOf(state);
        this.recordSuccess(state);
        return result;
      } catch (error) {
        if (!isTransportFailure(error)) {
          // Contract/simulation errors are a verdict from a reachable endpoint.
          this.recordSuccess(state);
          throw error;
        }
        lastError = error;
        this.recordFailure(state, Date.now());
      }
    }

    throw lastError instanceof Error ? lastError : new Error(`RPC ${method} failed on all endpoints.`);
  }

  /** Runs a write on the pinned endpoint only; writes never fail over. */
  private async write<T>(
    method: string,
    invoke: (server: rpc.Server) => Promise<T>,
    timeoutMs: number,
    pin: boolean
  ): Promise<T> {
    if (pin && !this.pinnedEndpoint) {
      this.pinnedEndpoint = this.getActiveEndpoint();
    }
    const targetEndpoint = this.pinnedEndpoint ?? this.getActiveEndpoint();
    const state =
      this.states.find((candidate) => candidate.endpoint === targetEndpoint) ?? this.states[0];

    try {
      const result = await withTimeout(invoke(state.server), timeoutMs, method, state.endpoint);
      this.recordSuccess(state);
      return result;
    } catch (error) {
      if (isTransportFailure(error)) {
        this.recordFailure(state, Date.now());
      }
      throw error;
    }
  }

  async getHealth() {
    return this.read('getHealth', (server) => server.getHealth(), RPC_READ_TIMEOUT_MS);
  }

  async getAccount(address: string) {
    return this.read('getAccount', (server) => server.getAccount(address), RPC_READ_TIMEOUT_MS);
  }

  async getLatestLedger() {
    return this.read('getLatestLedger', (server) => server.getLatestLedger(), RPC_READ_TIMEOUT_MS);
  }

  async getFeeStats() {
    return this.read('getFeeStats', (server) => server.getFeeStats(), RPC_READ_TIMEOUT_MS);
  }

  async simulateTransaction(tx: Transaction) {
    return this.read(
      'simulateTransaction',
      (server) => server.simulateTransaction(tx),
      RPC_PREPARE_TIMEOUT_MS
    );
  }

  /** Prepare pins the transaction lifecycle to the endpoint that answered. */
  async prepareTransaction(tx: Transaction) {
    return this.write(
      'prepareTransaction',
      (server) => server.prepareTransaction(tx),
      RPC_PREPARE_TIMEOUT_MS,
      true
    );
  }

  async sendTransaction(tx: Transaction) {
    return this.write(
      'sendTransaction',
      (server) => server.sendTransaction(tx),
      RPC_WRITE_TIMEOUT_MS,
      true
    );
  }

  async getTransaction(hash: string) {
    if (this.pinnedEndpoint) {
      return this.write(
        'getTransaction',
        (server) => server.getTransaction(hash),
        RPC_READ_TIMEOUT_MS,
        false
      );
    }
    return this.read(
      'getTransaction',
      (server) => server.getTransaction(hash),
      RPC_READ_TIMEOUT_MS
    );
  }

  /** Polling stays pinned to the transaction's endpoint and then releases the pin. */
  async pollTransaction(hash: string, options?: { attempts?: number }) {
    try {
      return await this.write(
        'pollTransaction',
        (server) => server.pollTransaction(hash, options),
        RPC_POLL_TIMEOUT_MS,
        true
      );
    } finally {
      this.pinnedEndpoint = null;
    }
  }
}

let defaultClient: RpcClient | null = null;

/** Returns the shared RPC client for the configured endpoint(s). */
export function getRpcClient(): RpcClient {
  if (!defaultClient) {
    defaultClient = new RpcClient(getRpcUrls());
  }
  return defaultClient;
}

/** Clears the cached client so tests or env changes get a fresh instance. */
export function resetRpcClient(): void {
  defaultClient = null;
}

/** The endpoint currently serving reads. */
export function getActiveRpcEndpoint(): string {
  return getRpcClient().getActiveEndpoint();
}

/** Snapshot of all endpoints and their circuit-breaker state. */
export function getRpcEndpointStatuses(): RpcEndpointStatus[] {
  return getRpcClient().getEndpointStatuses();
}
