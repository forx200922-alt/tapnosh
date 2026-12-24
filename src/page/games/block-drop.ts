import { h } from "preact";
import { UiIcon } from "../../shared/ui-icon";
import { useEffect, useRef, useState } from "preact/hooks";
import { BLOCK_SHAPES, blockFits, blockLineScore, blockProgress, readBest, saveBest, tryRotateBlock } from "./logic";
import { playSfx } from "./sfx";
import { GAME_CONSTANTS } from "../../shared/constants";
import type { GameProps } from "./entry";

type Board = Array<Array<number | null>>;
type Piece = { shape: Array<[number, number]>; type: number; x: number; y: number };

const empty = (): Board => Array.from({ length: GAME_CONSTANTS.blockRows }, () => Array<number | null>(GAME_CONSTANTS.blockColumns).fill(null));
const COLORS = ["#D99A2B", "#F0B54A", "#38BDF8", "#34D399", "#FB7185", "#A78BFA", "#F97316"];

function makePiece(): Piece {
  const type = Math.floor(Math.random() * BLOCK_SHAPES.length);
  return { shape: BLOCK_SHAPES[type]!.map(([x, y]) => [x, y]), type, x: Math.floor(GAME_CONSTANTS.blockColumns / 2) - 2, y: 0 };
}

export function Game({ t, paused, sound }: GameProps) {
  const [board, setBoard] = useState<Board>(empty);
  const [current, setCurrent] = useState<Piece>(makePiece);
  const [next, setNext] = useState<Piece>(makePiece);
  const [lines, setLines] = useState(0);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("block-drop"));
  const [over, setOver] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const progress = blockProgress(lines);

  const resetGame = (startLevel = 1) => {
    setBoard(empty());
    setCurrent(makePiece());
    setNext(makePiece());
    setLines((startLevel - 1) * GAME_CONSTANTS.blockLinesPerLevel);
    setScore(0);
    setOver(false);
  };

  const lock = (active: Piece, source: Board) => {
    const nextBoard = source.map((row) => [...row]);
    active.shape.forEach(([dx, dy]) => {
      const y = active.y + dy;
      const x = active.x + dx;
      if (y >= 0 && y < GAME_CONSTANTS.blockRows && x >= 0 && x < GAME_CONSTANTS.blockColumns && nextBoard[y]) {
        nextBoard[y]![x] = active.type;
      }
    });
    const retained = nextBoard.filter((row) => row.some((cell) => cell === null));
    const cleared = GAME_CONSTANTS.blockRows - retained.length;
    while (retained.length < GAME_CONSTANTS.blockRows) retained.unshift(Array<number | null>(GAME_CONSTANTS.blockColumns).fill(null));
    setBoard(retained);

    if (cleared > 0) {
      const prevLevel = blockProgress(lines).level;
      const newLines = lines + cleared;
      const newLevel = blockProgress(newLines).level;
      setLines(newLines);
      const gained = blockLineScore(cleared, progress.level);
      setScore((value) => {
        const nextScore = value + gained;
        setBest((b) => Math.max(b, saveBest("block-drop", nextScore)));
        return nextScore;
      });
      playSfx(sound, newLevel > prevLevel ? "level" : "merge");
    } else {
      playSfx(sound, "drop");
    }

    if (!blockFits(retained, next.shape, next.x, next.y)) {
      setOver(true);
      playSfx(sound, "over");
    } else {
      setCurrent(next);
      setNext(makePiece());
    }
  };

  const shift = (dx: number, dy: number) => setCurrent((value) => {
    if (blockFits(board, value.shape, value.x + dx, value.y + dy)) {
      return { ...value, x: value.x + dx, y: value.y + dy };
    }
    if (dy > 0) lock(value, board);
    return value;
  });

  const rotate = () => setCurrent((value) => {
    const rotated = tryRotateBlock(board, value.shape, value.x, value.y);
    if (rotated !== null) {
      playSfx(sound, "flip");
      return { ...value, ...rotated };
    }
    return value;
  });

  const drop = () => {
    let value = current;
    while (blockFits(board, value.shape, value.x, value.y + 1)) {
      value = { ...value, y: value.y + 1 };
    }
    lock(value, board);
  };

  useEffect(() => {
    if (paused || over) return;
    const timer = window.setInterval(() => shift(0, 1), progress.speedMs);
    return () => clearInterval(timer);
  }, [paused, over, progress.speedMs, board, current]);

  useEffect(() => {
    if (paused || over) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); shift(-1, 0); }
      else if (e.key === "ArrowRight") { e.preventDefault(); shift(1, 0); }
      else if (e.key === "ArrowDown") { e.preventDefault(); shift(0, 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); rotate(); }
      else if (e.key === " ") { e.preventDefault(); drop(); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [paused, over, board, current]);

  // Compute ghost landing Y
  let ghostY = current.y;
  while (blockFits(board, current.shape, current.x, ghostY + 1)) ghostY += 1;

  const filled: Array<Array<{ color: string | null; ghost: boolean }>> = board.map((row) =>
    row.map((cell) => ({ color: cell === null ? null : (COLORS[cell] ?? COLORS[0]!), ghost: false })),
  );
  current.shape.forEach(([dx, dy]) => {
    const gy = ghostY + dy;
    const x = current.x + dx;
    if (filled[gy]?.[x] && filled[gy]![x]!.color === null) {
      filled[gy]![x] = { color: COLORS[current.type] ?? COLORS[0]!, ghost: true };
    }
  });
  current.shape.forEach(([dx, dy]) => {
    const y = current.y + dy;
    const x = current.x + dx;
    if (filled[y]?.[x]) {
      filled[y]![x] = { color: COLORS[current.type] ?? COLORS[0]!, ghost: false };
    }
  });

  const touchDown = (event: TouchEvent) => {
    const p = event.touches[0];
    if (p) touchStart.current = { x: p.clientX, y: p.clientY };
  };
  const touchEnd = (event: TouchEvent) => {
    const start = touchStart.current;
    const p = event.changedTouches[0];
    if (!start || !p) return;
    const dx = p.clientX - start.x;
    const dy = p.clientY - start.y;
    if (Math.abs(dx) < 18 && Math.abs(dy) < 18) rotate();
    else if (Math.abs(dx) > Math.abs(dy)) shift(dx > 0 ? 1 : -1, 0);
    else if (dy > 18) drop();
    else rotate();
    touchStart.current = null;
  };

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${progress.level}`),
    h("div", { class: "game-controls" }, ...([1, 2, 3] as const).map((lvl) =>
      h("button", { key: lvl, class: `game-secondary${progress.level === lvl ? " selected" : ""}`, onClick: () => resetGame(lvl) }, `${t("gameLevel")} ${lvl}`),
    )),
    h("div", { class: "block-layout" },
      h("div", { class: "block-board", onTouchStart: touchDown, onTouchEnd: touchEnd },
        ...filled.flatMap((row, y) => row.map((cell, x) => h("i", {
          key: `${x}-${y}`,
          style: cell.color
            ? { background: cell.color, opacity: cell.ghost ? "0.28" : "1", boxShadow: cell.ghost ? "none" : "inset 0 2px 0 rgba(255,255,255,0.35)" }
            : { background: "transparent" },
        }))),
      ),
      h("aside", { class: "block-next" },
        h("span", null, t("gameNext")),
        ...next.shape.map(([x, y]) => h("i", { key: `${x}-${y}`, style: { gridColumn: String(x + 1), gridRow: String(y + 1), background: COLORS[next.type] } })),
      ),
    ),
    h("div", { class: "game-controls" },
      h("button", { onClick: () => shift(-1, 0), "aria-label": t("gameLeft") }, h(UiIcon, { name: "arrow-left", size: 22 })),
      h("button", { onClick: rotate, "aria-label": t("gameRotatePiece") }, h(UiIcon, { name: "rotate-cw", size: 22 })),
      h("button", { onClick: () => shift(1, 0), "aria-label": t("gameRight") }, h(UiIcon, { name: "arrow-right", size: 22 })),
      h("button", { onClick: () => shift(0, 1), "aria-label": t("gameDown") }, h(UiIcon, { name: "arrow-down", size: 22 })),
      h("button", { onClick: drop, "aria-label": t("gameHardDrop") }, h(UiIcon, { name: "double-down", size: 22 })),
    ),
    over && h("div", { class: "game-result" },
      h("strong", null, t("gameFinished")),
      h("button", { class: "game-primary", onClick: () => resetGame(1) }, t("gameNew")),
    ),
  );
}
