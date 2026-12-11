/** Small presentation helpers shared by pages, components and the OG renderer. */

export function decisionClass(decision: string): string {
  switch (decision) {
    case 'Promoted':
      return 'promoted';
    case 'Performance Improvement Plan':
      return 'pip';
    case 'Lateral Move':
      return 'lateral';
    case 'Promoted to Legacy':
      return 'legacy';
    default:
      return 'retained';
  }
}

export function decisionLabel(decision: string): string {
  return decision === 'Performance Improvement Plan' ? 'PIP' : decision;
}

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s+#.-]/gu, '').split(/[\s.-]+/).filter(Boolean);
  const chars = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2);
  return chars.toUpperCase();
}

export function hue(slug: string): number {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export function starString(rating: number): { on: string; off: string } {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
  return { on: '★'.repeat(n), off: '★'.repeat(5 - n) };
}

/** Human label for a subject type. */
export const TYPE_LABELS: Record<string, string> = {
  company: 'Company',
  product: 'Product',
  technology: 'Technology',
  concept: 'Concept',
  habit: 'Habit',
  object: 'Object',
  place: 'Place',
  event: 'Event',
};

/** 24×24 stroke icon paths per subject type (rendered with stroke="currentColor", fill="none"). */
export const TYPE_ICONS: Record<string, string> = {
  company: 'M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M3 21h18M8 8h3M8 12h3M8 16h3',
  product: 'M12 3 3.5 7.5 12 12l8.5-4.5L12 3ZM3.5 7.5v9L12 21m0-9v9m8.5-13.5v9L12 21',
  technology: 'M8 8 4 12l4 4M16 8l4 4-4 4M13.5 5l-3 14',
  concept: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z',
  habit: 'M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15m0 5v-5h5',
  object: 'M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7ZM4 8.5 12 13l8-4.5M12 13v7',
  place: 'M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  event: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12ZM4 10h16M8 3v4M16 3v4',
};

/** Long source titles were cut at a fixed length; end them on a word with an ellipsis. */
export function cleanTitle(title: string, max = 110): string {
  const t = title.trim();
  if (t.length <= max && t.length < 139) return t;
  const cut = t.slice(0, Math.min(max, t.length));
  return cut.replace(/\s+\S*$/, '').replace(/[\s,;:–-]+$/, '') + '…';
}
