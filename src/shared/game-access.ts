import { z } from "zod";
import { ADULT_GAME_KEYS, DEFAULT_PREMIUM_GAMES, KIDS_GAME_KEYS, type AdultGameKey } from "./constants";
import type { AccountPacks } from "./blocks";

export const GamesEnabledSchema = z.array(z.enum(ADULT_GAME_KEYS)).length(2).refine((keys) => new Set(keys).size === 2);
export const GamesSelectionResponseSchema = z.object({ data: z.strictObject({ games_enabled: GamesEnabledSchema }) });
export function premiumGames(input: unknown): AdultGameKey[] {
  const parsed = GamesEnabledSchema.safeParse(input);
  return parsed.success ? parsed.data : [...DEFAULT_PREMIUM_GAMES];
}
export function publicGames(packs: AccountPacks, setting: unknown, gamesBlockEnabled: boolean, kidsBlockEnabled = false): string[] {
  if (!packs.premium && !packs.advanced) return [];
  const adult = gamesBlockEnabled ? packs.advanced ? [...ADULT_GAME_KEYS] : premiumGames(setting) : [];
  const kids = kidsBlockEnabled ? [...KIDS_GAME_KEYS] : [];
  return [...adult, ...kids];
}
