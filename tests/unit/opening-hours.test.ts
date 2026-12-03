import { describe, expect, it } from "vitest";
import { openingStatus, type OpeningHours, type Weekday, WEEKDAYS } from "../../src/shared/opening-hours";

function hoursFor(day: Weekday, open: string, close: string): OpeningHours {
  return Object.fromEntries(WEEKDAYS.map((weekday) => [weekday, weekday === day ? { closed: false, open, close } : { closed: true, open: "09:00", close: "17:00" }])) as OpeningHours;
}

describe("openingStatus", () => {
  it("shows open with the same-day closing time", () => {
    expect(openingStatus(hoursFor("sunday", "12:00", "23:00"), new Date("2026-11-29T17:00:00Z"))).toEqual({ open: true, closesAt: "11:00 PM" });
  });

  it("keeps an overnight opening through midnight", () => {
    const hours = hoursFor("sunday", "20:00", "02:00");
    hours.monday = { closed: true, open: "09:00", close: "17:00" };
    expect(openingStatus(hours, new Date("2026-11-29T20:00:00Z"))).toEqual({ open: true, closesAt: "2:00 AM" });
  });

  it("returns the next opening when currently closed", () => {
    expect(openingStatus(hoursFor("sunday", "12:00", "23:00"), new Date("2026-11-29T05:00:00Z"))).toEqual({ open: false, opensAt: "12:00 PM", opensInDays: 0 });
  });
});
