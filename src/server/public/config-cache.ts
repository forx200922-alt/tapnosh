export function getEdgeCache(): Cache | null {
  const storage = globalThis.caches as (CacheStorage & { default?: Cache }) | undefined;
  return storage?.default ?? null;
}

export function publicConfigCacheKey(requestUrl: string): Request {
  const url = new URL(requestUrl);
  url.searchParams.sort();
  return new Request(url.toString(), { method: "GET" });
}

export async function invalidateRestaurantConfigCache(database: D1Database, baseUrl: string | undefined, restaurantId: string): Promise<void> {
  const cache = getEdgeCache();
  if (cache === null || baseUrl === undefined) return;
  try {
    const restaurant = await database.prepare("SELECT slug FROM restaurants WHERE id = ?").bind(restaurantId).first<{ slug: string }>();
    if (restaurant === null) return;
    const page = new URL(`/api/public/restaurants/${encodeURIComponent(restaurant.slug)}`, baseUrl);
    const urls = [new URL(page)];
    const cards = await database.prepare("SELECT code, table_number FROM cards WHERE restaurant_id = ? AND status = 'active'").bind(restaurantId).all<{ code: string; table_number: number }>();
    for (const card of cards.results ?? []) {
      const url = new URL(page);
      url.searchParams.set("t", String(card.table_number));
      url.searchParams.set("c", card.code);
      urls.push(url);
    }
    await Promise.all(urls.map((url) => cache.delete(publicConfigCacheKey(url.toString()))));
  } catch {
    // The short public cache TTL remains the fallback if a regional cache cannot be purged.
  }
}
