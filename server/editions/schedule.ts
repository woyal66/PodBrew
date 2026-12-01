const RETRY_AFTER_FAILURE_MS = 30 * 60_000;

function localParts(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

/** The edition date (YYYY-MM-DD) for `now` in the given IANA time zone. */
export function editionDateFor(now: Date, timezone: string): string {
  return localParts(now, timezone).date;
}

/** Due from `time` (HH:MM, local) onwards each day, but not within 30 minutes of a failure. */
export function isEditionDue(now: Date, timezone: string, time: string, lastFailureAt?: Date): boolean {
  if (lastFailureAt && now.getTime() - lastFailureAt.getTime() < RETRY_AFTER_FAILURE_MS) return false;
  const [h, m] = time.split(':').map(Number);
  return localParts(now, timezone).minutes >= (h || 0) * 60 + (m || 0);
}
