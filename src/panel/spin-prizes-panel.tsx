/** @jsxImportSource react */
import { useEffect, useState, type FormEvent } from "react";
import { realPrizeProbabilityPercent, shouldWarnRealPrizeProbability } from "../shared/daily-games";

type Prize = { id: string; name: string; weight: number; daily_cap: number | null; is_try_again: boolean; active: boolean; sort: number };
type Api = <T = unknown>(url: string, init?: RequestInit) => Promise<T>;

export function SpinPrizesPanel({ restaurantId, t, toast, api }: { restaurantId: string; t: (key: string, values?: Record<string, string>) => string; toast: (message: string) => void; api: Api }) {
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState(""); const [weight, setWeight] = useState(1); const [dailyCap, setDailyCap] = useState(""); const [busy, setBusy] = useState(false);
  const load = () => api<{ data: { prizes: Prize[] } }>(`/api/panel/restaurants/${encodeURIComponent(restaurantId)}/spin-prizes`).then(({ data }) => setPrizes(data.prizes)).catch(() => toast(t("spinPrizeLoadError")));
  useEffect(() => { void load(); }, [restaurantId]);
  const add = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const base = `/api/panel/restaurants/${encodeURIComponent(restaurantId)}/spin-prizes`;
      await api(editing === null ? base : `${base}/${encodeURIComponent(editing)}`, { method: editing === null ? "POST" : "PUT", body: JSON.stringify({ name, weight, daily_cap: dailyCap === "" ? null : Number(dailyCap), is_try_again: false, active: editing === null ? true : prizes.find((prize) => prize.id === editing)?.active ?? true }) });
      setName(""); setWeight(1); setDailyCap(""); setEditing(null); await load(); toast(t("spinPrizeSaved"));
    } catch { toast(t("spinPrizeLimitError")); } finally { setBusy(false); }
  };
  const toggle = async (prize: Prize) => {
    try { await api(`/api/panel/restaurants/${encodeURIComponent(restaurantId)}/spin-prizes/${encodeURIComponent(prize.id)}`, { method: "PUT", body: JSON.stringify({ name: prize.name, weight: prize.weight, daily_cap: prize.daily_cap, is_try_again: prize.is_try_again, active: !prize.active }) }); await load(); }
    catch { toast(t("spinPrizeLimitError")); }
  };
  const edit = (prize: Prize) => { setEditing(prize.id); setName(prize.name); setWeight(prize.weight); setDailyCap(prize.daily_cap === null ? "" : String(prize.daily_cap)); };
  const remove = async (prize: Prize) => { if (!window.confirm(t("confirmDelete"))) return; try { await api(`/api/panel/restaurants/${encodeURIComponent(restaurantId)}/spin-prizes/${encodeURIComponent(prize.id)}`, { method: "DELETE" }); await load(); } catch { toast(t(prize.is_try_again ? "tryAgainRequired" : "prizeHasVouchers")); } };
  const active = prizes.filter(({ active: enabled }) => enabled);
  const totalWeight = active.reduce((sum, item) => sum + item.weight, 0);
  const warningPrizes = active.map(({ weight: itemWeight, is_try_again }) => ({ weight: itemWeight, isTryAgain: is_try_again }));
  return <section><h2>{t("spinPrizes")}</h2><p>{t("spinPrizesHint")}</p>
    <form className="panel-card panel-form" onSubmit={(event) => void add(event)}>
      <label className="panel-field">{t("spinPrizeName")}<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required /></label>
      <label className="panel-field">{t("spinPrizeWeight")}<input type="number" min={1} max={100} value={weight} onChange={(event) => setWeight(Number(event.target.value))} required /></label>
      <label className="panel-field">{t("spinPrizeDailyCap")}<input type="number" min={1} max={200} value={dailyCap} onChange={(event) => setDailyCap(event.target.value)} placeholder={t("unlimited")} /></label>
      <button className="panel-primary" disabled={busy || name.trim() === ""}>{busy ? t("saving") : t(editing === null ? "addSpinPrize" : "saveChanges")}</button>
      {editing !== null && <button type="button" className="panel-secondary" onClick={() => { setEditing(null); setName(""); setDailyCap(""); setWeight(1); }}>{t("cancel")}</button>}
    </form>
    <article className="panel-card"><p>{t("activeSpinPrizes")}: {active.length}/8</p>{shouldWarnRealPrizeProbability(warningPrizes) && <p role="status" className="panel-warning">{t("spinRealPrizeProbabilityWarning", { percent: String(Math.round(realPrizeProbabilityPercent(warningPrizes))) })}</p>}{prizes.map((prize) => <div className="panel-list-row" key={prize.id}><span><strong>{prize.is_try_again ? t("tryAgain") : prize.name}</strong><small>{t("spinPrizeProbability")}: {totalWeight === 0 ? 0 : Math.round(prize.weight * 100 / totalWeight)}%</small></span><label className="panel-switch"><input type="checkbox" checked={prize.active} disabled={prize.is_try_again} onChange={() => void toggle(prize)} /><span /></label>{!prize.is_try_again && <><button className="panel-secondary" type="button" onClick={() => edit(prize)}>{t("edit")}</button><button className="panel-danger" type="button" onClick={() => void remove(prize)}>{t("delete")}</button></>}</div>)}</article>
  </section>;
}
