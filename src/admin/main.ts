import { createElement as h, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { z } from "zod";
import { dictionaries, type TranslationKey } from "../shared/i18n";
import "../shared/styles.css";
import "./admin.css";
import "./admin-polish.css";
import "./earnings.css";
import { Earnings } from "./earnings";
import { WebsiteEditor } from "./website-editor";
import { FEATURE_BLOCKS } from "../shared/blocks";
import { getEnabledFeatures, type FeatureKey } from "../shared/entitlements";
import { pricing, type Pricing } from "../config/pricing";
import { ResponsiveSidebar, type SidebarItem } from "../shared/responsive-sidebar";
import { ReactUiIcon } from "../shared/react-ui-icon";
import type { UiIconName } from "../shared/ui-icons";
import { SettingsPage } from "./settings-page";
import { LandingEditor } from "./landing-editor";
import { addCalendarMonthsClamped, addDaysToDayKey, dayKey, lastDayOfMonth } from "../shared/time";
import { BILLING_DEFAULT_TRIAL_DAYS, BILLING_MAX_ADVANCE_MONTHS, SUPPORT_UNREAD_REFRESH_MS } from "../shared/constants";
import { SupportInbox } from "./support";
import { RiddlesAdmin } from "./riddles-admin";
import { CartoonsAdmin } from "./cartoons-admin";

type Screen = "dashboard" | "accounts" | "restaurants" | "cards" | "newCards" | "landing" | "settings" | "support" | "riddles" | "cartoons";
type AccountRow = { id: string; businessName: string; ownerName: string; ownerPhone: string; plan: string; status: string; trialEndsAt: string; trialEnabled?: boolean; handoverOn?: string | null; dueDate?: string | null; daysRemaining?: number; cardsPlanned?: number; pricePerCardSnapshot?: number | null; latestPaymentId?: string | null; paidUntil: string | null; graceDays: number };
type RestaurantRow = { restaurant: { id: string; name: string; slug: string }; account: { businessName: string; status: string } };
type RestaurantDetails = { restaurant: { id: string; name: string; slug: string; address: string | null }; account: AccountRow; payments: PaymentRow[] };
type CardRow = { id: string; code: string; restaurant_id: string; restaurant_name: string; table_number: number; status: string; owner_name: string; owner_phone: string; company: string; notes: string | null; nfc_url: string };
type PaymentRow = { id: string; kind: string; amountRs: number; paymentMethod: string | null; method?: string | null; paidOn: string; coversFrom: string | null; coversTo: string | null; periodStart?: string | null; periodEnd?: string | null; note: string | null; voidedAt: Date | number | null; voidReason: string | null; packKey: string | null; planAtPayment?: string };
type AccountDetails = { account: AccountRow; owner: { username: string | null }; payments: PaymentRow[] };
type PaymentAccountRow = AccountRow;
type RenewalRow = { id: string; business_name: string; due_date: string | null; owner_phone: string; paid_until?: string | null };
type DashboardData = { cards_total: number; cards_active: number; paid_count: number; unpaid_count: number; paused_count: number; trials_count: number; due_next_7_days: RenewalRow[]; in_grace: RenewalRow[]; blocked: RenewalRow[]; reminder_template: string; landing_cta_counts?: { whatsapp_total: number; trial_total: number; whatsapp_7d: number; trial_7d: number } };
type AccountOption = Pick<AccountRow, "id" | "businessName">;
const AccountOptionsSchema = z.strictObject({ data: z.strictObject({ items: z.array(z.strictObject({ id: z.string().min(1), businessName: z.string() })) }) });

async function loadAllAccountOptions(t: (key: TranslationKey) => string): Promise<AccountOption[]> {
  const response = await request<unknown>("/api/admin/accounts/options");
  const parsed = AccountOptionsSchema.safeParse(response);
  if (!parsed.success) throw new Error(t("serverError"));
  return parsed.data.data.items;
}

const navScreens: Array<{ key: Screen; label: TranslationKey }> = [
  { key: "dashboard", label: "dashboard" }, { key: "accounts", label: "accounts" },
  { key: "restaurants", label: "restaurants" }, { key: "cards", label: "cards" }, { key: "newCards", label: "newCards" }, { key: "landing", label: "landingPage" }, { key: "settings", label: "settings" }, { key: "support", label: "support" }, { key: "riddles", label: "riddles" }, { key: "cartoons", label: "cartoons" },
];
const screenSubtitles: Record<Screen, TranslationKey> = {
  dashboard: "adminDashboardSubtitle", accounts: "adminAccountsSubtitle", restaurants: "adminRestaurantsSubtitle",
  cards: "adminCardsSubtitle", newCards: "adminNewCardsSubtitle", landing: "adminLandingSubtitle",
  settings: "adminSettingsSubtitle", support: "adminSupportSubtitle", riddles: "adminRiddlesSubtitle", cartoons: "cartoonsDescription",
};
const featureLabelKeys: Record<FeatureKey, TranslationKey> = {
  google_review: "blockGoogleReview", wifi: "blockWifi", pic_menu: "blockPicMenu", menu: "blockMenu", deals: "blockDeals",
  find_your_taste: "blockTaste", daily_spin: "blockSpin", daily_challenge: "blockChallenge", table_trivia: "blockTrivia",
  games: "blockGames", kids_corner: "blockKids", testimonials: "blockTestimonials", split_bill: "blockSplitBill",
  payment_details: "blockPaymentDetails", feedback: "blockFeedback",
};

function App() {
  const t = (key: TranslationKey) => dictionaries.en[key];
  const [signedIn, setSignedIn] = useState(false);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [payAccountId, setPayAccountId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [unreadSupport, setUnreadSupport] = useState(0);

  useEffect(() => {
    void request<{ data: { id: string } }>("/api/admin/session").then(() => setSignedIn(true)).catch(() => setSignedIn(false)).finally(() => setLoading(false));
  }, []);
  const refreshUnreadSupport = () => { void request<{ data: { count: number } }>("/api/admin/support/unread-count").then((result) => setUnreadSupport(result.data.count)).catch(() => undefined); };
  useEffect(() => {
    if (!signedIn) return;
    refreshUnreadSupport();
    const interval = window.setInterval(refreshUnreadSupport, SUPPORT_UNREAD_REFRESH_MS);
    return () => window.clearInterval(interval);
  }, [signedIn]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 6000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const navigate = (next: Screen) => {
    setMessage(""); setScreen(next); setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const signOut = async () => {
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
    setSignedIn(false);
    setMessage(t("logoutSuccess"));
  };

  if (loading) return h("main", { className: "login-page" }, h("p", null, t("loading")));
  if (!signedIn) return h(Login, { t, onSuccess: () => { setSignedIn(true); setScreen("dashboard"); } });

  return h("div", { className: "admin-shell" },
    h(Sidebar, { screen, setScreen: navigate, t, onSignOut: signOut, menuOpen, closeMenu: () => setMenuOpen(false), unreadSupport }),
    menuOpen && h("button", { className: "admin-drawer-backdrop", "aria-label": t("closeMenu"), onClick: () => setMenuOpen(false) }),
    h("main", { className: "admin-main" },
      h("header", { className: "admin-topbar" },
        h("button", { className: "admin-menu-trigger", "aria-label": t("panelMenu"), "aria-expanded": menuOpen, onClick: () => setMenuOpen((open) => !open) }, h(ReactUiIcon, { name: "menu" })),
        h("div", { className: "admin-heading-group" }, h("h1", { className: "admin-page-title" }, t(screen === "newCards" ? "newCards" : screen === "landing" ? "landingPage" : screen)), h("p", { className: "admin-page-description" }, t(screenSubtitles[screen]))),
        h("div", { className: "admin-topbar-actions" },
          h("button", { className: "admin-secondary admin-mobile-signout", onClick: signOut }, t("signOut")),
        ),
      ),
      message && h("div", { className: "admin-notice", role: "status" }, h("span", null, message),
        h("button", { type: "button", "aria-label": t("dismissNotice"), onClick: () => setMessage("") }, h(ReactUiIcon, { name: "close", size: 20 }))),
      screen === "dashboard" && h(Dashboard, { t, onSelectAccount: (id: string) => { setAccountId(id); navigate("accounts"); }, onPayAccount: (id: string) => { setAccountId(null); setPayAccountId(id); navigate("accounts"); } }),
      screen === "accounts" && h(Accounts, { t, selectedId: accountId, clearSelected: () => setAccountId(null), payAccountId, clearPayAccount: () => setPayAccountId(null), setMessage }),
      screen === "restaurants" && h(Restaurants, { t, setMessage }),
      screen === "cards" && h(Cards, { t, setMessage }),
      screen === "newCards" && h(NewCards, { t, setMessage, goToCards: () => { setScreen("cards"); window.scrollTo({ top: 0, behavior: "instant" }); } }),
      screen === "landing" && h(LandingEditor, { setMessage, t }),
      screen === "settings" && h(SettingsPage, { t }),
      screen === "support" && h(SupportInbox, { t, onUnreadChange: refreshUnreadSupport }),
      screen === "riddles" && h(RiddlesAdmin, { t }),
      screen === "cartoons" && h(CartoonsAdmin, { t }),
    ),
  );
}

function Login({ t, onSuccess }: { t: (key: TranslationKey) => string; onSuccess: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await request("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) });
      await request("/api/admin/session"); onSuccess();
    } catch { setError(t("invalidCredentials")); } finally { setBusy(false); }
  };
  return h("main", { className: "login-page" }, h("section", { className: "admin-card login-card" },
    h("div", { className: "admin-topbar" }, h("strong", { className: "admin-brand", style: { color: "var(--navy)", padding: 0 } }, t("adminTitle"))),
    h("h1", { className: "text-2xl font-bold mb-6" }, t("loginTitle")),
    h("form", { onSubmit: (event: React.FormEvent) => void submit(event) },
      h(Field, { label: t("username"), value: username, onChange: setUsername, autoComplete: "username" }),
      h(Field, { label: t("password"), value: password, onChange: setPassword, type: "password", autoComplete: "current-password" }),
      error && h("p", { role: "alert", className: "mb-4", style: { color: "var(--danger)" } }, error),
      h("button", { className: "admin-primary w-full", disabled: busy }, busy ? t("loading") : t("signIn")),
    ),
  ));
}

function Sidebar({ screen, setScreen, t, onSignOut, menuOpen, closeMenu, unreadSupport }: { screen: Screen; setScreen: (screen: Screen) => void; t: (key: TranslationKey) => string; onSignOut: () => void; menuOpen: boolean; closeMenu: () => void; unreadSupport: number }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeMenu(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeMenu]);
  const items: SidebarItem[] = navScreens.map((item) => ({ id: item.key, label: t(item.label), icon: h(NavIcon, { screen: item.key }), active: screen === item.key, onSelect: () => setScreen(item.key), ...(item.key === "support" ? { badgeCount: unreadSupport } : {}) }));
  return h(ResponsiveSidebar, {
    className: "admin-sidebar", navClassName: "admin-sidebar-nav", itemClassName: "admin-nav-button",
    iconBoxClassName: "admin-nav-icon-box", labelClassName: "admin-nav-label", signOutClassName: "admin-nav-button admin-sidebar-signout",
    navLabel: t("adminNavigation"), items, signOutLabel: t("signOut"), signOutIcon: h(NavIcon, { screen: "signOut" }), onSignOut,
    header: h("div", { className: "admin-brand" }, h("span", { className: "admin-brand-mark", "aria-hidden": true }, "T"), h("span", { className: "admin-brand-name" }, t("adminTitle"))),
    drawerOpen: menuOpen, onClose: closeMenu,
    mobile: { showLabels: true, className: "admin-bottom-nav", menuClassName: "admin-more-menu", itemClassName: "admin-nav-button", moreItemClassName: "admin-nav-button admin-more-trigger", menuItemClassName: "admin-more-menu-item", iconBoxClassName: "admin-nav-icon-box", navLabel: t("adminNavigation"), moreLabel: t("more"), moreIcon: h(NavIcon, { screen: "more" }), moreMenuLabel: t("moreNavigation"), signOutInMenu: false },
  });
}

function NavIcon({ screen }: { screen: Screen | "signOut" | "more" }) {
  const icons: Record<Screen | "signOut" | "more", UiIconName> = {
    dashboard: "layout-dashboard", accounts: "users", restaurants: "store",
    cards: "credit-card", newCards: "badge-check", landing: "panels-top-left",
    settings: "settings", support: "message-square", riddles: "book-open",
    cartoons: "image", signOut: "log-out", more: "ellipsis",
  };
  return h(ReactUiIcon, { name: icons[screen], size: 22, className: "admin-nav-icon" });
}

function Dashboard({ t, onSelectAccount, onPayAccount }: { t: (key: TranslationKey) => string; onSelectAccount: (id: string) => void; onPayAccount: (id: string) => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { void request<{ data: DashboardData }>("/api/admin/dashboard").then((result) => setData(result.data)).catch(() => setError(t("dashboardLoadError"))); }, [t]);
  if (error) return h("p", { role: "alert" }, error);
  if (!data) return h("div", { className: "dashboard-stat-grid admin-grid", role: "status", "aria-label": t("loadingDashboard") }, ...Array.from({ length: 6 }, (_, index) => h("article", { key: index, className: "admin-card dashboard-stat-card skeleton-card" }, h("span", { className: "skeleton-line skeleton-label" }), h("span", { className: "skeleton-line skeleton-value" }))));
  const stats: Array<{ label: TranslationKey; value: number; tone: string }> = [
    { label: "cardsCreated", value: data.cards_total, tone: "neutral" },
    { label: "activeCards", value: data.cards_active, tone: "success" },
    { label: "accountsPaid", value: data.paid_count, tone: "success" },
    { label: "accountsUnpaid", value: data.unpaid_count, tone: "warning" },
    { label: "inTrial", value: data.trials_count, tone: "trial" },
    { label: "pausedAccounts", value: data.paused_count, tone: "danger" },
    { label: "landingTrialTaps", value: data.landing_cta_counts?.trial_7d ?? 0, tone: "trial" },
    { label: "landingWhatsappTaps", value: data.landing_cta_counts?.whatsapp_7d ?? 0, tone: "success" },
  ];
  const reminderUrl = (row: RenewalRow) => {
    const number = row.owner_phone.replace(/\D/gu, "");
    if (!/^\d{10,15}$/u.test(number)) return null;
    return `https://wa.me/${number}?text=${encodeURIComponent(data.reminder_template.replace("{date}", row.due_date ?? ""))}`;
  };
  const renewalList = (title: TranslationKey, rows: RenewalRow[]) => h("section", { className: "admin-card dashboard-due-panel", key: title },
    h("h2", { className: "font-bold mb-3" }, t(title)),
    rows.length === 0 ? h("p", { className: "dashboard-empty" }, t("noRecords")) : h("ul", { className: "dashboard-due-list" }, ...rows.map((row) => h("li", { key: row.id, className: "flex flex-wrap items-center gap-2" },
      h("button", { className: "dashboard-due-row", onClick: () => onSelectAccount(row.id) }, row.business_name),
      row.due_date && h("time", { dateTime: row.due_date }, row.due_date),
      h("button", { className: "admin-primary", onClick: () => onPayAccount(row.id) }, t("markAsPaid")),
      reminderUrl(row) && h("a", { className: "admin-secondary", href: reminderUrl(row) ?? "", target: "_blank", rel: "noopener noreferrer" }, t("whatsapp")),
    ))));
  return h("div", { className: "dashboard-layout" },
    h(Earnings, { t }),
    h("section", { className: "admin-grid dashboard-stat-grid", "aria-label": t("dashboardMetrics") },
      ...stats.map(({ label, value, tone }) => h("article", { key: label, className: "admin-card dashboard-stat-card", "data-tone": tone },
        h("div", { className: "admin-stat-label" }, t(label)),
        h("span", { className: "admin-stat-icon", "aria-hidden": true }, h(StatIcon, { index: stats.findIndex((stat) => stat.label === label) })),
        h("div", { className: "admin-stat-value" }, h(CountUp, { value })),
      )),
    ),
    renewalList("dashboardDueLabel", data.due_next_7_days),
    renewalList("dashboardGraceLabel", data.in_grace),
    renewalList("dashboardBlockedLabel", data.blocked),
  );
}

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    const started = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const progress = Math.min(1, (time - started) / 600);
      setShown(Math.round(value * progress));
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [value]);
  return String(shown);
}

function StatIcon({ index }: { index: number }) {
  const icons: UiIconName[] = ["credit-card", "wifi", "circle-check", "clock", "calendar-days", "shield-check", "mouse-pointer-click", "message-circle"];
  return h(ReactUiIcon, { name: icons[index] ?? "chart-column", size: 20 });
}

function Accounts({ t, selectedId, clearSelected, payAccountId, clearPayAccount, setMessage }: { t: (key: TranslationKey) => string; selectedId: string | null; clearSelected: () => void; payAccountId: string | null; clearPayAccount: () => void; setMessage: (message: string) => void }) {
  const [items, setItems] = useState<AccountRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<AccountDetails | null>(null);
  const [deleteOnOpenId, setDeleteOnOpenId] = useState<string | null>(null);
  const [voidOnOpenId, setVoidOnOpenId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [payingFor, setPayingFor] = useState<PaymentAccountRow | null>(null);
  const [credential, setCredential] = useState<{ accountId: string; username: string; temporary_password: string } | null>(null);
  const refresh = async () => { const result = await request<{ data: { items: AccountRow[] } }>("/api/admin/accounts"); setItems(result.data.items); };
  const toggleUnpaid = async (item: AccountRow) => {
    if (!item.latestPaymentId) return;
    try {
      const result = await request<{ data: AccountDetails }>(`/api/admin/accounts/${encodeURIComponent(item.id)}`);
      setVoidOnOpenId(item.latestPaymentId); setSelected(result.data);
    }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : t("serverError")); }
  };
  const open = async (id: string) => { const result = await request<{ data: AccountDetails }>(`/api/admin/accounts/${encodeURIComponent(id)}`); setSelected(result.data); };
  useEffect(() => { void refresh().catch(() => setMessage(t("serverError"))); }, []);
  useEffect(() => { if (selectedId && selectedId !== payAccountId) void open(selectedId); }, [selectedId, payAccountId]);
  useEffect(() => { if (payAccountId === null) return; const item = items.find((candidate) => candidate.id === payAccountId); if (item) { setSelected(null); setPayingFor(item); clearPayAccount(); } }, [payAccountId, items]);
  const statuses = ["all", "active", "due", "overdue", "trial", "paused"] as const;
  const visibleItems = items.filter((item) => statusFilter === "all" || (item.status === "unpaid" ? "due" : item.status === "cancelled" ? "paused" : item.status) === statusFilter);
  if (showCreate) return h(CreateAccount, { t, onCancel: () => setShowCreate(false), onCreated: (newAccount, owner) => { setCredential({ ...owner, accountId: newAccount.id }); setShowCreate(false); void refresh(); setMessage(t("accountCreated")); setSelected(null); clearSelected(); } });
  if (payingFor) return h(MarkPaidDialog, { t, account: payingFor, onCancel: () => setPayingFor(null), onSaved: async () => { setPayingFor(null); await refresh(); setMessage(t("paymentSaved")); } });
  if (selected) return h(AccountDetail, { key: selected.account.id, t, details: selected, openDeleteInitially: deleteOnOpenId === selected.account.id, initialVoidPaymentId: voidOnOpenId, onBack: () => { setSelected(null); clearSelected(); setDeleteOnOpenId(null); setVoidOnOpenId(null); }, onRefresh: () => void open(selected.account.id), onDeleted: async () => { setCredential((current) => current?.accountId === selected.account.id ? null : current); setSelected(null); clearSelected(); setDeleteOnOpenId(null); setVoidOnOpenId(null); await refresh(); setMessage(t("accountDeleted")); } });
  return h("section", { className: "admin-card" },
    h("div", { className: "admin-topbar" }, h("h2", { className: "text-lg font-bold" }, t("accounts")), h("button", { className: "admin-primary", onClick: () => { setCredential(null); setShowCreate(true); } }, t("newAccount"))),
    h("div", { className: "admin-filter-chips" }, ...statuses.map((status) => h("button", { key: status, className: "admin-secondary", "aria-pressed": statusFilter === status, onClick: () => setStatusFilter(status) }, t(status === "all" ? "filterAll" : status === "active" ? "filterPaid" : status === "due" ? "filterDue" : status === "overdue" ? "filterOverdue" : status === "trial" ? "filterTrial" : "filterPaused")))),
    credential && h("div", { className: "admin-card mb-4", role: "status" }, h("p", null, t("temporaryCredentials")), h("p", null, `${t("ownerUsername")}: ${credential.username}`), h("p", null, `${t("password")}: ${credential.temporary_password}`), h("button", { className: "admin-secondary mt-2", onClick: () => void navigator.clipboard.writeText(`${credential.username}\t${credential.temporary_password}`) }, t("copy"))),
    h("div", { className: "overflow-x-auto" },
      h("table", { className: "admin-table" },
        h("thead", null, h("tr", null, h("th", null, t("businessName")), h("th", null, t("ownerName")), h("th", null, t("plan")), h("th", null, t("status")), h("th", null, t("paidUntil")), h("th", null, t("cardActions")))),
        h("tbody", null, visibleItems.length === 0 && h("tr", { className: "admin-empty-row" }, h("td", { colSpan: 6 }, t("noRecords"))), ...visibleItems.map((item) => h("tr", { key: item.id },
          h("td", { "data-label": t("businessName") }, h("button", { className: "underline", onClick: () => void open(item.id) }, item.businessName)),
          h("td", { "data-label": t("ownerName") }, item.ownerName), h("td", { "data-label": t("plan") }, t(item.plan as TranslationKey)), h("td", { "data-label": t("status") }, h(StatusChip, { status: item.status, t })), h("td", { "data-label": t("paidUntil") }, item.paidUntil ?? "—"),
          h("td", { className: "admin-actions-cell", "data-label": t("cardActions") }, h("div", { className: "admin-row-actions" },
            h("button", { className: "admin-secondary", onClick: () => setPayingFor(item) }, t("markAsPaid")),
            item.latestPaymentId && h("button", { className: "admin-danger", onClick: () => void toggleUnpaid(item) }, t("markUnpaid")),
            h("button", { className: "admin-danger", onClick: () => { setDeleteOnOpenId(item.id); void open(item.id); } }, t("accountDelete")),
          )),
        ))),
      ),
    ),
  );
}

function VoidPaymentDialog({ t, account, payment, onCancel, onSaved }: { t: (key: TranslationKey) => string; account: AccountRow; payment: PaymentRow; onCancel: () => void; onSaved: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason.trim()) return;
    setBusy(true); setError("");
    try {
      const base = `/api/admin/accounts/${encodeURIComponent(account.id)}`;
      const endpoint = payment.kind === "pack" ? `${base}/revoke-pack` : `${base}/payments/${encodeURIComponent(payment.id)}/void`;
      await request(endpoint, { method: "POST", body: JSON.stringify({ void_reason: reason.trim(), ...(payment.kind === "pack" ? { payment_id: payment.id } : {}) }) });
      onSaved();
    } catch (error) { setError(error instanceof Error ? error.message : t("serverError")); }
    finally { setBusy(false); }
  };
  return createPortal(h("div", { className: "admin-confirm-backdrop" },
    h("form", { className: "admin-confirm-dialog", role: "alertdialog", "aria-modal": true, "aria-labelledby": "void-payment-title", onSubmit: (event: React.FormEvent) => void submit(event) },
      h("h2", { id: "void-payment-title", className: "text-lg font-bold" }, t("voidPayment")),
      h("div", { className: "account-void-summary" }, h("strong", null, t("paymentToVoid")),
        h("p", null, account.businessName),
        h("p", null, `Rs ${payment.amountRs} · ${payment.paidOn}`),
        h("p", null, payment.periodStart && payment.periodEnd ? `${payment.periodStart} – ${payment.periodEnd}` : t(payment.kind as TranslationKey), payment.packKey ? ` · ${payment.packKey}` : "")),
      h("label", { className: "admin-field" }, `${t("voidReason")} (${t("required")})`, h("textarea", { className: "admin-input", value: reason, onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setReason(event.target.value), required: true, maxLength: 500, rows: 3, autoFocus: true })),
      error && h("p", { role: "alert" }, error),
      h("div", { className: "admin-confirm-actions" }, h("button", { type: "button", className: "admin-secondary", disabled: busy, onClick: onCancel }, t("cancel")),
        h("button", { className: "admin-danger", disabled: busy || !reason.trim() }, busy ? t("loading") : t("voidPayment"))),
    ),
  ), document.body);
}

function MarkPaidDialog({ t, account, onCancel, onSaved }: { t: (key: TranslationKey) => string; account: AccountRow; onCancel: () => void; onSaved: () => Promise<void> }) {
  const baseAmount = (account.pricePerCardSnapshot ?? pricing.base.monthlyPerCard) * (account.cardsPlanned ?? 1) * (account.plan === "yearly" ? 12 : account.plan === "onetime" ? 10 : 1);
  const [amount, setAmount] = useState(String(baseAmount));
  const [amountEdited, setAmountEdited] = useState(false);
  const [paidOn, setPaidOn] = useState(dayKey(new Date()));
  const [method, setMethod] = useState("cash");
  const [fromMonth, setFromMonth] = useState((account.dueDate ?? account.handoverOn ?? dayKey(new Date())).slice(0, 7));
  const [months, setMonths] = useState("1");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/payments`, { method: "POST", body: JSON.stringify({ from_month: fromMonth, months: Number(months), amount_rs: Number(amount), paid_on: paidOn, method, ...(note.trim() ? { note: note.trim() } : {}) }) });
      await onSaved();
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } finally { setBusy(false); }
  };
  return createPortal(h("div", { className: "admin-confirm-backdrop" }, h("section", { className: "admin-card admin-payment-dialog", role: "dialog", "aria-modal": true, "aria-labelledby": "mark-paid-title" },
    h("h2", { id: "mark-paid-title", className: "text-xl font-bold mb-2" }, t("markAsPaid")),
    h("p", { className: "text-ink-muted mb-4" }, account.businessName),
    h("form", { onSubmit: (event: React.FormEvent) => void submit(event) },
      h("div", { className: "admin-form-grid" },
        h(Field, { label: t("totalReceivedRs"), value: amount, onChange: (value) => { setAmountEdited(true); setAmount(value); }, type: "number", min: "1", required: true }),
        h("label", { className: "admin-field" }, t("paymentMethod"), h("select", { className: "admin-input", value: method, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setMethod(event.target.value) }, ...["cash", "easypaisa", "jazzcash", "bank"].map((value) => h("option", { value, key: value }, t(value as TranslationKey))))),
        account.plan !== "onetime" && h(Field, { label: t("fromMonth"), value: fromMonth, onChange: setFromMonth, type: "month", required: true }),
        account.plan !== "onetime" && h(Field, { label: t("numberOfMonths"), value: months, onChange: (value) => { setMonths(value); if (!amountEdited && account.plan === "monthly" && Number(value) > 0) setAmount(String(baseAmount * Number(value))); }, type: "number", min: "1", max: account.plan === "yearly" ? "1" : String(BILLING_MAX_ADVANCE_MONTHS), required: true }),
        h(Field, { label: `${t("paidOn")} (${t("required")})`, value: paidOn, onChange: setPaidOn, type: "date", required: true }),
        h("label", { className: "admin-field col-span-full" }, t("paymentNote"), h("textarea", { className: "admin-input", value: note, onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setNote(event.target.value), rows: 2 })),
      ),
      error && h("p", { role: "alert", className: "mt-3", style: { color: "var(--danger)" } }, error),
      h("div", { className: "flex gap-3 mt-5" }, h("button", { className: "admin-primary", disabled: busy }, busy ? t("loading") : t("savePayment")), h("button", { type: "button", className: "admin-secondary", onClick: onCancel }, t("cancel"))),
    ),
  )), document.body);
}

function CreateAccount({ t, onCancel, onCreated }: { t: (key: TranslationKey) => string; onCancel: () => void; onCreated: (account: AccountRow, owner: { username: string; temporary_password: string }) => void }) {
  const [business_name, setBusinessName] = useState(""); const [owner_name, setOwnerName] = useState(""); const [owner_phone, setOwnerPhone] = useState("");
  const [currentPricing, setCurrentPricing] = useState<Pricing>(pricing);
  const [trialDays, setTrialDays] = useState(BILLING_DEFAULT_TRIAL_DAYS);
  const [plan, setPlan] = useState("monthly"); const [trialEnabled, setTrialEnabled] = useState(false); const [handoverOn, setHandoverOn] = useState(dayKey(new Date())); const [notes, setNotes] = useState(""); const [packs, setPacks] = useState<string[]>([]); const [allFeatures, setAllFeatures] = useState(false); const [addons, setAddons] = useState<FeatureKey[]>([]); const [cardsCount, setCardsCount] = useState("1"); const [packPaidOn, setPackPaidOn] = useState(""); const [packNote, setPackNote] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { void request<{ data: { pricing: Pricing; trial_days: number } }>("/api/admin/accounts/pricing")
    .then(({ data }) => { setCurrentPricing(data.pricing); setTrialDays(data.trial_days); })
    .catch(() => setError(t("serverError"))); }, []);
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setError("");
    const chosenPacks = allFeatures ? ["basic", "premium", "advanced"] : packs;
    const body = { business_name, owner_name, owner_phone, plan, cards_count: Number(cardsCount), packs: chosenPacks.map((selectedPack) => ({ pack: selectedPack, amount_rs: currentPricing.packs[selectedPack as keyof typeof currentPricing.packs], paid_on: packPaidOn, ...(packNote ? { note: packNote } : {}) })), all_features: allFeatures, addons: allFeatures ? [] : addons.map((feature_key) => ({ feature_key, price_paid: currentPricing.addons[feature_key] ?? 0 })), trial_enabled: trialEnabled, handover_on: handoverOn, notes };
    try { const result = await request<{ data: { account: AccountRow; owner: { username: string; temporary_password: string } } }>("/api/admin/accounts", { method: "POST", body: JSON.stringify(body) }); onCreated(result.data.account, result.data.owner); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
  };
  const chosenPacks = allFeatures ? ["basic", "premium", "advanced"] : packs;
  const basePrice = plan === "yearly" ? currentPricing.base.yearlyPerCard : currentPricing.base.monthlyPerCard;
  const packsTotal = chosenPacks.reduce((sum, value) => sum + currentPricing.packs[value as keyof typeof currentPricing.packs], 0);
  const addonsTotal = allFeatures ? Object.values(currentPricing.addons).reduce<number>((sum, value) => sum + (value ?? 0), 0) : addons.reduce((sum, value) => sum + (currentPricing.addons[value] ?? 0), 0);
  const cards = Math.max(1, Number(cardsCount) || 1);
  const totalDueNow = basePrice * cards + packsTotal + addonsTotal;
  const featurePack: Partial<Record<FeatureKey, string>> = { wifi: "basic", pic_menu: "basic", feedback: "basic", menu: "premium", find_your_taste: "premium", deals: "premium", testimonials: "premium", split_bill: "premium", payment_details: "premium", daily_spin: "advanced", daily_challenge: "advanced", table_trivia: "advanced", games: "premium", kids_corner: "premium" };
  return h("section", { className: "admin-card" }, h("h2", { className: "text-xl font-bold mb-5" }, t("newAccount")), h("form", { onSubmit: (event: React.FormEvent) => void submit(event) },
    h("div", { className: "admin-form-grid" }, h(Field, { label: t("businessName"), value: business_name, onChange: setBusinessName, required: true }), h(Field, { label: t("ownerName"), value: owner_name, onChange: setOwnerName, required: true }), h(Field, { label: t("ownerPhone"), value: owner_phone, onChange: setOwnerPhone, required: true }),
      h("label", { className: "admin-field" }, t("plan"), h("select", { className: "admin-input", value: plan, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setPlan(event.target.value) }, ...["monthly", "yearly", "onetime"].map((value) => h("option", { value, key: value }, t(value as TranslationKey))))),
      h(Field, { label: t("handoverDate"), value: handoverOn, onChange: setHandoverOn, type: "date", required: true }),
      h("label", { className: "flex items-center gap-2 min-h-10" }, h("input", { type: "checkbox", checked: trialEnabled, onChange: (event: React.ChangeEvent<HTMLInputElement>) => { const enabled = event.target.checked; setTrialEnabled(enabled); setHandoverOn(addDaysToDayKey(dayKey(new Date()), enabled ? trialDays : 0)); } }), t("sevenDayTrial")),
      h(Field, { label: t("cardsCount"), value: cardsCount, onChange: setCardsCount, type: "number", min: "1", required: true }),
      h("fieldset", { className: "admin-field col-span-full" }, h("legend", null, t("accountPacks")), ...(["basic", "premium", "advanced"] as const).map((key) => h("label", { key, className: "flex items-center gap-2 min-h-10" }, h("input", { type: "checkbox", checked: allFeatures || packs.includes(key), disabled: allFeatures, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setPacks((current) => event.target.checked ? [...current, key] : current.filter((item) => item !== key)) }), h("span", null, `${t(key === "basic" ? "basicPack" : key === "premium" ? "premiumPack" : "advancedPack")} · Rs ${currentPricing.packs[key]}`)))),
      h("label", { className: "flex items-center gap-2 min-h-10 col-span-full" }, h("input", { type: "checkbox", checked: allFeatures, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setAllFeatures(event.target.checked) }), t("everyFeature"), h("span", { className: "text-ink-muted" }, `· Rs ${currentPricing.everyFeature ?? packsTotal + addonsTotal}`)),
      h("fieldset", { className: "admin-field col-span-full admin-addon-grid" }, h("legend", null, t("featureAddons")), ...FEATURE_BLOCKS.map((feature) => { const group = featurePack[feature]; const included = allFeatures || (group !== undefined && chosenPacks.includes(group)) || ((feature === "games" || feature === "kids_corner") && chosenPacks.includes("advanced")); const price = currentPricing.addons[feature]; return h("label", { key: feature, className: "flex items-center gap-2 min-h-10" }, h("input", { type: "checkbox", checked: included || addons.includes(feature), disabled: included || price === null, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setAddons((current) => event.target.checked ? [...current, feature] : current.filter((item) => item !== feature)) }), h("span", null, t(featureLabelKeys[feature])), h("span", { className: "text-ink-muted" }, included ? t("included") : price === null ? t("priceNotSet") : `Rs ${price}`)); })),
      (chosenPacks.length > 0 || addons.length > 0) && h(Field, { label: `${t("paidOn")} (${t("required")})`, value: packPaidOn, onChange: setPackPaidOn, type: "date", required: true }),
      (chosenPacks.length > 0 || addons.length > 0) && h("label", { className: "admin-field col-span-full" }, t("paymentNote"), h("textarea", { className: "admin-input", value: packNote, onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setPackNote(event.target.value), rows: 2 })),
      h("p", { className: "col-span-full admin-price-summary" }, `${t("priceSummary")}: Rs ${basePrice} ${t("perCard")} × ${cards} + Rs ${packsTotal + addonsTotal} ${t("oneTime")} = ${t("dueNow")} Rs ${totalDueNow}`),
      h("label", { className: "admin-field col-span-full" }, t("notes"), h("textarea", { className: "admin-input", value: notes, onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setNotes(event.target.value), rows: 3 })),
    ),
    error && h("p", { role: "alert", style: { color: "var(--danger)" } }, error), h("div", { className: "flex gap-3 mt-5" }, h("button", { className: "admin-primary" }, t("createAccount")), h("button", { type: "button", className: "admin-secondary", onClick: onCancel }, t("cancel"))),
  ));
}

function AccountDetail({ t, details, openDeleteInitially, initialVoidPaymentId, onBack, onRefresh, onDeleted }: { t: (key: TranslationKey) => string; details: AccountDetails; openDeleteInitially: boolean; initialVoidPaymentId: string | null; onBack: () => void; onRefresh: () => void; onDeleted: () => Promise<void> }) {
  const account = details.account;
  const activePayments = details.payments.filter((payment) => payment.voidedAt === null);
  const totalPaid = activePayments.reduce((total, payment) => total + payment.amountRs, 0);
  const monthsPaid = activePayments.reduce((total, payment) => total + (payment.periodStart && payment.periodEnd ? payment.planAtPayment === "yearly" ? 12 : 1 : 0), 0);
  const currentMonth = dayKey(new Date()).slice(0, 7);
  const timeline = Array.from({ length: 12 }, (_, index) => addCalendarMonthsClamped(`${currentMonth}-01`, index).slice(0, 7));
  const exportPayments = () => {
    const cell = (value: string | number | null | undefined) => `"${String(value ?? "").replace(/^([=+\-@])/u, "'$1").replace(/"/gu, '""')}"`;
    const rows = [[t("period"), t("amountRs"), t("paymentMethod"), t("paidOn"), t("paymentNote"), t("status"), t("voidReason")].map(cell).join(","),
      ...details.payments.map((payment) => [payment.periodStart && payment.periodEnd ? `${payment.periodStart}–${payment.periodEnd}` : payment.kind, payment.amountRs, payment.method ?? payment.paymentMethod, payment.paidOn, payment.note, payment.voidedAt === null ? t("paid") : t("voided"), payment.voidReason].map(cell).join(","))];
    const url = URL.createObjectURL(new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `payments-${account.id}.csv`; link.click(); URL.revokeObjectURL(url);
  };
  const [isPaying, setIsPaying] = useState(false); const [leaveReason, setLeaveReason] = useState(""); const [error, setError] = useState("");
  const [nextPlan, setNextPlan] = useState(account.plan);
  const [graceDays, setGraceDays] = useState(String(account.graceDays));
  const [ownerPassword, setOwnerPassword] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(openDeleteInitially);
  const [voidTarget, setVoidTarget] = useState<PaymentRow | null>(() => details.payments.find((payment) => payment.id === initialVoidPaymentId && payment.voidedAt === null) ?? null);
  const [confirmBusinessName, setConfirmBusinessName] = useState("");
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { setNextPlan(account.plan); }, [account.plan]);
  useEffect(() => { setGraceDays(String(account.graceDays)); }, [account.graceDays]);
  const saveGraceDays = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/grace-days`, { method: "PATCH", body: JSON.stringify({ grace_days: Number(graceDays) }) }); onRefresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  const resetOwnerPassword = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { const result = await request<{ data: { username: string; temporary_password: string } }>(`/api/admin/accounts/${encodeURIComponent(account.id)}/reset-password`, { method: "POST", body: JSON.stringify(ownerPassword ? { new_password: ownerPassword } : {}) }); setTempPassword(result.data.temporary_password); setOwnerPassword(""); setShowPassword(true); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  const cancel = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/cancel`, { method: "POST", body: JSON.stringify({ leave_reason: leaveReason }) }); onRefresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  const deleteAccount = async (event: React.FormEvent) => {
    event.preventDefault(); setError(""); setDeleting(true);
    try {
      await request(`/api/admin/accounts/${encodeURIComponent(account.id)}`, { method: "DELETE", body: JSON.stringify({ confirm_business_name: confirmBusinessName }) });
      await onDeleted();
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("accountDeleteFailed")); }
    finally { setDeleting(false); }
  };
  const changePlan = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    try { await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/change-plan`, { method: "POST", body: JSON.stringify({ plan: nextPlan }) }); onRefresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
  };
  return h("div", { className: "space-y-5" },
    h("button", { className: "admin-secondary", onClick: onBack }, h(ReactUiIcon, { name: "arrow-left", size: 16 }), " ", t("accounts")),
    h("section", { className: "admin-card" },
      h("div", { className: "admin-topbar" },
        h("div", null, h("h2", { className: "text-xl font-bold" }, account.businessName), h("p", { className: "text-ink-muted" }, `${account.ownerName} · ${account.ownerPhone}`)),
        h(StatusChip, { status: account.status, t })),
      h("div", { className: "account-summary-grid" },
        h("p", null, h("strong", null, `${t("plan")}: `), t(account.plan as TranslationKey)),
        h("p", { title: t("paidUntilHint"), className: account.status === "active" ? "text-green-700" : account.status === "due" ? "text-amber-700" : account.status === "overdue" ? "text-red-700" : "" }, h("strong", null, `${t("paidUntil")}: `), account.paidUntil ?? "—", account.daysRemaining !== undefined && account.daysRemaining >= 0 ? ` (${account.daysRemaining} ${t("daysLeft")})` : ""),
        h("p", null, h("strong", null, `${t("ownerUsername")}: `), details.owner.username ?? "—"),
      ),
      h("div", { className: "account-controls-grid" },
        h("form", { className: "account-control-card", onSubmit: (event: React.FormEvent) => void saveGraceDays(event) },
          h("h3", { className: "font-bold" }, t("graceDays")),
          h(Field, { label: t("graceDays"), value: graceDays, onChange: setGraceDays, type: "number", min: "0", max: "90", required: true }),
          h("button", { className: "admin-secondary" }, t("saveGraceDays")),
        ),
        h("form", { className: "account-control-card", onSubmit: (event: React.FormEvent) => void resetOwnerPassword(event) },
          h("h3", { className: "font-bold" }, t("ownerPassword")),
          h("label", { className: "admin-field" }, t("setOwnerPassword"), h("input", { className: "admin-input", type: showPassword ? "text" : "password", minLength: 10, maxLength: 128, autoComplete: "new-password", value: ownerPassword, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setOwnerPassword(event.target.value) })),
          h("div", { className: "account-control-actions" },
            h("button", { type: "button", className: "admin-secondary", onClick: () => setShowPassword((value) => !value) }, t(showPassword ? "hidePassword" : "showPassword")),
            h("button", { className: "admin-secondary" }, t("resetOwnerPassword")),
          ),
          tempPassword && h("p", { role: "status", className: "account-password-result" }, `${t("temporaryCredentials")}: ${details.owner.username ?? "—"} · ${showPassword ? tempPassword : "••••••••••"}`),
        ),
      ),
      account.plan === "onetime" && !details.payments.some((payment) => payment.kind === "onetime" && payment.voidedAt === null)
        && h("p", { className: "mt-3 rounded-lg p-3", style: { background: "var(--warning-tint)", color: "var(--warning)" }, role: "alert" }, t("onetimeMissing")),
      h("form", { className: "account-plan-form", onSubmit: (event: React.FormEvent) => void changePlan(event) },
        h("label", { className: "admin-field", style: { minWidth: 180, marginBottom: 0 } }, t("plan"), h("select", { className: "admin-input", value: nextPlan, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setNextPlan(event.target.value) }, ...["monthly", "yearly", "onetime"].map((value) => h("option", { key: value, value }, t(value as TranslationKey))))),
        h("button", { className: "admin-secondary" }, t("changePlan")),
      ),
      h(AccountFeatureEditor, { t, accountId: account.id }),
    ),
    h("section", { className: "admin-card" },
      h("h3", { className: "text-lg font-bold mb-3" }, t("billing")),
      h("div", { className: "account-summary-grid" },
        h("p", null, `${t("totalPaid")}: Rs ${totalPaid}`), h("p", null, `${t("monthsPaid")}: ${monthsPaid}`),
        h("p", null, `${t("paidUntil")}: ${account.paidUntil ?? "—"}`), h("p", null, `${t("nextRenewal")}: ${account.dueDate ?? "—"}`),
        h("p", null, `${t("daysLeft")}: ${Math.max(0, account.daysRemaining ?? 0)}`), h(StatusChip, { status: account.status, t })),
      h("div", { className: "flex flex-wrap gap-1 my-4" }, ...timeline.map((month) => { const paid = activePayments.some((payment) => payment.periodStart !== null && payment.periodStart !== undefined && payment.periodEnd !== null && payment.periodEnd !== undefined && payment.periodStart <= lastDayOfMonth(month) && payment.periodEnd >= `${month}-01`); return h("span", { key: month, className: `rounded px-2 py-1 text-xs ${paid ? "bg-green-100" : "bg-slate-100"} ${month === currentMonth ? "ring-2 ring-amber-500" : ""}`, title: paid ? t("active") : t("unpaid") }, month); })),
      h("button", { type: "button", className: "admin-secondary mb-3", onClick: exportPayments }, t("exportCsv")),
      h("h4", { className: "font-bold mb-2" }, t("paymentHistory")),
      details.payments.length
        ? h("div", { className: "overflow-x-auto mb-5" },
          h("table", { className: "admin-table" },
            h("thead", null, h("tr", null, h("th", null, t("period")), h("th", null, t("amountRs")), h("th", null, t("paymentMethod")), h("th", null, t("paidOn")), h("th", null, t("paymentNote")), h("th", null, t("status")), h("th", null, t("voidReason")), h("th", null, ""))),
            h("tbody", null, ...details.payments.map((payment) => h("tr", { key: payment.id },
              h("td", null, payment.periodStart && payment.periodEnd ? `${payment.periodStart}–${payment.periodEnd}` : `${t(payment.kind as TranslationKey)}${payment.packKey ? ` · ${payment.packKey}` : ""}`),
              h("td", null, String(payment.amountRs)), h("td", null, payment.method ?? payment.paymentMethod ? t((payment.method ?? payment.paymentMethod) as TranslationKey) : "—"), h("td", null, payment.paidOn), h("td", null, payment.note ?? "—"),
              h("td", null, payment.voidedAt === null ? t("paid") : t("voided")),
              h("td", null, payment.voidReason ?? "—"),
              h("td", null, payment.voidedAt === null && h("div", { className: "flex gap-2" },
                h("button", { className: "admin-danger", onClick: () => setVoidTarget(payment) }, t("voidPayment")),
              )),
            ))),
          ),
        )
        : h("p", { className: "mb-5 text-ink-muted" }, t("noAccountPayment")),
      h("button", { className: "admin-primary mt-3", onClick: () => setIsPaying(true) }, t("markAsPaid")),
      isPaying && h(MarkPaidDialog, { t, account, onCancel: () => setIsPaying(false), onSaved: async () => { setIsPaying(false); onRefresh(); } }),
      account.plan !== "onetime" && account.paidUntil !== null && h("form", { className: "mt-6 pt-5 border-t border-line", onSubmit: (event: React.FormEvent) => void cancel(event) }, h("h4", { className: "font-bold mb-2" }, t("cancelAccount")), h("p", { className: "text-ink-muted mb-3" }, t("cancelAccountHint")), h(Field, { label: t("leaveReason"), value: leaveReason, onChange: setLeaveReason, required: true }), error && h("p", { role: "alert" }, error), h("button", { className: "admin-danger" }, t("cancelAccount"))),
    ),
    h("section", { className: "admin-card account-danger-zone" },
      h("h3", { className: "text-lg font-bold mb-2" }, t("accountDelete")),
      h("p", null, t("accountDeleteDescription")),
      h("button", { type: "button", className: "admin-danger", onClick: () => { setError(""); setConfirmBusinessName(""); setDeleteDialogOpen(true); } }, t("accountDelete")),
    ),
    voidTarget && h(VoidPaymentDialog, { t, account, payment: voidTarget, onCancel: () => setVoidTarget(null), onSaved: () => { setVoidTarget(null); onRefresh(); } }),
    deleteDialogOpen && createPortal(h("div", { className: "admin-confirm-backdrop" },
      h("form", { className: "admin-confirm-dialog", role: "alertdialog", "aria-modal": true, "aria-labelledby": "account-delete-title", onSubmit: (event: React.FormEvent) => void deleteAccount(event) },
        h("h2", { id: "account-delete-title", className: "text-lg font-bold" }, t("accountDelete")),
        h("p", null, t("confirmDeleteAccount").replace("{name}", account.businessName)),
        h(Field, { label: t("typeBusinessNameConfirm"), value: confirmBusinessName, onChange: setConfirmBusinessName, required: true, autoFocus: true }),
        error && h("p", { role: "alert" }, error),
        h("div", { className: "admin-confirm-actions" },
          h("button", { className: "admin-secondary", type: "button", disabled: deleting, onClick: () => { setDeleteDialogOpen(false); setError(""); } }, t("cancel")),
          h("button", { className: "admin-danger", disabled: deleting || confirmBusinessName.trim() !== account.businessName }, deleting ? t("loading") : t("accountDelete")),
        ),
      ),
    ), document.body),
  );
}

type AccountFeatureSelection = { packs: { basic: boolean; premium: boolean; advanced: boolean }; purchased_packs: Array<"basic" | "premium" | "advanced">; pack_prices: { basic: number; premium: number; advanced: number }; all_features: boolean; addons: FeatureKey[]; purchased: FeatureKey[]; disabled: FeatureKey[]; enabled: FeatureKey[]; prices: Record<FeatureKey, number | null> };

function AccountFeatureEditor({ t, accountId }: { t: (key: TranslationKey) => string; accountId: string }) {
  const [selection, setSelection] = useState<AccountFeatureSelection | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const refresh = async () => { const result = await request<{ data: AccountFeatureSelection }>(`/api/admin/accounts/${encodeURIComponent(accountId)}/features`); setSelection(result.data); };
  useEffect(() => { void refresh().catch(() => setError(t("serverError"))); }, [accountId]);
  const toggle = async (feature: FeatureKey, enabled: boolean) => {
    if (!selection) return;
    const fromPack = getEnabledFeatures({ packs: selection.packs, all_features: selection.all_features, addons: [] }).has(feature);
    const firstPurchase = enabled && !fromPack && !selection.purchased.includes(feature);
    const price = selection.prices[feature];
    if (firstPurchase && price !== null && !window.confirm(t("addOnChargeConfirm").replace("{amount}", String(price)))) return;
    setSaving(feature); setError("");
    try { await request(`/api/admin/accounts/${encodeURIComponent(accountId)}/${fromPack ? "features" : "addons"}/${encodeURIComponent(feature)}`, { method: "PATCH", body: JSON.stringify({ enabled }) }); await refresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
    finally { setSaving(null); }
  };
  const togglePack = async (pack: "basic" | "premium" | "advanced", enabled: boolean) => {
    if (!selection) return;
    const price = enabled && !selection.purchased_packs.includes(pack) ? selection.pack_prices[pack] : 0;
    const label = t(pack === "basic" ? "basicPack" : pack === "premium" ? "premiumPack" : "advancedPack");
    const summary = price > 0 ? t("packChargeConfirm").replace("{pack}", label).replace("{amount}", String(price)) : t("featureChangeConfirm");
    if (!window.confirm(summary)) return;
    setSelection((current) => current ? { ...current, packs: { ...current.packs, [pack]: enabled } } : current);
    setSaving(pack); setError("");
    try { await request(`/api/admin/accounts/${encodeURIComponent(accountId)}/packs/${pack}`, { method: "PATCH", body: JSON.stringify({ enabled, confirmed_price_rs: price }) }); await refresh(); }
    catch (reason) {
      setSelection((current) => current ? { ...current, packs: { ...current.packs, [pack]: !enabled } } : current);
      setError(reason instanceof Error ? reason.message : t("serverError"));
    }
    finally { setSaving(null); }
  };
  const toggleAll = async (enabled: boolean) => {
    if (!window.confirm(t("featureChangeConfirm"))) return;
    setSaving("all"); setError("");
    try { await request(`/api/admin/accounts/${encodeURIComponent(accountId)}/all-features`, { method: "PATCH", body: JSON.stringify({ enabled }) }); await refresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
    finally { setSaving(null); }
  };
  if (!selection) return h("p", { role: "status" }, error || t("loading"));
  const packSource: Partial<Record<FeatureKey, "basic" | "premium" | "advanced">> = {
    wifi: "basic", pic_menu: "basic", feedback: "basic", menu: "premium", find_your_taste: "premium", deals: "premium", testimonials: "premium", split_bill: "premium", payment_details: "premium", games: "premium", kids_corner: "premium", daily_spin: "advanced", daily_challenge: "advanced", table_trivia: "advanced",
  };
  return h("section", { className: "mt-5" }, h("h3", { className: "font-bold mb-2" }, t("featureAddons")),
    error && h("p", { role: "alert" }, error),
    h("div", { className: "admin-addon-grid mb-4" }, ...(["basic", "premium", "advanced"] as const).map((pack) =>
      h("label", { key: pack, className: "flex items-center gap-2 min-h-12" },
        h("input", { type: "checkbox", checked: selection.packs[pack], disabled: saving !== null, onChange: (event: React.ChangeEvent<HTMLInputElement>) => void togglePack(pack, event.target.checked) }),
        h("span", null, t(pack === "basic" ? "basicPack" : pack === "premium" ? "premiumPack" : "advancedPack")),
        h("small", { className: "text-ink-muted" }, selection.purchased_packs.includes(pack) ? t("included") : `Rs ${selection.pack_prices[pack]}`))),
      h("label", { className: "flex items-center gap-2 min-h-12" },
        h("input", { type: "checkbox", checked: selection.all_features, disabled: saving !== null, onChange: (event: React.ChangeEvent<HTMLInputElement>) => void toggleAll(event.target.checked) }),
        h("span", null, t("everyFeature")))),
    h("div", { className: "admin-addon-grid" }, ...FEATURE_BLOCKS.map((feature) => {
      const source = selection.all_features ? t("everyFeature") : selection.addons.includes(feature) ? t("featureAddons") : packSource[feature] && selection.packs[packSource[feature]] ? t(`${packSource[feature]}Pack` as TranslationKey) : "";
      const available = Boolean(source) || selection.prices[feature] !== null || selection.purchased.includes(feature);
      return h("label", { key: feature, className: "flex items-center gap-2 min-h-12" },
        h("input", { type: "checkbox", checked: selection.enabled.includes(feature), disabled: !available || saving !== null, onChange: (event: React.ChangeEvent<HTMLInputElement>) => void toggle(feature, event.target.checked) }),
        h("span", null, t(featureLabelKeys[feature])), h("small", { className: "text-ink-muted" }, source || (selection.prices[feature] === null ? t("priceNotSet") : `Rs ${selection.prices[feature]}`)));
    })));
}

function Restaurants({ t, setMessage }: { t: (key: TranslationKey) => string; setMessage: (message: string) => void }) {
  const [items, setItems] = useState<RestaurantRow[]>([]); const [accounts, setAccounts] = useState<AccountOption[]>([]); const [name, setName] = useState(""); const [accountId, setAccountId] = useState(""); const [address, setAddress] = useState(""); const [error, setError] = useState("");
  const [selected, setSelected] = useState<RestaurantDetails | null>(null); const [tab, setTab] = useState<"overview" | "billing" | "page">("overview"); const [deletedOnly, setDeletedOnly] = useState(false); const [deleting, setDeleting] = useState<RestaurantRow | null>(null); const [confirmName, setConfirmName] = useState("");
  const refresh = async () => {
    const [restaurantResult, accountResult] = await Promise.allSettled([
      request<{ data: { items: RestaurantRow[] } }>("/api/admin/restaurants?state=" + (deletedOnly ? "deleted" : "active")),
      loadAllAccountOptions(t),
    ]);
    if (accountResult.status === "fulfilled") {
      setAccounts(accountResult.value);
      setAccountId((current) => accountResult.value.some(({ id }) => id === current) ? current : accountResult.value[0]?.id ?? "");
    }
    if (restaurantResult.status === "rejected") throw restaurantResult.reason;
    setItems(restaurantResult.value.data.items);
    if (accountResult.status === "rejected") throw accountResult.reason;
  };
  useEffect(() => { void refresh().catch(() => setError(t("serverError"))); }, [deletedOnly]);
  const openRestaurant = async (id: string) => { try { const result = await request<{ data: RestaurantDetails }>("/api/admin/restaurants/" + encodeURIComponent(id)); setSelected(result.data); setTab("overview"); window.scrollTo({ top: 0, behavior: "instant" }); } catch { setError(t("serverError")); } };
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { await request("/api/admin/restaurants", { method: "POST", body: JSON.stringify({ account_id: accountId, name, ...(address ? { address } : {}) }) }); setName(""); setAddress(""); setMessage(t("restaurantCreated")); await refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  const remove = async (event: React.FormEvent) => { event.preventDefault(); if (!deleting || confirmName !== deleting.restaurant.name) return; try { await request("/api/admin/restaurants/" + encodeURIComponent(deleting.restaurant.id), { method: "DELETE", body: JSON.stringify({ confirm_name: confirmName }) }); setDeleting(null); setConfirmName(""); setMessage(t("restaurantDeleted")); await refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("restaurantDeleteUnavailable")); } };
  const restore = async (item: RestaurantRow) => { try { await request("/api/admin/restaurants/" + encodeURIComponent(item.restaurant.id) + "/restore", { method: "POST", body: JSON.stringify({}) }); setMessage(t("restaurantRestored")); await refresh(); } catch { setError(t("serverError")); } };
  if (selected) return h("div", { className: "space-y-5" },
    h("button", { className: "admin-secondary", onClick: () => { setSelected(null); window.scrollTo({ top: 0, behavior: "instant" }); } }, h(ReactUiIcon, { name: "arrow-left", size: 16 }), " ", t("restaurants")),
    h("section", { className: "admin-card" },
      h("h2", { className: "text-xl font-bold" }, selected.restaurant.name),
      h("p", { className: "text-ink-muted" }, selected.account.businessName + " · /r/" + selected.restaurant.slug),
      h("div", { className: "flex gap-2 my-5" }, ...["overview", "billing", "page"].map((value) => h("button", { key: value, className: tab === value ? "admin-primary" : "admin-secondary", onClick: () => setTab(value as "overview" | "billing" | "page") }, t(value as TranslationKey)))),
      tab === "overview" ? h("div", null, h("p", null, t("slug") + ": " + selected.restaurant.slug), h("p", null, t("address") + ": " + (selected.restaurant.address ?? "—")), h("p", null, t("ownerName") + ": " + selected.account.ownerName), h(StatusChip, { status: selected.account.status, t }))
        : tab === "billing" ? h("div", null, h("h3", { className: "font-bold mb-3" }, t("paymentHistory")), ...selected.payments.map((payment) => h("p", { className: "py-2 border-b border-line", key: payment.id }, t(payment.kind as TranslationKey) + " · Rs " + payment.amountRs + " · " + payment.paidOn + " · " + (payment.coversTo ?? "—"))))
          : h(WebsiteEditor, { restaurantId: selected.restaurant.id, t, setMessage }),
    ),
  );
  return h("div", { className: "space-y-5" },
    h("section", { className: "admin-card" }, h("h2", { className: "text-lg font-bold mb-4" }, t("createRestaurant")), h("form", { className: "admin-form-grid", onSubmit: (event: React.FormEvent) => void submit(event) }, h("label", { className: "admin-field" }, t("account"), h("select", { className: "admin-input", value: accountId, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setAccountId(event.target.value), required: true }, ...(accounts.length === 0 ? [h("option", { value: "", disabled: true }, t("noAccountsAvailable"))] : accounts.map((account) => h("option", { key: account.id, value: account.id }, account.businessName))))), h(Field, { label: t("restaurantName"), value: name, onChange: setName, required: true }), h(Field, { label: t("address"), value: address, onChange: setAddress }), error && h("p", { role: "alert" }, error), h("div", { className: "admin-form-action" }, h("button", { className: "admin-primary", disabled: accounts.length === 0 || !accountId }, t("createRestaurant"))))),
    h("section", { className: "admin-card" }, h("div", { className: "admin-section-heading" }, h("h2", { className: "text-lg font-bold mb-4" }, t("restaurants")), h("button", { className: "admin-secondary", type: "button", "aria-pressed": deletedOnly, onClick: () => setDeletedOnly(!deletedOnly) }, deletedOnly ? t("restaurants") : t("restaurantDeletedFilter"))), h("div", { className: "overflow-x-auto" }, h("table", { className: "admin-table" }, h("thead", null, h("tr", null, h("th", null, t("restaurantName")), h("th", null, t("account")), h("th", null, t("slug")), h("th", null, t("status")), h("th", null, t("cardActions")))), h("tbody", null, items.length === 0 && h("tr", { className: "admin-empty-row" }, h("td", { colSpan: 5 }, t("noRecords"))), ...items.map(({ restaurant, account }) => h("tr", { key: restaurant.id }, h("td", { "data-label": t("restaurantName") }, h("button", { className: "underline", onClick: () => void openRestaurant(restaurant.id) }, restaurant.name)), h("td", { "data-label": t("account") }, account.businessName), h("td", { "data-label": t("slug") }, restaurant.slug), h("td", { "data-label": t("status") }, h(StatusChip, { status: account.status, t })), h("td", { "data-label": t("cardActions") }, deletedOnly ? h("button", { className: "admin-secondary", onClick: () => void restore({ restaurant, account }) }, t("restaurantRestore")) : h("button", { className: "admin-danger", onClick: () => { setDeleting({ restaurant, account }); setConfirmName(""); } }, t("restaurantDelete"))))))))),
    deleting && h("div", { className: "admin-confirm-backdrop" }, h("form", { className: "admin-confirm-dialog", role: "alertdialog", "aria-modal": true, "aria-labelledby": "restaurant-delete-title", onSubmit: (event: React.FormEvent) => void remove(event) }, h("h2", { id: "restaurant-delete-title", className: "text-lg font-bold" }, t("restaurantDelete")), h("p", null, t("confirmDeleteRestaurant").replace("{name}", deleting.restaurant.name)), h(Field, { label: t("typeRestaurantName"), value: confirmName, onChange: setConfirmName, required: true }), error && h("p", { role: "alert" }, error), h("div", { className: "admin-confirm-actions" }, h("button", { className: "admin-secondary", type: "button", onClick: () => { setDeleting(null); setError(""); } }, t("cancel")), h("button", { className: "admin-danger", disabled: confirmName !== deleting.restaurant.name }, t("restaurantDelete"))))),
  );
}

function Cards({ t, setMessage }: { t: (key: TranslationKey) => string; setMessage: (message: string) => void }) {
  const [items, setItems] = useState<CardRow[]>([]); const [restaurants, setRestaurants] = useState<RestaurantRow[]>([]); const [selected, setSelected] = useState<string[]>([]); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [editing, setEditing] = useState<CardRow | null>(null); const [deleting, setDeleting] = useState<CardRow | null>(null);
  const refresh = async () => { const result = await request<{ data: { items: CardRow[] } }>("/api/admin/cards"); setItems(result.data.items); };
  useEffect(() => { void Promise.all([refresh(), request<{ data: { items: RestaurantRow[] } }>("/api/admin/restaurants")]).then(([, result]) => setRestaurants(result.data.items)).catch(() => setError(t("serverError"))); }, []);
  const exportSheet = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { const response = await fetch("/api/admin/cards/export", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ card_ids: selected, password }) }); if (!response.ok) throw new Error(t("invalidCredentials")); const file = await response.blob(); const link = document.createElement("a"); link.href = URL.createObjectURL(file); link.download = "programming-sheet.csv"; link.click(); URL.revokeObjectURL(link.href); setPassword(""); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  const saveCard = async (event: React.FormEvent) => { event.preventDefault(); if (!editing) return; const form = new FormData(event.currentTarget as HTMLFormElement); try { await request("/api/admin/cards/" + encodeURIComponent(editing.id), { method: "PATCH", body: JSON.stringify({ owner_name: String(form.get("owner_name") ?? ""), owner_phone: String(form.get("owner_phone") ?? ""), company: String(form.get("company") ?? ""), nfc_url: String(form.get("nfc_url") ?? ""), notes: String(form.get("notes") ?? "") || null, restaurant_id: String(form.get("restaurant_id") ?? ""), table_number: Number(form.get("table_number")) }) }); setEditing(null); setMessage(t("cardSaved")); await refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  const removeCard = async () => { if (!deleting) return; try { await request("/api/admin/cards/" + encodeURIComponent(deleting.id), { method: "DELETE" }); setSelected((ids) => ids.filter((id) => id !== deleting.id)); setDeleting(null); setMessage(t("cardDeleted")); await refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("deleteFailed")); } };
  return h("div", { className: "space-y-5" },
    h("section", { className: "admin-card" },
      h("h2", { className: "text-lg font-bold mb-4" }, t("cards")),
        h("label", { className: "admin-select-all" }, h("input", { type: "checkbox", disabled: items.length === 0, checked: items.length > 0 && items.every((item) => selected.includes(item.id)), ref: (node: HTMLInputElement | null) => { if (node) node.indeterminate = selected.length > 0 && selected.length < items.length; }, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setSelected(event.target.checked ? items.map((item) => item.id) : []) }), t("selectAllCards")),
      h("div", { className: "overflow-x-auto" },
        h("table", { className: "admin-table" },
          h("thead", null, h("tr", null, h("th", null, t("selectAllCards")), h("th", null, t("code" as TranslationKey)), h("th", null, t("restaurant")), h("th", null, t("tableNumber")), h("th", null, t("ownerName")), h("th", null, t("status")), h("th", null, t("qrSvg")), h("th", null, t("cardActions")))),
          h("tbody", null, items.length === 0 && h("tr", { className: "admin-empty-row" }, h("td", { colSpan: 8 }, t("noRecords"))), ...items.map((card) => h("tr", { key: card.id },
            h("td", { "data-label": t("selectedCards") }, h("input", { type: "checkbox", "aria-label": t("selectCard") + " · " + card.code, checked: selected.includes(card.id), onChange: (event: React.ChangeEvent<HTMLInputElement>) => setSelected((prev) => event.target.checked ? [...prev, card.id] : prev.filter((id) => id !== card.id)) })),
            h("td", { "data-label": t("code") }, card.code), h("td", { "data-label": t("restaurant") }, card.restaurant_name), h("td", { "data-label": t("tableNumber") }, String(card.table_number)), h("td", { "data-label": t("ownerName") }, card.owner_name + " · " + card.owner_phone),
            h("td", { "data-label": t("status") }, h(StatusChip, { status: card.status, t })),
            h("td", { "data-label": t("qrSvg") }, h("a", { className: "admin-secondary", href: "/api/admin/cards/" + encodeURIComponent(card.id) + "/qr.svg", target: "_blank", rel: "noreferrer" }, t("qrSvg"))),
            h("td", { className: "card-row-actions", "data-label": t("cardActions") }, h("button", { className: "admin-secondary", onClick: () => { setEditing(card); setError(""); } }, t("editCard")), h("button", { className: "admin-danger", onClick: () => { setDeleting(card); setError(""); } }, t("deleteCard"))),
          ))),
        ),
      ),
    ),
    h("form", { className: "admin-card space-y-3", onSubmit: (event: React.FormEvent) => void exportSheet(event) },
      h("h3", { className: "font-bold" }, t("exportProgrammingSheet")), h("p", { className: "text-sm text-ink-muted" }, t("exportPassword")), h("p", null, t("selectedCards") + ": " + selected.length),
      h(Field, { label: t("password"), value: password, onChange: setPassword, type: "password", required: true }),
      error && !editing && !deleting && h("p", { role: "alert" }, error), h("button", { className: "admin-primary", disabled: selected.length === 0 }, t("exportProgrammingSheet")),
    ),
    editing && h("div", { className: "admin-confirm-backdrop" },
      h("form", { className: "admin-confirm-dialog admin-card-editor", role: "dialog", "aria-modal": true, "aria-labelledby": "card-edit-title", onSubmit: (event: React.FormEvent) => void saveCard(event) },
        h("h2", { id: "card-edit-title", className: "text-lg font-bold" }, t("editCard")), h("p", { className: "text-sm text-ink-muted" }, t("sharedAccountFields")),
        h("label", { className: "admin-field" }, t("ownerName"), h("input", { className: "admin-input", name: "owner_name", defaultValue: editing.owner_name, required: true })),
        h("label", { className: "admin-field" }, t("phone"), h("input", { className: "admin-input", name: "owner_phone", defaultValue: editing.owner_phone, required: true })),
        h("label", { className: "admin-field" }, t("businessName"), h("input", { className: "admin-input", name: "company", defaultValue: editing.company, required: true })),
        h("label", { className: "admin-field" }, t("restaurant"), h("select", { className: "admin-input", name: "restaurant_id", defaultValue: editing.restaurant_id, required: true }, ...restaurants.map(({ restaurant }) => h("option", { key: restaurant.id, value: restaurant.id }, restaurant.name)))),
        h("label", { className: "admin-field" }, t("tableNumber"), h("input", { className: "admin-input", type: "number", name: "table_number", min: 1, max: 9999, defaultValue: editing.table_number, required: true })),
        h("label", { className: "admin-field" }, t("nfcUrl"), h("input", { className: "admin-input", name: "nfc_url", type: "url", defaultValue: editing.nfc_url, required: true })),
        h("label", { className: "admin-field" }, t("cardNotes"), h("input", { className: "admin-input", name: "notes", defaultValue: editing.notes ?? "" })),
        error && h("p", { role: "alert" }, error), h("div", { className: "admin-confirm-actions" }, h("button", { className: "admin-secondary", type: "button", onClick: () => setEditing(null) }, t("cancel")), h("button", { className: "admin-primary" }, t("saveChanges"))),
      ),
    ),
    deleting && h("div", { className: "admin-confirm-backdrop" },
      h("div", { className: "admin-confirm-dialog", role: "alertdialog", "aria-modal": true, "aria-labelledby": "card-delete-title" },
        h("h2", { id: "card-delete-title", className: "text-lg font-bold" }, t("deleteCard")), h("p", null, t("confirmDeleteCard")), error && h("p", { role: "alert" }, error),
        h("div", { className: "admin-confirm-actions" }, h("button", { className: "admin-secondary", onClick: () => setDeleting(null) }, t("cancel")), h("button", { className: "admin-danger", onClick: () => void removeCard() }, t("deleteCard"))),
      ),
    ),
  );}
function NewCards({ t, setMessage, goToCards }: { t: (key: TranslationKey) => string; setMessage: (message: string) => void; goToCards: () => void }) {
  const [restaurants, setRestaurants] = useState<RestaurantRow[]>([]); const [restaurantId, setRestaurantId] = useState(""); const [count, setCount] = useState("1"); const [startAt, setStartAt] = useState("1"); const [error, setError] = useState("");
  useEffect(() => { void request<{ data: { items: RestaurantRow[] } }>("/api/admin/restaurants").then((result) => { setRestaurants(result.data.items); if (result.data.items[0]) setRestaurantId(result.data.items[0].restaurant.id); }).catch(() => setError(t("serverError"))); }, []);
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { await request("/api/admin/cards", { method: "POST", body: JSON.stringify({ restaurant_id: restaurantId, tables: { count: Number(count), start_at: Number(startAt) } }) }); setMessage(t("cardsCreatedNotice")); goToCards(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  return h("section", { className: "admin-card" }, h("h2", { className: "text-lg font-bold mb-4" }, t("newCards")), h("form", { className: "admin-form-grid", onSubmit: (event: React.FormEvent) => void submit(event) }, h("label", { className: "admin-field" }, t("selectRestaurant"), h("select", { className: "admin-input", required: true, value: restaurantId, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setRestaurantId(event.target.value) }, ...restaurants.map(({ restaurant }) => h("option", { key: restaurant.id, value: restaurant.id }, restaurant.name)))), h(Field, { label: t("tableCount"), value: count, onChange: setCount, type: "number", min: "1", max: "200", required: true }), h(Field, { label: t("startTableNumber"), value: startAt, onChange: setStartAt, type: "number", min: "1", max: "9999", required: true }), h("p", { className: "admin-form-hint col-span-full" }, t("tableRangeHint")), error && h("p", { role: "alert" }, error), h("div", { className: "admin-form-action" }, h("button", { className: "admin-primary" }, t("generateCards")))));
}

function StatusChip({ status, t }: { status: string; t: (key: TranslationKey) => string }) { const label = (status === "unpaid" ? "due" : status) as TranslationKey; return h("span", { className: `status-chip ${status}` }, t(label)); }

function Field({ label, value, onChange, type = "text", required = false, autoComplete, autoFocus, min, max }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; autoComplete?: string; autoFocus?: boolean; min?: string; max?: string }) {
  return h("label", { className: "admin-field" }, label, h("input", { className: "admin-input", type, value, onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(event.target.value), required, autoComplete, autoFocus, min, max }));
}

async function request<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include", headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers } });
  const contentType = response.headers.get("content-type") ?? "";
  const result: unknown = contentType.includes("application/json") ? await response.json() : null;
  if (!response.ok) {
    const error = result as { error?: { message?: string } } | null;
    throw new Error(error?.error?.message ?? `Request failed (${response.status})`);
  }
  return result as T;
}

const root = document.getElementById("root");
if (root === null) throw new Error("Admin app root is missing");
createRoot(root).render(h(App));
