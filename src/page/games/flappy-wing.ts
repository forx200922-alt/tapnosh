// Adapted from MIT-licensed Flappy Bird mechanics (KoRifCan/Classic-Games & mazipan/mini-games)
import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { readBest, saveBest } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

type Pipe = { x: number; gapY: number; passed: boolean };
type Particle = { x: number; y: number; vx: number; vy: number; life: number };

const SKY_THEMES = [
  ["#0EA5E9", "#BAE6FD"], // Day
  ["#F97316", "#FDE68A"], // Sunset
  ["#0F172A", "#1E3A8A"], // Night
] as const;

export function Game({ t, paused, sound }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("flappy-wing"));
  const [level, setLevel] = useState(1);
  const [over, setOver] = useState(false);
  const [runId, setRunId] = useState(0);

  const stRef = useRef({
    y: 220,
    vy: 0,
    pipes: [] as Pipe[],
    particles: [] as Particle[],
    score: 0,
    tick: 0,
  });

  const flap = () => {
    if (paused || over) return;
    stRef.current.vy = -6.2;
    for (let i = 0; i < 4; i += 1) {
      stRef.current.particles.push({ x: 76, y: stRef.current.y + 6, vx: -1 - Math.random() * 2, vy: 1 + Math.random() * 2, life: 1 });
    }
    playSfx(sound, "jump");
  };

  const reset = () => {
    stRef.current = { y: 220, vy: 0, pipes: [], particles: [], score: 0, tick: 0 };
    setScore(0);
    setLevel(1);
    setOver(false);
    setRunId((n) => n + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowUp") { e.preventDefault(); flap(); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [paused, over, sound]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || paused || over) return;

    let frame = 0;
    const loop = () => {
      const st = stRef.current;
      const lvl = Math.floor(st.score / 10) + 1;
      const pipeSpeed = 2.4 + Math.min(2.2, (lvl - 1) * 0.35);
      const gapH = Math.max(96, 134 - (lvl - 1) * 6);

      st.vy += 0.34;
      st.y += st.vy;
      st.tick += 1;

      if (st.tick % Math.max(58, 92 - lvl * 4) === 0) {
        st.pipes.push({ x: canvas.width + 20, gapY: 85 + Math.random() * (canvas.height - 190), passed: false });
      }

      const nextPipes: Pipe[] = [];
      for (const p of st.pipes) {
        p.x -= pipeSpeed;
        if (!p.passed && p.x + 42 < 78) {
          p.passed = true;
          st.score += 1;
          const nextLvl = Math.floor(st.score / 10) + 1;
          setScore(st.score);
          setLevel(nextLvl);
          setBest((b) => Math.max(b, saveBest("flappy-wing", st.score)));
          playSfx(sound, nextLvl > lvl ? "level" : "eat");
        }
        const hitX = 78 + 13 > p.x && 78 - 13 < p.x + 44;
        const hitY = st.y - 12 < p.gapY - gapH / 2 || st.y + 12 > p.gapY + gapH / 2;
        if (hitX && hitY) {
          setOver(true);
          playSfx(sound, "over");
          return;
        }
        if (p.x > -60) nextPipes.push(p);
      }
      st.pipes = nextPipes;

      if (st.y < 12 || st.y > canvas.height - 14) {
        setOver(true);
        playSfx(sound, "over");
        return;
      }

      // Draw sky gradient
      const theme = SKY_THEMES[(lvl - 1) % SKY_THEMES.length]!;
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, theme[0]);
      grad.addColorStop(1, theme[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Pipes
      for (const p of st.pipes) {
        ctx.fillStyle = "#17794E";
        ctx.fillRect(p.x, 0, 44, p.gapY - gapH / 2);
        ctx.fillRect(p.x, p.gapY + gapH / 2, 44, canvas.height - (p.gapY + gapH / 2));
        ctx.fillStyle = "#34D399";
        ctx.fillRect(p.x - 3, p.gapY - gapH / 2 - 12, 50, 12);
        ctx.fillRect(p.x - 3, p.gapY + gapH / 2, 50, 12);
      }

      // Feathers
      st.particles = st.particles.map((pt) => ({ ...pt, x: pt.x + pt.vx, y: pt.y + pt.vy, life: pt.life - 0.06 })).filter((pt) => pt.life > 0);
      for (const pt of st.particles) {
        ctx.globalAlpha = pt.life;
        ctx.fillStyle = "#FDE68A";
        ctx.fillRect(pt.x, pt.y, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Bird
      ctx.fillStyle = "#F0B54A";
      ctx.beginPath();
      ctx.arc(78, st.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(83, st.y - 4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0E1A2B";
      ctx.beginPath();
      ctx.arc(84, st.y - 4, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#F97316";
      ctx.fillRect(89, st.y - 1, 9, 5);

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [paused, over, sound, runId]);

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${level}`),
    h("canvas", {
      ref: canvasRef,
      class: "shooter-canvas",
      width: 320,
      height: 460,
      onPointerDown: (e: PointerEvent) => { e.preventDefault(); flap(); },
    }),
    over && h("div", { class: "game-result" },
      h("strong", null, t("gameFinished")),
      h("button", { class: "game-primary", onClick: reset }, t("gameNew")),
    ),
  );
}
