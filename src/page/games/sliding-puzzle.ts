import { h } from "preact";
import { useEffect, useState } from "preact/hooks";
import { isSolvablePuzzle, shufflePuzzle, type Cell } from "./logic";
import type { GameProps } from "./entry";
import { GAME_CONSTANTS } from "../../shared/constants";
import food1 from "../../../content/games/food-1.svg?url"; import food2 from "../../../content/games/food-2.svg?url"; import food3 from "../../../content/games/food-3.svg?url"; import food4 from "../../../content/games/food-4.svg?url"; import food5 from "../../../content/games/food-5.svg?url"; import food6 from "../../../content/games/food-6.svg?url";
const pictures = [food1, food2, food3, food4, food5, food6];
const solved: Cell[] = [1, 2, 3, 4, 5, 6, 7, 8, null];
export function Game({ t, puzzlePhoto, photos }: GameProps) {
  const [board, setBoard] = useState<Cell[]>(() => shufflePuzzle()); const [moves, setMoves] = useState(0); const [peek, setPeek] = useState(false); const [picture, setPicture] = useState(0);
  useEffect(() => { const timer = peek ? window.setTimeout(() => setPeek(false), GAME_CONSTANTS.puzzlePeekMs) : undefined; return () => { if (timer !== undefined) clearTimeout(timer); }; }, [peek]);
  const move = (index: number) => { const blank = board.indexOf(null); const adjacent = Math.abs(Math.floor(index / 3) - Math.floor(blank / 3)) + Math.abs(index % 3 - blank % 3) === 1; if (!adjacent || board[index] === null) return; const next = [...board]; [next[index], next[blank]] = [next[blank] ?? null, next[index] ?? null]; setBoard(next); setMoves((value) => value + 1); };
  const won = board.every((value, index) => value === solved[index]);
  const choices = [puzzlePhoto, ...photos].filter((value): value is string => value !== null).slice(0, 6);
  const pictureUrl = choices[picture] ?? pictures[picture] ?? pictures[0]!;
  return h("section", { class: "game-play" }, choices.length > 1 && h("div", { class: "picture-choose" }, ...choices.map((value, index) => h("button", { class: picture === index ? "selected" : "", onClick: () => setPicture(index), key: value }, h("img", { src: value, alt: "" })))),
    h("p", { class: "game-stats" }, `${t("gameMoves")}: ${moves}`),
    h("div", { class: `puzzle-grid ${peek ? "peek" : ""}` }, ...board.map((value, index) => { const shown = peek ? index + 1 : value; return h("button", { class: `puzzle-piece ${value === null ? "empty" : ""}`, key: index, disabled: value === null, onClick: () => move(index), style: shown !== null ? { backgroundImage: `url(${pictureUrl})`, backgroundPosition: `${((shown - 1) % 3) * 50}% ${Math.floor((shown - 1) / 3) * 50}%`, "--puzzle-peek-image": `url(${pictureUrl})` } : undefined }, peek && value === null ? "" : value === null ? "" : value); })),
    h("div", { class: "game-controls" }, h("button", { class: "game-secondary", onClick: () => setPeek(true) }, t("gamePeek")), h("button", { class: "game-primary", onClick: () => { const next = shufflePuzzle(); if (!isSolvablePuzzle(next)) return; setBoard(next); setMoves(0); } }, t("gameNew"))),
    won && h("strong", { class: "game-result" }, t("gameFinished")),
  );
}
