import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user as authUser } from "./auth-schema";

const jsonText = () => text().$type<unknown>();

export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  businessName: text("business_name").notNull(),
  ownerName: text("owner_name").notNull(),
  ownerPhone: text("owner_phone").notNull(),
  plan: text("plan", { enum: ["monthly", "yearly", "onetime"] }).notNull(),
  status: text("status", { enum: ["trial", "active", "unpaid", "paused", "cancelled"] }).notNull().default("trial"),
  trialEndsAt: text("trial_ends_at").notNull(),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
  paidUntil: text("paid_until"),
  handoverOn: text("handover_on"),
  trialEnabled: integer("trial_enabled", { mode: "boolean" }).notNull().default(true),
  billingMode: text("billing_mode", { enum: ["anniversary", "calendar_month", "fixed_days"] }),
  pricePerCardSnapshot: integer("price_per_card_snapshot"),
  cardsPlanned: integer("cards_planned").notNull().default(1),
  manualPaused: integer("manual_paused", { mode: "boolean" }).notNull().default(false),
  graceDays: integer("grace_days").notNull().default(7),
  packBasic: integer("pack_basic", { mode: "boolean" }).notNull().default(false),
  packPremium: integer("pack_premium", { mode: "boolean" }).notNull().default(false),
  packAdvanced: integer("pack_advanced", { mode: "boolean" }).notNull().default(false),
  allFeatures: integer("all_features", { mode: "boolean" }).notNull().default(false),
  notes: text("notes"),
  leaveReason: text("leave_reason"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("accounts_status_idx").on(table.status), index("accounts_business_name_idx").on(table.businessName)]);

export const payments = sqliteTable("payments", {
  id: text("id").primaryKey(),
  accountId: text("account_id").references(() => accounts.id, { onDelete: "set null" }),
  kind: text("kind", { enum: ["first", "renewal", "pack", "onetime", "change_fee", "complimentary"] }).notNull(),
  packKey: text("pack_key", { enum: ["basic", "premium", "advanced"] }),
  planAtPayment: text("plan_at_payment", { enum: ["monthly", "yearly", "onetime"] }).notNull(),
  amountRs: integer("amount_rs").notNull(),
  paymentMethod: text("payment_method", { enum: ["cash", "easypaisa", "jazzcash", "bank"] }),
  paidOn: text("paid_on").notNull(),
  coversFrom: text("covers_from"),
  coversTo: text("covers_to"),
  periodStart: text("period_start"),
  periodEnd: text("period_end"),
  method: text("method", { enum: ["cash", "bank", "easypaisa", "jazzcash", "other", "adjustment"] }),
  paidAt: integer("paid_at", { mode: "timestamp_ms" }),
  createdBy: text("created_by").references(() => authUser.id, { onDelete: "set null" }),
  businessNameSnapshot: text("business_name_snapshot"),
  note: text("note"),
  voidedAt: integer("voided_at", { mode: "timestamp_ms" }),
  voidReason: text("void_reason"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("payments_account_paid_on_idx").on(table.accountId, table.paidOn)]);

export const accountAddons = sqliteTable("account_addons", {
  accountId: text("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
  featureKey: text("feature_key").notNull(),
  pricePaid: integer("price_paid").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("account_addons_account_feature_unique").on(table.accountId, table.featureKey), index("account_addons_account_added_idx").on(table.accountId, table.addedAt)]);

export const accountFeatureOverrides = sqliteTable("account_feature_overrides", {
  accountId: text("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
  featureKey: text("feature_key").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  updatedBy: text("updated_by").references(() => authUser.id, { onDelete: "set null" }),
}, (table) => [uniqueIndex("account_feature_overrides_unique").on(table.accountId, table.featureKey), index("account_feature_overrides_account_idx").on(table.accountId)]);

export const accountPackSelection = sqliteTable("account_pack_selection", {
  accountId: text("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
  packKey: text("pack_key", { enum: ["basic", "premium", "advanced"] }).notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  updatedBy: text("updated_by").references(() => authUser.id, { onDelete: "set null" }),
}, (table) => [uniqueIndex("account_pack_selection_unique").on(table.accountId, table.packKey), index("account_pack_selection_account_idx").on(table.accountId)]);

export const restaurants = sqliteTable("restaurants", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  tagline: text("tagline"),
  welcomeMessage: text("welcome_message"),
  address: text("address"),
  lat: real("lat"),
  lng: real("lng"),
  radiusM: integer("radius_m").notNull().default(100),
  logoKey: text("logo_key"),
  coverKey: text("cover_key"),
  coverPosition: text("cover_position").$type<unknown>(),
  coverZoom: real("cover_zoom").notNull().default(1),
  theme: jsonText(),
  defaultLanguage: text("default_language", { enum: ["en", "ru"] }).notNull().default("en"),
  googleReviewUrl: text("google_review_url"),
  social: jsonText(),
  contact: jsonText(),
  wifiName: text("wifi_name"),
  wifiPassword: text("wifi_password"),
  hours: jsonText(),
  feedbackChannel: text("feedback_channel", { enum: ["whatsapp", "instagram"] }),
  feedbackTarget: text("feedback_target"),
  menuMode: text("menu_mode", { enum: ["picture", "digital"] }).notNull().default("picture"),
  gamesEnabled: text("games_enabled").$type<unknown>(),
  truthDareSpicyEnabled: integer("truth_dare_spicy_enabled", { mode: "boolean" }).notNull().default(false),
  blocks: jsonText(),
  deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("restaurants_slug_unique").on(table.slug), index("restaurants_account_name_idx").on(table.accountId, table.name)]);

export const cards = sqliteTable("cards", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  restaurantId: text("restaurant_id").references(() => restaurants.id, { onDelete: "set null" }),
  tableNumber: integer("table_number").notNull(),
  chipType: text("chip_type").notNull().default("NTAG213"),
  writeProtected: integer("write_protected", { mode: "boolean" }).notNull().default(true),
  chipPasswordEnc: text("chip_password_enc"),
  status: text("status", { enum: ["active", "retired"] }).notNull().default("active"),
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("cards_code_unique").on(table.code), index("cards_restaurant_status_table_idx").on(table.restaurantId, table.status, table.tableNumber)]);

export const events = sqliteTable("events", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  cardId: text("card_id").references(() => cards.id, { onDelete: "set null" }),
  deviceId: text("device_id"),
  type: text("type", { enum: ["tap", "page_open", "menu_open", "heart", "quiz_done", "deal_view", "spin", "riddle", "trivia_start", "game_play"] }).notNull(),
  meta: jsonText(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("events_restaurant_created_idx").on(table.restaurantId, table.createdAt)]);

export const devices = sqliteTable("devices", {
  id: text("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  firstSeen: integer("first_seen", { mode: "timestamp_ms" }).notNull(),
  lastSeen: integer("last_seen", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("devices_last_seen_idx").on(table.lastSeen)]);

export const restaurantFeedback = sqliteTable("restaurant_feedback", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  deviceId: text("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  message: text("message").notNull(),
  name: text("name"),
  tableNumber: integer("table_number"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("restaurant_feedback_newest_idx").on(table.restaurantId, table.createdAt), index("restaurant_feedback_device_idx").on(table.deviceId, table.createdAt)]);

export const picMenuImages = sqliteTable("pic_menu_images", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  key480: text("key_480").notNull(),
  key960: text("key_960").notNull(),
  sort: integer("sort").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("pic_menu_restaurant_sort_idx").on(table.restaurantId, table.sort)]);

export const menuCategories = sqliteTable("menu_categories", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  nameEn: text("name_en").notNull(),
  nameRu: text("name_ru").notNull().default(""),
  sort: integer("sort").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("menu_categories_restaurant_sort_idx").on(table.restaurantId, table.sort)]);

export const dishes = sqliteTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  categoryId: text("category_id").notNull().references(() => menuCategories.id, { onDelete: "restrict" }),
  nameEn: text("name_en").notNull(),
  nameRu: text("name_ru").notNull().default(""),
  descriptionEn: text("description_en").notNull().default(""),
  descriptionRu: text("description_ru").notNull().default(""),
  priceRs: integer("price_rs").notNull(),
  photoKey480: text("photo_key_480"),
  photoKey960: text("photo_key_960"),
  tags: jsonText().notNull().default("[]"),
  bestSeller: integer("best_seller", { mode: "boolean" }).notNull().default(false),
  available: integer("available", { mode: "boolean" }).notNull().default(true),
  sort: integer("sort").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("dishes_restaurant_category_sort_idx").on(table.restaurantId, table.categoryId, table.sort), index("dishes_restaurant_available_idx").on(table.restaurantId, table.available)]);

export const dishRelated = sqliteTable("dish_related", {
  dishId: text("dish_id").notNull().references(() => dishes.id, { onDelete: "cascade" }),
  relatedDishId: text("related_dish_id").notNull().references(() => dishes.id, { onDelete: "cascade" }),
  sort: integer("sort").notNull(),
}, (table) => [uniqueIndex("dish_related_pair_unique").on(table.dishId, table.relatedDishId), index("dish_related_dish_sort_idx").on(table.dishId, table.sort)]);

export const dishHearts = sqliteTable("dish_hearts", {
  dishId: text("dish_id").notNull().references(() => dishes.id, { onDelete: "cascade" }),
  deviceId: text("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("dish_hearts_dish_device_unique").on(table.dishId, table.deviceId), index("dish_hearts_device_idx").on(table.deviceId, table.dishId)]);

export const testimonials = sqliteTable("testimonials", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull(),
  text: text("text").notNull(),
  rating: integer("rating"),
  visible: integer("visible", { mode: "boolean" }).notNull().default(true),
  sort: integer("sort").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("testimonials_restaurant_visible_sort_idx").on(table.restaurantId, table.visible, table.sort)]);

export const deals = sqliteTable("deals", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  text: text("text").notNull(),
  photoKey: text("photo_key"),
  startsOn: text("starts_on").notNull(),
  endsOn: text("ends_on").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("deals_restaurant_active_window_idx").on(table.restaurantId, table.active, table.startsOn, table.endsOn)]);

export const paymentDetails = sqliteTable("payment_details", {
  restaurantId: text("restaurant_id").primaryKey().references(() => restaurants.id, { onDelete: "cascade" }),
  bankName: text("bank_name"),
  accountTitle: text("account_title"),
  accountNumber: text("account_number"),
  iban: text("iban"),
  easypaisaNumber: text("easypaisa_number"),
  jazzcashNumber: text("jazzcash_number"),
  qrKey: text("qr_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const spinPrizes = sqliteTable("spin_prizes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  weight: integer("weight").notNull(),
  dailyCap: integer("daily_cap"),
  isTryAgain: integer("is_try_again", { mode: "boolean" }).notNull().default(false),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  sort: integer("sort").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("spin_prizes_restaurant_active_idx").on(table.restaurantId, table.active, table.sort)]);

export const vouchers = sqliteTable("vouchers", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  deviceId: text("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }),
  prizeId: text("prize_id").notNull().references(() => spinPrizes.id, { onDelete: "restrict" }),
  code: text("code").notNull().unique(),
  wonAt: integer("won_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  redeemedAt: integer("redeemed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("vouchers_device_restaurant_idx").on(table.deviceId, table.restaurantId, table.wonAt)]);

export const spinPlays = sqliteTable("spin_plays", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  deviceId: text("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }),
  dayKey: text("day_key").notNull(),
  prizeId: text("prize_id").notNull().references(() => spinPrizes.id, { onDelete: "restrict" }),
  voucherId: text("voucher_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("spin_plays_restaurant_device_day_idx").on(table.restaurantId, table.deviceId, table.dayKey), index("spin_plays_prize_day_idx").on(table.prizeId, table.dayKey)]);

export const riddles = sqliteTable("riddles", {
  id: integer("id").primaryKey(), questionEn: text("question_en").notNull(), questionRu: text("question_ru").notNull(),
  optionsEn: jsonText().notNull(), optionsRu: jsonText().notNull(), correctIndex: integer("correct_index").notNull(),
  hintEn: text("hint_en").notNull(), hintRu: text("hint_ru").notNull(), explanationEn: text("explanation_en").notNull(), explanationRu: text("explanation_ru").notNull(),
  category: text("category").notNull().default("general"), difficulty: text("difficulty", { enum: ["easy", "medium", "hard"] }).notNull().default("medium"), active: integer("active", { mode: "boolean" }).notNull().default(true),
}, (table) => [index("riddles_active_category_idx").on(table.active, table.category, table.difficulty, table.id)]);
export const riddleSeen = sqliteTable("riddle_seen", {
  deviceId: text("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }),
  riddleId: integer("riddle_id").notNull().references(() => riddles.id, { onDelete: "restrict" }),
  restaurantId: text("restaurant_id").references(() => restaurants.id, { onDelete: "cascade" }),
  tableNumber: integer("table_number"), shownAt: integer("shown_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("riddle_seen_device_unique").on(table.deviceId, table.riddleId), uniqueIndex("riddle_seen_table_unique").on(table.restaurantId, table.tableNumber, table.riddleId)]);
export const riddleAttempts = sqliteTable("riddle_attempts", {
  deviceId: text("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }), dayKey: text("day_key").notNull(),
  riddleId: integer("riddle_id").notNull().references(() => riddles.id, { onDelete: "restrict" }), chosenIndex: integer("chosen_index").notNull(),
  correct: integer("correct", { mode: "boolean" }).notNull(), atRestaurant: integer("at_restaurant", { mode: "boolean" }).notNull(), createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("riddle_attempts_device_day_unique").on(table.deviceId, table.dayKey), index("riddle_attempts_day_idx").on(table.dayKey)]);
export const streaks = sqliteTable("streaks", {
  deviceId: text("device_id").primaryKey().references(() => devices.id, { onDelete: "cascade" }), currentStreak: integer("current_streak").notNull().default(0),
  bestStreak: integer("best_streak").notNull().default(0), lastCountedDay: text("last_counted_day"),
});

export const triviaQuestions = sqliteTable("trivia_questions", {
  id: integer("id").primaryKey(), category: text("category").notNull(), difficulty: text("difficulty", { enum: ["easy", "medium", "hard"] }).notNull(),
  questionEn: text("question_en").notNull(), questionRu: text("question_ru").notNull(), optionsEn: jsonText().notNull(), optionsRu: jsonText().notNull(),
  correctIndex: integer("correct_index").notNull(), createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(), source: text("source").notNull().default("tapnosh"), sourceQuestionId: text("source_question_id"),
}, (table) => [index("trivia_questions_difficulty_idx").on(table.difficulty, table.id)]);
export const triviaRooms = sqliteTable("trivia_rooms", {
  id: text("id").primaryKey(), restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  tableNumber: integer("table_number").notNull(), status: text("status", { enum: ["lobby", "playing", "finished"] }).notNull(), questionIds: jsonText().notNull(),
  questionCount: integer("question_count").notNull().default(10), categoryFilter: text("category_filter"), difficultyFilter: text("difficulty_filter", { enum: ["easy", "medium", "hard"] }),
  startedAt: integer("started_at", { mode: "timestamp_ms" }), expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(), updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("trivia_rooms_expiry_idx").on(table.expiresAt)]);
export const triviaPlayers = sqliteTable("trivia_players", {
  id: text("id").primaryKey(), roomId: text("room_id").notNull().references(() => triviaRooms.id, { onDelete: "cascade" }),
  deviceId: text("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }), nickname: text("nickname").notNull(),
  score: integer("score").notNull().default(0), createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("trivia_players_room_device_unique").on(table.roomId, table.deviceId), uniqueIndex("trivia_players_room_nickname_unique").on(table.roomId, table.nickname)]);
export const triviaAnswers = sqliteTable("trivia_answers", {
  roomId: text("room_id").notNull().references(() => triviaRooms.id, { onDelete: "cascade" }), playerId: text("player_id").notNull().references(() => triviaPlayers.id, { onDelete: "cascade" }),
  qIndex: integer("q_index").notNull(), choice: integer("choice").notNull(), answeredMs: integer("answered_ms").notNull(), correct: integer("correct", { mode: "boolean" }).notNull(), createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("trivia_answers_player_question_unique").on(table.playerId, table.qIndex), index("trivia_answers_room_question_idx").on(table.roomId, table.qIndex)]);
export const triviaSoloRuns = sqliteTable("trivia_solo_runs", {
  id: text("id").primaryKey(), deviceId: text("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }), questionIds: jsonText().notNull(), questionCount: integer("question_count").notNull(),
  score: integer("score").notNull().default(0), submittedAt: integer("submitted_at", { mode: "timestamp_ms" }), expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(), createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("trivia_solo_runs_expiry_idx").on(table.expiresAt)]);
export const triviaSoloAnswers = sqliteTable("trivia_solo_answers", {
  runId: text("run_id").notNull().references(() => triviaSoloRuns.id, { onDelete: "cascade" }), qIndex: integer("q_index").notNull(),
  choice: integer("choice").notNull(), correct: integer("correct", { mode: "boolean" }).notNull(), createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("trivia_solo_answers_run_question_unique").on(table.runId, table.qIndex)]);
export const publicRateLimits = sqliteTable("public_rate_limits", {
  bucketKey: text("bucket_key").notNull(), windowStart: integer("window_start", { mode: "timestamp_ms" }).notNull(), requestCount: integer("request_count").notNull(),
}, (table) => [uniqueIndex("public_rate_limits_bucket_window_unique").on(table.bucketKey, table.windowStart), index("public_rate_limits_window_idx").on(table.windowStart)]);

export const supportMessages = sqliteTable("support_messages", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  restaurantName: text("restaurant_name").notNull(),
  restaurantId: text("restaurant_id").references(() => restaurants.id, { onDelete: "set null" }),
  phone: text("phone"),
  email: text("email"),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  screenshotKey: text("screenshot_key"),
  screenshotContentType: text("screenshot_content_type"),
  status: text("status", { enum: ["new", "read", "resolved"] }).notNull().default("new"),
  internalNote: text("internal_note"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("support_messages_status_created_idx").on(table.status, table.createdAt), index("support_messages_restaurant_idx").on(table.restaurantId)]);

export const auditLog = sqliteTable("audit_log", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").references(() => authUser.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  details: jsonText(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("audit_log_actor_created_idx").on(table.actorId, table.createdAt)]);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: jsonText().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
  updatedBy: text("updated_by").references(() => authUser.id, { onDelete: "set null" }),
});

export const loginAttempts = sqliteTable("login_attempts", {
  username: text("username").primaryKey(),
  failureCount: integer("failure_count").notNull().default(0),
  windowStartedAt: integer("window_started_at", { mode: "timestamp_ms" }).notNull(),
  lockedUntil: integer("locked_until", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const landingContent = sqliteTable("landing_content", {
  id: text("id").primaryKey(),
  content: jsonText().notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  updatedBy: text("updated_by").references(() => authUser.id, { onDelete: "set null" }),
});

export const landingCtaEvents = sqliteTable("landing_cta_events", {
  id: text("id").primaryKey(),
  ctaKey: text("cta_key", { enum: ["whatsapp", "trial"] }).notNull(),
  dayKey: text("day_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("landing_cta_events_day_idx").on(table.dayKey, table.ctaKey)]);

export const cartoons = sqliteTable("cartoons", {
  id: text("id").primaryKey(),
  youtubeId: text("youtube_id").notNull().unique(),
  title: text("title").notNull(),
  sortOrder: integer("sort_order").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  status: text("status", { enum: ["ok", "unavailable"] }).notNull(),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("cartoons_order_idx").on(table.sortOrder, table.id)]);

export const phaseOneSchema = { accounts, payments, accountAddons, accountFeatureOverrides, accountPackSelection, restaurants, cards, events, devices, restaurantFeedback, picMenuImages, menuCategories, dishes, dishRelated, dishHearts, testimonials, deals, paymentDetails, spinPrizes, vouchers, spinPlays, riddles, riddleSeen, riddleAttempts, streaks, triviaQuestions, triviaRooms, triviaSoloRuns, triviaSoloAnswers, publicRateLimits, supportMessages, auditLog, settings, loginAttempts, landingContent, landingCtaEvents, cartoons, user: authUser };
