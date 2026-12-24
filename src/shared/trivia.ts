import { TRIVIA_CATEGORIES, TRIVIA_QUESTION_COUNTS, TRIVIA_QUESTIONS_PER_GAME, TRIVIA_QUESTION_SECONDS, TRIVIA_REVEAL_SECONDS } from "./constants";

const QUESTION_MS = TRIVIA_QUESTION_SECONDS * 1000;
const REVEAL_MS = TRIVIA_REVEAL_SECONDS * 1000;
const CYCLE_MS = QUESTION_MS + REVEAL_MS;

export type TriviaPhase = "lobby" | "countdown" | "question" | "reveal" | "finished";
export type TriviaDerivedState = { phase: TriviaPhase; qIndex: number; phaseElapsedMs: number; countdownMs: number };

export function deriveTriviaState(startedAt: number | null, now: number, questionCount = TRIVIA_QUESTIONS_PER_GAME): TriviaDerivedState {
  if (startedAt === null) return { phase: "lobby", qIndex: 0, phaseElapsedMs: 0, countdownMs: 0 };
  if (now < startedAt) return { phase: "countdown", qIndex: 0, phaseElapsedMs: 0, countdownMs: startedAt - now };
  const elapsed = now - startedAt;
  const qIndex = Math.floor(elapsed / CYCLE_MS);
  if (qIndex >= questionCount) return { phase: "finished", qIndex: questionCount, phaseElapsedMs: 0, countdownMs: 0 };
  const withinCycle = elapsed % CYCLE_MS;
  return withinCycle < QUESTION_MS
    ? { phase: "question", qIndex, phaseElapsedMs: withinCycle, countdownMs: 0 }
    : { phase: "reveal", qIndex, phaseElapsedMs: withinCycle - QUESTION_MS, countdownMs: 0 };
}

export function triviaAnswerScore(correct: boolean, answeredMs: number): number {
  if (!Number.isFinite(answeredMs) || answeredMs < 0 || answeredMs >= QUESTION_MS) throw new RangeError("answer time must be inside the question window");
  return correct ? 100 + Math.round(50 * (1 - answeredMs / QUESTION_MS)) : 0;
}

export type TriviaRankInput = { id: string; score: number; totalAnswerMs: number };
export type RankedTriviaPlayer = TriviaRankInput & { rank: number };

export function rankTriviaPlayers(players: readonly TriviaRankInput[]): RankedTriviaPlayer[] {
  const sorted = [...players].sort((left, right) => right.score - left.score || left.totalAnswerMs - right.totalAnswerMs || left.id.localeCompare(right.id));
  let rank = 0;
  let lastScore: number | null = null;
  let lastTime: number | null = null;
  return sorted.map((player, index) => {
    if (player.score !== lastScore || player.totalAnswerMs !== lastTime) rank = index + 1;
    lastScore = player.score;
    lastTime = player.totalAnswerMs;
    return { ...player, rank };
  });
}

export type TriviaQuestionBankItem = { id: number; category?: string; difficulty: "easy" | "medium" | "hard" };
export type TriviaQuestionSelection = { count?: number; category?: (typeof TRIVIA_CATEGORIES)[number]; difficulty?: TriviaQuestionBankItem["difficulty"] };
export function chooseTriviaQuestionSet<T extends TriviaQuestionBankItem>(bank: readonly T[], random: () => number = secureRandomUnit, selection: TriviaQuestionSelection = {}): T[] {
  const count = selection.count ?? TRIVIA_QUESTIONS_PER_GAME;
  if (!TRIVIA_QUESTION_COUNTS.includes(count as (typeof TRIVIA_QUESTION_COUNTS)[number])) throw new RangeError("unsupported trivia question count");
  const pool = bank.filter((question) => (selection.category === undefined || question.category === selection.category) && (selection.difficulty === undefined || question.difficulty === selection.difficulty));
  if (pool.length < count) throw new RangeError("trivia bank has too few questions for the selected filters");
  const buckets = (["easy", "medium", "hard"] as const).map((difficulty) => ({
    difficulty,
    weight: difficulty === "hard" ? 0.2 : 0.4,
    questions: pool.filter((question) => question.difficulty === difficulty),
    quota: 0,
  }));
  if (selection.difficulty !== undefined) {
    const bucket = buckets.find(({ difficulty }) => difficulty === selection.difficulty)!;
    bucket.quota = count;
  } else {
    const weightsTotal = buckets.reduce((total, bucket) => total + bucket.weight, 0);
    buckets.forEach((bucket) => { bucket.quota = Math.floor(count * bucket.weight / weightsTotal); });
    let remaining = count - buckets.reduce((total, bucket) => total + bucket.quota, 0);
    for (const bucket of buckets) {
      if (remaining === 0) break;
      if (bucket.quota < count * bucket.weight / weightsTotal) { bucket.quota += 1; remaining -= 1; }
    }
    for (const bucket of buckets) {
      const deficit = Math.max(0, bucket.quota - bucket.questions.length);
      bucket.quota -= deficit;
      remaining += deficit;
    }
    while (remaining > 0) {
      const available = buckets.filter((bucket) => bucket.quota < bucket.questions.length);
      if (available.length === 0) throw new RangeError("trivia bank has too few questions for the selected filters");
      available.sort((left, right) => left.quota / left.weight - right.quota / right.weight || right.questions.length - right.quota - (left.questions.length - left.quota));
      available[0]!.quota += 1;
      remaining -= 1;
    }
  }
  const selected = buckets.flatMap((bucket) => sample(bucket.questions, bucket.quota, random));
  return shuffle(selected, random);
}

function sample<T>(items: readonly T[], count: number, random: () => number): T[] {
  if (items.length < count) throw new RangeError("trivia bank has too few questions for the required difficulty");
  return shuffle(items, random).slice(0, count);
}
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError("random value must be between zero and one");
    const swapIndex = Math.floor(value * (index + 1));
    [output[index], output[swapIndex]] = [output[swapIndex]!, output[index]!];
  }
  return output;
}
function secureRandomUnit(): number {
  const words = crypto.getRandomValues(new Uint32Array(1));
  return words[0]! / 0x1_0000_0000;
}
