const MAX_INPUT = 60;

/** Trims and bounds raw user input. Returns null if nothing usable is left. */
export function cleanInput(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return text.slice(0, MAX_INPUT);
}

/** "Netlify.com" -> "netlify", "Friday Deploys!" -> "friday-deploys". */
export function toSlug(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '')
    // Only a bare domain collapses to its name; anything with a path keeps its full text.
    .replace(/^([a-z0-9-]+)\.(com|io|dev|app|org|net|ai|co)$/, '$1')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9+#]+/g, '-')
    .replace(/\+/g, 'plus')
    .replace(/#/g, 'sharp')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Stable, official-looking employee number derived from the slug. */
export function employeeId(slug: string): string {
  let hash = 2166136261;
  for (const ch of slug) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const n = (hash >>> 0) % 900000 + 100000;
  return `SR-2026-${n}`;
}
