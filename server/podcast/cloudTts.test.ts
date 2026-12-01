import { describe, it, expect, vi, afterEach } from 'vitest';
import { splitByUtf8Bytes, cloudVoiceName, synthesizeWithCloudTts } from './cloudTts';

const bytes = (s: string) => Buffer.byteLength(s, 'utf8');

describe('splitByUtf8Bytes', () => {
  it('splits multi-byte text under the byte limit', () => {
    const sentence = 'Café crème au lait 日本語のテキスト 🎧🚗 is lovely today. ';
    const text = sentence.repeat(300);
    const chunks = splitByUtf8Bytes(text, 4800);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(bytes(c)).toBeLessThanOrEqual(4800);
    expect(chunks.join(' ').split(/\s+/).filter(Boolean)).toEqual(text.split(/\s+/).filter(Boolean));
    expect(chunks.join(' ')).not.toContain('�');
  });

  it('splits space-free Japanese text on sentence punctuation', () => {
    const text = '今日は良い天気です。明日は雨が降るでしょう。'.repeat(200);
    const chunks = splitByUtf8Bytes(text, 4800);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(Buffer.byteLength(c, 'utf8')).toBeLessThanOrEqual(4800);
      expect(c.endsWith('。')).toBe(true);
    }
    expect(chunks.join('')).toBe(text);
  });

  it('keeps sentences whole when they fit', () => {
    const chunks = splitByUtf8Bytes('One two three. Four five six. Seven eight nine.', 32);
    expect(chunks).toEqual(['One two three. Four five six.', 'Seven eight nine.']);
  });

  it('falls back to word boundaries for a single over-long sentence', () => {
    const long = Array.from({ length: 50 }, () => 'word').join(' ');
    const chunks = splitByUtf8Bytes(long, 40);
    for (const c of chunks) expect(bytes(c)).toBeLessThanOrEqual(40);
    expect(chunks.join(' ')).toBe(long);
  });
});

describe('cloudVoiceName', () => {
  it('maps a Gemini voice to a Chirp 3 HD name', () => {
    expect(cloudVoiceName('Achernar', 'en', 'chirp3')).toBe('en-US-Chirp3-HD-Achernar');
    expect(cloudVoiceName('kore', 'fr', 'chirp3')).toBe('fr-FR-Chirp3-HD-Kore');
  });

  it('maps to a Neural2 voice by gender', () => {
    expect(cloudVoiceName('Kore', 'en', 'neural2', 'female')).toBe('en-US-Neural2-F');
    expect(cloudVoiceName('Charon', 'en', 'neural2', 'male')).toBe('en-US-Neural2-D');
  });
});

describe('synthesizeWithCloudTts', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('posts LINEAR16 at 24000 Hz and returns decoded buffers in order', async () => {
    process.env.GOOGLE_CLOUD_API_KEY = 'k';
    const fetchMock = vi.fn(async (_url: string, init: any) => {
      const body = JSON.parse(init.body);
      return new Response(JSON.stringify({ audioContent: Buffer.from(body.input.text).toString('base64') }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const text = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} ${'x'.repeat(900)}.`).join(' ');
    const buffers = await synthesizeWithCloudTts(text, 'en-US-Chirp3-HD-Achernar', 'en');
    const sent = fetchMock.mock.calls.map((c) => JSON.parse((c[1] as any).body));
    expect(sent[0].audioConfig).toEqual({ audioEncoding: 'LINEAR16', sampleRateHertz: 24000 });
    expect(sent[0].voice).toEqual({ languageCode: 'en-US', name: 'en-US-Chirp3-HD-Achernar' });
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://texttospeech.googleapis.com/v1/text:synthesize?key=k');
    expect(buffers.map((b) => b.toString())).toEqual(splitByUtf8Bytes(text, 4800));
  });

  it('throws with the API error message on a non-200 response', async () => {
    process.env.GOOGLE_CLOUD_API_KEY = 'k';
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: 'API not enabled' } }), { status: 403 })));
    await expect(synthesizeWithCloudTts('Hello there.', 'en-US-Chirp3-HD-Kore', 'en')).rejects.toThrow('API not enabled');
  });
});
