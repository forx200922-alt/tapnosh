import { describe, expect, it } from "vitest";
import { createUlid } from "../../src/shared/ids";

describe("ULID generation", () => {
  it("produces a 26-character Crockford Base32 identifier", () => {
    const id = createUlid(1_800_000_000_000);

    expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/u);
    expect(id.slice(0, 10)).toBe("01MCC5RM00");
  });

  it("rejects timestamps outside the ULID range", () => {
    expect(() => createUlid(-1)).toThrow();
    expect(() => createUlid(Number.MAX_SAFE_INTEGER)).toThrow();
  });
});
