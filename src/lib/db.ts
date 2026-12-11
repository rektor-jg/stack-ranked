import { getDatabase } from '@netlify/database';
import type { Review } from './types';

let _db: ReturnType<typeof getDatabase> | null = null;
export function db() {
  if (!_db) _db = getDatabase();
  return _db;
}

/**
 * Daily AI budget (estimated credits) for new reviews and moderation, sized so the
 * free plan's credits last through Dec 31: more room on judging days, less after.
 * Above it, HR is "out of office" for new subjects; filed reviews keep working.
 */
export function dailyCreditBudget(now = new Date()): number {
  const override = Number(process.env.STACK_RANKED_DAILY_CREDITS);
  if (Number.isFinite(override) && override > 0) return override;
  const day = now.toISOString().slice(0, 10);
  if (day < '2026-12-15') return 8;
  if (day <= '2026-12-18') return 15; // judging and finale
  return 4;
}

/** Hard ceiling on public AI spend from Dec 11 on (earlier rows were setup and testing). */
export const TOTAL_CREDIT_BUDGET = Number(process.env.STACK_RANKED_TOTAL_CREDITS || 20);


interface ReviewRow {
  slug: string;
  display_name: string;
  subject_type: string;
  rating: number;
  decision: string;
  vibes_mode: boolean;
  payload: any;
  sources: any;
  models: any;
  credits: string | number;
  duration_ms: number;
  requested_via: 'web' | 'agent' | 'seed';
  requests: number;
  created_at: string | Date;
}

function toReview(row: ReviewRow): Review {
  const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
  return {
    slug: row.slug,
    displayName: row.display_name,
    subjectType: row.subject_type as Review['subjectType'],
    employeeId: payload.employeeId,
    vibesMode: row.vibes_mode,
    body: payload.body,
    facts: payload.facts ?? [],
    sources: typeof row.sources === 'string' ? JSON.parse(row.sources) : row.sources,
    models: typeof row.models === 'string' ? JSON.parse(row.models) : row.models,
    credits: Number(row.credits),
    durationMs: row.duration_ms,
    requestedVia: row.requested_via,
    requests: row.requests,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function findReview(slug: string): Promise<Review | null> {
  const rows = await db().sql<ReviewRow>`
    SELECT r.* FROM reviews r
    WHERE r.slug = ${slug}
       OR r.slug = (SELECT a.slug FROM aliases a WHERE a.alias = ${slug})
    LIMIT 1`;
  return rows[0] ? toReview(rows[0]) : null;
}

export async function bumpRequests(slug: string): Promise<void> {
  await db().sql`UPDATE reviews SET requests = requests + 1 WHERE slug = ${slug}`;
}

export async function findRefusal(slug: string): Promise<string | null> {
  // Refusals expire after a week so a mistaken classification can't stick forever.
  const rows = await db().sql<{ reason: string }>`
    SELECT reason FROM refusals WHERE slug = ${slug} AND created_at > now() - interval '7 days'`;
  return rows[0]?.reason ?? null;
}

export async function saveRefusal(slug: string, reason: string): Promise<void> {
  await db().sql`
    INSERT INTO refusals (slug, reason) VALUES (${slug}, ${reason})
    ON CONFLICT (slug) DO UPDATE SET reason = EXCLUDED.reason, created_at = now()`;
}

export async function saveReview(review: Review, aliasSlugs: string[]): Promise<void> {
  const payload = JSON.stringify({ employeeId: review.employeeId, body: review.body, facts: review.facts });
  await db().sql`
    INSERT INTO reviews (slug, display_name, subject_type, rating, decision, vibes_mode, payload, sources,
                         models, credits, duration_ms, requested_via)
    VALUES (${review.slug}, ${review.displayName}, ${review.subjectType}, ${review.body.rating},
            ${review.body.decision}, ${review.vibesMode}, ${payload}::jsonb, ${JSON.stringify(review.sources)}::jsonb,
            ${JSON.stringify(review.models)}::jsonb, ${review.credits}, ${review.durationMs}, ${review.requestedVia})
    ON CONFLICT (slug) DO NOTHING`;
  for (const alias of aliasSlugs) {
    if (alias && alias !== review.slug) {
      await db().sql`INSERT INTO aliases (alias, slug) VALUES (${alias}, ${review.slug}) ON CONFLICT (alias) DO NOTHING`;
    }
  }
}

export async function creditsSpentToday(): Promise<number> {
  const rows = await db().sql<{ credits: string }>`SELECT credits FROM usage_daily WHERE day = CURRENT_DATE`;
  return rows[0] ? Number(rows[0].credits) : 0;
}

export async function recordSpend(credits: number, newReview: boolean): Promise<void> {
  const inc = newReview ? 1 : 0;
  await db().sql`
    INSERT INTO usage_daily (day, credits, reviews) VALUES (CURRENT_DATE, ${credits}, ${inc})
    ON CONFLICT (day) DO UPDATE SET credits = usage_daily.credits + EXCLUDED.credits,
                                    reviews = usage_daily.reviews + EXCLUDED.reviews`;
}

export interface RankedRow {
  rank: number;
  slug: string;
  subject_type: string;
  display_name: string;
  rating: number;
  decision: string;
  requests: number;
  job_title: string;
}

/** The literal stack rank: every reviewed subject, ranked with a window function. */
export async function stackRank(limit = 50): Promise<RankedRow[]> {
  return db().sql<RankedRow>`
    SELECT RANK() OVER (ORDER BY rating DESC, requests DESC) AS rank,
           slug, subject_type, display_name, rating, decision, requests,
           payload->'body'->>'jobTitle' AS job_title
    FROM reviews
    ORDER BY rank, created_at ASC
    LIMIT ${limit}`;
}

export async function onPip(limit = 10): Promise<RankedRow[]> {
  return db().sql<RankedRow>`
    SELECT 0 AS rank, slug, subject_type, display_name, rating, decision, requests,
           payload->'body'->>'jobTitle' AS job_title
    FROM reviews WHERE decision = 'Performance Improvement Plan'
    ORDER BY requests DESC, created_at DESC LIMIT ${limit}`;
}

export async function recentReviews(limit = 8): Promise<RankedRow[]> {
  return db().sql<RankedRow>`
    SELECT 0 AS rank, slug, subject_type, display_name, rating, decision, requests,
           payload->'body'->>'jobTitle' AS job_title
    FROM reviews ORDER BY created_at DESC LIMIT ${limit}`;
}

export async function stats() {
  const rows = await db().sql<{
    reviews: string;
    promoted: string;
    pip: string;
    feedback: string;
    avg_credits: string | null;
    avg_ms: string | null;
    sources: string;
  }>`
    SELECT
      (SELECT COUNT(*) FROM reviews) AS reviews,
      (SELECT COUNT(*) FROM reviews WHERE decision = 'Promoted') AS promoted,
      (SELECT COUNT(*) FROM reviews WHERE decision = 'Performance Improvement Plan') AS pip,
      (SELECT COUNT(*) FROM feedback WHERE status = 'approved') AS feedback,
      (SELECT AVG(credits) FROM reviews) AS avg_credits,
      (SELECT AVG(duration_ms) FROM reviews) AS avg_ms,
      (SELECT COALESCE(SUM(jsonb_array_length(sources)), 0) FROM reviews) AS sources`;
  const r = rows[0];
  return {
    reviews: Number(r.reviews),
    promoted: Number(r.promoted),
    pip: Number(r.pip),
    feedback: Number(r.feedback),
    avgCredits: r.avg_credits ? Number(r.avg_credits) : null,
    avgMs: r.avg_ms ? Number(r.avg_ms) : null,
    sources: Number(r.sources),
  };
}

export interface FeedbackRow {
  id: number;
  body: string;
  via: 'web' | 'agent';
  created_at: string;
}

export async function approvedFeedback(slug: string, limit = 5): Promise<FeedbackRow[]> {
  return db().sql<FeedbackRow>`
    SELECT id, body, via, created_at FROM feedback
    WHERE slug = ${slug} AND status = 'approved'
    ORDER BY created_at DESC LIMIT ${limit}`;
}

export async function recentFeedbackCount(ipHash: string): Promise<number> {
  const rows = await db().sql<{ n: string }>`
    SELECT COUNT(*) AS n FROM feedback WHERE ip_hash = ${ipHash} AND created_at > now() - interval '1 hour'`;
  return Number(rows[0]?.n ?? 0);
}

export async function insertFeedback(
  slug: string,
  body: string,
  status: 'approved' | 'rejected',
  via: 'web' | 'agent',
  ipHash: string,
): Promise<void> {
  await db().sql`
    INSERT INTO feedback (slug, body, status, via, ip_hash)
    VALUES (${slug}, ${body}, ${status}, ${via}, ${ipHash})`;
}

/** Admin-only: remove a review (aliases and feedback cascade) so it can be re-filed. */
export async function deleteReview(slug: string): Promise<void> {
  await db().sql`DELETE FROM reviews WHERE slug = ${slug}`;
  await db().sql`DELETE FROM refusals WHERE slug = ${slug}`;
}

/**
 * Atomically reserve credits against both the daily budget and the overall ceiling.
 * Check and reservation run in one transaction under an advisory lock, so concurrent
 * requests can't both pass the check. Returns false (reserving nothing) when over budget.
 */
export async function reserveBudget(amount: number, budget = dailyCreditBudget()): Promise<boolean> {
  if (amount > budget) return false;
  const client = await db().pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(4207)');
    const { rows } = await client.query(
      `SELECT
         COALESCE((SELECT credits FROM usage_daily WHERE day = CURRENT_DATE), 0) AS today,
         COALESCE((SELECT SUM(credits) FROM usage_daily WHERE day >= DATE '2026-12-11'), 0) AS total`,
    );
    const today = Number(rows[0].today);
    const total = Number(rows[0].total);
    if (today + amount > budget || total + amount > TOTAL_CREDIT_BUDGET) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      `INSERT INTO usage_daily (day, credits, reviews) VALUES (CURRENT_DATE, $1, 0)
       ON CONFLICT (day) DO UPDATE SET credits = usage_daily.credits + EXCLUDED.credits`,
      [amount],
    );
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function totalCreditsSpent(): Promise<number> {
  const rows = await db().sql<{ total: string | null }>`
    SELECT SUM(credits) AS total FROM usage_daily WHERE day >= DATE '2026-12-11'`;
  return Number(rows[0]?.total ?? 0);
}

export async function allSlugs(limit = 5000): Promise<{ slug: string; created_at: string }[]> {
  return db().sql<{ slug: string; created_at: string }>`
    SELECT slug, created_at FROM reviews ORDER BY created_at DESC LIMIT ${limit}`;
}
