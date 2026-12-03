const BUSINESS_TIME_ZONE = "Asia/Karachi";
const DAY_KEY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const DAY_NUMBER_EPOCH = Date.UTC(2026, 0, 1);
const MILLISECONDS_PER_DAY = 86_400_000;

/** Returns the business date in Asia/Karachi as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("date must be valid");
  }

  const parts = DAY_KEY_FORMATTER.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes): string => {
    const value = parts.find((entry) => entry.type === type)?.value;
    if (value === undefined) {
      throw new Error(`Missing ${type} date part`);
    }
    return value;
  };

  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Returns the whole-day offset from 2026-01-01 for a YYYY-MM-DD key. */
export function dayNumber(key: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    throw new RangeError("day key must use YYYY-MM-DD");
  }

  const timestamp = Date.parse(`${key}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== key) {
    throw new RangeError("day key must be a real calendar date");
  }

  return (timestamp - DAY_NUMBER_EPOCH) / MILLISECONDS_PER_DAY;
}

/** Adds whole business-date days to a validated YYYY-MM-DD key. */
export function addDaysToDayKey(key: string, days: number): string {
  if (!Number.isInteger(days)) {
    throw new RangeError("days must be an integer");
  }

  const timestamp = DAY_NUMBER_EPOCH + (dayNumber(key) + days) * MILLISECONDS_PER_DAY;
  return new Date(timestamp).toISOString().slice(0, 10);
}

/** Adds calendar months with JavaScript-style overflow (Jan 31 + 1 month = Mar 3). */
export function addCalendarMonthsWithOverflow(key: string, months: number): string {
  if (!Number.isInteger(months)) {
    throw new RangeError("months must be an integer");
  }

  dayNumber(key);
  const [yearText, monthText, dayText] = key.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  return new Date(Date.UTC(year, month - 1 + months, day)).toISOString().slice(0, 10);
}
