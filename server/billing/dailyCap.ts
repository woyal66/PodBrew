import { SUBSCRIPTION_PLANS } from '@shared/schema';

export type DailyCapResult = { allowed: true } | { allowed: false; message: string };

/** Plans with personalMinutesPerDay (Plus) cap generated minutes per local day. */
export function dailyCapMinutes(plan: string): number | undefined {
  return (SUBSCRIPTION_PLANS as Record<string, { personalMinutesPerDay?: number }>)[plan]?.personalMinutesPerDay;
}

export function checkDailyCap(plan: string, minutesToday: number, requestedMinutes: number): DailyCapResult {
  const cap = dailyCapMinutes(plan);
  if (cap === undefined) return { allowed: true };
  if (minutesToday + requestedMinutes <= cap) return { allowed: true };
  return { allowed: false, message: `You've reached today's limit of ${cap} minutes. It resets at midnight.` };
}

/** Midnight at the start of `now`'s local day in the given IANA time zone, as a UTC Date. */
export function startOfLocalDay(now: Date, timezone: string): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  // Offset of the zone at `now`: local wall time read as UTC minus the real instant.
  const localAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  const offsetMs = localAsUtc - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day')) - offsetMs);
}

/** Look up the user's plan and today's minutes (local midnight in EDITIONS_TIMEZONE) and apply the cap. */
export async function checkUserDailyCap(
  userId: string,
  requestedMinutes: number,
  deps: {
    getUser: (id: string) => Promise<{ subscriptionPlan: string | null } | undefined>;
    getMinutesGeneratedSince: (userId: string, since: Date) => Promise<number>;
  },
  now: Date = new Date(),
  timezone: string = process.env.EDITIONS_TIMEZONE || 'Australia/Sydney',
): Promise<DailyCapResult> {
  const plan = (await deps.getUser(userId))?.subscriptionPlan || 'free';
  if (dailyCapMinutes(plan) === undefined) return { allowed: true };
  const minutesToday = await deps.getMinutesGeneratedSince(userId, startOfLocalDay(now, timezone));
  return checkDailyCap(plan, minutesToday, requestedMinutes);
}

// In-flight generations per user, counted against the cap until released (or
// they expire, for background jobs that never report back).
const RESERVATION_TTL_MS = 60 * 60_000;
const reservations = new Map<string, Map<number, { minutes: number; expiresAt: number }>>();
let nextReservationId = 1;

export function resetReservations(): void {
  reservations.clear();
}

function reservedMinutes(userId: string, now: number): number {
  const mine = reservations.get(userId);
  if (!mine) return 0;
  let total = 0;
  mine.forEach((r, id) => {
    if (r.expiresAt <= now) mine.delete(id);
    else total += r.minutes;
  });
  return total;
}

export type DailyReservation = { allowed: true; release: () => void } | { allowed: false; message: string };

/**
 * Apply the daily cap, counting saved podcasts plus generations still in flight,
 * and hold the requested minutes until release() is called. Call release() when
 * the generation finishes or fails (its podcast is then counted from the database).
 */
export async function reserveDailyMinutes(
  userId: string,
  requestedMinutes: number,
  deps: Parameters<typeof checkUserDailyCap>[2],
  now: Date = new Date(),
  timezone: string = process.env.EDITIONS_TIMEZONE || 'Australia/Sydney',
): Promise<DailyReservation> {
  const plan = (await deps.getUser(userId))?.subscriptionPlan || 'free';
  if (dailyCapMinutes(plan) === undefined) return { allowed: true, release: () => {} };
  const saved = await deps.getMinutesGeneratedSince(userId, startOfLocalDay(now, timezone));
  const result = checkDailyCap(plan, saved + reservedMinutes(userId, now.getTime()), requestedMinutes);
  if (!result.allowed) return result;
  const id = nextReservationId++;
  if (!reservations.has(userId)) reservations.set(userId, new Map());
  reservations.get(userId)!.set(id, { minutes: requestedMinutes, expiresAt: now.getTime() + RESERVATION_TTL_MS });
  return { allowed: true, release: () => { reservations.get(userId)?.delete(id); } };
}
