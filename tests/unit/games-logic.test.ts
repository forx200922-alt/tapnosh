import { describe, expect, it } from "vitest";
import promptData from "../../content/seed/truth-dare.json";
import { afterEach, vi } from "vitest";
import { blockFits, blockLineScore, blockProgress, isSolvablePuzzle, loseLife, memoryPairMatch, nextTruthDare, premiumGames, rotateBlock, scheduleMismatchFlip, shufflePuzzle, shufflePuzzleForSize, snakeCollides, snakeSpeed, tryRotateBlock, waveEnemyCount } from "../../src/page/games/logic";
import { stepTileMerge } from "../../src/page/games/tile-merge";
import { evaluateWordGuess } from "../../src/page/games/word-guess";

describe("Phase 4 game rules", () => {
  afterEach(() => vi.useRealTimers());
  it("ships at least 150 unique bilingual Truth and Dare cards", () => {
    expect(promptData.length).toBeGreaterThanOrEqual(150);
    for (const field of ["text_en", "text_ru"] as const) {
      const normalized = promptData.map((prompt) => prompt[field].trim().toLocaleLowerCase("en"));
      expect(new Set(normalized).size).toBe(promptData.length);
    }
  });
  it("shuffles only to solvable sliding puzzle boards", () => {
    for (let seed = 1; seed < 300; seed += 1) {
      let state = seed;
      const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
      expect(isSolvablePuzzle(shufflePuzzle(random))).toBe(true);
    }
  });
  it("shuffles solvable 4x4 boards and rejects parity-breaking swaps", () => {
    for (let seed = 1; seed < 60; seed += 1) {
      let state = seed;
      const random = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
      expect(isSolvablePuzzle(shufflePuzzleForSize(4, random), 4)).toBe(true);
    }
    expect(isSolvablePuzzle([2, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, null], 4)).toBe(false);
  });
  it("scores Block Drop clears and progresses level and speed", () => {
    expect([1, 2, 3, 4].map((lines) => blockLineScore(lines, 2))).toEqual([200, 600, 1000, 1600]);
    expect(blockProgress(9)).toEqual({ level: 1, speedMs: 700 });
    expect(blockProgress(10)).toEqual({ level: 2, speedMs: 645 });
    expect(blockProgress(120).speedMs).toBe(90);
  });
  it("rotates at edges only when there is no collision", () => {
    const board = Array.from({ length: 20 }, () => Array<number | null>(10).fill(null));
    const vertical = [[0, 0], [0, 1], [0, 2], [0, 3]] as const;
    const horizontal = rotateBlock(vertical);
    expect(blockFits(board, horizontal, 0, 0)).toBe(true);
    expect(blockFits(board, horizontal, -1, 0)).toBe(false);
    expect(tryRotateBlock(board, vertical, 8, 0)?.x).toBe(6);
    board[0]!.fill(1);
    expect(tryRotateBlock(board, vertical, 0, 0)).toBeNull();
  });
  it("does not repeat truth and dare prompts before exhausting the deck", () => {
    const deck = ["a", "b", "c"];
    let used: number[] = [];
    const seen = new Set<number>();
    for (let turn = 0; turn < 3; turn += 1) { const next = nextTruthDare(deck, used, () => 0); expect(seen.has(next.index)).toBe(false); seen.add(next.index); used = next.used; }
    expect(seen.size).toBe(3);
  });
  it("ships 160 bilingual truth and dare cards across all four categories", () => {
    expect(promptData).toHaveLength(160);
    expect(promptData.every((prompt) => prompt.id.length > 0 && prompt.text_en.length > 0 && prompt.text_ru.length > 0 && ["fun", "friends", "family", "spicy"].includes(prompt.category))).toBe(true);
    for (const category of ["fun", "friends", "family", "spicy"]) {
      expect(promptData.filter((prompt) => prompt.category === category)).toHaveLength(40);
      expect(promptData.filter((prompt) => prompt.category === category && prompt.type === "truth")).toHaveLength(20);
      expect(promptData.filter((prompt) => prompt.category === category && prompt.type === "dare")).toHaveLength(20);
    }
  });
  it("matches only identical memory card pairs", () => {
    expect(memoryPairMatch(2, 2)).toBe(true); expect(memoryPairMatch(2, 3)).toBe(false); expect(memoryPairMatch(null, null)).toBe(false);
  });
  it("flips mismatched memory cards back after 800 ms", () => {
    vi.useFakeTimers();
    const update = vi.fn(); const cards = [true, false];
    scheduleMismatchFlip(cards, update);
    vi.advanceTimersByTime(799); expect(update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(update).toHaveBeenCalledWith([false, false]);
    vi.useRealTimers();
  });
  it("uses the required game wave and snake speed progressions", () => {
    expect(waveEnemyCount(1)).toBe(7); expect(waveEnemyCount(5)).toBe(15);
    expect([0, 5, 10, 50].map(snakeSpeed)).toEqual([8, 9, 10, 16]);
  });
  it("ends Snake on wall or self collision and loses at three Sky Shooter lives", () => {
    const body = [{ x: 4, y: 4 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
    expect(snakeCollides({ x: -1, y: 4 }, body)).toBe(true);
    expect(snakeCollides({ x: 4, y: 5 }, body)).toBe(true);
    expect(snakeCollides({ x: 5, y: 4 }, body)).toBe(false);
    expect(loseLife(3)).toEqual({ lives: 2, gameOver: false });
    expect(loseLife(1)).toEqual({ lives: 0, gameOver: true });
  });
  it("validates Premium game selection", () => {
    expect(premiumGames(["sky-shooter", "block-drop"])).toEqual(["sky-shooter", "block-drop"]);
    expect(premiumGames(["stack-3d", "sudoku"])).toEqual(["stack-3d", "sudoku"]);
    expect(premiumGames(["snake"])).toEqual(["snake", "truth-dare"]);
    expect(premiumGames(["snake", "snake"])).toEqual(["snake", "truth-dare"]);
  });
  it("merges matching tiles and scores correctly in Tile Merge", () => {
    const grid = [
      [2, 2, 4, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    const res = stepTileMerge(grid, "left");
    expect(res.moved).toBe(true);
    expect(res.gained).toBe(4);
    expect(res.grid[0]).toEqual([4, 4, 0, 0]);
  });
  it("evaluates 5-letter Word Dash guesses with exact, present, and absent states", () => {
    expect(evaluateWordGuess("SPICE", "SPICE")).toEqual(["exact", "exact", "exact", "exact", "exact"]);
    expect(evaluateWordGuess("PEACH", "SPICE")).toEqual(["present", "present", "absent", "exact", "absent"]);
  });
});
