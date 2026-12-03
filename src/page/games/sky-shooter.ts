import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { loseLife, readBest, saveBest, waveEnemyCount } from "./logic";
import type { GameProps } from "./entry";
import { GAME_CONSTANTS } from "../../shared/constants";
type Dot = { x: number; y: number };
export function Game({ t, paused, sound }: GameProps) {
  const ref = useRef<HTMLCanvasElement>(null); const ship = useRef(0.5);
  const [score, setScore] = useState(0); const [best, setBest] = useState(() => readBest("sky-shooter")); const [lives, setLives] = useState<number>(GAME_CONSTANTS.shooterLives); const [wave, setWave] = useState(1); const [enemies, setEnemies] = useState<Dot[]>(() => seed(waveEnemyCount(1))); const [bullets, setBullets] = useState<Dot[]>([]); const [over, setOver] = useState(false);
  const touch = (event: TouchEvent) => { const rect = ref.current?.getBoundingClientRect(); const p = event.touches[0]; if (rect && p) ship.current = Math.max(0.05, Math.min(0.95, (p.clientX - rect.left) / rect.width)); };
  useEffect(() => {
    const canvas = ref.current; const ctx = canvas?.getContext("2d"); if (!canvas || !ctx || over || paused) return;
    let lastShot = 0; let last = 0; let frame = 0;
    const draw = (time: number) => {
      if (time - last < 1000 / GAME_CONSTANTS.shooterFrameCap) { frame = requestAnimationFrame(draw); return; }
      last = time; ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#0E1A2B"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#F0B54A"; ctx.beginPath(); ctx.moveTo(ship.current * canvas.width, canvas.height - 38); ctx.lineTo(ship.current * canvas.width - 13, canvas.height - 8); ctx.lineTo(ship.current * canvas.width + 13, canvas.height - 8); ctx.fill();
      ctx.fillStyle = "#D99A2B"; bullets.forEach((b) => ctx.fillRect(b.x * canvas.width - 2, b.y * canvas.height, 4, 12));
      ctx.fillStyle = "#E8C280"; enemies.forEach((e) => ctx.fillRect(e.x * canvas.width - 9, e.y * canvas.height, 18, 14));
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    const timer = window.setInterval(() => {
      setBullets((old) => { const next = old.filter((bullet) => bullet.y > 0).map((bullet) => ({ ...bullet, y: bullet.y - 0.025 }));
        setEnemies((oldEnemies) => {
          let remaining = oldEnemies.map((enemy) => ({ ...enemy, y: enemy.y + 0.0025 }));
          for (const bullet of next) { const hit = remaining.findIndex((enemy) => Math.abs(enemy.x - bullet.x) < 0.035 && Math.abs(enemy.y - bullet.y) < 0.05); if (hit >= 0) { remaining = remaining.filter((_, index) => index !== hit); setScore((value) => { const scoreValue = value + GAME_CONSTANTS.shooterEnemyPoints; setBest((currentBest) => Math.max(currentBest, saveBest("sky-shooter", scoreValue))); return scoreValue; }); if (sound) beep(); } }
          const passed = remaining.some((enemy) => enemy.y > 0.9); if (passed) { setLives((value) => { const result = loseLife(value); if (result.gameOver) setOver(true); return result.lives; }); remaining = remaining.filter((enemy) => enemy.y <= 0.9); }
          if (remaining.length === 0) { setWave((value) => { const nextWave = value + 1; setEnemies(seed(waveEnemyCount(nextWave))); return nextWave; }); return []; }
          return remaining;
        }); return next;
      });
    }, 50);
    const shooting = window.setInterval(() => { if (Date.now() - lastShot >= GAME_CONSTANTS.shooterFireMs) { lastShot = Date.now(); setBullets((values) => [...values, { x: ship.current, y: 0.87 }]); } }, 40);
    return () => { cancelAnimationFrame(frame); clearInterval(timer); clearInterval(shooting); };
  }, [enemies.length, paused, over, sound]);
  return h("section", { class: "game-play" }, h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLives")}: ${lives} · ${t("gameLevel")}: ${wave}`), h("canvas", { class: "shooter-canvas", width: 320, height: 520, ref, onTouchMove: touch, onPointerMove: (event: PointerEvent) => { const rect = ref.current?.getBoundingClientRect(); if (rect) ship.current = Math.max(0.05, Math.min(0.95, (event.clientX - rect.left) / rect.width)); } }), over && h("strong", { class: "game-result" }, t("gameFinished")));
}
function seed(count: number): Dot[] { return Array.from({ length: count }, (_, index) => ({ x: 0.08 + (index % 7) * 0.14, y: 0.06 + Math.floor(index / 7) * 0.08 })); }
function beep() { try { const context = new AudioContext(); const oscillator = context.createOscillator(); oscillator.connect(context.destination); oscillator.frequency.value = 660; oscillator.start(); oscillator.stop(context.currentTime + 0.03); oscillator.onended = () => void context.close(); } catch { /* Audio is optional. */ } }
