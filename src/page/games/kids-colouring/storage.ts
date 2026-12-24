import { z } from "zod";
import { COLOURING_GALLERY_MAX, COLOURING_SPECIAL_FILLS } from "../../../shared/constants";
import type { FillCommand, FillState } from "./logic";

const FillSchema = z.union([z.string().regex(/^#[0-9a-fA-F]{6}$/), z.enum(COLOURING_SPECIAL_FILLS)]);
const StorageSchema = z.record(z.string().regex(/^r\d+$/), FillSchema);
const prefix = "tapnosh-colouring-v1:";
const GallerySchema = z.array(z.object({ id: z.string(), updatedAt: z.number().int().nonnegative() })).max(COLOURING_GALLERY_MAX);
const galleryKey = prefix + "gallery";
const CommandSchema = z.tuple([z.string().regex(/^r\d+$/), FillSchema.nullable(), FillSchema.nullable()]);
const HistorySchema = z.strictObject({ snapshot: StorageSchema, undo: z.array(CommandSchema).max(20_000), redo: z.array(CommandSchema).max(20_000) });
const pack = (command: FillCommand): z.infer<typeof CommandSchema> => [command.regionId, command.before, command.after];
const unpack = (command: z.infer<typeof CommandSchema>): FillCommand => ({ regionId: command[0], before: command[1], after: command[2] });
export function readGallery(): Array<{ id: string; updatedAt: number }> {
  try { return GallerySchema.parse(JSON.parse(localStorage.getItem(galleryKey) ?? "[]")); } catch { return []; }
}
export function readFills(id: string): Record<string, string> {
  try { return StorageSchema.parse(JSON.parse(localStorage.getItem(prefix + id) ?? "{}")); } catch { return {}; }
}
export function saveFills(id: string, fills: Record<string, string>): "saved" | "full" | "unavailable" {
  try {
    const safe = StorageSchema.parse(fills);
    const gallery = readGallery().filter((item) => item.id !== id);
    if (Object.keys(safe).length === 0) {
      localStorage.removeItem(prefix + id);
      localStorage.setItem(galleryKey, JSON.stringify(gallery));
      return "saved";
    }
    if (gallery.length >= COLOURING_GALLERY_MAX) return "full";
    localStorage.setItem(prefix + id, JSON.stringify(safe));
    gallery.push({ id, updatedAt: Date.now() });
    localStorage.setItem(galleryKey, JSON.stringify(gallery));
    return "saved";
  } catch { return "unavailable"; }
}
export function readState(id: string): FillState {
  const fills = readFills(id);
  try {
    const history = HistorySchema.parse(JSON.parse(localStorage.getItem(prefix + id + ":history") ?? "null"));
    if (JSON.stringify(history.snapshot) === JSON.stringify(fills)) return { fills, undo: history.undo.map(unpack), redo: history.redo.map(unpack) };
  } catch { /* Missing or unavailable history does not lose the picture. */ }
  return { fills, undo: [], redo: [] };
}
export function saveState(id: string, state: FillState): "saved" | "full" | "unavailable" {
  const result = saveFills(id, state.fills);
  if (result !== "saved") return result;
  try { localStorage.setItem(prefix + id + ":history", JSON.stringify({ snapshot: state.fills, undo: state.undo.map(pack), redo: state.redo.map(pack) })); } catch { /* Undo is optional when storage is full. */ }
  return result;
}
export function removeFills(id: string): void {
  try { localStorage.removeItem(prefix + id); localStorage.removeItem(prefix + id + ":history"); localStorage.setItem(galleryKey, JSON.stringify(readGallery().filter((item) => item.id !== id))); } catch { /* Storage is optional. */ }
}
