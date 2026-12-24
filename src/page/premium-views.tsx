/** @jsxImportSource preact */
import { h } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { calculateSplit } from "../shared/split-bill";
import { filterMenu, type MenuDish, type MenuSort } from "../shared/menu";
import { recommend, surpriseMe, tasteOptions, type TasteAnswers, type TasteQuestion } from "../shared/recommend";
import type { Language } from "../shared/i18n";
import { ensureDeviceToken } from "./device-token";
import { UiIcon } from "../shared/ui-icon";

type Translate = (key: string, replacements?: Record<string, string>) => string;
type ViewName = "menu" | "taste" | "deals" | "reviews" | "split" | "pay";
type Category = { id: string; nameEn: string; nameRu: string; sort: number };
type Dish = MenuDish & { photoUrl480: string | null; photoUrl960: string | null; heartCount: number; relatedDishIds: string[] };
type MenuData = { categories: Category[]; dishes: Dish[]; mostLovedIds: string[] };
type HeartCounts = ReadonlyMap<string, number>;

export function PremiumView(props: { view: ViewName; slug: string; language: Language; t: Translate; offline: boolean; siteKey: string; onBack: () => void; onQuizDone: () => void }) {
  const { view, slug, language, t, offline, onBack } = props;
  const titles: Record<ViewName, string> = { menu: t("blockMenu"), taste: t("blockTaste"), deals: t("dealsToday"), reviews: t("blockTestimonials"), split: t("blockSplitBill"), pay: t("paymentDetails") };
  let content;
  if (view === "menu") content = h(MenuView, { slug, language, t, offline });
  if (view === "taste") content = h(TasteView, { slug, language, t, offline, onQuizDone: props.onQuizDone });
  if (view === "deals") content = h(ListView, { slug, language, t, offline, kind: "deals" });
  if (view === "reviews") content = h(ListView, { slug, language, t, offline, kind: "reviews" });
  if (view === "split") content = h(SplitView, { t });
  if (view === "pay") content = h(PaymentView, { slug, t, offline });
  return h("section", { class: "diner-full-view" },
    h("header", { class: "full-view-header" }, h("button", { class: "back-button", onClick: onBack, "aria-label": t("back") }, h(UiIcon, { name: "chevron-left", size: 24 })), h("h1", null, titles[view]), h("span", { class: "language-pill in-header" }, language === "en" ? "EN" : "RU")),
    h("div", { class: "full-view-content premium-view-content" }, content),
  );
}

function MenuView({ slug, language, t, offline }: { slug: string; language: Language; t: Translate; offline: boolean }) {
  const [data, setData] = useState<MenuData | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [vegetarian, setVegetarian] = useState(false);
  const [spicy, setSpicy] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [sort, setSort] = useState<MenuSort>("default");
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [favourites, setFavourites] = useState<Set<string>>(() => new Set(readStringArray(`tapnosh-favourites:${slug}`)));
  const [selected, setSelected] = useState<Dish | null>(null);
  const pendingHearts = useRef(new Set<string>());
  const heartChanges = useRef(0);
  const [heartError, setHeartError] = useState("");
  const categoryNames = useMemo(() => new Map((data?.categories ?? []).map((category) => [category.id, language === "ur" && category.nameRu ? category.nameRu : category.nameEn])), [data, language]);
  const heartCounts: HeartCounts = useMemo(() => new Map((data?.dishes ?? []).map((dish) => [dish.id, dish.heartCount])), [data]);

  const load = async () => {
    setError(false);
    try {
      const result = await api<{ data: MenuData }>(`/api/public/restaurants/${encodeURIComponent(slug)}/menu`);
      setData(result.data);
      if (navigator.onLine) {
        const changes = heartChanges.current;
        const mine = await heartApi<{ data: { dishIds: string[] } }>("/api/public/hearts/mine", { restaurant_slug: slug }).catch(() => null);
        if (mine && changes === heartChanges.current && pendingHearts.current.size === 0) setFavourites(new Set(mine.data.dishIds));
      }
    } catch { setError(true); }
  };
  useEffect(() => { void load(); }, [slug]);
  useEffect(() => { const timer = setTimeout(() => setDebounced(query), 150); return () => clearTimeout(timer); }, [query]);
  useEffect(() => { localStorage.setItem(`tapnosh-favourites:${slug}`, JSON.stringify([...favourites])); }, [favourites, slug]);
  const visibleDishes = useMemo(() => data === null ? [] : filterMenu(data.dishes, { query: debounced, categoryId, vegetarian, spicy, tags, sort, favouritesOnly, favouriteIds: favourites }, categoryNames, heartCounts), [data, debounced, categoryId, vegetarian, spicy, tags, sort, favouritesOnly, favourites, categoryNames, heartCounts]);
  const mostLoved = data?.dishes.filter((dish) => data.mostLovedIds.includes(dish.id)).sort((left, right) => right.heartCount - left.heartCount || left.sort - right.sort) ?? [];

  const toggleHeart = async (dishId: string) => {
    if (pendingHearts.current.has(dishId)) return;
    if (offline) { setHeartError(t("pageLoadError")); return; }
    pendingHearts.current.add(dishId);
    heartChanges.current++;
    setHeartError("");
    const wasHearted = favourites.has(dishId);
    const delta = wasHearted ? -1 : 1;
    const updateFavourite = (hearted: boolean) => setFavourites((current) => { const next = new Set(current); if (hearted) next.add(dishId); else next.delete(dishId); return next; });
    const updateCount = (count: (previous: number) => number) => {
      setData((current) => current === null ? current : ({ ...current, dishes: current.dishes.map((dish) => dish.id === dishId ? { ...dish, heartCount: count(dish.heartCount) } : dish) }));
      setSelected((current) => current?.id === dishId ? { ...current, heartCount: count(current.heartCount) } : current);
    };
    updateFavourite(!wasHearted);
    updateCount((count) => Math.max(0, count + delta));
    try {
      const result = await heartApi<{ data: { hearted: boolean; count: number } }>(`/api/public/dishes/${encodeURIComponent(dishId)}/heart`, {});
      updateFavourite(result.data.hearted);
      updateCount(() => result.data.count);
    } catch (exception) {
      updateFavourite(wasHearted);
      updateCount((count) => Math.max(0, count - delta));
      if (exception instanceof ApiError) setHeartError(t(exception.code === "rate_limited" ? "rateLimited" : exception.code === "pack_required" ? "pageFeaturePremium" : "pageLoadError"));
      else setHeartError(t("pageLoadError"));
    } finally { pendingHearts.current.delete(dishId); }
  };

  const resetFilters = () => { setQuery(""); setDebounced(""); setCategoryId(null); setVegetarian(false); setSpicy(false); setTags([]); setSort("default"); setFavouritesOnly(false); };
  const dishCard = (dish: Dish, badge?: string) => {
    const name = language === "ur" && dish.nameRu ? dish.nameRu : dish.nameEn;
    const description = language === "ur" && dish.descriptionRu ? dish.descriptionRu : dish.descriptionEn;
    return h("article", { class: `dish-card ${dish.available ? "" : "dish-unavailable"}`, key: dish.id },
      h("button", { class: "dish-card-main", type: "button", onClick: () => setSelected(dish) },
        dish.photoUrl480 ? h("img", { src: dish.photoUrl480, width: 480, height: 640, loading: "lazy", decoding: "async", alt: "" }) : h("div", { class: "dish-no-photo", "aria-hidden": "true" }, h(UiIcon, { name: "utensils", size: 32 })),
        h("span", { class: "dish-gradient", "aria-hidden": "true" }),
        dish.bestSeller && h("span", { class: "dish-badge" }, t("bestSeller")),
        badge && h("span", { class: "dish-badge loved-badge" }, h(UiIcon, { name: "heart", size: 14 }), ` ${badge}`),
        !dish.available && h("span", { class: "sold-out-pill" }, t("soldOut")),
        h("span", { class: "dish-card-copy" }, h("strong", null, name), h("small", null, description), h("b", null, `Rs ${dish.priceRs}`)),
      ),
      h("button", { class: `heart-chip ${favourites.has(dish.id) ? "hearted" : ""}`, type: "button", onClick: () => void toggleHeart(dish.id), "aria-pressed": favourites.has(dish.id), "aria-label": `${dish.heartCount} · ${t(favourites.has(dish.id) ? "unheartDish" : "heartDish")} · ${name}` }, h("span", { class: "heart-icon", "aria-hidden": "true" }, h(UiIcon, { name: "heart", size: 20 })), ` ${dish.heartCount}`),
    );
  };

  if (error) return h("div", { class: "premium-state" }, h("p", null, t("pageLoadError")), h("button", { class: "diner-button", onClick: () => void load() }, t("retry")));
  if (data === null) return h("div", { class: "premium-state" }, t("loading"));
  return h("div", { class: "menu-view" },
    heartError && h("p", { role: "alert" }, heartError),
    h("h2", { class: "menu-sticky-title" }, t("foodCategories")),
    h("nav", { class: "category-pills", "aria-label": t("foodCategories") },
      h("button", { class: categoryId === null ? "selected" : "", "aria-pressed": categoryId === null, onClick: () => setCategoryId(null) }, t("all")),
      ...data.categories.map((category) => h("button", { key: category.id, class: categoryId === category.id ? "selected" : "", "aria-pressed": categoryId === category.id, onClick: () => setCategoryId(category.id) }, categoryNames.get(category.id))),
    ),
    h("div", { class: "menu-search-row" }, h("input", { type: "search", value: query, onInput: (event: Event) => setQuery((event.currentTarget as HTMLInputElement).value), placeholder: t("searchMenu"), "aria-label": t("searchMenu") }), h("button", { class: "filter-button", onClick: () => setFiltersOpen(true) }, [h(UiIcon, { name: "list-filter", size: 20 }), t("filterMenu")])),
    mostLoved.length > 0 && categoryId === null && !debounced && h("section", { class: "most-loved-section" }, h("h2", null, t("mostLoved")), h("div", { class: "dish-grid" }, ...mostLoved.map((dish) => dishCard(dish, t("mostLovedBadge"))))),
    data.categories.filter((category) => categoryId === null || category.id === categoryId).map((category) => {
      const dishes = visibleDishes.filter((dish) => dish.categoryId === category.id);
      if (dishes.length === 0) return null;
      return h("section", { class: "menu-category", key: category.id }, categoryId === null && h("h2", null, categoryNames.get(category.id)), h("div", { class: "dish-grid" }, ...dishes.map((dish) => dishCard(dish))));
    }),
    visibleDishes.length === 0 && h("div", { class: "premium-state" }, h("p", null, t("noDishesFound")), h("button", { class: "diner-button secondary", onClick: resetFilters }, t("resetFilters"))),
    filtersOpen && h("div", { class: "sheet-backdrop", onClick: () => setFiltersOpen(false) }, h("section", { class: "filter-sheet", role: "dialog", "aria-modal": "true", "aria-label": t("filterMenu"), onClick: (event: Event) => event.stopPropagation() },
      h("h2", null, t("filterMenu")),
      toggle(t("vegetarian"), vegetarian, setVegetarian), toggle(t("spicy"), spicy, setSpicy), toggle(t("favouritesOnly"), favouritesOnly, setFavouritesOnly),
      h("div", { class: "tag-options" }, ...["sweet", "light", "filling", "chicken", "beef", "seafood", "drink", "dessert"].map((tag) => h("button", { class: tags.includes(tag) ? "selected" : "", onClick: () => setTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]) }, t(tag)))),
      h("label", { class: "sort-row" }, t("sortMostLoved"), h("select", { value: sort, onChange: (event: Event) => setSort((event.currentTarget as HTMLSelectElement).value as MenuSort) }, h("option", { value: "default" }, t("sortDefault")), h("option", { value: "price_low" }, t("priceLowHigh")), h("option", { value: "price_high" }, t("priceHighLow")), h("option", { value: "most_loved" }, t("sortMostLoved")))),
      h("div", { class: "filter-actions" }, h("button", { class: "diner-button secondary", onClick: resetFilters }, t("resetFilters")), h("button", { class: "diner-button", onClick: () => setFiltersOpen(false) }, t("showResults", { count: String(visibleDishes.length) }))),
    )),
    selected !== null && h("div", { class: "sheet-backdrop dish-backdrop", onClick: () => setSelected(null) }, h("section", { class: "dish-detail-sheet", role: "dialog", "aria-modal": "true", "aria-label": language === "ur" && selected.nameRu ? selected.nameRu : selected.nameEn, onClick: (event: Event) => event.stopPropagation() },
      h("button", { class: "sheet-close", onClick: () => setSelected(null), "aria-label": t("close") }, h(UiIcon, { name: "close", size: 22 })),
      selected.photoUrl960 && h("img", { class: "dish-detail-photo", src: selected.photoUrl960, width: 960, height: 1280, decoding: "async", alt: "" }),
      h("h2", null, language === "ur" && selected.nameRu ? selected.nameRu : selected.nameEn), h("strong", { class: "dish-detail-price" }, `Rs ${selected.priceRs}`),
      h("div", { class: "tag-options" }, ...selected.tags.map((tag) => h("span", { class: "tag-pill" }, t(tag)))),
      h("p", null, language === "ur" && selected.descriptionRu ? selected.descriptionRu : selected.descriptionEn),
      selected.relatedDishIds?.length > 0 && h("section", { class: "dish-related" },
        h("h3", null, t("relatedProducts")),
        ...(selected.relatedDishIds ?? []).flatMap((id) => {
          const related = data?.dishes.find((dish) => dish.id === id && dish.available && dish.id !== selected.id);
          return related ? [h("button", { key: id, class: "diner-button secondary full-width", onClick: () => { setSelected(related); } },
            `${language === "ur" && related.nameRu ? related.nameRu : related.nameEn} · Rs ${related.priceRs}`)] : [];
        })),
      h("button", { class: `diner-button heart-large ${favourites.has(selected.id) ? "hearted" : ""}`, onClick: () => void toggleHeart(selected.id), "aria-pressed": favourites.has(selected.id), "aria-label": t(favourites.has(selected.id) ? "unheartDish" : "heartDish") }, h("span", { class: "heart-icon", "aria-hidden": "true" }, h(UiIcon, { name: "heart", size: 20 })), ` ${selected.heartCount} · ${t(favourites.has(selected.id) ? "unheartDish" : "heartDish")}`),
      !selected.available && h("p", { class: "sold-out-pill" }, t("soldOut")),
      heartError && h("p", { role: "alert" }, heartError),
      h("button", { class: "diner-button secondary full-width", onClick: () => setSelected(null) }, t("close")),
    )),
  );
}

function TasteView({ slug, language, t, offline, onQuizDone }: { slug: string; language: Language; t: Translate; offline: boolean; onQuizDone: () => void }) {
  const [menu, setMenu] = useState<MenuData | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<TasteAnswers>({});
  const [surprise, setSurprise] = useState<Dish | null>(null);
  useEffect(() => { void api<{ data: MenuData }>(`/api/public/restaurants/${encodeURIComponent(slug)}/menu`).then((result) => setMenu(result.data)).catch(() => setMenu({ categories: [], dishes: [], mostLovedIds: [] })); }, [slug]);
  const available = menu?.dishes ?? [];
  const options = useMemo(() => tasteOptions(available), [available]);
  const questions: TasteQuestion[] = ["mood", "spice", "diet", "budget"].filter((question) => options[question as TasteQuestion].length > 0) as TasteQuestion[];
  const currentQuestion = questions[step];
  const label: Record<TasteQuestion, string> = { mood: t("quizMood"), spice: t("quizSpice"), diet: t("quizDiet"), budget: t("quizBudget") };
  const choiceLabel = (value: string) => t(value === "non_vegetarian" ? "nonVegetarian" : value);
  const result = recommend(available, answers, new Map(available.map((dish) => [dish.id, dish.heartCount])));
  const done = () => { onQuizDone(); };
  if (menu === null) return h("div", { class: "premium-state" }, t("loading"));
  if (surprise) return h("div", { class: "taste-results" }, h("h2", null, t("surpriseMe")), h(DishResult, { dish: surprise, language, offline }), h("button", { class: "diner-button secondary", onClick: () => setSurprise(null) }, t("tryAgain")));
  if (step >= questions.length) return h("div", { class: "taste-results" }, h("h2", null, t("tasteResults")), result.relaxed.length > 0 && h("p", { class: "muted-note" }, `${t("closestMatches")}: ${result.relaxed.map((item) => label[item]).join(", ")}`),
    ...result.items.map(({ dish }) => h(DishResult, { key: dish.id, dish: available.find((item) => item.id === dish.id) ?? { ...dish, photoUrl480: null, photoUrl960: null, heartCount: 0, relatedDishIds: [] }, language, offline })),
    result.items.length === 0 && h("p", null, t("noDishesFound")),
    h("div", { class: "taste-actions" }, h("button", { class: "diner-button secondary", onClick: () => { setAnswers({}); setStep(0); done(); } }, t("tryAgain")), h("button", { class: "diner-button", onClick: () => { setSurprise(surpriseMe(available, answers) as Dish | null); done(); } }, t("surpriseMe"))),
  );
  if (!currentQuestion) return h("div", { class: "premium-state" }, t("noDishesFound"));
  return h("div", { class: "taste-question" }, h("div", { class: "progress-dots" }, ...questions.map((_, index) => h("i", { class: index <= step ? "active" : "" }))),
    h("h2", null, label[currentQuestion]),
    h("div", { class: "taste-options" }, ...options[currentQuestion].map((value) => h("button", { class: "taste-option", onClick: () => { setAnswers((current) => ({ ...current, [currentQuestion]: value })); setTimeout(() => { setStep((current) => current + 1); if (step + 1 >= questions.length) done(); }, 250); } }, choiceLabel(value)))),
    step > 0 && h("button", { class: "text-button", onClick: () => setStep((current) => Math.max(0, current - 1)) }, h(UiIcon, { name: "chevron-left", size: 16 }), " ", t("back")),
  );
}

function DishResult({ dish, language }: { dish: Dish; language: Language; offline: boolean }) {
  return h("article", { class: "taste-result-card" }, dish.photoUrl480 && h("img", { src: dish.photoUrl480, width: 480, height: 640, loading: "lazy", decoding: "async", alt: "" }), h("div", null, h("strong", null, language === "ur" && dish.nameRu ? dish.nameRu : dish.nameEn), h("p", null, language === "ur" && dish.descriptionRu ? dish.descriptionRu : dish.descriptionEn), h("b", null, `Rs ${dish.priceRs}`)));
}

function ListView({ slug, language, t, kind }: { slug: string; language: Language; t: Translate; offline: boolean; kind: "deals" | "reviews" }) {
  const [items, setItems] = useState<Array<Record<string, unknown>> | null>(null);
  const path = kind === "reviews" ? "testimonials" : "deals";
  useEffect(() => { void api<{ data: { items: Array<Record<string, unknown>> } }>(`/api/public/restaurants/${encodeURIComponent(slug)}/${path}`).then((result) => setItems(result.data.items)).catch(() => setItems([])); }, [slug, path]);
  if (items === null) return h("div", { class: "premium-state" }, t("loading"));
  if (items.length === 0) return h("div", { class: "premium-state" }, t(kind === "deals" ? "noLiveDeals" : "testimonialsEmpty"));
  return h("div", { class: "premium-list" }, ...items.map((raw, index) => {
    if (kind === "deals") {
      const item = raw as { id: string; title: string; text: string; photoUrl: string | null; endsOn: string; endsToday: boolean };
      const date = new Date(`${item.endsOn}T12:00:00+05:00`).toLocaleDateString(language === "ur" ? "en-PK" : "en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" });
      return h("article", { class: "deal-card", key: item.id }, item.photoUrl && h("img", { src: item.photoUrl, width: 480, height: 270, loading: "lazy", decoding: "async", alt: "" }), h("h2", null, item.title), h("p", null, item.text), h("span", { class: "deal-end-chip" }, item.endsToday ? t("dealEndsToday") : t("dealEnds", { date })));
    }
    const item = raw as { authorName: string; text: string; rating: number | null };
    return h("article", { class: "testimonial-card", key: `${item.authorName}-${index}` }, item.rating !== null && h("div", { class: "stars", "aria-label": `${item.rating} ${t("rating")}` }, ...Array.from({ length: item.rating }, (_, index) => h(UiIcon, { name: "star", size: 16, key: index }))), h("p", null, `“${item.text}”`), h("small", null, item.authorName));
  }));
}

function SplitView({ t }: { t: Translate }) {
  const [total, setTotal] = useState(""); const [tip, setTip] = useState(10); const [customTip, setCustomTip] = useState(10); const [people, setPeople] = useState(2); const [copied, setCopied] = useState(false);
  const parsedTotal = Number(total);
  const result = calculateSplit(Number.isFinite(parsedTotal) && parsedTotal >= 0 ? parsedTotal : 0, tip === -1 ? customTip : tip, people);
  return h("div", { class: "split-form" }, h("label", null, t("billTotal"), h("input", { type: "number", min: "0", inputMode: "decimal", value: total, onInput: (event: Event) => setTotal((event.currentTarget as HTMLInputElement).value) })),
    h("span", null, t("tip")), h("div", { class: "tip-chips" }, ...[0, 5, 10, 15, -1].map((value) => h("button", { class: tip === value ? "selected" : "", onClick: () => setTip(value) }, value === -1 ? t("customTip") : `${value}%`))),
    tip === -1 && h("input", { type: "number", min: "0", max: "100", value: customTip, onInput: (event: Event) => setCustomTip(Math.max(0, Number((event.currentTarget as HTMLInputElement).value) || 0)), "aria-label": t("customTip") }),
    h("div", { class: "people-stepper" }, h("span", null, t("people")), h("button", { onClick: () => setPeople((value) => Math.max(1, value - 1)), "aria-label": t("decreasePeople") }, h(UiIcon, { name: "minus", size: 16 })), h("strong", null, people), h("button", { onClick: () => setPeople((value) => Math.min(20, value + 1)), "aria-label": t("increasePeople") }, h(UiIcon, { name: "plus", size: 16 }))),
    h("section", { class: "split-result" }, h("strong", null, t("eachPersonPays", { amount: result.each.toString() })), h("p", null, t("totalWithTip", { amount: result.totalWithTip.toString() })), h("button", { class: "diner-button", onClick: () => void copyText(String(result.each)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }) }, copied ? t("copied") : t("copy"))),
  );
}

function PaymentView({ slug, t, offline }: { slug: string; t: Translate; offline: boolean }) {
  const [data, setData] = useState<{ bankName: string | null; accountTitle: string | null; accountNumber: string | null; iban: string | null; easypaisaNumber: string | null; jazzcashNumber: string | null; qrUrl: string | null } | null>(null);
  const [copied, setCopied] = useState("");
  useEffect(() => { void api<{ data: typeof data }>(`/api/public/restaurants/${encodeURIComponent(slug)}/payment-details`).then((result) => setData(result.data)).catch(() => setData(null)); }, [slug]);
  if (data === null) return h("div", { class: "premium-state" }, t("loading"));
  const copy = (label: string, value: string | null) => value && void copyText(value).then(() => { setCopied(label); setTimeout(() => setCopied(""), 1500); });
  const field = (label: string, value: string | null) => value && h("div", { class: "payment-row", key: label }, h("span", null, h("small", null, label), h("strong", null, value)), h("button", { class: "diner-button secondary", onClick: () => copy(label, value) }, copied === label ? t("copied") : t("copy")));
  return h("div", { class: "payment-view" },
    h("section", { class: "payment-section" }, h("h2", null, t("bankTransfer")), field(t("bankName"), data.bankName), field(t("accountTitle"), data.accountTitle), field(t("accountNumber"), data.accountNumber), field(t("iban"), data.iban)),
    data.easypaisaNumber && h("section", { class: "payment-section" }, h("h2", null, t("walletEasypaisa")), field(t("easypaisaNumber"), data.easypaisaNumber)),
    data.jazzcashNumber && h("section", { class: "payment-section" }, h("h2", null, t("walletJazzcash")), field(t("jazzcashNumber"), data.jazzcashNumber)),
    data.qrUrl && (offline ? h("div", { class: "offline-photo-mark", "aria-label": t("paymentQr") }, h(UiIcon, { name: "credit-card", size: 32 })) : h("img", { class: "payment-qr", src: data.qrUrl, alt: t("paymentQr"), onClick: (event: Event) => (event.currentTarget as HTMLImageElement).classList.toggle("enlarged") })),
    h("p", { class: "muted-note" }, t("checkAccountBeforePaying")),
  );
}

async function heartApi<T>(url: string, body: object): Promise<T> {
  const token = await ensureDeviceToken();
  return api<T>(url, { method: "POST", body: JSON.stringify(body), headers: { Authorization: `Bearer ${token}` } });
}

function toggle(label: string, checked: boolean, set: (next: boolean) => void) {
  return h("label", { class: "filter-toggle" }, h("span", null, label), h("input", { type: "checkbox", checked, onChange: (event: Event) => set((event.currentTarget as HTMLInputElement).checked) }));
}

async function api<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init.headers } });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code = typeof result === "object" && result !== null && "error" in result && typeof result.error === "object" && result.error !== null && "code" in result.error && typeof result.error.code === "string" ? result.error.code : "request_failed";
    throw new ApiError(code);
  }
  return result as T;
}

class ApiError extends Error { constructor(readonly code: string) { super(code); } }
function readStringArray(key: string): string[] { try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []; } catch { return []; } }
async function copyText(value: string) { try { await navigator.clipboard.writeText(value); } catch { const area = document.createElement("textarea"); area.value = value; area.style.position = "fixed"; area.style.opacity = "0"; document.body.appendChild(area); area.select(); document.execCommand("copy"); area.remove(); } }
