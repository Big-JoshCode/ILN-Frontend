import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveNameToAccount, resolveVerifiedName } from '../server';

vi.mock('@/lib/net/safe-egress', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/net/safe-egress')>();
  return {
    ...actual,
    // Avoid real DNS lookups in tests; the real code validates https/port/credentials.
    assertPublicHost: vi.fn().mockResolvedValue(undefined),
  };
});

const ACCOUNT = 'GCI7N3HBCWNDW4XN22T7AILNGBOG2T3L6TFFC6EELZTYA3V2MOHK4GZ4';
const OTHER_ACCOUNT = 'GBQD2MXHXD2SRHRQZRZ5JZ4UNLMTMLZNNDJHCQXIJXE2ANBV5IDWB2XK';

const TOML = 'FEDERATION_SERVER = "https://fed.example.com/federation"';

function jsonResponse(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => body, text: async () => JSON.stringify(body) };
}
function textResponse(text: string) {
  return { ok: true, status: 200, text: async () => text };
}

const fetchMock = vi.fn();

describe('federation server verification (#1465)', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  it('rejects a non-StrKey account id from a federation server', async () => {
    fetchMock
      .mockResolvedValueOnce(textResponse(TOML))
      .mockResolvedValueOnce(jsonResponse({ account_id: 'GRESOLVED' }));
    await expect(resolveNameToAccount('alice*example.com')).rejects.toThrow(
      'Invalid response from federation server'
    );
  });

  it('resolves a valid name to a StrKey account id', async () => {
    fetchMock
      .mockResolvedValueOnce(textResponse(TOML))
      .mockResolvedValueOnce(jsonResponse({ account_id: ACCOUNT }));
    await expect(resolveNameToAccount('alice*example.com')).resolves.toBe(ACCOUNT);
  });

  it('rejects a non-HTTPS federation server url', async () => {
    fetchMock.mockResolvedValueOnce(
      textResponse('FEDERATION_SERVER = "http://fed.example.com/federation"')
    );
    await expect(resolveNameToAccount('alice*insecure.example')).rejects.toThrow(/https/i);
  });

  it('rejects a name whose domain differs from home_domain', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ home_domain: 'example.com' }))
      .mockResolvedValueOnce(textResponse(TOML))
      .mockResolvedValueOnce(jsonResponse({ stellar_address: 'alice*evil.com' }));
    await expect(resolveVerifiedName(ACCOUNT)).resolves.toBeNull();
  });

  it('rejects a name whose forward lookup returns another account', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ home_domain: 'example.com' }))
      .mockResolvedValueOnce(textResponse(TOML))
      .mockResolvedValueOnce(jsonResponse({ stellar_address: 'alice*example.com' }))
      .mockResolvedValueOnce(jsonResponse({ account_id: OTHER_ACCOUNT }));
    await expect(resolveVerifiedName(ACCOUNT)).resolves.toBeNull();
  });

  it('returns a name that passes the domain and round-trip checks', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ home_domain: 'example.com' }))
      .mockResolvedValueOnce(textResponse(TOML))
      .mockResolvedValueOnce(jsonResponse({ stellar_address: 'alice*example.com' }))
      .mockResolvedValueOnce(jsonResponse({ account_id: ACCOUNT }));
    await expect(resolveVerifiedName(ACCOUNT)).resolves.toBe('alice*example.com');
  });

  it('uses a timeout signal for federation fetches', async () => {
    fetchMock
      .mockResolvedValueOnce(textResponse(TOML))
      .mockResolvedValueOnce(jsonResponse({ account_id: ACCOUNT }));
    await resolveNameToAccount('bob*example.com');
    for (const call of fetchMock.mock.calls) {
      expect(call[1]?.signal).toBeInstanceOf(AbortSignal);
    }
  });
});
