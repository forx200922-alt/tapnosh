import { describe, expect, it } from "vitest";
import { advanceStreak, buildWheel, checkLocation, realPrizeProbabilityPercent, shouldWarnRealPrizeProbability, voucherStatus } from "../../src/shared/daily-games";
import { dictionaries } from "../../src/shared/i18n";
import { errorKey } from "../../src/page/daily-views";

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

  it("warns only when real prize odds exceed sixty percent", () => {
    const atLimit = [{ weight: 60, isTryAgain: false }, { weight: 40, isTryAgain: true }];
    const overLimit = [{ weight: 61, isTryAgain: false }, { weight: 39, isTryAgain: true }];
    expect(realPrizeProbabilityPercent(atLimit)).toBe(60);
    expect(shouldWarnRealPrizeProbability(atLimit)).toBe(false);
    expect(shouldWarnRealPrizeProbability(overLimit)).toBe(true);
    expect(shouldWarnRealPrizeProbability([])).toBe(false);
  });

  it("maps public spin and riddle errors to clear English and Roman Urdu messages", () => {
    const codes = ["turnstile_failed", "unauthorized", "page_not_live", "server_features_disabled", "pack_required", "closed_now", "spin_limit_reached", "imprecise", "too_far", "already_answered", "voucher_used", "voucher_expired", "invalid_state", "not_found", "location_denied", "rate_limited", "invalid_request", "server_error", "try_again_required", "prize_has_vouchers", "prize_limit_reached"];
    for (const code of codes) {
      const key = errorKey(code);
      expect(dictionaries.en[key as keyof typeof dictionaries.en], `${code} English`).not.toBeUndefined();
      expect(dictionaries.ur[key as keyof typeof dictionaries.ur], `${code} Roman Urdu`).not.toBeUndefined();
      expect(dictionaries.en[key as keyof typeof dictionaries.en]).not.toBe(key);
      expect(dictionaries.ur[key as keyof typeof dictionaries.ur]).not.toBe(key);
    }
  });
});
