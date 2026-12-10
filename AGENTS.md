# Working on Stack Ranked

Astro (server output, Netlify adapter) + Netlify Functions + Netlify Database + Netlify AI Gateway.

## Layout

- `src/lib/ai.ts`: every model call (intake, research, writing, compliance, moderation). Calls go through Netlify AI Gateway using the env vars Netlify injects (`ANTHROPIC_*`, `OPENROUTER_*`). Never add provider API keys.
- `src/lib/pipeline.ts`: cache → intake → research → write → compliance → save. Emits NDJSON events.
- `src/lib/db.ts`: all SQL. Schema changes go in a new file under `netlify/database/migrations/` (never edit an applied migration).
- `netlify/functions/`: `review` (streaming), `feedback`, `mcp`, `og` (share images), `admin` (token-protected re-filing).
- `src/pages/`: home, `/r/[slug]` (durable CDN cache), `/r/[slug].md`, `/leaderboard`, `/built`, `/llms.txt`.

## Rules

- Model output is untrusted: sanitize lengths and shapes; achievements must cite fact ids that exist.
- Never review people. Keep the satire disclaimer and "Request removal" link on every form.
- Filed reviews are immutable; that is what makes the long CDN cache safe.

## Commands

- `netlify dev` then `netlify database migrations apply` for a local database.
- `npx astro check` before committing.
