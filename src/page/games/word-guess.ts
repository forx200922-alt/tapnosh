// Adapted from MIT-licensed Wordle mechanics (he-is-talha/html-css-javascript-games)
import { h } from "preact";
import { UiIcon } from "../../shared/ui-icon";
import { useEffect, useState } from "preact/hooks";
import { readBest, saveBest } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

const WORDS = [
  "SPICE", "CURRY", "FEAST", "TOAST", "PLATE", "MANGO", "CHILI", "GRAVY", "BREAD", "ROAST",
  "SALAD", "CREAM", "SWEET", "SAUCE", "GRILL", "SMILE", "TABLE", "SHARE", "PARTY", "FLAME",
  "STONE", "LIGHT", "CROWN", "TRAIL", "SPARK", "BERRY", "LEMON", "HONEY", "OLIVE", "PASTA",
] as const;

const KB_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "DEL"],
] as const;

export type TileState = "exact" | "present" | "absent";

export function evaluateWordGuess(guess: string, target: string): TileState[] {
  const result: TileState[] = Array<TileState>(5).fill("absent");
  const pool = target.split("");
  for (let i = 0; i < 5; i += 1) {
    if (guess[i] === pool[i]) {
      result[i] = "exact";
      pool[i] = "";
    }
  }
  for (let i = 0; i < 5; i += 1) {
    if (result[i] === "exact") continue;
    const idx = pool.indexOf(guess[i] ?? "");
    if (idx >= 0) {
      result[i] = "present";
      pool[idx] = "";
    }
  }
  return result;
}

function pickWord(exclude?: string): string {
  const pool = WORDS.filter((w) => w !== exclude);
  return pool[Math.floor(Math.random() * pool.length)] ?? "SPICE";
}

export function Game({ t, paused, sound }: GameProps) {
  const [target, setTarget] = useState(() => pickWord());
  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [best, setBest] = useState(() => readBest("word-guess"));
  const [status, setStatus] = useState<"playing" | "won" | "lost">("playing");

  const pressKey = (key: string) => {
    if (paused || status !== "playing") return;
    if (key === "DEL" || key === "BACKSPACE") {
      setCurrent((c) => c.slice(0, -1));
      return;
    }
    if (key === "ENTER") {
      if (current.length !== 5) return;
      const nextGuesses = [...guesses, current];
      setGuesses(nextGuesses);
      setCurrent("");
      if (current === target) {
        const gained = (7 - nextGuesses.length) * 25;
        const nextScore = score + gained;
        setScore(nextScore);
        setBest((b) => Math.max(b, saveBest("word-guess", nextScore)));
        setStatus("won");
        playSfx(sound, "win");
      } else if (nextGuesses.length >= 6) {
        setStatus("lost");
        playSfx(sound, "over");
      } else {
        playSfx(sound, "flip");
      }
      return;
    }
    if (/^[A-Z]$/.test(key) && current.length < 5) {
      setCurrent((c) => c + key);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toUpperCase();
      if (k === "ENTER" || k === "BACKSPACE" || /^[A-Z]$/.test(k)) pressKey(k);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [current, guesses, paused, status, target, score, sound]);

  const nextRound = (won: boolean) => {
    setTarget((prev) => pickWord(prev));
    setGuesses([]);
    setCurrent("");
    setStatus("playing");
    if (won) setLevel((l) => l + 1);
    else { setLevel(1); setScore(0); }
  };

  const keyStates = new Map<string, TileState>();
  for (const g of guesses) {
    const ev = evaluateWordGuess(g, target);
    ev.forEach((st, i) => {
      const ch = g[i]!;
      const prev = keyStates.get(ch);
      if (st === "exact" || (st === "present" && prev !== "exact") || !prev) keyStates.set(ch, st);
    });
  }

  return h("section", { class: "game-play" },
    h("p", { class: "game-stats" }, `${t("gameScore")}: ${score} · ${t("gameBest")}: ${best} · ${t("gameLevel")}: ${level}`),
    h("div", { class: "word-grid" },
      ...Array.from({ length: 6 }, (_, r) => {
        const word = r < guesses.length ? guesses[r]! : r === guesses.length ? current : "";
        const evals = r < guesses.length ? evaluateWordGuess(word, target) : null;
        return h("div", { key: r, class: "word-row" },
          ...Array.from({ length: 5 }, (_, c) => {
            const st = evals ? evals[c] : "";
            return h("span", { key: c, class: `word-tile ${st}` }, word[c] ?? "");
          }),
        );
      }),
    ),
    status !== "playing" ? h("div", { class: "game-result" },
      h("strong", null, status === "won" ? t("gameLevelUp") : `${t("gameFinished")} · ${target}`),
      h("button", { class: "game-primary", onClick: () => nextRound(status === "won") }, status === "won" ? t("gameNext") : t("gameNew")),
    ) : h("div", { class: "word-kb" },
      ...KB_ROWS.map((row, ri) => h("div", { key: ri, class: "word-kb-row" },
        ...row.map((k) => h("button", {
          key: k,
          class: `word-key ${keyStates.get(k) ?? ""}`,
          onClick: () => pressKey(k),
        }, k === "DEL" ? "DEL" : k === "ENTER" ? h(UiIcon, { name: "circle-check", size: 18 }) : k)),
      )),
    ),
  );
}
