import type { orchestrateResearch } from '../services/ResearchOrchestrator';

export interface ResearchedTopic {
  topic: string;
  citations: string[];
}

/**
 * Research a topic and append the findings to it, the way the generate route
 * always has. Never throws: on any failure the original topic is returned.
 */
export async function buildResearchedTopic(
  topic: string,
  templateCategory: string,
  opts: { timeFrame?: string; locationCity?: string | null; durationMinutes?: number },
  deps: { research?: typeof orchestrateResearch } = {},
): Promise<ResearchedTopic> {
  try {
    const research = deps.research ?? (await import('../services/ResearchOrchestrator')).orchestrateResearch;
    const context = await research(topic, templateCategory, {
      enablePerplexityResearch: true,
      enableContentIngestion: true,
      targetDurationMinutes: opts.durationMinutes,
      locationCity: opts.locationCity ?? null,
      locationEnabled: !!opts.locationCity,
      timeFrame: opts.timeFrame,
    });

    const citations: string[] = [...(context.perplexityResearch?.citations ?? [])];
    for (const content of context.ingestedContent ?? []) {
      if (content.citations) citations.push(...content.citations);
    }

    if (context.compiledContext && context.totalWordCount > 50) {
      return {
        topic: `${topic}\n\n=== COMPREHENSIVE RESEARCH CONTEXT ===\n${context.compiledContext}`,
        citations,
      };
    }
    return { topic, citations };
  } catch (error) {
    console.warn('[research] Research failed, continuing with the original topic:',
      error instanceof Error ? error.message : String(error));
    return { topic, citations: [] };
  }
}
