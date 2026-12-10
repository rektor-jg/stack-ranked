import { createHash } from 'node:crypto';
import { Ledger, moderateFeedback } from './ai';
import {
  creditsSpentToday,
  DAILY_CREDIT_BUDGET,
  findReview,
  insertFeedback,
  recentFeedbackCount,
  recordSpend,
} from './db';

const SALT = process.env.STACK_RANKED_SALT || process.env.SITE_ID || 'stack-ranked';

export function hashIp(ip: string): string {
  return createHash('sha256').update(`${SALT}:${ip}`).digest('hex').slice(0, 32);
}

export interface FeedbackResult {
  status: number;
  approved: boolean;
  message: string;
}

export async function submitFeedback(
  slugInput: unknown,
  bodyInput: unknown,
  via: 'web' | 'agent',
  ip: string,
): Promise<FeedbackResult> {
  const slug = typeof slugInput === 'string' ? slugInput.toLowerCase().slice(0, 60) : '';
  const body =
    typeof bodyInput === 'string' ? bodyInput.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
  if (!slug || !body) return { status: 400, approved: false, message: 'One line, please.' };
  if (/https?:\/\/|www\./i.test(body)) {
    return { status: 422, approved: false, message: 'HR does not accept links in peer feedback.' };
  }

  const review = await findReview(slug);
  if (!review) return { status: 404, approved: false, message: 'No personnel file with that name.' };

  const ipHash = hashIp(ip);
  if ((await recentFeedbackCount(ipHash)) >= 5) {
    return { status: 429, approved: false, message: 'HR appreciates your enthusiasm. Try again in an hour.' };
  }

  // Moderation calls the AI Gateway too, so it respects the same daily budget.
  if ((await creditsSpentToday()) >= DAILY_CREDIT_BUDGET) {
    return { status: 503, approved: false, message: 'HR is out of office today. Try again tomorrow.' };
  }

  const ledger = new Ledger();
  const approved = await moderateFeedback(ledger, review.displayName, body);
  await insertFeedback(review.slug, body, approved ? 'approved' : 'rejected', via, ipHash);
  await recordSpend(ledger.credits, false);

  return approved
    ? { status: 201, approved: true, message: 'Filed. It is now part of the permanent record.' }
    : { status: 422, approved: false, message: 'HR declined to file that one.' };
}
