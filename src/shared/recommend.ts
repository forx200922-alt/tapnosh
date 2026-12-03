import type { MenuDish } from "./menu";

export type TasteMood = "light" | "filling" | "sweet" | "drink";
export type TasteSpice = "mild" | "medium" | "spicy" | "any";
export type TasteDiet = "vegetarian" | "non_vegetarian" | "any";
export type TasteBudget = "low" | "medium" | "high" | "any";
export type TasteAnswers = {
  mood?: TasteMood;
  spice?: TasteSpice;
  diet?: TasteDiet;
  budget?: TasteBudget;
};
export type TasteQuestion = keyof TasteAnswers;
export type Recommendation = { dish: MenuDish; score: number };
export type Recommendations = { items: Recommendation[]; relaxed: TasteQuestion[] };

const NON_VEGETARIAN_TAGS = ["chicken", "beef", "seafood"] as const;

export function tasteOptions(dishes: readonly MenuDish[]): Record<TasteQuestion, string[]> {
  const available = dishes.filter((dish) => dish.available);
  const hasTag = (tag: string) => available.some((dish) => dish.tags.includes(tag));
  const prices = priceBands(available.map((dish) => dish.priceRs));
  return {
    mood: [
      ...(hasTag("light") ? ["light"] : []),
      ...(hasTag("filling") ? ["filling"] : []),
      ...(hasTag("sweet") || hasTag("dessert") ? ["sweet"] : []),
      ...(hasTag("drink") ? ["drink"] : []),
    ],
    spice: [
      ...(available.some((dish) => !dish.tags.includes("spicy")) ? ["mild"] : []),
      ...(available.length > 0 ? ["medium"] : []),
      ...(hasTag("spicy") ? ["spicy"] : []),
      ...(available.length > 0 ? ["any"] : []),
    ],
    diet: [
      ...(hasTag("vegetarian") ? ["vegetarian"] : []),
      ...(available.some((dish) => NON_VEGETARIAN_TAGS.some((tag) => dish.tags.includes(tag))) ? ["non_vegetarian"] : []),
      ...(available.length > 0 ? ["any"] : []),
    ],
    budget: [
      ...(available.some((dish) => inBudget(dish.priceRs, "low", prices)) ? ["low"] : []),
      ...(available.some((dish) => inBudget(dish.priceRs, "medium", prices)) ? ["medium"] : []),
      ...(available.some((dish) => inBudget(dish.priceRs, "high", prices)) ? ["high"] : []),
      ...(available.length > 0 ? ["any"] : []),
    ],
  };
}

export function recommend(
  dishes: readonly MenuDish[],
  answers: TasteAnswers,
  heartCounts: ReadonlyMap<string, number>,
): Recommendations {
  const available = dishes.filter((dish) => dish.available);
  const bands = priceBands(available.map((dish) => dish.priceRs));
  const relaxOrder: TasteQuestion[] = ["budget", "spice", "mood"];
  const relaxed: TasteQuestion[] = [];
  const passes = (dish: MenuDish, ignored: ReadonlySet<TasteQuestion>) => {
    if (answers.diet === "vegetarian" && !dish.tags.includes("vegetarian")) return false;
    if (answers.diet === "non_vegetarian" && !NON_VEGETARIAN_TAGS.some((tag) => dish.tags.includes(tag))) return false;
    if (!ignored.has("spice") && answers.spice === "mild" && dish.tags.includes("spicy")) return false;
    if (!ignored.has("spice") && answers.spice === "spicy" && !dish.tags.includes("spicy")) return false;
    if (!ignored.has("mood") && answers.mood !== undefined && !matchesMood(dish, answers.mood)) return false;
    if (!ignored.has("budget") && answers.budget !== undefined && answers.budget !== "any" && !inBudget(dish.priceRs, answers.budget, bands)) return false;
    return true;
  };

  let ignored = new Set<TasteQuestion>();
  let candidates = available.filter((dish) => passes(dish, ignored));
  for (const question of relaxOrder) {
    if (candidates.length >= 3) break;
    const answer = answers[question];
    if (answer === undefined || answer === "any") continue;
    if (question === "spice" && answer === "medium") continue;
    ignored = new Set([...ignored, question]);
    relaxed.push(question);
    candidates = available.filter((dish) => passes(dish, ignored));
  }

  const highestHeartCount = Math.max(0, ...available.map(({ id }) => heartCounts.get(id) ?? 0));
  const items = candidates.map((dish) => {
    const spiceScore = ignored.has("spice") ? 0
      : answers.spice === "medium" ? 2
        : answers.spice === "mild" && !dish.tags.includes("spicy") ? 2
          : answers.spice === "spicy" && dish.tags.includes("spicy") ? 2 : 0;
    return {
      dish,
      score: (ignored.has("mood") || !answers.mood || !matchesMood(dish, answers.mood) ? 0 : 3)
        + spiceScore
        + (answers.diet === undefined || answers.diet === "any" ? 0 : 2)
        + (ignored.has("budget") || !answers.budget || answers.budget === "any" || !inBudget(dish.priceRs, answers.budget, bands) ? 0 : 1)
        + (dish.bestSeller ? 0.5 : 0)
        + (highestHeartCount === 0 ? 0 : ((heartCounts.get(dish.id) ?? 0) / highestHeartCount) * 0.5),
    };
  });
  items.sort((left, right) => right.score - left.score || left.dish.sort - right.dish.sort);
  return { items: items.slice(0, 3), relaxed };
}

export function surpriseMe(dishes: readonly MenuDish[], answers: TasteAnswers): MenuDish | null {
  const eligible = dishes.filter((dish) => dish.available
    && (answers.diet !== "vegetarian" || dish.tags.includes("vegetarian"))
    && (answers.diet !== "non_vegetarian" || NON_VEGETARIAN_TAGS.some((tag) => dish.tags.includes(tag)))
    && (answers.spice !== "mild" || !dish.tags.includes("spicy"))
    && (answers.spice !== "spicy" || dish.tags.includes("spicy"))
    && (answers.mood === undefined || matchesMood(dish, answers.mood)));
  if (eligible.length === 0) return null;
  const random = new Uint32Array(1);
  crypto.getRandomValues(random);
  return eligible[random[0]! % eligible.length] ?? null;
}

function matchesMood(dish: MenuDish, mood: TasteMood): boolean {
  if (dish.tags.includes("drink") && mood !== "drink") return false;
  if (dish.tags.includes("dessert") && mood !== "sweet") return false;
  switch (mood) {
    case "light": return dish.tags.includes("light");
    case "filling": return dish.tags.includes("filling");
    case "sweet": return dish.tags.includes("sweet") || dish.tags.includes("dessert");
    case "drink": return dish.tags.includes("drink");
  }
}

function priceBands(prices: readonly number[]): { low: number; high: number } {
  if (prices.length === 0) return { low: 0, high: 0 };
  const sorted = [...prices].sort((left, right) => left - right);
  const nearestRank = (percentile: number) => sorted[Math.max(0, Math.ceil(percentile * sorted.length) - 1)] ?? 0;
  return { low: nearestRank(0.33), high: nearestRank(0.67) };
}

function inBudget(price: number, budget: TasteBudget, bands: { low: number; high: number }): boolean {
  switch (budget) {
    case "low": return price <= bands.low;
    case "medium": return price > bands.low && price < bands.high;
    case "high": return price >= bands.high;
    case "any": return true;
  }
}
