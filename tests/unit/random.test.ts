import { afterEach, describe, expect, it, vi } from "vitest";
import { weightedPick } from "../../src/shared/random";

describe("weightedPick", () => {
  afterEach(() => vi.restoreAllMocks());

  it("chooses an item using cryptographic randomness", () => {
    const items = [{ id: "first", weight: 1 }, { id: "second", weight: 2 }] as const;
    const getRandomValues = vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
      const words = array as Uint32Array;
      words[0] = 0;
      words[1] = 1;
      return array;
    });

    expect(weightedPick(items).id).toBe("second");
    expect(getRandomValues).toHaveBeenCalledOnce();
  });

  it("rejects empty input and invalid weights", () => {
    expect(() => weightedPick([])).toThrow(RangeError);
    expect(() => weightedPick([{ weight: 0 }])).toThrow(RangeError);
    expect(() => weightedPick([{ weight: 1.5 }])).toThrow(RangeError);
  });

  it("rejects totals outside the safe integer range", () => {
    expect(() => weightedPick([{ weight: Number.MAX_SAFE_INTEGER }, { weight: 1 }])).toThrow(RangeError);
  });
});
