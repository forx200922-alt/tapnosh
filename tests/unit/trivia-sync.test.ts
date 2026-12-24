import { describe, expect, it } from "vitest";
import { normalizeOpenTriviaQuestions } from "../../src/server/public/trivia-sync";

function encodeBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

const question = {
  type: "multiple", difficulty: "easy", category: "Science: Computers",
  question: encodeBase64("Who wrote Caf\u00e9 &amp; tea?"),
  correct_answer: encodeBase64("Caf\u00e9"),
  incorrect_answers: [encodeBase64("Tea"), encodeBase64("Coffee"), encodeBase64("Juice")],
};

describe("Open Trivia DB importer", () => {
  it("decodes UTF-8 and HTML entities, maps categories, shuffles options, and deduplicates", async () => {
    const result = await normalizeOpenTriviaQuestions({ response_code: 0, results: [question, question] }, () => 0);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ question: "Who wrote Café & tea?", category: "science", difficulty: "easy" });
    expect(result[0]?.options).toEqual(["Tea", "Coffee", "Juice", "Café"]);
    expect(result[0]?.correctIndex).toBe(3);
  });

  it("returns no questions when Open Trivia DB reports an empty category", async () => {
    await expect(normalizeOpenTriviaQuestions({ response_code: 1, results: [] })).resolves.toEqual([]);
  });

  it("rejects invalid provider payloads", async () => {
    await expect(normalizeOpenTriviaQuestions({ response_code: 0, results: [{ ...question, incorrect_answers: [] }] })).rejects.toThrow();
  });
});
