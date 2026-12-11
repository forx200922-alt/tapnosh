import { createElement as h, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { dictionaries, type Language, type TranslationKey } from "../shared/i18n";
import "../shared/styles.css";
import "./admin.css";
import { WebsiteEditor } from "./website-editor";

type Screen = "dashboard" | "accounts" | "restaurants" | "cards" | "newCards";
type AccountRow = { id: string; businessName: string; ownerName: string; ownerPhone: string; plan: string; status: string; trialEndsAt: string; paidUntil: string | null };
type RestaurantRow = { restaurant: { id: string; name: string; slug: string }; account: { businessName: string; status: string } };
type RestaurantDetails = { restaurant: { id: string; name: string; slug: string; address: string | null }; account: AccountRow; payments: PaymentRow[] };
type CardRow = { id: string; code: string; restaurant_id: string; restaurant_name: string; table_number: number; status: string; owner_name: string; owner_phone: string; company: string };
type PaymentRow = { id: string; kind: string; amountRs: number; paidOn: string; coversFrom: string | null; coversTo: string | null; note: string | null; voidedAt: Date | number | null; voidReason: string | null; packKey: string | null };
type AccountDetails = { account: AccountRow; payments: PaymentRow[] };
type DashboardData = { cards_total: number; cards_active: number; paid_count: number; unpaid_count: number; paused_count: number; trials_count: number; due_next_7_days: Array<{ id: string; business_name: string; paid_until: string }> };

const navScreens: Array<{ key: Screen; label: TranslationKey }> = [
  { key: "dashboard", label: "dashboard" }, { key: "accounts", label: "accounts" },
  { key: "restaurants", label: "restaurants" }, { key: "cards", label: "cards" }, { key: "newCards", label: "newCards" },
];

function App() {
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem("tapnosh-language") === "ur" ? "ur" : "en");
  const t = (key: TranslationKey) => dictionaries[language][key];
  const [signedIn, setSignedIn] = useState(false);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void request<{ data: { id: string } }>("/api/admin/session").then(() => setSignedIn(true)).catch(() => setSignedIn(false)).finally(() => setLoading(false));
  }, []);

  useEffect(() => { localStorage.setItem("tapnosh-language", language); }, [language]);

  const signOut = async () => {
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
    setSignedIn(false);
    setMessage(t("logoutSuccess"));
  };

  if (loading) return h("main", { className: "login-page" }, h("p", null, t("loading")));
  if (!signedIn) return h(Login, { t, language, setLanguage, onSuccess: () => { setSignedIn(true); setScreen("dashboard"); } });

  return h("div", { className: "admin-shell" },
    h(Sidebar, { screen, setScreen, t, onSignOut: signOut }),
    h("main", { className: "admin-main" },
      h("header", { className: "admin-topbar" },
        h("div", { className: "admin-heading-group" }, h("h1", { className: "admin-page-title" }, t(screen === "newCards" ? "newCards" : screen)), h("p", { className: "admin-page-description" }, t("overviewDescription"))),
        h("div", { className: "admin-topbar-actions" },
          h("select", { className: "admin-input admin-language-select", value: language, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setLanguage(event.target.value as Language), "aria-label": t("language") },
          h("option", { value: "en" }, t("languageEnglish")), h("option", { value: "ur" }, t("languageRomanUrdu"))),
          h("button", { className: "admin-secondary admin-mobile-signout", onClick: signOut }, t("signOut")),
        ),
      ),
      message && h("p", { className: "admin-card mb-4", role: "status" }, message),
      screen === "dashboard" && h(Dashboard, { t, onSelectAccount: (id: string) => { setAccountId(id); setScreen("accounts"); } }),
      screen === "accounts" && h(Accounts, { t, selectedId: accountId, clearSelected: () => setAccountId(null), setMessage }),
      screen === "restaurants" && h(Restaurants, { t, setMessage }),
      screen === "cards" && h(Cards, { t }),
      screen === "newCards" && h(NewCards, { t, setMessage, goToCards: () => setScreen("cards") }),
    ),
    h("nav", { className: "admin-bottom-nav", "aria-label": t("adminNavigation") }, navScreens.map((item) => h("button", { key: item.key, className: "admin-nav-button", "aria-current": screen === item.key ? "page" : undefined, onClick: () => { setScreen(item.key); setAccountId(null); } }, t(item.label)))),
  );
}

function Login({ t, language, setLanguage, onSuccess }: { t: (key: TranslationKey) => string; language: Language; setLanguage: (language: Language) => void; onSuccess: () => void }) {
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
    h("div", { className: "admin-topbar" }, h("strong", { className: "admin-brand", style: { color: "var(--navy)", padding: 0 } }, t("adminTitle")), h("select", { className: "admin-input", style: { width: 135 }, value: language, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setLanguage(event.target.value as Language), "aria-label": t("language") }, h("option", { value: "en" }, t("languageEnglish")), h("option", { value: "ur" }, t("languageRomanUrdu")))),
    h("h1", { className: "text-2xl font-bold mb-6" }, t("loginTitle")),
    h("form", { onSubmit: (event: React.FormEvent) => void submit(event) },
      h(Field, { label: t("username"), value: username, onChange: setUsername, autoComplete: "username" }),
      h(Field, { label: t("password"), value: password, onChange: setPassword, type: "password", autoComplete: "current-password" }),
      error && h("p", { role: "alert", className: "mb-4", style: { color: "var(--danger)" } }, error),
      h("button", { className: "admin-primary w-full", disabled: busy }, busy ? t("loading") : t("signIn")),
    ),
  ));
}

function Sidebar({ screen, setScreen, t, onSignOut }: { screen: Screen; setScreen: (screen: Screen) => void; t: (key: TranslationKey) => string; onSignOut: () => void }) {
  return h("aside", { className: "admin-sidebar" }, h("div", { className: "admin-brand" }, h("span", { className: "admin-brand-mark", "aria-hidden": true }, "T"), h("span", { className: "admin-brand-name" }, t("adminTitle"))),
    h("nav", { className: "admin-sidebar-nav", "aria-label": t("adminNavigation") }, ...navScreens.map((item) => h("button", { key: item.key, className: "admin-nav-button", "data-screen": item.key, "aria-current": screen === item.key ? "page" : undefined, onClick: () => setScreen(item.key) }, t(item.label)))),
    h("button", { className: "admin-nav-button admin-sidebar-signout", onClick: onSignOut }, t("signOut")),
  );
}

function Dashboard({ t, onSelectAccount }: { t: (key: TranslationKey) => string; onSelectAccount: (id: string) => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { void request<{ data: DashboardData }>("/api/admin/dashboard").then((result) => setData(result.data)).catch(() => setError(t("dashboardLoadError"))); }, [t]);
  if (error) return h("p", { role: "alert" }, error);
  if (!data) return h("p", null, t("loadingDashboard"));
  const stats: Array<{ label: TranslationKey; value: number; tone: string }> = [
    { label: "cardsCreated", value: data.cards_total, tone: "neutral" },
    { label: "activeCards", value: data.cards_active, tone: "success" },
    { label: "accountsPaid", value: data.paid_count, tone: "success" },
    { label: "accountsUnpaid", value: data.unpaid_count, tone: "warning" },
    { label: "inTrial", value: data.trials_count, tone: "trial" },
    { label: "pausedAccounts", value: data.paused_count, tone: "danger" },
  ];
  return h("div", { className: "dashboard-layout" },
    h("section", { className: "admin-grid dashboard-stat-grid", "aria-label": t("dashboardMetrics") },
      ...stats.map(({ label, value, tone }) => h("article", { key: label, className: "admin-card dashboard-stat-card", "data-tone": tone },
        h("div", { className: "admin-stat-label" }, t(label)),
        h("div", { className: "admin-stat-value" }, String(value)),
      )),
    ),
    h("section", { className: "admin-card dashboard-due-panel" },
      h("div", { className: "dashboard-section-heading" }, h("div", null, h("p", { className: "dashboard-section-kicker" }, t("dueNextSevenDays")), h("h2", null, t("dashboardDueLabel"))), h("span", { className: "dashboard-due-count" }, String(data.due_next_7_days.length))),
      data.due_next_7_days.length
        ? h("ul", { className: "dashboard-due-list" }, ...data.due_next_7_days.map((item) => h("li", { key: item.id },
          h("button", { className: "dashboard-due-row", onClick: () => onSelectAccount(item.id) },
            h("span", { className: "dashboard-due-name" }, item.business_name),
            h("span", { className: "dashboard-due-date" }, h("span", null, t("paidUntil")), h("time", { dateTime: item.paid_until }, item.paid_until)),
          ),
        )))
        : h("p", { className: "dashboard-empty" }, t("noRecords")),
    ),
  );
}

function Accounts({ t, selectedId, clearSelected, setMessage }: { t: (key: TranslationKey) => string; selectedId: string | null; clearSelected: () => void; setMessage: (message: string) => void }) {
  const [items, setItems] = useState<AccountRow[]>([]);
  const [selected, setSelected] = useState<AccountDetails | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [credential, setCredential] = useState<{ username: string; temporary_password: string } | null>(null);
  const refresh = async () => { const result = await request<{ data: { items: AccountRow[] } }>("/api/admin/accounts"); setItems(result.data.items); };
  const open = async (id: string) => { const result = await request<{ data: AccountDetails }>(`/api/admin/accounts/${encodeURIComponent(id)}`); setSelected(result.data); };
  useEffect(() => { void refresh().catch(() => setMessage(t("serverError"))); }, []);
  useEffect(() => { if (selectedId) void open(selectedId); }, [selectedId]);
  if (showCreate) return h(CreateAccount, { t, onCancel: () => setShowCreate(false), onCreated: (newAccount, owner) => { setCredential(owner); setShowCreate(false); void refresh(); setMessage(t("accountCreated")); setSelected(null); clearSelected(); } });
  if (selected) return h(AccountDetail, { key: selected.account.id, t, details: selected, onBack: () => { setSelected(null); clearSelected(); }, onRefresh: () => void open(selected.account.id) });
  return h("section", { className: "admin-card" },
    h("div", { className: "admin-topbar" }, h("h2", { className: "text-lg font-bold" }, t("accounts")), h("button", { className: "admin-primary", onClick: () => { setCredential(null); setShowCreate(true); } }, t("newAccount"))),
    credential && h("div", { className: "admin-card mb-4", role: "status" }, h("p", null, t("temporaryCredentials")), h("p", null, `${t("ownerUsername")}: ${credential.username}`), h("p", null, `${t("password")}: ${credential.temporary_password}`), h("button", { className: "admin-secondary mt-2", onClick: () => void navigator.clipboard.writeText(`${credential.username}\t${credential.temporary_password}`) }, t("copy"))),
    h("div", { className: "overflow-x-auto" }, h("table", { className: "admin-table" }, h("thead", null, h("tr", null, h("th", null, t("businessName")), h("th", null, t("ownerName")), h("th", null, t("plan")), h("th", null, t("status")))), h("tbody", null, ...items.map((item) => h("tr", { key: item.id }, h("td", null, h("button", { className: "underline", onClick: () => void open(item.id) }, item.businessName)), h("td", null, item.ownerName), h("td", null, t(item.plan as TranslationKey)), h("td", null, h(StatusChip, { status: item.status }))))))),
  );
}

function CreateAccount({ t, onCancel, onCreated }: { t: (key: TranslationKey) => string; onCancel: () => void; onCreated: (account: AccountRow, owner: { username: string; temporary_password: string }) => void }) {
  const [business_name, setBusinessName] = useState(""); const [owner_name, setOwnerName] = useState(""); const [owner_phone, setOwnerPhone] = useState("");
  const [plan, setPlan] = useState("monthly"); const [trial_days, setTrialDays] = useState("7"); const [notes, setNotes] = useState(""); const [pack, setPack] = useState(""); const [packAmount, setPackAmount] = useState(""); const [packPaidOn, setPackPaidOn] = useState(""); const [packNote, setPackNote] = useState("");
  const [initialPayment, setInitialPayment] = useState(false); const [amount, setAmount] = useState(""); const [paidOn, setPaidOn] = useState(""); const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setError("");
    const body = { business_name, owner_name, owner_phone, plan, packs: pack ? [{ pack, amount_rs: Number(packAmount), paid_on: packPaidOn, ...(packNote ? { note: packNote } : {}) }] : [], trial_days: Number(trial_days), notes, ...(initialPayment ? { first_payment: { kind: plan === "onetime" ? "onetime" : "first", amount_rs: Number(amount), paid_on: paidOn } } : {}) };
    try { const result = await request<{ data: { account: AccountRow; owner: { username: string; temporary_password: string } } }>("/api/admin/accounts", { method: "POST", body: JSON.stringify(body) }); onCreated(result.data.account, result.data.owner); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
  };
  return h("section", { className: "admin-card" }, h("h2", { className: "text-xl font-bold mb-5" }, t("newAccount")), h("form", { onSubmit: (event: React.FormEvent) => void submit(event) },
    h("div", { className: "admin-form-grid" }, h(Field, { label: t("businessName"), value: business_name, onChange: setBusinessName, required: true }), h(Field, { label: t("ownerName"), value: owner_name, onChange: setOwnerName, required: true }), h(Field, { label: t("ownerPhone"), value: owner_phone, onChange: setOwnerPhone, required: true }),
      h("label", { className: "admin-field" }, t("plan"), h("select", { className: "admin-input", value: plan, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setPlan(event.target.value) }, ...["monthly", "yearly", "onetime"].map((value) => h("option", { value, key: value }, t(value as TranslationKey))))),
      h(Field, { label: t("trialDays"), value: trial_days, onChange: setTrialDays, type: "number", min: "0", max: "90", required: true }),
      h("label", { className: "admin-field" }, t("pack"), h("select", { className: "admin-input", value: pack, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setPack(event.target.value) }, h("option", { value: "" }, "None"), h("option", { value: "basic" }, t("basicPack")), h("option", { value: "premium" }, t("premiumPack")), h("option", { value: "advanced" }, t("advancedPack")))),
      pack && h(Field, { label: t("amountRs"), value: packAmount, onChange: setPackAmount, type: "number", min: "0", required: true }),
      pack && h(Field, { label: t("paidOn"), value: packPaidOn, onChange: setPackPaidOn, type: "date", required: true }),
      pack && h(Field, { label: t("paymentNote"), value: packNote, onChange: setPackNote }),
      h("label", { className: "admin-field col-span-full" }, t("notes"), h("textarea", { className: "admin-input", value: notes, onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setNotes(event.target.value), rows: 3 })),
    ),
    h("label", { className: "flex items-center gap-2 mb-4" }, h("input", { type: "checkbox", checked: initialPayment, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setInitialPayment(event.target.checked) }), t("firstPaymentOptional")),
    initialPayment && h("div", { className: "admin-form-grid" }, h(Field, { label: t("amountRs"), value: amount, onChange: setAmount, type: "number", min: "1", required: true }), h(Field, { label: t("paidOn"), value: paidOn, onChange: setPaidOn, type: "date", required: true })),
    error && h("p", { role: "alert", style: { color: "var(--danger)" } }, error), h("div", { className: "flex gap-3 mt-5" }, h("button", { className: "admin-primary" }, t("createAccount")), h("button", { type: "button", className: "admin-secondary", onClick: onCancel }, t("cancel"))),
  ));
}

function AccountDetail({ t, details, onBack, onRefresh }: { t: (key: TranslationKey) => string; details: AccountDetails; onBack: () => void; onRefresh: () => void }) {
  const account = details.account;
  const [kind, setKind] = useState("renewal"); const [pack, setPack] = useState("basic"); const [amountRs, setAmount] = useState(""); const [paidOn, setPaidOn] = useState(""); const [coversTo, setCoversTo] = useState(""); const [note, setNote] = useState(""); const [leaveReason, setLeaveReason] = useState(""); const [error, setError] = useState("");
  const [nextPlan, setNextPlan] = useState(account.plan);
  useEffect(() => { setNextPlan(account.plan); }, [account.plan]);
  useEffect(() => {
    if (account.plan === "onetime" && !["onetime", "pack", "change_fee"].includes(kind)) setKind("onetime");
    if (account.plan !== "onetime" && kind === "onetime") setKind("renewal");
  }, [account.plan, kind]);
  const submitPayment = async (event: React.FormEvent) => { event.preventDefault(); setError("");
    const input = { kind, amount_rs: Number(amountRs), paid_on: paidOn, ...(kind === "pack" ? { pack } : {}), ...(kind === "complimentary" ? { covers_to: coversTo, note } : note ? { note } : {}) };
    try {
      const endpoint = kind === "pack" ? `/api/admin/accounts/${encodeURIComponent(account.id)}/grant-pack` : `/api/admin/accounts/${encodeURIComponent(account.id)}/payments`;
      await request(endpoint, { method: "POST", body: JSON.stringify(kind === "pack" ? { pack, amount_rs: Number(amountRs), paid_on: paidOn, ...(note ? { note } : {}) } : input) });
      onRefresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
  };
  const cancel = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/cancel`, { method: "POST", body: JSON.stringify({ leave_reason: leaveReason }) }); onRefresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  const editPayment = async (payment: PaymentRow) => {
    const amount = window.prompt(t("amountRs"), String(payment.amountRs));
    if (amount === null) return;
    const paid_on = window.prompt(t("paidOn"), payment.paidOn);
    if (paid_on === null) return;
    const paymentNote = window.prompt(t("paymentNote"), payment.note ?? "");
    if (paymentNote === null) return;
    try { await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/payments/${encodeURIComponent(payment.id)}`, { method: "PATCH", body: JSON.stringify({ amount_rs: Number(amount), paid_on, note: paymentNote }) }); onRefresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
  };
  const voidPayment = async (payment: PaymentRow) => {
    const void_reason = window.prompt(t("voidReason"));
    if (void_reason === null || !void_reason.trim()) return;
    try {
      const endpoint = payment.kind === "pack" ? `/api/admin/accounts/${encodeURIComponent(account.id)}/revoke-pack` : `/api/admin/accounts/${encodeURIComponent(account.id)}/payments/${encodeURIComponent(payment.id)}/void`;
      const body = payment.kind === "pack" ? { payment_id: payment.id, void_reason } : { void_reason };
      await request(endpoint, { method: "POST", body: JSON.stringify(body) }); onRefresh();
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
  };
  const changePlan = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    try { await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/change-plan`, { method: "POST", body: JSON.stringify({ plan: nextPlan }) }); onRefresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
  };
  return h("div", { className: "space-y-5" },
    h("button", { className: "admin-secondary", onClick: onBack }, `← ${t("accounts")}`),
    h("section", { className: "admin-card" },
      h("div", { className: "admin-topbar" },
        h("div", null, h("h2", { className: "text-xl font-bold" }, account.businessName), h("p", { className: "text-ink-muted" }, `${account.ownerName} · ${account.ownerPhone}`)),
        h(StatusChip, { status: account.status })),
      h("p", null, `${t("plan")}: ${t(account.plan as TranslationKey)}`),
      h("p", null, `${t("paidUntil")}: ${account.paidUntil ?? "—"}`),
      account.plan === "onetime" && !details.payments.some((payment) => payment.kind === "onetime" && payment.voidedAt === null)
        && h("p", { className: "mt-3 rounded-lg p-3", style: { background: "var(--warning-tint)", color: "var(--warning)" }, role: "alert" }, t("onetimeMissing")),
      h("form", { className: "mt-4 flex flex-wrap items-end gap-3", onSubmit: (event: React.FormEvent) => void changePlan(event) },
        h("label", { className: "admin-field", style: { minWidth: 180, marginBottom: 0 } }, t("plan"), h("select", { className: "admin-input", value: nextPlan, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setNextPlan(event.target.value) }, ...["monthly", "yearly", "onetime"].map((value) => h("option", { key: value, value }, t(value as TranslationKey))))),
        h("button", { className: "admin-secondary" }, t("changePlan")),
      ),
    ),
    h("section", { className: "admin-card" },
      h("h3", { className: "text-lg font-bold mb-3" }, t("billing")),
      h("h4", { className: "font-bold mb-2" }, t("paymentHistory")),
      details.payments.length
        ? h("div", { className: "overflow-x-auto mb-5" },
          h("table", { className: "admin-table" },
            h("thead", null, h("tr", null, h("th", null, t("paymentKind")), h("th", null, t("amountRs")), h("th", null, t("paidOn")), h("th", null, t("coversTo")), h("th", null, t("status")), h("th", null, ""))),
            h("tbody", null, ...details.payments.map((payment) => h("tr", { key: payment.id },
              h("td", null, `${t(payment.kind as TranslationKey)}${payment.packKey ? ` · ${payment.packKey}` : ""}`),
              h("td", null, String(payment.amountRs)), h("td", null, payment.paidOn), h("td", null, payment.coversTo ?? "—"),
              h("td", null, payment.voidedAt === null ? "—" : t("voided")),
              h("td", null, payment.voidedAt === null && h("div", { className: "flex gap-2" },
                h("button", { className: "admin-secondary", onClick: () => void editPayment(payment) }, t("editPayment")),
                h("button", { className: "admin-danger", onClick: () => void voidPayment(payment) }, t("voidPayment")),
              )),
            ))),
          ),
        )
        : h("p", { className: "mb-5 text-ink-muted" }, t("noAccountPayment")),
      h("form", { onSubmit: (event: React.FormEvent) => void submitPayment(event) }, h("h4", { className: "font-bold mb-3" }, t("recordPayment")), h("div", { className: "admin-form-grid" },
        h("label", { className: "admin-field" }, t("paymentKind"), h("select", { className: "admin-input", value: kind, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setKind(event.target.value) }, ...[...(account.plan === "onetime" ? ["onetime"] : ["first", "renewal", "complimentary"]), "pack", "change_fee"].map((value) => h("option", { key: value, value }, t(value as TranslationKey))))),
        kind === "pack" && h("label", { className: "admin-field" }, t("pack"), h("select", { className: "admin-input", value: pack, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setPack(event.target.value) }, ...["basic", "premium", "advanced"].map((value) => h("option", { key: value, value }, t(`${value}Pack` as TranslationKey))))),
        h(Field, { label: t("amountRs"), value: amountRs, onChange: setAmount, type: "number", min: kind === "complimentary" ? "0" : "1", required: true }), h(Field, { label: t("paidOn"), value: paidOn, onChange: setPaidOn, type: "date", required: true }),
        kind === "complimentary" && h(Field, { label: t("complimentaryCoverage"), value: coversTo, onChange: setCoversTo, type: "date", required: true }),
        h("label", { className: "admin-field col-span-full" }, t("paymentNote"), h("textarea", { className: "admin-input", value: note, onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => setNote(event.target.value), required: kind === "complimentary", rows: 2 })),
      ), error && h("p", { role: "alert", style: { color: "var(--danger)" } }, error), h("button", { className: "admin-primary mt-3" }, t("recordPayment"))),
      account.plan !== "onetime" && account.paidUntil !== null && h("form", { className: "mt-6 pt-5 border-t border-line", onSubmit: (event: React.FormEvent) => void cancel(event) }, h("h4", { className: "font-bold mb-2" }, t("cancelAccount")), h(Field, { label: t("leaveReason"), value: leaveReason, onChange: setLeaveReason, required: true }), error && h("p", { role: "alert" }, error), h("button", { className: "admin-danger" }, t("cancelAccount"))),
    ),
  );
}

function Restaurants({ t, setMessage }: { t: (key: TranslationKey) => string; setMessage: (message: string) => void }) {
  const [items, setItems] = useState<RestaurantRow[]>([]); const [accounts, setAccounts] = useState<AccountRow[]>([]); const [name, setName] = useState(""); const [accountId, setAccountId] = useState(""); const [address, setAddress] = useState(""); const [error, setError] = useState("");
  const [selected, setSelected] = useState<RestaurantDetails | null>(null); const [tab, setTab] = useState<"overview" | "billing" | "page">("overview");
  const refresh = async () => { const [restaurants, accountList] = await Promise.all([request<{ data: { items: RestaurantRow[] } }>("/api/admin/restaurants"), request<{ data: { items: AccountRow[] } }>("/api/admin/accounts")]); setItems(restaurants.data.items); setAccounts(accountList.data.items); if (!accountId && accountList.data.items[0]) setAccountId(accountList.data.items[0].id); };
  useEffect(() => { void refresh().catch(() => setError(t("serverError"))); }, []);
  const openRestaurant = async (id: string) => { try { const result = await request<{ data: RestaurantDetails }>(`/api/admin/restaurants/${encodeURIComponent(id)}`); setSelected(result.data); setTab("overview"); } catch { setError(t("serverError")); } };
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { await request("/api/admin/restaurants", { method: "POST", body: JSON.stringify({ account_id: accountId, name, ...(address ? { address } : {}) }) }); setName(""); setAddress(""); setMessage(t("restaurantCreated")); await refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  if (selected) return h("div", { className: "space-y-5" }, h("button", { className: "admin-secondary", onClick: () => setSelected(null) }, `← ${t("restaurants")}`), h("section", { className: "admin-card" }, h("h2", { className: "text-xl font-bold" }, selected.restaurant.name), h("p", { className: "text-ink-muted" }, `${selected.account.businessName} · /r/${selected.restaurant.slug}`), h("div", { className: "flex gap-2 my-5" }, ...["overview", "billing", "page"].map((value) => h("button", { key: value, className: tab === value ? "admin-primary" : "admin-secondary", onClick: () => setTab(value as "overview" | "billing" | "page") }, t(value as TranslationKey)))), tab === "overview" ? h("div", null, h("p", null, `${t("slug")}: ${selected.restaurant.slug}`), h("p", null, `${t("address")}: ${selected.restaurant.address ?? "—"}`), h("p", null, `${t("ownerName")}: ${selected.account.ownerName}`), h(StatusChip, { status: selected.account.status })) : tab === "billing" ? h("div", null, h("h3", { className: "font-bold mb-3" }, t("paymentHistory")), ...selected.payments.map((payment) => h("p", { className: "py-2 border-b border-line", key: payment.id }, `${t(payment.kind as TranslationKey)} · Rs ${payment.amountRs} · ${payment.paidOn} · ${payment.coversTo ?? "—"}${payment.voidedAt === null ? "" : ` · ${t("voided")}`}`))) : h(WebsiteEditor, { restaurantId: selected.restaurant.id, t, setMessage })));
  return h("div", { className: "space-y-5" }, h("section", { className: "admin-card" }, h("h2", { className: "text-lg font-bold mb-4" }, t("createRestaurant")), h("form", { className: "admin-form-grid", onSubmit: (event: React.FormEvent) => void submit(event) }, h("label", { className: "admin-field" }, t("account"), h("select", { className: "admin-input", value: accountId, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setAccountId(event.target.value), required: true }, ...accounts.map((account) => h("option", { key: account.id, value: account.id }, account.businessName)))), h(Field, { label: t("restaurantName"), value: name, onChange: setName, required: true }), h(Field, { label: t("address"), value: address, onChange: setAddress }), error && h("p", { role: "alert" }, error), h("button", { className: "admin-primary" }, t("createRestaurant")))),
    h("section", { className: "admin-card" }, h("h2", { className: "text-lg font-bold mb-4" }, t("restaurants")), h("div", { className: "overflow-x-auto" }, h("table", { className: "admin-table" }, h("thead", null, h("tr", null, h("th", null, t("restaurantName")), h("th", null, t("account")), h("th", null, t("slug")), h("th", null, t("status")))), h("tbody", null, ...items.map(({ restaurant, account }) => h("tr", { key: restaurant.id }, h("td", null, h("button", { className: "underline", onClick: () => void openRestaurant(restaurant.id) }, restaurant.name)), h("td", null, account.businessName), h("td", null, restaurant.slug), h("td", null, h(StatusChip, { status: account.status })))))))));
}

function Cards({ t }: { t: (key: TranslationKey) => string }) {
  const [items, setItems] = useState<CardRow[]>([]); const [selected, setSelected] = useState<string[]>([]); const [password, setPassword] = useState(""); const [error, setError] = useState("");
  const refresh = async () => { const result = await request<{ data: { items: CardRow[] } }>("/api/admin/cards"); setItems(result.data.items); };
  useEffect(() => { void refresh().catch(() => setError(t("serverError"))); }, []);
  const exportSheet = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { const response = await fetch("/api/admin/cards/export", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ card_ids: selected, password }) }); if (!response.ok) throw new Error(t("invalidCredentials")); const file = await response.blob(); const link = document.createElement("a"); link.href = URL.createObjectURL(file); link.download = "programming-sheet.csv"; link.click(); URL.revokeObjectURL(link.href); setPassword(""); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  return h("div", { className: "space-y-5" }, h("section", { className: "admin-card" }, h("h2", { className: "text-lg font-bold mb-4" }, t("cards")), h("div", { className: "overflow-x-auto" }, h("table", { className: "admin-table" }, h("thead", null, h("tr", null, h("th", null, "✓"), h("th", null, t("code" as TranslationKey)), h("th", null, t("restaurant")), h("th", null, t("tableNumber")), h("th", null, t("ownerName")), h("th", null, t("status")), h("th", null, "QR"))), h("tbody", null, ...items.map((card) => h("tr", { key: card.id }, h("td", null, h("input", { type: "checkbox", checked: selected.includes(card.id), onChange: (event: React.ChangeEvent<HTMLInputElement>) => setSelected((previous) => event.target.checked ? [...previous, card.id] : previous.filter((id) => id !== card.id)) })), h("td", null, card.code), h("td", null, card.restaurant_name), h("td", null, String(card.table_number)), h("td", null, `${card.owner_name} · ${card.owner_phone}`), h("td", null, h(StatusChip, { status: card.status })), h("td", null, h("a", { href: `/api/admin/cards/${encodeURIComponent(card.id)}/qr.svg`, target: "_blank", rel: "noreferrer" }, "SVG")))))))),
    h("form", { className: "admin-card space-y-3", onSubmit: (event: React.FormEvent) => void exportSheet(event) }, h("h3", { className: "font-bold" }, t("exportProgrammingSheet")), h("p", { className: "text-sm text-ink-muted" }, t("exportPassword")), h("p", null, `${t("selectedCards")}: ${selected.length}`), h(Field, { label: t("password"), value: password, onChange: setPassword, type: "password", required: true }), error && h("p", { role: "alert" }, error), h("button", { className: "admin-primary", disabled: selected.length === 0 }, t("exportProgrammingSheet"))),
  );
}

function NewCards({ t, setMessage, goToCards }: { t: (key: TranslationKey) => string; setMessage: (message: string) => void; goToCards: () => void }) {
  const [restaurants, setRestaurants] = useState<RestaurantRow[]>([]); const [restaurantId, setRestaurantId] = useState(""); const [count, setCount] = useState("1"); const [startAt, setStartAt] = useState("1"); const [error, setError] = useState("");
  useEffect(() => { void request<{ data: { items: RestaurantRow[] } }>("/api/admin/restaurants").then((result) => { setRestaurants(result.data.items); if (result.data.items[0]) setRestaurantId(result.data.items[0].restaurant.id); }).catch(() => setError(t("serverError"))); }, []);
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setError(""); try { await request("/api/admin/cards", { method: "POST", body: JSON.stringify({ restaurant_id: restaurantId, tables: { count: Number(count), start_at: Number(startAt) } }) }); setMessage(t("cardsCreatedNotice")); goToCards(); } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); } };
  return h("section", { className: "admin-card" }, h("h2", { className: "text-lg font-bold mb-4" }, t("newCards")), h("form", { className: "admin-form-grid", onSubmit: (event: React.FormEvent) => void submit(event) }, h("label", { className: "admin-field" }, t("selectRestaurant"), h("select", { className: "admin-input", required: true, value: restaurantId, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setRestaurantId(event.target.value) }, ...restaurants.map(({ restaurant }) => h("option", { key: restaurant.id, value: restaurant.id }, restaurant.name)))), h(Field, { label: t("tableCount"), value: count, onChange: setCount, type: "number", min: "1", max: "200", required: true }), h(Field, { label: t("tableNumber"), value: startAt, onChange: setStartAt, type: "number", min: "1", max: "9999", required: true }), error && h("p", { role: "alert" }, error), h("button", { className: "admin-primary" }, t("generateCards"))));
}

function StatusChip({ status }: { status: string }) { return h("span", { className: `status-chip ${status}` }, status); }

function Field({ label, value, onChange, type = "text", required = false, autoComplete, min, max }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; autoComplete?: string; min?: string; max?: string }) {
  return h("label", { className: "admin-field" }, label, h("input", { className: "admin-input", type, value, onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(event.target.value), required, autoComplete, min, max }));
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
