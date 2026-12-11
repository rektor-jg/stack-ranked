import type { Config, Context } from '@netlify/functions';
import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { findReview } from '../../src/lib/db';
import { RATING_LABELS } from '../../src/lib/types';
import { decisionLabel, hue, initials, TYPE_ICONS } from '../../src/lib/ui';

/** GET /og/{slug}.png → 1200×630 share card for a review. /og/_home.png → site card. */

const C = {
  bg: '#f5f4fd',
  surface: '#ffffff',
  border: '#e4e2f5',
  text: '#2e335b',
  text2: '#555a7e',
  text3: '#7f83a2',
  brand: '#2e335b',
  star: '#f2a516',
  starOff: '#d9d7ec',
};

const PILL: Record<string, [string, string]> = {
  Promoted: ['#e3f6ec', '#1f7a4d'],
  'Performance Improvement Plan': ['#fdecee', '#c23a45'],
  'Lateral Move': ['#fbf1dc', '#96650f'],
  'Promoted to Legacy': ['#efe8fb', '#6a3fb5'],
  Retained: ['#e9e8fb', '#3d44b0'],
};

function asset(rel: string): string {
  for (const base of [process.cwd(), join(process.cwd(), '..'), '/var/task']) {
    const p = join(base, rel);
    if (existsSync(p)) return p;
  }
  return join(process.cwd(), rel);
}

type Font = { name: string; data: Buffer; weight: 400 | 700; style: 'normal' };
let heroDataUri = '';
let setup: Promise<Font[]> | null = null;
function init() {
  if (!setup) {
    setup = (async () => {
      await initWasm(await readFile(asset('node_modules/@resvg/resvg-wasm/index_bg.wasm')));
      const [display, regular, hero] = await Promise.all([
        readFile(asset('og-assets/manrope-latin-700-normal.woff')),
        readFile(asset('og-assets/inter-latin-400-normal.woff')),
        readFile(asset('og-assets/hero.jpg')),
      ]);
      heroDataUri = `data:image/jpeg;base64,${hero.toString('base64')}`;
      return [
        { name: 'Display', data: display, weight: 700, style: 'normal' },
        { name: 'Sans', data: regular, weight: 400, style: 'normal' },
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
      { width: 34, height: 34, borderRadius: 9, background: '#ffffff', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 4 },
      el({ width: 16, height: 4, borderRadius: 2, background: '#2e335b' }, ''),
      el({ width: 16, height: 4, borderRadius: 2, background: '#2e335b' }, ''),
      el({ width: 16, height: 4, borderRadius: 2, background: 'rgba(46,51,91,0.45)' }, ''),
    ),
    el({ fontFamily: 'Display', fontWeight: 700, fontSize: 28, color: '#ffffff' }, 'Stack Ranked'),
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
    { alignItems: 'center', gap: Math.round(size * 0.4), background: bg, color: fg, borderRadius: 999, padding: `${Math.round(size * 0.38)}px ${Math.round(size * 0.85)}px`, fontFamily: 'Sans', fontSize: Math.round(size * 0.8), letterSpacing: 1 },
    el({ width: Math.round(size * 0.45), height: Math.round(size * 0.45), borderRadius: 999, background: fg }, ''),
    decisionLabel(decision).toUpperCase(),
  );
}

function frame(inner: Node[]): Node {
  return {
    type: 'div',
    props: {
      style: { display: 'flex', position: 'relative', width: 1200, height: 630, overflow: 'hidden' },
      children: [
        { type: 'img', props: { src: heroDataUri, width: 1200, height: 675, style: { position: 'absolute', top: -20, left: 0, width: 1200, height: 675 } } },
        el({ position: 'absolute', top: 0, left: 0, width: 1200, height: 630, backgroundImage: 'linear-gradient(180deg, rgba(38,34,110,0.55) 0%, rgba(52,46,140,0.35) 100%)' }, ''),
        el(
          { position: 'absolute', top: 0, left: 0, width: 1200, height: 630, padding: '34px 56px 44px', boxSizing: 'border-box', flexDirection: 'column', gap: 24 },
          el({ justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.3)', paddingBottom: 18 }, logo(), el({ fontFamily: 'Sans', fontSize: 22, color: 'rgba(255,255,255,0.9)', letterSpacing: 1 }, 'Review cycle 2026')),
          el(
            { flexGrow: 1, flexDirection: 'column', background: 'rgba(255,255,255,0.92)', border: '2px solid rgba(255,255,255,0.9)', borderRadius: 30, padding: '34px 44px', boxShadow: '0 30px 60px rgba(20,16,70,0.35)' },
            ...inner,
          ),
        ),
      ],
    },
  };
}

function monogram(name: string, slug: string, type: string): Node {
  const h = hue(slug);
  const icon = TYPE_ICONS[type];
  const badge: Node | null = icon
    ? el(
        { position: 'absolute', right: -6, bottom: -6, width: 48, height: 48, borderRadius: 24, background: '#ffffff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(46,51,91,0.2)', color: `hsl(${h}, 40%, 32%)` },
        {
          type: 'svg',
          props: {
            width: 28,
            height: 28,
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: `hsl(${h}, 40%, 32%)`,
            strokeWidth: 1.8,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            children: { type: 'path', props: { d: icon } },
          },
        },
      )
    : null;
  return el(
    { position: 'relative', width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', background: `hsl(${h}, 78%, 91%)`, color: `hsl(${h}, 42%, 28%)`, fontFamily: 'Display', fontWeight: 700, fontSize: 42, flexShrink: 0 },
    initials(name),
    ...(badge ? [badge] : []),
  );
}

function sample(name: string, decision: string): Node {
  return el(
    { alignItems: 'center', gap: 12, marginRight: 18 },
    el({ fontFamily: 'Display', fontWeight: 700, fontSize: 24, color: C.text }, name),
    pill(decision, 18),
  );
}

function homeCard(): Node {
  return frame([
    el({ fontFamily: 'Sans', fontWeight: 400, fontSize: 18, letterSpacing: 2, color: C.text3 }, '2026 PERFORMANCE REVIEWS'),
    el(
      { marginTop: 14, fontFamily: 'Display', fontWeight: 700, fontSize: 80, lineHeight: 1.02, letterSpacing: -2, color: C.text, flexWrap: 'wrap' },
      'What if ',
      el({ color: '#4a4fc4', marginLeft: 18, marginRight: 18 }, 'Netlify'),
      'were your employee?',
    ),
    el(
      { marginTop: 22, fontFamily: 'Sans', fontSize: 30, color: C.text2, lineHeight: 1.35 },
      'Type any company, tool or habit. Promoted, or PIP?',
    ),
    el(
      { marginTop: 'auto', gap: 16, borderTop: `2px solid ${C.border}`, paddingTop: 22, alignItems: 'center' },
      sample('Reply-all', 'Performance Improvement Plan'),
      sample('Kubernetes', 'Promoted'),
      sample('Mondays', 'Retained'),
    ),
  ]);
}

export default async (req: Request, context: Context) => {
  // /og/v3/{slug}.png (the version segment only busts the CDN cache) → last segment is the slug.
  const file = decodeURIComponent(new URL(req.url).pathname.split('/').pop() ?? '');
  const slug = file.replace(/\.png$/i, '').toLowerCase().slice(0, 60);
  const fonts = await init(); // also loads the background photo used by frame()

  let node: Node;
  let maxAge = 86400;
  const review = slug && slug !== '_home' ? await findReview(slug) : null;
  if (!review) {
    node = homeCard();
    if (slug && slug !== '_home') maxAge = 300;
  } else {
    const b = review.body;
    const name = review.displayName;
    const nameSize = name.length > 24 ? 52 : name.length > 16 ? 62 : 72;
    const title = b.jobTitle.length > 64 ? b.jobTitle.slice(0, 62).replace(/\s+\S*$/, '') + '…' : b.jobTitle;
    node = frame([
      el({ fontFamily: 'Sans', fontWeight: 400, fontSize: 18, letterSpacing: 2, color: C.text3 }, '2026 ANNUAL PERFORMANCE REVIEW'),
      el(
        { marginTop: 22, alignItems: 'center', gap: 28 },
        monogram(name, review.slug, review.subjectType),
        el(
          { flexDirection: 'column', flexGrow: 1, flexShrink: 1 },
          el({ fontFamily: 'Display', fontWeight: 700, fontSize: nameSize, letterSpacing: -2, color: C.text, lineHeight: 1.05 }, name),
          el({ marginTop: 10, fontFamily: 'Display', fontWeight: 700, fontSize: 28, color: C.text2, lineHeight: 1.25 }, title),
          el({ marginTop: 10, fontFamily: 'Sans', fontSize: 22, color: C.text3 }, `Reports to ${b.manager.length > 48 ? b.manager.slice(0, 46) + '…' : b.manager}`),
        ),
      ),
      el(
        { marginTop: 'auto', justifyContent: 'space-between', alignItems: 'center', borderTop: `2px solid ${C.border}`, paddingTop: 24 },
        el(
          { alignItems: 'center', gap: 18 },
          stars(b.rating),
          el({ fontFamily: 'Display', fontWeight: 700, fontSize: 28, color: C.text }, RATING_LABELS[b.rating]),
        ),
        pill(b.decision),
      ),
    ]);
    maxAge = 31536000;
  }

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
