// Adapted from MIT-licensed 2048 mechanics (gabrielecirulli/2048 & KoRifCan/Classic-Games)
import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { readBest, saveBest } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

type Grid = number[][];
type Dir = "up" | "down" | "left" | "right";

const SIZE = 4;
const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  0: { bg: "rgba(255,255,255,0.06)", fg: "transparent" },
  2: { bg: "#EEE4DA", fg: "#0E1A2B" },
  4: { bg: "#EDE0C8", fg: "#0E1A2B" },
  8: { bg: "#F2B179", fg: "#FFFFFF" },
  16: { bg: "#F59563", fg: "#FFFFFF" },
  32: { bg: "#F67C5F", fg: "#FFFFFF" },
  64: { bg: "#F65E3B", fg: "#FFFFFF" },
  128: { bg: "#EDCF72", fg: "#0E1A2B" },
  256: { bg: "#EDCC61", fg: "#0E1A2B" },
  512: { bg: "#EDC850", fg: "#0E1A2B" },
  1024: { bg: "#D99A2B", fg: "#FFFFFF" },
  2048: { bg: "#34D399", fg: "#0E1A2B" },
};

function spawnTile(grid: Grid): Grid {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (grid[r]![c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)]!;
  const next = grid.map((row) => [...row]);
  next[r]![c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function initGrid(): Grid {
  const blank: Grid = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
  return spawnTile(spawnTile(blank));
}

function slideRow(row: readonly number[]): { row: number[]; gained: number } {
  const compact = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < compact.length; i += 1) {
    const cur = compact[i]!;
    if (i + 1 < compact.length && compact[i + 1] === cur) {
      const merged = cur * 2;
      out.push(merged);
      gained += merged;
      i += 1;
    } else {
      out.push(cur);
    }
  }
  while (out.length < SIZE) out.push(0);
  return { row: out, gained };
}

export function stepTileMerge(grid: Grid, dir: Dir): { grid: Grid; gained: number; moved: boolean } {
  const next: Grid = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
  let gained = 0;
  let moved = false;

  for (let i = 0; i < SIZE; i += 1) {
    const line: number[] = [];
    for (let j = 0; j < SIZE; j += 1) {
      if (dir === "left") line.push(grid[i]![j]!);
      else if (dir === "right") line.push(grid[i]![SIZE - 1 - j]!);
      else if (dir === "up") line.push(grid[j]![i]!);
      else line.push(grid[SIZE - 1 - j]![i]!);
    }
    const res = slideRow(line);
    gained += res.gained;
    for (let j = 0; j < SIZE; j += 1) {
      const val = res.row[j]!;
      let r = i;
      let c = j;
      if (dir === "right") c = SIZE - 1 - j;
      else if (dir === "up") { r = j; c = i; }
      else if (dir === "down") { r = SIZE - 1 - j; c = i; }
      next[r]![c] = val;
      if (val !== grid[r]![c]) moved = true;
    }
  }
  return { grid: next, gained, moved };
}

function hasMoves(grid: Grid): boolean {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const v = grid[r]![c]!;
      if (v === 0) return true;
      if (c + 1 < SIZE && grid[r]![c + 1] === v) return true;
      if (r + 1 < SIZE && grid[r + 1]![c] === v) return true;
    }
  }
  return false;
}

function maxTile(grid: Grid): number {
  return Math.max(...grid.flat());
}

export function Game({ t, paused, sound }: GameProps) {
  const [grid, setGrid] = useState<Grid>(initGrid);
  const [prev, setPrev] = useState<{ grid: Grid; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("tile-merge"));
  const [over, setOver] = useState(false);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const level = Math.max(1, Math.floor(Math.log2(Math.max(4, maxTile(grid)))) - 1);

  const move = (dir: Dir) => {
    if (paused || over) return;
    const res = stepTileMerge(grid, dir);
    if (!res.moved) return;
    setPrev({ grid: grid.map((r) => [...r]), score });
    const withNew = spawnTile(res.grid);
    const nextScore = score + res.gained;
    setGrid(withNew);
    setScore(nextScore);
    setBest((b) => Math.max(b, saveBest("tile-merge", nextScore)));
    if (res.gained >= 128) playSfx(sound, "level");
    else if (res.gained > 0) playSfx(sound, "merge");
    else playSfx(sound, "flip");
    if (!hasMoves(withNew)) {
      setOver(true);
      playSfx(sound, "over");
    }
  };

  const undo = () => {
    if (!prev || paused) return;
    setGrid(prev.grid);
    setScore(prev.score);
    setOver(false);
    setPrev(null);
  };

  const reset = () => {
    setGrid(initGrid());
    setPrev(null);
    setScore(0);
    setOver(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
      const d = map[e.key];
      if (d) { e.preventDefault(); move(d); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [grid, score, paused, over]);

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${level}`),
    h("div", {
      class: "merge-board",
      onTouchStart: (e: TouchEvent) => { const p = e.touches[0]; if (p) touchRef.current = { x: p.clientX, y: p.clientY }; },
      onTouchEnd: (e: TouchEvent) => {
        const s = touchRef.current; const p = e.changedTouches[0]; if (!s || !p) return;
        const dx = p.clientX - s.x; const dy = p.clientY - s.y;
        if (Math.abs(dx) > 18 || Math.abs(dy) > 18) {
          if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? "right" : "left");
          else move(dy > 0 ? "down" : "up");
        }
        touchRef.current = null;
      },
    }, ...grid.flat().map((val, idx) => {
      const style = TILE_COLORS[val] ?? { bg: "#0E1A2B", fg: "#F0B54A" };
      return h("div", { key: idx, class: "merge-cell", style: { background: style.bg, color: style.fg } }, val > 0 ? String(val) : "");
    })),
    h("div", { class: "game-controls" },
      h("button", { class: "game-secondary", disabled: prev === null, onClick: undo }, t("gameUndo")),
      h("button", { class: "game-secondary", onClick: reset }, t("gameReset")),
    ),
    over && h("div", { class: "game-result" },
      h("strong", null, t("gameFinished")),
      h("button", { class: "game-primary", onClick: reset }, t("gameNew")),
    ),
  );
}
