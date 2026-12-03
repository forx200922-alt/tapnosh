import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { BLOCK_SHAPES, blockFits, blockLineScore, blockProgress, tryRotateBlock } from "./logic";
import { readBest, saveBest } from "./logic";
import { GAME_CONSTANTS } from "../../shared/constants";
import type { GameProps } from "./entry";
type Board = Array<Array<number | null>>;
type Piece = { shape: Array<[number, number]>; type: number; x: number; y: number };
const empty = (): Board => Array.from({ length: GAME_CONSTANTS.blockRows }, () => Array<number | null>(GAME_CONSTANTS.blockColumns).fill(null));
const colors = ["#D99A2B", "#F0B54A", "#0E1A2B", "#E8C280", "#17794E", "#986C1E", "#263140"];
function piece(): Piece { const type = Math.floor(Math.random() * BLOCK_SHAPES.length); return { shape: BLOCK_SHAPES[type]!.map(([x, y]) => [x, y]), type, x: Math.floor(GAME_CONSTANTS.blockColumns / 2) - 2, y: 0 }; }
export function Game({ t, paused }: GameProps) {
  const [board, setBoard] = useState<Board>(empty); const [current, setCurrent] = useState<Piece>(piece); const [next, setNext] = useState<Piece>(piece); const [lines, setLines] = useState(0); const [score, setScore] = useState(0); const [best, setBest] = useState(() => readBest("block-drop")); const [over, setOver] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const progress = blockProgress(lines);
  const lock = (active: Piece, source: Board) => {
    const nextBoard = source.map((row) => [...row]);
    active.shape.forEach(([dx, dy]) => { const y = active.y + dy; const x = active.x + dx; if (y >= 0 && y < 20 && x >= 0 && x < 10 && nextBoard[y]) nextBoard[y]![x] = active.type; });
    const retained = nextBoard.filter((row) => row.some((cell) => cell === null)); const cleared = GAME_CONSTANTS.blockRows - retained.length;
    while (retained.length < GAME_CONSTANTS.blockRows) retained.unshift(Array<number | null>(GAME_CONSTANTS.blockColumns).fill(null));
    setBoard(retained); if (cleared > 0) { setLines((value) => value + cleared); setScore((value) => { const nextScore = value + blockLineScore(cleared, progress.level); setBest((currentBest) => Math.max(currentBest, saveBest("block-drop", nextScore))); return nextScore; }); }
    if (!blockFits(retained, next.shape, next.x, next.y)) setOver(true); else { setCurrent(next); setNext(piece()); }
  };
  const shift = (dx: number, dy: number) => setCurrent((value) => { if (blockFits(board, value.shape, value.x + dx, value.y + dy)) return { ...value, x: value.x + dx, y: value.y + dy }; if (dy > 0) lock(value, board); return value; });
  const rotate = () => setCurrent((value) => { const rotated = tryRotateBlock(board, value.shape, value.x, value.y); return rotated === null ? value : { ...value, ...rotated }; });
  useEffect(() => { if (paused || over) return; const timer = window.setInterval(() => shift(0, 1), progress.speedMs); return () => clearInterval(timer); }, [paused, over, progress.speedMs, board, current]);
  const drop = () => { let value = current; while (blockFits(board, value.shape, value.x, value.y + 1)) value = { ...value, y: value.y + 1 }; lock(value, board); };
  const touchDown = (event: TouchEvent) => { const point = event.touches[0]; if (point) touchStart.current = { x: point.clientX, y: point.clientY }; };
  const touch = (event: TouchEvent) => { const start = touchStart.current; const point = event.changedTouches[0]; if (!start || !point) return; const dx = point.clientX - start.x; const dy = point.clientY - start.y; if (Math.abs(dx) < 18 && Math.abs(dy) < 18) rotate(); else if (Math.abs(dx) > Math.abs(dy)) shift(dx > 0 ? 1 : -1, 0); else if (dy > 18) drop(); else rotate(); touchStart.current = null; };
  const filled = board.map((row) => [...row]); current.shape.forEach(([dx, dy]) => { const y = current.y + dy; const x = current.x + dx; if (filled[y] && x >= 0 && x < 10) filled[y]![x] = current.type; });
  return h("section", { class: "game-play" }, h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${progress.level}`),
    h("div", { class: "block-layout" }, h("div", { class: "block-board", onTouchStart: touchDown, onTouchEnd: touch }, ...filled.flatMap((row, y) => row.map((cell, x) => h("i", { key: `${x}-${y}`, style: { background: cell === null ? "transparent" : colors[cell] } })))), h("aside", { class: "block-next" }, h("span", null, t("gameNext")), ...next.shape.map(([x, y]) => h("i", { key: `${x}-${y}`, style: { gridColumn: String(x + 1), gridRow: String(y + 1), background: colors[next.type] } })))),
    h("div", { class: "game-controls" }, h("button", { onClick: () => shift(-1, 0), "aria-label": t("gameLeft") }, "←"), h("button", { onClick: rotate, "aria-label": t("gameRotatePiece") }, "↻"), h("button", { onClick: () => shift(1, 0), "aria-label": t("gameRight") }, "→"), h("button", { onClick: () => shift(0, 1), "aria-label": t("gameDown") }, "↓"), h("button", { onClick: drop }, t("gameDown"))),
    over && h("strong", { class: "game-result" }, t("gameFinished")),
  );
}
