import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runDueEditions, resetEditionState } from './generateEditions';
import { EDITION_CATEGORIES } from './config';

const NOW = new Date('2026-12-01T19:00:00Z'); // 06:00 on 2 Dec in Sydney
const config = { timezone: 'Australia/Sydney', time: '05:00' };

function fakeStorage(existing: { category: string }[] = []) {
  const rows: any[] = existing.map((e) => ({ ...e, editionDate: '2026-12-02' }));
  return {
    rows,
    getEditionsForDate: vi.fn(async (date: string) => rows.filter((r) => r.editionDate === date)),
    createDailyEdition: vi.fn(async (row: any) => { rows.push(row); return row; }),
  };
}

describe('runDueEditions', () => {
  beforeEach(() => resetEditionState());

  it('creates one edition per missing category', async () => {
    const storage = fakeStorage();
    const generate = vi.fn(async (_topic: string, category: string) => ({ podcastId: `p-${category}` }));
    const result = await runDueEditions(NOW, { generate, storage: storage as any, config });
    expect(result.created).toEqual(['world', 'business', 'technology', 'science', 'sport']);
    expect(generate).toHaveBeenCalledWith("Today's most important World news", 'world');
    expect(storage.rows).toHaveLength(5);
    expect(storage.rows[0]).toMatchObject({ category: 'world', editionDate: '2026-12-02', podcastId: 'p-world' });
    expect(Object.keys(EDITION_CATEGORIES)).toEqual(['world', 'business', 'technology', 'science', 'sport']);
  });

  it('does not create a second edition when one exists', async () => {
    const storage = fakeStorage([{ category: 'world' }]);
    const generate = vi.fn(async (_t: string, c: string) => ({ podcastId: c }));
    const result = await runDueEditions(NOW, { generate, storage: storage as any, config });
    expect(result.created).not.toContain('world');
    expect(generate).not.toHaveBeenCalledWith(expect.anything(), 'world');
  });

  it('continues with other categories when one fails and writes no row for it', async () => {
    const storage = fakeStorage();
    const generate = vi.fn(async (_t: string, c: string) => {
      if (c === 'business') throw new Error('TTS down');
      return { podcastId: c };
    });
    const result = await runDueEditions(NOW, { generate, storage: storage as any, config });
    expect(result.failed).toEqual(['business']);
    expect(result.created).toEqual(['world', 'technology', 'science', 'sport']);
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
