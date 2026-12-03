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

export const ADULT_GAME_KEYS = ["snake", "sky-shooter", "block-drop", "truth-dare"] as const;
export const KIDS_GAME_KEYS = ["colouring", "memory-match", "sliding-puzzle", "doodle-pad"] as const;
export type AdultGameKey = (typeof ADULT_GAME_KEYS)[number];
export type KidsGameKey = (typeof KIDS_GAME_KEYS)[number];
export type GameKey = AdultGameKey | KidsGameKey;
export const DEFAULT_PREMIUM_GAMES: readonly AdultGameKey[] = ["snake", "truth-dare"];
export const GAME_CONSTANTS = {
  snakeGrid: 20, snakeStartLength: 3, snakeMovesPerSecond: 8, snakeSpeedEveryFood: 5, snakeMaxMovesPerSecond: 16, snakeFoodPoints: 10,
  shooterFireMs: 300, shooterFrameCap: 60, shooterLives: 3, shooterEnemiesBase: 5, shooterEnemiesPerWave: 2, shooterEnemyPoints: 10,
  blockColumns: 10, blockRows: 20, blockLinesPerLevel: 10, blockInitialDropMs: 700, blockSpeedStepMs: 55, blockMinDropMs: 90,
  blockLinePoints: [0, 100, 300, 500, 800], memoryPairs: 6, memoryMismatchMs: 800, puzzleGrid: 3, puzzleShuffleSteps: 120, puzzlePeekMs: 2000,
} as const;
