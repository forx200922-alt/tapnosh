export type MenuDish = {
  id: string;
  categoryId: string;
  nameEn: string;
  nameRu: string;
  descriptionEn: string;
  descriptionRu: string;
  priceRs: number;
  tags: readonly string[];
  bestSeller: boolean;
  available: boolean;
  sort: number;
};

export type MenuSort = "default" | "price_low" | "price_high" | "most_loved";

export type MenuFilter = {
  query?: string;
  categoryId?: string | null;
  tags?: readonly string[];
  vegetarian?: boolean;
  spicy?: boolean;
  favouritesOnly?: boolean;
  favouriteIds?: ReadonlySet<string>;
  sort?: MenuSort;
};

export function normalise(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/gu, "").replace(/\s+/gu, " ").trim();
}

export function filterMenu<T extends MenuDish>(
  dishes: readonly T[],
  filter: MenuFilter,
  categoryNames: ReadonlyMap<string, string> = new Map(),
  heartCounts: ReadonlyMap<string, number> = new Map(),
): T[] {
  const words = normalise(filter.query ?? "").split(" ").filter(Boolean);
  const tags = filter.tags ?? [];
  const filtered = dishes.filter((dish) => {
    if (filter.categoryId && dish.categoryId !== filter.categoryId) return false;
    if (filter.vegetarian && !dish.tags.includes("vegetarian")) return false;
    if (filter.spicy && !dish.tags.includes("spicy")) return false;
    if (!tags.every((tag) => dish.tags.includes(tag))) return false;
    if (filter.favouritesOnly && !filter.favouriteIds?.has(dish.id)) return false;
    if (words.length === 0) return true;
    const searchable = normalise([
      dish.nameEn,
      dish.nameRu,
      dish.descriptionEn,
      dish.descriptionRu,
      categoryNames.get(dish.categoryId) ?? "",
      ...dish.tags,
    ].join(" "));
    const wordStarts = new Set(searchable.match(/[^\s]+/gu)?.map((word) => word.replace(/^[^\p{L}\p{N}]+/u, "")) ?? []);
    return words.every((word) => [...wordStarts].some((candidate) => candidate.startsWith(word)));
  });

  return filtered.sort((left, right) => {
    switch (filter.sort ?? "default") {
      case "price_low": return left.priceRs - right.priceRs || left.sort - right.sort;
      case "price_high": return right.priceRs - left.priceRs || left.sort - right.sort;
      case "most_loved": return (heartCounts.get(right.id) ?? 0) - (heartCounts.get(left.id) ?? 0) || left.sort - right.sort;
      case "default": return left.sort - right.sort;
    }
  });
}

export function mostLovedDishIds(
  dishes: readonly Pick<MenuDish, "id" | "sort">[],
  heartCounts: ReadonlyMap<string, number>,
  minimumHearts = 5,
  resultLimit = 3,
): string[] {
  return [...dishes]
    .filter(({ id }) => (heartCounts.get(id) ?? 0) >= minimumHearts)
    .sort((left, right) => (heartCounts.get(right.id) ?? 0) - (heartCounts.get(left.id) ?? 0) || left.sort - right.sort)
    .slice(0, resultLimit)
    .map(({ id }) => id);
}
