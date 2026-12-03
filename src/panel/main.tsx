/** @jsxImportSource react */
import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { dictionaries, type Language } from "../shared/i18n";
import "../shared/styles.css";
import "./panel.css";
import { MenuPanel } from "./menu-panel";
import { ContentPanel } from "./content-panel";
import { SetupPanel } from "./setup-panel";
import { GamesPanel } from "./games-panel";

type Branch = { id: string; name: string; slug: string };
type Account = { businessName: string; plan: string; paidUntil: string | null; packBasic: boolean; packPremium: boolean; packAdvanced: boolean };
type Stats = { card_taps: number; page_opens: number; unique_devices: number; menu_opens: number; quiz_completions: number; most_loved: Array<{ id: string; name: string; hearts: number }>; taps_by_day: Array<{ day: string; taps: number }> };
const root = document.getElementById("root");
if (root === null) throw new Error("Panel root is missing");

function App() {
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem("tapnosh-panel-language") === "ur" ? "ur" : "en");
  const [account, setAccount] = useState<Account | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [restaurantId, setRestaurantId] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [tab, setTab] = useState("home");
  const [signedIn, setSignedIn] = useState(false);
  const [notice, setNotice] = useState("");
  const dict = dictionaries[language] as Record<string, string>;
  const t = (key: string) => dict[key] ?? key;
  const load = async () => {
    try {
      const session = await api<{ data: { account: Account } }>("/api/panel/session");
      const response = await api<{ data: { items: Branch[] } }>("/api/panel/restaurants");
      setAccount(session.data.account); setBranches(response.data.items);
      setRestaurantId((value) => value || response.data.items[0]?.id || "");
      setSignedIn(true);
    } catch { setSignedIn(false); }
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => { localStorage.setItem("tapnosh-panel-language", language); }, [language]);
  useEffect(() => {
    if (signedIn && restaurantId) void api<{ data: Stats }>("/api/panel/stats?restaurant_id=" + encodeURIComponent(restaurantId) + "&range=7").then((value) => setStats(value.data)).catch(() => setStats(null));
  }, [signedIn, restaurantId]);
  const toast = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 3000); };
  if (!signedIn) return <Login t={t} onLogin={() => void load()} />;
  const nav = [["home", "panelHome"], ["menu", "menu"], ["deals", "deals"], ["setup", "setup"], ...(account?.packPremium && !account.packAdvanced ? [["games", "gamesSettings"] as const] : []), ["account", "account"]] as const;
  return <main className="panel-shell">
    <header className="panel-topbar">
      <div><strong>{account?.businessName ?? t("panelTitle")}</strong><small>{t("panelTitle")}</small></div>
      <div className="panel-top-actions">
        {branches.length > 1 && <label className="panel-branch">{t("branch")}<select value={restaurantId} onChange={(event) => setRestaurantId(event.target.value)}>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        <button className="panel-language" onClick={() => setLanguage(language === "en" ? "ur" : "en")}>{language === "en" ? "RU" : "EN"}</button>
      </div>
    </header>
    <section className="panel-content">
      {tab === "home" && <Home stats={stats} t={t} />}
      {tab === "menu" && <MenuPanel restaurantId={restaurantId} t={t} toast={toast} />}
      {tab === "deals" && <ContentPanel restaurantId={restaurantId} t={t} toast={toast} />}
      {tab === "setup" && <SetupPanel restaurantId={restaurantId} t={t} toast={toast} advanced={account?.packAdvanced ?? false} />}
      {tab === "games" && account?.packPremium && !account.packAdvanced && <GamesPanel restaurantId={restaurantId} t={t} toast={toast} api={api} />}
      {tab === "account" && <AccountPanel account={account} t={t} toast={toast} onSignOut={async () => { await api("/api/auth/logout", { method: "POST" }).catch(() => undefined); setSignedIn(false); }} />}
    </section>
    <nav className="panel-tabbar" aria-label={t("panelTitle")}>{nav.map(([key, label]) => <button key={key} aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}>{t(label)}</button>)}</nav>
    {notice && <div className="panel-toast" role="status">{notice}</div>}
  </main>;
}

function Login({ t, onLogin }: { t: (key: string) => string; onLogin: () => void }) {
  const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    try { await api("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) }); onLogin(); }
    catch { setError(t("invalidCredentials")); }
  };
  return <main className="panel-login"><form className="panel-card panel-login-card" onSubmit={(event) => void submit(event)}>
    <h1>{t("panelTitle")}</h1>
    <label className="panel-field">{t("username")}<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
    <label className="panel-field">{t("password")}<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
    {error && <p className="panel-error">{error}</p>}<button className="panel-primary">{t("signIn")}</button>
  </form></main>;
}

function Home({ stats, t }: { stats: Stats | null; t: (key: string) => string }) {
  if (stats === null) return <><h1>{t("recentStats")}</h1><p>{t("noStats")}</p></>;
  const values: Array<[string, number]> = [["taps", stats.card_taps], ["pageOpens", stats.page_opens], ["uniqueDevices", stats.unique_devices], ["menuOpens", stats.menu_opens], ["quizCompletions", stats.quiz_completions]];
  return <><h1>{t("recentStats")}</h1><div className="panel-stat-grid">{values.map(([key, number]) => <article className="panel-card panel-stat" key={key}><span>{t(key)}</span><strong>{number}</strong></article>)}</div>
    <article className="panel-card"><h2>{t("mostLoved")}</h2>{stats.most_loved.map((item) => <p className="panel-list-row" key={item.id}><span>{item.name}</span><strong>{item.hearts}</strong></p>)}</article>
    <article className="panel-card"><h2>{t("taps")}</h2><div className="panel-bars">{stats.taps_by_day.map((day) => <div key={day.day}><span style={{ height: Math.max(4, Math.min(day.taps * 8, 120)) + "px" }} /><small>{day.day.slice(5)}</small></div>)}</div></article>
  </>;
}

function AccountPanel({ account, t, toast, onSignOut }: { account: Account | null; t: (key: string) => string; toast: (message: string) => void; onSignOut: () => Promise<void> }) {
  const [current, setCurrent] = useState(""); const [next, setNext] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try { await api("/api/panel/password", { method: "POST", body: JSON.stringify({ current, new: next }) }); setCurrent(""); setNext(""); toast(t("passwordChanged")); }
    catch { toast(t("invalidRequest")); }
  };
  return <><h1>{t("account")}</h1><article className="panel-card"><h2>{t("accountPlan")}</h2><p>{t("plan")}: {account?.plan ?? "—"}</p><p>{t("paidUntil")}: {account?.paidUntil ?? "—"}</p><p>{t("basicPack")}: {account?.packBasic ? t("active") : "—"}</p><p>{t("premiumPack")}: {account?.packPremium ? t("active") : "—"}</p><p>{t("advancedPack")}: {account?.packAdvanced ? t("active") : "—"}</p></article>
    <form className="panel-card panel-form" onSubmit={(event) => void submit(event)}><h2>{t("changePassword")}</h2><label className="panel-field">{t("currentPassword")}<input type="password" value={current} onChange={(event) => setCurrent(event.target.value)} required /></label><label className="panel-field">{t("newPassword")}<input type="password" minLength={10} value={next} onChange={(event) => setNext(event.target.value)} required /></label><button className="panel-primary">{t("changePassword")}</button></form>
    <button className="panel-secondary" onClick={() => void onSignOut()}>{t("signOut")}</button></>;
}

export async function api<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(url, { ...init, credentials: "include", headers });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error("Request failed");
  return result as T;
}

createRoot(root).render(<App />);
