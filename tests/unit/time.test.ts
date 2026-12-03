import { describe, expect, it } from "vitest";
import { dayKey, dayNumber } from "../../src/shared/time";

describe("dayKey", () => {
  it("uses the Asia/Karachi business day across UTC midnight", () => {
    expect(dayKey(new Date("2026-01-01T18:59:59.000Z"))).toBe("2026-01-01");
    expect(dayKey(new Date("2026-01-01T19:00:00.000Z"))).toBe("2026-01-02");
  });

  it("rejects an invalid date", () => {
    expect(() => dayKey(new Date(Number.NaN))).toThrow(RangeError);
  });
});

describe("dayNumber", () => {
  it("returns a zero-based offset from 2026-01-01", () => {
    expect(dayNumber("2026-01-01")).toBe(0);
    expect(dayNumber("2026-01-02")).toBe(1);
    expect(dayNumber("2025-12-31")).toBe(-1);
  });

  it("rejects malformed and impossible day keys", () => {
    expect(() => dayNumber("2026-1-01")).toThrow(RangeError);
    expect(() => dayNumber("2026-02-30")).toThrow(RangeError);
  });
});
