# PodBrew refocus: low-cost daily news and learning for the commute

Approved by the owner on 2026-11-30 ("these are good ideas, complete all").

## Problem

PodBrew tries to be a general AI podcast generator (10 templates, 7 paid plans),
which free products from Spotify and Google now cover. Every listen is generated
per user, and paid plans charge ~$0.02–0.025/min while voice synthesis alone costs
~$0.03/min, so heavy users lose money. Scheduled morning briefs never research the
news (the `skipPerplexityResearch` flag is accepted but unused), so they invent
"latest news". Gemini 2.5 multi-speaker TTS clips dialogue after a couple of minutes.

## Goal

The owner says "teach me about X" or "what's the latest on Y" and listens hands-free
in the car, at minimal running cost, with room for a profit margin if it grows.

## Requirements

1. **Shared daily editions.** Each morning, generate one short news edition per
   category (world, business, technology, science, sport) once, publicly, for
   everyone. Users choose which categories they follow. Generation is idempotent
   per category per day.
2. **Real research, cheaply.** Every news generation, including scheduled ones,
   researches current news. Use Gemini with Google Search grounding when no
   Perplexity key is set (the owner cancelled Perplexity).
3. **Focus on Daily Brief and Teach Me.** Only the `news` and `teachme` templates are
   offered for new podcasts. Remove Ask AI Doctor (medical liability). Existing
   podcasts in any category still play.
4. **Hands-free in the car.** Each user gets a private podcast RSS feed (secret
   token URL) with their followed editions and their own news/teach-me podcasts,
   playable in Apple Podcasts, Spotify, Android Auto and CarPlay. The token can be
   regenerated.
5. **Cheap voices by default.** Single-host speech uses Google Cloud Text-to-Speech
   (Chirp 3 HD, same voice names as Gemini; Neural2 optional for lower cost).
   Two-host dialogue stays on Gemini as the premium option, with clipped chunks
   detected and retried.
6. **Two plans for new sign-ups.** Free (shared editions, existing free credits) and
   Plus at $4.99/month (personal daily brief and Teach Me, capped at 20 generated
   minutes per day so no user costs more than they pay). Existing subscribers keep
   their legacy plans.
7. **Validation** is a manual step for the owner (use it for a month, then 20–30
   commuters); no code beyond what the above already provides.

## Non-goals

ElevenLabs, self-hosted Kokoro, native Android Auto/CarPlay apps, moving off Replit
object storage, new analytics.
