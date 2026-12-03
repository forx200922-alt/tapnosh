/** @jsxImportSource react */
import { useEffect, useState } from "react";
import { ADULT_GAME_KEYS, type AdultGameKey } from "../shared/constants";
import { GamesSelectionResponseSchema } from "../shared/game-access";
const LABELS: Record<AdultGameKey, string> = { snake: "gameSnake", "sky-shooter": "gameSkyShooter", "block-drop": "gameBlockDrop", "truth-dare": "gameTruthDare" };
export function GamesPanel({ restaurantId, t, toast, api }: { restaurantId: string; t: (key: string) => string; toast: (message: string) => void; api: <T = unknown>(url: string, init?: RequestInit) => Promise<T> }) {
  const [selected, setSelected] = useState<AdultGameKey[]>([]); const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; void api<unknown>(`/api/panel/games?restaurant_id=${encodeURIComponent(restaurantId)}`).then((value) => { const parsed = GamesSelectionResponseSchema.safeParse(value); if (!parsed.success) throw new Error("Invalid game settings response"); if (live) setSelected(parsed.data.data.games_enabled); }).catch(() => { if (live) setSelected(["snake", "truth-dare"]); }); return () => { live = false; }; }, [restaurantId]);
  const toggle = (key: AdultGameKey) => setSelected((current) => current.includes(key) ? current.filter((item) => item !== key) : current.length < 2 ? [...current, key] : current);
  const save = async () => { if (selected.length !== 2) return; setBusy(true); try { const value = await api<unknown>("/api/panel/games", { method: "PUT", body: JSON.stringify({ restaurant_id: restaurantId, games_enabled: selected }) }); if (!GamesSelectionResponseSchema.safeParse(value).success) throw new Error("Invalid game settings response"); toast(t("gamesSaved")); } catch { toast(t("gamesSaveError")); } finally { setBusy(false); } };
  return <section><h1>{t("gamesSettings")}</h1><p>{t("chooseTwoGames")}</p><div className="panel-card panel-form">{ADULT_GAME_KEYS.map((key) => <label className="panel-field game-setting-option" key={key}><input type="checkbox" checked={selected.includes(key)} disabled={!selected.includes(key) && selected.length >= 2} onChange={() => toggle(key)} />{t(LABELS[key])}</label>)}<button className="panel-primary" disabled={busy || selected.length !== 2} onClick={() => void save()}>{busy ? t("saving") : t("save")}</button></div></section>;
}
