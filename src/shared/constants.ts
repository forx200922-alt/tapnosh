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

export const TRIVIA_NICKNAMES = ["Spicy Falcon", "Lucky Biryani", "Sunny Samosa", "Curious Cheetah", "Mango Rocket", "Clever Koala", "Chilli Comet", "Happy Paratha"] as const;

export const MOST_LOVED_MIN_HEARTS = 5;
export const MOST_LOVED_DISH_COUNT = 3;
export const HEARTS_PER_MINUTE_LIMIT = 30;
export const PUBLIC_API_DEFAULT_PER_MINUTE_LIMIT = 120;
export const PUBLIC_API_RATE_WINDOW_MS = 60_000;
export const PUBLIC_API_RATE_RETENTION_MS = 24 * 60 * 60 * 1000;
export const EVENT_RETENTION_MONTHS = 12;
export const EXPIRED_VOUCHER_RETENTION_DAYS = 30;

export const SPIN_LIMIT_PER_DEVICE_DAY = 2;
export const SPIN_LOCATION_MAX_ACCURACY_METERS = 100;
export const SPIN_VOUCHER_LIFETIME_MS = 48 * 60 * 60 * 1000;
export const VOUCHER_DISPLAY_LIFETIME_MS = 10 * 60 * 1000;
export const VOUCHER_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const WHEEL_SLOT_COUNT = 8;
export const WHEEL_MAX_REAL_PRIZES = 4;
export const STREAK_MAX_GAP_DAYS = 7;
export const SPIN_LIMIT_ERROR_CODES = ["turnstile_failed", "unauthorized", "page_not_live", "server_features_disabled", "pack_required", "closed_now", "spin_limit_reached", "imprecise", "too_far"] as const;

export const ADULT_GAME_KEYS = ["snake", "sky-shooter", "block-drop", "truth-dare"] as const;
export const KIDS_GAME_KEYS = ["colouring", "memory-match", "sliding-puzzle", "doodle-pad"] as const;
export type AdultGameKey = (typeof ADULT_GAME_KEYS)[number];
export type KidsGameKey = (typeof KIDS_GAME_KEYS)[number];
export type GameKey = AdultGameKey | KidsGameKey;
export const DEFAULT_PREMIUM_GAMES: readonly AdultGameKey[] = ["snake", "truth-dare"];
export const TRIVIA_QUESTION_SECONDS = 20;
export const TRIVIA_REVEAL_SECONDS = 4;
export const TRIVIA_QUESTIONS_PER_GAME = 10;
export const TRIVIA_MAX_PLAYERS = 8;
export const TRIVIA_ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const TRIVIA_ROOM_RETENTION_MS = 24 * 60 * 60 * 1000;
export const TRIVIA_POLL_MS = 1500;
export const TRIVIA_START_DELAY_MS = 3000;
export const GAME_CONSTANTS = {
  snakeGrid: 20, snakeStartLength: 3, snakeMovesPerSecond: 8, snakeSpeedEveryFood: 5, snakeMaxMovesPerSecond: 16, snakeFoodPoints: 10,
  shooterFireMs: 300, shooterFrameCap: 60, shooterLives: 3, shooterEnemiesBase: 5, shooterEnemiesPerWave: 2, shooterEnemyPoints: 10,
  blockColumns: 10, blockRows: 20, blockLinesPerLevel: 10, blockInitialDropMs: 700, blockSpeedStepMs: 55, blockMinDropMs: 90,
  blockLinePoints: [0, 100, 300, 500, 800], memoryPairs: 6, memoryMismatchMs: 800, puzzleGrid: 3, puzzleShuffleSteps: 120, puzzlePeekMs: 2000,
} as const;
