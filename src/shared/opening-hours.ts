export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];
export type DayHours = { closed: boolean; open: string; close: string };
export type OpeningHours = Record<Weekday, DayHours>;

const BUSINESS_TIME_ZONE = "Asia/Karachi";
export type OpeningStatus =
  | { open: true; closesAt: string }
  | { open: false; opensAt: string; opensInDays: number };

/** Computes the current opening status using the restaurant's business timezone. */
export function openingStatus(hours: OpeningHours, now: Date): OpeningStatus {
  if (Number.isNaN(now.getTime())) throw new RangeError("now must be a valid date");
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIME_ZONE,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const weekdayName = parts.find((part) => part.type === "weekday")?.value.toLowerCase();
  const weekdayIndex = WEEKDAYS.indexOf(weekdayName as Weekday);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  if (weekdayIndex < 0 || !Number.isInteger(hour) || !Number.isInteger(minute)) throw new RangeError("Could not read business time");
  const currentMinutes = hour * 60 + minute;

  const today = hours[WEEKDAYS[weekdayIndex]!];
  if (isValidHours(today)) {
    const openAt = minutes(today.open);
    const closeAt = minutes(today.close);
    if (openAt > closeAt && currentMinutes >= openAt) return { open: true, closesAt: formatClock(today.close) };
    if (openAt < closeAt && currentMinutes >= openAt && currentMinutes < closeAt) {
      return { open: true, closesAt: formatClock(today.close) };
    }
  }

  const yesterday = hours[WEEKDAYS[(weekdayIndex + 6) % 7]!];
  if (isValidHours(yesterday) && !yesterday.closed && minutes(yesterday.open) > minutes(yesterday.close) && currentMinutes < minutes(yesterday.close)) {
    return { open: true, closesAt: formatClock(yesterday.close) };
  }

  for (let offset = 0; offset < 7; offset += 1) {
    const nextDay = hours[WEEKDAYS[(weekdayIndex + offset) % 7]!];
    if (!isValidHours(nextDay) || nextDay.closed) continue;
    const openAt = minutes(nextDay.open);
    if (offset === 0 && openAt <= currentMinutes) continue;
    return { open: false, opensAt: formatClock(nextDay.open), opensInDays: offset };
  }
  return { open: false, opensAt: "", opensInDays: 7 };
}

export function isValidHours(value: DayHours): boolean {
  return typeof value.closed === "boolean" && isClock(value.open) && isClock(value.close);
}

export function formatClock(value: string): string {
  if (!isClock(value)) throw new RangeError("time must use HH:MM");
  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);
  const period = hour < 12 ? "AM" : "PM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minuteText} ${period}`;
}

function isClock(value: string): boolean {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/u.test(value)) return false;
  return true;
}

function minutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return hour! * 60 + minute!;
}
