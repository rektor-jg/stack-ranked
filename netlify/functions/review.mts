import type { Config } from '@netlify/functions';
import { runReview } from '../../src/lib/pipeline';
import { cleanInput } from '../../src/lib/slug';
import type { ReviewEvent } from '../../src/lib/types';
import { findReview } from '../../src/lib/db';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function mockReview(name: string, emit: (e: ReviewEvent) => void) {
  const review = (await findReview('netlify')) ?? (await findReview('kubernetes'));
  if (!review) return emit({ stage: 'error', message: 'Mock mode needs a filed review in the local database.' });
  emit({ stage: 'opened', displayName: name, slug: review.slug, cached: false });
  for (const source of review.sources) {
    await sleep(500);
    emit({ stage: 'source', source });
  }
  await sleep(900);
  emit({ stage: 'drafting' });
  await sleep(2200);
  emit({ stage: 'compliance' });
  await sleep(1500);
  emit({ stage: 'done', review: { ...review, requests: 1 } });
}

/**
 * POST /api/review  { "name": "Netlify" }
 * Streams NDJSON events so the form can start filling in within a second.
 */
export default async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const body = await req.json().catch(() => null);
  const name = cleanInput(body?.name);
  if (!name) return Response.json({ error: 'Type something to review.' }, { status: 400 });
  const via = body?.via === 'agent' ? 'agent' : 'web';

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: ReviewEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      try {
        // Local UI testing only: replay a filed review as a fake stream (never set in production).
        if (process.env.STACK_RANKED_MOCK === '1' && process.env.NETLIFY_DEV === 'true') {
          await mockReview(name, emit);
          return;
        }
        await runReview(name, via, emit);
      } catch (err) {
        console.error(err);
        emit({ stage: 'error', message: 'HR is having a moment. Please try again in a minute.' });
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
};

export const config: Config = {
  path: '/api/review',
  method: 'POST',
  // Protects the AI budget: each visitor gets a handful of reviews per 3 minutes.
  rateLimit: {
    windowLimit: 6,
    windowSize: 180,
    aggregateBy: ['ip', 'domain'],
  },
};
