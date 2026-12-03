import { describe, expect, it } from "vitest";
import { calculateSplit } from "../../src/shared/split-bill";

describe("split bill", () => {
  it("rounds the amount including tip and each share up to a whole rupee", () => {
    expect(calculateSplit(1001, 10, 3)).toEqual({ totalWithTip: 1102, each: 368 });
  });

  it("accepts a zero tip and one person", () => {
    expect(calculateSplit(49, 0, 1)).toEqual({ totalWithTip: 49, each: 49 });
  });

  it("rejects invalid amounts and people counts", () => {
    expect(() => calculateSplit(-1, 5, 2)).toThrow(RangeError);
    expect(() => calculateSplit(100, 5, 21)).toThrow(RangeError);
  });
});
