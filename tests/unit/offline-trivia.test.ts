import { describe, expect, it } from "vitest";
import { createOfflineTriviaRound, scoreOfflineTrivia } from "../../src/page/offline-trivia";
import { TRIVIA_QUESTION_COUNTS } from "../../src/shared/constants";

function seededRandom() {
  let seed = 739;
  return () => { seed = seed * 48271 % 2_147_483_647; return seed / 2_147_483_647; };
}

describe("offline Trivia practice", () => {
  it("generates each supported round length with unique, valid arithmetic questions", () => {
    for (const count of TRIVIA_QUESTION_COUNTS) {
      const questions = createOfflineTriviaRound(count, undefined, seededRandom());
      expect(questions).toHaveLength(count);
      expect(new Set(questions.map(({ operation, left, right }) => `${operation}:${left}:${right}`)).size).toBe(count);
      for (const question of questions) {
        const answer = question.operation === "add" ? question.left + question.right
          : question.operation === "subtract" ? question.left - question.right
            : question.operation === "multiply" ? question.left * question.right
              : question.left / question.right;
        expect(question.options_en).toHaveLength(4);
        expect(question.options_en[question.correct_index]).toBe(String(answer));
        expect(question.options_ru).toEqual(question.options_en);
      }
    }
    expect(() => createOfflineTriviaRound(15)).toThrow(RangeError);
  });

  it("honors the selected difficulty and scores practice locally", () => {
    const questions = createOfflineTriviaRound(10, "hard", seededRandom());
    expect(questions.every((question) => question.difficulty === "hard")).toBe(true);
    expect(scoreOfflineTrivia(questions, questions.map((question) => question.correct_index))).toEqual({ score: 1000, correctCount: 10 });
    expect(scoreOfflineTrivia(questions, questions.map((question) => question.correct_index === 0 ? 1 : 0))).toEqual({ score: 0, correctCount: 0 });
    expect(() => scoreOfflineTrivia(questions, [0])).toThrow(RangeError);
    expect(() => scoreOfflineTrivia(questions, questions.map(() => 4))).toThrow(RangeError);
  });
});
