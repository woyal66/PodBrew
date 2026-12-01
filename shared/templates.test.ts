import { describe, it, expect } from 'vitest';
import { ENABLED_TEMPLATES, isTemplateEnabled, TEMPLATE_CATEGORIES } from './schema';

describe('enabled templates', () => {
  it('enables only news and teachme', () => {
    expect([...ENABLED_TEMPLATES]).toEqual(['news', 'teachme']);
    expect(isTemplateEnabled('news')).toBe(true);
    expect(isTemplateEnabled('teachme')).toBe(true);
    expect(isTemplateEnabled('sports')).toBe(false);
  });

  it('rejects medical', () => {
    expect(isTemplateEnabled('medical')).toBe(false);
  });

  it('keeps old categories so existing podcasts still render', () => {
    expect(TEMPLATE_CATEGORIES).toHaveProperty('sports');
  });
});
