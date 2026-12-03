import { describe, expect, it } from "vitest";
import { recommend, tasteOptions, type TasteAnswers } from "../../src/shared/recommend";
import type { MenuDish } from "../../src/shared/menu";

function dish(id: string, tags: string[], priceRs: number, overrides: Partial<MenuDish> = {}): MenuDish {
  return { id, categoryId: "food", nameEn: id, nameRu: "", descriptionEn: "", descriptionRu: "", priceRs, tags, bestSeller: false, available: true, sort: Number(id), ...overrides };
}

const sample: MenuDish[] = [
  dish("1", ["vegetarian", "light"], 100),
  dish("2", ["chicken", "spicy", "filling"], 200),
  dish("3", ["beef", "filling"], 300),
  dish("4", ["sweet", "dessert"], 400),
  dish("5", ["drink"], 500),
  dish("6", ["vegetarian", "spicy", "light"], 600),
];

const ids = (answers: TasteAnswers, values = sample) => recommend(values, answers, new Map()).items.map(({ dish: item }) => item.id);

describe("Find Your Taste recommendation", () => {
  it("uses available dishes only and hides options that cannot match", () => {
    const values = [dish("1", ["light"], 100), dish("2", ["vegetarian"], 200, { available: false })];
    expect(recommend(values, {}, new Map()).items.map(({ dish: item }) => item.id)).toEqual(["1"]);
    expect(tasteOptions(values)).toEqual({ mood: ["light"], spice: ["mild", "medium", "any"], diet: ["any"], budget: ["low", "high", "any"] });
  });

  it("applies each mood rule and keeps drinks and desserts in their matching moods", () => {
    const values = [
      dish("1", ["light"], 100), dish("2", ["light"], 200), dish("3", ["light"], 300),
      dish("4", ["filling"], 100), dish("5", ["filling"], 200), dish("6", ["filling"], 300),
      dish("7", ["sweet", "dessert"], 100), dish("8", ["sweet"], 200), dish("9", ["dessert"], 300),
      dish("10", ["drink"], 100), dish("11", ["drink"], 200), dish("12", ["drink"], 300),
    ];
    expect(ids({ mood: "light" }, values)).toEqual(["1", "2", "3"]);
    expect(ids({ mood: "filling" }, values)).toEqual(["4", "5", "6"]);
    expect(ids({ mood: "sweet" }, values)).toEqual(["7", "8", "9"]);
    expect(ids({ mood: "drink" }, values)).toEqual(["10", "11", "12"]);
  });

  it("keeps vegetarian and non-vegetarian as hard diet rules", () => {
    expect(ids({ diet: "vegetarian" })).toEqual(["1", "6"]);
    expect(ids({ diet: "non_vegetarian" })).toEqual(["2", "3"]);
    expect(ids({ diet: "any" })).toHaveLength(3);
    const incompatible = recommend(sample, { diet: "vegetarian", mood: "drink" }, new Map());
    expect(incompatible.relaxed).toContain("mood");
    expect(incompatible.relaxed).not.toContain("diet");
    expect(incompatible.items.every(({ dish: item }) => item.tags.includes("vegetarian"))).toBe(true);
  });

  it("applies mild and spicy filters while medium scores without filtering", () => {
    expect(ids({ spice: "mild" })).not.toContain("2");
    const spicySet = [dish("1", ["spicy"], 100), dish("2", ["spicy"], 200), dish("3", ["spicy"], 300), dish("4", [], 400)];
    const spicyResult = recommend(spicySet, { spice: "spicy" }, new Map());
    expect(spicyResult.items.map(({ dish: item }) => item.id)).toEqual(["1", "2", "3"]);
    expect(spicyResult.relaxed).toEqual([]);
    expect(ids({ spice: "medium" })).toHaveLength(3);
    expect(recommend(sample, { spice: "medium" }, new Map()).items.every(({ score }) => score === 2)).toBe(true);
    const shortMenu = [dish("1", [], 100), dish("2", [], 200)];
    expect(recommend(shortMenu, { spice: "medium" }, new Map())).toMatchObject({ relaxed: [], items: [{ score: 2 }, { score: 2 }] });
  });

  it("uses nearest-rank 33rd and 67th percentile budget bands", () => {
    const budgetDishes = Array.from({ length: 9 }, (_, index) => dish(String(index + 1), [], (index + 1) * 100));
    expect(ids({ budget: "low" }, budgetDishes)).toEqual(["1", "2", "3"]);
    expect(ids({ budget: "medium" }, budgetDishes)).toEqual(["4", "5", "6"]);
    expect(ids({ budget: "high" }, budgetDishes)).toEqual(["7", "8", "9"]);
    expect(tasteOptions(sample).budget).toEqual(["low", "medium", "high", "any"]);
  });

  it("scores mood, spice, diet, budget, best seller and relative hearts", () => {
    const values = [
      dish("1", ["vegetarian", "light"], 100, { bestSeller: true }),
      dish("2", ["vegetarian", "light"], 100),
      dish("3", ["vegetarian", "light"], 100),
    ];
    const result = recommend(values, { mood: "light", spice: "medium", diet: "vegetarian", budget: "low" }, new Map([["1", 2], ["2", 1]]));
    expect(result.items.map(({ dish: item }) => item.id)).toEqual(["1", "2", "3"]);
    expect(result.items[0]?.score).toBe(9);
    expect(result.items[1]?.score).toBe(8.25);
    expect(result.items[2]?.score).toBe(8);
  });

  it("relaxes budget first, then spice, then mood, and never relaxes diet", () => {
    const values = [dish("1", ["vegetarian", "spicy", "light"], 100), dish("2", ["vegetarian", "spicy", "filling"], 200), dish("3", ["vegetarian", "spicy", "sweet"], 300)];
    const budget = recommend(values, { budget: "high", diet: "vegetarian" }, new Map());
    expect(budget.relaxed).toEqual(["budget"]);
    expect(budget.items).toHaveLength(3);

    const spice = recommend(values, { budget: "high", spice: "mild", diet: "vegetarian" }, new Map());
    expect(spice.relaxed).toEqual(["budget", "spice"]);

    const mood = recommend(values, { budget: "high", spice: "mild", mood: "light", diet: "vegetarian" }, new Map());
    expect(mood.relaxed).toEqual(["budget", "spice", "mood"]);
    expect(mood.items.every(({ dish: item }) => item.tags.includes("vegetarian"))).toBe(true);
  });

  it("returns at most three dishes and keeps restaurant order for score ties", () => {
    const values = [dish("3", [], 1, { sort: 3 }), dish("1", [], 1, { sort: 1 }), dish("2", [], 1, { sort: 2 }), dish("4", [], 1, { sort: 4 })];
    expect(recommend(values, {}, new Map()).items.map(({ dish: item }) => item.id)).toEqual(["1", "2", "3"]);
  });
});
