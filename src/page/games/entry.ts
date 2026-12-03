import { h, type FunctionComponent } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { KIDS_GAME_KEYS, type AdultGameKey, type GameKey } from "../../shared/constants";
import { readBest } from "./logic";
import type { Language } from "../../shared/i18n";

export type GameProps = { t: (key: string) => string; lang: Language; paused: boolean; sound: boolean; photos: readonly string[]; puzzlePhoto: string | null };
type GameModule = { Game: FunctionComponent<GameProps> };
type Props = { t: (key: string) => string; lang: Language; enabled: readonly AdultGameKey[]; kids: boolean; theme: string; photos: readonly string[]; puzzlePhoto: string | null; onStart: (key: GameKey) => void; onHome: () => void };
const TITLES: Record<GameKey, string> = { snake: "gameSnake", "sky-shooter": "gameSkyShooter", "block-drop": "gameBlockDrop", "truth-dare": "gameTruthDare", colouring: "gameColouring", "memory-match": "gameMemory", "sliding-puzzle": "gamePuzzle", "doodle-pad": "gameDoodle" };
const LOADERS: Record<GameKey, () => Promise<GameModule>> = {
  snake: () => import("./snake"), "sky-shooter": () => import("./sky-shooter"), "block-drop": () => import("./block-drop"), "truth-dare": () => import("./truth-dare"),
  colouring: () => import("./colouring"), "memory-match": () => import("./memory-match"), "sliding-puzzle": () => import("./sliding-puzzle"), "doodle-pad": () => import("./doodle-pad"),
};

export function GamesEntry({ t, lang, enabled, kids, theme, photos, puzzlePhoto, onStart, onHome }: Props) {
  const [selected, setSelected] = useState<GameKey | null>(null);
  const [module, setModule] = useState<GameModule | null>(null);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(() => { try { return localStorage.getItem("tapnosh-game-sound") === "on"; } catch { return false; } });
  const allowed = useMemo<GameKey[]>(() => kids ? [...KIDS_GAME_KEYS] : [...enabled], [kids, enabled]);
  useEffect(() => { if (selected === null) return; let active = true; setModule(null); void LOADERS[selected]().then((value) => { if (active) setModule(value); }); return () => { active = false; }; }, [selected]);
  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  const select = (key: GameKey) => { setSelected(key); setStarted(false); setPaused(false); };
  const start = () => { if (selected === null || started) return; setStarted(true); try { void screen.orientation.lock("portrait").catch(() => undefined); } catch { /* Some browsers do not support orientation locking. */ } onStart(selected); };
  const toggleSound = () => setSound((value) => { const next = !value; try { localStorage.setItem("tapnosh-game-sound", next ? "on" : "off"); } catch { /* Audio works without storage. */ } return next; });
  const home = () => { setSelected(null); setModule(null); setStarted(false); onHome(); };
  const title = selected === null ? t(kids ? "kidsCornerTitle" : "gamesTitle") : t(TITLES[selected]);
  return h("main", { class: "game-screen", style: { "--game-accent": theme } },
    h("header", { class: "game-topbar" }, h("button", { class: "game-home", onClick: home, "aria-label": t("gameHome") }, "‹"), h("h1", null, title), started && h("button", { class: "game-secondary", onClick: () => setPaused((value) => !value) }, t(paused ? "gameResume" : "gamePause")), h("button", { class: "game-sound", "aria-pressed": sound, onClick: toggleSound }, `${t("gameSound")}: ${t(sound ? "gameSoundOn" : "gameSoundOff")}`)),
    h("p", { class: "game-rotate" }, t("gameRotate")),
    paused && started && h("div", { class: "game-pause-overlay" }, h("p", null, t("gamePause")), h("button", { class: "game-primary", onClick: () => setPaused(false) }, t("gameResume"))),
    selected === null ? allowed.length === 0 ? h("p", null, t("gameNoGames")) : h("div", { class: "game-tile-grid" }, ...allowed.map((key) => h("button", { class: "game-tile", onClick: () => select(key), key }, h("span", { class: "game-tile-mark", "aria-hidden": "true" }, "✦"), h("strong", null, t(TITLES[key])), key === "snake" || key === "sky-shooter" || key === "block-drop" ? h("small", null, `${t("gameBest")}: ${readBest(key)}`) : null)))
      : module === null ? h("p", { class: "game-loading" }, t("loading")) : !started ? h("section", { class: "game-intro" }, h("p", null, t(TITLES[selected])), h("button", { class: "game-primary", onClick: start }, t("gameStart")))
        : h(module.Game, { t, lang, paused, sound, photos, puzzlePhoto }),
  );
}
