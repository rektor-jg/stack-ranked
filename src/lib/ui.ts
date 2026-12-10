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
