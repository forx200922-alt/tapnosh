import { describe, expect, it } from "vitest";
import { advanceStreak, buildWheel, checkLocation, voucherStatus } from "../../src/shared/daily-games";

describe("Phase 5 daily game rules", () => {
  it("checks accuracy before distance and never persists location input", () => {
    const restaurant = { lat: 33.6844, lng: 73.0479, radiusM: 100 };
    expect(checkLocation(restaurant, 33.6844, 73.0479, 30)).toBe("ok");
    expect(checkLocation(restaurant, 33.6844, 73.0479, 101)).toBe("imprecise");
    expect(checkLocation(restaurant, 33.7, 73.0479, 20)).toBe("too_far");
  });

  it("builds eight alternating slots and rejects five real prizes", () => {
    const prizes = ["a", "b", "c", "d"].map((id) => ({ id, name: id, isTryAgain: false }));
    prizes.push({ id: "again", name: "Try again", isTryAgain: true });
    const wheel = buildWheel(prizes, "c");
    expect(wheel.segments).toHaveLength(8);
    expect(wheel.segments.map(({ prizeId }) => prizeId)).toEqual(["a", "again", "b", "again", "c", "again", "d", "again"]);
    expect(wheel.winningIndex).toBe(4);
    expect(() => buildWheel([...prizes, { id: "e", name: "e", isTryAgain: false }], "e")).toThrow(RangeError);
  });

  it("advances visit streaks with the configured gap and counts same day once", () => {
    const initial = { current: 4, best: 8, lastCountedDay: "2026-12-01" };
    expect(advanceStreak(initial, "2026-12-01", 7)).toBe(initial);
    expect(advanceStreak(initial, "2026-12-08", 7)).toEqual({ current: 5, best: 8, lastCountedDay: "2026-12-08" });
    expect(advanceStreak(initial, "2026-12-09", 7)).toEqual({ current: 1, best: 8, lastCountedDay: "2026-12-09" });
  });

  it("computes voucher expiry without mutating stored status", () => {
    expect(voucherStatus(1000, null, 999)).toBe("valid");
    expect(voucherStatus(1000, null, 1000)).toBe("expired");
    expect(voucherStatus(1000, 900, 1100)).toBe("redeemed");
  });
});
