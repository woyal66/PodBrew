/** Detect Gemini TTS chunks whose audio is cut short relative to their text. */

/** Duration of a PCM WAV buffer, from the header's byte rate and the data chunk size. */
export function wavDurationSeconds(wav: Buffer): number {
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF') return 0;
  let byteRate = 0;
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const id = wav.toString('ascii', offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    if (id === 'fmt ') byteRate = wav.readUInt32LE(offset + 16);
    if (id === 'data') {
      const dataSize = Math.min(size, wav.length - offset - 8);
      return byteRate > 0 ? dataSize / byteRate : 0;
    }
    offset += 8 + size + (size % 2);
  }
  return 0;
}

export function isLikelyClipped(text: string, audioSeconds: number, wordsPerSecond = 2.5): boolean {
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  if (wordCount < 20) return false;
  return audioSeconds < 0.7 * (wordCount / wordsPerSecond);
}
