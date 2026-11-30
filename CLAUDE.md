# PodBrew

AI podcast generator: React + Vite + Tailwind/Shadcn front end (`client/`), Express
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
npm run check   # TypeScript, must pass
npm run build   # production build, must pass
```

There are no automated tests yet (`vitest` finds none). Verify UI changes by loading
the affected pages in a browser at phone and desktop widths.

## Gotchas

- Files imported via `@assets/...` live in `attached_assets/`; a missing one breaks
  the build.
- The dev-login routes in `server/auth.ts` sign in as the owner's account. They must
  stay inside the `NODE_ENV !== 'production'` guard.
- `replit.md` lists the owner's preferences: iterative development, ask before major
  changes, detailed explanations.
