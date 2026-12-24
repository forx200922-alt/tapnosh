/** @jsxImportSource react */
import { useEffect, useState } from "react";
import { z } from "zod";
import type { TranslationKey } from "../shared/i18n";

const EarningsResponse = z.object({ data: z.object({ from: z.string(), to: z.string(), total: z.number().finite() }) });
type Period = "month" | "year" | "custom";

export function Earnings({ t }: { t: (key: TranslationKey) => string }) {
  const [period, setPeriod] = useState<Period>("month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [result, setResult] = useState<z.infer<typeof EarningsResponse>["data"] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (period === "custom" && !range) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ period });
    if (period === "custom" && range) { query.set("from", range.from); query.set("to", range.to); }
    setResult(null); setFailed(false);
    void fetch(`/api/admin/earnings?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const body: unknown = await response.json();
        const parsed = EarningsResponse.parse(body).data;
        setResult(parsed);
        if (period === "month") { setFrom(parsed.from); setTo(parsed.to); }
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [period, range]);
  return <section className="admin-card earnings-panel" aria-label={t("earnings")}>
    <h2 className="font-bold">{t("earnings")}</h2>
    <div className="earnings-periods">
      {(["month", "year", "custom"] as const).map((option) => <button key={option} type="button"
        className="admin-secondary" aria-pressed={period === option}
        onClick={() => { setPeriod(option); if (option === "custom" && !range && from && to) setRange({ from, to }); }}>
        {t(option === "month" ? "earningsMonth" : option === "year" ? "earningsYear" : "earningsCustom")}
      </button>)}
    </div>
    {period === "custom" && <form className="earnings-periods" onSubmit={(event) => {
      event.preventDefault();
      setRange({ from, to });
    }}>
      <label className="admin-field">{t("earningsFrom")}<input className="admin-input" type="date" required value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
      <label className="admin-field">{t("earningsTo")}<input className="admin-input" type="date" required value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>
      <button className="admin-primary" type="submit">{t("earningsApply")}</button>
    </form>}
    {failed ? <p role="alert">{t("dashboardLoadError")}</p> : result && <div aria-live="polite">
      <span>{t("amountRs")}</span>
      <strong className="admin-stat-value">{result.total.toLocaleString("en-PK")}</strong>
      <p>{result.from} – {result.to}</p>
    </div>}
  </section>;
}
