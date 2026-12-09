const DAY_MS = 86_400_000;

function toDayNumber(date: Date): number {
  return Math.floor(date.getTime() / DAY_MS);
}

function isWeekday(dayNumber: number): boolean {
  const weekday = new Date(dayNumber * DAY_MS).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

export function collectWorkingDays(
  rangeStart: Date,
  rangeEnd: Date,
  windowStart: Date,
  windowEnd: Date,
): Set<number> {
  const first = Math.max(toDayNumber(rangeStart), toDayNumber(windowStart));
  const last = Math.min(toDayNumber(rangeEnd), toDayNumber(windowEnd));
  const days = new Set<number>();

  for (let day = first; day <= last; day += 1) {
    if (isWeekday(day)) {
      days.add(day);
    }
  }

  return days;
}
