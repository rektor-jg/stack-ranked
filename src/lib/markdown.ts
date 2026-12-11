import type { Review } from './types';
import { RATING_LABELS } from './types';
import { cleanTitle } from './ui';

const SITE = process.env.URL || 'https://stack-ranked.netlify.app';

/** Plain-markdown version of a review, for agents and anything that prefers text. */
export function reviewToMarkdown(review: Review): string {
  const { body } = review;
  const order = new Map<number, number>();
  for (const a of body.achievements) for (const id of a.sourceIds) if (!order.has(id)) order.set(id, order.size + 1);
  const byId = new Map(review.sources.map((s) => [s.id, s]));
  const yaml = (s: string) => JSON.stringify(s);

  const lines = [
    '---',
    `subject: ${yaml(review.displayName)}`,
    `employee_id: ${review.employeeId}`,
    `job_title: ${yaml(body.jobTitle)}`,
    `overall_rating: ${body.rating}`,
    `overall_label: ${yaml(RATING_LABELS[body.rating])}`,
    `decision: ${yaml(body.decision)}`,
    `vibes_mode: ${review.vibesMode}`,
    `sources: ${order.size}`,
    `models: { intake: ${review.models.classifier}, research: ${review.models.research ?? 'none'}, writing: ${review.models.writer}, compliance: ${review.models.compliance ?? 'none'} }`,
    `filed_at: ${review.createdAt}`,
    `url: ${SITE}/r/${review.slug}`,
    '---',
    '',
    `# 2026 Annual Performance Review: ${review.displayName}`,
    '',
    `> Satire. Written by AI from public sources${review.models.compliance ? ' and checked by a second model' : ''}. Not affiliated with ${review.displayName}.`,
    '',
    `- **Job title:** ${body.jobTitle}`,
    `- **Department:** ${body.department}`,
    `- **Reports to:** ${body.manager}`,
    `- **Overall rating:** ${body.rating}/5, ${RATING_LABELS[body.rating]}`,
    '',
    '## Core competencies',
    '',
    '| Competency | Score | Comment |',
    '| --- | --- | --- |',
    ...body.competencies.map((c) => `| ${c.name} | ${c.score}/5 | ${c.comment.replace(/\|/g, '\\|')} |`),
    '',
    '## Key achievements in 2026',
    '',
    ...(review.vibesMode
      ? ['No verifiable 2026 record on file. This review is based on vibes, not sources.']
      : body.achievements.map((a, i) => {
          const refs = a.sourceIds.map((id) => `[${order.get(id)}]`).join('');
          const text = a.redacted ? `~~${a.text}~~ (redacted by HR Compliance: ${a.redactionNote})` : a.text;
          return `${i + 1}. ${text} ${refs}`;
        })),
    '',
    '## Areas for development',
    '',
    ...body.development.map((d) => `- ${d}`),
    '',
    "## Manager's comments",
    '',
    body.managerComment,
    '',
    '## Employee comments',
    '',
    'Employee declined to comment.',
    '',
    '## Goals for 2027',
    '',
    ...body.goals.map((g) => `- ${g}`),
    '',
    `## Decision: ${body.decision}`,
    '',
    body.decisionNote,
    '',
  ];

  if (order.size) {
    lines.push('## Sources', '');
    for (const [id, n] of order) {
      const s = byId.get(id);
      if (s) lines.push(`${n}. [${cleanTitle(s.title)}](${s.url})`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
