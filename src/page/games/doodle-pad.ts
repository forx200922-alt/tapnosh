import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { touchXY } from "./kids-utils";
import type { GameProps } from "./entry";
const DOODLE_COLORS = ["#0E1A2B", "#D99A2B", "#F0B54A", "#17794E", "#B03225", "#263140"] as const;
const SIZES = [5, 12, 22] as const;
export function Game({ t }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null); const drawing = useRef(false); const [color, setColor] = useState<string>(DOODLE_COLORS[0]); const [size, setSize] = useState<number>(SIZES[1]); const [erase, setErase] = useState(false); const [confirm, setConfirm] = useState(false);
  useEffect(() => { const canvas = canvasRef.current; if (!canvas) return; const ratio = Math.min(devicePixelRatio || 1, 2); const bounds = canvas.getBoundingClientRect(); canvas.width = Math.round(bounds.width * ratio); canvas.height = Math.round(bounds.height * ratio); const ctx = canvas.getContext("2d"); if (ctx) { ctx.scale(ratio, ratio); ctx.lineCap = "round"; ctx.lineJoin = "round"; } }, []);
  const start = (event: PointerEvent) => { const canvas = canvasRef.current; const ctx = canvas?.getContext("2d"); if (!canvas || !ctx) return; drawing.current = true; canvas.setPointerCapture(event.pointerId); const p = touchXY(event, canvas); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
  const draw = (event: PointerEvent) => { const canvas = canvasRef.current; const ctx = canvas?.getContext("2d"); if (!drawing.current || !canvas || !ctx) return; const p = touchXY(event, canvas); ctx.strokeStyle = erase ? "#FFFFFF" : color; ctx.lineWidth = size; ctx.lineTo(p.x, p.y); ctx.stroke(); };
  return h("section", { class: "game-play doodle-game" }, h("canvas", { class: "doodle-canvas", ref: canvasRef, onPointerDown: start, onPointerMove: draw, onPointerUp: () => { drawing.current = false; }, onPointerCancel: () => { drawing.current = false; } }),
    h("div", { class: "color-palette" }, ...DOODLE_COLORS.map((value) => h("button", { key: value, class: color === value && !erase ? "selected" : "", style: { background: value }, onClick: () => { setColor(value); setErase(false); }, "aria-label": t("gameDoodle") })), h("button", { class: erase ? "selected" : "", onClick: () => setErase(true) }, "⌫")),
    h("div", { class: "game-controls" }, ...SIZES.map((value) => h("button", { class: size === value ? "selected" : "", onClick: () => setSize(value), key: value, "aria-label": t("gameDoodle") }, "●")), h("button", { class: "game-secondary", onClick: () => setConfirm(true) }, t("gameClear"))),
    confirm && h("div", { class: "game-confirm" }, h("p", null, t("gameClearConfirm")), h("button", { class: "game-primary", onClick: () => { const canvas = canvasRef.current; canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height); setConfirm(false); } }, t("gameClear")), h("button", { class: "game-secondary", onClick: () => setConfirm(false) }, t("cancel"))),
  );
}
