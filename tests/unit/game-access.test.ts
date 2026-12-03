import { describe, expect, it } from "vitest";
import { publicGames, GamesEnabledSchema, premiumGames } from "../../src/shared/game-access";
describe("game pack access", () => {
  it("requires exactly two different adult games for Premium", () => {
    expect(GamesEnabledSchema.safeParse(["snake", "sky-shooter"]).success).toBe(true);
    expect(GamesEnabledSchema.safeParse(["snake"]).success).toBe(false);
    expect(GamesEnabledSchema.safeParse(["snake", "snake"]).success).toBe(false);
    expect(GamesEnabledSchema.safeParse(["snake", "block-drop", "truth-dare"]).success).toBe(false);
    expect(premiumGames(null)).toEqual(["snake", "truth-dare"]);
  });
  it("returns Premium choice and Kids' Corner, all games for Advanced, and none when blocked", () => {
    expect(publicGames({ basic: false, premium: true, advanced: false }, ["sky-shooter", "block-drop"], true, true)).toEqual(["sky-shooter", "block-drop", "colouring", "memory-match", "sliding-puzzle", "doodle-pad"]);
    expect(publicGames({ basic: false, premium: true, advanced: true }, [], true, true)).toEqual(["snake", "sky-shooter", "block-drop", "truth-dare", "colouring", "memory-match", "sliding-puzzle", "doodle-pad"]);
    expect(publicGames({ basic: false, premium: false, advanced: false }, [], true)).toEqual([]);
    expect(publicGames({ basic: false, premium: true, advanced: false }, ["snake", "truth-dare"], false)).toEqual([]);
    expect(publicGames({ basic: false, premium: true, advanced: false }, ["snake", "truth-dare"], false, true)).toEqual(["colouring", "memory-match", "sliding-puzzle", "doodle-pad"]);
  });
});
