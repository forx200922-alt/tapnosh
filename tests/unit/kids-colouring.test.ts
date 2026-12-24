import { describe, expect, it, vi } from "vitest";
import { applyFill, challengeMet, dailyPictureId, emptyFillState, numberMatches, redoFill, rewardStars, undoFill } from "../../src/page/games/kids-colouring/logic";
import { readFills, readGallery, readState, removeFills, saveFills, saveState } from "../../src/page/games/kids-colouring/storage";
import { mixedColour, svgFill } from "../../src/page/games/kids-colouring/fills";
import { moveSticker, placeSticker, readStickers, removeStickers, saveStickers, transformSticker } from "../../src/page/games/kids-colouring/stickers";

describe("Kids' colouring rules", () => {
  it("undoes and redoes replacements without losing the earlier colour", () => {
    const first = applyFill(emptyFillState(), "r1", "#D94A4A");
    const second = applyFill(first, "r1", "#478FBF");
    expect(second.fills.r1).toBe("#478FBF");
    expect(undoFill(second).fills.r1).toBe("#D94A4A");
    expect(redoFill(undoFill(second)).fills.r1).toBe("#478FBF");
    expect(undoFill(first).fills.r1).toBeUndefined();
  });
  it("checks numbered fills and awards stars for completion and variety", () => {
    expect(numberMatches(3, 3)).toBe(true);
    expect(numberMatches(3, 2)).toBe(false);
    expect(rewardStars({ r1: "#111111" }, 2)).toBe(0);
    expect(rewardStars({ r1: "#111111", r2: "#222222", r3: "#333333" }, 3)).toBe(2);
    expect(challengeMet({ r1: "#D94A4A", r2: "#F7C947" }, 2)).toBe(true);
    expect(challengeMet({ r1: "#478FBF", r2: "#F7C947" }, 2)).toBe(false);
  });
  it("changes daily picture at midnight in Karachi", () => {
    const ids = ["a", "b", "c"];
    expect(dailyPictureId(ids, new Date("2026-12-31T18:59:59Z"))).not.toBe(dailyPictureId(ids, new Date("2026-12-31T19:00:00Z")));
  });
  it("maps special fills to local SVG definitions and produces a valid mixed colour", () => {
    expect(svgFill("rainbow")).toBe("url(#colour-rainbow)");
    expect(svgFill("#D94A4A")).toBe("#D94A4A");
    expect(mixedColour(0, 50)).toMatch(/^#[0-9A-F]{6}$/u);
    expect(mixedColour(0, 50)).not.toBe(mixedColour(180, 50));
  });
  it("keeps working when local storage is unavailable", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } });
    expect(readFills("easy-fish")).toEqual({});
    expect(() => saveFills("easy-fish", { r1: "#D94A4A" })).not.toThrow();
    vi.unstubAllGlobals();
  });
  it("limits the gallery to 40 saved pictures and can remove an old one", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    });
    for (let index = 0; index < 40; index += 1) expect(saveFills(`p${index}`, { r1: "#D94A4A" })).toBe("saved");
    expect(readGallery()).toHaveLength(40);
    expect(saveFills("new", { r1: "#D94A4A" })).toBe("full");
    removeFills("p0");
    expect(saveFills("new", { r1: "#D94A4A" })).toBe("saved");
    expect(readGallery()).toHaveLength(40);
    vi.unstubAllGlobals();
  });
  it("stores compact undo commands with the picture and restores them", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    });
    const state = applyFill(emptyFillState(), "r1", "rainbow");
    expect(saveState("easy-fish", state)).toBe("saved");
    expect(readState("easy-fish")).toEqual(state);
    expect(undoFill(readState("easy-fish")).fills.r1).toBeUndefined();
    removeFills("easy-fish");
    expect(readState("easy-fish")).toEqual(emptyFillState());
    vi.unstubAllGlobals();
  });
  it("places, moves, transforms and stores a sticker only on the device", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    });
    const id = "3e95dd0e-82c4-4f0a-984f-f5911357df58";
    const placed = placeSticker([], "star", 700, -5, id);
    expect(placed[0]).toMatchObject({ x: 600, y: 0, kind: "star" });
    const moved = moveSticker(placed, id, 200, 300);
    const transformed = transformSticker(moved, id, 5, 45);
    expect(transformed[0]).toMatchObject({ x: 200, y: 300, scale: 3, rotation: 45 });
    expect(saveStickers("easy-fish", transformed)).toBe(true);
    expect(readStickers("easy-fish")).toEqual(transformed);
    removeStickers("easy-fish");
    expect(readStickers("easy-fish")).toEqual([]);
    vi.unstubAllGlobals();
  });
});
