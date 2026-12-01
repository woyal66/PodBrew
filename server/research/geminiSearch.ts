import { GoogleGenAI } from '@google/genai';

export interface GeminiSearchResult {
  content: string;
  citations: string[];
}

/**
 * Research a query with Gemini plus Google Search grounding. Used when no
 * Perplexity key is configured, so news podcasts still get current facts.
 */
export async function researchWithGeminiSearch(
  query: string,
  opts: { timeFrame?: string },
): Promise<GeminiSearchResult> {
  const apiKey = process.env.GOOGLE_API_KEY || process.env.GOOGLE_CLOUD_API_KEY;
  if (!apiKey) throw new Error('GOOGLE_API_KEY or GOOGLE_CLOUD_API_KEY must be set for Gemini research');

  const model = process.env.RESEARCH_MODEL || 'gemini-2.5-flash';
  const timeHint = opts.timeFrame ? ` Focus on the time frame: ${opts.timeFrame}.` : '';
  const prompt =
    `Research the following for a podcast script. Use Google Search for current, factual information. ` +
    `Give specific facts, names, numbers and dates, and say when each development happened.${timeHint}\n\n${query}`;

  const response: any = await new GoogleGenAI({ apiKey }).models.generateContent({
    model,
    contents: prompt,
    config: { tools: [{ googleSearch: {} }] },
  });

  const chunks: any[] = response?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const citations = Array.from(
    new Set(chunks.map((c) => c?.web?.uri).filter((u): u is string => typeof u === 'string' && u.length > 0)),
  );
  return { content: response?.text ?? '', citations };
}
