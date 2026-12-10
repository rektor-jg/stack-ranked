import type { APIRoute } from 'astro';
import { approvedFeedback } from '../../../lib/db';

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const slug = String(params.slug ?? '').toLowerCase().slice(0, 60);
  const rows = slug ? await approvedFeedback(slug, 6) : [];
  return Response.json(
    { items: rows.map((r) => ({ body: r.body, via: r.via, at: r.created_at })) },
    {
      headers: {
        // Short CDN cache keeps the database asleep between bursts of visitors.
        'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=60, stale-while-revalidate=300',
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    },
  );
};
