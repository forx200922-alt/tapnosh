import { h } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { GAME_CONSTANTS } from "../../shared/constants";
import { memoryPairMatch, scheduleMismatchFlip } from "./logic";
import type { GameProps } from "./entry";
const offlineFaces = [
  "/page/icons8/color/memory/utensils.png",
  "/page/icons8/color/memory/chef-hat.png",
  "/page/icons8/color/memory/book-open.png",
  "/page/icons8/color/memory/wifi.png",
  "/page/icons8/color/memory/star.png",
  "/page/icons8/color/memory/heart.png",
  "/page/icons8/color/memory/palette.png",
  "/page/icons8/color/memory/gift.png",
] as const;
const onlineFaces = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;
const BEST_PREFIX = "tapnosh.memory-match.best.";
function bestMoves(pairs: number): number | null { try { const value = Number(localStorage.getItem(`${BEST_PREFIX}${pairs}`)); return Number.isInteger(value) && value > 0 ? value : null; } catch { return null; } }
function saveBestMoves(pairs: number, moves: number): number { const best = Math.min(bestMoves(pairs) ?? Number.MAX_SAFE_INTEGER, moves); try { localStorage.setItem(`${BEST_PREFIX}${pairs}`, String(best)); } catch { /* Best scores are optional. */ } return best; }
function shuffled<T>(items: T[]): T[] { for (let index = items.length - 1; index > 0; index -= 1) { const other = Math.floor(Math.random() * (index + 1)); [items[index], items[other]] = [items[other]!, items[index]!]; } return items; }

export function Game(props: GameProps) {
  const { t } = props;
  const [pairs, setPairs] = useState<number>(GAME_CONSTANTS.memoryPairs);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  return h("section", { class: "game-play memory-game" },
    h("div", { class: "game-controls memory-difficulty", role: "group", "aria-label": t("gameMemoryDifficulty") }, ...GAME_CONSTANTS.memoryPairOptions.map((value) => h("button", { class: value === pairs ? "selected" : "game-secondary", "aria-pressed": value === pairs, key: value, onClick: () => setPairs(value) }, t("gameMemoryPairs", { count: String(value) })))),
    h(LocalMemoryGame, { ...props, pairs, online, key: `${pairs}-${online}` }),
  );
}

function LocalMemoryGame({ t, photos, pairs: initialPairs, online }: GameProps & { pairs: number; online: boolean }) {
  const photoFaces = online ? [...new Set(photos)].slice(0, GAME_CONSTANTS.memoryPairOptions[2]) : [];
  const faces: readonly string[] = online ? onlineFaces : offlineFaces;
  const choices = [...photoFaces, ...faces].slice(0, GAME_CONSTANTS.memoryPairOptions[2]);
  const [pairs, setPairs] = useState<number>(initialPairs);
  const [cards, setCards] = useState<string[]>(() => shuffled([...choices.slice(0, initialPairs), ...choices.slice(0, initialPairs)]));
  const [shown, setShown] = useState<boolean[]>(() => Array(initialPairs * 2).fill(false));
  const [matched, setMatched] = useState<number[]>([]); const [first, setFirst] = useState<number | null>(null);
  const [locked, setLocked] = useState(false); const [moves, setMoves] = useState(0); const [seconds, setSeconds] = useState(0);
  const done = matched.length === pairs * 2; const best = useMemo(() => bestMoves(pairs), [pairs, done]);
  useEffect(() => { if (moves === 0 || done) return; const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000); return () => window.clearInterval(timer); }, [moves, done]);
  useEffect(() => { if (done) saveBestMoves(pairs, moves); }, [done, pairs, moves]);
  const reset = (nextPairs = pairs) => {
    const selected = choices.slice(0, nextPairs);
    setPairs(nextPairs); setCards(shuffled([...selected, ...selected])); setShown(Array(nextPairs * 2).fill(false));
    setMatched([]); setFirst(null); setLocked(false); setMoves(0); setSeconds(0);
  };
  const flip = (index: number) => {
    if (locked || shown[index] || matched.includes(index)) return;
    const nextShown = [...shown]; nextShown[index] = true; setShown(nextShown);
    if (first === null) { setFirst(index); return; }
    setMoves((value) => value + 1);
    if (memoryPairMatch(cards[first] === cards[index] ? first : null, cards[first] === cards[index] ? index : null)) { setMatched((current) => [...current, first, index]); setFirst(null); return; }
    setLocked(true); scheduleMismatchFlip(nextShown, setShown, () => { setFirst(null); setLocked(false); });
  };
  return h("section", { class: "game-play memory-game" },
    h("p", { class: "game-stats" }, `${t("gameMoves")}: ${moves} · ${t("gameTime")}: ${seconds}s · ${t("gameBest")}: ${best ?? "—"}`),
    h("div", { class: "memory-grid" }, ...cards.map((face, index) => h("button", { class: `memory-card ${shown[index] || matched.includes(index) ? "revealed" : ""}`, key: `${pairs}-${index}`, onClick: () => flip(index), "aria-label": shown[index] || matched.includes(index) ? t("gameMemory") : t("gameHiddenCard"), "aria-pressed": shown[index] || matched.includes(index) }, (shown[index] || matched.includes(index)) && (face.startsWith("/") || face.startsWith("http") ? h("img", { src: face, alt: "" }) : h("span", { class: "memory-emoji", "aria-hidden": "true" }, face))))),
    done && h("div", { class: "game-result memory-win", role: "status" }, h("strong", null, t("gameMemoryWin")), h("p", null, `${t("gameMoves")}: ${moves} · ${t("gameTime")}: ${seconds}s`)),
    h("button", { class: "game-primary", onClick: () => reset() }, t("gameNew")),
  );
}
