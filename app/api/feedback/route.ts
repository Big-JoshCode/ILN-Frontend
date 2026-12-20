import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientKey } from '@/lib/rate-limit';
import { getSupabaseAdmin } from '@/lib/supabase';

const ALLOWED_CATEGORIES = ['Bug', 'Feature', 'UX', 'Other'];
const MAX_FEEDBACK_LENGTH = 5000;
const MAX_EMAIL_LENGTH = 320;
const RATE_LIMIT_MAX_REQUESTS = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_REQUEST_BYTES = 12_000;

/** Fence longer than any backtick run in the input so markdown cannot break out. */
function fenceFor(text: string): string {
  const runs = text.match(/`+/g) ?? [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0);
  return '`'.repeat(Math.max(3, longest + 1));
}

/** Neutralize @-mentions as a belt-and-braces measure inside the code fence. */
function neutralizeMentions(text: string): string {
  return text.replace(/@/g, '@\u200b');
}

function buildIssueBody(params: {
  rating: number;
  category: string;
  feedback: string;
  contactId: string | null;
}): string {
  const safeFeedback = neutralizeMentions(params.feedback);
  const fence = fenceFor(safeFeedback);
  const lines = [
    `**Rating:** ${params.rating} / 5 stars`,
    `**Category:** ${params.category}`,
    '**Feedback:**',
    `${fence}text`,
    safeFeedback,
    fence,
    '',
    `**Contact reference:** ${params.contactId ?? 'Not provided'}`,
  ];
  return lines.join('\n');
}

/**
 * Stores the optional contact email privately (service-role only table with
 * RLS). Returns an opaque contact ID, or null when no email was given or
 * private storage is unavailable. The email is never sent to GitHub.
 */
async function storePrivateContact(email: string | undefined): Promise<string | null> {
  if (!email) return null;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn('Feedback contact email not stored: private storage is not configured');
    return null;
  }
  const contactId = randomUUID();
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from('feedback_contacts')
      .insert({ id: contactId, email });
    if (error) {
      console.error('Failed to store feedback contact');
      return null;
    }
    return contactId;
  } catch {
    console.error('Failed to store feedback contact');
    return null;
  }
}

export async function POST(req: NextRequest) {
  const clientKey = getClientKey(req);
  const rateLimit = checkRateLimit(
    `feedback:${clientKey}`,
    RATE_LIMIT_MAX_REQUESTS,
    RATE_LIMIT_WINDOW_MS
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'rate_limit', retryAfter: rateLimit.retryAfterSeconds },
      { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } }
    );
  }

  try {
    const contentLength = Number(req.headers.get('content-length') ?? 0);
    if (contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'request_too_large' }, { status: 413 });
    }
    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }
    const { rating, category, feedback, email } = body as Record<string, unknown>;

    if (!rating || !category || !feedback) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Invalid rating' }, { status: 400 });
    }

    if (typeof category !== 'string' || !ALLOWED_CATEGORIES.includes(category)) {
      return NextResponse.json({ error: 'Invalid category' }, { status: 400 });
    }

    if (
      typeof feedback !== 'string' ||
      feedback.trim().length === 0 ||
      feedback.length > MAX_FEEDBACK_LENGTH
    ) {
      return NextResponse.json({ error: 'Invalid feedback' }, { status: 400 });
    }

    let validEmail: string | undefined;
    if (email !== undefined && email !== null && email !== '') {
      if (typeof email !== 'string' || email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email)) {
        return NextResponse.json({ error: 'Invalid email' }, { status: 400 });
      }
      validEmail = email;
    }

    const githubToken = process.env.GITHUB_TOKEN;
    const githubOwner = process.env.GITHUB_OWNER;
    const githubRepo = process.env.GITHUB_REPO;

    if (githubToken && githubOwner && githubRepo) {
      const contactId = await storePrivateContact(validEmail);
      const issueTitle = `[Feedback] ${category}: ${rating} stars`;
      const issueBody = buildIssueBody({ rating, category, feedback, contactId });

      const response = await fetch(
        `https://api.github.com/repos/${githubOwner}/${githubRepo}/issues`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${githubToken}`,
            Accept: 'application/vnd.github.v3+json',
            'Content-Type': 'application/json',
            'User-Agent': 'ILN-Feedback-Widget',
          },
          body: JSON.stringify({
            title: issueTitle,
            body: issueBody,
            labels: ['feedback', category.toLowerCase()],
          }),
        }
      );

      if (response.status === 403 || response.status === 429) {
        const retryAfter = response.headers.get('Retry-After');
        return NextResponse.json(
          { error: 'rate_limit', retryAfter: retryAfter ? parseInt(retryAfter) : 60 },
          { status: 429 }
        );
      }

      if (!response.ok) {
        console.error('GitHub API error while creating feedback issue');
        throw new Error('Failed to create GitHub issue');
      }

      return NextResponse.json({ success: true });
    } else {
      // For development or if GitHub is not configured
      console.warn('Feedback received while GitHub integration is unavailable');
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Feedback submission error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
