import { describe, it, expect, vi, beforeEach } from 'vitest';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(function () { return { models: { generateContent } }; }),
}));

import { researchWithGeminiSearch } from './geminiSearch';

describe('researchWithGeminiSearch', () => {
  beforeEach(() => {
    generateContent.mockReset();
    process.env.GOOGLE_API_KEY = 'test-key';
  });

  it('extracts text and unique citation URLs from grounding metadata', async () => {
    generateContent.mockResolvedValue({
      text: 'Rates were cut today.',
      candidates: [{
        groundingMetadata: {
          groundingChunks: [
            { web: { uri: 'https://a.example/1' } },
            { web: { uri: 'https://b.example/2' } },
            { web: { uri: 'https://a.example/1' } },
            {},
          ],
        },
      }],
    });
    const result = await researchWithGeminiSearch('interest rates', { timeFrame: 'today' });
    expect(result.content).toBe('Rates were cut today.');
    expect(result.citations).toEqual(['https://a.example/1', 'https://b.example/2']);
  });

  it('passes the googleSearch tool', async () => {
    generateContent.mockResolvedValue({ text: 'x', candidates: [] });
    await researchWithGeminiSearch('anything', {});
    const request = generateContent.mock.calls[0][0];
    expect(request.config.tools).toEqual([{ googleSearch: {} }]);
    expect(request.model).toBe('gemini-2.5-flash');
  });
});
