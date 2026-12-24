import { z } from "zod";

const OpenTriviaResponseSchema = z.strictObject({
  response_code: z.number().int(),
  results: z.array(z.strictObject({
    type: z.literal("multiple"), difficulty: z.enum(["easy", "medium", "hard"]), category: z.string().min(1).max(120),
    question: z.string().min(1).max(1000), correct_answer: z.string().min(1).max(300), incorrect_answers: z.array(z.string().min(1).max(300)).length(3),
  })).max(50),
});
const Category = z.enum(["food", "world", "science", "cricket", "Pakistan", "movies and music", "everyday life"]);
type OpenTriviaQuestion = z.infer<typeof OpenTriviaResponseSchema>["results"][number];

export type NormalizedTriviaQuestion = { id: string; category: string; difficulty: "easy" | "medium" | "hard"; question: string; options: string[]; correctIndex: number };

export async function normalizeOpenTriviaQuestions(payload: unknown, random: () => number = secureRandomUnit): Promise<NormalizedTriviaQuestion[]> {
  const parsed = OpenTriviaResponseSchema.parse(payload);
  if (parsed.response_code !== 0) return [];
  const normalized = await Promise.all(parsed.results.map(async (item) => normalizeQuestion(item, random)));
  const seen = new Set<string>();
  return normalized.filter((item) => { if (seen.has(item.id)) return false; seen.add(item.id); return true; });
}

export async function syncOpenTriviaQuestions(database: D1Database, request: typeof fetch = fetch): Promise<number> {
  const url = "https://opentdb.com/api.php?amount=50&type=multiple&encode=base64";
  const response = await request(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error("trivia_source_unavailable");
  const payload: unknown = await response.json();
  const questions = await normalizeOpenTriviaQuestions(payload);
  let inserted = 0;
  for (const question of questions) {
    const result = await database.prepare(`INSERT OR IGNORE INTO trivia_questions
      (category, difficulty, question_en, question_ru, options_en, options_ru, correct_index, created_at, source, source_question_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'opentdb', ?)`)
      .bind(question.category, question.difficulty, question.question, question.question, JSON.stringify(question.options), JSON.stringify(question.options), question.correctIndex, Date.now(), question.id).run();
    inserted += result.meta.changes;
  }
  return inserted;
}

async function normalizeQuestion(item: OpenTriviaQuestion, random: () => number): Promise<NormalizedTriviaQuestion> {
  const question = decodeText(item.question);
  const correct = decodeText(item.correct_answer);
  const options = [correct, ...item.incorrect_answers.map(decodeText)];
  for (let index = options.length - 1; index > 0; index -= 1) {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError("random value must be between zero and one");
    const swap = Math.floor(value * (index + 1));
    [options[index], options[swap]] = [options[swap]!, options[index]!];
  }
  const category = mapCategory(item.category);
  return {
    id: await digest([question, ...options].sort().join("\u001f")),
    category,
    difficulty: item.difficulty,
    question,
    options,
    correctIndex: options.indexOf(correct),
  };
}

function mapCategory(value: string): string {
  const normalized = value.toLocaleLowerCase();
  const mapped = normalized.includes("food") || normalized.includes("cuisine") ? "food"
    : normalized.includes("geography") || normalized.includes("history") ? "world"
      : normalized.includes("science") || normalized.includes("computer") || normalized.includes("mathematics") ? "science"
        : normalized.includes("sport") ? "cricket"
          : normalized.includes("entertainment") || normalized.includes("music") || normalized.includes("film") || normalized.includes("television") ? "movies and music"
            : normalized.includes("general knowledge") || normalized.includes("politics") ? "everyday life" : "world";
  return Category.parse(mapped);
}

function decodeText(value: string): string {
  const bytes = Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
  const encoded = new TextDecoder().decode(bytes);
  return encoded.replace(/&(#(?:x[\da-f]+|\d+)|amp|quot|apos|lt|gt|nbsp);/giu, (entity, name: string) => {
    const lower = name.toLocaleLowerCase();
    if (lower === "amp") return "&";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "nbsp") return " ";
    const numeric = lower.startsWith("#x") ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
    try { return String.fromCodePoint(numeric); } catch { return entity; }
  }).trim();
}

async function digest(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function secureRandomUnit(): number { return crypto.getRandomValues(new Uint32Array(1))[0]! / 0x1_0000_0000; }
