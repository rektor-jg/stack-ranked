import type { APIRoute } from 'astro';

export const prerender = true;

const body = `# Stack Ranked

> What if Netlify were your employee? Type any company, tool, technology or habit and a satirical HR system treats it like an employee and files its 2026 annual performance review: competency scores, key achievements built only from real, cited 2026 events, areas for development and a decision (Promoted, Retained or PIP). Built for Netlify Unwrapped 2026, Track 2, theme "Year in review".

## What it is

- A web app at https://stack-ranked.netlify.app where one text field returns a printable review in seconds.
- Satire with receipts: achievements may only restate facts found by a web-search model, each with a linked source; a second model from a different provider redacts unsupported claims.
- People are never reviewed. Inputs naming a person are refused ("HR Policy 4.2").

## Netlify primitives

- Netlify AI Gateway: every model call (intake: claude-haiku-5-5, research: perplexity/sonar via OpenRouter, writing: claude-haiku-5-5, compliance: deepseek/deepseek-v4-flash, peer-feedback moderation). No provider API keys in the project. Code: src/lib/ai.ts
- Netlify Database (Postgres): every review, aliases, refusals, peer feedback, a daily AI budget, and the stack rank computed with RANK() OVER. Migrations: netlify/database/migrations. Queries: src/lib/db.ts

## Key pages

- [New review](https://stack-ranked.netlify.app/): type a subject, or deep link with /?q=Mondays
- [Stack rank](https://stack-ranked.netlify.app/leaderboard): every reviewed subject, ranked
- [How it works](https://stack-ranked.netlify.app/built): pipeline, primitives, live counters
- [Source code](https://github.com/rektor-jg/stack-ranked)
- [Sitemap](https://stack-ranked.netlify.app/sitemap.xml): every filed review

## MCP server

- Endpoint: https://stack-ranked.netlify.app/mcp (Streamable HTTP, stateless, no auth, rate limited)
- Tools: request_review(name), get_review(slug), get_stack_rank(limit?), leave_peer_feedback(slug, body)
- Example config: {"mcpServers": {"stack-ranked": {"url": "https://stack-ranked.netlify.app/mcp"}}}

## For agents

- Any review as markdown: https://stack-ranked.netlify.app/r/{slug}.md (e.g. /r/netlify.md)
- Request a review: POST https://stack-ranked.netlify.app/api/review with JSON {"name": "Friday deploys"}; the response is NDJSON, the last line has stage "done" and the full review.
- Leave one line of peer feedback: POST https://stack-ranked.netlify.app/api/feedback with JSON {"slug": "netlify", "body": "..."}; it is moderated before it appears.
`;

export const GET: APIRoute = () =>
  new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
