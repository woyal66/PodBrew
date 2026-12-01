import { describe, it, expect } from 'vitest';
import { buildPersonalFeedItems, findFeedOwner, generateFeedToken } from './personalFeed';

const podcast = (over: Record<string, any>) => ({
  id: 'p1', topic: 'Topic', title: 'Title', description: null, audioUrl: '/public-objects/p1.mp3',
  coverImageUrl: null, duration: '5:00', timestamp: new Date('2026-12-01T19:00:00Z'), userId: null,
  templateCategory: 'news', ...over,
}) as any;

const users = [{ id: 'u1', feedToken: 'tok-1' }, { id: 'u2', feedToken: 'tok-2' }] as any[];
const storage = { getUserByFeedToken: async (t: string) => users.find((u) => u.feedToken === t) };

describe('personal feed', () => {
  it('returns null for an unknown token', async () => {
    expect(await findFeedOwner('nope', storage as any)).toBeNull();
    expect(await findFeedOwner('', storage as any)).toBeNull();
  });

  it('only includes the owner\'s own podcasts', async () => {
    const owner = await findFeedOwner('tok-1', storage as any);
    expect(owner?.id).toBe('u1');
    const items = buildPersonalFeedItems({
      editions: [],
      ownPodcasts: [podcast({ id: 'mine', userId: 'u1' }), podcast({ id: 'theirs', userId: 'u2' })],
      ownerId: 'u1',
      baseUrl: 'https://pb.example',
    });
    expect(items.map((i) => i.guid)).toEqual(['mine']);
  });

  it('deduplicates a podcast that is both an edition and owned', () => {
    const p = podcast({ id: 'same', userId: 'u1' });
    const items = buildPersonalFeedItems({
      editions: [{ id: 'e1', category: 'world', editionDate: '2026-12-02', podcastId: 'same', createdAt: new Date(), podcast: p }],
      ownPodcasts: [p],
      ownerId: 'u1',
      baseUrl: 'https://pb.example',
    });
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('World · 2026-12-02');
  });

  it('makes relative audio URLs absolute', () => {
    const items = buildPersonalFeedItems({
      editions: [], ownPodcasts: [podcast({ userId: 'u1' })], ownerId: 'u1', baseUrl: 'https://pb.example',
    });
    expect(items[0].audioUrl).toBe('https://pb.example/public-objects/p1.mp3');
    expect(items[0].durationSeconds).toBe(300);
  });

  it('generates 43-character base64url tokens', () => {
    const t = generateFeedToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateFeedToken()).not.toBe(t);
  });
});
