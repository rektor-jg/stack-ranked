import type { APIRoute } from 'astro';
import { allSlugs } from '../lib/db';

export const prerender = false;

const SITE = 'https://stack-ranked.netlify.app';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: APIRoute = async () => {
  let rows: { slug: string; created_at: string }[] = [];
  try {
    rows = await allSlugs();
  } catch (err) {
    console.error('sitemap: database unavailable', err);
  }
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE}/`, lastmod: today, priority: '1.0' },
    { loc: `${SITE}/leaderboard`, lastmod: today, priority: '0.8' },
    { loc: `${SITE}/built`, lastmod: today, priority: '0.6' },
    ...rows.map((r) => ({
      loc: `${SITE}/r/${encodeURIComponent(r.slug)}`,
      lastmod: new Date(r.created_at).toISOString().slice(0, 10),
      priority: '0.7',
    })),
  ];
  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${u.lastmod}</lastmod><priority>${u.priority}</priority></url>`).join('\n') +
    '\n</urlset>\n';
  return new Response(body, {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600, stale-while-revalidate=86400',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
};
