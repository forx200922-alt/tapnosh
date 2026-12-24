import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { z } from "zod";
import { GAME_CONSTANTS, IMAGE_LIMITS } from "../../shared/constants";
import { isSolvablePuzzle, shufflePuzzleForSize, type Cell } from "./logic";
import type { GameProps } from "./entry";
const PhotoFileSchema = z.strictObject({ type: z.enum(["image/jpeg", "image/png", "image/webp"]), size: z.number().int().positive().max(IMAGE_LIMITS.originalBytes) });
function loadBest(size: number): number | null { try { const value = Number(localStorage.getItem(`tapnosh.puzzle.best.${size}`)); return Number.isInteger(value) && value > 0 ? value : null; } catch { return null; } }
function saveBest(size: number, moves: number): void { const prior = loadBest(size); if (prior === null || moves < prior) try { localStorage.setItem(`tapnosh.puzzle.best.${size}`, String(moves)); } catch { /* Personal best is optional. */ } }
function solved(size: number): Cell[] { return [...Array.from({ length: size * size - 1 }, (_, index) => index + 1), null]; }
function shuffled(size: number): Cell[] { const board = shufflePuzzleForSize(size); return isSolvablePuzzle(board, size) ? board : solved(size); }
async function preparePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file); const side = Math.min(bitmap.width, bitmap.height); const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 512;
  const context = canvas.getContext("2d"); if (!context) throw new Error("canvas_unavailable");
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height); bitmap.close();
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("photo_encode_failed")), "image/webp", IMAGE_LIMITS.quality));
}

export function Game({ t, puzzlePhoto, photos }: GameProps) {
  const [size, setSize] = useState<number>(GAME_CONSTANTS.puzzleGrid); const [board, setBoard] = useState<Cell[]>(() => shuffled(GAME_CONSTANTS.puzzleGrid));
  const [moves, setMoves] = useState(0); const [seconds, setSeconds] = useState(0); const [peek, setPeek] = useState(false); const [photoIndex, setPhotoIndex] = useState(0);
  const [customPhoto, setCustomPhoto] = useState<string | null>(null); const [photoError, setPhotoError] = useState(""); const [won, setWon] = useState(false);
  const dragStart = useRef<number | null>(null); const suppressClick = useRef(false);
  useEffect(() => { const timer = peek ? window.setTimeout(() => setPeek(false), GAME_CONSTANTS.puzzlePeekMs) : undefined; return () => { if (timer !== undefined) clearTimeout(timer); }; }, [peek]);
  useEffect(() => { if (moves === 0 || won) return; const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000); return () => window.clearInterval(timer); }, [moves, won]);
  useEffect(() => () => { if (customPhoto) URL.revokeObjectURL(customPhoto); }, [customPhoto]);
  const restaurantPictures = [puzzlePhoto, ...photos].filter((value): value is string => value !== null).slice(0, 6);
  const pictureOptions = [...new Set(restaurantPictures)];
  const picture = customPhoto ?? (navigator.onLine ? pictureOptions[photoIndex] : undefined);
  const move = (index: number) => {
    if (won) return;
    const blank = board.indexOf(null); const adjacent = Math.abs(Math.floor(index / size) - Math.floor(blank / size)) + Math.abs(index % size - blank % size) === 1;
    if (!adjacent || board[index] === null) return;
    const next = [...board]; [next[index], next[blank]] = [next[blank] ?? null, next[index] ?? null];
    setBoard(next); setMoves((value) => value + 1);
    if (next.every((value, nextIndex) => value === solved(size)[nextIndex])) { setWon(true); saveBest(size, moves + 1); }
  };
  const restart = (nextSize = size) => { setSize(nextSize); setBoard(shuffled(nextSize)); setMoves(0); setSeconds(0); setPeek(false); setWon(false); };
  const choosePhoto = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement; const file = input.files?.[0]; input.value = ""; if (!file) return;
    const parsed = PhotoFileSchema.safeParse({ type: file.type, size: file.size });
    if (!parsed.success) { setPhotoError(t("gamePuzzlePhotoError")); return; }
    try { const blob = await preparePhoto(file); const url = URL.createObjectURL(blob); setCustomPhoto(url); setPhotoIndex(0); setPhotoError(""); restart(); }
    catch { setPhotoError(t("gamePuzzlePhotoError")); }
  };
  const pointerDown = (event: PointerEvent) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-piece-index]");
    dragStart.current = button ? Number(button.dataset.pieceIndex) : null;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };
  const pointerUp = (event: PointerEvent) => {
    const from = dragStart.current; dragStart.current = null; if (from === null) return;
    const grid = event.currentTarget as HTMLDivElement;
    const target = grid.ownerDocument.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>("button[data-piece-index]");
    const to = target ? Number(target.dataset.pieceIndex) : null;
    if (to !== null && to !== from) { suppressClick.current = true; move(to); window.setTimeout(() => { suppressClick.current = false; }, 0); }
  };
  const keyboardMove = (event: KeyboardEvent) => {
    const blank = board.indexOf(null); const target = event.key === "ArrowUp" ? blank + size : event.key === "ArrowDown" ? blank - size : event.key === "ArrowLeft" && blank % size < size - 1 ? blank + 1 : event.key === "ArrowRight" && blank % size > 0 ? blank - 1 : null;
    if (target !== null && target >= 0 && target < size * size && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) { event.preventDefault(); move(target); }
  };
  return h("section", { class: "game-play puzzle-game" },
    h("div", { class: "game-controls puzzle-sizes", role: "group", "aria-label": t("gamePuzzleSize") }, ...GAME_CONSTANTS.puzzleGridOptions.map((value) => h("button", { class: size === value ? "selected" : "game-secondary", "aria-pressed": size === value, key: value, onClick: () => restart(value) }, `${value}×${value}`))),
    h("div", { class: "picture-choose" }, ...(navigator.onLine ? pictureOptions : []).map((value, index) => h("button", { class: !customPhoto && photoIndex === index ? "selected" : "", onClick: () => { setCustomPhoto(null); setPhotoIndex(index); restart(); }, key: value, "aria-label": t("gamePickPicture") }, h("img", { src: value, alt: "" }))), h("label", { class: "game-secondary puzzle-photo-label" }, t("gameUsePhoto"), h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", onChange: (event: Event) => void choosePhoto(event), "aria-label": t("gameUsePhoto") }))),
    photoError && h("p", { class: "feedback-error", role: "alert" }, photoError),
    h("p", { class: "game-stats" }, `${t("gameMoves")}: ${moves} · ${t("gameTime")}: ${seconds}s · ${t("gameBest")}: ${loadBest(size) ?? "—"}`),
    h("div", { class: `puzzle-grid${peek ? " peek" : ""}`, style: { gridTemplateColumns: `repeat(${size}, min(21vw, ${Math.floor(400 / size)}px))`, gridTemplateRows: `repeat(${size}, min(21vw, ${Math.floor(400 / size)}px))`, backgroundImage: peek && picture ? `url(${picture})` : "none", backgroundSize: "100% 100%" }, onPointerDown: pointerDown, onPointerUp: pointerUp, onKeyDown: keyboardMove, tabIndex: 0, "aria-label": t("gamePuzzleBoard") }, ...board.map((value, index) => {
      const tile = peek ? index + 1 : value; const cellPercent = size > 1 ? 100 / (size - 1) : 0;
      return h("button", { class: `puzzle-piece ${value === null ? "empty" : ""}`, key: `${size}-${index}`, type: "button", disabled: value === null || won, "data-piece-index": index, "aria-label": value === null ? t("gamePuzzleEmpty") : t("gamePuzzleTile", { number: String(value) }), style: tile !== null && picture ? { backgroundImage: `url(${picture})`, backgroundSize: `${size * 100}% ${size * 100}%`, backgroundPosition: `${((tile - 1) % size) * cellPercent}% ${Math.floor((tile - 1) / size) * cellPercent}%` } : undefined, onClick: () => { if (!suppressClick.current) move(index); } }, (peek && picture) || value === null ? "" : value);
    })),
    won && h("strong", { class: "game-result", role: "status" }, t("gamePuzzleWon")),
    h("div", { class: "game-controls" }, h("button", { class: "game-secondary", onClick: () => setPeek(true) }, t("gamePeek")), h("button", { class: "game-primary", onClick: () => restart() }, t("gameNew"))),
  );
}
