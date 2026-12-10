import type { APIRoute } from 'astro';
import { findReview } from '../../lib/db';
import { reviewToMarkdown } from '../../lib/markdown';

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const slug = String(params.slug ?? '').toLowerCase();
  const review = slug ? await findReview(slug) : null;
  if (!review) {
    return new Response(`No personnel file for "${slug}". Request one: POST /api/review {"name": "${slug}"}\n`, {
      status: 404,
      headers: { 'content-type': 'text/markdown; charset=utf-8' },
    });
  }
  return new Response(reviewToMarkdown(review), {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=31536000',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
};
