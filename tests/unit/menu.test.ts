import { describe, expect, it } from "vitest";
import { filterMenu, mostLovedDishIds, normalise, type MenuDish } from "../../src/shared/menu";

const dishes: MenuDish[] = [
  { id: "1", categoryId: "mains", nameEn: "Spicy Chicken Bowl", nameRu: "Masalaydar Chicken", descriptionEn: "Rice and herbs", descriptionRu: "", priceRs: 500, tags: ["chicken", "spicy"], bestSeller: true, available: true, sort: 1 },
  { id: "2", categoryId: "mains", nameEn: "Green Garden Bowl", nameRu: "Sabzi Bowl", descriptionEn: "Light vegetarian bowl", descriptionRu: "", priceRs: 350, tags: ["vegetarian", "light"], bestSeller: false, available: true, sort: 2 },
  { id: "3", categoryId: "desserts", nameEn: "Sweet Rice Pudding", nameRu: "", descriptionEn: "Creamy dessert", descriptionRu: "", priceRs: 250, tags: ["sweet", "dessert"], bestSeller: false, available: false, sort: 3 },
];

describe("menu helpers", () => {
  it("normalises accents, case, and repeated spaces", () => {
    expect(normalise("  CRÈME   Brûlée ")).toBe("creme brulee");
  });

  it("requires each search word to begin a searchable word", () => {
    expect(filterMenu(dishes, { query: "chi bowl" }).map(({ id }) => id)).toEqual(["1"]);
    expect(filterMenu(dishes, { query: "cken" })).toEqual([]);
  });

  it("searches descriptions, category names, and tags", () => {
    expect(filterMenu(dishes, { query: "light garden" }, new Map([["mains", "Garden meals"]])).map(({ id }) => id)).toEqual(["2"]);
    expect(filterMenu(dishes, { query: "spic" }).map(({ id }) => id)).toEqual(["1"]);
  });

  it("combines tags with AND and applies vegetarian, spicy, category, and favourites filters", () => {
    expect(filterMenu(dishes, { tags: ["chicken", "spicy"] }).map(({ id }) => id)).toEqual(["1"]);
    expect(filterMenu(dishes, { vegetarian: true, spicy: true })).toEqual([]);
    expect(filterMenu(dishes, { categoryId: "mains", favouritesOnly: true, favouriteIds: new Set(["2"]) }).map(({ id }) => id)).toEqual(["2"]);
    expect(filterMenu(dishes, { favouritesOnly: true, favouriteIds: new Set(["3"]) }).map(({ id }) => id)).toEqual(["3"]);
  });

  it("sorts by price, Most loved, or the owner's order", () => {
    const hearts = new Map([["1", 7], ["2", 9]]);
    expect(filterMenu(dishes, { sort: "price_low" }).map(({ id }) => id)).toEqual(["3", "2", "1"]);
    expect(filterMenu(dishes, { sort: "price_high" }).map(({ id }) => id)).toEqual(["1", "2", "3"]);
    expect(filterMenu(dishes, { sort: "most_loved" }, new Map(), hearts).map(({ id }) => id)).toEqual(["2", "1", "3"]);
    expect(filterMenu(dishes, {}).map(({ id }) => id)).toEqual(["1", "2", "3"]);
  });

  it("selects the top three dishes that meet the configured heart threshold", () => {
    expect(mostLovedDishIds(dishes, new Map([["1", 5], ["2", 20], ["3", 4]]))).toEqual(["2", "1"]);
    expect(mostLovedDishIds(dishes, new Map([["1", 10], ["2", 10]]), 10, 1)).toEqual(["1"]);
  });
});
