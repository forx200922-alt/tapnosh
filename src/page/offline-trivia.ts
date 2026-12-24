import { TRIVIA_QUESTION_COUNTS } from "../shared/constants";

export type OfflineTriviaDifficulty = "easy" | "medium" | "hard";
export type OfflineTriviaOperation = "add" | "subtract" | "multiply" | "divide";
export type OfflineTriviaQuestion = {
  id: number;
  difficulty: OfflineTriviaDifficulty;
  operation: OfflineTriviaOperation;
  left: number;
  right: number;
  options_en: string[];
  options_ru: string[];
  correct_index: number;
};

export function createOfflineTriviaRound(count: number, difficulty?: OfflineTriviaDifficulty, random: () => number = secureRandomUnit): OfflineTriviaQuestion[] {
  if (!TRIVIA_QUESTION_COUNTS.includes(count as (typeof TRIVIA_QUESTION_COUNTS)[number])) throw new RangeError("unsupported offline trivia question count");
  const questions: OfflineTriviaQuestion[] = [];
  const seen = new Set<string>();
  let attempts = 0;
  while (questions.length < count && attempts < count * 50) {
    attempts += 1;
    const currentDifficulty = difficulty ?? (["easy", "medium", "hard"] as const)[questions.length % 3]!;
    const operation = (["add", "subtract", "multiply", "divide"] as const)[questions.length % 4]!;
    const [left, right] = operands(operation, currentDifficulty, random);
    const prompt = `${operation}:${left}:${right}`;
    if (seen.has(prompt)) continue;
    seen.add(prompt);
    const answer = calculate(operation, left, right);
    const values = new Set([answer, answer + 1, answer - 1, answer + (left % 5) + 2]);
    const choices = [...values];
    shuffle(choices, random);
    const correctIndex = choices.indexOf(answer);
    questions.push({ id: questions.length, difficulty: currentDifficulty, operation, left, right, options_en: choices.map(String), options_ru: choices.map(String), correct_index: correctIndex });
  }
  if (questions.length !== count) throw new RangeError("could not create a unique offline trivia round");
  return questions;
}

export function scoreOfflineTrivia(questions: readonly Pick<OfflineTriviaQuestion, "correct_index" | "options_en">[], choices: readonly number[]): { score: number; correctCount: number } {
  if (questions.length === 0 || choices.length !== questions.length) throw new RangeError("offline trivia answers do not match the question count");
  let correctCount = 0;
  for (const [index, question] of questions.entries()) {
    const choice = choices[index];
    if (choice === undefined || !Number.isInteger(choice) || choice < 0 || choice >= question.options_en.length || !Number.isInteger(question.correct_index) || question.correct_index < 0 || question.correct_index >= question.options_en.length) throw new RangeError("offline trivia choice is invalid");
    if (choice === question.correct_index) correctCount += 1;
  }
  return { score: correctCount * 100, correctCount };
}

function operands(operation: OfflineTriviaOperation, difficulty: OfflineTriviaDifficulty, random: () => number): [number, number] {
  const max = difficulty === "easy" ? 20 : difficulty === "medium" ? 99 : 999;
  const integer = (min: number, upper: number) => {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError("random value must be between zero and one");
    return min + Math.floor(value * (upper - min + 1));
  };
  if (operation === "multiply") {
    const factorMax = difficulty === "easy" ? 12 : difficulty === "medium" ? 30 : 99;
    return [integer(2, factorMax), integer(2, factorMax)];
  }
  if (operation === "divide") {
    const factorMax = difficulty === "easy" ? 12 : difficulty === "medium" ? 30 : 99;
    const divisor = integer(2, factorMax);
    return [divisor * integer(2, factorMax), divisor];
  }
  const first = integer(1, max);
  const second = integer(1, max);
  return operation === "subtract" ? [Math.max(first, second), Math.min(first, second)] : [first, second];
}

function calculate(operation: OfflineTriviaOperation, left: number, right: number): number {
  if (operation === "add") return left + right;
  if (operation === "subtract") return left - right;
  if (operation === "multiply") return left * right;
  return left / right;
}

function shuffle(values: number[], random: () => number): void {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError("random value must be between zero and one");
    const target = Math.floor(value * (index + 1));
    [values[index], values[target]] = [values[target]!, values[index]!];
  }
}

function secureRandomUnit(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! / 0x1_0000_0000;
}
