/** @jsxImportSource react */
import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { dictionaries, type Language } from "../shared/i18n";
import { ResponsiveSidebar, type SidebarItem } from "../shared/responsive-sidebar";
import { ReactUiIcon } from "../shared/react-ui-icon";
import type { UiIconName } from "../shared/ui-icons";
import "../shared/styles.css";
import "./panel.css";
import { MenuPanel } from "./menu-panel";
import { ContentPanel } from "./content-panel";
import { SetupPanel } from "./setup-panel";
import { GamesPanel } from "./games-panel";
import { FeedbackPanel } from "./feedback-panel";
import { WebsitePanel } from "./website-panel";

type Branch = { id: string; name: string; slug: string };
type Account = { businessName: string; plan: string; paidUntil: string | null; billingStatus: "trial" | "active" | "due" | "overdue" | "paused"; billingDaysRemaining: number; amountDueRs: number; packBasic: boolean; packPremium: boolean; packAdvanced: boolean; enabledFeatures: string[] };
type Stats = { card_taps: number; page_opens: number; unique_devices: number; menu_opens: number; quiz_completions: number; most_loved: Array<{ id: string; name: string; hearts: number }>; taps_by_day: Array<{ day: string; taps: number }> };
const root = document.getElementById("root");
if (root === null) throw new Error("Panel root is missing");

function readPanelLanguage(): Language {
  try { return localStorage.getItem("tapnosh-panel-language") === "ur" ? "ur" : "en"; }
  catch { return "en"; }
}

function App() {
  const [language, setLanguage] = useState<Language>(readPanelLanguage);
  const [account, setAccount] = useState<Account | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [restaurantId, setRestaurantId] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [tab, setTab] = useState("home");
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notice, setNotice] = useState("");
  const dict = dictionaries[language] as Record<string, string>;
  const t = (key: string, values?: Record<string, string>) => {
    const message = dict[key] ?? key;
    return values === undefined ? message : message.replace(/\{(\w+)\}/gu, (placeholder, name: string) => values[name] ?? placeholder);
  };
  const load = async () => {
    setLoading(true); setLoadFailed(false); setForbidden(false); setSignOutFailed(false);
    try {
      const session = await api<{ data: { account: Account } }>("/api/panel/session");
      const response = await api<{ data: { items: Branch[] } }>("/api/panel/restaurants");
      setAccount(session.data.account); setBranches(response.data.items);
      setRestaurantId((value) => value || response.data.items[0]?.id || "");
      setSignedIn(true);
    } catch (error) {
      setSignedIn(false);
      if (error instanceof PanelApiError && error.status === 403) setForbidden(true);
      else if (!(error instanceof PanelApiError && error.status === 401)) setLoadFailed(true);
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => { try { localStorage.setItem("tapnosh-panel-language", language); } catch { /* Storage may be disabled. */ } }, [language]);
  useEffect(() => {
    if (signedIn && restaurantId) void api<{ data: Stats }>("/api/panel/stats?restaurant_id=" + encodeURIComponent(restaurantId) + "&range=7").then((value) => setStats(value.data)).catch(() => setStats(null));
  }, [signedIn, restaurantId]);
  const toast = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 3000); };
  const signOut = async () => {
    setSigningOut(true); setSignOutFailed(false);
    try {
      await api("/api/auth/sign-out", { method: "POST", body: JSON.stringify({}) });
      setForbidden(false); setSignedIn(false); setAccount(null); setBranches([]); setRestaurantId("");
    } catch { setSignOutFailed(true); if (signedIn) toast(t("serverError")); }
    finally { setSigningOut(false); }
  };
  if (loading) return <main className="panel-login"><p role="status">{t("loading")}</p></main>;
  if (forbidden) return <main className="panel-login"><section className="panel-card panel-login-card"><p role="alert">{t("forbidden")}</p><p>{t("panelAccountSwitchHelp")}</p>{signOutFailed && <p role="alert">{t("serverError")}</p>}<button className="panel-primary" disabled={signingOut} onClick={() => void signOut()}>{t("signOut")}</button></section></main>;
  if (loadFailed) return <main className="panel-login"><section className="panel-card panel-login-card"><p role="alert">{t("serverError")}</p><button className="panel-primary" onClick={() => void load()}>{t("retry")}</button><p>{t("panelAccountSwitchHelp")}</p>{signOutFailed && <p role="alert">{t("serverError")}</p>}<button className="panel-secondary" disabled={signingOut} onClick={() => void signOut()}>{t("signOut")}</button></section></main>;
  if (!signedIn) return <Login t={t} onLogin={() => void load()} />;
  const hasFeature = (key: string) => account?.enabledFeatures.includes(key) ?? false;
  const selectedBranch = branches.find((item) => item.id === restaurantId);
  const nav = [["home", "panelHome"], ["pictureMenu", "pictureMenuTitle"], ["website", "websiteTitle"], ...(hasFeature("deals") ? [["deals", "deals"] as const] : []), ...(hasFeature("feedback") ? [["feedback", "feedbackInbox"] as const] : []), ["setup", "setup"], ...(hasFeature("games") ? [["games", "gamesSettings"] as const] : []), ["account", "account"]] as const;
  const desktopItems: SidebarItem[] = nav.map(([key, label]) => ({ id: key, label: t(label), icon: <PanelNavIcon name={key} />, active: tab === key || (key === "pictureMenu" && tab === "menu"), onSelect: () => setTab(key) }));
  return <main className="panel-shell">
    <header className="panel-topbar">
      <div className="panel-brand-line"><span><strong>{selectedBranch?.name ?? account?.businessName ?? t("panelTitle")}</strong><small>{t("panelTitle")}</small></span></div>
      <div className="panel-top-actions">
        {branches.length > 1 && <label className="panel-branch">{t("branch")}<select value={restaurantId} onChange={(event) => setRestaurantId(event.target.value)}>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        {selectedBranch && <a className="panel-secondary" aria-label={`${t("landingOpenLive")} ${selectedBranch.name}`} href={`/r/${encodeURIComponent(selectedBranch.slug)}`} target="_blank" rel="noopener noreferrer">{t("landingOpenLive")}</a>}
        <button className="panel-language" onClick={() => setLanguage(language === "en" ? "ur" : "en")}>{language === "en" ? "RU" : "EN"}</button>
      </div>
    </header>
    <section className="panel-content">
      {account?.billingStatus === "due" && <aside className="panel-billing-due" role="status">{t("feeDueBanner").replace("{date}", account.paidUntil ?? "—").replace("{days}", String(account.billingDaysRemaining))}</aside>}
      {account?.billingStatus === "overdue" ? <article className="panel-card panel-billing-lock" role="alert"><h1>{t("subscriptionOverdue")}</h1><p>{t("paidUntil")}: {account.paidUntil ?? "—"}</p><p>{t("amountDue")}: Rs {account.amountDueRs}</p></article> : <>
      {tab === "home" && <Home stats={stats} t={t} />}
      {tab === "menu" && hasFeature("menu") && <MenuPanel key={restaurantId} restaurantId={restaurantId} t={t} toast={toast} />}
      {tab === "website" && restaurantId && <WebsitePanel key={restaurantId} restaurantId={restaurantId} t={t} toast={toast} />}
      {tab === "deals" && hasFeature("deals") && <ContentPanel key={restaurantId} restaurantId={restaurantId} t={t} toast={toast} />}
      {tab === "feedback" && hasFeature("feedback") && <FeedbackPanel key={restaurantId} restaurantId={restaurantId} t={t} api={api} />}
      {tab === "pictureMenu" && restaurantId && <SetupPanel key={restaurantId} restaurantId={restaurantId} t={t} toast={toast} menuOnly menuEditingLocked={account?.plan === "onetime"} openMenu={() => setTab("menu")} />}
      {tab === "setup" && <SetupPanel key={restaurantId} restaurantId={restaurantId} t={t} toast={toast} advanced={account?.packAdvanced ?? false} openMenu={() => setTab("menu")} />}
      {tab === "games" && hasFeature("games") && (account?.packPremium || account?.packAdvanced) && <GamesPanel key={restaurantId} restaurantId={restaurantId} t={t} toast={toast} api={api} advanced={account.packAdvanced} kidsIncluded={hasFeature("kids_corner")} triviaIncluded={hasFeature("table_trivia")} />}
      {tab === "account" && <AccountPanel account={account} t={t} toast={toast} onSignOut={signOut} />}
      </>}
    <footer className="panel-help-footer">
      <div className="panel-help-copy"><span className="panel-help-icon" aria-hidden="true"><PanelNavIcon name="feedback" /></span><span><strong>{t("helpPanelPrompt")}</strong><small>{t("helpPanelDescription")}</small></span></div>
      <a className="panel-help-action" href={`/help${restaurantId ? `?restaurant_id=${encodeURIComponent(restaurantId)}` : ""}`}><span>{t("helpTitle")}</span><ReactUiIcon name="arrow-right" size={17} /></a>
    </footer>
    </section>
    <ResponsiveSidebar className="panel-tabbar" navClassName="panel-tabbar-nav" itemClassName="panel-sidebar-item" iconBoxClassName="panel-nav-icon-box" labelClassName="panel-nav-label" signOutClassName="panel-signout" navLabel={t("panelTitle")} items={desktopItems} signOutLabel={t("signOut")} signOutIcon={<PanelNavIcon name="signOut" />} onSignOut={signOut} mobile={{ className: "panel-mobile-tabbar", menuClassName: "panel-more-menu", itemClassName: "panel-mobile-item", moreItemClassName: "panel-mobile-more", menuItemClassName: "panel-more-menu-item", iconBoxClassName: "panel-nav-icon-box", navLabel: t("panelTitle"), moreLabel: t("more"), moreIcon: <PanelNavIcon name="more" />, moreMenuLabel: t("moreNavigation"), signOutInMenu: true }} />
    {notice && <div className="panel-toast" role="status">{notice}</div>}
  </main>;
}

function PanelNavIcon({ name }: { name: string }) {
  const icons: Record<string, UiIconName> = {
    home: "house", menu: "book-open", pictureMenu: "image", deals: "ticket",
    feedback: "message-square", setup: "settings", website: "globe",
    games: "gamepad-2", account: "contact", more: "ellipsis", signOut: "log-out",
  };
  return <ReactUiIcon name={icons[name] ?? "shapes"} size={22} className="panel-nav-icon" />;
}

function Login({ t, onLogin }: { t: (key: string) => string; onLogin: () => void }) {
  const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    try { await api("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) }); onLogin(); }
    catch (error) {
      setError(t(error instanceof PanelApiError && error.status === 429 ? "tooManyAttempts" :
        error instanceof PanelApiError && error.status === 401 ? "invalidCredentials" : "serverError"));
    }
  };
  return <main className="panel-login"><form className="panel-card panel-login-card" onSubmit={(event) => void submit(event)}>
    <h1>{t("panelTitle")}</h1>
    <label className="panel-field">{t("username")}<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
    <label className="panel-field">{t("password")}<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
    {error && <p className="panel-error">{error}</p>}<button className="panel-primary">{t("signIn")}</button><a className="panel-help-link" href="/help"><PanelNavIcon name="feedback" /><span>{t("helpTitle")}</span><ReactUiIcon name="arrow-right" size={17} /></a>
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

export class PanelApiError extends Error {
  constructor(readonly status: number, readonly code: string | null) { super("Request failed"); }
}

export async function api<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(url, { ...init, credentials: "include", headers });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = z.object({ error: z.object({ code: z.string() }) }).safeParse(result);
    throw new PanelApiError(response.status, parsed.success ? parsed.data.error.code : null);
  }
  return result as T;
}

createRoot(root).render(<App />);
