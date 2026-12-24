import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const games = ["2048", "asteroids", "astray-3d", "parity", "prism", "sudoku", "zop"] as const;

describe("locally bundled games", () => {
  for (const game of games) {
    it(`${game} has a licence and no outside page assets or links`, () => {
      const html = readFileSync(new URL(`../../src/page/public/games/${game}/index.html`, import.meta.url), "utf8");
      const licence = readFileSync(new URL(`../../licenses/${game}.txt`, import.meta.url), "utf8");
      expect(licence.length).toBeGreaterThan(100);
      expect(html).not.toMatch(/<(?:script|link|a)\b[^>]*(?:src|href)\s*=\s*["'](?:https?:)?\/\//iu);
      expect(html).not.toMatch(/GoogleAnalyticsObject|adsbygoogle|Clay\(/iu);
    });
  }

  it("Prism has no ad or share SDK calls", () => {
    const gameCode = readFileSync(new URL("../../src/page/public/games/prism/js/main.js", import.meta.url), "utf8");
    expect(gameCode).not.toMatch(/Clay\(|challengeFriend|ui\.ads\./u);
  });
});
