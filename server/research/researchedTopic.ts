import type { orchestrateResearch } from '../services/ResearchOrchestrator';

export interface ResearchedTopic {
  topic: string;
  citations: string[];
}

/**
 * Research a topic and append the findings to it, the way the generate route
 * always has. By default never throws: on any failure the original topic is
 * returned. With `required: true` (shared editions) it throws instead, so the
 * caller can retry rather than publish unresearched "news".
 */
export async function buildResearchedTopic(
  topic: string,
  templateCategory: string,
  opts: { timeFrame?: string; locationCity?: string | null; durationMinutes?: number; required?: boolean },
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
    if (opts.required) throw new Error(`Research returned too little (${context.totalWordCount ?? 0} words)`);
    return { topic, citations };
  } catch (error) {
    if (opts.required) throw error;
    console.warn('[research] Research failed, continuing with the original topic:',
      error instanceof Error ? error.message : String(error));
    return { topic, citations: [] };
  }
}
