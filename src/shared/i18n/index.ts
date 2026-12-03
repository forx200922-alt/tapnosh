import { en } from "./en";
import { ur } from "./ur";

export const dictionaries = { en, ur } as const;
export type Language = keyof typeof dictionaries;
export type TranslationKey = keyof typeof en;
