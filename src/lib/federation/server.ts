import { StrKey } from '@stellar/stellar-sdk';
import { STELLAR_NETWORK } from '@/constants';
import { assertSafeWebhookUrl } from '@/lib/net/safe-egress';

/**
 * Server-side federation resolution and verification (#1465).
 *
 * All outbound requests go through safe-egress (https only, public host only),
 * have a timeout, and never follow redirects. Results, including negative
 * results, are cached for a short time in memory.
 */

const FEDERATION_TIMEOUT_MS = 5_000;
const POSITIVE_TTL_MS = 5 * 60_000;
const NEGATIVE_TTL_MS = 60_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

async function cachedResult<T>(
  key: string,
  load: () => Promise<T>,
  ttlFor: (value: T) => number
): Promise<T> {
  const hit = cache.get(key) as CacheEntry<T> | undefined;
  if (hit && Date.now() < hit.expiresAt) return hit.value;
  const value = await load();
  cache.set(key, { value, expiresAt: Date.now() + ttlFor(value) });
  return value;
}

export function isValidFederationName(name: string): boolean {
  const parts = name.split('*');
  return parts.length === 2 && parts[0].trim().length > 0 && parts[1].trim().length > 0;
}

export function domainOfFederationName(name: string): string | null {
  if (!isValidFederationName(name)) return null;
  return name.split('*')[1].trim().toLowerCase();
}

export function isValidAccountId(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value.trim());
}

function isSafeDomain(domain: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(
    domain
  );
}

async function safeFetch(url: string, accept: string): Promise<Response> {
  const validated = await assertSafeWebhookUrl(url);
  return fetch(validated.toString(), {
    redirect: 'manual',
    headers: { Accept: accept },
    signal: AbortSignal.timeout(FEDERATION_TIMEOUT_MS),
  });
}

export async function getFederationServer(domain: string): Promise<string> {
  const normalized = domain.trim().toLowerCase();
  if (!isSafeDomain(normalized)) {
    throw new Error(`Invalid federation domain: ${domain}`);
  }

  const tomlUrl = `https://${normalized}/.well-known/stellar.toml`;
  const response = await safeFetch(tomlUrl, 'text/plain');
  if (!response.ok) {
    throw new Error(`Federation not supported by ${normalized}`);
  }

  const toml = await response.text();
  const match = toml.match(/FEDERATION_SERVER\s*=\s*"([^"]+)"/);
  if (!match) {
    throw new Error(`No FEDERATION_SERVER found for ${normalized}`);
  }

  const serverUrl = match[1].trim();
  // Rejects non-HTTPS servers, credentials, non-default ports, and non-public hosts.
  await assertSafeWebhookUrl(serverUrl);
  return serverUrl;
}

async function lookupFederationServer(
  serverUrl: string,
  type: 'name' | 'id',
  q: string
): Promise<unknown> {
  const url = new URL(serverUrl);
  url.searchParams.set('type', type);
  url.searchParams.set('q', q);
  const response = await safeFetch(url.toString(), 'application/json');
  if (!response.ok) {
    throw new Error(`Federation server returned ${response.status}`);
  }
  return response.json();
}

type NameResult = { ok: true; accountId: string } | { ok: false; error: string };

/**
 * Resolves a federation name to a Stellar account ID. The returned ID must be
 * a valid StrKey; the federation server URL must be HTTPS on a public host.
 */
export async function resolveNameToAccount(name: string): Promise<string> {
  const trimmed = name.trim();
  if (!trimmed.includes('*')) {
    throw new Error("Invalid federation name: must contain '*'");
  }
  const domain = domainOfFederationName(trimmed);
  if (!domain) {
    throw new Error('Invalid federation name: missing domain');
  }

  const result = await cachedResult<NameResult>(
    `name:${trimmed}`,
    async () => {
      try {
        const server = await getFederationServer(domain);
        const payload = (await lookupFederationServer(server, 'name', trimmed)) as {
          account_id?: unknown;
        } | null;
        const accountId =
          typeof payload?.account_id === 'string' ? payload.account_id.trim() : '';
        if (!isValidAccountId(accountId)) {
          return { ok: false, error: 'Invalid response from federation server' };
        }
        return { ok: true, accountId };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : `Failed to resolve name ${trimmed}`,
        };
      }
    },
    (value) => (value.ok ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS)
  );

  if (!result.ok) throw new Error(result.error);
  return result.accountId;
}

async function fetchHomeDomain(address: string): Promise<string | null> {
  const base =
    STELLAR_NETWORK === 'mainnet'
      ? 'https://horizon.stellar.org'
      : 'https://horizon-testnet.stellar.org';
  const response = await fetch(`${base}/accounts/${encodeURIComponent(address)}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(FEDERATION_TIMEOUT_MS),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { home_domain?: unknown; homeDomain?: unknown };
  const domain =
    typeof data.home_domain === 'string'
      ? data.home_domain
      : typeof data.homeDomain === 'string'
        ? data.homeDomain
        : null;
  return domain?.trim().toLowerCase() || null;
}

/**
 * Returns the account's federation name only when the name belongs to the
 * account's home_domain and its forward lookup returns the same account.
 */
export async function resolveVerifiedName(address: string): Promise<string | null> {
  const trimmed = address.trim();
  if (!isValidAccountId(trimmed)) return null;

  return cachedResult<string | null>(
    `account:${trimmed}`,
    async () => {
      try {
        const homeDomain = await fetchHomeDomain(trimmed);
        if (!homeDomain || !isSafeDomain(homeDomain)) return null;

        const server = await getFederationServer(homeDomain);
        const reverse = (await lookupFederationServer(server, 'id', trimmed)) as {
          stellar_address?: unknown;
        } | null;
        const name =
          typeof reverse?.stellar_address === 'string' ? reverse.stellar_address.trim() : '';
        if (!isValidFederationName(name)) return null;

        const nameDomain = domainOfFederationName(name);
        if (!nameDomain || nameDomain !== homeDomain) return null;

        const forward = (await lookupFederationServer(server, 'name', name)) as {
          account_id?: unknown;
        } | null;
        const forwardAccount =
          typeof forward?.account_id === 'string' ? forward.account_id.trim() : '';
        if (!isValidAccountId(forwardAccount) || forwardAccount !== trimmed) return null;

        return name;
      } catch {
        return null;
      }
    },
    (value) => (value ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS)
  );
}
