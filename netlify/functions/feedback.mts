import type { Config, Context } from '@netlify/functions';
import { submitFeedback } from '../../src/lib/feedback';

/** POST /api/feedback  { "slug": "netlify", "body": "Ships on Fridays. Brave." } */
export default async (req: Request, context: Context) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const data = await req.json().catch(() => null);
  const result = await submitFeedback(data?.slug, data?.body, 'web', context.ip ?? 'unknown');
  return Response.json(result, { status: result.status, headers: { 'cache-control': 'no-store' } });
};

export const config: Config = {
  path: '/api/feedback',
  method: 'POST',
  rateLimit: {
    windowLimit: 5,
    windowSize: 180,
    aggregateBy: ['ip', 'domain'],
  },
};
