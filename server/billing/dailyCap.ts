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
