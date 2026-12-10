import type { Config } from '@netlify/functions';
import { runReview } from '../../src/lib/pipeline';
import { cleanInput } from '../../src/lib/slug';
import type { ReviewEvent } from '../../src/lib/types';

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
        await runReview(name, via, emit);
      } catch (err) {
        console.error(err);
        emit({ stage: 'error', message: 'HR is having a moment. Please try again in a minute.' });
      } finally {
        controller.close();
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
