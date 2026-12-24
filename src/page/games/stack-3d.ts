// Adapted from MIT-licensed 3D Stack Tower mechanics (saadamirpk/Stack-Tower-3D & iamkun/tower_game)
import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { readBest, saveBest } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

type Block = { x: number; z: number; w: number; d: number; y: number; hue: number };
type Debris = { x: number; z: number; w: number; d: number; y: number; vy: number; hue: number };

const INITIAL_W = 110;
const BLOCK_H = 18;

function hsl(hue: number, light: number): string {
  return `hsl(${hue % 360}, 74%, ${light}%)`;
}

// Isometric projection helper (2:1 axonometric 3D)
function iso(x: number, y: number, z: number, cx: number, cy: number): [number, number] {
  return [cx + (x - z) * 0.86, cy + (x + z) * 0.44 - y];
}

function drawBox3d(ctx: CanvasRenderingContext2D, b: { x: number; z: number; w: number; d: number; y: number; hue: number }, camY: number, cx: number, cy: number): void {
  const y0 = b.y - camY;
  const y1 = y0 + BLOCK_H;
  const x0 = b.x;
  const x1 = b.x + b.w;
  const z0 = b.z;
  const z1 = b.z + b.d;

  const p00 = iso(x0, y1, z0, cx, cy);
  const p10 = iso(x1, y1, z0, cx, cy);
  const p11 = iso(x1, y1, z1, cx, cy);
  const p01 = iso(x0, y1, z1, cx, cy);
  const b10 = iso(x1, y0, z0, cx, cy);
  const b11 = iso(x1, y0, z1, cx, cy);
  const b01 = iso(x0, y0, z1, cx, cy);

  // Top face
  ctx.fillStyle = hsl(b.hue, 64);
  ctx.beginPath();
  ctx.moveTo(p00[0], p00[1]); ctx.lineTo(p10[0], p10[1]); ctx.lineTo(p11[0], p11[1]); ctx.lineTo(p01[0], p01[1]);
  ctx.closePath(); ctx.fill();

  // Right face
  ctx.fillStyle = hsl(b.hue, 44);
  ctx.beginPath();
  ctx.moveTo(p10[0], p10[1]); ctx.lineTo(p11[0], p11[1]); ctx.lineTo(b11[0], b11[1]); ctx.lineTo(b10[0], b10[1]);
  ctx.closePath(); ctx.fill();

  // Left face
  ctx.fillStyle = hsl(b.hue, 52);
  ctx.beginPath();
  ctx.moveTo(p01[0], p01[1]); ctx.lineTo(p11[0], p11[1]); ctx.lineTo(b11[0], b11[1]); ctx.lineTo(b01[0], b01[1]);
  ctx.closePath(); ctx.fill();
}

export function Game({ t, paused, sound }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("stack-3d"));
  const [level, setLevel] = useState(1);
  const [over, setOver] = useState(false);
  const [runId, setRunId] = useState(0);

  const stRef = useRef({
    stack: [{ x: -INITIAL_W / 2, z: -INITIAL_W / 2, w: INITIAL_W, d: INITIAL_W, y: 0, hue: 38 }] as Block[],
    active: { x: -INITIAL_W / 2 - 120, z: -INITIAL_W / 2, w: INITIAL_W, d: INITIAL_W, y: BLOCK_H, hue: 50, axis: "x" as "x" | "z", dir: 1 },
    debris: [] as Debris[],
    camY: 0,
    targetCamY: 0,
    streak: 0,
    score: 0,
  });

  const reset = () => {
    stRef.current = {
      stack: [{ x: -INITIAL_W / 2, z: -INITIAL_W / 2, w: INITIAL_W, d: INITIAL_W, y: 0, hue: 38 }],
      active: { x: -INITIAL_W / 2 - 120, z: -INITIAL_W / 2, w: INITIAL_W, d: INITIAL_W, y: BLOCK_H, hue: 50, axis: "x", dir: 1 },
      debris: [],
      camY: 0,
      targetCamY: 0,
      streak: 0,
      score: 0,
    };
    setScore(0);
    setLevel(1);
    setOver(false);
    setRunId((n) => n + 1);
  };

  const dropBlock = () => {
    if (paused || over) return;
    const st = stRef.current;
    const top = st.stack[st.stack.length - 1]!;
    const act = st.active;

    const delta = act.axis === "x" ? act.x - top.x : act.z - top.z;
    const absDelta = Math.abs(delta);
    const size = act.axis === "x" ? act.w : act.d;

    if (absDelta >= size) {
      st.debris.push({ ...act, vy: 0 });
      setOver(true);
      playSfx(sound, "over");
      return;
    }

    let nx = act.x;
    let nz = act.z;
    let nw = act.w;
    let nd = act.d;
    let perfect = false;

    if (absDelta <= 6) {
      nx = top.x;
      nz = top.z;
      st.streak += 1;
      perfect = true;
      if (st.streak >= 5) {
        nw = Math.min(INITIAL_W, nw + 8);
        nd = Math.min(INITIAL_W, nd + 8);
      }
    } else {
      st.streak = 0;
      if (act.axis === "x") {
        nw = act.w - absDelta;
        nx = delta > 0 ? act.x : top.x;
        st.debris.push({ x: delta > 0 ? top.x + top.w : act.x, z: act.z, w: absDelta, d: act.d, y: act.y, vy: 0, hue: act.hue });
      } else {
        nd = act.d - absDelta;
        nz = delta > 0 ? act.z : top.z;
        st.debris.push({ x: act.x, z: delta > 0 ? top.z + top.d : act.z, w: act.w, d: absDelta, y: act.y, vy: 0, hue: act.hue });
      }
    }

    const placed: Block = { x: nx, z: nz, w: nw, d: nd, y: act.y, hue: act.hue };
    st.stack.push(placed);
    const nextFloor = st.stack.length - 1;
    const nextLevel = Math.floor(nextFloor / 10) + 1;
    st.score += perfect ? 25 : 10;
    setScore(st.score);
    setLevel(nextLevel);
    setBest((b) => Math.max(b, saveBest("stack-3d", st.score)));
    playSfx(sound, nextFloor % 10 === 0 ? "level" : perfect ? "win" : "drop");

    if (st.stack.length > 5) st.targetCamY = (st.stack.length - 5) * BLOCK_H;

    const nextAxis = act.axis === "x" ? "z" : "x";
    st.active = {
      x: nextAxis === "x" ? nx - 125 : nx,
      z: nextAxis === "z" ? nz - 125 : nz,
      w: nw,
      d: nd,
      y: act.y + BLOCK_H,
      hue: act.hue + 14,
      axis: nextAxis,
      dir: 1,
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || paused) return;

    let frame = 0;
    const loop = () => {
      const st = stRef.current;
      const speed = 2.4 + Math.min(3.8, st.stack.length * 0.1);
      if (!over) {
        const act = st.active;
        if (act.axis === "x") {
          act.x += speed * act.dir;
          if (act.x > 110) act.dir = -1;
          if (act.x < -160) act.dir = 1;
        } else {
          act.z += speed * act.dir;
          if (act.z > 110) act.dir = -1;
          if (act.z < -160) act.dir = 1;
        }
      }
      st.camY += (st.targetCamY - st.camY) * 0.12;
      st.debris = st.debris.map((d) => ({ ...d, y: d.y - d.vy, vy: d.vy + 0.6 })).filter((d) => d.y - st.camY > -180);

      const w = canvas.width;
      const hPx = canvas.height;
      const grad = ctx.createLinearGradient(0, 0, 0, hPx);
      grad.addColorStop(0, "#0E1A2B");
      grad.addColorStop(1, "#1D3252");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, hPx);

      const cx = w / 2;
      const cy = hPx * 0.72;
      const visible = st.stack.slice(-18);
      for (const b of visible) drawBox3d(ctx, b, st.camY, cx, cy);
      if (!over) drawBox3d(ctx, st.active, st.camY, cx, cy);
      for (const d of st.debris) drawBox3d(ctx, d, st.camY, cx, cy);

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [paused, over, sound, runId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown") {
        e.preventDefault();
        dropBlock();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [paused, over, sound]);

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${level}`),
    h("canvas", {
      ref: canvasRef,
      class: "shooter-canvas",
      width: 320,
      height: 460,
      onPointerDown: (e: PointerEvent) => { e.preventDefault(); dropBlock(); },
    }),
    over && h("div", { class: "game-result" },
      h("strong", null, t("gameFinished")),
      h("button", { class: "game-primary", onClick: reset }, t("gameNew")),
    ),
  );
}
