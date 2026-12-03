import { readFile, writeFile } from "node:fs/promises";

const bank = JSON.parse(await readFile(new URL("../content/seed/trivia.json", import.meta.url), "utf8"));
const categories = new Set(["food", "world", "science", "cricket", "Pakistan", "movies and music", "everyday life"]);
const difficulties = new Set(["easy", "medium", "hard"]);
if (!Array.isArray(bank) || bank.length !== 200) throw new Error("Expected 200 trivia questions in content/seed/trivia.json");
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const now = Date.now();
const statements = bank.map((item, index) => {
  if (item.id !== index + 1 || !categories.has(item.category) || !difficulties.has(item.difficulty) || !Array.isArray(item.options_en) || item.options_en.length !== 4 || !Array.isArray(item.options_ru) || item.options_ru.length !== 4 || !Number.isInteger(item.correct_index) || item.correct_index < 0 || item.correct_index > 3) throw new Error(`Invalid trivia question at position ${index + 1}`);
  return `INSERT OR REPLACE INTO trivia_questions (id, category, difficulty, question_en, question_ru, options_en, options_ru, correct_index, created_at) VALUES (${item.id}, ${quote(item.category)}, ${quote(item.difficulty)}, ${quote(item.question_en)}, ${quote(item.question_ru)}, ${quote(JSON.stringify(item.options_en))}, ${quote(JSON.stringify(item.options_ru))}, ${item.correct_index}, ${now});`;
});
await writeFile(new URL("../content/seed/trivia.sql", import.meta.url), `${statements.join("\n")}\n`, "utf8");
console.log(`Wrote ${statements.length} trivia inserts to content/seed/trivia.sql`);
