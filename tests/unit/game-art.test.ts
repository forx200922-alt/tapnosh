import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADULT_GAME_KEYS, KIDS_GAME_KEYS } from "../../src/shared/constants";

describe("game artwork", () => {
  it.each([...ADULT_GAME_KEYS, ...KIDS_GAME_KEYS])("provides an SVG for %s", (key) => {
    const path = `src/page/public/game-art/${key}.svg`;
    expect(existsSync(path)).toBe(true);
    expect(readFileSync(path, "utf8")).toContain("<svg");
  });
});
