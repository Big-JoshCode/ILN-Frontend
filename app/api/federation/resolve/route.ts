import { NextRequest, NextResponse } from 'next/server';
import {
  isValidAccountId,
  resolveNameToAccount,
  resolveVerifiedName,
} from '@/lib/federation/server';

export const runtime = 'nodejs';

/**
 * Allow-listed federation endpoint (#1465). The browser never contacts
 * arbitrary federation domains itself; this route performs the lookup with
 * SSRF-safe egress and round-trip verification.
 */
export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get('type');
  const q = req.nextUrl.searchParams.get('q')?.trim() ?? '';

  if (!q) {
    return NextResponse.json({ error: 'Missing q parameter' }, { status: 400 });
  }

  if (type === 'name') {
    try {
      const accountId = await resolveNameToAccount(q);
      return NextResponse.json(
        { accountId },
        { headers: { 'Cache-Control': 'private, max-age=300' } }
      );
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Unable to resolve federation name' },
        { status: 404 }
      );
    }
  }

  if (type === 'account') {
    if (!isValidAccountId(q)) {
      return NextResponse.json({ error: 'Invalid Stellar address' }, { status: 400 });
    }
    const name = await resolveVerifiedName(q);
    return NextResponse.json(
      { name },
      { headers: { 'Cache-Control': 'private, max-age=60' } }
    );
  }

  return NextResponse.json({ error: 'Unsupported federation lookup type' }, { status: 400 });
}
