/** Shared podcast RSS (iTunes) builder for show feeds and private car feeds. */

export interface RssChannel {
  title: string;
  description: string;
  link: string;
  language: string;
  imageUrl?: string;
  author?: string;
  email?: string;
  feedUrl?: string;
  category?: string;
  subcategory?: string;
  explicit?: boolean;
}

export interface RssItem {
  guid: string;
  title: string;
  description: string;
  audioUrl: string;
  pubDate: Date;
  durationSeconds?: number;
  imageUrl?: string;
  episode?: number;
  season?: number;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** "MM:SS", "HH:MM:SS" or plain seconds → whole seconds (0 when unparseable). */
export function parseDurationSeconds(duration: string | null | undefined): number {
  const raw = String(duration ?? '').trim();
  if (raw && !raw.includes(':')) {
    const seconds = Number(raw);
    return Number.isFinite(seconds) ? Math.round(seconds) : 0;
  }
  const parts = raw.split(':').map((p) => parseInt(p, 10));
  if (parts.some((p) => Number.isNaN(p))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function buildRssXml(channel: RssChannel, items: RssItem[]): string {
  const e = escapeXml;
  const sorted = [...items].sort((a, b) => b.pubDate.getTime() - a.pubDate.getTime());
  const lastBuild = (sorted[0]?.pubDate ?? new Date()).toUTCString();
  const explicit = channel.explicit ? 'yes' : 'no';
  const author = channel.author ?? 'PodBrew';

  const itemXml = sorted.map((item) => [
    '    <item>',
    `      <title>${e(item.title)}</title>`,
    `      <description>${e(item.description)}</description>`,
    `      <pubDate>${item.pubDate.toUTCString()}</pubDate>`,
    `      <enclosure url="${e(item.audioUrl)}" type="audio/mpeg" length="0"/>`,
    `      <guid isPermaLink="false">${e(item.guid)}</guid>`,
    item.durationSeconds !== undefined ? `      <itunes:duration>${item.durationSeconds}</itunes:duration>` : '',
    item.episode !== undefined ? `      <itunes:episode>${item.episode}</itunes:episode>` : '',
    item.season !== undefined ? `      <itunes:season>${item.season}</itunes:season>` : '',
    item.imageUrl ? `      <itunes:image href="${e(item.imageUrl)}"/>` : '',
    `      <itunes:explicit>${explicit}</itunes:explicit>`,
    '    </item>',
  ].filter(Boolean).join('\n')).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${e(channel.title)}</title>`,
    `    <description>${e(channel.description)}</description>`,
    `    <language>${e(channel.language)}</language>`,
    `    <link>${e(channel.link)}</link>`,
    channel.feedUrl ? `    <atom:link href="${e(channel.feedUrl)}" rel="self" type="application/rss+xml"/>` : '',
    `    <lastBuildDate>${lastBuild}</lastBuildDate>`,
    `    <pubDate>${lastBuild}</pubDate>`,
    `    <itunes:author>${e(author)}</itunes:author>`,
    '    <itunes:owner>',
    `      <itunes:name>${e(author)}</itunes:name>`,
    channel.email ? `      <itunes:email>${e(channel.email)}</itunes:email>` : '',
    '    </itunes:owner>',
    channel.imageUrl ? `    <itunes:image href="${e(channel.imageUrl)}"/>` : '',
    `    <itunes:category text="${e(channel.category ?? 'News')}">`,
    channel.subcategory ? `      <itunes:category text="${e(channel.subcategory)}"/>` : '',
    '    </itunes:category>',
    `    <itunes:explicit>${explicit}</itunes:explicit>`,
    '    <itunes:type>episodic</itunes:type>',
    itemXml,
    '  </channel>',
    '</rss>',
  ].filter(Boolean).join('\n');
}
