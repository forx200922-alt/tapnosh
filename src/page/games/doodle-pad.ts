import { h } from "preact";
import { UiIcon } from "../../shared/ui-icon";
import { useEffect, useRef, useState } from "preact/hooks";
import { GAME_CONSTANTS } from "../../shared/constants";
import { touchXY } from "./kids-utils";
import type { GameProps } from "./entry";

const COLORS = ["#0E1A2B", "#D99A2B", "#F0B54A", "#17794E", "#B03225", "#263140"] as const;
const SIZES = [5, 12, 22] as const;
const CHALLENGES = ["doodleChallengeMeal", "doodleChallengeRobot", "doodleChallengeGarden"] as const;
type Snapshot = ImageData;

export function Game({ t }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null); const drawing = useRef(false);
  const undoStack = useRef<Snapshot[]>([]); const redoStack = useRef<Snapshot[]>([]);
  const [color, setColor] = useState<string>(COLORS[0]); const [size, setSize] = useState<number>(SIZES[1]);
  const [erase, setErase] = useState(false); const [confirm, setConfirm] = useState(false);
  const [rush, setRush] = useState(false); const [seconds, setSeconds] = useState<number>(GAME_CONSTANTS.doodleRushSeconds);
  const [challenge, setChallenge] = useState<(typeof CHALLENGES)[number]>(CHALLENGES[0]);
  const [, refreshHistory] = useState(0);
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ratio = Math.min(devicePixelRatio || 1, 2); const bounds = canvas.getBoundingClientRect();
    canvas.width = Math.round(bounds.width * ratio); canvas.height = Math.round(bounds.height * ratio);
    const ctx = canvas.getContext("2d"); if (ctx) { ctx.scale(ratio, ratio); ctx.lineCap = "round"; ctx.lineJoin = "round"; }
  }, []);
  useEffect(() => {
    if (!rush) return;
    const timer = window.setInterval(() => setSeconds((value) => {
      if (value <= 1) { window.clearInterval(timer); setRush(false); return 0; }
      return value - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [rush]);
  const context = () => canvasRef.current?.getContext("2d") ?? null;
  const snapshot = () => { const canvas = canvasRef.current; const ctx = context(); return canvas && ctx ? ctx.getImageData(0, 0, canvas.width, canvas.height) : null; };
  const restore = (image: Snapshot | undefined) => { const ctx = context(); if (ctx && image) ctx.putImageData(image, 0, 0); };
  const start = (event: PointerEvent) => {
    const canvas = canvasRef.current; const ctx = context(); if (!canvas || !ctx) return;
    const before = snapshot(); if (before) undoStack.current.push(before); redoStack.current = [];
    drawing.current = true; canvas.setPointerCapture(event.pointerId); const point = touchXY(event, canvas);
    ctx.beginPath(); ctx.moveTo(point.x, point.y); ctx.strokeStyle = erase ? "#FFFFFF" : color; ctx.lineWidth = size;
  };
  const draw = (event: PointerEvent) => {
    const canvas = canvasRef.current; const ctx = context(); if (!drawing.current || !canvas || !ctx) return;
    const point = touchXY(event, canvas); ctx.lineTo(point.x, point.y); ctx.stroke();
  };
  const finish = () => { drawing.current = false; refreshHistory((value) => value + 1); };
  const undo = () => { const before = undoStack.current.pop(); const current = snapshot(); if (current) redoStack.current.push(current); if (before) restore(before); refreshHistory((value) => value + 1); };
  const redo = () => { const next = redoStack.current.pop(); const current = snapshot(); if (current) undoStack.current.push(current); if (next) restore(next); refreshHistory((value) => value + 1); };
  const clear = () => { const canvas = canvasRef.current; const ctx = context(); if (!canvas || !ctx) return; const before = snapshot(); if (before) undoStack.current.push(before); redoStack.current = []; ctx.clearRect(0, 0, canvas.width, canvas.height); setConfirm(false); refreshHistory((value) => value + 1); };
  const save = () => { const canvas = canvasRef.current; if (!canvas) return; canvas.toBlob((blob) => { if (!blob) return; const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "tapnosh-doodle.png"; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }, "image/png"); };
  const startRush = () => { setChallenge(CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)] ?? CHALLENGES[0]); setSeconds(GAME_CONSTANTS.doodleRushSeconds); setRush(true); };
  return h("section", { class: "game-play doodle-game" },
    h("canvas", { class: "doodle-canvas", ref: canvasRef, onPointerDown: start, onPointerMove: draw, onPointerUp: finish, onPointerCancel: finish, "aria-label": t("gameDoodleCanvas") }),
    h("div", { class: "color-palette", role: "group", "aria-label": t("gameDoodleColors") }, ...COLORS.map((value, index) => h("button", { key: value, class: color === value && !erase ? "selected" : "", style: { background: value }, onClick: () => { setColor(value); setErase(false); }, "aria-label": t(`gameColor${index + 1}`), "aria-pressed": color === value && !erase })), h("button", { class: erase ? "selected" : "", onClick: () => setErase(true), "aria-label": t("gameEraser"), "aria-pressed": erase }, h(UiIcon, { name: "eraser", size: 20 }))),
    h("div", { class: "game-controls" }, ...SIZES.map((value, index) => h("button", { class: size === value ? "selected" : "game-secondary", onClick: () => setSize(value), key: value, "aria-label": t(`gameBrush${index + 1}`), "aria-pressed": size === value }, h(UiIcon, { name: "brush", size: [12, 18, 24][index] ?? 18 })))),
    h("div", { class: "game-controls" }, h("button", { class: "game-secondary", disabled: undoStack.current.length === 0, onClick: undo }, t("gameUndo")), h("button", { class: "game-secondary", disabled: redoStack.current.length === 0, onClick: redo }, t("gameRedo")), h("button", { class: "game-secondary", onClick: () => setConfirm(true) }, t("gameClear")), h("button", { class: "game-primary", onClick: save }, t("gameSaveImage"))),
    h("div", { class: "doodle-rush" }, rush ? h("p", { role: "timer" }, `${t(challenge)} · ${seconds}s`) : h("button", { class: "game-secondary", onClick: startRush }, t("gameStartChallenge")), seconds === 0 && h("p", { role: "status" }, t("gameRushComplete"))),
    confirm && h("div", { class: "game-confirm", role: "dialog", "aria-modal": "true" }, h("p", null, t("gameClearConfirm")), h("button", { class: "game-primary", onClick: clear }, t("gameClear")), h("button", { class: "game-secondary", onClick: () => setConfirm(false) }, t("cancel"))),
  );
}
