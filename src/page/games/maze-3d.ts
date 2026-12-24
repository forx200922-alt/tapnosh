// Adapted from MIT-licensed Canvas Raycaster (mdn/canvas-raycaster & AleksandrHovhannisyan/raycasting-js)
import { h } from "preact";
import { UiIcon } from "../../shared/ui-icon";
import { useEffect, useRef, useState } from "preact/hooks";
import { readBest, saveBest } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

// 0 = floor, 1 = wall, 2 = exit portal, 3 = gem
function generateMaze(level: number): number[][] {
  const size = Math.min(15, 7 + (level - 1) * 2);
  const grid = Array.from({ length: size }, () => Array<number>(size).fill(1));
  const carve = (r: number, c: number) => {
    grid[r]![c] = 0;
    const dirs: Array<[number, number]> = [[0, 2], [2, 0], [0, -2], [-2, 0]].sort(() => Math.random() - 0.5) as Array<[number, number]>;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr > 0 && nr < size - 1 && nc > 0 && nc < size - 1 && grid[nr]![nc] === 1) {
        grid[r + dr / 2]![c + dc / 2] = 0;
        carve(nr, nc);
      }
    }
  };
  carve(1, 1);
  grid[size - 2]![size - 2] = 2;
  let gems = 0;
  for (let r = 1; r < size - 1 && gems < level + 2; r += 1) {
    for (let c = 1; c < size - 1 && gems < level + 2; c += 1) {
      if (grid[r]![c] === 0 && (r > 2 || c > 2) && Math.random() < 0.16) {
        grid[r]![c] = 3;
        gems += 1;
      }
    }
  }
  return grid;
}

export function Game({ t, paused, sound }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("maze-3d"));
  const [runId, setRunId] = useState(0);

  const stRef = useRef({
    map: generateMaze(1),
    px: 1.5,
    py: 1.5,
    angle: 0,
    score: 0,
    level: 1,
  });

  const move = (forward: number) => {
    if (paused) return;
    const st = stRef.current;
    const nx = st.px + Math.cos(st.angle) * forward * 0.35;
    const ny = st.py + Math.sin(st.angle) * forward * 0.35;
    const cellX = st.map[Math.floor(st.py)]?.[Math.floor(nx)] ?? 1;
    const cellY = st.map[Math.floor(ny)]?.[Math.floor(st.px)] ?? 1;
    if (cellX !== 1) st.px = nx;
    if (cellY !== 1) st.py = ny;

    const curCell = st.map[Math.floor(st.py)]?.[Math.floor(st.px)] ?? 0;
    if (curCell === 3) {
      st.map[Math.floor(st.py)]![Math.floor(st.px)] = 0;
      st.score += 25;
      setScore(st.score);
      setBest((b) => Math.max(b, saveBest("maze-3d", st.score)));
      playSfx(sound, "eat");
    } else if (curCell === 2) {
      st.score += 100 * st.level;
      st.level += 1;
      st.map = generateMaze(st.level);
      st.px = 1.5;
      st.py = 1.5;
      st.angle = 0;
      setScore(st.score);
      setLevel(st.level);
      setBest((b) => Math.max(b, saveBest("maze-3d", st.score)));
      playSfx(sound, "level");
      setRunId((n) => n + 1);
    }
  };

  const turn = (delta: number) => {
    if (!paused) stRef.current.angle += delta;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowDown") { e.preventDefault(); move(-1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); turn(-0.22); }
      else if (e.key === "ArrowRight") { e.preventDefault(); turn(0.22); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [paused, sound]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || paused) return;

    let frame = 0;
    const render = () => {
      const st = stRef.current;
      const w = canvas.width;
      const hPx = canvas.height;
      const half = hPx / 2;

      ctx.fillStyle = "#0B1524";
      ctx.fillRect(0, 0, w, half);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, half, w, half);

      const fov = Math.PI / 3;
      const rays = 80;
      const colW = w / rays;

      for (let i = 0; i < rays; i += 1) {
        const rayAngle = st.angle - fov / 2 + (i / rays) * fov;
        const cos = Math.cos(rayAngle);
        const sin = Math.sin(rayAngle);
        let dist = 0;
        let hit = 0;
        while (dist < 14) {
          dist += 0.05;
          const rx = Math.floor(st.px + cos * dist);
          const ry = Math.floor(st.py + sin * dist);
          const cell = st.map[ry]?.[rx] ?? 1;
          if (cell === 1 || cell === 2) {
            hit = cell;
            break;
          }
        }
        const corrected = dist * Math.cos(rayAngle - st.angle);
        const wallH = Math.min(hPx, hPx / Math.max(0.25, corrected));
        const shade = Math.max(0.2, 1 - corrected / 10);
        ctx.fillStyle = hit === 2
          ? `rgba(52, 211, 153, ${shade})`
          : `rgba(217, 154, 43, ${shade})`;
        ctx.fillRect(i * colW, half - wallH / 2, colW + 1, wallH);
      }

      // Minimap in top-right
      const mSize = st.map.length;
      const cellPx = Math.floor(84 / mSize);
      const ox = w - mSize * cellPx - 8;
      const oy = 8;
      ctx.fillStyle = "rgba(14, 26, 43, 0.85)";
      ctx.fillRect(ox - 2, oy - 2, mSize * cellPx + 4, mSize * cellPx + 4);
      for (let r = 0; r < mSize; r += 1) {
        for (let c = 0; c < mSize; c += 1) {
          const v = st.map[r]![c]!;
          if (v === 1) ctx.fillStyle = "#475569";
          else if (v === 2) ctx.fillStyle = "#34D399";
          else if (v === 3) ctx.fillStyle = "#F0B54A";
          else continue;
          ctx.fillRect(ox + c * cellPx, oy + r * cellPx, cellPx - 1, cellPx - 1);
        }
      }
      ctx.fillStyle = "#38BDF8";
      ctx.fillRect(ox + st.px * cellPx - 2, oy + st.py * cellPx - 2, 4, 4);

      frame = requestAnimationFrame(render);
    };

    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [paused, runId, sound]);

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${level}`),
    h("canvas", { ref: canvasRef, class: "shooter-canvas", width: 320, height: 380 }),
    h("div", { class: "game-pad" },
      h("button", { onClick: () => move(1), "aria-label": t("gameUp") }, h(UiIcon, { name: "arrow-up", size: 22 })),
      h("button", { onClick: () => turn(-0.35), "aria-label": t("gameLeft") }, h(UiIcon, { name: "rotate-ccw", size: 22 })),
      h("button", { onClick: () => move(-1), "aria-label": t("gameDown") }, h(UiIcon, { name: "arrow-down", size: 22 })),
      h("button", { onClick: () => turn(0.35), "aria-label": t("gameRight") }, h(UiIcon, { name: "rotate-cw", size: 22 })),
    ),
  );
}
