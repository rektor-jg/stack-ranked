import { compliance, intake, Ledger, MODELS, research, writeReview } from './ai';
import {
  bumpRequests,
  findRefusal,
  findReview,
  recordSpend,
  reserveBudget,
  saveRefusal,
  saveReview,
} from './db';
import { employeeId, toSlug } from './slug';
import type { Review, ReviewEvent } from './types';

export const REFUSAL_MESSAGES: Record<string, string> = {
  person: 'HR Policy 4.2: we review things, not people. Try a company, a tool or a habit.',
  unsafe: 'HR Policy 7.1: some subjects are above our pay grade. Try something less heavy.',
  nonsense: 'HR could not locate a personnel file for that. Try a company, a tool or a habit.',
  budget: 'HR is out of office for new reviews today. Browse past reviews, or come back tomorrow.',
};

type Emit = (event: ReviewEvent) => void;

/** Credits reserved per new review before any model is called (a typical review costs ~1.2). */
const RESERVATION = 1.5;

/**
 * An alias maps another spelling onto an existing file. Only accept spellings that
 * clearly name the same subject, so odd inputs can't hijack someone else's file.
 */
function aliasesFor(inputSlug: string, slug: string): string[] {
  if (inputSlug === slug) return [];
  const related = inputSlug.includes(slug) || slug.includes(inputSlug);
  return related && inputSlug.length <= slug.length + 12 ? [inputSlug] : [];
}

/**
 * Resolve a subject to a review: cache first (Netlify Database), otherwise run the
 * intake -> research -> write -> compliance chain through Netlify AI Gateway.
 */
export async function runReview(input: string, via: Review['requestedVia'], emit: Emit): Promise<void> {
  const started = Date.now();
  const inputSlug = toSlug(input);
  if (!inputSlug) {
    emit({ stage: 'refused', reason: 'nonsense', message: REFUSAL_MESSAGES.nonsense });
    return;
  }

  const cached = await findReview(inputSlug);
  if (cached) {
    emit({ stage: 'opened', displayName: cached.displayName, slug: cached.slug, cached: true });
    await bumpRequests(cached.slug);
    emit({ stage: 'done', review: { ...cached, requests: cached.requests + 1 } });
    return;
  }

  const refused = await findRefusal(inputSlug);
  if (refused) {
    emit({ stage: 'refused', reason: refused, message: REFUSAL_MESSAGES[refused] ?? REFUSAL_MESSAGES.nonsense });
    return;
  }

  // Reserve an estimate up front (atomically), then settle the difference when done.
  const reserved = via === 'seed' ? 0 : RESERVATION;
  if (reserved && !(await reserveBudget(reserved))) {
    emit({ stage: 'refused', reason: 'budget', message: REFUSAL_MESSAGES.budget });
    return;
  }
  // Seeding by the admin endpoint doesn't count against the public daily budget.
  const settle = async (credits: number, newReview: boolean) => {
    if (via !== 'seed') await recordSpend(credits - reserved, newReview);
  };

  const ledger = new Ledger();
  try {
    const intakeResult = await intake(ledger, input);
    if (intakeResult.verdict !== 'review') {
      await saveRefusal(inputSlug, intakeResult.verdict);
      await settle(ledger.credits, false);
      emit({
        stage: 'refused',
        reason: intakeResult.verdict,
        message: REFUSAL_MESSAGES[intakeResult.verdict],
      });
      return;
    }

    const { canonicalName, subjectType } = intakeResult;
    const slug = toSlug(canonicalName) || inputSlug;

    // A different spelling may already have a file ("netlify.com" vs "Netlify").
    const existing = slug !== inputSlug ? await findReview(slug) : null;
    if (existing) {
      await saveReview(existing, aliasesFor(inputSlug, existing.slug));
      await bumpRequests(existing.slug);
      await settle(ledger.credits, false);
      emit({ stage: 'opened', displayName: existing.displayName, slug: existing.slug, cached: true });
      emit({ stage: 'done', review: { ...existing, requests: existing.requests + 1 } });
      return;
    }

    emit({ stage: 'opened', displayName: canonicalName, slug, cached: false });

    const { facts, sources } = await research(ledger, canonicalName, subjectType, (source) =>
      emit({ stage: 'source', source }),
    );

    emit({ stage: 'drafting' });
    let body = await writeReview(ledger, canonicalName, subjectType, facts);

    if (body.achievements.length) {
      emit({ stage: 'compliance' });
      body = await compliance(ledger, canonicalName, body, facts);
    }

    const usedSourceIds = new Set(body.achievements.flatMap((a) => a.sourceIds));
    const review: Review = {
      slug,
      displayName: canonicalName,
      subjectType,
      employeeId: employeeId(slug),
      vibesMode: body.achievements.length === 0,
      body,
      facts,
      sources: sources.filter((s) => usedSourceIds.has(s.id)),
      models: {
        classifier: MODELS.classifier,
        research: MODELS.research,
        writer: MODELS.writer,
        compliance: body.achievements.length ? MODELS.compliance : null,
      },
      credits: ledger.credits,
      durationMs: Date.now() - started,
      requestedVia: via,
      requests: 1,
      createdAt: new Date().toISOString(),
    };

    await saveReview(review, aliasesFor(inputSlug, slug));
    await settle(ledger.credits, true);
    emit({ stage: 'done', review });
  } catch (err) {
    await settle(ledger.credits, false).catch(() => {});
    console.log(`review pipeline failed: ${err instanceof Error ? `${err.message}\n${err.stack}` : String(err)}`);
    emit({ stage: 'error', message: 'HR is having a moment. Please try again in a minute.' });
  }
}
