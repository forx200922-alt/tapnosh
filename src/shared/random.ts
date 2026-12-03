export interface WeightedItem {
  readonly weight: number;
}

const RANDOM_RANGE = 1n << 53n;
const RANDOM_MASK = RANDOM_RANGE - 1n;

/** Selects an item in proportion to its positive integer weight. */
export function weightedPick<T extends WeightedItem>(items: readonly T[]): T {
  if (items.length === 0) {
    throw new RangeError("items must not be empty");
  }

  let totalWeight = 0;
  for (const item of items) {
    if (!Number.isSafeInteger(item.weight) || item.weight <= 0) {
      throw new RangeError("weights must be positive safe integers");
    }
    totalWeight += item.weight;
    if (!Number.isSafeInteger(totalWeight)) {
      throw new RangeError("total weight must be a safe integer");
    }
  }

  const total = BigInt(totalWeight);
  const acceptanceLimit = RANDOM_RANGE - (RANDOM_RANGE % total);
  let selected: bigint;

  do {
    const randomWords = crypto.getRandomValues(new Uint32Array(2));
    selected = (BigInt(randomWords[0]! & 0x001f_ffff) << 32n) | BigInt(randomWords[1]!);
  } while (selected > RANDOM_MASK || selected >= acceptanceLimit);

  let cursor = selected % total;
  for (const item of items) {
    cursor -= BigInt(item.weight);
    if (cursor < 0n) {
      return item;
    }
  }

  throw new Error("weighted selection fell outside the item range");
}
