import { h, type FunctionComponent } from "preact";
import type { Language } from "../../shared/i18n";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ADULT_GAME_LABELS, KIDS_GAME_KEYS, type AdultGameKey, type GameKey } from "../../shared/constants";
import { readBest } from "./logic";
import { makeOpenSourceGame } from "./open-source-frame";
import { KidsCartoons } from "./cartoons";
import { UiIcon } from "../../shared/ui-icon";

export type GameProps = { t: (key: string, values?: Record<string, string>) => string; lang: Language; restaurantSlug: string; paused: boolean; sound: boolean; photos: readonly string[]; puzzlePhoto: string | null; spicyEnabled?: boolean };
type GameModule = { Game: FunctionComponent<GameProps> };
type Props = { t: (key: string, values?: Record<string, string>) => string; lang: Language; restaurantSlug: string; enabled: readonly AdultGameKey[]; kids: boolean; theme: string; photos: readonly string[]; puzzlePhoto: string | null; spicyEnabled?: boolean; offline?: boolean; onStart: (key: GameKey) => void; onHome: () => void };

const TITLES: Record<GameKey, string> = {
  ...ADULT_GAME_LABELS,
  colouring: "gameColouring",
  "memory-match": "gameMemory",
  "sliding-puzzle": "gamePuzzle",
  "doodle-pad": "gameDoodle",
};

const GUIDES: Record<GameKey, string> = {
  snake: "guideSnake",
  "sky-shooter": "guideSkyShooter",
  "block-drop": "guideBlockDrop",
  "truth-dare": "guideTruthDare",
  "tile-merge": "guideTileMerge",
  "stack-3d": "guideStack3d",
  "maze-3d": "guideMaze3d",
  parity: "guideParity",
  sudoku: "guideSudoku",
  asteroids: "guideAsteroids",
  prism: "guidePrism",
  zop: "guideZop",
  colouring: "guideColouring",
  "memory-match": "guideMemory",
  "sliding-puzzle": "guidePuzzle",
  "doodle-pad": "guideDoodle",
};

const FEATURES: Record<GameKey, string> = {
  snake: "featuresSnake", "sky-shooter": "featuresSkyShooter", "block-drop": "featuresBlockDrop", "truth-dare": "featuresTruthDare",
  "tile-merge": "featuresTileMerge", "stack-3d": "featuresStack3d", "maze-3d": "featuresMaze3d", parity: "featuresParity",
  sudoku: "featuresSudoku", asteroids: "featuresAsteroids", prism: "featuresPrism", zop: "featuresZop", colouring: "featuresColouring",
  "memory-match": "featuresMemory", "sliding-puzzle": "featuresPuzzle", "doodle-pad": "featuresDoodle",
};

const SCORED_GAMES = new Set<GameKey>(["block-drop", "stack-3d"]);

const LOADERS: Record<GameKey, () => Promise<GameModule>> = {
  snake: () => import("./snake"),
  "sky-shooter": () => import("./sky-shooter"),
  "block-drop": () => import("./block-drop"),
  "truth-dare": () => import("./truth-dare"),
  "stack-3d": () => import("./stack-3d"),
  // Locally vendored HTML5 games are loaded inside isolated frames on demand.
  "tile-merge": () => import("./tile-merge"),
  "maze-3d": () => import("./maze-3d"),
  parity: () => import("./offline-puzzles").then(({ Parity }) => ({ Game: Parity })),
  sudoku: () => import("./offline-puzzles").then(({ Sudoku }) => ({ Game: Sudoku })),
  asteroids: () => Promise.resolve({ Game: makeOpenSourceGame("asteroids", "gameAsteroids") }),
  prism: () => import("./offline-puzzles").then(({ Prism }) => ({ Game: Prism })),
  zop: () => Promise.resolve({ Game: makeOpenSourceGame("zop", "gameZop") }),
  colouring: () => import("./colouring"),
  "memory-match": () => import("./memory-match"),
  "sliding-puzzle": () => import("./sliding-puzzle"),
  "doodle-pad": () => import("./doodle-pad"),
};

export function GamesEntry({ t, lang, restaurantSlug, enabled, kids, theme, photos, puzzlePhoto, spicyEnabled = false, offline = false, onStart, onHome }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<GameKey | null>(null);
  const [module, setModule] = useState<GameModule | null>(null);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [sound, setSound] = useState(() => { try { return localStorage.getItem("tapnosh-game-sound") === "on"; } catch { return false; } });
  const allowed = useMemo<GameKey[]>(() => kids ? [...KIDS_GAME_KEYS] : [...enabled], [kids, enabled]);
  useEffect(() => { if (selected === null) return; let active = true; setModule(null); void LOADERS[selected]().then((value) => { if (active) setModule(value); }); return () => { active = false; }; }, [selected]);
  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    const onFsChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, []);
  const select = (key: GameKey) => { setSelected(key); setStarted(false); setPaused(false); };
  const start = () => { if (selected === null || started) return; setStarted(true); try { void screen.orientation.lock("portrait").catch(() => undefined); } catch { /* Some browsers do not support orientation locking. */ } if (selected !== "colouring") onStart(selected); };
  const toggleSound = () => setSound((value) => { const next = !value; try { localStorage.setItem("tapnosh-game-sound", next ? "on" : "off"); } catch { /* Audio works without storage. */ } return next; });
  const toggleFullscreen = () => {
    const el = rootRef.current;
    if (!document.fullscreenElement && el?.requestFullscreen) {
      void el.requestFullscreen().then(() => setFullscreen(true)).catch(() => setFullscreen((v) => !v));
    } else if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().then(() => setFullscreen(false)).catch(() => setFullscreen(false));
    } else {
      setFullscreen((v) => !v);
    }
  };
  const home = () => { setSelected(null); setModule(null); setStarted(false); setFullscreen(false); if (document.fullscreenElement && document.exitFullscreen) void document.exitFullscreen().catch(() => undefined); onHome(); };
  const title = selected === null ? t(kids ? "kidsCornerTitle" : "gamesTitle") : t(TITLES[selected]);
  return h("main", { ref: rootRef, class: `game-screen${fullscreen ? " is-fullscreen" : ""}`, style: { "--game-accent": theme } },
    h("header", { class: "game-topbar" },
      h("button", { class: "game-home", onClick: home, "aria-label": t("gameHome") }, h(UiIcon, { name: "chevron-left", size: 24 })),
      h("h1", null, title),
      started && h("button", { class: "game-secondary game-fs-btn", onClick: toggleFullscreen, "aria-label": t("gameFullscreen") }, h(UiIcon, { name: fullscreen ? "shrink" : "expand", size: 20 })),
      started && h("button", { class: "game-secondary", onClick: () => setPaused((value) => !value) }, t(paused ? "gameResume" : "gamePause")),
      h("button", { class: "game-sound", "aria-pressed": sound, onClick: toggleSound }, `${t("gameSound")}: ${t(sound ? "gameSoundOn" : "gameSoundOff")}`),
    ),
    h("p", { class: "game-rotate" }, t("gameRotate")),
    kids && selected === null && h(KidsCartoons, { slug: restaurantSlug, offline, t }),
    paused && started && h("div", { class: "game-pause-overlay" },
      h("p", null, t("gamePause")),
      h("button", { class: "game-primary", onClick: () => setPaused(false) }, t("gameResume")),
    ),
    selected === null
      ? allowed.length === 0
        ? h("p", null, t("gameNoGames"))
        : h("div", null,
          h("div", { class: "game-tile-grid" }, ...allowed.map((key) =>
            h("button", { class: "game-tile", key, "aria-label": t(TITLES[key]), onClick: () => select(key) },
              h("span", { class: "game-tile-art" },
                h("img", { src: `/page/icons8/color/games/${key}.png`, alt: "", width: 100, height: 100, loading: "lazy", decoding: "async" })),
              h("span", { class: "game-tile-caption" },
                h("strong", null, t(TITLES[key])),
                SCORED_GAMES.has(key) ? h("small", null, `${t("gameBest")}: ${readBest(key)}`) : null),
            ),
          )),
        )
      : module === null
        ? h("p", { class: "game-loading" }, t("loading"))
        : !started
          ? h("section", { class: "game-intro" },
            h("p", null, t(TITLES[selected])),
            h("button", { class: "game-primary", onClick: start }, t("gameStart")),
            h(GameHelp, { game: selected, t }),
          )
          : h("div", { class: "game-active-wrap" },
            h(module.Game, { t, lang, restaurantSlug, paused, sound, photos, puzzlePhoto, spicyEnabled }),
            h(GameHelp, { game: selected, t }),
          ),
  );
}

function GameHelp({ game, t }: { game: GameKey; t: (key: string) => string }) {
  return h("div", { class: "game-help" },
    h("details", null, h("summary", null, t("gameFeatures")), h("p", null, t(FEATURES[game]))),
    h("details", null, h("summary", null, t("gameHowToPlay")), h("p", null, t(GUIDES[game]))),
  );
}
