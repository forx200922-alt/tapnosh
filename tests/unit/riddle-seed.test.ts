import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const RiddleSchema = z.strictObject({
  id: z.number().int().positive(),
  question_en: z.string().min(1),
  question_ru: z.string().min(1),
  options_en: z.array(z.string().min(1)).length(4),
  options_ru: z.array(z.string().min(1)).length(4),
  correct_index: z.number().int().min(0).max(3),
  hint_en: z.string().min(1),
  hint_ru: z.string().min(1),
  explanation_en: z.string().min(1),
  explanation_ru: z.string().min(1),
});

const RiddleBankSchema = z.array(RiddleSchema).length(365);

describe("Daily Challenge seed bank", () => {
  const raw: unknown = JSON.parse(readFileSync("content/seed/riddles.json", "utf8"));
  const bank = RiddleBankSchema.parse(raw);

  it("contains 365 uniquely numbered bilingual riddles", () => {
    expect(new Set(bank.map((riddle) => riddle.id)).size).toBe(365);
    expect(bank.map((riddle) => riddle.id)).toEqual(Array.from({ length: 365 }, (_, index) => index + 1));
  });

  it("has four distinct choices and an in-range answer for every riddle", () => {
    for (const riddle of bank) {
      expect(new Set(riddle.options_en).size, `English choices for riddle ${riddle.id}`).toBe(4);
      expect(new Set(riddle.options_ru).size, `Roman Urdu choices for riddle ${riddle.id}`).toBe(4);
      expect(riddle.options_en[riddle.correct_index]).toBeTruthy();
      expect(riddle.options_ru[riddle.correct_index]).toBeTruthy();
    }
  });
});
