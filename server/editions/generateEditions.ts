import type { IStorage } from '../storage';
import { EDITION_CATEGORIES, EDITION_CATEGORY_IDS, editionsConfig, type EditionCategory } from './config';
import { editionDateFor, isEditionDue } from './schedule';

export interface EditionDeps {
  generate: (topic: string, category: EditionCategory) => Promise<{ podcastId: string }>;
  storage: Pick<IStorage, 'getEditionsForDate' | 'createDailyEdition'>;
  config?: { timezone: string; time: string };
}

// Module memory: last failure per category (for the 30-minute backoff) and a
// guard so overlapping scheduler ticks never generate the same edition twice.
const lastFailure = new Map<EditionCategory, Date>();
let running = false;

export function resetEditionState(): void {
  lastFailure.clear();
  running = false;
}

/** Generate any of today's editions that are due and missing, one at a time. */
export async function runDueEditions(
  now: Date,
  deps: EditionDeps,
): Promise<{ created: EditionCategory[]; failed: EditionCategory[] }> {
  const created: EditionCategory[] = [];
  const failed: EditionCategory[] = [];
  if (running) return { created, failed };

  const { timezone, time } = deps.config ?? editionsConfig();
  if (!isEditionDue(now, timezone, time)) return { created, failed };

  running = true;
  try {
    const editionDate = editionDateFor(now, timezone);
    const existing = new Set((await deps.storage.getEditionsForDate(editionDate)).map((e) => e.category));

    for (const category of EDITION_CATEGORY_IDS) {
      if (existing.has(category)) continue;
      if (!isEditionDue(now, timezone, time, lastFailure.get(category))) continue;
      try {
        const { podcastId } = await deps.generate(EDITION_CATEGORIES[category].researchTopic, category);
        await deps.storage.createDailyEdition({ category, editionDate, podcastId });
        lastFailure.delete(category);
        created.push(category);
      } catch (error) {
        lastFailure.set(category, now);
        failed.push(category);
        console.error(`[Editions] ${category} edition for ${editionDate} failed:`,
          error instanceof Error ? error.message : String(error));
      }
    }
  } finally {
    running = false;
  }
  return { created, failed };
}
