import { describe, expect, it } from "vitest";
import { exceedsLiveDealLimit, isDealLive } from "../../src/shared/deals";

describe("deal rules", () => {
  it("is live only when active and today is within both inclusive dates", () => {
    const deal = { active: true, startsOn: "2026-11-20", endsOn: "2026-11-29" };
    expect(isDealLive(deal, "2026-11-20")).toBe(true);
    expect(isDealLive(deal, "2026-11-29")).toBe(true);
    expect(isDealLive(deal, "2026-11-19")).toBe(false);
    expect(isDealLive(deal, "2026-11-30")).toBe(false);
    expect(isDealLive({ ...deal, active: false }, "2026-11-22")).toBe(false);
  });

  it("detects when an overlapping date window would exceed the live deal limit", () => {
    const existing = Array.from({ length: 10 }, () => ({ startsOn: "2026-12-01", endsOn: "2026-12-05" }));
    expect(exceedsLiveDealLimit(existing, { startsOn: "2026-12-03", endsOn: "2026-12-04" })).toBe(true);
    expect(exceedsLiveDealLimit(existing.slice(0, 9), { startsOn: "2026-12-03", endsOn: "2026-12-04" })).toBe(false);
    expect(exceedsLiveDealLimit(existing, { startsOn: "2026-12-06", endsOn: "2026-12-08" })).toBe(false);
  });
});
