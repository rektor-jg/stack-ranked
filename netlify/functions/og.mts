import type { Config, Context } from '@netlify/functions';
import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { findReview } from '../../src/lib/db';
import { RATING_LABELS } from '../../src/lib/types';

/** GET /og/{slug}.png → 1200×630 share card for a review. /og/_home.png → site card. */

const COLORS = {
  desk: '#d9ccb2',
  paper: '#fbf7ec',
  ink: '#1f2a44',
  soft: '#4e5872',
  faint: '#7d8599',
  rule: '#b8c5da',
  green: '#2f6b4f',
  red: '#b8322a',
  blue: '#2b4c8c',
};

function asset(rel: string): string {
  const bases = [process.cwd(), join(process.cwd(), '..'), '/var/task'];
  for (const base of bases) {
    const p = join(base, rel);
    if (existsSync(p)) return p;
  }
  return join(process.cwd(), rel);
}

let setup: Promise<{ name: string; data: Buffer; weight: 400 | 600 | 700; style: 'normal' }[]> | null = null;
function init() {
  if (!setup) {
    setup = (async () => {
      await initWasm(await readFile(asset('node_modules/@resvg/resvg-wasm/index_bg.wasm')));
      const [mono, monoBold, serif] = await Promise.all([
        readFile(asset('og-assets/ibm-plex-mono-latin-400-normal.woff')),
        readFile(asset('og-assets/ibm-plex-mono-latin-600-normal.woff')),
        readFile(asset('og-assets/source-serif-4-latin-700-normal.woff')),
      ]);
      return [
        { name: 'Mono', data: mono, weight: 400, style: 'normal' },
        { name: 'Mono', data: monoBold, weight: 600, style: 'normal' },
        { name: 'Serif', data: serif, weight: 700, style: 'normal' },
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

const label = (text: string) =>
  el({ fontFamily: 'Mono', fontSize: 18, letterSpacing: 2, color: COLORS.faint, textTransform: 'uppercase' }, text);

function stamp(text: string, tone: string, size = 54) {
  return el(
    {
      position: 'absolute',
      right: 60,
      bottom: 64,
      flexDirection: 'column',
      alignItems: 'center',
      padding: '14px 30px 12px',
      border: `6px solid ${tone}`,
      borderRadius: 12,
      color: tone,
      transform: 'rotate(-8deg)',
      opacity: 0.9,
      fontFamily: 'Mono',
    },
    el({ fontSize: 18, letterSpacing: 4 }, 'HR · 2026'),
    el({ fontSize: size, fontWeight: 600, letterSpacing: 3, lineHeight: 1.05 }, text.toUpperCase()),
  );
}

function card(content: Node[], stampNode: Node | null): Node {
  return el(
    { width: 1200, height: 630, background: COLORS.desk, padding: '44px 60px', boxSizing: 'border-box' },
    el(
      {
        position: 'relative',
        flexDirection: 'column',
        flexGrow: 1,
        alignSelf: 'stretch',
        background: COLORS.paper,
        borderRadius: 6,
        padding: '44px 56px',
        boxShadow: '0 20px 40px rgba(60,45,20,0.35)',
      },
      el(
        { justifyContent: 'space-between' },
        label('Stack Ranked · Human Resources'),
        label('Form SR-26'),
      ),
      ...content,
      el(
        { position: 'absolute', left: 56, bottom: 38, fontFamily: 'Mono', fontSize: 20, color: COLORS.soft },
        'stack-ranked.netlify.app',
      ),
      ...(stampNode ? [stampNode] : []),
    ),
  );
}

async function render(node: Node): Promise<Uint8Array> {
  const fonts = await init();
  const svg = await satori(node as any, { width: 1200, height: 630, fonts });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}

function homeCard(): Node {
  return card(
    [
      el(
        { marginTop: 48, fontFamily: 'Serif', fontWeight: 700, fontSize: 68, lineHeight: 1.05, color: COLORS.ink, width: 720 },
        'Everything gets a 2026 performance review.',
      ),
      el(
        { marginTop: 24, fontFamily: 'Mono', fontSize: 24, color: COLORS.soft, width: 600 },
        'Type a company, a tool or a habit. Real, cited 2026 events. Promoted or PIP?',
      ),
    ],
    stamp('PIP?', COLORS.red, 64),
  );
}

export default async (req: Request, context: Context) => {
  const file = (context.params?.['0'] ?? new URL(req.url).pathname.split('/').pop() ?? '').toString();
  const slug = file.replace(/\.png$/i, '').toLowerCase().slice(0, 60);

  let node: Node;
  let maxAge = 86400;
  if (!slug || slug === '_home') {
    node = homeCard();
  } else {
    const review = await findReview(slug);
    if (!review) {
      node = homeCard();
      maxAge = 300;
    } else {
      const b = review.body;
      const name = review.displayName;
      const tone = b.decision === 'Promoted' ? COLORS.green : b.decision === 'Performance Improvement Plan' ? COLORS.red : COLORS.blue;
      const stampText = b.decision === 'Performance Improvement Plan' ? 'PIP' : b.decision;
      const nameSize = name.length > 22 ? 50 : name.length > 14 ? 62 : 76;
      const title = b.jobTitle.length > 70 ? b.jobTitle.slice(0, 68).replace(/\s+\S*$/, '') + '…' : b.jobTitle;
      node = card(
        [
          el(
            { marginTop: 22, fontFamily: 'Serif', fontWeight: 700, fontSize: 40, color: COLORS.ink, paddingBottom: 14, borderBottom: `3px solid ${COLORS.ink}` },
            '2026 Annual Performance Review',
          ),
          el({ marginTop: 26 }, label('Employee')),
          el({ fontFamily: 'Mono', fontWeight: 600, fontSize: nameSize, color: COLORS.ink, lineHeight: 1.1, width: 760 }, name),
          el({ marginTop: 10, fontFamily: 'Mono', fontSize: 26, color: COLORS.soft, width: 700, lineHeight: 1.3 }, title),
          el(
            { marginTop: 22, fontFamily: 'Mono', fontSize: 26, color: COLORS.ink },
            `Overall: ${b.rating}/5 · ${RATING_LABELS[b.rating]}`,
          ),
        ],
        stamp(stampText, tone, stampText.length > 10 ? 34 : 54),
      );
      maxAge = 31536000;
    }
  }

  const png = await render(node);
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
