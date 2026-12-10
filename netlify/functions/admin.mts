import type { Config } from '@netlify/functions';
import { timingSafeEqual } from 'node:crypto';
import { deleteReview } from '../../src/lib/db';
import { runReview } from '../../src/lib/pipeline';
import { cleanInput, toSlug } from '../../src/lib/slug';
import type { ReviewEvent } from '../../src/lib/types';

/**
 * POST /api/admin/file  { "name": "Netlify", "replace": true }
 * Seeds or re-files a review. Requires the x-admin-token header.
 */
function authorized(req: Request): boolean {
  const expected = process.env.STACK_RANKED_ADMIN_TOKEN ?? '';
  const given = req.headers.get('x-admin-token') ?? '';
  if (!expected || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export default async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!authorized(req)) return new Response('Not found', { status: 404 });

  const body = await req.json().catch(() => null);
  const name = cleanInput(body?.name);
  if (!name) return Response.json({ error: 'name required' }, { status: 400 });

  if (body?.replace === true) await deleteReview(toSlug(name));

  const events: ReviewEvent[] = [];
  await runReview(name, 'seed', (e) => events.push(e));
  const last = events.at(-1);
  if (last?.stage === 'done') {
    const r = last.review;
    return Response.json({
      ok: true,
      slug: r.slug,
      decision: r.body.decision,
      rating: r.body.rating,
      facts: r.facts.length,
      achievements: r.body.achievements.length,
      redacted: r.body.achievements.filter((a) => a.redacted).length,
      credits: r.credits,
      ms: r.durationMs,
    });
  }
  return Response.json({ ok: false, last }, { status: 422 });
};

export const config: Config = {
  path: '/api/admin/file',
  method: 'POST',
};
