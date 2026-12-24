// Adapted from MIT-licensed Minesweeper mechanics (mazipan/mini-games & he-is-talha/html-css-javascript-games)
import { h } from "preact";
import { UiIcon } from "../../shared/ui-icon";
import { useState } from "preact/hooks";
import { readBest, saveBest } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

type Cell = { mine: boolean; revealed: boolean; flagged: boolean; count: number };
type BoardConfig = { size: number; mines: number };

const LEVELS: readonly BoardConfig[] = [
  { size: 7, mines: 7 },
  { size: 8, mines: 12 },
  { size: 9, mines: 16 },
];

function createBoard(cfg: BoardConfig, safeIdx: number): Cell[] {
  const total = cfg.size * cfg.size;
  const cells: Cell[] = Array.from({ length: total }, () => ({ mine: false, revealed: false, flagged: false, count: 0 }));
  let placed = 0;
  while (placed < cfg.mines) {
    const idx = Math.floor(Math.random() * total);
    if (idx !== safeIdx && !cells[idx]!.mine) {
      cells[idx]!.mine = true;
      placed += 1;
    }
  }
  for (let i = 0; i < total; i += 1) {
    if (cells[i]!.mine) continue;
    const r = Math.floor(i / cfg.size);
    const c = i % cfg.size;
    let count = 0;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < cfg.size && nc >= 0 && nc < cfg.size && cells[nr * cfg.size + nc]!.mine) count += 1;
      }
    }
    cells[i]!.count = count;
  }
  return cells;
}

function floodReveal(board: Cell[], size: number, startIdx: number): void {
  const queue = [startIdx];
  while (queue.length > 0) {
    const idx = queue.shift()!;
    const cell = board[idx];
    if (!cell || cell.revealed || cell.flagged) continue;
    cell.revealed = true;
    if (cell.count === 0 && !cell.mine) {
      const r = Math.floor(idx / size);
      const c = idx % size;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) queue.push(nr * size + nc);
        }
      }
    }
  }
}

export function Game({ t, paused, sound }: GameProps) {
  const [level, setLevel] = useState(1);
  const cfg = LEVELS[Math.min(LEVELS.length - 1, level - 1)]!;
  const [board, setBoard] = useState<Cell[] | null>(null);
  const [flagMode, setFlagMode] = useState(false);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("mine-sweep"));
  const [status, setStatus] = useState<"playing" | "won" | "lost">("playing");

  const displayBoard = board ?? Array.from({ length: cfg.size * cfg.size }, () => ({ mine: false, revealed: false, flagged: false, count: 0 }));

  const reset = (nextLevel = level) => {
    setLevel(nextLevel);
    setBoard(null);
    setStatus("playing");
  };

  const tapCell = (idx: number) => {
    if (paused || status !== "playing") return;
    if (flagMode) {
      if (board === null) return;
      const next = board.map((c) => ({ ...c }));
      if (!next[idx]!.revealed) {
        next[idx]!.flagged = !next[idx]!.flagged;
        setBoard(next);
        playSfx(sound, "flip");
      }
      return;
    }

    const current = board === null ? createBoard(cfg, idx) : board.map((c) => ({ ...c }));
    const target = current[idx]!;
    if (target.flagged || target.revealed) return;

    if (target.mine) {
      current.forEach((c) => { if (c.mine) c.revealed = true; });
      setBoard(current);
      setStatus("lost");
      playSfx(sound, "over");
      return;
    }

    floodReveal(current, cfg.size, idx);
    const revealedSafe = current.filter((c) => c.revealed && !c.mine).length;
    const totalSafe = cfg.size * cfg.size - cfg.mines;
    const newScore = score + 10;
    setBoard(current);
    setScore(newScore);
    setBest((b) => Math.max(b, saveBest("mine-sweep", newScore)));

    if (revealedSafe >= totalSafe) {
      const bonusScore = newScore + 100 * level;
      setScore(bonusScore);
      setBest((b) => Math.max(b, saveBest("mine-sweep", bonusScore)));
      setStatus("won");
      playSfx(sound, "win");
    } else {
      playSfx(sound, "eat");
    }
  };

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${level}`),
    h("div", { class: "game-controls" },
      h("button", { class: `game-secondary${flagMode ? " selected" : ""}`, "aria-pressed": flagMode, onClick: () => setFlagMode((f) => !f) }, h(UiIcon, { name: "shield-check", size: 18 }), t("gameFlagMode")),
      h("button", { class: "game-secondary", onClick: () => { setScore(0); reset(1); } }, t("gameReset")),
    ),
    h("div", { class: "mine-grid", style: { gridTemplateColumns: `repeat(${cfg.size}, 1fr)` } },
      ...displayBoard.map((cell, idx) => h("button", {
        key: idx,
        class: `mine-cell${cell.revealed ? " revealed" : ""}${cell.mine && cell.revealed ? " mine" : ""}`,
        onClick: () => tapCell(idx),
      }, cell.revealed ? (cell.mine ? h(UiIcon, { name: "target", size: 18 }) : cell.count > 0 ? String(cell.count) : "") : cell.flagged ? h(UiIcon, { name: "shield-check", size: 18 }) : "")),
    ),
    status !== "playing" && h("div", { class: "game-result" },
      h("strong", null, status === "won" ? t("gameLevelUp") : t("gameFinished")),
      h("button", {
        class: "game-primary",
        onClick: () => {
          if (status === "won") reset(Math.min(LEVELS.length, level + 1));
          else { setScore(0); reset(1); }
        },
      }, status === "won" ? t("gameNext") : t("gameNew")),
    ),
  );
}
