/** @jsxImportSource react */
import { ReactUiIcon } from "../shared/react-ui-icon";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ADULT_GAME_KEYS, ADULT_GAME_LABELS, KIDS_GAME_KEYS, type AdultGameKey, type KidsGameKey } from "../shared/constants";
import { GamesSelectionResponseSchema } from "../shared/game-access";

const ADULT = ADULT_GAME_KEYS.map((key, index) => ({ key, guide: ["guideSnake", "guideSkyShooter", "guideBlockDrop", "guideTruthDare", "guideTileMerge", "guideStack3d", "guideMaze3d", "guideParity", "guideSudoku", "guideAsteroids", "guidePrism", "guideZop"][index] ?? "gamesSettings" }));
const KIDS = KIDS_GAME_KEYS.map((key, index) => ({ key, guide: ["guideColouring", "guideMemory", "guidePuzzle", "guideDoodle"][index] ?? "gamesSettings" }));
const TriviaResponseSchema = z.strictObject({ data: z.strictObject({ items: z.array(z.strictObject({ nickname: z.string(), score: z.number().int().nonnegative(), tableNumber: z.number().int().positive(), createdAt: z.number().int() })) }) });
const SpicyResponseSchema = z.strictObject({ data: z.strictObject({ spicy_enabled: z.boolean() }) });

export function GamesPanel({ restaurantId, t, toast, api, advanced, kidsIncluded, triviaIncluded }: { restaurantId: string; t: (key: string, values?: Record<string, string>) => string; toast: (message: string) => void; api: <T = unknown>(url: string, init?: RequestInit) => Promise<T>; advanced: boolean; kidsIncluded: boolean; triviaIncluded: boolean }) {
  const [selected, setSelected] = useState<AdultGameKey[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [range, setRange] = useState<"today" | "all">("today");
  const [trivia, setTrivia] = useState<z.infer<typeof TriviaResponseSchema>["data"]["items"]>([]);
  const [triviaError, setTriviaError] = useState(false);
  const [spicyEnabled, setSpicyEnabled] = useState(false);
  const [spicyBusy, setSpicyBusy] = useState(false);
  const [spicyLoadError, setSpicyLoadError] = useState(false);
  useEffect(() => {
    if (advanced) { setSelected([...ADULT_GAME_KEYS]); setLoadError(false); return; }
    let live = true;
    void api<unknown>(`/api/panel/games?restaurant_id=${encodeURIComponent(restaurantId)}`).then((value) => {
      const parsed = GamesSelectionResponseSchema.safeParse(value);
      if (!parsed.success) throw new Error("invalid_game_settings_response");
      if (live) { setSelected(parsed.data.data.games_enabled); setLoadError(false); }
    }).catch(() => { if (live) { setSelected([]); setLoadError(true); } });
    return () => { live = false; };
  }, [restaurantId, advanced]);
  useEffect(() => {
    let live = true;
    void api<unknown>(`/api/panel/games/settings?restaurant_id=${encodeURIComponent(restaurantId)}`).then((value) => {
      const parsed = SpicyResponseSchema.safeParse(value);
      if (!parsed.success) throw new Error("invalid_game_settings_response");
      if (live) { setSpicyEnabled(parsed.data.data.spicy_enabled); setSpicyLoadError(false); }
    }).catch(() => { if (live) setSpicyLoadError(true); });
    return () => { live = false; };
  }, [restaurantId]);
  useEffect(() => {
    if (!triviaIncluded) return;
    let live = true;
    void api<unknown>(`/api/panel/trivia-leaderboard?restaurant_id=${encodeURIComponent(restaurantId)}&range=${range}`).then((value) => {
      const parsed = TriviaResponseSchema.safeParse(value);
      if (!parsed.success) throw new Error("invalid_trivia_leaderboard_response");
      if (live) { setTrivia(parsed.data.data.items); setTriviaError(false); }
    }).catch(() => { if (live) { setTrivia([]); setTriviaError(true); } });
    return () => { live = false; };
  }, [restaurantId, range, triviaIncluded]);
  const toggle = (key: AdultGameKey) => setSelected((current) => current.includes(key) ? current.filter((item) => item !== key) : current.length < 2 ? [...current, key] : current);
  const save = async () => { if (advanced || selected.length !== 2) return; setBusy(true); try { const value = await api<unknown>("/api/panel/games", { method: "PUT", body: JSON.stringify({ restaurant_id: restaurantId, games_enabled: selected }) }); if (!GamesSelectionResponseSchema.safeParse(value).success) throw new Error("invalid_game_settings_response"); toast(t("gamesSaved")); } catch { toast(t("gamesSaveError")); } finally { setBusy(false); } };
  const saveSpicy = async (enabled: boolean) => { setSpicyBusy(true); try { const value = await api<unknown>("/api/panel/games/settings", { method: "PUT", body: JSON.stringify({ restaurant_id: restaurantId, spicy_enabled: enabled }) }); const parsed = SpicyResponseSchema.safeParse(value); if (!parsed.success) throw new Error("invalid_game_settings_response"); setSpicyEnabled(parsed.data.data.spicy_enabled); toast(t("gamesSaved")); } catch { toast(t("gamesSaveError")); } finally { setSpicyBusy(false); } };
  return <section className="panel-games"><h1>{t("gamesSettings")}</h1><p>{t(advanced ? "advancedGamesIncluded" : "chooseTwoGames")}</p>
    {loadError ? <p role="alert">{t("gamesLoadError")}</p> : <div className="panel-game-grid">{ADULT.map(({ key, guide }) => {
      const included = advanced || selected.includes(key);
      return <article className="panel-card panel-game-option" key={key}><img className="panel-game-thumbnail" src={`/page/icons8/color/games/${key}.png`} alt="" loading="lazy" /><div className="panel-game-copy"><h2>{t(ADULT_GAME_LABELS[key])}</h2><p>{t(guide)}</p><small>{t(included ? "gameIncluded" : "gameNotIncluded")}</small></div>{advanced ? <span className="panel-game-included" aria-label={t("gameIncluded")}><ReactUiIcon name="circle-check" size={24} /></span> : <label className="panel-switch"><input aria-label={t(ADULT_GAME_LABELS[key])} type="checkbox" checked={selected.includes(key)} disabled={!selected.includes(key) && selected.length >= 2} onChange={() => toggle(key)} /><span /></label>}</article>;
    })}</div>}
    {!advanced && <button className="panel-primary" disabled={busy || loadError || selected.length !== 2} onClick={() => void save()}>{busy ? t("saving") : t("save")}</button>}
    <section className="panel-games-subsection"><h2>{t("truthDareSettings")}</h2><p>{t("truthDareSpicyDescription")}</p>{spicyLoadError ? <p role="alert">{t("gamesLoadError")}</p> : <label className="panel-switch"><input type="checkbox" checked={spicyEnabled} disabled={spicyBusy} onChange={(event) => void saveSpicy(event.currentTarget.checked)} /><span />{t("truthDareSpicyEnabled")}</label>}</section>
    <section className="panel-games-subsection"><h2>{t("kidsCornerTitle")}</h2><p>{t(kidsIncluded ? "kidsGamesIncluded" : "kidsGamesNotIncluded")}</p><div className="panel-game-grid">{KIDS.map(({ key, guide }) => <article className="panel-card panel-game-option" key={key}><img className="panel-game-thumbnail" src={`/page/icons8/color/games/${key}.png`} alt="" loading="lazy" /><div className="panel-game-copy"><h3>{t(KIDS_LABELS[key])}</h3><p>{t(guide)}</p><small>{t(kidsIncluded ? "gameIncluded" : "gameNotIncluded")}</small></div></article>)}</div></section>
    {triviaIncluded && <section className="panel-games-subsection"><h2>{t("triviaLeaderboard")}</h2><label className="panel-field">{t("triviaLeaderboardRange")}<select value={range} onChange={(event) => setRange(event.target.value as "today" | "all")}><option value="today">{t("triviaLeaderboardToday")}</option><option value="all">{t("triviaLeaderboardAll")}</option></select></label><p>{t("triviaSettingsSummary")}</p>{triviaError ? <p role="alert">{t("gamesLoadError")}</p> : trivia.length === 0 ? <p>{t("triviaLeaderboardEmpty")}</p> : <ol className="panel-trivia-ranks">{trivia.map((item, index) => <li key={`${item.nickname}-${item.createdAt}-${index}`}><span>{index + 1}. {item.nickname}</span><strong>{item.score}</strong><small>{t("feedbackTable", { number: String(item.tableNumber) })} · {new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" }).format(item.createdAt)}</small></li>)}</ol>}</section>}
  </section>;
}

const KIDS_LABELS: Record<KidsGameKey, string> = { colouring: "gameColouring", "memory-match": "gameMemory", "sliding-puzzle": "gamePuzzle", "doodle-pad": "gameDoodle" };
