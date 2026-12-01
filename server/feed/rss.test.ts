import { describe, it, expect } from 'vitest';
import { buildRssXml, type RssItem } from './rss';

const channel = { title: 'My <Feed> & "Co"', description: "Tom's news", link: 'https://pb.example', language: 'en' };
const item = (over: Partial<RssItem>): RssItem => ({
  guid: 'g1', title: 'T', description: 'D', audioUrl: 'https://pb.example/a.mp3', pubDate: new Date('2026-12-01T00:00:00Z'), ...over,
});

describe('buildRssXml', () => {
  it('escapes &, <, >, quotes in titles and descriptions', () => {
    const xml = buildRssXml(channel, [item({ title: 'A & B <c> "d" \'e\'', description: 'x ]]> y & z' })]);
    expect(xml).toContain('<title>My &lt;Feed&gt; &amp; &quot;Co&quot;</title>');
    expect(xml).toContain('<description>Tom&apos;s news</description>');
    expect(xml).toContain('<title>A &amp; B &lt;c&gt; &quot;d&quot; &apos;e&apos;</title>');
    expect(xml).toContain('<description>x ]]&gt; y &amp; z</description>');
    expect(xml).toContain('xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"');
  });

  it('writes an enclosure with audio/mpeg and the absolute URL', () => {
    const xml = buildRssXml(channel, [item({ audioUrl: 'https://pb.example/public-objects/a.mp3?x=1&y=2', durationSeconds: 300 })]);
    expect(xml).toContain('<enclosure url="https://pb.example/public-objects/a.mp3?x=1&amp;y=2" type="audio/mpeg" length="0"/>');
    expect(xml).toContain('<itunes:duration>300</itunes:duration>');
  });

  it('orders items newest first', () => {
    const xml = buildRssXml(channel, [
      item({ guid: 'old', pubDate: new Date('2026-11-01T00:00:00Z') }),
      item({ guid: 'new', pubDate: new Date('2026-12-01T00:00:00Z') }),
    ]);
    expect(xml.indexOf('>new</guid>')).toBeLessThan(xml.indexOf('>old</guid>'));
  });
});

import { parseDurationSeconds } from './rss';
describe('parseDurationSeconds', () => {
  it('parses M:SS, H:MM:SS and plain seconds', () => {
    expect(parseDurationSeconds('5:03')).toBe(303);
    expect(parseDurationSeconds('1:00:05')).toBe(3605);
    expect(parseDurationSeconds('302.6')).toBe(303);
    expect(parseDurationSeconds('')).toBe(0);
    expect(parseDurationSeconds(null)).toBe(0);
  });
});
