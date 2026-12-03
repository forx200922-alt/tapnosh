import { h } from "preact";
import { useState } from "preact/hooks";
import { memoryPairMatch, scheduleMismatchFlip } from "./logic";
import { GAME_CONSTANTS } from "../../shared/constants";
import type { GameProps } from "./entry";
import food1 from "../../../content/games/food-1.svg?url"; import food2 from "../../../content/games/food-2.svg?url"; import food3 from "../../../content/games/food-3.svg?url"; import food4 from "../../../content/games/food-4.svg?url"; import food5 from "../../../content/games/food-5.svg?url"; import food6 from "../../../content/games/food-6.svg?url";
const faces = [food1, food2, food3, food4, food5, food6];
export function Game({ t, photos }: GameProps) {
  const pictureFaces = [...new Set(photos)].slice(0, GAME_CONSTANTS.memoryPairs).concat(faces.slice(Math.min(new Set(photos).size, GAME_CONSTANTS.memoryPairs))).slice(0, GAME_CONSTANTS.memoryPairs);
  const [cards, setCards] = useState(() => shuffle([...pictureFaces, ...pictureFaces])); const [shown, setShown] = useState<boolean[]>(Array(GAME_CONSTANTS.memoryPairs * 2).fill(false)); const [matched, setMatched] = useState<number[]>([]); const [first, setFirst] = useState<number | null>(null); const [locked, setLocked] = useState(false); const [moves, setMoves] = useState(0);
  const flip = (index: number) => {
    if (locked || shown[index] || matched.includes(index)) return;
    const nextShown = [...shown]; nextShown[index] = true; setShown(nextShown);
    if (first === null) { setFirst(index); return; }
    setMoves((value) => value + 1);
    if (memoryPairMatch(cards[first] === cards[index] ? first : null, cards[first] === cards[index] ? index : null)) { setMatched([...matched, first, index]); setFirst(null); return; }
    setLocked(true); scheduleMismatchFlip(nextShown, setShown, () => { setFirst(null); setLocked(false); });
  };
  const reset = () => { setCards(shuffle([...pictureFaces, ...pictureFaces])); setShown(Array(GAME_CONSTANTS.memoryPairs * 2).fill(false)); setMatched([]); setFirst(null); setLocked(false); setMoves(0); };
  return h("section", { class: "game-play" }, h("p", { class: "game-stats" }, `${t("gameMoves")}: ${moves}`), h("div", { class: "memory-grid" }, ...cards.map((face, index) => h("button", { class: `memory-card ${shown[index] || matched.includes(index) ? "revealed" : ""}`, key: index, onClick: () => flip(index), "aria-label": shown[index] || matched.includes(index) ? t("gameMemory") : "?" }, (shown[index] || matched.includes(index)) && h("img", { src: face, alt: "" })))), h("button", { class: "game-primary", onClick: reset }, t("gameNew")));
}
function shuffle<T>(items: T[]): T[] { for (let index = items.length - 1; index > 0; index -= 1) { const other = Math.floor(Math.random() * (index + 1)); [items[index], items[other]] = [items[other]!, items[index]!]; } return items; }
