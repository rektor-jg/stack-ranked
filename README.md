# Stack Ranked

![Stack Ranked: type a company, a tool or a habit and HR files its 2026 performance review](docs/screens/cover.jpg)

**Video:** [37-second walkthrough](docs/video/stack-ranked-demo.mp4) · [20-second vertical cut](docs/video/stack-ranked-viral.mp4)

**What if Netlify were your employee?** Type any company, tool or habit and Stack Ranked treats it like one: a deadpan HR system files its 2026 annual performance review in seconds: competency scores, key achievements built only from real, cited 2026 events, areas for development, and a decision. Promoted, or PIP.

**Live:** https://stack-ranked.netlify.app · try [Netlify](https://stack-ranked.netlify.app/r/netlify), [Friday deploys](https://stack-ranked.netlify.app/r/friday-deploys), or the [stack rank](https://stack-ranked.netlify.app/leaderboard)

Built for **Netlify Unwrapped 2026**, Track 2, theme **Year in review**, on **Netlify AI Gateway** and **Netlify Database**.

| Promoted | Performance Improvement Plan |
| --- | --- |
| ![Netlify's review: Promoted, four stars, competencies and manager feedback](docs/screens/review-promoted.jpg) | ![Reply-all's review: PIP, two stars, red competency bars](docs/screens/review-pip.jpg) |
| **The stack rank**, computed live in Netlify Database | **Satire with receipts**, four models through one gateway |
| ![The 2026 Stack Rank table with outcomes](docs/screens/stack-rank.jpg) | ![The home page section explaining AI Gateway and Netlify Database](docs/screens/built-on-netlify.jpg) |

![Three phones: the home page, a PIP review and the stack rank](docs/screens/mobile.jpg)

## For judges, in 30 seconds

- **Theme:** a year in review for anything you can name. The format is an annual performance review, so it doubles as a joke about work tools.
- **Primitive:** every review is a chain of four model calls through **Netlify AI Gateway** (no provider keys in the project). Every review, alias, refusal, peer note and the daily AI budget live in **Netlify Database**; the leaderboard is a `RANK() OVER` query.
- **Polish:** one text field, a printable paper form, sources you can click, a public receipt of models, time and cost, share cards, and markdown plus an MCP server for agents.

## How a review is filed

```
"Friday deploys"
   │
   ├─ 1. Intake       claude-haiku-5-5            thing or person? safe? canonical name   ─┐
   ├─ 2. Research     perplexity/sonar (OpenRouter) 2026 events, one per line, cited       │  all via
   ├─ 3. Review       claude-haiku-5-5            strict structured output; achievements   │  Netlify
   │                                               may only restate cited facts              │  AI Gateway
   └─ 4. Compliance   deepseek/deepseek-v4-flash  second provider redacts unsupported claims ─┘
   │
   └─ filed in Netlify Database → served from the durable CDN cache forever after
```

Sources stream to the page while the review is drafted. Subjects with no verifiable 2026 record are filed without achievements and stamped *Based on vibes, not sources*. People are never reviewed ("HR Policy 4.2").

| Primitive | What it does here | Code |
| --- | --- | --- |
| Netlify AI Gateway | Intake, web research with citations, review writing, compliance check, peer-feedback moderation | [`src/lib/ai.ts`](src/lib/ai.ts) |
| Netlify Database | `reviews`, `aliases`, `refusals`, `feedback`, `usage_daily`; stack rank with a window function | [`netlify/database/migrations`](netlify/database/migrations), [`src/lib/db.ts`](src/lib/db.ts) |
| Netlify Functions | Streaming review endpoint (NDJSON), feedback, MCP server, share images; per-visitor rate limits | [`netlify/functions`](netlify/functions) |
| Durable cache | Filed reviews never change, so repeat visits cost 0 credits and never wake the database | [`src/pages/r/[slug].astro`](src/pages/r/[slug].astro) |

## For agents

- Markdown for every review: [`/r/netlify.md`](https://stack-ranked.netlify.app/r/netlify.md), linked with `rel="alternate"`
- [`/llms.txt`](https://stack-ranked.netlify.app/llms.txt)
- MCP server at `https://stack-ranked.netlify.app/mcp` with `request_review`, `get_review`, `get_stack_rank` and `leave_peer_feedback`

## Guardrails

- Achievements without a cited fact are dropped in code; a second model from a different provider strikes through anything its source doesn't support, visibly, on the form.
- No people, no tragedies, no logos. Every form says it is satire and links to "Request removal".
- Per-visitor rate limits on every function that calls the gateway, plus a daily credit budget stored in the database.

## Run it locally

```bash
npm install
netlify link            # AI Gateway needs a linked project with one production deploy
netlify dev             # starts Astro, the functions and a local Postgres
netlify database migrations apply
```

On the Netlify Free plan the AI Gateway is available to deployed functions only; pages, the database and the MCP server work locally.

---

Built December 10–14, 2026. Satire: reviews are written by AI from public sources and checked by a second model. Accountable human: Jacob Mountain.
