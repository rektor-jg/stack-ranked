import type { Config, Context } from '@netlify/functions';
import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { findReview } from '../../src/lib/db';
import { RATING_LABELS } from '../../src/lib/types';
import { decisionLabel, hue, initials } from '../../src/lib/ui';

/** GET /og/{slug}.png → 1200×630 share card for a review. /og/_home.png → site card. */

const C = {
  bg: '#f4f6fa',
  surface: '#ffffff',
  border: '#e3e7ef',
  text: '#121a2b',
  text2: '#4a5568',
  text3: '#6b7486',
  brand: '#1d4ed8',
  brandSoft: '#e8efff',
  star: '#f2a516',
  starOff: '#d9dee8',
};

const PILL: Record<string, [string, string]> = {
  Promoted: ['#e3f5e9', '#15803d'],
  'Performance Improvement Plan': ['#fde8e6', '#c2261d'],
  'Lateral Move': ['#fdf1df', '#b45309'],
  'Promoted to Legacy': ['#f0e9ff', '#6d28d9'],
  Retained: ['#e8efff', '#1e3a8a'],
};

function asset(rel: string): string {
  for (const base of [process.cwd(), join(process.cwd(), '..'), '/var/task']) {
    const p = join(base, rel);
    if (existsSync(p)) return p;
  }
  return join(process.cwd(), rel);
}

type Font = { name: string; data: Buffer; weight: 400 | 600 | 800; style: 'normal' };
let setup: Promise<Font[]> | null = null;
function init() {
  if (!setup) {
    setup = (async () => {
      await initWasm(await readFile(asset('node_modules/@resvg/resvg-wasm/index_bg.wasm')));
      const [r, sb, xb, mono] = await Promise.all([
        readFile(asset('og-assets/inter-latin-400-normal.woff')),
        readFile(asset('og-assets/inter-latin-600-normal.woff')),
        readFile(asset('og-assets/inter-latin-800-normal.woff')),
        readFile(asset('og-assets/ibm-plex-mono-latin-400-normal.woff')),
      ]);
      return [
        { name: 'Inter', data: r, weight: 400, style: 'normal' },
        { name: 'Inter', data: sb, weight: 600, style: 'normal' },
        { name: 'Inter', data: xb, weight: 800, style: 'normal' },
        { name: 'Mono', data: mono, weight: 400, style: 'normal' },
      ];
    })();
  }
  return setup;
}

type Node = { type: string; props: Record<string, unknown> };
const el = (style: Record<string, unknown>, ...children: (Node | string)[]): Node => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children: children.length === 1 ? children[0] : children },
});

function logo(): Node {
  return el(
    { alignItems: 'center', gap: 12 },
    el(
      { width: 34, height: 34, borderRadius: 9, background: C.brand, alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 4 },
      el({ width: 16, height: 4, borderRadius: 2, background: '#fff' }, ''),
      el({ width: 16, height: 4, borderRadius: 2, background: '#fff' }, ''),
      el({ width: 16, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.55)' }, ''),
    ),
    el({ fontFamily: 'Inter', fontWeight: 800, fontSize: 26, color: C.text }, 'Stack Ranked'),
  );
}

const STAR_PATH = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z';
function star(fill: string, size: number): Node {
  return {
    type: 'svg',
    props: {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      children: { type: 'path', props: { d: STAR_PATH, fill } },
    },
  };
}

function stars(rating: number, size = 34): Node {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
  return el({ gap: 4, alignItems: 'center' }, ...[1, 2, 3, 4, 5].map((i) => star(i <= n ? C.star : C.starOff, size)));
}

function pill(decision: string, size = 26): Node {
  const [bg, fg] = PILL[decision] ?? PILL.Retained;
  return el(
    { alignItems: 'center', gap: Math.round(size * 0.4), background: bg, color: fg, borderRadius: 999, padding: `${Math.round(size * 0.38)}px ${Math.round(size * 0.85)}px`, fontFamily: 'Inter', fontWeight: 800, fontSize: size, letterSpacing: 1.5 },
    el({ width: Math.round(size * 0.45), height: Math.round(size * 0.45), borderRadius: 999, background: fg }, ''),
    decisionLabel(decision).toUpperCase(),
  );
}

function frame(inner: Node[]): Node {
  return el(
    { width: 1200, height: 630, background: C.bg, padding: '40px 56px', boxSizing: 'border-box', flexDirection: 'column', gap: 28 },
    el({ justifyContent: 'space-between', alignItems: 'center' }, logo(), el({ fontFamily: 'Inter', fontSize: 22, color: C.text3, border: `2px solid ${C.border}`, borderRadius: 999, padding: '6px 18px' }, 'Review cycle 2026')),
    el(
      { flexGrow: 1, flexDirection: 'column', background: C.surface, border: `2px solid ${C.border}`, borderRadius: 20, padding: '40px 48px', boxShadow: '0 16px 40px rgba(16,24,40,0.10)' },
      ...inner,
    ),
  );
}

function sample(name: string, decision: string): Node {
  return el(
    { alignItems: 'center', gap: 12, marginRight: 18 },
    el({ fontFamily: 'Inter', fontWeight: 600, fontSize: 24, color: C.text }, name),
    pill(decision, 18),
  );
}

function homeCard(): Node {
  return frame([
    el({ fontFamily: 'Inter', fontWeight: 600, fontSize: 22, color: C.text3, letterSpacing: 2 }, '2026 PERFORMANCE REVIEWS'),
    el(
      { marginTop: 14, fontFamily: 'Inter', fontWeight: 800, fontSize: 76, lineHeight: 1.05, color: C.text, flexWrap: 'wrap' },
      'What if ',
      el({ color: C.brand, marginLeft: 18, marginRight: 18 }, 'Netlify'),
      'were your employee?',
    ),
    el(
      { marginTop: 22, fontFamily: 'Inter', fontSize: 30, color: C.text2, lineHeight: 1.35 },
      'Type any company, tool or habit. Promoted, or PIP?',
    ),
    el(
      { marginTop: 'auto', gap: 16, borderTop: `2px solid ${C.border}`, paddingTop: 24, alignItems: 'center' },
      sample('Reply-all', 'Performance Improvement Plan'),
      sample('Kubernetes', 'Promoted'),
      sample('Mondays', 'Retained'),
    ),
  ]);
}

export default async (req: Request, context: Context) => {
  const file = (context.params?.['0'] ?? new URL(req.url).pathname.split('/').pop() ?? '').toString();
  const slug = file.replace(/\.png$/i, '').toLowerCase().slice(0, 60);

  let node: Node;
  let maxAge = 86400;
  const review = slug && slug !== '_home' ? await findReview(slug) : null;
  if (!review) {
    node = homeCard();
    if (slug && slug !== '_home') maxAge = 300;
  } else {
    const b = review.body;
    const name = review.displayName;
    const h = hue(review.slug);
    const nameSize = name.length > 24 ? 52 : name.length > 16 ? 62 : 72;
    const title = b.jobTitle.length > 64 ? b.jobTitle.slice(0, 62).replace(/\s+\S*$/, '') + '…' : b.jobTitle;
    node = frame([
      el({ fontFamily: 'Inter', fontWeight: 600, fontSize: 22, color: C.text3, letterSpacing: 2 }, '2026 ANNUAL PERFORMANCE REVIEW'),
      el(
        { marginTop: 22, alignItems: 'center', gap: 28 },
        el(
          { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', background: `hsl(${h}, 75%, 92%)`, color: `hsl(${h}, 55%, 30%)`, fontFamily: 'Inter', fontWeight: 800, fontSize: 42, flexShrink: 0 },
          initials(name),
        ),
        el(
          { flexDirection: 'column', flexGrow: 1, flexShrink: 1 },
          el({ fontFamily: 'Inter', fontWeight: 800, fontSize: nameSize, color: C.text, lineHeight: 1.05 }, name),
          el({ marginTop: 10, fontFamily: 'Inter', fontWeight: 600, fontSize: 28, color: C.text2, lineHeight: 1.25 }, title),
          el({ marginTop: 10, fontFamily: 'Inter', fontSize: 22, color: C.text3 }, `Reports to ${b.manager.length > 48 ? b.manager.slice(0, 46) + '…' : b.manager}`),
        ),
      ),
      el(
        { marginTop: 'auto', justifyContent: 'space-between', alignItems: 'center', borderTop: `2px solid ${C.border}`, paddingTop: 26 },
        el(
          { alignItems: 'center', gap: 18 },
          stars(b.rating),
          el({ fontFamily: 'Inter', fontWeight: 600, fontSize: 28, color: C.text }, RATING_LABELS[b.rating]),
        ),
        pill(b.decision),
      ),
    ]);
    maxAge = 31536000;
  }

  const fonts = await init();
  const svg = await satori(node as any, { width: 1200, height: 630, fonts });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
  return new Response(png as unknown as BodyInit, {
    headers: {
      'content-type': 'image/png',
      'Netlify-CDN-Cache-Control': `public, durable, s-maxage=${maxAge}`,
      'Cache-Control': 'public, max-age=3600',
    },
  });
};

export const config: Config = {
  path: '/og/*',
};
