import { describe, it, expect } from 'vitest';
import { wavDurationSeconds, isLikelyClipped } from './clipGuard';

function wav(seconds: number, sampleRate = 24000): Buffer {
  const dataSize = seconds * sampleRate * 2;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + dataSize, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, Buffer.alloc(dataSize)]);
}

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');

describe('clipGuard', () => {
  it('reads duration from a 24 kHz mono 16-bit WAV', () => {
    expect(wavDurationSeconds(wav(2))).toBeCloseTo(2, 5);
  });

  it('flags audio shorter than 70% of the expected length', () => {
    // 100 words at 2.5 wps = 40 s expected; 70% = 28 s
    expect(isLikelyClipped(words(100), 20)).toBe(true);
    expect(isLikelyClipped(words(100), 30)).toBe(false);
  });

  it('does not flag short texts under 20 words', () => {
    expect(isLikelyClipped(words(19), 0.5)).toBe(false);
  });
});
