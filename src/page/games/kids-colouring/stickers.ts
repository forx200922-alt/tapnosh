import { z } from "zod";
import { COLOURING_STICKER_MAX } from "../../../shared/constants";

export const StickerKindSchema = z.enum(["star", "heart", "pizza", "fish"]);
export type StickerKind = z.infer<typeof StickerKindSchema>;
const StickerSchema = z.strictObject({ id: z.string().uuid(), kind: StickerKindSchema, x: z.number().min(0).max(600), y: z.number().min(0).max(600), scale: z.number().min(0.4).max(3), rotation: z.number().min(-360).max(360) });
export type Sticker = z.infer<typeof StickerSchema>;
const StickersSchema = z.array(StickerSchema).max(COLOURING_STICKER_MAX);
const key = (id: string) => `tapnosh-colouring-v1:${id}:stickers`;

export function readStickers(id: string): Sticker[] {
  try { return StickersSchema.parse(JSON.parse(localStorage.getItem(key(id)) ?? "[]")); } catch { return []; }
}
export function saveStickers(id: string, stickers: readonly Sticker[]): boolean {
  try { localStorage.setItem(key(id), JSON.stringify(StickersSchema.parse(stickers))); return true; } catch { return false; }
}
export function removeStickers(id: string): void {
  try { localStorage.removeItem(key(id)); } catch { /* Device storage is optional. */ }
}
export function placeSticker(stickers: readonly Sticker[], kind: StickerKind, x: number, y: number, id = crypto.randomUUID()): Sticker[] {
  if (stickers.length >= COLOURING_STICKER_MAX) return [...stickers];
  return [...stickers, StickerSchema.parse({ id, kind, x: Math.max(0, Math.min(600, x)), y: Math.max(0, Math.min(600, y)), scale: 1, rotation: 0 })];
}
export function moveSticker(stickers: readonly Sticker[], id: string, x: number, y: number): Sticker[] {
  return stickers.map((sticker) => sticker.id === id ? { ...sticker, x: Math.max(0, Math.min(600, x)), y: Math.max(0, Math.min(600, y)) } : sticker);
}
export function transformSticker(stickers: readonly Sticker[], id: string, scale: number, rotation: number): Sticker[] {
  return stickers.map((sticker) => sticker.id === id ? { ...sticker, scale: Math.max(0.4, Math.min(3, scale)), rotation: Math.max(-360, Math.min(360, rotation)) } : sticker);
}

export function renderStickers(svg: SVGSVGElement, stickers: readonly Sticker[], selectedId: string | null, label: (key: string) => string): void {
  let layer = svg.querySelector<SVGGElement>("#colour-stickers");
  if (!layer) {
    layer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    layer.id = "colour-stickers";
    svg.appendChild(layer);
  }
  layer.replaceChildren();
  for (const sticker of stickers) {
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.dataset.stickerId = sticker.id;
    group.setAttribute("transform", `translate(${sticker.x} ${sticker.y}) rotate(${sticker.rotation}) scale(${sticker.scale})`);
    group.setAttribute("role", "button");
    group.setAttribute("tabindex", "0");
    group.setAttribute("aria-label", label(`colourSticker${sticker.kind}`));
    if (selectedId === sticker.id) group.classList.add("colour-sticker-selected");
    const image = document.createElementNS("http://www.w3.org/2000/svg", "image");
    image.setAttribute("href", `/page/icons8/color/stickers/${sticker.kind}.png`);
    image.setAttribute("x", "-32");
    image.setAttribute("y", "-32");
    image.setAttribute("width", "64");
    image.setAttribute("height", "64");
    image.setAttribute("preserveAspectRatio", "xMidYMid meet");
    group.appendChild(image);
    layer.appendChild(group);
  }
}
