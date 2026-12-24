// Adapted from MIT-licensed 3D runner mechanics (toprak1919/cube-runner style)
import { h } from "preact";
import { UiIcon } from "../../shared/ui-icon";
import { useEffect, useRef, useState } from "preact/hooks";
import { readBest, saveBest } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

type Obstacle = { lane: number; z: number; kind: "wall" | "coin" };

export function Game({ t, paused, sound }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("tunnel-dash"));
  const [level, setLevel] = useState(1);
  const [over, setOver] = useState(false);
  const [runId, setRunId] = useState(0);

  const stRef = useRef({
    lane: 1,
    targetX: 0,
    curX: 0,
    jumpY: 0,
    jumpVy: 0,
    obstacles: [] as Obstacle[],
    score: 0,
    dist: 0,
    spawnTimer: 0,
  });
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const steer = (dl: number) => {
    if (paused || over) return;
    stRef.current.lane = Math.max(0, Math.min(2, stRef.current.lane + dl));
    stRef.current.targetX = (stRef.current.lane - 1) * 0.9;
    playSfx(sound, "flip");
  };

  const jump = () => {
    if (paused || over) return;
    if (stRef.current.jumpY <= 0.01) {
      stRef.current.jumpVy = 0.22;
      playSfx(sound, "jump");
    }
  };

  const reset = () => {
    stRef.current = { lane: 1, targetX: 0, curX: 0, jumpY: 0, jumpVy: 0, obstacles: [], score: 0, dist: 0, spawnTimer: 0 };
    setScore(0);
    setLevel(1);
    setOver(false);
    setRunId((n) => n + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); steer(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); steer(1); }
      else if (e.key === "ArrowUp" || e.key === " ") { e.preventDefault(); jump(); }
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
      const lvl = Math.floor(st.score / 150) + 1;
      const speed = 0.045 + Math.min(0.055, (lvl - 1) * 0.008);

      st.curX += (st.targetX - st.curX) * 0.22;
      if (st.jumpY > 0 || st.jumpVy > 0) {
        st.jumpY += st.jumpVy;
        st.jumpVy -= 0.014;
        if (st.jumpY <= 0) { st.jumpY = 0; st.jumpVy = 0; }
      }

      st.dist += speed * 10;
      if (st.dist >= 1) {
        const pts = Math.floor(st.dist);
        st.dist -= pts;
        st.score += pts;
        const newLvl = Math.floor(st.score / 150) + 1;
        if (newLvl > lvl) playSfx(sound, "level");
        setLevel(newLvl);
        setScore(st.score);
        setBest((b) => Math.max(b, saveBest("tunnel-dash", st.score)));
      }

      st.spawnTimer += 1;
      if (st.spawnTimer >= Math.max(18, 36 - lvl * 2)) {
        st.spawnTimer = 0;
        const lane = Math.floor(Math.random() * 3);
        const kind = Math.random() < 0.32 ? "coin" : "wall";
        st.obstacles.push({ lane, z: 6.5, kind });
      }

      const nextObs: Obstacle[] = [];
      for (const obs of st.obstacles) {
        obs.z -= speed * 2.2;
        if (obs.z < 0.72 && obs.z > 0.32) {
          const obsX = (obs.lane - 1) * 0.9;
          if (Math.abs(obsX - st.curX) < 0.48) {
            if (obs.kind === "coin") {
              st.score += 25;
              setScore(st.score);
              setBest((b) => Math.max(b, saveBest("tunnel-dash", st.score)));
              playSfx(sound, "eat");
              continue;
            }
            if (st.jumpY < 0.45) {
              setOver(true);
              playSfx(sound, "over");
              return;
            }
          }
        }
        if (obs.z > 0.15) nextObs.push(obs);
      }
      st.obstacles = nextObs;

      // 3D perspective render
      const w = canvas.width;
      const hPx = canvas.height;
      const vpX = w / 2;
      const vpY = hPx * 0.36;

      ctx.fillStyle = "#091220";
      ctx.fillRect(0, 0, w, hPx);

      // Perspective corridor floor & lane dividers
      ctx.strokeStyle = "rgba(240, 181, 74, 0.32)";
      ctx.lineWidth = 2;
      for (const lx of [-1.45, -0.48, 0.48, 1.45]) {
        ctx.beginPath();
        ctx.moveTo(vpX + lx * 14, vpY);
        ctx.lineTo(vpX + lx * 115, hPx);
        ctx.stroke();
      }

      // Moving depth rings
      const phase = (st.score * 0.08) % 1;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
      for (let i = 1; i <= 7; i += 1) {
        const z = i - phase;
        const scale = 1 / Math.max(0.3, z);
        const y = vpY + scale * (hPx - vpY) * 0.85;
        const halfW = scale * 165;
        ctx.beginPath();
        ctx.moveTo(vpX - halfW, y);
        ctx.lineTo(vpX + halfW, y);
        ctx.stroke();
      }

      // Draw obstacles far-to-near
      const sorted = [...st.obstacles].sort((a, b) => b.z - a.z);
      for (const obs of sorted) {
        const sc = 1 / Math.max(0.35, obs.z);
        const sx = vpX + ((obs.lane - 1) * 0.9) * sc * 95;
        const sy = vpY + sc * (hPx - vpY) * 0.82;
        const size = sc * 42;
        if (obs.kind === "coin") {
          ctx.fillStyle = "#F0B54A";
          ctx.beginPath();
          ctx.arc(sx, sy - size * 0.5, size * 0.34, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "#FB7185";
          ctx.fillRect(sx - size * 0.55, sy - size * 0.9, size * 1.1, size * 0.9);
          ctx.fillStyle = "#E11D48";
          ctx.fillRect(sx - size * 0.55, sy - size * 0.9, size * 1.1, size * 0.2);
        }
      }

      // Player 3D cube
      const px = vpX + st.curX * 95;
      const py = hPx - 46 - st.jumpY * 95;
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath();
      ctx.ellipse(px, hPx - 36, 20, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#38BDF8";
      ctx.fillRect(px - 18, py - 24, 36, 26);
      ctx.fillStyle = "#7DD3FC";
      ctx.fillRect(px - 18, py - 30, 36, 8);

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
      height: 440,
      onTouchStart: (e: TouchEvent) => { const p = e.touches[0]; if (p) touchRef.current = { x: p.clientX, y: p.clientY }; },
      onTouchEnd: (e: TouchEvent) => {
        const s = touchRef.current; const p = e.changedTouches[0]; if (!s || !p) return;
        const dx = p.clientX - s.x; const dy = p.clientY - s.y;
        if (Math.abs(dx) < 16 && Math.abs(dy) < 16) jump();
        else if (Math.abs(dx) > Math.abs(dy)) steer(dx > 0 ? 1 : -1);
        else if (dy < -16) jump();
        touchRef.current = null;
      },
    }),
    h("div", { class: "game-controls" },
      h("button", { onClick: () => steer(-1), "aria-label": t("gameLeft") }, h(UiIcon, { name: "arrow-left", size: 22 })),
      h("button", { onClick: jump, "aria-label": t("gameUp") }, h(UiIcon, { name: "arrow-up", size: 22 })),
      h("button", { onClick: () => steer(1), "aria-label": t("gameRight") }, h(UiIcon, { name: "arrow-right", size: 22 })),
    ),
    over && h("div", { class: "game-result" },
      h("strong", null, t("gameFinished")),
      h("button", { class: "game-primary", onClick: reset }, t("gameNew")),
    ),
  );
}
