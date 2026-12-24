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
export const RESTAURANT_RESTORE_DAYS = 30;
export const SUPPORT_SCREENSHOT_MAX_BYTES = 2 * 1024 * 1024;
export const SUPPORT_SUBMISSION_RATE_LIMIT = 5;
export const SUPPORT_SUBMISSION_RATE_WINDOW_MS = 60 * 60 * 1000;
export const SUPPORT_UNREAD_REFRESH_MS = 30 * 1000;
export const FEEDBACK_DEVICE_RATE_WINDOW_MS = 10 * 60 * 1000;
export const PIC_MENU_IMAGE_LIMIT = 12;
export const CARTOON_ACTIVE_LIMIT = 15;
export const CARTOON_CHECK_TIMEOUT_MS = 8000;
export const CARTOON_CHECK_CONCURRENCY = 4;
export const PAGE_OFFLINE_PHOTO_LIMIT = PIC_MENU_IMAGE_LIMIT * 2 + 3;

export const IMAGE_LIMITS = { originalBytes: 10 * 1024 * 1024, compressedBytes: 3 * 1024 * 1024, multipartBytes: 7 * 1024 * 1024, quality: 0.8, logoWidth: 512, coverWidth: 1600, coverHeight: 600 } as const;
export const IMAGE_KIND_MAX_BYTES = { logo: 2 * 1024 * 1024, cover: 3 * 1024 * 1024, pic_menu: 3 * 1024 * 1024, dish: 1 * 1024 * 1024, deal: 3 * 1024 * 1024, payment_qr: 3 * 1024 * 1024 } as const;
export const PIC_MENU_MAX_IMAGE_HEIGHT = 8000;
export const PRICING_DEFAULTS = { base: { monthlyPerCard: 600, yearlyPerCard: 7200 }, packs: { basic: 300, premium: 800, advanced: 1000 }, everyFeature: null } as const;
export const ADDON_PRICE_DEFAULTS = { pic_menu: 50, menu: 150 } as const;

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
export const SPIN_REAL_PRIZE_WEIGHT_WARNING_PERCENT = 60;
export const STREAK_MAX_GAP_DAYS = 7;
export const SPIN_LIMIT_ERROR_CODES = ["turnstile_failed", "unauthorized", "page_not_live", "server_features_disabled", "pack_required", "closed_now", "spin_limit_reached", "imprecise", "too_far"] as const;

export const ADULT_GAME_KEYS = [
  "snake",
  "sky-shooter",
  "block-drop",
  "truth-dare",
  "tile-merge",
  "stack-3d",
  "maze-3d",
  "parity",
  "sudoku",
  "asteroids",
  "prism",
  "zop",
] as const;
export const KIDS_GAME_KEYS = ["colouring", "memory-match", "sliding-puzzle", "doodle-pad"] as const;
export const COLOURING_PALETTE = ["#D94A4A", "#E88535", "#F7C947", "#85B955", "#299F88", "#478FBF", "#6557B5", "#B46AAF", "#F39BA4", "#F5B86B", "#F8E58A", "#B5D883", "#7ACDBB", "#8BC4E9", "#A99DDF", "#D7A4D3", "#8B4545", "#996734", "#A28A3B", "#4F7541", "#326F6A", "#3E5A8F", "#574A77", "#70516A"] as const;
export const COLOURING_SPECIAL_FILLS = ["rainbow", "sparkle", "sunset", "ocean", "candy", "stripes", "dots", "stars", "hearts"] as const;
export const COLOURING_STICKER_MAX = 40;
export const COLOURING_BREAK_MS = 15 * 60_000;
export const COLOURING_EASY_HINT_MS = 20_000;
export const COLOURING_GALLERY_MAX = 40;
export const COLOURING_REWARD_VARIETY = { twoStars: 3, threeStars: 5 } as const;
export const BILLING_MAX_ADVANCE_MONTHS = 24;
export const BILLING_DEFAULT_TRIAL_DAYS = 7;
export type AdultGameKey = (typeof ADULT_GAME_KEYS)[number];
export type KidsGameKey = (typeof KIDS_GAME_KEYS)[number];
export type GameKey = AdultGameKey | KidsGameKey;
export const ADULT_GAME_LABELS = {
  snake: "gameSnake",
  "sky-shooter": "gameSkyShooter",
  "block-drop": "gameBlockDrop",
  "truth-dare": "gameTruthDare",
  "tile-merge": "gameTileMerge",
  "stack-3d": "gameStack3d",
  "maze-3d": "gameMaze3d",
  parity: "gameParity",
  sudoku: "gameSudoku",
  asteroids: "gameAsteroids",
  prism: "gamePrism",
  zop: "gameZop",
} as const satisfies Record<AdultGameKey, string>;
export const DEFAULT_PREMIUM_GAMES: readonly AdultGameKey[] = ["snake", "truth-dare"];
export const TRIVIA_QUESTION_SECONDS = 20;
export const TRIVIA_REVEAL_SECONDS = 4;
export const TRIVIA_QUESTIONS_PER_GAME = 10;
export const TRIVIA_QUESTION_COUNTS = [10, 20, 30, 40, 100] as const;
export const TRIVIA_CATEGORIES = ["food", "world", "science", "cricket", "Pakistan", "movies and music", "everyday life"] as const;
export const TRIVIA_MAX_PLAYERS = 8;
export const TRIVIA_ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const TRIVIA_ROOM_RETENTION_MS = 24 * 60 * 60 * 1000;
export const TRIVIA_POLL_MS = 1500;
export const TRIVIA_START_DELAY_MS = 3000;
export const GAME_CONSTANTS = {
  snakeGrid: 20, snakeStartLength: 3, snakeMovesPerSecond: 8, snakeSpeedEveryFood: 5, snakeMaxMovesPerSecond: 16, snakeFoodPoints: 10,
  shooterFireMs: 300, shooterFrameCap: 60, shooterLives: 3, shooterEnemiesBase: 5, shooterEnemiesPerWave: 2, shooterEnemyPoints: 10,
  blockColumns: 10, blockRows: 20, blockLinesPerLevel: 10, blockInitialDropMs: 700, blockSpeedStepMs: 55, blockMinDropMs: 90,
  blockLinePoints: [0, 100, 300, 500, 800], memoryPairs: 6, memoryPairOptions: [4, 6, 8], memoryMismatchMs: 800, h5pLoadTimeoutMs: 15000, puzzleGrid: 3, puzzleGridOptions: [3, 4], puzzleShuffleSteps: 120, puzzlePeekMs: 2000, doodleRushSeconds: 45,
} as const;

export const ADMIN_RIDDLE_PAGE_SIZE = 12;

export const BILLING_FIXED_DAY_OPTIONS = [29, 30, 31] as const;
export const RELATED_DISH_LIMIT = 8;
export const OFFLINE_RESTAURANT_IMAGE_LIMIT = 300;
export const DINER_WORKER_VERSION = "2";
export const RESTAURANT_RADIUS_METRES = { min: 30, max: 500, default: 100 } as const;
