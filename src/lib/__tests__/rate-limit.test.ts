import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getClientKey } from '@/lib/rate-limit';

function request(headers: Record<string, string> = {}) {
  return new Request('http://localhost/api', { headers });
}

const SPOOFED = { 'x-forwarded-for': '1.2.3.4, 198.51.100.7' };

describe('getClientKey', () => {
  beforeEach(() => {
    vi.stubEnv('TRUSTED_PROXY_HOPS', '');
    vi.stubEnv('VERCEL', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('ignores a spoofed leftmost X-Forwarded-For entry', () => {
    expect(getClientKey(request(SPOOFED))).toBe('198.51.100.7');
  });

  it('counts configured hops from the right', () => {
    vi.stubEnv('TRUSTED_PROXY_HOPS', '2');
    const headers = { 'x-forwarded-for': '1.2.3.4, 198.51.100.7, 10.0.0.1' };
    expect(getClientKey(request(headers))).toBe('198.51.100.7');
    expect(getClientKey(request({ 'x-forwarded-for': '198.51.100.7' }))).toBe('unknown');
  });

  it('trusts no header when hops is 0 or invalid', () => {
    for (const hops of ['0', '-1', 'abc']) {
      vi.stubEnv('TRUSTED_PROXY_HOPS', hops);
      expect(getClientKey(request(SPOOFED))).toBe('unknown');
    }
  });

  it('uses the platform header on Vercel', () => {
    vi.stubEnv('VERCEL', '1');
    expect(getClientKey(request({ ...SPOOFED, 'x-real-ip': '203.0.113.9' }))).toBe('203.0.113.9');
    expect(getClientKey(request(SPOOFED))).toBe('unknown');
  });

  it('falls back to a constant key without forwarding headers', () => {
    expect(getClientKey(request())).toBe('unknown');
  });
});
