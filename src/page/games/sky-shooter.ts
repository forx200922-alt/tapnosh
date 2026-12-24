import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { loseLife, readBest, saveBest, waveEnemyCount } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";
import { GAME_CONSTANTS } from "../../shared/constants";

type Enemy = { x: number; y: number; hp: number; vx: number; kind: "normal" | "armored" | "scout" };
type Bullet = { x: number; y: number };
type PowerUp = { x: number; y: number; kind: "rapid" | "shield" };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string };
type Star = { x: number; y: number; s: number; sp: number };

function seedWave(wave: number): Enemy[] {
  const count = waveEnemyCount(wave);
  return Array.from({ length: count }, (_, idx) => {
    const armored = wave >= 2 && idx % 5 === 0;
    const scout = wave >= 3 && !armored && idx % 4 === 1;
    return {
      x: 0.1 + (idx % 7) * 0.13,
      y: 0.06 + Math.floor(idx / 7) * 0.075,
      hp: armored ? 2 : 1,
      vx: scout ? (idx % 2 === 0 ? 0.004 : -0.004) : 0,
      kind: armored ? "armored" : scout ? "scout" : "normal",
    };
  });
}

export function Game({ t, paused, sound }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shipRef = useRef(0.5);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("sky-shooter"));
  const [lives, setLives] = useState<number>(GAME_CONSTANTS.shooterLives);
  const [wave, setWave] = useState(1);
  const [over, setOver] = useState(false);
  const [runId, setRunId] = useState(0);

  const stateRef = useRef({
    enemies: seedWave(1),
    bullets: [] as Bullet[],
    powerUps: [] as PowerUp[],
    particles: [] as Particle[],
    stars: Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), s: 1 + Math.random() * 1.8, sp: 0.001 + Math.random() * 0.003 })) as Star[],
    score: 0,
    lives: GAME_CONSTANTS.shooterLives as number,
    wave: 1,
    rapidUntil: 0,
    shieldUntil: 0,
    lastShot: 0,
  });

  const resetGame = (startWave = 1) => {
    stateRef.current = {
      enemies: seedWave(startWave),
      bullets: [],
      powerUps: [],
      particles: [],
      stars: stateRef.current.stars,
      score: 0,
      lives: GAME_CONSTANTS.shooterLives,
      wave: startWave,
      rapidUntil: 0,
      shieldUntil: 0,
      lastShot: 0,
    };
    shipRef.current = 0.5;
    setScore(0);
    setLives(GAME_CONSTANTS.shooterLives);
    setWave(startWave);
    setOver(false);
    setRunId((n) => n + 1);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || over || paused) return;

    let last = 0;
    let frame = 0;

    const burst = (x: number, y: number, color: string) => {
      for (let i = 0; i < 8; i += 1) {
        const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
        stateRef.current.particles.push({ x, y, vx: Math.cos(a) * 0.006, vy: Math.sin(a) * 0.006, life: 1, color });
      }
    };

    const loop = (now: number) => {
      if (now - last < 1000 / GAME_CONSTANTS.shooterFrameCap) {
        frame = requestAnimationFrame(loop);
        return;
      }
      last = now;
      const st = stateRef.current;
      const fireInterval = now < st.rapidUntil ? 130 : GAME_CONSTANTS.shooterFireMs;
      if (now - st.lastShot >= fireInterval) {
        st.lastShot = now;
        st.bullets.push({ x: shipRef.current, y: 0.87 });
        playSfx(sound, "shoot");
      }

      // Move stars
      for (const star of st.stars) {
        star.y += star.sp;
        if (star.y > 1) { star.y = 0; star.x = Math.random(); }
      }

      // Move bullets
      st.bullets = st.bullets.filter((b) => b.y > -0.02).map((b) => ({ ...b, y: b.y - 0.018 }));

      // Move enemies & check hits
      const speedY = 0.0011 + st.wave * 0.00018;
      const nextEnemies: Enemy[] = [];
      for (const enemy of st.enemies) {
        const ex = enemy.x + enemy.vx;
        let evx = enemy.vx;
        if (ex < 0.06 || ex > 0.94) evx = -evx;
        const ey = enemy.y + speedY;

        let hp = enemy.hp;
        for (let bi = st.bullets.length - 1; bi >= 0; bi -= 1) {
          const b = st.bullets[bi];
          if (b && Math.abs(ex - b.x) < 0.042 && Math.abs(ey - b.y) < 0.036) {
            st.bullets.splice(bi, 1);
            hp -= 1;
            break;
          }
        }

        if (hp <= 0) {
          const pts = enemy.kind === "armored" ? 25 : GAME_CONSTANTS.shooterEnemyPoints;
          st.score += pts;
          setScore(st.score);
          setBest((prev) => Math.max(prev, saveBest("sky-shooter", st.score)));
          burst(ex, ey, enemy.kind === "armored" ? "#F0B54A" : "#38BDF8");
          playSfx(sound, "hit");
          if (Math.random() < 0.12) {
            st.powerUps.push({ x: ex, y: ey, kind: Math.random() < 0.5 ? "rapid" : "shield" });
          }
        } else if (ey > 0.9) {
          if (now >= st.shieldUntil) {
            const res = loseLife(st.lives);
            st.lives = res.lives;
            setLives(res.lives);
            playSfx(sound, "over");
            if (res.gameOver) {
              setOver(true);
              return;
            }
          }
        } else {
          nextEnemies.push({ ...enemy, x: ex, y: ey, hp, vx: evx });
        }
      }
      st.enemies = nextEnemies;

      // Power-ups
      st.powerUps = st.powerUps.filter((pu) => {
        pu.y += 0.005;
        if (Math.abs(pu.x - shipRef.current) < 0.07 && Math.abs(pu.y - 0.9) < 0.06) {
          if (pu.kind === "rapid") st.rapidUntil = now + 6000;
          else st.shieldUntil = now + 6000;
          playSfx(sound, "level");
          return false;
        }
        return pu.y < 1;
      });

      if (st.enemies.length === 0) {
        st.wave += 1;
        setWave(st.wave);
        st.enemies = seedWave(st.wave);
        playSfx(sound, "level");
      }

      // Draw
      const w = canvas.width;
      const hPx = canvas.height;
      ctx.fillStyle = "#0B1424";
      ctx.fillRect(0, 0, w, hPx);

      ctx.fillStyle = "rgba(255,255,255,0.55)";
      for (const star of st.stars) ctx.fillRect(star.x * w, star.y * hPx, star.s, star.s);

      // Shield ring
      const sx = shipRef.current * w;
      if (now < st.shieldUntil) {
        ctx.strokeStyle = "#34D399";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, hPx - 24, 24, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Ship + thruster
      ctx.fillStyle = now < st.rapidUntil ? "#38BDF8" : "#F0B54A";
      ctx.beginPath();
      ctx.moveTo(sx, hPx - 42);
      ctx.lineTo(sx - 15, hPx - 10);
      ctx.lineTo(sx, hPx - 17);
      ctx.lineTo(sx + 15, hPx - 10);
      ctx.closePath();
      ctx.fill();

      // Bullets
      ctx.fillStyle = now < st.rapidUntil ? "#7DD3FC" : "#FDE68A";
      for (const b of st.bullets) ctx.fillRect(b.x * w - 2, b.y * hPx, 4, 12);

      // Enemies
      for (const e of st.enemies) {
        ctx.fillStyle = e.kind === "armored" ? (e.hp > 1 ? "#F59E0B" : "#FDE68A") : e.kind === "scout" ? "#FB7185" : "#E8C280";
        ctx.beginPath();
        ctx.roundRect(e.x * w - 11, e.y * hPx - 8, 22, 16, 5);
        ctx.fill();
      }

      // Power-ups
      for (const pu of st.powerUps) {
        ctx.fillStyle = pu.kind === "rapid" ? "#38BDF8" : "#34D399";
        ctx.beginPath();
        ctx.arc(pu.x * w, pu.y * hPx, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Particles
      st.particles = st.particles
        .map((p) => ({ ...p, x: p.x + p.vx, y: p.y + p.vy, life: p.life - 0.06 }))
        .filter((p) => p.life > 0);
      for (const p of st.particles) {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x * w - 2, p.y * hPx - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [over, paused, sound, runId]);

  const moveShip = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) shipRef.current = Math.max(0.06, Math.min(0.94, (clientX - rect.left) / rect.width));
  };

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLives")}: ${lives} · ${t("gameLevel")}: ${wave}`),
    h("div", { class: "game-controls" }, ...([1, 2, 3] as const).map((lvl) =>
      h("button", { key: lvl, class: `game-secondary${wave === lvl ? " selected" : ""}`, onClick: () => resetGame(lvl) }, `${t("gameLevel")} ${lvl}`),
    )),
    h("canvas", {
      ref: canvasRef,
      class: "shooter-canvas",
      width: 320,
      height: 500,
      onTouchMove: (e: TouchEvent) => { const p = e.touches[0]; if (p) moveShip(p.clientX); },
      onPointerMove: (e: PointerEvent) => moveShip(e.clientX),
    }),
    over && h("div", { class: "game-result" },
      h("strong", null, t("gameFinished")),
      h("button", { class: "game-primary", onClick: () => resetGame(1) }, t("gameNew")),
    ),
  );
}
