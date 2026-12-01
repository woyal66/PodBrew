export type EditionCategory = 'world' | 'business' | 'technology' | 'science' | 'sport';

const label = (l: string) => ({ label: l, researchTopic: `Today's most important ${l} news` });

export const EDITION_CATEGORIES: Record<EditionCategory, { label: string; researchTopic: string }> = {
  world: label('World'),
  business: label('Business'),
  technology: label('Technology'),
  science: label('Science'),
  sport: label('Sport'),
};

export const EDITION_CATEGORY_IDS = Object.keys(EDITION_CATEGORIES) as EditionCategory[];

export function isEditionCategory(value: unknown): value is EditionCategory {
  return typeof value === 'string' && value in EDITION_CATEGORIES;
}

export const EDITION_DURATION_MINUTES = 5;

export function editionsConfig(): { timezone: string; time: string } {
  return {
    timezone: process.env.EDITIONS_TIMEZONE || 'Australia/Sydney',
    time: process.env.EDITIONS_TIME || '05:00',
  };
}
