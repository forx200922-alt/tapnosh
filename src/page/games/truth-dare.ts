import { h } from "preact";
import { useMemo, useState } from "preact/hooks";
import data from "../../../content/seed/truth-dare.json";
import { z } from "zod";
import { nextTruthDare } from "./logic";
import type { GameProps } from "./entry";
const PromptSchema = z.strictObject({ id: z.string().min(1), type: z.enum(["truth", "dare"]), text_en: z.string().min(1), text_ru: z.string().min(1), placeholder: z.literal(true) });
export function Game({ t, lang }: GameProps) {
  const prompts = z.array(PromptSchema).parse(data); const [type, setType] = useState<"truth" | "dare">("truth"); const deck = useMemo(() => prompts.filter((item) => item.type === type), [prompts, type]);
  const [used, setUsed] = useState<number[]>([]); const [current, setCurrent] = useState<number | null>(null); const [skipped, setSkipped] = useState(false); const [players, setPlayers] = useState<string[]>([]); const [name, setName] = useState(""); const [playerIndex, setPlayerIndex] = useState(-1); const [lastPlayer, setLastPlayer] = useState(-1);
  const pick = (nextType: "truth" | "dare", skip = false) => {
    if (nextType !== type) { setType(nextType); setUsed([]); setCurrent(null); }
    const source = nextType === type ? used : [];
    const next = nextTruthDare(prompts.filter((item) => item.type === nextType).map((item) => item.id), source, Math.random);
    setUsed(next.used); setCurrent(next.index); setSkipped(skip);
    if (players.length > 1) { const options = players.map((_, index) => index).filter((index) => index !== lastPlayer); const selected = options[Math.floor(Math.random() * options.length)] ?? 0; setPlayerIndex(selected); setLastPlayer(selected); }
  };
  const addPlayer = () => { const value = name.trim().slice(0, 24); if (value && players.length < 8 && !players.includes(value)) { setPlayers([...players, value]); setName(""); } };
  const prompt = current === null ? null : deck[current];
  return h("section", { class: "game-play truth-dare" }, h("div", { class: "game-controls" }, h("button", { class: "game-primary", onClick: () => pick("truth") }, t("gameTruth")), h("button", { class: "game-primary secondary", onClick: () => pick("dare") }, t("gameDare"))),
    prompt && h("article", { class: "prompt-card" }, playerIndex >= 0 && players.length > 1 && h("small", null, `${t("gameNextPlayer")}: ${players[playerIndex]}`), h("p", null, lang === "ur" ? prompt.text_ru : prompt.text_en), skipped && h("small", null, t("gameSkip")), h("button", { class: "game-secondary", disabled: skipped, onClick: () => pick(type, true) }, t("gameSkip"))),
    h("details", null, h("summary", null, t("gamePlayers")), h("div", { class: "player-list" }, ...players.map((player) => h("span", { key: player }, player)), players.length < 8 && h("div", { class: "player-add" }, h("input", { value: name, maxLength: 24, onInput: (event: Event) => setName((event.currentTarget as HTMLInputElement).value), "aria-label": t("gamePlayers") }), h("button", { class: "game-secondary", onClick: addPlayer }, t("gameAddPlayer"))))),
  );
}
