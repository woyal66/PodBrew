# PodBrew Refocus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn PodBrew into a low-cost daily news and learning app for the commute: shared morning editions, real research, cheap voices, a private car feed, two templates and two plans.

**Architecture:** New logic lives in small focused modules under `server/editions/`, `server/feed/`, `server/research/` and `server/podcast/`, each with pure functions unit-tested by vitest and thin wiring into the existing `server/routes.ts`, `server/scheduler.ts` and `shared/schema.ts`. Database changes are additive (new table, new nullable user columns) and applied with `drizzle-kit push`.

**Tech Stack:** TypeScript, Express, Drizzle ORM (Postgres), React + TanStack Query + Shadcn, `@google/genai`, Google Cloud Text-to-Speech REST API, vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-podbrew-refocus.md`

## Global Constraints

- Every task ends with `npm run check` and `npm run build` passing, plus `npx vitest run` passing from Task 1 on.
- New configuration is read from environment variables with the defaults named in each task; never commit keys or production URLs.
- Existing podcasts of any template category must still load and play.
- Existing subscribers on `starter`, `creator`, `studio`, `pro`, `professional` keep working (webhook and credits unchanged); only new checkouts are limited to `plus`.
- Edition categories, exactly: `world`, `business`, `technology`, `science`, `sport`.
- Plus plan: `$4.99/month`, `personalMinutesPerDay: 20`. Stripe price from `STRIPE_PRICE_PLUS`.
- Edition schedule: `EDITIONS_TIME` default `05:00`, `EDITIONS_TIMEZONE` default `UTC`, edition length 5 minutes, one host.
- Dev-login routes in `server/auth.ts` stay inside the `NODE_ENV !== 'production'` guard.

## Review Focus

1. Edition generation fails (no keys, API down, storage down): no `daily_editions` row is written, the scheduler keeps running, and it retries no sooner than 30 minutes later. Test: Task 4 `skips retry within 30 minutes after a failure`.
2. Unknown or regenerated feed token: `/feed/:token.xml` returns 404 and never shows another user's podcasts. Test: Task 5 `returns null for an unknown token` and `only includes the owner's own podcasts`.
3. Plus user at the daily cap, including the scheduled personal brief: generation is refused before credits are deducted, with a message naming the cap. Test: Task 7 `refuses when today's minutes plus the request exceed the cap`.
4. Text over Cloud TTS's 5,000-byte request limit, including multi-byte characters (accents, emoji, non-Latin scripts): split on sentence boundaries by UTF-8 bytes, never mid-character. Test: Task 2 `splits multi-byte text under the byte limit`.
5. Two server instances, or a restart at edition time: at most one edition per category per day. Test: Task 4 `does not create a second edition when one exists` (the unique index enforces it in the database).

---

### Task 1: Real research for every news podcast (Gemini Search grounding)

Scheduled briefs (`server/routes.ts` scheduler contexts near lines 583 and 5841) call `generatePodcast(..., false /* skipPerplexityResearch */)`, but `generatePodcastLegacy` ignores that flag, so they never research. The research block in `POST /api/podcasts/generate` (`server/routes.ts` ~2549–2590) is the only place research happens. Extract it, reuse it, and give it a Perplexity-free provider.

**Files:**
- Create: `server/research/geminiSearch.ts`
- Create: `server/research/researchedTopic.ts`
- Modify: `server/services/ResearchOrchestrator.ts` (use Gemini search when `PERPLEXITY_API_KEY` is unset)
- Modify: `server/routes.ts` (generate route uses the helper; both scheduler `generatePodcast` contexts call it before `generatePodcast`)
- Test: `server/research/researchedTopic.test.ts`, `server/research/geminiSearch.test.ts`

**Interfaces:**
- Produces: `researchWithGeminiSearch(query: string, opts: { timeFrame?: string }): Promise<{ content: string; citations: string[] }>` using `@google/genai` `models.generateContent` with `tools: [{ googleSearch: {} }]`, model from `RESEARCH_MODEL` (default `gemini-2.5-flash`), key from `GOOGLE_API_KEY` falling back to `GOOGLE_CLOUD_API_KEY`. Citations come from `groundingMetadata.groundingChunks[].web.uri`.
- Produces: `buildResearchedTopic(topic: string, templateCategory: string, opts: { timeFrame?: string; locationCity?: string | null }, deps?: { research?: typeof orchestrateResearchCached }): Promise<{ topic: string; citations: string[] }>` — returns the topic with `\n\n=== COMPREHENSIVE RESEARCH CONTEXT ===\n` + context appended when research yields more than 50 words, otherwise the original topic; never throws (logs and returns the original topic).

- [ ] **Step 1: Write failing tests** — `researchedTopic.test.ts`: `appends research context when research returns more than 50 words`; `returns the original topic when research throws`; `returns the original topic when research returns 50 words or fewer`. `geminiSearch.test.ts` (mock `@google/genai`): `extracts text and unique citation URLs from grounding metadata`; `passes the googleSearch tool`.
- [ ] **Step 2: Run** `npx vitest run server/research` — expect FAIL (modules missing).
- [ ] **Step 3: Implement** both modules; in `ResearchOrchestrator`, where Perplexity research runs, call `researchWithGeminiSearch` when `PERPLEXITY_API_KEY` is unset and map its result into the same `perplexityResearch` shape (`content`, `citations`).
- [ ] **Step 4: Wire** `buildResearchedTopic` into the generate route (replacing the inline block) and into both scheduler contexts before `generatePodcast`, for `templateCategory` `news` and `teachme`; pass its `citations` into the saved podcast's citations.
- [ ] **Step 5: Run** `npx vitest run`, `npm run check`, `npm run build` — expect all PASS.
- [ ] **Step 6: Commit** `Research news for scheduled briefs; add Gemini Search provider`.

### Task 2: Cheap single-voice speech (Google Cloud TTS)

**Files:**
- Create: `server/podcast/cloudTts.ts`
- Modify: `server/podcast/simpleGenerator.ts:~281` (single-host branch that calls `synthesizeText`)
- Test: `server/podcast/cloudTts.test.ts`

**Interfaces:**
- Produces: `splitByUtf8Bytes(text: string, maxBytes: number): string[]` — sentence-boundary chunks, each `Buffer.byteLength(chunk, 'utf8') <= maxBytes`, falling back to word boundaries for a single over-long sentence.
- Produces: `cloudVoiceName(geminiVoice: string, language: string, tier: 'chirp3' | 'neural2'): string` — `chirp3` → `${bcp47}-Chirp3-HD-${Name}` (e.g. `Achernar`, `en` → `en-US-Chirp3-HD-Achernar`); `neural2` → `${bcp47}-Neural2-F` for female voices, `-D` for male (gender from the voice catalog passed in by the caller).
- Produces: `synthesizeWithCloudTts(text: string, voiceName: string, language: string): Promise<Buffer[]>` — POST `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_CLOUD_API_KEY}` with `audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 }`, chunks from `splitByUtf8Bytes(text, 4800)`, returns WAV buffers (the response is WAV with header) in order, 4 requests in parallel.
- Config: `SINGLE_VOICE_TTS` = `cloud` (default) | `gemini`; `CLOUD_TTS_TIER` = `chirp3` (default) | `neural2`.

- [ ] **Step 1: Write failing tests** — `splits multi-byte text under the byte limit` (input mixing `é`, `日本語` and emoji, every chunk ≤ 4800 bytes, `chunks.join(' ')` keeps every word); `keeps sentences whole when they fit`; `maps a Gemini voice to a Chirp 3 HD name` (`Achernar`,`en` → `en-US-Chirp3-HD-Achernar`); `posts LINEAR16 at 24000 Hz and returns decoded buffers in order` (mock `fetch`); `throws with the API error message on a non-200 response`.
- [ ] **Step 2: Run** `npx vitest run server/podcast/cloudTts.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** `cloudTts.ts`.
- [ ] **Step 4: Wire** the single-host branch: when `SINGLE_VOICE_TTS !== 'gemini'`, call `synthesizeWithCloudTts`; on any error log and fall back to the existing `synthesizeText`.
- [ ] **Step 5: Run** `npx vitest run`, `npm run check`, `npm run build` — expect PASS.
- [ ] **Step 6: Commit** `Use Google Cloud TTS for single-voice podcasts`.

### Task 3: Detect and retry clipped Gemini dialogue

**Files:**
- Create: `server/podcast/clipGuard.ts`
- Modify: `server/podcast/ttsAdapter.ts` (`TTS_MODEL` from `GEMINI_TTS_MODEL`, default unchanged `gemini-2.5-flash-preview-tts`; `CHUNK_SIZE_MULTISPEAKER` 2100 → 1100; retry clipped chunks in `synthesizeMultiSpeakerDialogue`)
- Test: `server/podcast/clipGuard.test.ts`

**Interfaces:**
- Produces: `wavDurationSeconds(wav: Buffer): number` (from the header's byte rate and data size).
- Produces: `isLikelyClipped(text: string, audioSeconds: number, wordsPerSecond = 2.5): boolean` — true when `audioSeconds < 0.7 * (wordCount / wordsPerSecond)` and the text has at least 20 words.
- Behaviour: a clipped chunk is re-synthesized up to 2 more times; the longest result is kept and a warning logged with chunk index and both durations.

- [ ] **Step 1: Write failing tests** — `reads duration from a 24 kHz mono 16-bit WAV` (build a 2-second buffer); `flags audio shorter than 70% of the expected length`; `does not flag short texts under 20 words`.
- [ ] **Step 2: Run** `npx vitest run server/podcast/clipGuard.test.ts` — expect FAIL.
- [ ] **Step 3: Implement** `clipGuard.ts` and the retry in `synthesizeMultiSpeakerDialogue`.
- [ ] **Step 4: Run** `npx vitest run`, `npm run check`, `npm run build` — expect PASS.
- [ ] **Step 5: Commit** `Detect and retry clipped dialogue chunks`.

### Task 4: Shared daily editions

**Files:**
- Modify: `shared/schema.ts` (table `daily_editions`; `users.edition_categories text[] not null default '{world,technology}'`)
- Create: `server/editions/config.ts`, `server/editions/schedule.ts`, `server/editions/generateEditions.ts`
- Modify: `server/storage.ts` (`getEditionsForDate(date: string): Promise<DailyEditionWithPodcast[]>`, `createDailyEdition(row: InsertDailyEdition): Promise<DailyEdition>`, `getRecentEditions(categories: string[], sinceDays: number): Promise<DailyEditionWithPodcast[]>`)
- Modify: `server/scheduler.ts` (call `runDueEditions` on each tick, wrapped in try/catch)
- Modify: `server/routes.ts` (`GET /api/editions/today`, `GET /api/editions/preferences`, `PUT /api/editions/preferences` with body `{ categories: EditionCategory[] }`, authenticated)
- Test: `server/editions/schedule.test.ts`, `server/editions/generateEditions.test.ts`

**Interfaces:**
- Schema: `daily_editions(id varchar pk default gen_random_uuid(), category varchar not null, edition_date varchar(10) not null /* YYYY-MM-DD in EDITIONS_TIMEZONE */, podcast_id varchar not null references generated_podcasts(id) on delete cascade, created_at timestamp not null default now())` with unique index `(category, edition_date)`. Types `DailyEdition`, `InsertDailyEdition`, `DailyEditionWithPodcast = DailyEdition & { podcast: GeneratedPodcast }`.
- Produces: `EDITION_CATEGORIES: Record<EditionCategory, { label: string; researchTopic: string }>` with `EditionCategory = 'world' | 'business' | 'technology' | 'science' | 'sport'`; labels `World`, `Business`, `Technology`, `Science`, `Sport`; research topic `Today's most important <label> news`.
- Produces: `editionDateFor(now: Date, timezone: string): string` and `isEditionDue(now: Date, timezone: string, time: string, lastFailureAt?: Date): boolean` — true from `time` onwards on that local date, false within 30 minutes of `lastFailureAt`.
- Produces: `runDueEditions(now: Date, deps: { generate: (topic: string, category: EditionCategory) => Promise<{ podcastId: string }>; storage: Pick<IStorage, 'getEditionsForDate' | 'createDailyEdition'> }): Promise<{ created: EditionCategory[]; failed: EditionCategory[] }>` — generates missing categories one at a time; on failure records the category's failure time in module memory and writes no row.
- Generation uses the scheduler's `generatePodcast` context with `templateCategory: 'news'`, `durationMinutes: 5`, `numPeople: 1`, `isPublic: true`, `userId: null`, `creditCost: 0`, topic from `buildResearchedTopic` (Task 1).

- [ ] **Step 1: Write failing tests** — `schedule.test.ts`: `is not due before EDITIONS_TIME`; `is due at and after EDITIONS_TIME on the local date`; `uses the local date in the configured timezone across midnight UTC` (`2026-12-01T13:30Z` in `Australia/Sydney` → `2026-12-02`); `skips retry within 30 minutes after a failure`. `generateEditions.test.ts` (fake deps): `creates one edition per missing category`; `does not create a second edition when one exists`; `continues with other categories when one fails and writes no row for it`.
- [ ] **Step 2: Run** `npx vitest run server/editions` — expect FAIL.
- [ ] **Step 3: Implement** schema, config, schedule, generateEditions and storage methods; run `bash scripts/dev-local.sh --setup` to push the schema locally.
- [ ] **Step 4: Wire** the scheduler tick and the three API routes.
- [ ] **Step 5: Run** `npx vitest run`, `npm run check`, `npm run build` — expect PASS; `curl -s -A Mozilla/5.0 localhost:5000/api/editions/today` returns `[]` on an empty database.
- [ ] **Step 6: Commit** `Add shared daily news editions`.

### Task 5: Private podcast feed for the car

**Files:**
- Create: `server/feed/rss.ts` (shared RSS builder), `server/feed/personalFeed.ts`
- Modify: `server/routes.ts` (`/rss/:showId` uses `buildRssXml`; add `GET /feed/:token.xml`, `GET /api/feed`, `POST /api/feed/regenerate`)
- Modify: `shared/schema.ts` (`users.feed_token varchar unique`, nullable)
- Modify: `server/storage.ts` (`getUserByFeedToken(token: string): Promise<User | undefined>`, `setFeedToken(userId: string, token: string): Promise<void>`, `getRecentUserPodcasts(userId: string, categories: string[], sinceDays: number): Promise<GeneratedPodcast[]>`)
- Test: `server/feed/rss.test.ts`, `server/feed/personalFeed.test.ts`

**Interfaces:**
- Produces: `buildRssXml(channel: { title: string; description: string; link: string; imageUrl?: string; author?: string; language: string }, items: RssItem[]): string` with `RssItem = { guid: string; title: string; description: string; audioUrl: string; pubDate: Date; durationSeconds?: number; imageUrl?: string }`; iTunes namespace; every text field XML-escaped; items newest first.
- Produces: `buildPersonalFeedItems(input: { editions: DailyEditionWithPodcast[]; ownPodcasts: GeneratedPodcast[]; baseUrl: string }): RssItem[]` — absolute audio URLs, editions titled `<Label> · <date>`, deduplicated by podcast id.
- Produces: `findFeedOwner(token: string, storage: Pick<IStorage, 'getUserByFeedToken'>): Promise<User | null>`.
- Token: 32 random bytes, base64url. Feed: last 14 days of followed editions plus the owner's own `news` and `teachme` podcasts. `Cache-Control: private, max-age=900`. `/api/feed` creates the token on first call and returns `{ url }`.

- [ ] **Step 1: Write failing tests** — `rss.test.ts`: `escapes &, <, >, quotes in titles and descriptions`; `writes an enclosure with audio/mpeg and the absolute URL`; `orders items newest first`. `personalFeed.test.ts`: `returns null for an unknown token`; `only includes the owner's own podcasts` (fixture with two users); `deduplicates a podcast that is both an edition and owned`; `makes relative audio URLs absolute`.
- [ ] **Step 2: Run** `npx vitest run server/feed` — expect FAIL.
- [ ] **Step 3: Implement** modules, schema column, storage methods; switch `/rss/:showId` to `buildRssXml` with identical output fields.
- [ ] **Step 4: Wire** the three routes.
- [ ] **Step 5: Run** `npx vitest run`, `npm run check`, `npm run build` — expect PASS; fetching `/feed/<token>.xml` for a test user returns valid XML (`xmllint --noout` passes) and an unknown token returns 404.
- [ ] **Step 6: Commit** `Add private podcast feed for car playback`.

### Task 6: Offer only Daily Brief and Teach Me; remove Ask AI Doctor

**Files:**
- Modify: `shared/schema.ts` (export `ENABLED_TEMPLATES = ['news', 'teachme'] as const`; keep `TEMPLATE_CATEGORIES` entries so old podcasts render, except remove `medical` from creation paths)
- Modify: `client/src/components/template-picker.tsx`, `client/src/lib/templateRegistry.tsx`, `client/src/components/forms/templateFormConfigs.ts`, `client/src/pages/home.tsx` (show only enabled templates; default to `news`)
- Delete: `client/src/components/forms/MedicalForm.tsx`, `client/src/components/forms/MedicalTemplateForm.tsx`
- Modify: `server/routes.ts` (`POST /api/podcasts/generate` returns 400 `This template is no longer available` for categories outside `ENABLED_TEMPLATES`; the Deep Dive route likewise)
- Test: `shared/templates.test.ts`

**Interfaces:**
- Produces: `ENABLED_TEMPLATES`, `isTemplateEnabled(category: string): boolean`.

- [ ] **Step 1: Write failing tests** — `enables only news and teachme`; `rejects medical`.
- [ ] **Step 2: Run** `npx vitest run shared` — expect FAIL.
- [ ] **Step 3: Implement** and update the client to filter by `isTemplateEnabled`; remove the medical form imports.
- [ ] **Step 4: Verify** `npm run check`, `npm run build`, then load `/` at 390×844 and 1440×900: the template row shows exactly News Briefing and Teach Me; an existing podcast with category `sports` still opens and plays.
- [ ] **Step 5: Commit** `Focus on Daily Brief and Teach Me; remove AI Doctor`.

### Task 7: Free + Plus pricing with a daily cap

**Files:**
- Modify: `shared/schema.ts` (`SUBSCRIPTION_PLANS.plus = { name: 'Plus', price: 4.99, credits: 60, personalMinutesPerDay: 20, features: [...] }`; `DEFAULT_TIER_RESTRICTIONS.plus`; `NEW_SIGNUP_PLANS = ['free', 'plus'] as const`)
- Create: `server/billing/dailyCap.ts`
- Modify: `server/routes.ts` (checkout plan schema accepts `plus` only for new checkouts, webhook accepts all; Stripe config entry `plus: { priceId: process.env.STRIPE_PRICE_PLUS, ... price: 499 }`; generate route and scheduler contexts call `checkDailyCap` before deducting credits)
- Modify: `server/storage.ts` (`getMinutesGeneratedSince(userId: string, since: Date): Promise<number>`)
- Modify: `client/src/pages/settings.tsx`, `client/src/components/settings-sheet.tsx`, `client/src/pages/pricing.tsx` (show Free and Plus; legacy subscribers still see their current plan)
- Test: `server/billing/dailyCap.test.ts`

**Interfaces:**
- Produces: `checkDailyCap(plan: string, minutesToday: number, requestedMinutes: number): { allowed: true } | { allowed: false; message: string }` — plans without `personalMinutesPerDay` are always allowed; message `You've reached today's limit of 20 minutes. It resets at midnight.` (number from the plan).
- Minutes today = sum of durations of the user's podcasts since local midnight in `EDITIONS_TIMEZONE`.

- [ ] **Step 1: Write failing tests** — `allows when under the cap`; `refuses when today's minutes plus the request exceed the cap` (15 + 10 with cap 20 → refused with the exact message); `always allows legacy plans`.
- [ ] **Step 2: Run** `npx vitest run server/billing` — expect FAIL.
- [ ] **Step 3: Implement** plan config, `dailyCap.ts`, storage method; enforce before `checkAndDeductCreditsAtomic` in the generate route and both scheduler contexts.
- [ ] **Step 4: Update** the settings sheet, settings page and pricing page to list `NEW_SIGNUP_PLANS`.
- [ ] **Step 5: Run** `npx vitest run`, `npm run check`, `npm run build`; load `/pricing` and `/settings`: only Free and Plus are offered.
- [ ] **Step 6: Commit** `Add Plus plan with a daily minutes cap`.

### Task 8: Listen and Settings UI for editions and the car feed

**Files:**
- Create: `client/src/components/TodaysEditions.tsx` (rail of today's editions from `GET /api/editions/today`, plays via the existing global player)
- Create: `client/src/components/CarFeedCard.tsx` (shows feed URL from `GET /api/feed`, Copy button, `Open in Apple Podcasts` link using `podcast://` + URL without scheme, Regenerate button with confirm)
- Create: `client/src/components/EditionPreferences.tsx` (toggles for the five categories, saves via `PUT /api/editions/preferences`)
- Modify: `client/src/pages/listen/ListenHome.tsx` (render `TodaysEditions` first), `client/src/pages/settings.tsx` (render `EditionPreferences` and `CarFeedCard` for signed-in users)

- [ ] **Step 1: Implement** the three components with existing Shadcn primitives and `data-testid`s `todays-editions`, `car-feed-url`, `button-copy-feed`, `button-regenerate-feed`, `edition-toggle-<category>`.
- [ ] **Step 2: Verify** with Playwright at 390×844 and 1440×900: insert one edition row locally and confirm it shows on `/listen`; signed in via `/dev-login`, `/settings` shows the feed URL and the five toggles, toggling persists after reload; no horizontal overflow; no console errors.
- [ ] **Step 3: Run** `npm run check`, `npm run build` — expect PASS.
- [ ] **Step 4: Commit** `Show daily editions, edition preferences and the car feed`.

### Task 9: Docs and final verification

**Files:**
- Modify: `CLAUDE.md` (new env vars: `RESEARCH_MODEL`, `SINGLE_VOICE_TTS`, `CLOUD_TTS_TIER`, `GEMINI_TTS_MODEL`, `EDITIONS_TIME`, `EDITIONS_TIMEZONE`, `STRIPE_PRICE_PLUS`; `npx vitest run` is now part of the checks)
- Modify: `replit.md` (overview reflects the refocus)

- [ ] **Step 1: Update** both files.
- [ ] **Step 2: Clean verify** `rm -rf dist && npm run check && npx vitest run && npm run build`; restart `npm run dev:local` and crawl every route at phone and desktop widths with no errors.
- [ ] **Step 3: Commit** `Document the refocus`.
