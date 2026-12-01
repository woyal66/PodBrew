import { describe, it, expect } from 'vitest';
import { editionDateFor, isEditionDue } from './schedule';

const TZ = 'Australia/Sydney'; // UTC+11 in December

describe('edition schedule', () => {
  it('is not due before EDITIONS_TIME', () => {
    // 04:59 Sydney on 2 Dec = 17:59 UTC on 1 Dec
    expect(isEditionDue(new Date('2026-12-01T17:59:00Z'), TZ, '05:00')).toBe(false);
  });

  it('is due at and after EDITIONS_TIME on the local date', () => {
    expect(isEditionDue(new Date('2026-12-01T18:00:00Z'), TZ, '05:00')).toBe(true);
    expect(isEditionDue(new Date('2026-12-02T10:00:00Z'), TZ, '05:00')).toBe(true); // 21:00 local
  });

  it('uses the local date in the configured timezone across midnight UTC', () => {
    expect(editionDateFor(new Date('2026-12-01T13:30:00Z'), TZ)).toBe('2026-12-02');
    expect(editionDateFor(new Date('2026-12-01T13:30:00Z'), 'UTC')).toBe('2026-12-01');
  });

  it('skips retry within 30 minutes after a failure', () => {
    const now = new Date('2026-12-01T19:00:00Z');
    expect(isEditionDue(now, TZ, '05:00', new Date('2026-12-01T18:40:00Z'))).toBe(false);
    expect(isEditionDue(now, TZ, '05:00', new Date('2026-12-01T18:30:00Z'))).toBe(true);
  });
});
