import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { readBest, saveBest, snakeCollides, snakeSpeed } from "./logic";
import type { GameProps } from "./entry";
import { GAME_CONSTANTS } from "../../shared/constants";
type Point = { x: number; y: number };
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export function Game({ t, paused, sound }: GameProps) {
  const [snake, setSnake] = useState<Point[]>(() => Array.from({ length: GAME_CONSTANTS.snakeStartLength }, (_, index) => ({ x: GAME_CONSTANTS.snakeGrid / 2 - index, y: GAME_CONSTANTS.snakeGrid / 2 })));
  const [food, setFood] = useState<Point>({ x: 14, y: 10 }); const [score, setScore] = useState(0); const [best, setBest] = useState(() => readBest("snake")); const [over, setOver] = useState(false);
  const direction = useRef<Point>({ x: 1, y: 0 }); const touch = useRef<Point | null>(null);
  useEffect(() => {
    const turn = (event: KeyboardEvent) => { const map: Record<string, Point> = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } }; const next = map[event.key]; if (next && !(next.x === -direction.current.x && next.y === -direction.current.y)) direction.current = next; };
    addEventListener("keydown", turn); return () => removeEventListener("keydown", turn);
  }, []);
  useEffect(() => {
    if (over || paused) return;
    const timer = window.setInterval(() => {
      setSnake((body) => {
        const head = body[0]; if (!head) return body;
        const next = { x: head.x + direction.current.x, y: head.y + direction.current.y };
        if (snakeCollides(next, body)) { setOver(true); return body; }
        const ate = same(next, food); const moved = [next, ...body.slice(0, ate ? undefined : -1)];
        if (ate) { const nextScore = score + GAME_CONSTANTS.snakeFoodPoints; setScore(nextScore); setBest((value) => Math.max(value, saveBest("snake", nextScore))); setFood({ x: Math.floor(Math.random() * GAME_CONSTANTS.snakeGrid), y: Math.floor(Math.random() * GAME_CONSTANTS.snakeGrid) }); if (sound) beep(); }
        return moved;
      });
    }, 1000 / snakeSpeed(Math.floor(score / GAME_CONSTANTS.snakeFoodPoints)));
    return () => clearInterval(timer);
  }, [over, paused, score, food, sound]);
  const move = (x: number, y: number) => { if (!(x === -direction.current.x && y === -direction.current.y)) direction.current = { x, y }; };
  const touchStart = (event: TouchEvent) => { const p = event.touches[0]; if (p) touch.current = { x: p.clientX, y: p.clientY }; };
  const touchEnd = (event: TouchEvent) => { const p = event.changedTouches[0]; const start = touch.current; if (!p || !start) return; const dx = p.clientX - start.x; const dy = p.clientY - start.y; if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1, 0); else move(0, dy > 0 ? 1 : -1); touch.current = null; };
  return h("section", { class: "game-play" }, h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best}`),
    h("div", { class: "snake-board", onTouchStart: touchStart, onTouchEnd: touchEnd }, ...Array.from({ length: GAME_CONSTANTS.snakeGrid * GAME_CONSTANTS.snakeGrid }, (_, index) => { const point = { x: index % GAME_CONSTANTS.snakeGrid, y: Math.floor(index / GAME_CONSTANTS.snakeGrid) }; return h("i", { class: same(point, food) ? "snake-food" : snake.some((part) => same(part, point)) ? "snake-body" : "", key: index }); })),
    h("div", { class: "game-pad" }, h("button", { onClick: () => move(0, -1), "aria-label": t("gameUp") }, "↑"), h("button", { onClick: () => move(-1, 0), "aria-label": t("gameLeft") }, "←"), h("button", { onClick: () => move(0, 1), "aria-label": t("gameDown") }, "↓"), h("button", { onClick: () => move(1, 0), "aria-label": t("gameRight") }, "→")),
    over && h("div", { class: "game-result" }, h("strong", null, t("gameFinished")), h("button", { class: "game-primary", onClick: () => location.reload() }, t("gameNew"))),
  );
}
function beep() { try { const context = new AudioContext(); const oscillator = context.createOscillator(); oscillator.connect(context.destination); oscillator.frequency.value = 520; oscillator.start(); oscillator.stop(context.currentTime + 0.04); oscillator.onended = () => void context.close(); } catch { /* Audio is optional. */ } }
