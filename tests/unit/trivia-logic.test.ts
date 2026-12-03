import { describe, expect, it } from "vitest";
import { chooseTriviaQuestionSet, deriveTriviaState, rankTriviaPlayers, triviaAnswerScore } from "../../src/shared/trivia";
import { TRIVIA_QUESTION_SECONDS, TRIVIA_REVEAL_SECONDS, TRIVIA_QUESTIONS_PER_GAME } from "../../src/shared/constants";

const QUESTION_MS = TRIVIA_QUESTION_SECONDS * 1000;
const CYCLE_MS = (TRIVIA_QUESTION_SECONDS + TRIVIA_REVEAL_SECONDS) * 1000;

describe("Table Trivia timestamp state and scoring", () => {
  it("derives each question and reveal boundary from timestamps only", () => {
    const start = 1_000_000;
    expect(deriveTriviaState(null, start).phase).toBe("lobby");
    expect(deriveTriviaState(start + 3000, start).phase).toBe("countdown");
    for (let qIndex = 0; qIndex < TRIVIA_QUESTIONS_PER_GAME; qIndex += 1) {
      const qStart = start + qIndex * CYCLE_MS;
      expect(deriveTriviaState(start, qStart).qIndex).toBe(qIndex);
      expect(deriveTriviaState(start, qStart + QUESTION_MS - 1).phase).toBe("question");
      expect(deriveTriviaState(start, qStart + QUESTION_MS).phase).toBe("reveal");
      expect(deriveTriviaState(start, qStart + CYCLE_MS - 1).phase).toBe("reveal");
      if (qIndex + 1 < TRIVIA_QUESTIONS_PER_GAME) expect(deriveTriviaState(start, qStart + CYCLE_MS).qIndex).toBe(qIndex + 1);
    }
    expect(deriveTriviaState(start, start + TRIVIA_QUESTIONS_PER_GAME * CYCLE_MS).phase).toBe("finished");
  });

  it("scores correct answers by remaining time and wrong answers as zero", () => {
    expect(triviaAnswerScore(true, 0)).toBe(150);
    expect(triviaAnswerScore(true, 10_000)).toBe(125);
    expect(triviaAnswerScore(true, 19_999)).toBe(100);
    expect(triviaAnswerScore(false, 1)).toBe(0);
    expect(() => triviaAnswerScore(true, QUESTION_MS)).toThrow(RangeError);
  });

  it("ranks by score then answer time and shares ranks on equal values", () => {
    expect(rankTriviaPlayers([
      { id: "a", score: 120, totalAnswerMs: 1000 },
      { id: "b", score: 120, totalAnswerMs: 900 },
      { id: "c", score: 120, totalAnswerMs: 900 },
      { id: "d", score: 100, totalAnswerMs: 500 },
    ]).map(({ id, rank }) => [id, rank])).toEqual([["b", 1], ["c", 1], ["a", 3], ["d", 4]]);
  });

  it("selects exactly 4 easy, 4 medium, and 2 hard unique questions", () => {
    const bank = [
      ...Array.from({ length: 80 }, (_, id) => ({ id, difficulty: "easy" as const })),
      ...Array.from({ length: 80 }, (_, id) => ({ id: id + 80, difficulty: "medium" as const })),
      ...Array.from({ length: 40 }, (_, id) => ({ id: id + 160, difficulty: "hard" as const })),
    ];
    const picked = chooseTriviaQuestionSet(bank, () => 0.37);
    expect(picked).toHaveLength(10);
    expect(new Set(picked.map(({ id }) => id)).size).toBe(10);
    expect(picked.filter(({ difficulty }) => difficulty === "easy")).toHaveLength(4);
    expect(picked.filter(({ difficulty }) => difficulty === "medium")).toHaveLength(4);
    expect(picked.filter(({ difficulty }) => difficulty === "hard")).toHaveLength(2);
  });
});
