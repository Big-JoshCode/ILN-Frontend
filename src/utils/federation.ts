import { dedupedFetch, TTL } from '@/lib/horizonClient';

/**
 * Client-side federation helpers. All network lookups go through the
 * same-origin `/api/federation/resolve` route, which validates the name and
 * performs a round-trip check before returning it (#1465).
 */

const FEDERATION_API = '/api/federation/resolve';
const STELLAR_ADDRESS_RE = /^G[A-Z2-7]{55}$/;

function federationLookup(type: 'account' | 'name', q: string): Promise<Response> {
  return fetch(`${FEDERATION_API}?type=${type}&q=${encodeURIComponent(q)}`, {
    headers: { Accept: 'application/json' },
  });
}

/**
 * Resolves a Stellar address to its verified federation name
 * (e.g. alice*example.com). Returns the input address when no verified name
 * exists.
 */
export async function resolveFederatedAddress(address: string): Promise<string> {
  if (!address) return address;

  return dedupedFetch(
    `federation:${address}`,
    async () => {
      try {
        const response = await federationLookup('account', address);
        if (!response.ok) return address;
        const payload = (await response.json()) as { name?: unknown };
        return typeof payload?.name === 'string' && payload.name.includes('*')
          ? payload.name
          : address;
      } catch {
        return address;
      }
    },
    TTL.FEDERATION
  );
}

/**
 * Resolves a federation name (e.g. alice*example.com) to a Stellar account ID.
 */
export async function resolveStellarAddressFromName(name: string): Promise<string> {
  if (!name.includes('*')) {
    throw new Error("Invalid federation name: must contain '*'");
  }

  const [, domain] = name.split('*');
  if (!domain) {
    throw new Error('Invalid federation name: missing domain');
  }

  return dedupedFetch(
    `federation_name:${name}`,
    async () => {
      try {
        const response = await federationLookup('name', name);
        const payload = (await response.json().catch(() => ({}))) as {
          accountId?: unknown;
          error?: unknown;
        };
        if (!response.ok) {
          throw new Error(
            typeof payload.error === 'string' ? payload.error : `Failed to resolve name ${name}`
          );
        }
        if (
          typeof payload.accountId !== 'string' ||
          !STELLAR_ADDRESS_RE.test(payload.accountId)
        ) {
          throw new Error('Invalid response from federation server');
        }
        return payload.accountId;
      } catch (err: unknown) {
        if (err instanceof Error) {
          throw err;
        }
        throw new Error(`Unable to resolve federation address: ${String(err)}`);
      }
    },
    TTL.FEDERATION
  );
}

/**
 * Returns the account's verified federation name, or null when no verified
 * name exists.
 */
export async function resolveVerifiedFederationName(address: string): Promise<string | null> {
  if (!address) return null;

  return dedupedFetch(
    `federation_verified:${address}`,
    async () => {
      try {
        const response = await federationLookup('account', address);
        if (!response.ok) return null;
        const payload = (await response.json()) as { name?: unknown };
        return typeof payload?.name === 'string' && payload.name.includes('*')
          ? payload.name
          : null;
      } catch {
        return null;
      }
    },
    TTL.FEDERATION
  );
}
