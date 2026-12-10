import type { Config, Context } from '@netlify/functions';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { findReview, stackRank } from '../../src/lib/db';
import { submitFeedback } from '../../src/lib/feedback';
import { reviewToMarkdown } from '../../src/lib/markdown';
import { runReview } from '../../src/lib/pipeline';
import { cleanInput } from '../../src/lib/slug';
import type { ReviewEvent } from '../../src/lib/types';

/**
 * Stack Ranked as an MCP server (Streamable HTTP, stateless) at /mcp.
 * Agents can request reviews, read them as markdown, check the stack rank
 * and leave peer feedback, which is labelled "via agent".
 */
const SITE = process.env.URL || 'https://stack-ranked.netlify.app';
const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }] });

function buildServer(ip: string) {
  const server = new McpServer({ name: 'stack-ranked', version: '1.0.0' });

  server.registerTool(
    'request_review',
    {
      title: 'Request a 2026 performance review',
      description:
        'Files (or fetches) the satirical 2026 annual performance review of a company, product, technology, concept or habit. Achievements are built only from cited 2026 events. People are never reviewed.',
      inputSchema: { name: z.string().min(1).max(60).describe('What to review, e.g. "Netlify" or "Friday deploys"') },
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    async ({ name }) => {
      const input = cleanInput(name);
      if (!input) return text('Give HR something to review.');
      const events: ReviewEvent[] = [];
      await runReview(input, 'agent', (e) => events.push(e));
      const last = events.at(-1);
      if (last?.stage === 'done') {
        return text(`${reviewToMarkdown(last.review)}\n\nForm: ${SITE}/r/${last.review.slug}`);
      }
      if (last?.stage === 'refused' || last?.stage === 'error') return text(last.message);
      return text('HR could not file that review.');
    },
  );

  server.registerTool(
    'get_review',
    {
      title: 'Read a filed review',
      description: 'Returns a filed review as markdown, by slug (e.g. "netlify", "friday-deploys").',
      inputSchema: { slug: z.string().min(1).max(60) },
      annotations: { readOnlyHint: true },
    },
    async ({ slug }) => {
      const review = await findReview(slug.toLowerCase());
      return review
        ? text(`${reviewToMarkdown(review)}\n\nForm: ${SITE}/r/${review.slug}`)
        : text(`No personnel file for "${slug}". Use request_review to file one.`);
    },
  );

  server.registerTool(
    'get_stack_rank',
    {
      title: 'The 2026 stack rank',
      description: 'Every reviewed subject ranked by overall rating, then by how often its file was requested.',
      inputSchema: { limit: z.number().int().min(1).max(50).optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) => {
      const rows = await stackRank(limit ?? 20);
      if (!rows.length) return text('No reviews filed yet.');
      const lines = ['| # | Employee | Rating | Decision | Files pulled |', '| --- | --- | --- | --- | --- |'];
      for (const r of rows) {
        lines.push(`| ${r.rank} | [${r.display_name}](${SITE}/r/${r.slug}) | ${r.rating}/5 | ${r.decision} | ${r.requests} |`);
      }
      return text(lines.join('\n'));
    },
  );

  server.registerTool(
    'leave_peer_feedback',
    {
      title: 'Leave one line of peer feedback',
      description:
        'Adds one line (max 140 characters) to a reviewed subject\'s file. Moderated before it appears; shown as "via agent". Feedback about people is rejected.',
      inputSchema: { slug: z.string().min(1).max(60), body: z.string().min(1).max(140) },
      annotations: { readOnlyHint: false },
    },
    async ({ slug, body }) => {
      const result = await submitFeedback(slug, body, 'agent', ip);
      return text(result.message);
    },
  );

  return server;
}

export default async (req: Request, context: Context) => {
  if (req.method === 'GET' && !req.headers.get('accept')?.includes('text/event-stream')) {
    return new Response(
      'Stack Ranked MCP server (Streamable HTTP). Tools: request_review, get_review, get_stack_rank, leave_peer_feedback.\n',
      { headers: { 'content-type': 'text/plain; charset=utf-8' } },
    );
  }
  // One JSON-RPC message per HTTP request, so the per-visitor rate limit also limits tool calls.
  let parsedBody: unknown;
  if (req.method === 'POST') {
    parsedBody = await req.json().catch(() => null);
    if (parsedBody === null || Array.isArray(parsedBody)) {
      return Response.json(
        { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Send one JSON-RPC message per request.' } },
        { status: 400 },
      );
    }
  }
  const server = buildServer(context.ip ?? 'unknown');
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(req, parsedBody === undefined ? undefined : { parsedBody });
};

export const config: Config = {
  path: '/mcp',
  rateLimit: {
    // initialize + tools/list + tools/call ≈ 3 requests per review, so ~4 reviews per 3 minutes.
    windowLimit: 12,
    windowSize: 180,
    aggregateBy: ['ip', 'domain'],
  },
};
