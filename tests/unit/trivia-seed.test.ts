import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const TriviaQuestionSchema = z.strictObject({
  id: z.number().int().positive(),
  category: z.enum(["food", "world", "science", "cricket", "Pakistan", "movies and music", "everyday life"]),
  difficulty: z.enum(["easy", "medium", "hard"]),
  question_en: z.string().min(1).max(119),
  question_ru: z.string().min(1).max(119),
  options_en: z.array(z.string().min(1)).length(4),
  options_ru: z.array(z.string().min(1)).length(4),
  correct_index: z.number().int().min(0).max(3),
  needs_review: z.boolean(),
});

describe("Table Trivia seed bank", () => {
  const raw: unknown = JSON.parse(readFileSync("content/seed/trivia.json", "utf8"));
  const bank = z.array(TriviaQuestionSchema).length(200).parse(raw);

  it("has unique ids and the required 40/40/20 difficulty split", () => {
    expect(new Set(bank.map(({ id }) => id)).size).toBe(200);
    expect(bank.map(({ id }) => id)).toEqual(Array.from({ length: 200 }, (_, index) => index + 1));
    expect(bank.filter(({ difficulty }) => difficulty === "easy")).toHaveLength(80);
    expect(bank.filter(({ difficulty }) => difficulty === "medium")).toHaveLength(80);
    expect(bank.filter(({ difficulty }) => difficulty === "hard")).toHaveLength(40);
  });

  it("has four distinct bilingual options and a valid answer for every question", () => {
    for (const question of bank) {
      expect(new Set(question.options_en).size, `English options for ${question.id}`).toBe(4);
      expect(new Set(question.options_ru).size, `Roman Urdu options for ${question.id}`).toBe(4);
      expect(question.options_en[question.correct_index]).toBeTruthy();
      expect(question.options_ru[question.correct_index]).toBeTruthy();
    }
  });
});
