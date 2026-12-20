import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resolveFederatedAddress,
  resolveStellarAddressFromName,
  resolveVerifiedFederationName,
} from '../federation';

const dedupedFetchMock = vi.fn((_key: string, fn: () => Promise<unknown>) => fn());
vi.mock('@/lib/horizonClient', () => ({
  dedupedFetch: (...args: [string, () => Promise<unknown>, number]) => dedupedFetchMock(...args),
  TTL: { FEDERATION: 600_000 },
}));

const fetchMock = vi.fn();
const VALID_ACCOUNT = 'GCI7N3HBCWNDW4XN22T7AILNGBOG2T3L6TFFC6EELZTYA3V2MOHK4GZ4';

describe('federation client helpers (route-backed)', () => {
  beforeEach(() => {
    dedupedFetchMock.mockClear();
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  it('returns the input unchanged for an empty address', async () => {
    expect(await resolveFederatedAddress('')).toBe('');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the verified name from the federation API', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ name: 'alice*example.com' }),
    });
    expect(await resolveFederatedAddress(VALID_ACCOUNT)).toBe('alice*example.com');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/federation/resolve?type=account&q=GCI7N3HBCWNDW4XN22T7AILNGBOG2T3L6TFFC6EELZTYA3V2MOHK4GZ4',
      expect.objectContaining({ headers: { Accept: 'application/json' } })
    );
  });

  it('returns the raw address when the API returns an unverified/null name', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ name: null }) });
    expect(await resolveFederatedAddress(VALID_ACCOUNT)).toBe(VALID_ACCOUNT);
  });

  it('returns the raw address when the API fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 502 });
    expect(await resolveFederatedAddress(VALID_ACCOUNT)).toBe(VALID_ACCOUNT);
  });
});

describe('resolveStellarAddressFromName', () => {
  beforeEach(() => {
    dedupedFetchMock.mockClear();
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  it('throws for a name without a domain separator', async () => {
    await expect(resolveStellarAddressFromName('alice')).rejects.toThrow(
      "Invalid federation name: must contain '*'"
    );
  });

  it('throws when the domain portion is missing', async () => {
    await expect(resolveStellarAddressFromName('alice*')).rejects.toThrow(
      'Invalid federation name: missing domain'
    );
  });

  it('throws the API error when resolution fails', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Federation not supported by example.com' }),
    });
    await expect(resolveStellarAddressFromName('alice*example.com')).rejects.toThrow(
      'Federation not supported by example.com'
    );
  });

  it('rejects a non-StrKey account id from the API', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ accountId: 'GRESOLVED' }) });
    await expect(resolveStellarAddressFromName('alice*example.com')).rejects.toThrow(
      'Invalid response from federation server'
    );
  });

  it('resolves to the validated account_id on success', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ accountId: VALID_ACCOUNT }) });
    expect(await resolveStellarAddressFromName('alice*example.com')).toBe(VALID_ACCOUNT);
  });

  it('wraps a non-Error rejection in a descriptive Error', async () => {
    fetchMock.mockImplementation(() => {
      throw 'raw string failure';
    });
    await expect(resolveStellarAddressFromName('alice*example.com')).rejects.toThrow(
      'Unable to resolve federation address: raw string failure'
    );
  });
});

describe('resolveVerifiedFederationName', () => {
  beforeEach(() => {
    dedupedFetchMock.mockClear();
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  it('returns the verified name', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ name: 'alice*example.com' }) });
    expect(await resolveVerifiedFederationName(VALID_ACCOUNT)).toBe('alice*example.com');
  });

  it('returns null when no name is verified', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ name: null }) });
    expect(await resolveVerifiedFederationName(VALID_ACCOUNT)).toBeNull();
  });
});
