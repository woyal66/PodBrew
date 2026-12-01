import { describe, it, expect, vi } from 'vitest';
import { buildResearchedTopic } from './researchedTopic';

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

function fakeResearch(compiledContext: string, citations: string[] = []) {
  return vi.fn().mockResolvedValue({
    compiledContext,
    totalWordCount: compiledContext.split(/\s+/).filter(Boolean).length,
    perplexityResearch: { content: compiledContext, citations, query: 'q' },
    ingestedContent: [],
  });
}

describe('buildResearchedTopic', () => {
  it('appends research context when research returns more than 50 words', async () => {
    const research = fakeResearch(words(60), ['https://x.example']);
    const result = await buildResearchedTopic('AI news', 'news', {}, { research: research as any });
    expect(result.topic).toBe(`AI news\n\n=== COMPREHENSIVE RESEARCH CONTEXT ===\n${words(60)}`);
    expect(result.citations).toEqual(['https://x.example']);
  });

  it('returns the original topic when research throws', async () => {
    const research = vi.fn().mockRejectedValue(new Error('down'));
    const result = await buildResearchedTopic('AI news', 'news', {}, { research: research as any });
    expect(result).toEqual({ topic: 'AI news', citations: [] });
  });

  it('returns the original topic when research returns 50 words or fewer', async () => {
    const research = fakeResearch(words(50));
    const result = await buildResearchedTopic('AI news', 'news', {}, { research: research as any });
    expect(result.topic).toBe('AI news');
  });
});

describe('buildResearchedTopic with required research', () => {
  it('throws when research is required and comes back with 50 words or fewer', async () => {
    const research = fakeResearch(words(10));
    await expect(buildResearchedTopic('World news', 'news', { required: true }, { research: research as any }))
      .rejects.toThrow('Research returned too little');
  });

  it('throws when research is required and fails', async () => {
    const research = vi.fn().mockRejectedValue(new Error('down'));
    await expect(buildResearchedTopic('World news', 'news', { required: true }, { research: research as any }))
      .rejects.toThrow('down');
  });

  it('passes the time frame through to research', async () => {
    const research = fakeResearch(words(60));
    await buildResearchedTopic('World news', 'news', { required: true, timeFrame: 'today' }, { research: research as any });
    expect(research.mock.calls[0][2].timeFrame).toBe('today');
  });
});
