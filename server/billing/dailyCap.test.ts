import { describe, it, expect, vi } from 'vitest';
import { checkDailyCap, startOfLocalDay } from './dailyCap';
import { SUBSCRIPTION_PLANS, NEW_SIGNUP_PLANS } from '@shared/schema';

describe('checkDailyCap', () => {
  it('allows when under the cap', () => {
    expect(checkDailyCap('plus', 5, 10)).toEqual({ allowed: true });
    expect(checkDailyCap('plus', 10, 10)).toEqual({ allowed: true });
  });

  it("refuses when today's minutes plus the request exceed the cap", () => {
    expect(checkDailyCap('plus', 15, 10)).toEqual({
      allowed: false,
      message: "You've reached today's limit of 20 minutes. It resets at midnight.",
    });
  });

  it('always allows legacy plans', () => {
    for (const plan of ['free', 'starter', 'creator', 'studio', 'pro', 'professional', 'unknown']) {
      expect(checkDailyCap(plan, 500, 60)).toEqual({ allowed: true });
    }
  });

  it('defines Plus at $4.99 with 20 minutes a day, offered with Free to new sign-ups', () => {
    expect(SUBSCRIPTION_PLANS.plus).toMatchObject({ name: 'Plus', price: 4.99, personalMinutesPerDay: 20 });
    expect([...NEW_SIGNUP_PLANS]).toEqual(['free', 'plus']);
  });

  it('finds local midnight in the configured time zone', () => {
    // 2026-12-02 06:00 in Sydney (UTC+11) → midnight is 2026-12-01T13:00Z
    expect(startOfLocalDay(new Date('2026-12-01T19:00:00Z'), 'Australia/Sydney').toISOString()).toBe('2026-12-01T13:00:00.000Z');
  });
});

import { checkUserDailyCap } from './dailyCap';
describe('checkUserDailyCap', () => {
  it('sums minutes since local midnight for Plus users and refuses over the cap', async () => {
    const getMinutesGeneratedSince = vi.fn(async () => 15);
    const deps = { getUser: async () => ({ subscriptionPlan: 'plus' }) as any, getMinutesGeneratedSince };
    const result = await checkUserDailyCap('u1', 10, deps, new Date('2026-12-01T19:00:00Z'), 'Australia/Sydney');
    expect(result.allowed).toBe(false);
    expect(getMinutesGeneratedSince).toHaveBeenCalledWith('u1', new Date('2026-12-01T13:00:00Z'));
  });

  it('skips the lookup for uncapped plans', async () => {
    const getMinutesGeneratedSince = vi.fn(async () => 999);
    const deps = { getUser: async () => ({ subscriptionPlan: 'studio' }) as any, getMinutesGeneratedSince };
    expect(await checkUserDailyCap('u1', 10, deps)).toEqual({ allowed: true });
    expect(getMinutesGeneratedSince).not.toHaveBeenCalled();
  });
});

import { reserveDailyMinutes, resetReservations } from './dailyCap';
describe('reserveDailyMinutes', () => {
  const deps = { getUser: async () => ({ subscriptionPlan: 'plus' }) as any, getMinutesGeneratedSince: async () => 0 };

  it('counts in-flight generations so concurrent requests cannot exceed the cap', async () => {
    resetReservations();
    const first = await reserveDailyMinutes('u1', 15, deps);
    const second = await reserveDailyMinutes('u1', 15, deps);
    expect(first.allowed).toBe(true);
    expect(second).toEqual({ allowed: false, message: "You've reached today's limit of 20 minutes. It resets at midnight." });
  });

  it('frees the minutes when the generation is released', async () => {
    resetReservations();
    const first = await reserveDailyMinutes('u1', 15, deps);
    if (first.allowed) first.release();
    expect((await reserveDailyMinutes('u1', 15, deps)).allowed).toBe(true);
  });

  it('does not reserve for uncapped plans', async () => {
    resetReservations();
    const legacy = { ...deps, getUser: async () => ({ subscriptionPlan: 'studio' }) as any };
    await reserveDailyMinutes('u2', 500, legacy);
    expect((await reserveDailyMinutes('u2', 500, legacy)).allowed).toBe(true);
  });
});
