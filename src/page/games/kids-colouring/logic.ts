import { dayKey, dayNumber } from "../../../shared/time";
import { COLOURING_PALETTE, COLOURING_REWARD_VARIETY } from "../../../shared/constants";

export type FillCommand = { regionId: string; before: string | null; after: string | null };
export type FillState = { fills: Record<string, string>; undo: FillCommand[]; redo: FillCommand[] };
export const emptyFillState = (): FillState => ({ fills: {}, undo: [], redo: [] });

export function applyFill(state: FillState, regionId: string, color: string | null): FillState {
  const before = state.fills[regionId] ?? null;
  if (before === color) return state;
  const fills = { ...state.fills };
  if (color === null) delete fills[regionId]; else fills[regionId] = color;
  return { fills, undo: [...state.undo, { regionId, before, after: color }], redo: [] };
}

export function undoFill(state: FillState): FillState {
  const command = state.undo.at(-1);
  if (!command) return state;
  const fills = { ...state.fills };
  if (command.before === null) delete fills[command.regionId]; else fills[command.regionId] = command.before;
  return { fills, undo: state.undo.slice(0, -1), redo: [...state.redo, command] };
}

export function redoFill(state: FillState): FillState {
  const command = state.redo.at(-1);
  if (!command) return state;
  const fills = { ...state.fills };
  if (command.after === null) delete fills[command.regionId]; else fills[command.regionId] = command.after;
  return { fills, undo: [...state.undo, command], redo: state.redo.slice(0, -1) };
}

export function numberMatches(suggested: number, chosen: number): boolean { return suggested === chosen; }
export function rewardStars(fills: Record<string, string>, count: number): number {
  const filled = Object.keys(fills).length;
  if (filled < count || count === 0) return 0;
  const variety = new Set(Object.values(fills)).size;
  return variety >= COLOURING_REWARD_VARIETY.threeStars ? 3 : variety >= COLOURING_REWARD_VARIETY.twoStars ? 2 : 1;
}
export function challengeMet(fills: Record<string, string>, count: number): boolean {
  const warm = new Set<string>([COLOURING_PALETTE[0], COLOURING_PALETTE[1], COLOURING_PALETTE[2], COLOURING_PALETTE[8], COLOURING_PALETTE[9], COLOURING_PALETTE[10]]);
  return Object.keys(fills).length === count && Object.values(fills).every((color) => warm.has(color));
}
export function dailyPictureId(ids: readonly string[], at: Date): string {
  if (ids.length === 0) throw new RangeError("At least one picture is required");
  const selected = ids[((dayNumber(dayKey(at)) % ids.length) + ids.length) % ids.length];
  if (selected === undefined) throw new RangeError("Picture index is unavailable");
  return selected;
}
