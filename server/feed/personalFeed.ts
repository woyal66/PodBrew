import crypto from 'crypto';
import type { DailyEditionWithPodcast, GeneratedPodcast, User } from '@shared/schema';
import type { IStorage } from '../storage';
import { EDITION_CATEGORIES, type EditionCategory } from '../editions/config';
import { parseDurationSeconds, type RssItem } from './rss';

export const FEED_DAYS = 14;

/** 32 random bytes, base64url (43 characters). */
export function generateFeedToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export async function findFeedOwner(token: string, storage: Pick<IStorage, 'getUserByFeedToken'>): Promise<User | null> {
  if (!token) return null;
  return (await storage.getUserByFeedToken(token)) ?? null;
}

const absolute = (url: string, baseUrl: string) => (/^https?:\/\//.test(url) ? url : `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`);

function toItem(podcast: GeneratedPodcast, title: string, baseUrl: string): RssItem {
  return {
    guid: podcast.id,
    title,
    description: podcast.description || podcast.title || podcast.topic.split('\n')[0],
    audioUrl: absolute(podcast.audioUrl, baseUrl),
    pubDate: new Date(podcast.timestamp),
    durationSeconds: parseDurationSeconds(podcast.duration),
    imageUrl: podcast.coverImageUrl ? absolute(podcast.coverImageUrl, baseUrl) : undefined,
  };
}

/**
 * Items for a user's private feed: followed editions plus their own podcasts.
 * Podcasts not owned by ownerId are dropped even if passed in.
 */
export function buildPersonalFeedItems(input: {
  editions: DailyEditionWithPodcast[];
  ownPodcasts: GeneratedPodcast[];
  ownerId: string;
  baseUrl: string;
}): RssItem[] {
  const seen = new Set<string>();
  const items: RssItem[] = [];
  for (const edition of input.editions) {
    if (seen.has(edition.podcast.id)) continue;
    seen.add(edition.podcast.id);
    const label = EDITION_CATEGORIES[edition.category as EditionCategory]?.label ?? edition.category;
    items.push(toItem(edition.podcast, `${label} · ${edition.editionDate}`, input.baseUrl));
  }
  for (const podcast of input.ownPodcasts) {
    if (podcast.userId !== input.ownerId || seen.has(podcast.id)) continue;
    seen.add(podcast.id);
    items.push(toItem(podcast, podcast.title || podcast.topic.split('\n')[0], input.baseUrl));
  }
  return items.sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime());
}
