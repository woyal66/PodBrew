/**
 * Google Cloud Text-to-Speech for single-voice podcasts. Chirp 3 HD voices share
 * Gemini's voice names at a fraction of Gemini TTS cost; Neural2 is cheaper still.
 */

const MAX_REQUEST_BYTES = 4800; // API limit is 5,000 bytes of input per request
const PARALLEL_REQUESTS = 4;

const byteLength = (s: string) => Buffer.byteLength(s, 'utf8');

/**
 * Pack pieces (each keeping its own trailing whitespace) greedily into chunks whose
 * trimmed size is at most maxBytes. Original spacing is preserved, so text without
 * spaces (Japanese, Chinese) is not given any.
 */
function pack(pieces: string[], maxBytes: number, out: string[], splitLong: (piece: string) => string[]): void {
  let current = '';
  const flush = () => { if (current.trim()) out.push(current.trim()); current = ''; };
  for (const piece of pieces) {
    if (byteLength(piece.trim()) > maxBytes) {
      flush();
      out.push(...splitLong(piece.trim()));
      continue;
    }
    if (byteLength((current + piece).trim()) <= maxBytes) current += piece;
    else { flush(); current = piece; }
  }
  flush();
}

/** Split a single word by whole characters (code points), never mid-character. */
function splitWordByChars(word: string, maxBytes: number): string[] {
  const out: string[] = [];
  let current = '';
  for (const ch of Array.from(word)) {
    if (byteLength(current + ch) > maxBytes) { out.push(current); current = ch; }
    else current += ch;
  }
  if (current) out.push(current);
  return out;
}

// A sentence ends at . ! ? … followed by whitespace, or at 。！？ (no space needed).
const SENTENCE = /[^]*?(?:[.!?…]+(?:\s+|$)|[。！？]+\s*|$)/g;

/**
 * Split text into chunks of at most maxBytes UTF-8 bytes, on sentence boundaries
 * where possible, then word boundaries for an over-long sentence.
 */
export function splitByUtf8Bytes(text: string, maxBytes: number): string[] {
  const sentences = (text.trim().match(SENTENCE) ?? []).filter((s) => s.length > 0);
  const out: string[] = [];
  pack(sentences, maxBytes, out, (sentence) => {
    const words: string[] = [];
    pack(sentence.match(/\S+\s*/g) ?? [], maxBytes, words, (w) => splitWordByChars(w, maxBytes));
    return words;
  });
  return out;
}

const LANGUAGE_LOCALES: Record<string, string> = {
  en: 'en-US', es: 'es-US', fr: 'fr-FR', de: 'de-DE', it: 'it-IT', pt: 'pt-BR', nl: 'nl-NL',
  ja: 'ja-JP', ko: 'ko-KR', zh: 'cmn-CN', hi: 'hi-IN', ar: 'ar-XA', ru: 'ru-RU', pl: 'pl-PL',
  tr: 'tr-TR', sv: 'sv-SE', id: 'id-ID', vi: 'vi-VN', th: 'th-TH', uk: 'uk-UA',
};

export function localeFor(language: string): string {
  if (language.includes('-')) return language;
  return LANGUAGE_LOCALES[language.toLowerCase()] ?? 'en-US';
}

export type CloudTtsTier = 'chirp3' | 'neural2';

export function cloudVoiceName(
  geminiVoice: string,
  language: string,
  tier: CloudTtsTier,
  gender: 'male' | 'female' = 'female',
): string {
  const locale = localeFor(language);
  if (tier === 'neural2') return `${locale}-Neural2-${gender === 'male' ? 'D' : 'F'}`;
  const name = geminiVoice.charAt(0).toUpperCase() + geminiVoice.slice(1).toLowerCase();
  return `${locale}-Chirp3-HD-${name}`;
}

async function synthesizeChunk(text: string, voiceName: string, languageCode: string, apiKey: string): Promise<Buffer> {
  const response = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode, name: voiceName },
      audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 },
    }),
  });
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Cloud TTS failed (${response.status}): ${data?.error?.message ?? 'unknown error'}`);
  }
  if (!data.audioContent) throw new Error('Cloud TTS returned no audio');
  // LINEAR16 responses include a WAV header, so each buffer is a complete WAV file.
  return Buffer.from(data.audioContent, 'base64');
}

/** Synthesize text with Cloud TTS; returns one WAV buffer per chunk, in order. */
export async function synthesizeWithCloudTts(text: string, voiceName: string, language: string): Promise<Buffer[]> {
  const apiKey = process.env.GOOGLE_CLOUD_API_KEY;
  if (!apiKey) throw new Error('GOOGLE_CLOUD_API_KEY must be set for Cloud TTS');
  const languageCode = voiceName.split('-').slice(0, 2).join('-') || localeFor(language);
  const chunks = splitByUtf8Bytes(text, MAX_REQUEST_BYTES);
  const results: Buffer[] = new Array(chunks.length);
  for (let start = 0; start < chunks.length; start += PARALLEL_REQUESTS) {
    const batch = chunks.slice(start, start + PARALLEL_REQUESTS);
    const buffers = await Promise.all(batch.map((c) => synthesizeChunk(c, voiceName, languageCode, apiKey)));
    buffers.forEach((b, i) => { results[start + i] = b; });
  }
  return results;
}

// Gemini prebuilt voices that are male; the rest are female (used for Neural2 mapping).
const MALE_GEMINI_VOICES = new Set([
  'puck', 'charon', 'fenrir', 'orus', 'enceladus', 'iapetus', 'umbriel', 'algieba', 'algenib',
  'rasalgethi', 'alnilam', 'schedar', 'achird', 'zubenelgenubi', 'sadachbia', 'sadaltager',
]);

/**
 * Single-voice synthesis: Cloud TTS by default (SINGLE_VOICE_TTS=cloud), tier from
 * CLOUD_TTS_TIER (chirp3 | neural2). Falls back to Gemini TTS on any error.
 */
export async function synthesizeSingleVoice(
  text: string,
  geminiVoice: string,
  language: string,
  geminiFallback: () => Promise<Buffer[]>,
): Promise<Buffer[]> {
  if ((process.env.SINGLE_VOICE_TTS || 'cloud') === 'gemini') return geminiFallback();
  const tier: CloudTtsTier = process.env.CLOUD_TTS_TIER === 'neural2' ? 'neural2' : 'chirp3';
  const gender = MALE_GEMINI_VOICES.has(geminiVoice.toLowerCase()) ? 'male' : 'female';
  const voiceName = cloudVoiceName(geminiVoice, language, tier, gender);
  try {
    console.log(`[CloudTTS] Synthesizing ${text.length} chars with ${voiceName}`);
    return await synthesizeWithCloudTts(text, voiceName, language);
  } catch (error) {
    console.warn(`[CloudTTS] Falling back to Gemini TTS: ${error instanceof Error ? error.message : String(error)}`);
    return geminiFallback();
  }
}
