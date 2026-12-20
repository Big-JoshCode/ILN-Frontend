/**
 * Lightweight in-memory rate limiter for Next.js API routes.
 *
 * This is a best-effort, per-instance fixed-window limiter. It does not
 * share state across serverless instances/regions, so it should be treated
 * as a defense-in-depth control rather than a hard guarantee - see
 * docs/api-routes.md for the documented limitation and upgrade path (e.g.
 * a shared store such as Upstash/Redis) if stricter enforcement is needed.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// Periodically drop expired buckets so long-lived server instances don't leak memory.
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup(now: number) {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Returns whether `key` is still within `limit` requests per `windowMs`.
 */
export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  cleanup(now);

  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000) };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

const UNKNOWN_CLIENT = 'unknown';

/**
 * Client identifier for rate limiting.
 *
 * Proxies append to `X-Forwarded-For`, so its leftmost entries are whatever the
 * client sent and are never trusted. The key comes from, in order:
 *
 * 1. `TRUSTED_PROXY_HOPS=N`: the Nth `X-Forwarded-For` entry from the right.
 *    `0` trusts no header.
 * 2. On Vercel (`VERCEL=1`): `x-vercel-forwarded-for`, then `x-real-ip`, which
 *    the platform sets itself.
 * 3. Otherwise one trusted hop: the rightmost `X-Forwarded-For` entry, then
 *    `x-real-ip`.
 *
 * Requests with no trusted value share the `unknown` bucket.
 */
export function getClientKey(req: Request): string {
  const configured = process.env.TRUSTED_PROXY_HOPS?.trim();
  if (configured) {
    const hops = Number(configured);
    if (!Number.isInteger(hops) || hops < 1) return UNKNOWN_CLIENT;
    return forwardedHop(req, hops) ?? UNKNOWN_CLIENT;
  }

  if (process.env.VERCEL === '1') {
    return (
      headerValue(req, 'x-vercel-forwarded-for') ?? headerValue(req, 'x-real-ip') ?? UNKNOWN_CLIENT
    );
  }

  return forwardedHop(req, 1) ?? headerValue(req, 'x-real-ip') ?? UNKNOWN_CLIENT;
}

function headerValue(req: Request, name: string): string | null {
  return req.headers.get(name)?.trim() || null;
}

/** The `X-Forwarded-For` entry `hops` positions from the right. */
function forwardedHop(req: Request, hops: number): string | null {
  const entries = req.headers.get('x-forwarded-for')?.split(',') ?? [];
  return entries[entries.length - hops]?.trim() || null;
}
