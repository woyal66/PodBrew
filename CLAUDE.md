# PodBrew

Daily news and learning podcasts for the commute (Daily Brief and Teach Me, shared
morning editions, a private car feed). React + Vite + Tailwind/Shadcn front end (`client/`), Express
back end (`server/`), shared Drizzle schema (`shared/schema.ts`), Capacitor Android
app (`android/`). Product and architecture notes: `replit.md`. Deploy notes:
`DEPLOYMENT_GUIDE.md`.

## Run it locally

```bash
npm run dev:local
```

`scripts/dev-local.sh` installs dependencies if missing, starts a local Postgres
(data in `/var/tmp/podbrew-pgdata`), syncs the schema and starts the dev server on
port 5000. `bash scripts/dev-local.sh --setup` does everything except start the server.

- Keys you export first are used; unset ones get placeholders so the UI loads. With
  placeholders, AI generation, Google sign-in and Stripe do not work.
- `server/db.ts` picks node-postgres for a `localhost` `DATABASE_URL` and Neon's
  serverless driver for everything else (production).
- The server's anti-scraping middleware rejects `curl`'s default user agent; pass
  `-A Mozilla/5.0` or use a real browser (Playwright).
- Never put real keys or production database URLs in the repo, commits or chat.

## Checks before committing

```bash
npm run check    # TypeScript, must pass
npx vitest run   # unit tests (server/**, shared/**), must pass
npm run build    # production build, must pass
```

Verify UI changes by loading the affected pages in a browser at phone and desktop
widths.

## Configuration (environment variables)

| Variable | Default | Purpose |
| --- | --- | --- |
| `RESEARCH_MODEL` | `gemini-2.5-flash` | Gemini model for Google Search research, used when `PERPLEXITY_API_KEY` is unset |
| `SINGLE_VOICE_TTS` | `cloud` | One-host speech: `cloud` (Google Cloud Text-to-Speech) or `gemini` |
| `CLOUD_TTS_TIER` | `chirp3` | Cloud voice tier: `chirp3` (Chirp 3 HD) or `neural2` (cheaper) |
| `GEMINI_TTS_MODEL` | `gemini-2.5-flash-preview-tts` | Gemini model for two-host dialogue |
| `EDITIONS_TIME` | `05:00` | Local time the daily editions are generated |
| `EDITIONS_TIMEZONE` | `Australia/Sydney` | Time zone for editions and the Plus daily cap |
| `STRIPE_PRICE_PLUS` | unset | Stripe price ID for Plus ($4.99/month); checkout refuses Plus until set |

Cloud TTS needs the Cloud Text-to-Speech API enabled for `GOOGLE_CLOUD_API_KEY`'s
project; on failure it falls back to Gemini TTS.

## Product shape

- Only the `news` and `teachme` templates can be created (`ENABLED_TEMPLATES` in
  `shared/schema.ts`); older podcasts of any category still play.
- `server/editions/`: one shared edition per category per day (`daily_editions`).
- `server/feed/`: RSS builder and the private feed at `/feed/<token>.xml`.
- `server/billing/dailyCap.ts`: Plus is capped at 20 generated minutes per day.
- New sign-ups see Free and Plus; legacy plans keep working for existing subscribers.

## Gotchas

- Schema changes reach production only via `npm run db:push` against the production
  database, run before publishing (see `DEPLOYMENT_GUIDE.md`). Deploying first breaks
  sign-in because user queries name the new columns.

- Files imported via `@assets/...` live in `attached_assets/`; a missing one breaks
  the build.
- The dev-login routes in `server/auth.ts` sign in as the owner's account. They must
  stay inside the `NODE_ENV !== 'production'` guard.
- `replit.md` lists the owner's preferences: iterative development, ask before major
  changes, detailed explanations.
