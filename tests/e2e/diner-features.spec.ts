import { expect, test, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block" });

const slug = "feature-audit";
const blocks = ["google_review", "wifi", "pic_menu", "menu", "deals", "find_your_taste", "daily_spin", "daily_challenge", "table_trivia", "games", "kids_corner", "testimonials", "split_bill", "payment_details", "feedback"];
type DinerMenu = {
  categories: Array<{ id: string; nameEn: string; nameRu: string; sort: number }>;
  dishes: Array<{ id: string; categoryId: string; nameEn: string; nameRu: string; descriptionEn: string; descriptionRu: string; priceRs: number; tags: string[]; bestSeller: boolean; available: boolean; sort: number; photoUrl480: string | null; photoUrl960: string | null; heartCount: number }>;
  mostLovedIds: string[];
};
const menu: DinerMenu = { categories: [{ id: "mains", nameEn: "Mains", nameRu: "Mains", sort: 0 }], dishes: [
  { id: "dish-1", categoryId: "mains", nameEn: "Chicken Karahi", nameRu: "Chicken Karahi", descriptionEn: "House favourite", descriptionRu: "Mashhoor dish", priceRs: 1200, tags: ["chicken", "spicy", "filling"], bestSeller: true, available: true, sort: 0, photoUrl480: null, photoUrl960: null, heartCount: 5 },
  { id: "dish-2", categoryId: "mains", nameEn: "Vegetable Rice", nameRu: "Vegetable Rice", descriptionEn: "Mild rice", descriptionRu: "Halka chawal", priceRs: 700, tags: ["vegetarian", "light"], bestSeller: false, available: false, sort: 1, photoUrl480: null, photoUrl960: null, heartCount: 1 },
], mostLovedIds: ["dish-1"] };
const dinerConfig = { data: { status: "active", serverFeatures: true, turnstileSiteKey: "test-site-key", restaurant: {
  slug, name: "Audit Cafe", tagline: "Made for sharing", welcomeMessage: "Welcome", address: "Karachi", logoUrl: "/img/logo.webp", coverUrl: "/img/cover.webp", coverUrl2x: "/img/cover-large.webp", coverPosition: { x: 0.5, y: 0.5 }, coverZoom: 1,
  theme: { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" }, defaultLanguage: "en", googleReviewUrl: "https://g.page/r/review", social: [{ platform: "instagram", url: "https://instagram.com/auditcafe" }],
  contact: { phone: "+923001234567", whatsapp: "+923001234567", map_url: "https://maps.google.com/?q=Karachi" }, hours: null, openStatus: { open: true, closesAt: "11:00 PM" }, blocks: blocks.map((key) => ({ key, enabled: true })),
  wifi: { name: "Audit-Wifi", password: "local-only" }, picMenu: [
    { id: "photo-1", url480: "/img/menu-480.webp", url960: "/img/menu-960.webp", sort: 0 },
    { id: "photo-2", url480: "/img/menu-2-480.webp", url960: "/img/menu-2-960.webp", sort: 1 },
  ], feedback: { enabled: true },
  gamesEnabled: ["snake", "sky-shooter", "block-drop", "truth-dare"], gamePhotos: [], puzzlePhoto: null, hasActiveDeals: true, tableNumber: 5,
  menuMode: "digital",
} } };

async function mockDinerApis(page: Page, restaurantDelayMs = 0, menuPayload: typeof menu = menu) {
  let serverHearted = true;
  let serverHeartCount = 5;
  await page.route("**/img/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#d99a2b"/></svg>' }));
  await page.addInitScript(() => {
    Object.defineProperty(window, "open", { configurable: true, value: (url: string) => { document.body.dataset.openedUrl = url; return null; } });
  });
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: `window.turnstile = { render: (_element, options) => { queueMicrotask(() => options.callback("test-turnstile-token")); return "test-widget"; }, execute: () => {}, remove: () => {} };` }));
  await page.route("**/api/public/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/cartoons")) return route.fulfill({ json: { data: [] } });
    if (url.pathname === "/api/public/heart-device") return route.fulfill({ json: { data: { token: "abcdefghijklmnopqrstuv" } } });
    if (url.pathname === `/api/public/restaurants/${slug}`) {
      if (restaurantDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, restaurantDelayMs));
      return route.fulfill({ json: dinerConfig });
    }
    if (url.pathname.endsWith("/menu")) return route.fulfill({ json: { data: menuPayload } });
    if (url.pathname === "/api/public/hearts/mine") return route.fulfill({ json: { data: { dishIds: serverHearted ? ["dish-1"] : [] } } });
    if (url.pathname.endsWith("/heart") && route.request().method() === "POST") {
      serverHearted = !serverHearted;
      serverHeartCount += serverHearted ? 1 : -1;
      return route.fulfill({ json: { data: { hearted: serverHearted, count: serverHeartCount } } });
    }
    if (url.pathname.endsWith("/deals")) return route.fulfill({ json: { data: { items: [{ id: "deal-1", title: "Lunch offer", text: "A meal for two", photoUrl: null, endsOn: "2026-12-31", endsToday: false }] } } });
    if (url.pathname.endsWith("/testimonials")) return route.fulfill({ json: { data: { items: [{ authorName: "A guest", text: "Lovely meal", rating: 5 }] } } });
    if (url.pathname.endsWith("/payment-details")) return route.fulfill({ json: { data: { bankName: "Local Bank", accountTitle: "Audit Cafe", accountNumber: "123456", iban: "PK00LOCAL1234567890", easypaisaNumber: "+923001234567", jazzcashNumber: "+923009876543", qrUrl: "/img/payment-qr.webp" } } });
    if (url.pathname.endsWith("/vouchers")) return route.fulfill({ json: { data: { vouchers: [], spinsLeft: 2 } } });
    if (url.pathname === "/api/public/feedback") return route.fulfill({ status: 201, json: { data: { saved: true } } });
    if (url.pathname === "/api/public/riddle/answer") return route.fulfill({ json: { data: { correct: true, correctIndex: 0, explanation_en: "The clock shows time.", explanation_ru: "Soat vaqtni batati hai.", streak: 3, bestStreak: 4, counted: true } } });
    if (url.pathname.endsWith("/wifi.svg")) return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="white"/></svg>' });
    if (url.pathname === "/api/public/riddle/today") return route.fulfill({ json: { data: { riddle: { id: 1, question_en: "What has a face and two hands?", question_ru: "Kis cheez ka chehra aur do haath hain?", options_en: ["Clock", "Plate", "Book", "Cup"], options_ru: ["Clock", "Plate", "Book", "Cup"], hint_en: "It tells time.", hint_ru: "Yeh waqt batati hai." }, attempt: null, answer: null, yesterday: null, streak: 2, bestStreak: 4 } } });
    if (url.pathname.endsWith("/events")) return route.fulfill({ status: 201, json: { data: { recorded: true } } });
    return route.fulfill({ status: 404, json: {} });
  });
}

test("feature artwork and daily controls remain clear on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockDinerApis(page);
  await page.goto(`/r/${slug}?c=ABCD1234`);
  const games = page.locator('[data-feature="games"]');
  await expect(games.locator("svg.feature-art")).toBeVisible();
  await expect(page.locator('[data-feature="kids_corner"] svg.feature-art')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('[data-feature="daily_challenge"]').click();
  await expect(page.getByRole("button", { name: "Allow location" })).toHaveCSS("border-style", "solid");
  await expect(page.getByRole("button", { name: "Clock" })).toHaveCSS("border-style", "solid");
  await page.getByRole("button", { name: "Back" }).click();
  await page.locator('[data-feature="table_trivia"]').click();
  await expect(page.getByLabel("Number of questions")).toHaveCSS("border-style", "solid");
  await expect(page.getByRole("button", { name: "Play solo" })).toHaveCSS("border-style", "solid");
});

test("Table Trivia applies a supported longer round to the solo game", async ({ page }) => {
  test.setTimeout(90_000);
  await mockDinerApis(page);
  const questions = Array.from({ length: 20 }, (_, index) => ({ id: index + 1, category: "food", difficulty: "easy", question_en: `Food question ${index + 1}`, question_ru: `Khana sawal ${index + 1}`, options_en: ["Option 1", "Option 2", "Option 3", "Option 4"], options_ru: ["Choice 1", "Choice 2", "Choice 3", "Choice 4"] }));
  let submittedCount = 0;
  let scoredRunCount = 0;
  const availabilityQueries: string[] = [];
  await page.route("**/api/public/trivia/question-counts**", (route) => { availabilityQueries.push(new URL(route.request().url()).search); return route.fulfill({ json: { data: { available: 20, questionCounts: [10, 20] } } }); });
  await page.route("**/api/public/trivia/solo", async (route) => {
    submittedCount = (JSON.parse(route.request().postData() ?? "{}") as { questionCount?: number }).questionCount ?? 0;
    return route.fulfill({ json: { data: { runId: "solo-test", questionCount: 20, questions } } });
  });
  await page.route("**/api/public/trivia/solo/score", async (route) => {
    scoredRunCount += 1;
    return route.fulfill({ json: { data: { score: 2000, correctCount: 20, answers: Array.from({ length: 20 }, () => 0) } } });
  });
  await page.goto(`/r/${slug}?c=ABCD1234`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await page.evaluate(() => { location.hash = "trivia"; });
  await page.getByLabel("Category").selectOption("food");
  await expect.poll(() => availabilityQueries.length).toBeGreaterThan(0);
  await expect(page.getByLabel("Number of questions").locator('option[value="30"]')).toBeDisabled();
  await page.getByLabel("Number of questions").selectOption("20");
  await page.getByRole("button", { name: "Play solo" }).click();
  await expect(page.getByText("Question 1 of 20")).toBeVisible();
  expect(submittedCount).toBe(20);
  for (let question = 1; question <= 20; question += 1) {
    await expect(page.getByText(`Question ${question} of 20`)).toBeVisible();
    await page.getByRole("button", { name: "Option 1" }).click();
    await page.getByRole("button", { name: question === 20 ? "Submit answers" : "Next" }).click();
  }
  await expect(page.getByRole("heading", { name: "Your score: 2000" })).toBeVisible();
  await expect(page.getByText("20/20")).toBeVisible();
  expect(scoredRunCount).toBe(1);
});

test("Table Trivia completes the maximum 100-question solo round", async ({ page }) => {
  test.setTimeout(120_000);
  await mockDinerApis(page);
  const questions = Array.from({ length: 100 }, (_, index) => ({ id: index + 1, category: "food", difficulty: "easy", question_en: `Food question ${index + 1}`, question_ru: `Khana sawal ${index + 1}`, options_en: ["Option 1", "Option 2", "Option 3", "Option 4"], options_ru: ["Choice 1", "Choice 2", "Choice 3", "Choice 4"] }));
  let submittedCount = 0;
  let scoreSubmissionCount = 0;
  await page.route("**/api/public/trivia/question-counts**", (route) => route.fulfill({ json: { data: { available: 100, questionCounts: [10, 20, 30, 40, 100] } } }));
  await page.route("**/api/public/trivia/solo", async (route) => {
    submittedCount = (JSON.parse(route.request().postData() ?? "{}") as { questionCount?: number }).questionCount ?? 0;
    return route.fulfill({ json: { data: { runId: "solo-100-test", questionCount: 100, questions } } });
  });
  await page.route("**/api/public/trivia/solo/score", async (route) => {
    scoreSubmissionCount += 1;
    return route.fulfill({ json: { data: { score: 10_000, correctCount: 100, answers: Array.from({ length: 100 }, () => 0) } } });
  });

  await page.goto(`/r/${slug}?c=ABCD1234`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await page.evaluate(() => { location.hash = "trivia"; });
  await expect(page.getByLabel("Number of questions").locator('option[value="100"]')).toBeEnabled();
  await page.getByLabel("Number of questions").selectOption("100");
  await page.getByRole("button", { name: "Play solo" }).click();
  await expect(page.getByText("Question 1 of 100")).toBeVisible();
  expect(submittedCount).toBe(100);
  for (let question = 1; question <= 100; question += 1) {
    await expect(page.getByText(`Question ${question} of 100`)).toBeVisible();
    await page.getByRole("button", { name: "Option 1" }).click();
    await page.getByRole("button", { name: question === 100 ? "Submit answers" : "Next" }).click();
  }
  await expect(page.getByRole("heading", { name: "Your score: 10000" })).toBeVisible();
  await expect(page.getByText("100/100")).toBeVisible();
  expect(scoreSubmissionCount).toBe(1);
});

test("Table Trivia completes a shared table round and shows both leaderboards", async ({ page }) => {
  test.setTimeout(90_000);
  await mockDinerApis(page);
  const roomId = "shared-room-test";
  const playerId = "shared-player-test";
  const questionCount = 10;
  let phase: "lobby" | "question" | "reveal" | "finished" = "lobby";
  let questionIndex = 0;
  let acceptedAnswers = 0;
  let revealDelivered = false;
  const entry = { id: playerId, nickname: "Amina", score: questionCount * 150, totalAnswerMs: 1_000, rank: 1, date: "2026-12-17" };

  await page.route("**/api/public/trivia/question-counts**", (route) => route.fulfill({ json: { data: { available: 10, questionCounts: [10] } } }));
  await page.route("**/api/public/trivia/join", (route) => {
    phase = "lobby";
    return route.fulfill({ json: { data: { roomId, playerId, nickname: "Amina", questionCount, players: [{ id: playerId, nickname: "Amina" }], phase, pollMs: 1_500 } } });
  });
  await page.route(`**/api/public/trivia/${roomId}/start`, (route) => {
    phase = "question";
    return route.fulfill({ json: { data: { startedAt: 1, pollMs: 1_500 } } });
  });
  await page.route(`**/api/public/trivia/${roomId}/answer`, (route) => {
    acceptedAnswers += 1;
    phase = "reveal";
    revealDelivered = false;
    return route.fulfill({ json: { data: { accepted: true, correct: true, score: 150, totalScore: acceptedAnswers * 150 } } });
  });
  await page.route(`**/api/public/trivia/${roomId}/state**`, (route) => {
    if (phase === "reveal" && revealDelivered) {
      questionIndex += 1;
      phase = questionIndex >= questionCount ? "finished" : "question";
      revealDelivered = false;
    }
    const currentPhase = phase;
    if (currentPhase === "reveal") revealDelivered = true;
    const question = currentPhase === "question" || currentPhase === "reveal"
      ? { id: questionIndex + 1, category: "food", difficulty: "easy" as const, question_en: `Table question ${questionIndex + 1}`, question_ru: `Table sawal ${questionIndex + 1}`, options_en: ["Option 1", "Option 2", "Option 3", "Option 4"], options_ru: ["Choice 1", "Choice 2", "Choice 3", "Choice 4"], ...(currentPhase === "reveal" ? { correct_index: 0 } : {}) }
      : null;
    const player = { id: playerId, nickname: "Amina", score: acceptedAnswers * 150, totalAnswerMs: acceptedAnswers * 100, rank: 1 };
    const restaurantLeaderboard = currentPhase === "finished" ? { today: [entry], allTime: [entry] } : null;
    return route.fulfill({ json: { data: { roomId, table: 5, questionCount, category: null, difficulty: null, status: currentPhase, qIndex: questionIndex, question, phaseElapsedMs: 0, countdownMs: 0, answerCount: acceptedAnswers, answered: currentPhase === "reveal" || currentPhase === "finished", players: [player], restaurantLeaderboard, pollMs: 1_500 } } });
  });

  await page.goto(`/r/${slug}?c=ABCD1234`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await page.evaluate(() => { location.hash = "trivia"; });
  await page.getByRole("button", { name: "Join table" }).click();
  await expect(page.getByRole("heading", { name: "Table 5" })).toBeVisible();
  await expect(page.getByText("Amina", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start game" }).click();

  for (let question = 1; question <= questionCount; question += 1) {
    await expect(page.getByText(`Question ${question} of ${questionCount}`)).toBeVisible();
    await page.getByRole("button", { name: "Option 1" }).click();
    await expect(page.locator(".trivia-option.trivia-correct")).toBeVisible();
    if (question < questionCount) await expect(page.getByText(`Question ${question + 1} of ${questionCount}`)).toBeVisible({ timeout: 5_000 });
  }
  await expect(page.getByRole("heading", { name: "Game over" })).toBeVisible({ timeout: 5_000 });
  await expect(page.getByRole("heading", { name: "Top 10 today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Top 10 all time" })).toBeVisible();
  await expect(page.locator(".trivia-current-player").first()).toContainText("You");
  expect(acceptedAnswers).toBe(questionCount);
});

test("Table Trivia completes a ten-question round across four isolated diners", async ({ browser }) => {
  test.setTimeout(120_000);
  const questionCount = 10;
  const roomId = "four-player-room";
  const playerNames = ["Amina", "Bilal", "Hira", "Omar"];
  const players = playerNames.map((nickname, index) => ({ id: `player-${index + 1}`, nickname, score: 0, totalAnswerMs: 0, rank: index + 1 }));
  const answerers = new Set<string>();
  const revealDelivered = new Set<string>();
  let phase: "lobby" | "question" | "reveal" | "finished" = "lobby";
  let questionIndex = 0;
  let revealCompletedAt: number | null = null;
  const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:8787";
  const contexts = await Promise.all(playerNames.map(() => browser.newContext({ baseURL })));
  const pages = await Promise.all(contexts.map((context) => context.newPage()));

  try {
    await Promise.all(pages.map(async (page, index) => {
      await mockDinerApis(page);
      await page.route("**/api/public/trivia/question-counts**", (route) => route.fulfill({ json: { data: { available: 10, questionCounts: [10] } } }));
      await page.route("**/api/public/trivia/join", (route) => {
        const player = players[index]!;
        return route.fulfill({ json: { data: { roomId, playerId: player.id, nickname: player.nickname, questionCount, phase: "lobby", pollMs: 1_500 } } });
      });
      await page.route(`**/api/public/trivia/${roomId}/start`, (route) => {
        phase = "question";
        return route.fulfill({ json: { data: { startedAt: 1, pollMs: 1_500 } } });
      });
      await page.route(`**/api/public/trivia/${roomId}/answer`, async (route) => {
        const body = JSON.parse(route.request().postData() ?? "{}") as { playerId?: string; qIndex?: number; choice?: number };
        if (body.playerId !== undefined && body.qIndex === questionIndex && body.choice === 0) {
          answerers.add(body.playerId);
          const player = players.find(({ id }) => id === body.playerId);
          if (player !== undefined) player.score += 150;
          if (answerers.size === players.length) phase = "reveal";
        }
        return route.fulfill({ json: { data: { accepted: true, correct: true, score: 150, totalScore: players.find(({ id }) => id === body.playerId)?.score ?? 0 } } });
      });
      await page.route(`**/api/public/trivia/${roomId}/state**`, (route) => {
        const url = new URL(route.request().url());
        const playerId = url.searchParams.get("playerId") ?? "";
        if (phase === "reveal" && revealCompletedAt !== null && Date.now() - revealCompletedAt >= 750) {
          questionIndex += 1;
          phase = questionIndex >= questionCount ? "finished" : "question";
          answerers.clear();
          revealDelivered.clear();
          revealCompletedAt = null;
        }
        const status = phase;
        if (status === "reveal") {
          revealDelivered.add(playerId);
          if (revealDelivered.size === players.length && revealCompletedAt === null) revealCompletedAt = Date.now();
        }
        const question = status === "question" || status === "reveal"
          ? { id: questionIndex + 1, category: "food", difficulty: "easy" as const, question_en: `Four-player question ${questionIndex + 1}`, question_ru: `Four-player question ${questionIndex + 1}`, options_en: ["Option 1", "Option 2", "Option 3", "Option 4"], options_ru: ["Option 1", "Option 2", "Option 3", "Option 4"], ...(status === "reveal" ? { correct_index: 0 } : {}) }
          : null;
        const rankedPlayers = players.map((player, playerIndex) => ({ ...player, totalAnswerMs: (playerIndex + 1) * questionIndex * 100, rank: playerIndex + 1 }));
        const leaderboardEntries = rankedPlayers.map((player) => ({ ...player, date: "2026-12-17" }));
        return route.fulfill({ json: { data: { roomId, table: 5, questionCount, category: null, difficulty: null, status, qIndex: questionIndex, question, phaseElapsedMs: 0, countdownMs: 0, answerCount: answerers.size, answered: status === "reveal" || status === "finished" || answerers.has(playerId), players: rankedPlayers, restaurantLeaderboard: status === "finished" ? { today: leaderboardEntries, allTime: leaderboardEntries } : null, pollMs: 1_500 } } });
      });
      await page.goto(`/r/${slug}?c=ABCD1234`);
      await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
      await page.evaluate(() => { location.hash = "trivia"; });
      await page.getByLabel("Display name (2–20 characters)").fill(playerNames[index]!);
      await page.getByRole("button", { name: "Join table" }).click();
    }));

    await Promise.all(pages.map((page) => expect(page.getByText("10 questions · 4/8 players")).toBeVisible({ timeout: 10_000 })));
    await pages[0]!.getByRole("button", { name: "Start game" }).click();
    for (let question = 1; question <= questionCount; question += 1) {
      await Promise.all(pages.map((page) => expect(page.getByText(`Question ${question} of ${questionCount}`)).toBeVisible({ timeout: 10_000 })));
      await Promise.all(pages.map((page) => page.getByRole("button", { name: "Option 1" }).click()));
      await Promise.all(pages.map((page) => expect(page.locator(".trivia-option.trivia-correct")).toBeVisible({ timeout: 10_000 })));
      if (question < questionCount) {
        await Promise.all(pages.map((page) => expect(page.getByText(`Question ${question + 1} of ${questionCount}`)).toBeVisible({ timeout: 10_000 })));
      }
    }

    await Promise.all(pages.map(async (page, index) => {
      await expect(page.getByRole("heading", { name: "Game over" })).toBeVisible({ timeout: 10_000 });
      await expect(page.locator(".trivia-scoreboard").first().locator("li")).toHaveCount(4);
      await expect(page.locator(".trivia-current-player").first()).toContainText("You");
      await expect(page.locator(".trivia-scoreboard").first()).toContainText(playerNames[index]!);
      await expect(page.getByRole("heading", { name: "Top 10 today" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Top 10 all time" })).toBeVisible();
    }));
    expect(players.map(({ score }) => score)).toEqual(Array(4).fill(questionCount * 150));
  } finally {
    await Promise.allSettled(contexts.map((context) => context.close()));
  }
});

test("diner loading state avoids a large layout shift when the home page appears", async ({ page }) => {
  await page.addInitScript(() => {
    const shifts: number[] = [];
    const observer = new PerformanceObserver((list) => {
      for (const rawEntry of list.getEntries()) {
        const entry = rawEntry as PerformanceEntry & { value: number; hadRecentInput: boolean };
        if (!entry.hadRecentInput) shifts.push(entry.value);
      }
    });
    observer.observe({ type: "layout-shift", buffered: true });
    Object.defineProperty(window, "__layoutShifts", { value: shifts });
  });
  await mockDinerApis(page, 300);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`/r/${slug}`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await page.waitForTimeout(100);

  const cumulativeLayoutShift = await page.evaluate(() =>
    ((window as Window & { __layoutShifts?: number[] }).__layoutShifts ?? []).reduce((total, shift) => total + shift, 0),
  );
  expect(cumulativeLayoutShift).toBeLessThan(0.1);
});

test("diner feature blocks and their page views render on a phone", async ({ page }) => {
  await mockDinerApis(page);
  await page.addInitScript(() => {
    const copied: string[] = [];
    const state = window as Window & { __copiedTexts?: string[]; __forceClipboardFailure?: boolean };
    Object.defineProperty(window, "__copiedTexts", { configurable: true, value: copied });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (value: string) => { if (state.__forceClipboardFailure) throw new Error("Clipboard unavailable"); copied.push(value); } } });
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/r/${slug}?c=ABCD1234`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await expect(page.locator(".restaurant-heading p")).toHaveText("Made for sharing");
  await expect(page.locator(".welcome-message")).toHaveText("Welcome");
  await expect(page.locator(".restaurant-logo")).toHaveAttribute("src", "/img/logo.webp");
  await expect(page.locator(".diner-cover img")).toHaveAttribute("src", "/img/cover.webp");
  await expect(page.locator(".diner-home")).toHaveCSS("background-color", "rgb(14, 26, 43)");
  await expect(page.locator(".feature-row")).toHaveCount(blocks.length);
  await expect(page.locator(".social-icon")).toHaveAttribute("href", "https://instagram.com/auditcafe");
  await expect(page.locator(".contact-button[href^='tel:']")).toHaveCount(1);
  await expect(page.locator(".contact-button[href^='tel:']")).toHaveAttribute("href", "tel:+923001234567");
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/923001234567");
  await expect(page.getByRole("link", { name: "Directions" })).toHaveAttribute("href", "https://maps.google.com/?q=Karachi");
  const footer = page.locator(".diner-footer");
  await expect(footer).toContainText("Powered by Tapnosh");
  await expect(footer.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "#privacy");
  await expect(footer.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "#terms");
  await footer.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
  await expect(page.locator(".full-view-content")).toContainText("No personal information is collected from children");
  await page.locator(".back-button").click();
  await footer.getByRole("link", { name: "Terms" }).click();
  await expect(page.getByRole("heading", { name: "Terms" })).toBeVisible();
  await expect(page.locator(".full-view-content")).toContainText("Tapnosh provides restaurant information");
  await page.locator(".back-button").click();
  const viewerRequests: string[] = [];
  page.on("request", (request) => { if (request.url().includes("photoswipe")) viewerRequests.push(request.url()); });
  expect(viewerRequests).toHaveLength(0);
  await page.locator(".restaurant-image-button").click();
  await expect(page.locator(".pswp")).toBeVisible();
  await expect.poll(() => viewerRequests.length).toBeGreaterThan(0);
  await page.waitForTimeout(400);
  await page.locator(".pswp__button--close").click();
  await expect(page.locator(".pswp")).toBeHidden();
  await page.locator(".diner-cover img").click();
  await expect(page.locator(".pswp")).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator(".pswp__button--close").click();
  await expect(page.locator(".pswp")).toBeHidden();
  await page.locator(".review-feature").click();
  await expect(page.locator("body")).toHaveAttribute("data-opened-url", "https://g.page/r/review");

  await page.getByText("Tell us how we did").click();
  await expect(page.locator(".feedback-form")).toBeVisible();
  await page.getByRole("group", { name: "Your rating" }).getByRole("button", { name: "4 out of 5 stars" }).click();
  await page.getByLabel("Your feedback").fill("The meal was excellent.");
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.locator(".feedback-success")).toContainText("Your feedback has been sent");
  await page.locator(".back-button").click();

  const views = [
    ["wifi", ".wifi-details"], ["menu", ".menu-view"], ["deals", ".deal-card"],
    ["taste", ".taste-question"], ["spin", ".location-card"], ["riddle", ".riddle-card"], ["trivia", ".trivia-content"],
    ["reviews", ".testimonial-card"], ["split", ".split-form"], ["pay", ".payment-view"],
  ] as const;
  for (const [view, selector] of views) {
    await page.evaluate((hash) => { location.hash = hash; }, view);
    await expect(page.locator(selector).first()).toBeVisible();
    if (view === "wifi") {
      await expect(page.locator(".wifi-qr")).toHaveAttribute("src", `/api/public/restaurants/${slug}/wifi.svg`);
      await page.locator(".wifi-row").nth(0).getByRole("button", { name: "Copy" }).click();
      await expect(page.locator(".wifi-row").nth(0).getByRole("button")).toHaveText("Copied");
      await page.locator(".wifi-row").nth(1).getByRole("button", { name: "Copy" }).click();
      await expect(page.locator(".wifi-row").nth(1).getByRole("button")).toHaveText("Copied");
      await expect(page.getByText("Scan with your camera to join (Android)")).toBeVisible();
      await expect(page.getByText("Open your phone's Wi-Fi settings and paste the password.")).toBeVisible();
      const wifiCopies = await page.evaluate(() => (window as Window & { __copiedTexts?: string[] }).__copiedTexts ?? []);
      expect(wifiCopies).toEqual(["Audit-Wifi", "local-only"]);
      await page.evaluate(() => {
        const state = window as Window & { __forceClipboardFailure?: boolean; __fallbackCopied?: string };
        state.__forceClipboardFailure = true;
        Object.defineProperty(document, "execCommand", { configurable: true, value: (command: string) => {
          const active = document.activeElement;
          if (command === "copy" && active instanceof HTMLTextAreaElement) { state.__fallbackCopied = active.value; return true; }
          return false;
        } });
      });
      await page.locator(".wifi-row").nth(0).getByRole("button", { name: "Copy" }).click();
      await expect(page.locator(".wifi-row").nth(0).getByRole("button")).toHaveText("Copied");
      const fallbackCopied = await page.evaluate(() => (window as Window & { __fallbackCopied?: string }).__fallbackCopied);
      expect(fallbackCopied).toBe("Audit-Wifi");
    }
    if (view === "pay") {
      await page.evaluate(() => { (window as Window & { __forceClipboardFailure?: boolean }).__forceClipboardFailure = false; });
      await expect(page.locator(".payment-section")).toHaveCount(3);
      await expect(page.locator(".payment-qr")).toBeVisible();
      await page.locator(".payment-row").nth(2).getByRole("button", { name: "Copy" }).click();
      await expect(page.locator(".payment-row").nth(2).getByRole("button")).toHaveText("Copied");
      const paymentCopies = await page.evaluate(() => (window as Window & { __copiedTexts?: string[] }).__copiedTexts ?? []);
      expect(paymentCopies).toEqual(["Audit-Wifi", "local-only", "123456"]);
      await page.locator(".payment-qr").click();
      await expect(page.locator(".payment-qr")).toHaveClass(/enlarged/);
    }
    if (view === "deals") {
      await expect(page.locator(".deal-card")).toContainText("Lunch offer");
      await expect(page.locator(".deal-card")).toContainText("A meal for two");
      await expect(page.locator(".deal-end-chip")).toContainText("31 Dec");
    }
    if (view === "reviews") {
      await expect(page.locator(".testimonial-card")).toContainText("Lovely meal");
      await expect(page.locator(".testimonial-card")).toContainText("A guest");
      await expect(page.locator(".stars")).toHaveAttribute("aria-label", "5 Rating");
    }
    if (view === "taste") {
      await page.getByRole("button", { name: "Filling", exact: true }).click();
      await page.getByRole("button", { name: "Spicy", exact: true }).click();
      await page.getByRole("button", { name: "Non-vegetarian", exact: true }).click();
      await page.getByRole("button", { name: "Any", exact: true }).click();
      await expect(page.locator(".taste-results h2")).toHaveText("Your top picks");
      await expect(page.locator(".taste-result-card").first()).toContainText("Chicken Karahi");
      await page.getByRole("button", { name: "Surprise me" }).click();
      await expect(page.locator(".taste-results")).toContainText("Surprise me");
      await expect(page.locator(".taste-result-card")).toContainText("Chicken Karahi");
      await page.locator(".taste-results").getByRole("button", { name: "Try again" }).click();
      await expect(page.locator(".taste-results h2")).toHaveText("Your top picks");
      await page.locator(".taste-results").getByRole("button", { name: "Try again" }).click();
      await expect(page.locator(".taste-question")).toBeVisible();
    }
    if (view !== "trivia") await page.locator(".back-button").click();
  }

  await page.evaluate(() => { location.hash = "menu"; });
  await expect(page.locator(".most-loved-section .dish-card")).toContainText("Chicken Karahi");
  await expect(page.locator(".dish-unavailable")).toContainText("Vegetable Rice");
  await expect(page.locator(".heart-chip.hearted").first()).toContainText("5");
  await page.getByRole("searchbox").fill("chicken");
  await expect(page.locator(".dish-card")).toHaveCount(1);
  await page.getByRole("searchbox").fill("");
  const featuredDish = page.locator(".menu-category .dish-card").first();
  const removeHeart = page.waitForResponse((response) => response.url().endsWith("/dishes/dish-1/heart") && response.request().method() === "POST");
  await featuredDish.getByRole("button", { name: "Remove from favourites" }).click();
  expect((await removeHeart).ok()).toBe(true);
  await expect(featuredDish.getByRole("button", { name: "Add to favourites" })).toContainText("4");
  const addHeart = page.waitForResponse((response) => response.url().endsWith("/dishes/dish-1/heart") && response.request().method() === "POST");
  await featuredDish.getByRole("button", { name: "Add to favourites" }).click();
  expect((await addHeart).ok()).toBe(true);
  await expect(featuredDish.getByRole("button", { name: "Remove from favourites" })).toContainText("5");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("tapnosh-favourites:feature-audit") ?? "[]") as string[])).toContain("dish-1");

  await page.evaluate(() => { location.hash = "split"; });
  await page.getByLabel("Bill total (Rs)").fill("1000");
  await expect(page.locator(".split-result")).toContainText("550");
  await page.getByRole("button", { name: "15%", exact: true }).click();
  await page.getByRole("button", { name: "+", exact: true }).click();
  await expect(page.locator(".split-result")).toContainText("Each person pays Rs 384");
  await expect(page.locator(".split-result")).toContainText("Total including tip: Rs 1150");
  await page.evaluate(() => { location.hash = "spin"; });
  await expect(page.locator(".daily-spin-count")).toContainText("2");
  await page.evaluate(() => { location.hash = "riddle"; });
  await expect(page.locator(".streak-chip")).toContainText("2");
  await page.getByRole("button", { name: "Hint" }).click();
  await expect(page.getByText("It tells time.")).toBeVisible();
  await page.getByRole("button", { name: "Clock", exact: true }).click();
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByRole("status")).toContainText("Correct. The clock shows time.");
  await expect(page.locator(".streak-chip")).toContainText("3");

  await page.route(new RegExp(`/api/public/restaurants/${slug}(?:\\?.*)?$`), (route) => route.fulfill({ json: {
    data: { ...dinerConfig.data, restaurant: { ...dinerConfig.data.restaurant, menuMode: "picture" } },
  } }));
  await page.goto(`/r/${slug}?c=ABCD1234&mode=picture#pic_menu`);
  await expect(page.locator(".pic-list-item")).toHaveCount(2);
  await page.locator(".pic-list-item").first().click();
  await expect(page.locator(".pswp")).toBeVisible();
  await expect(page.locator(".pswp__button--close")).toBeVisible();
  await expect(page.locator(".pswp__counter")).toHaveText("1 / 2");
  await page.locator(".pswp__button--arrow--next").click();
  await expect(page.locator(".pswp__counter")).toHaveText("2 / 2");
  await page.locator(".pswp__button--arrow--prev").click();
  await expect(page.locator(".pswp__counter")).toHaveText("1 / 2");
  await page.goBack();
  await expect(page.locator(".pswp")).toBeHidden();
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("100-dish diner menu scrolls, defers offscreen photos, and filters results", async ({ page }) => {
  const starter = menu.dishes[0]!;
  const hundredDishMenu = {
    categories: [
      { id: "mains", nameEn: "Mains", nameRu: "Mains", sort: 0 },
      { id: "desserts", nameEn: "Desserts", nameRu: "Desserts", sort: 1 },
    ],
    dishes: Array.from({ length: 100 }, (_, index) => ({
      ...starter,
      id: `dish-${index + 1}`,
      categoryId: index < 50 ? "mains" : "desserts",
      nameEn: index === 99 ? "Mango Kulfi" : `House dish ${index + 1}`,
      nameRu: index === 99 ? "Mango Kulfi" : `Ghar ka khana ${index + 1}`,
      descriptionEn: `Freshly prepared dish ${index + 1}`,
      descriptionRu: `Taaza dish ${index + 1}`,
      priceRs: 500 + index * 10,
      tags: index < 50 ? ["chicken", "filling"] : ["dessert", "sweet"],
      heartCount: index % 11,
      available: true,
      sort: index,
      photoUrl480: `/img/dishes/${index + 1}.webp`,
      photoUrl960: `/img/dishes/${index + 1}-large.webp`,
    })),
    mostLovedIds: [],
  };
  const requestedDishImages = new Set<string>();
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/img/dishes/")) requestedDishImages.add(url.pathname);
  });
  await mockDinerApis(page, 0, hundredDishMenu);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/r/${slug}?c=ABCD1234`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await page.evaluate(() => { location.hash = "menu"; });
  const cards = page.locator(".menu-category .dish-card");
  await expect(cards).toHaveCount(100);
  await expect(cards.first().locator("img")).toHaveAttribute("loading", "lazy");
  await expect(cards.last().locator("img")).toHaveAttribute("loading", "lazy");
  expect(requestedDishImages.has("/img/dishes/100.webp")).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await cards.last().scrollIntoViewIfNeeded();
  await expect.poll(() => requestedDishImages.has("/img/dishes/100.webp")).toBe(true);
  await page.getByRole("button", { name: "Desserts", exact: true }).click();
  await expect(cards).toHaveCount(50);
  await page.getByRole("searchbox").fill("Mango Kulfi");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Mango Kulfi");
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: "All", exact: true }).click();

  await page.locator(".filter-button").click();
  await page.getByLabel("Favourites only").check();
  await page.getByRole("button", { name: "Show 1 dishes" }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("House dish 1");

  await page.locator(".filter-button").click();
  await page.getByLabel("Favourites only").uncheck();
  await page.getByRole("button", { name: "Filling", exact: true }).click();
  await page.getByLabel("Most loved").selectOption("price_high");
  await page.getByRole("button", { name: "Show 50 dishes" }).click();
  await expect(cards).toHaveCount(50);
  await expect(cards.first()).toContainText("House dish 50");
  await expect(cards.last()).toContainText("House dish 1");

  await page.locator(".filter-button").click();
  await page.getByLabel("Most loved").selectOption("most_loved");
  await page.getByRole("button", { name: "Show 50 dishes" }).click();
  await expect(cards.first()).toContainText("House dish 11");

  await page.locator(".filter-button").click();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await page.getByRole("button", { name: "Show 100 dishes" }).click();
  await expect(cards).toHaveCount(100);
});

test("picture menu responds to touch swipe and pinch gestures", async ({ browser }) => {
  test.setTimeout(90_000);
  const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:8787";
  const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  try {
    await mockDinerApis(page);
    await page.route(new RegExp(`/api/public/restaurants/${slug}(?:\\?.*)?$`), (route) => route.fulfill({ json: {
      data: { ...dinerConfig.data, restaurant: { ...dinerConfig.data.restaurant, menuMode: "picture" } },
    } }));
    await page.goto(`/r/${slug}?c=ABCD1234`);
    await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
    await page.evaluate(() => { location.hash = "pic_menu"; });
    await page.locator(".pic-list-item").first().click();
    await expect(page.locator(".pswp")).toBeVisible();
    await expect(page.locator(".pswp__counter")).toHaveText("1 / 2");
    await page.waitForTimeout(800);

    const image = page.locator('img.pswp__img[alt="Pic menu 1"]');
    const box = await image.boundingBox();
    expect(box).not.toBeNull();
    const y = box!.y + box!.height / 2;
    await cdp.send("Input.synthesizeScrollGesture", { x: Math.round(box!.x + box!.width * 0.8), y: Math.round(y),
      xDistance: -Math.round(box!.width * 0.6), yDistance: 0, speed: 700, gestureSourceType: "touch" });
    await expect(page.locator(".pswp__counter")).toHaveText("2 / 2");

    const zoomBox = await page.locator('img.pswp__img[alt="Pic menu 2"]').boundingBox();
    expect(zoomBox).not.toBeNull();
    const centerX = zoomBox!.x + zoomBox!.width / 2;
    const centerY = zoomBox!.y + zoomBox!.height / 2;
    await cdp.send("Input.synthesizePinchGesture", { x: Math.round(centerX), y: Math.round(centerY), scaleFactor: 2.5,
      relativeSpeed: 800, gestureSourceType: "touch" });
    await expect(page.locator(".pswp")).toHaveClass(/pswp--zoomed-in/);
  } finally {
    await cdp.detach().catch(() => undefined);
    await context.close();
  }
});

test("Daily Spin explains a denied location permission without sending a spin", async ({ page }) => {
  await mockDinerApis(page);
  await page.addInitScript(() => {
    const denied = { code: 1, message: "Permission denied", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError;
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (_success: PositionCallback, error?: PositionErrorCallback) => error?.(denied) } });
  });
  let spinRequests = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/public/spin")) spinRequests += 1; });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/r/${slug}?c=ABCD1234`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await page.evaluate(() => { location.hash = "spin"; });
  await page.getByRole("button", { name: "Allow location" }).click();
  await expect(page.locator(".daily-error")).toContainText("Allow location access to spin");
  expect(spinRequests).toBe(0);
});

for (const scenario of [
  { code: "imprecise", message: "Your location is not precise enough. Try again outdoors." },
  { code: "too_far", message: "You need to be at the restaurant to spin." },
  { code: "closed_now", message: "The restaurant is closed right now." },
  { code: "spin_limit_reached", message: "You have used today's spins." },
]) {
  test(`Daily Spin shows the server ${scenario.code} result`, async ({ page }) => {
    await mockDinerApis(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (success: (position: GeolocationPosition) => void) => success({ coords: { latitude: 24.86, longitude: 67.01, accuracy: 10, altitude: null, altitudeAccuracy: null, heading: null, speed: null, toJSON: () => ({ latitude: 24.86, longitude: 67.01, accuracy: 10 }) }, timestamp: Date.now(), toJSON: () => ({ timestamp: Date.now(), coords: { latitude: 24.86, longitude: 67.01, accuracy: 10 } }) }) } });
    });
    let spinPayload: { restaurant_slug?: string; lat?: number; lng?: number; accuracy_m?: number; turnstile?: string } | null = null;
    await page.route("**/api/public/spin", async (route) => {
      spinPayload = JSON.parse(route.request().postData() ?? "{}") as typeof spinPayload;
      return route.fulfill({ status: 409, json: { error: { code: scenario.code } } });
    });
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/r/${slug}?c=ABCD1234`);
    await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
    await page.evaluate(() => { location.hash = "spin"; });
    await page.getByRole("button", { name: "Allow location" }).click();
    await expect(page.locator(".daily-error")).toHaveText(scenario.message);
    expect(spinPayload).toMatchObject({ restaurant_slug: slug, lat: 24.86, lng: 67.01, accuracy_m: 10, turnstile: "test-turnstile-token" });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".daily-spin-count")).toHaveText("Spins left today: 2");
  });
}

test("Daily Challenge sends allowed location and uses the server streak result", async ({ page }) => {
  await mockDinerApis(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (success: (position: GeolocationPosition) => void) => success({ coords: { latitude: 24.86, longitude: 67.01, accuracy: 10, altitude: null, altitudeAccuracy: null, heading: null, speed: null, toJSON: () => ({ latitude: 24.86, longitude: 67.01, accuracy: 10 }) }, timestamp: Date.now(), toJSON: () => ({ timestamp: Date.now(), coords: { latitude: 24.86, longitude: 67.01, accuracy: 10 } }) }) } });
  });
  let answerPayload: { riddle_id?: number; choice?: number; restaurant_slug?: string; lat?: number; lng?: number; accuracy_m?: number; turnstile?: string } | null = null;
  await page.route("**/api/public/riddle/answer", async (route) => {
    answerPayload = JSON.parse(route.request().postData() ?? "{}") as typeof answerPayload;
    return route.fulfill({ json: { data: { correct: true, correctIndex: 0, explanation_en: "The clock shows time.", explanation_ru: "Soat waqt batati hai.", streak: 3, bestStreak: 4, counted: true } } });
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/r/${slug}?c=ABCD1234`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await page.evaluate(() => { location.hash = "riddle"; });
  await expect(page.locator(".riddle-card")).toBeVisible();
  await page.getByRole("button", { name: "Allow location" }).click();
  await page.getByRole("button", { name: "Clock", exact: true }).click();
  await page.getByRole("button", { name: "Submit answer" }).click();
  await expect(page.getByRole("status")).toContainText("Correct. The clock shows time.");
  await expect(page.locator(".streak-chip")).toContainText("3");
  expect(answerPayload).toMatchObject({ riddle_id: 1, choice: 0, restaurant_slug: slug, lat: 24.86, lng: 67.01, accuracy_m: 10, turnstile: "test-turnstile-token" });
});

test("Daily Spin carries a location check through voucher redemption", async ({ page }) => {
  await mockDinerApis(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (success: (position: GeolocationPosition) => void) => success({ coords: { latitude: 24.86, longitude: 67.01, accuracy: 10, altitude: null, altitudeAccuracy: null, heading: null, speed: null, toJSON: () => ({ latitude: 24.86, longitude: 67.01, accuracy: 10 }) }, timestamp: Date.now(), toJSON: () => ({ timestamp: Date.now(), coords: { latitude: 24.86, longitude: 67.01, accuracy: 10 } }) }) } });
  });
  const expiresAt = Date.now() + 48 * 60 * 60 * 1000;
  let voucherRedeemed = false;
  let spinPayload: { restaurant_slug?: string; lat?: number; lng?: number; accuracy_m?: number; turnstile?: string } | null = null;
  await page.route("**/api/public/vouchers**", (route) => route.fulfill({ json: { data: { vouchers: voucherRedeemed ? [{ id: "voucher-1", code: "ABC123", prizeName: "Free tea", expiresAt, status: "redeemed" }] : [{ id: "voucher-1", code: "ABC123", prizeName: "Free tea", expiresAt, status: "valid" }], spinsLeft: 1 } } }));
  await page.route("**/api/public/spin", async (route) => {
    spinPayload = JSON.parse(route.request().postData() ?? "{}") as typeof spinPayload;
    return route.fulfill({ json: { data: { segments: ["Free tea", "Try again", "Snack", "Try again", "Dessert", "Try again", "Drink", "Try again"], winningIndex: 0, prize: "Free tea", voucher: { id: "voucher-1", code: "ABC123", expires_at: expiresAt }, spinsLeft: 1 } } });
  });
  await page.route("**/api/public/vouchers/voucher-1/redeem", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as { turnstile?: string };
    expect(body.turnstile).toBe("test-turnstile-token");
    voucherRedeemed = true;
    return route.fulfill({ json: { data: { code: "ABC123", prizeName: "Free tea", displayUntil: Date.now() + 600_000 } } });
  });
  page.on("dialog", (dialog) => { void dialog.accept(); });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/r/${slug}?c=ABCD1234`);
  await expect(page.locator(".restaurant-heading h1")).toHaveText("Audit Cafe");
  await page.evaluate(() => { location.hash = "spin"; });
  await page.getByRole("button", { name: "Allow location" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Free tea");
  expect(spinPayload).toMatchObject({ restaurant_slug: slug, lat: 24.86, lng: 67.01, accuracy_m: 10, turnstile: "test-turnstile-token" });
  await page.getByRole("button", { name: "Save voucher" }).click();
  const voucher = page.locator(".voucher-card");
  await expect(voucher).toContainText("Free tea");
  await expect(voucher).toContainText("Expires in 1d 23h");
  await voucher.getByRole("button", { name: "Redeem" }).click();
  await expect(page.locator(".redeem-screen")).toBeVisible();
  await expect(page.locator(".redeem-code")).toHaveText("ABC123");
  await expect(page.locator(".redeem-screen time")).toHaveText(/\d{2}:\d{2}:\d{2}/u);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(voucher).toContainText("Used");
  await expect(voucher.getByRole("button", { name: "Redeem" })).toHaveCount(0);
});
