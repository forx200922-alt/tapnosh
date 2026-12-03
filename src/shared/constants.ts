export const DISH_TAGS = [
  "vegetarian",
  "spicy",
  "sweet",
  "light",
  "filling",
  "chicken",
  "beef",
  "seafood",
  "drink",
  "dessert",
] as const;

export type DishTag = (typeof DISH_TAGS)[number];

export const CARD_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

// These are the only nicknames listed in the specification's examples.
export const TRIVIA_NICKNAMES = ["Spicy Falcon", "Lucky Biryani"] as const;

export const MOST_LOVED_MIN_HEARTS = 5;
export const MOST_LOVED_DISH_COUNT = 3;
export const HEARTS_PER_MINUTE_LIMIT = 30;
