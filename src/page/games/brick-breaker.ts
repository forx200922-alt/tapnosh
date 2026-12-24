// Adapted from MIT-licensed Breakout/BrickIt mechanics (tvanas/html5-games & KoRifCan/Classic-Games)
import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { loseLife, readBest, saveBest } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

type Brick = { x: number; y: number; w: number; h: number; hp: number; color: string };
type Ball = { x: number; y: number; vx: number; vy: number };
type Drop = { x: number; y: number; kind: "wide" | "multi" };

const COLORS = ["#FB7185", "#F97316", "#F0B54A", "#34D399", "#38BDF8"] as const;

function buildBricks(level: number, width: number): Brick[] {
  const cols = 7;
  const rows = Math.min(6, 3 + level);
  const pad = 6;
  const bw = (width - pad * (cols + 1)) / cols;
  const bh = 18;
  const bricks: Brick[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      bricks.push({
        x: pad + c * (bw + pad),
        y: 36 + r * (bh + pad),
        w: bw,
        h: bh,
        hp: r === 0 && level >= 2 ? 2 : 1,
        color: COLORS[r % COLORS.length]!,
      });
    }
  }
  return bricks;
}

export function Game({ t, paused, sound }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("brick-breaker"));
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [over, setOver] = useState(false);
  const [runId, setRunId] = useState(0);

  const stRef = useRef({
    paddleX: 160,
    paddleW: 78,
    wideUntil: 0,
    balls: [{ x: 160, y: 390, vx: 3.1, vy: -3.5 }] as Ball[],
    bricks: buildBricks(1, 320),
    drops: [] as Drop[],
    score: 0,
    lives: 3,
    level: 1,
  });

  const reset = () => {
    stRef.current = {
      paddleX: 160,
      paddleW: 78,
      wideUntil: 0,
      balls: [{ x: 160, y: 390, vx: 3.1, vy: -3.5 }],
      bricks: buildBricks(1, 320),
      drops: [],
      score: 0,
      lives: 3,
      level: 1,
    };
    setScore(0);
    setLives(3);
    setLevel(1);
    setOver(false);
    setRunId((n) => n + 1);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || paused || over) return;

    let frame = 0;
    const loop = (now: number) => {
      const st = stRef.current;
      const pw = now < st.wideUntil ? 114 : st.paddleW;
      const py = canvas.height - 28;

      const aliveBalls: Ball[] = [];
      for (const b of st.balls) {
        b.x += b.vx;
        b.y += b.vy;
        if (b.x < 7 || b.x > canvas.width - 7) { b.vx = -b.vx; b.x = Math.max(7, Math.min(canvas.width - 7, b.x)); }
        if (b.y < 7) { b.vy = Math.abs(b.vy); }

        if (b.vy > 0 && b.y >= py - 6 && b.y <= py + 12 && Math.abs(b.x - st.paddleX) <= pw / 2 + 6) {
          const offset = (b.x - st.paddleX) / (pw / 2);
          b.vx = offset * 4.4;
          b.vy = -Math.abs(b.vy);
          playSfx(sound, "flip");
        }

        for (let i = st.bricks.length - 1; i >= 0; i -= 1) {
          const br = st.bricks[i]!;
          if (b.x + 6 > br.x && b.x - 6 < br.x + br.w && b.y + 6 > br.y && b.y - 6 < br.y + br.h) {
            b.vy = -b.vy;
            br.hp -= 1;
            if (br.hp <= 0) {
              st.bricks.splice(i, 1);
              st.score += 10;
              setScore(st.score);
              setBest((prev) => Math.max(prev, saveBest("brick-breaker", st.score)));
              if (Math.random() < 0.16) st.drops.push({ x: br.x + br.w / 2, y: br.y, kind: Math.random() < 0.5 ? "wide" : "multi" });
              playSfx(sound, "hit");
            } else {
              playSfx(sound, "drop");
            }
            break;
          }
        }

        if (b.y <= canvas.height + 10) aliveBalls.push(b);
      }

      st.balls = aliveBalls;
      if (st.balls.length === 0) {
        const res = loseLife(st.lives);
        st.lives = res.lives;
        setLives(res.lives);
        playSfx(sound, "over");
        if (res.gameOver) {
          setOver(true);
          return;
        }
        st.balls = [{ x: st.paddleX, y: py - 14, vx: 3.1, vy: -3.5 }];
      }

      st.drops = st.drops.filter((d) => {
        d.y += 2.6;
        if (d.y >= py - 8 && d.y <= py + 14 && Math.abs(d.x - st.paddleX) <= pw / 2 + 10) {
          if (d.kind === "wide") st.wideUntil = now + 8000;
          else if (st.balls.length < 4) st.balls.push({ x: st.paddleX, y: py - 14, vx: -3.2, vy: -3.4 });
          playSfx(sound, "level");
          return false;
        }
        return d.y < canvas.height + 10;
      });

      if (st.bricks.length === 0) {
        st.level += 1;
        st.score += 50;
        setLevel(st.level);
        setScore(st.score);
        setBest((prev) => Math.max(prev, saveBest("brick-breaker", st.score)));
        st.bricks = buildBricks(st.level, canvas.width);
        st.balls = [{ x: st.paddleX, y: py - 14, vx: 3.2 + st.level * 0.2, vy: -3.6 - st.level * 0.2 }];
        playSfx(sound, "win");
      }

      // Draw
      ctx.fillStyle = "#0E1A2B";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (const br of st.bricks) {
        ctx.fillStyle = br.hp > 1 ? "#FFFFFF" : br.color;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 4);
        ctx.fill();
      }

      for (const d of st.drops) {
        ctx.fillStyle = d.kind === "wide" ? "#34D399" : "#38BDF8";
        ctx.beginPath();
        ctx.arc(d.x, d.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = now < st.wideUntil ? "#34D399" : "#F0B54A";
      ctx.beginPath();
      ctx.roundRect(st.paddleX - pw / 2, py, pw, 12, 6);
      ctx.fill();

      ctx.fillStyle = "#FDE68A";
      for (const b of st.balls) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [paused, over, sound, runId]);

  const movePaddle = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const c = canvasRef.current;
    if (rect && c) {
      const ratio = (clientX - rect.left) / rect.width;
      stRef.current.paddleX = Math.max(36, Math.min(c.width - 36, ratio * c.width));
    }
  };

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLives")}: ${lives} · ${t("gameLevel")}: ${level}`),
    h("canvas", {
      ref: canvasRef,
      class: "shooter-canvas",
      width: 320,
      height: 450,
      onTouchMove: (e: TouchEvent) => { const p = e.touches[0]; if (p) movePaddle(p.clientX); },
      onPointerMove: (e: PointerEvent) => movePaddle(e.clientX),
    }),
    over && h("div", { class: "game-result" },
      h("strong", null, t("gameFinished")),
      h("button", { class: "game-primary", onClick: reset }, t("gameNew")),
    ),
  );
}
