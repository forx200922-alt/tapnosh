import { readFile, writeFile } from "node:fs/promises";

const input = JSON.parse(await readFile(new URL("../content/seed/riddles.json", import.meta.url), "utf8"));
if (!Array.isArray(input) || input.length !== 365) throw new Error("Expected 365 riddles in content/seed/riddles.json");
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const statements = input.map((item, index) => {
  if (item.id !== index + 1 || !Array.isArray(item.options_en) || item.options_en.length !== 4 || !Array.isArray(item.options_ru) || item.options_ru.length !== 4 || !Number.isInteger(item.correct_index) || item.correct_index < 0 || item.correct_index > 3) throw new Error(`Invalid riddle at position ${index + 1}`);
  return `INSERT INTO riddles (id, question_en, question_ru, options_en, options_ru, correct_index, hint_en, hint_ru, explanation_en, explanation_ru) VALUES (${item.id}, ${quote(item.question_en)}, ${quote(item.question_ru)}, ${quote(JSON.stringify(item.options_en))}, ${quote(JSON.stringify(item.options_ru))}, ${item.correct_index}, ${quote(item.hint_en)}, ${quote(item.hint_ru)}, ${quote(item.explanation_en)}, ${quote(item.explanation_ru)});`;
});
await writeFile(new URL("../content/seed/riddles.sql", import.meta.url), `${statements.join("\n")}\n`, "utf8");
console.log(`Wrote ${statements.length} riddle inserts to content/seed/riddles.sql`);
