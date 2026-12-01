import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runDueEditions, resetEditionState } from './generateEditions';
import { EDITION_CATEGORIES } from './config';

const NOW = new Date('2026-12-01T19:00:00Z'); // 06:00 on 2 Dec in Sydney
const config = { timezone: 'Australia/Sydney', time: '05:00' };

/** In-memory stand-in for the daily_editions table with claim semantics. */
function fakeStorage(existing: string[] = [], claimedElsewhere: string[] = []) {
  const rows: { id: string; category: string; editionDate: string; podcastId: string | null }[] = [];
  for (const c of existing) rows.push({ id: `done-${c}`, category: c, editionDate: '2026-12-02', podcastId: `p-${c}` });
  for (const c of claimedElsewhere) rows.push({ id: `other-${c}`, category: c, editionDate: '2026-12-02', podcastId: null });
  return {
    rows,
    getEditionsForDate: vi.fn(async (date: string) => rows.filter((r) => r.editionDate === date && r.podcastId)),
    claimDailyEdition: vi.fn(async (category: string, editionDate: string) => {
      if (rows.some((r) => r.category === category && r.editionDate === editionDate)) return null;
      const row = { id: `claim-${category}`, category, editionDate, podcastId: null };
      rows.push(row);
      return row.id;
    }),
    completeDailyEdition: vi.fn(async (id: string, podcastId: string) => {
      rows.find((r) => r.id === id)!.podcastId = podcastId;
    }),
    releaseDailyEdition: vi.fn(async (id: string) => {
      rows.splice(rows.findIndex((r) => r.id === id), 1);
    }),
  };
}
const completed = (s: ReturnType<typeof fakeStorage>) => s.rows.filter((r) => r.podcastId).map((r) => r.category);

describe('runDueEditions', () => {
  beforeEach(() => resetEditionState());

  it('creates one edition per missing category', async () => {
    const storage = fakeStorage();
    const generate = vi.fn(async (_topic: string, category: string) => ({ podcastId: `p-${category}` }));
    const result = await runDueEditions(NOW, { generate, storage: storage as any, config });
    expect(result.created).toEqual(['world', 'business', 'technology', 'science', 'sport']);
    expect(generate).toHaveBeenCalledWith("Today's most important World news", 'world', '2026-12-02');
    expect(completed(storage)).toEqual(['world', 'business', 'technology', 'science', 'sport']);
    expect(Object.keys(EDITION_CATEGORIES)).toEqual(['world', 'business', 'technology', 'science', 'sport']);
  });

  it('does not create a second edition when one exists', async () => {
    const storage = fakeStorage(['world']);
    const generate = vi.fn(async (_t: string, c: string) => ({ podcastId: c }));
    const result = await runDueEditions(NOW, { generate, storage: storage as any, config });
    expect(result.created).not.toContain('world');
    expect(generate).not.toHaveBeenCalledWith(expect.anything(), 'world', expect.anything());
  });

  it('skips a category another instance has already claimed', async () => {
    const storage = fakeStorage([], ['world']);
    const generate = vi.fn(async (_t: string, c: string) => ({ podcastId: c }));
    const result = await runDueEditions(NOW, { generate, storage: storage as any, config });
    expect(generate).not.toHaveBeenCalledWith(expect.anything(), 'world', expect.anything());
    expect(result.created).not.toContain('world');
    expect(result.failed).not.toContain('world');
  });

  it('continues with other categories when one fails and releases its claim', async () => {
    const storage = fakeStorage();
    const generate = vi.fn(async (_t: string, c: string) => {
      if (c === 'business') throw new Error('TTS down');
      return { podcastId: c };
    });
    const result = await runDueEditions(NOW, { generate, storage: storage as any, config });
    expect(result.failed).toEqual(['business']);
    expect(result.created).toEqual(['world', 'technology', 'science', 'sport']);
    expect(storage.releaseDailyEdition).toHaveBeenCalledWith('claim-business');
    expect(storage.rows.map((r) => r.category)).not.toContain('business');

    // A tick 10 minutes later does not retry the failed category yet
    generate.mockClear();
    const later = await runDueEditions(new Date(NOW.getTime() + 10 * 60_000), { generate, storage: storage as any, config });
    expect(generate).not.toHaveBeenCalled();
    expect(later).toEqual({ created: [], failed: [] });
  });

  it('is not due before the edition time', async () => {
    const storage = fakeStorage();
    const generate = vi.fn();
    const result = await runDueEditions(new Date('2026-12-01T17:00:00Z'), { generate, storage: storage as any, config });
    expect(generate).not.toHaveBeenCalled();
    expect(result).toEqual({ created: [], failed: [] });
  });
});
