import { h } from "preact";
import { UiIcon } from "../../shared/ui-icon";
import { useEffect, useRef, useState } from "preact/hooks";
import { readBest, saveBest, snakeCollides, snakeSpeed } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";
import { GAME_CONSTANTS } from "../../shared/constants";

type Point = { x: number; y: number };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string };
type BonusFood = { x: number; y: number; ttl: number } | null;

const GRID = GAME_CONSTANTS.snakeGrid;
const same = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

function freeCell(occupied: readonly Point[]): Point {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const p = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
    if (!occupied.some((o) => same(o, p))) return p;
  }
  return { x: 0, y: 0 };
}

function buildObstacles(level: number, snake: readonly Point[], food: Point): Point[] {
  if (level < 2) return [];
  const count = Math.min(12, (level - 1) * 2);
  const obstacles: Point[] = [];
  const head = snake[0] ?? { x: 10, y: 10 };
  for (let i = 0; i < count; i += 1) {
    const cell = freeCell([...snake, food, ...obstacles]);
    if (Math.abs(cell.x - head.x) + Math.abs(cell.y - head.y) > 4) {
      obstacles.push(cell);
    }
  }
  return obstacles;
}

function initialSnake(): Point[] {
  return Array.from({ length: GAME_CONSTANTS.snakeStartLength }, (_, i) => ({ x: GRID / 2 - i, y: GRID / 2 }));
}

export function Game({ t, paused, sound }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [best, setBest] = useState(() => readBest("snake"));
  const [over, setOver] = useState(false);
  const [runId, setRunId] = useState(0);

  const snakeRef = useRef<Point[]>(initialSnake());
  const dirRef = useRef<Point>({ x: 1, y: 0 });
  const nextDirRef = useRef<Point>({ x: 1, y: 0 });
  const foodRef = useRef<Point>({ x: 14, y: 10 });
  const bonusRef = useRef<BonusFood>(null);
  const obstaclesRef = useRef<Point[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const scoreRef = useRef(0);
  const levelRef = useRef(1);
  const foodCountRef = useRef(0);
  const touchRef = useRef<Point | null>(null);

  const resetGame = (startLevel = 1) => {
    const initSnake = initialSnake();
    const initFood = { x: 14, y: 10 };
    snakeRef.current = initSnake;
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    foodRef.current = initFood;
    bonusRef.current = null;
    obstaclesRef.current = buildObstacles(startLevel, initSnake, initFood);
    particlesRef.current = [];
    scoreRef.current = 0;
    levelRef.current = startLevel;
    foodCountRef.current = (startLevel - 1) * 5;
    setScore(0);
    setLevel(startLevel);
    setOver(false);
    setRunId((n) => n + 1);
  };

  const turnTo = (x: number, y: number) => {
    const cur = dirRef.current;
    if (!(x === -cur.x && y === -cur.y)) {
      nextDirRef.current = { x, y };
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const map: Record<string, Point> = {
        ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
      };
      const next = map[event.key];
      if (next) {
        event.preventDefault();
        turnTo(next.x, next.y);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (over || paused) return;
    let lastStep = performance.now();
    let frame = 0;

    const spawnBurst = (cx: number, cy: number, color: string) => {
      for (let i = 0; i < 10; i += 1) {
        const angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
        const speed = 0.06 + Math.random() * 0.14;
        particlesRef.current.push({ x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
      }
    };

    const tick = (now: number) => {
      const stepMs = 1000 / snakeSpeed(foodCountRef.current);
      if (now - lastStep >= stepMs) {
        lastStep = now;
        dirRef.current = nextDirRef.current;
        const body = snakeRef.current;
        const head = body[0];
        if (head) {
          const next = { x: head.x + dirRef.current.x, y: head.y + dirRef.current.y };
          const hitObstacle = obstaclesRef.current.some((o) => same(o, next));
          if (snakeCollides(next, body) || hitObstacle) {
            setOver(true);
            playSfx(sound, "over");
            return;
          }
          const ate = same(next, foodRef.current);
          const ateBonus = bonusRef.current !== null && same(next, bonusRef.current);
          const moved = [next, ...body.slice(0, ate || ateBonus ? undefined : -1)];
          snakeRef.current = moved;

          if (ate) {
            foodCountRef.current += 1;
            const gained = GAME_CONSTANTS.snakeFoodPoints;
            scoreRef.current += gained;
            setScore(scoreRef.current);
            setBest((b) => Math.max(b, saveBest("snake", scoreRef.current)));
            spawnBurst(next.x + 0.5, next.y + 0.5, "#F0B54A");
            foodRef.current = freeCell([...moved, ...obstaclesRef.current]);
            if (foodCountRef.current % 5 === 0 && bonusRef.current === null) {
              const bPos = freeCell([...moved, foodRef.current, ...obstaclesRef.current]);
              bonusRef.current = { ...bPos, ttl: 32 };
            }
            const nextLevel = Math.floor(scoreRef.current / 50) + 1;
            if (nextLevel > levelRef.current) {
              levelRef.current = nextLevel;
              setLevel(nextLevel);
              obstaclesRef.current = buildObstacles(nextLevel, moved, foodRef.current);
              playSfx(sound, "level");
            } else {
              playSfx(sound, "eat");
            }
          } else if (ateBonus) {
            scoreRef.current += 30;
            setScore(scoreRef.current);
            setBest((b) => Math.max(b, saveBest("snake", scoreRef.current)));
            spawnBurst(next.x + 0.5, next.y + 0.5, "#34D399");
            bonusRef.current = null;
            playSfx(sound, "level");
          }

          if (bonusRef.current !== null) {
            bonusRef.current.ttl -= 1;
            if (bonusRef.current.ttl <= 0) bonusRef.current = null;
          }
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        const size = canvas.width;
        const cell = size / GRID;
        ctx.fillStyle = "#0E1A2B";
        ctx.fillRect(0, 0, size, size);

        // Subtle grid
        ctx.strokeStyle = "rgba(255,255,255,0.04)";
        ctx.lineWidth = 1;
        for (let i = 1; i < GRID; i += 1) {
          ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, size); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(size, i * cell); ctx.stroke();
        }

        // Obstacles
        ctx.fillStyle = "#475569";
        for (const obs of obstaclesRef.current) {
          ctx.beginPath();
          ctx.roundRect(obs.x * cell + 2, obs.y * cell + 2, cell - 4, cell - 4, 4);
          ctx.fill();
        }

        // Food with pulse
        const pulse = 1 + Math.sin(now * 0.008) * 0.12;
        ctx.fillStyle = "#F0B54A";
        ctx.beginPath();
        ctx.arc((foodRef.current.x + 0.5) * cell, (foodRef.current.y + 0.5) * cell, (cell * 0.36) * pulse, 0, Math.PI * 2);
        ctx.fill();

        // Bonus food
        if (bonusRef.current) {
          ctx.fillStyle = "#34D399";
          ctx.beginPath();
          ctx.arc((bonusRef.current.x + 0.5) * cell, (bonusRef.current.y + 0.5) * cell, cell * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }

        // Snake body
        const body = snakeRef.current;
        body.forEach((seg, idx) => {
          const isHead = idx === 0;
          ctx.fillStyle = isHead ? "#FDE68A" : idx % 2 === 0 ? "#D99A2B" : "#B47B1E";
          ctx.beginPath();
          ctx.roundRect(seg.x * cell + 1.5, seg.y * cell + 1.5, cell - 3, cell - 3, isHead ? 6 : 4);
          ctx.fill();
          if (isHead) {
            ctx.fillStyle = "#0E1A2B";
            const ex = (seg.x + 0.5 + dirRef.current.x * 0.18) * cell;
            const ey = (seg.y + 0.5 + dirRef.current.y * 0.18) * cell;
            ctx.beginPath();
            ctx.arc(ex - dirRef.current.y * 3, ey + dirRef.current.x * 3, 2.2, 0, Math.PI * 2);
            ctx.arc(ex + dirRef.current.y * 3, ey - dirRef.current.x * 3, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        // Particles
        particlesRef.current = particlesRef.current
          .map((p) => ({ ...p, x: p.x + p.vx, y: p.y + p.vy, life: p.life - 0.05 }))
          .filter((p) => p.life > 0);
        for (const p of particlesRef.current) {
          ctx.globalAlpha = p.life;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x * cell, p.y * cell, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [over, paused, sound, runId]);

  const touchStart = (event: TouchEvent) => {
    const p = event.touches[0];
    if (p) touchRef.current = { x: p.clientX, y: p.clientY };
  };
  const touchEnd = (event: TouchEvent) => {
    const p = event.changedTouches[0];
    const start = touchRef.current;
    if (!p || !start) return;
    const dx = p.clientX - start.x;
    const dy = p.clientY - start.y;
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      if (Math.abs(dx) > Math.abs(dy)) turnTo(dx > 0 ? 1 : -1, 0);
      else turnTo(0, dy > 0 ? 1 : -1);
    }
    touchRef.current = null;
  };

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${level}`),
    h("div", { class: "game-controls" }, ...([1, 2, 3] as const).map((lvl) =>
      h("button", { key: lvl, class: `game-secondary${level === lvl ? " selected" : ""}`, onClick: () => resetGame(lvl) }, `${t("gameLevel")} ${lvl}`),
    )),
    h("canvas", {
      ref: canvasRef,
      class: "arcade-canvas square",
      width: 340,
      height: 340,
      onTouchStart: touchStart,
      onTouchEnd: touchEnd,
    }),
    h("div", { class: "game-pad" },
      h("button", { onClick: () => turnTo(0, -1), "aria-label": t("gameUp") }, h(UiIcon, { name: "arrow-up", size: 22 })),
      h("button", { onClick: () => turnTo(-1, 0), "aria-label": t("gameLeft") }, h(UiIcon, { name: "arrow-left", size: 22 })),
      h("button", { onClick: () => turnTo(0, 1), "aria-label": t("gameDown") }, h(UiIcon, { name: "arrow-down", size: 22 })),
      h("button", { onClick: () => turnTo(1, 0), "aria-label": t("gameRight") }, h(UiIcon, { name: "arrow-right", size: 22 })),
    ),
    over && h("div", { class: "game-result" },
      h("strong", null, t("gameFinished")),
      h("button", { class: "game-primary", onClick: () => resetGame(1) }, t("gameNew")),
    ),
  );
}
