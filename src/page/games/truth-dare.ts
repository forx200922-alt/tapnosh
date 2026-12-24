import { h } from "preact";
import { useMemo, useState } from "preact/hooks";
import data from "../../../content/seed/truth-dare.json";
import { z } from "zod";
import { nextTruthDare } from "./logic";
import { playSfx } from "./sfx";
import type { GameProps } from "./entry";

const CATEGORY_KEYS = ["fun", "friends", "family", "spicy"] as const;
type Category = (typeof CATEGORY_KEYS)[number];
const PromptSchema = z.strictObject({ id: z.string().min(1), category: z.enum(CATEGORY_KEYS), type: z.enum(["truth", "dare"]), text_en: z.string().trim().min(1).max(240), text_ru: z.string().trim().min(1).max(360) });
const NameSchema = z.string().trim().min(2).max(20).refine((value) => !/\b(?:fuck|shit|bitch|asshole|harami|kamina)\b/iu.test(value));
const UsedSchema = z.array(z.number().int().nonnegative()).max(40);
function savedUsed(category: Category, type: "truth" | "dare"): number[] { try { return UsedSchema.parse(JSON.parse(localStorage.getItem(`tapnosh.truth-dare.used.${category}.${type}`) ?? "[]")); } catch { return []; } }
function saveUsed(category: Category, type: "truth" | "dare", used: readonly number[]): void { try { localStorage.setItem(`tapnosh.truth-dare.used.${category}.${type}`, JSON.stringify(used)); } catch { /* Repeat tracking is best-effort when storage is unavailable. */ } }
function savedPlayers(): string[] { try { return z.array(z.string().min(2).max(20)).max(8).parse(JSON.parse(localStorage.getItem("tapnosh.truth-dare.players") ?? "[]")); } catch { return []; } }

export function Game({ t, lang, sound, spicyEnabled = false }: GameProps) {
  const prompts = useMemo(() => z.array(PromptSchema).min(150).parse(data), []);
  const categories = CATEGORY_KEYS.filter((category) => category !== "spicy" || spicyEnabled);
  const [category, setCategory] = useState<Category>("fun"); const [type, setType] = useState<"truth" | "dare">("truth");
  const [round, setRound] = useState(0); const [used, setUsed] = useState<number[]>(() => savedUsed("fun", "truth"));
  const [current, setCurrent] = useState<number | null>(null); const [skipped, setSkipped] = useState(false);
  const [players, setPlayers] = useState<string[]>(savedPlayers); const [name, setName] = useState(""); const [nameError, setNameError] = useState(false);
  const [playerIndex, setPlayerIndex] = useState(-1); const [lastPlayer, setLastPlayer] = useState(-1); const [cardKey, setCardKey] = useState(0);
  const deck = prompts.filter((item) => item.category === category && item.type === type);
  const level = Math.floor(round / 5) + 1;
  const selectCategory = (next: Category) => { setCategory(next); setUsed(savedUsed(next, type)); setCurrent(null); };
  const selectType = (next: "truth" | "dare") => { setType(next); setUsed(savedUsed(category, next)); setCurrent(null); };
  const nextPlayer = () => {
    const options = players.map((_, index) => index).filter((index) => index !== lastPlayer);
    const selected = options[Math.floor(Math.random() * options.length)] ?? 0; setPlayerIndex(selected); setLastPlayer(selected);
  };
  const pick = (skip = false) => {
    const next = nextTruthDare(deck.map((item) => item.id), used, Math.random);
    setUsed(next.used); saveUsed(category, type, next.used); setCurrent(next.index); setSkipped(skip); setCardKey((value) => value + 1);
    if (!skip) { const nextRound = round + 1; setRound(nextRound); playSfx(sound, nextRound % 5 === 0 ? "level" : "flip"); }
    else playSfx(sound, "flip");
    if (players.length > 1) nextPlayer();
  };
  const addPlayer = () => {
    const result = NameSchema.safeParse(name);
    if (!result.success) { setNameError(true); return; }
    if (players.some((player) => player.toLocaleLowerCase() === result.data.toLocaleLowerCase())) { setNameError(true); return; }
    const next = [...players, result.data]; setPlayers(next); setName(""); setNameError(false);
    try { localStorage.setItem("tapnosh.truth-dare.players", JSON.stringify(next)); } catch { /* Optional convenience. */ }
    playSfx(sound, "eat");
  };
  const prompt = current === null ? null : deck[current];
  return h("section", { class: "game-play truth-dare" },
    h("p", { class: "game-stats" }, `${t("gameLevel")}: ${level} · ${t("gameScore")}: ${round}`),
    h("div", { class: "game-controls truth-dare-categories", role: "group", "aria-label": t("gameCategory") }, ...categories.map((value) => h("button", { class: category === value ? "selected" : "game-secondary", key: value, "aria-pressed": category === value, onClick: () => selectCategory(value) }, t(`gameCategory${value[0]!.toUpperCase()}${value.slice(1)}`)))),
    h("div", { class: "game-controls" }, h("button", { class: type === "truth" ? "game-primary" : "game-primary secondary", "aria-pressed": type === "truth", onClick: () => selectType("truth") }, t("gameTruth")), h("button", { class: type === "dare" ? "game-primary" : "game-primary secondary", "aria-pressed": type === "dare", onClick: () => selectType("dare") }, t("gameDare"))),
    prompt && h("article", { class: "prompt-card prompt-flip", key: cardKey },
      playerIndex >= 0 && players.length > 1 && h("small", { class: "prompt-player" }, `${t("gameNextPlayer")}: ${players[playerIndex]}`),
      h("p", null, lang === "ur" ? prompt.text_ru : prompt.text_en), skipped && h("small", null, t("gameSkip")),
      h("div", { class: "game-controls" }, h("button", { class: "game-secondary", disabled: skipped, onClick: () => pick(true) }, t("gameSkip")), h("button", { class: "game-primary", onClick: () => pick() }, t("gameNext"))),
    ),
    h("button", { class: "game-primary", onClick: () => pick() }, current === null ? t("gameDrawCard") : t("gameDrawCard")),
    players.length > 1 && h("button", { class: "game-secondary", onClick: nextPlayer }, t("gameNextPlayer")),
    h("details", null, h("summary", null, `${t("gamePlayers")} (${players.length}/8)`), h("div", { class: "player-list" }, ...players.map((player) => h("span", { key: player, class: "player-chip" }, player)), players.length < 8 && h("div", { class: "player-add" }, h("label", { class: "sr-only", htmlFor: "truth-dare-player" }, t("gamePlayerName")), h("input", { id: "truth-dare-player", value: name, maxLength: 20, onInput: (event: Event) => { setName((event.currentTarget as HTMLInputElement).value); setNameError(false); }, "aria-label": t("gamePlayerName") }), h("button", { class: "game-secondary", onClick: addPlayer }, t("gameAddPlayer"))), nameError && h("p", { role: "alert" }, t("gamePlayerNameInvalid")))),
  );
}
