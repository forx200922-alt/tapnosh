# Tapnosh Build Specification and AI Agent Prompts

Prepared for Craftivance · Version 1.0 · 27 November 2026

## 1. How to use this document

Give your AI coding agent this whole document at the start of every session (save it in the repository as docs/SPEC.md). Build one phase at a time (Section 8) and finish each phase's tests before moving on. Wherever the spec says server-side, that is mandatory: never trust the phone for limits, scores, prizes, time or prices. Section 11 lists open settings that must not block the build.

## 2. Product and locked decisions

### 2.1 What Tapnosh is

Tapnosh supplies NFC cards, one per restaurant table. A diner taps the card (or scans the QR code printed on it) and a mobile page opens with the restaurant's branding, menu and engagement features. One web app has three surfaces: the **Admin** (Craftivance, the owner of the business), the **Restaurant Panel** (one login per customer account) and the public **Diner Page**.

### 2.2 Plans and prices

All amounts are Pakistani rupees (rs). Every price is a setting in the database and is never hard-coded.

| Item | Rule |
| --- | --- |
| Base price | 600 rs per card, compulsory on every plan (core features 480 + service fee 100, rounded). Rises by 100 rs per card every two years. |
| Monthly plan | 600 rs per card per month. No minimum period. Cancel any time; service continues to the end of the paid month. |
| Yearly plan | 12 x 600 = 7,200 rs per card per year, paid upfront. No discount and no incentive. |
| One-time plan | Rare fallback. 10 x monthly = 6,000 rs per card. Basic and Premium packs only (server-heavy features are disabled). Cards belong to the restaurant. Changes done by Craftivance cost 200 rs per request. |
| Packs | Paid once per account, not per card: Basic 300, Premium 800, Advanced 1,000. Packs are independent and can be combined. |
| Free trial | 7 days on a demo card showing the restaurant's own page. After the trial the page is paused unless the first payment is made. The first payment is non-refundable and is taken before the full card set is printed. |
| Grace period | 7 days after the due date, then the page is paused. |
| Card ownership | Cards stay Tapnosh property on monthly and yearly plans. On cancellation the page shows a service-ended message the same day the paid period finishes. |
| Support | Monthly and yearly customers get changes done by Craftivance free within fair use (limit is a setting, default 3 requests per month). Anything an owner can do in the Restaurant Panel is self-service. |

### 2.3 Feature packs

| Pack | Features |
| --- | --- |
| Core (every plan) | Branding (logo, cover photo, restaurant name, tagline, welcome message, daily opening hours, location), 6 social icons and contact details, Google review button, language switch (English / Roman Urdu), the NFC card with QR code, Powered by Tapnosh footer |
| Basic | One-tap Wi-Fi, pic menu (photos of the printed menu), feedback and complaints button (opens WhatsApp or Instagram DM) |
| Premium | Digital menu (categories, dishes, photos, search, filters, best sellers, public hearts, personal favourites), Find Your Taste quiz, Today's deals, testimonials, split bill calculator, payment details (display only), Kids' Corner (4 games), 2 adult games chosen by the owner (from 12) |
| Advanced | Daily spin with vouchers, Daily Challenge (riddle with streak), Table Trivia, all 12 adult games |

Dependencies: Find Your Taste needs the digital menu. When both Basic and Premium are available, the owner chooses whether guests see the Digital Product Menu or Digital Picture Menu. Switching preserves the other menu's content.

### 2.4 Out of scope for version 1

Gallery, panel feedback inbox, digital stamp card, WhatsApp club, coupon codes, gift vouchers, online ordering, payment processing, staff logins, photo wall, native apps, Urdu script (Roman Urdu only).

## 3. Architecture and project rules

### 3.1 Stack

| Part | Choice |
| --- | --- |
| Language | TypeScript, strict mode, everywhere |
| Server | Hono on Cloudflare Workers (one Worker serves the API and the static apps) |
| Database | Cloudflare D1 through Drizzle ORM, with migrations |
| Validation | Zod at every boundary (requests, responses, config) |
| Login | Better Auth with Drizzle on D1 (confirm its username option; if it cannot do username login, use a synthetic internal email per user) |
| Admin and Restaurant Panel | React, Vite, Tailwind CSS |
| Diner Page | Preact (React-compatible), Tailwind CSS, built as a separate small bundle |
| Photos | Cloudflare R2 |
| Bot protection | Cloudflare Turnstile |
| Admin protection | Cloudflare Access as an extra layer on /admin |
| Scheduled jobs | Workers Cron Triggers |
| Tests | Vitest (rules) and Playwright (phone-size end-to-end) |
| Tooling | pnpm, Wrangler, GitHub Actions |

### 3.2 Repository layout

```
tapnosh/
  AGENTS.md
  README.md
  .gitignore
  .gitattributes
  docs/
    SPEC.md
    DESIGN.md
    COLOURS.md
    UX-RULES.md
    SECURITY.md
    reports/
      .gitkeep
  brand/
    README.md
    logo/
      tapnosh-logo.svg
      tapnosh-logo.png
      tapnosh-logo-black.svg
      tapnosh-logo-reversed.svg
      tapnosh-logo-reversed-on-navy.png
    icon/
      tapnosh-icon.svg
      tapnosh-icon-1024.png
      tapnosh-favicon.svg
      tapnosh-favicon-256.png
    source/
      tapnosh-logo-pack.zip
  public/
    brand/
      tapnosh-logo.svg
      tapnosh-logo-reversed.svg
      tapnosh-icon.svg
      tapnosh-favicon.svg
      tapnosh-favicon-256.png
  migrations/
    .gitkeep
  content/
    seed/
      .gitkeep
    colouring/
      .gitkeep
  scripts/
    .gitkeep
  src/
    server/
      admin/
        .gitkeep
      panel/
        .gitkeep
      public/
        .gitkeep
      lib/
        .gitkeep
    admin/
      .gitkeep
    panel/
      .gitkeep
    page/
      games/
        .gitkeep
      features/
        .gitkeep
    shared/
      i18n/
        .gitkeep
      schemas/
        .gitkeep
      types/
        .gitkeep
  tests/
    unit/
      .gitkeep
    e2e/
      .gitkeep
  .github/
    workflows/
      .gitkeep
```

The structure was extended with brand, public, content, scripts and docs/reports.
### 3.3 Environments

Two environments, staging and production, each with its own D1 database, R2 bucket, Turnstile keys and secrets. GitHub Actions runs tests, applies migrations, then deploys. Production deploys only from the main branch.

### 3.4 Addresses

The domain is undecided, so every address is built from one setting, BASE\_URL. Never write a domain in code.

- Card address: BASE\_URL/t/{card\_code}. card\_code is 8 random characters from an alphabet without look-alikes (no 0, O, 1, l, I). The same address is encoded in the QR code.
- /t/{card\_code} looks up the card and redirects to BASE\_URL/r/{slug}?t={table\_number}&c={card\_code}.
- Diner page: /r/{slug}. Restaurant Panel: /panel. Admin: /admin. API: /api/admin, /api/panel, /api/public.
- A paused or ended account still returns the page with status 200 and a friendly paused message (Section 5).

### 3.5 Time

Store every timestamp in UTC. The business day is Asia/Karachi (UTC+5, no daylight saving). One shared function, dayKey(date), returns the day as YYYY-MM-DD in Asia/Karachi. All daily limits (2 spins, 1 riddle) reset when dayKey changes, that is at midnight Pakistan time. Opening hours are compared in Asia/Karachi. Never use the phone's clock for any rule.

### 3.6 Security rules

1. Spin results, location checks, hearts, riddle answers and trivia scores are decided on the server only.
2. Every request body is validated with Zod; every query uses bound parameters.
3. Passwords are hashed by the auth library. Login attempts are limited to 5 failures per username, then a 15 minute lock. Minimum password length 10.
4. Sessions use httpOnly, secure, SameSite=Lax cookies.
5. Public write endpoints require a valid device token and are rate limited. Spin, riddle answer, trivia join and other protected actions also require a Turnstile token. Heart toggles and heart-state reads are exempt from Turnstile by request. The same-origin, rate-limited heart-device bootstrap can issue an anonymous device without Turnstile; the regular device bootstrap and other protected actions retain verification.
6. Chip passwords are encrypted with AES-GCM using a Worker secret (CHIP\_KEY). Revealing one needs the admin to re-enter their password and writes an audit log entry.
7. Uploaded images are checked for type (JPEG, PNG, WebP), size (3 MB after compression) and are never served with executable types.
8. Owners can read and change only rows belonging to their own account (check account\_id on every query).
9. Never log passwords, tokens, chip passwords or coordinates.
10. Daily backup: D1 Time Travel is on, plus a weekly export to R2. Restore must be tested before launch.

### 3.7 Performance and offline

- Diner page first load: initial JavaScript at most 120 KB gzipped; usable within 3 seconds on a slow mobile connection.
- Photos are uploaded in two sizes made in the browser (480 and 960 pixels wide, WebP). The page loads the 480 size in lists and 960 in detail views, with lazy loading.
- Games are separate lazy-loaded chunks. The service worker caches local game chunks and assets; after a successful online load or explicit offline preparation, local games work with no connection. Remote game frames are not part of the offline game experience.
- The first successful online visit prepares the app, local games and public restaurant images for offline use. Restaurant images are saved during preparation only, up to the shared image limit. Other images remain excluded. Image responses use `no-store` where Tapnosh controls the response. Missing images use colours and emoji fallbacks. YouTube thumbnails and playback require an internet connection.
- The menu loads in one request and search, filters and favourites run in the browser.

### 3.8 Privacy

- A device is identified by a random 128-bit token kept in a cookie, localStorage and IndexedDB. The server stores only a hash of it.
- Location is used only to compute a pass or fail. Never store coordinates or accuracy. Store only the pass or fail result.
- Tapnosh collects no personal data about children. Kids' games have no ads or outside links. Cartoons use YouTube thumbnails and a privacy-enhanced player loaded after a tap. YouTube may process data under its own policies.
- A Privacy and Terms page is linked from the footer of the diner page.

### 3.9 AGENTS.md (rules file for the agent)

```
Rules for every session
- Read docs/SPEC.md before changing anything. Build only the current phase.
- TypeScript strict. No any. Zod at every boundary.
- All limits, prices, radii, times and prize rules come from the server and from src/shared/constants.ts or the settings table.
- Time: only the shared time helpers. Business day is Asia/Karachi.
- No user-visible text in code: every label is an i18n key with English and Roman Urdu values.
- Every schema change is a new migration. Never edit an applied migration.
- Every rule (spin limit, distance, daily reset, status computation, scoring) has a unit test.
- Never store coordinates. Never trust the client for limits or results.
- Keep the diner page bundle within the performance budget; report the size after each phase.
- Small commits. Explain what changed and how to test it.
```

## 4. Data model

All ids are text (ULID). All tables have created\_at (UTC). Columns marked json hold validated JSON.

**accounts** (the paying customer): id, business\_name, owner\_name, owner\_phone, plan (monthly, yearly, onetime), status (trial, active, unpaid, paused, cancelled), trial\_ends\_at, started\_at, paid\_until (date or null), grace\_days (default 7), pack\_basic, pack\_premium, pack\_advanced (0 or 1), notes, leave\_reason.

**payments**: id, account\_id, kind (first, renewal, pack, onetime, change\_fee, complimentary), pack\_key, plan\_at\_payment, amount\_rs, paid\_on, covers\_from, covers\_to, note, voided\_at, void\_reason, created\_at, updated\_at. Payment rows are never deleted.

**users** (Better Auth tables plus): role (admin or owner), account\_id (null for admin), username (unique).

**restaurants** (one per branch; an account can have several): id, account\_id, name, slug (unique), tagline, welcome\_message, address, lat, lng, radius\_m (default 100), logo\_key, cover\_key, theme json (background, button, accent), default\_language, google\_review\_url, social json (up to 6 items: platform, url), contact json (phone, whatsapp, email, map\_url), wifi\_name, wifi\_password, hours json (7 days: closed flag, open, close), feedback\_channel (whatsapp or instagram), feedback\_target, games\_enabled json (list of up to 2 adult game keys for Premium), blocks json (ordered list of block key and enabled flag).

**cards**: id, code (unique), restaurant\_id, table\_number, chip\_type, write\_protected, chip\_password\_enc, status (active, retired), notes. The New Cards form shows owner name, phone and company by reading the linked account.

**pic\_menu\_images**: id, restaurant\_id, key\_480, key\_960, sort.

**menu\_categories**: id, restaurant\_id, name\_en, name\_ru, sort.

**dishes**: id, restaurant\_id, category\_id, name\_en, name\_ru, description\_en, description\_ru, price\_rs (integer), photo\_key\_480, photo\_key\_960, tags json (subset of the fixed tag list), best\_seller, available, sort.

Fixed tag list: vegetarian, spicy, sweet, light, filling, chicken, beef, seafood, drink, dessert.

**devices**: id, token\_hash (unique), first\_seen, last\_seen.

**dish\_hearts**: dish\_id, device\_id, unique together.

**testimonials**: id, restaurant\_id, author\_name, text, rating (1 to 5, optional), visible, sort.

**deals**: id, restaurant\_id, title, text, photo\_key, starts\_on, ends\_on, active.

**payment\_details**: restaurant\_id, bank\_name, account\_title, account\_number, iban, easypaisa\_number, jazzcash\_number, qr\_key.

**spin\_prizes**: id, restaurant\_id, name, weight (integer), daily\_cap (integer or null), is\_try\_again, active, sort.

**spin\_plays**: id, restaurant\_id, device\_id, day\_key, prize\_id, voucher\_id (null when try again). Index on restaurant\_id, device\_id, day\_key.

**vouchers**: id, restaurant\_id, device\_id, prize\_id, code (6 characters), won\_at, expires\_at (won\_at plus 48 hours), redeemed\_at, status (valid, redeemed, expired).

**riddles**: id (1 to N), question\_en, question\_ru, options\_en json (4), options\_ru json (4), correct\_index, hint\_en, hint\_ru, explanation\_en, explanation\_ru.

**riddle\_attempts**: device\_id, day\_key, riddle\_id, chosen\_index, correct, at\_restaurant (0 or 1). Unique on device\_id and day\_key.

**streaks**: device\_id (unique), current\_streak, best\_streak, last\_counted\_day.

**trivia\_questions**: id, category, difficulty, question\_en, question\_ru, options\_en json (4), options\_ru json (4), correct\_index.

**trivia\_rooms**: id, restaurant\_id, table\_number, status (lobby, playing, finished), question\_ids json (10), started\_at, expires\_at (created plus 2 hours).

**trivia\_players**: id, room\_id, device\_id, nickname, score. **trivia\_answers**: room\_id, player\_id, q\_index, choice, answered\_ms, correct (unique on player and q\_index).

**events**: id, restaurant\_id, card\_id, device\_id, type (tap, page\_open, menu\_open, heart, quiz\_done, deal\_view, spin, riddle, trivia\_start, game\_play), meta json.

**audit\_log**: id, actor\_id, action, entity, details json.

**settings**: key, value json. Holds the price list, fair-use limit, grace days, most-loved thresholds and the streak gap.

## 5. Design specification

### 5.1 Brand tokens

Used by the Admin, the Restaurant Panel and the Powered by Tapnosh footer. The colour values are estimates read from the logo; replace them with the exact values from the logo file.

| Token | Value | Use |
| --- | --- | --- |
| navy | #0F1B2B | Sidebar, dark surfaces, headings on light |
| gold | #D99A2B | Accent, primary buttons, links |
| gold-soft | #F0B54D | Highlights and icon accents |
| cream | #FAF7F0 | Page background in the panels |
| white | #FFFFFF | Cards |
| ink-muted | #5B6573 | Secondary text |
| line | #E4E0D6 | Borders |
| success / warning / danger | #1F8A5B / #C77700 / #C0392B | Status colours |

- **Typography:** Poppins for headings (600) and buttons (500); Inter for body text (400 and 500). Sizes 12, 14, 16, 18, 22, 28 px. Body 16 px on the diner page, 14 px in admin tables. Line height 1.4. Self-host the fonts as latin WOFF2 subsets; do not load them from an outside server.
- **Spacing:** 4, 8, 12, 16, 24, 32 px. **Radius:** 8 (inputs), 16 (cards), 999 (pills). **Shadow:** 0 2px 8px rgba(15,27,43,0.08).
- **Motion:** 150 to 250 ms ease-out; respect prefers-reduced-motion.
- **Accessibility:** touch targets at least 44 x 44 px; text contrast at least 4.5:1 (3:1 for large text); focus ring 2 px gold.
- **Logo:** icon 40 px in the sidebar, full logo on the login screen, and in the diner footer a 12 px muted line reading Powered by Tapnosh with the small icon.

### 5.2 Diner page theme (per restaurant)

The Admin chooses three colours for each restaurant: background, button and accent. Defaults: navy, gold, gold-soft. The code derives the rest: surface (background lightened or darkened by 6 percent), text (black or white, whichever has more contrast on the background), button text (same rule on the button colour) and muted text (text at 70 percent). The Website tab shows a live phone preview and a contrast warning when text on the background or button text is below 4.5:1, and refuses to save below 3:1. The diner page uses Poppins for the restaurant name and block titles and Inter for everything else.

### 5.3 Diner page screens

Phones 360 to 430 px wide, portrait, one column. On wider screens the content stays 480 px wide and centred. The page background is the theme background. Every block opens a full-screen view that slides in from the right (200 ms) with a top bar: back arrow (44 px), title, and the language pill. There is no bottom navigation. Views use plain hash names (#menu, #deals, #taste, #spin, #riddle, #trivia, #games, #kids, #reviews, #split, #pay, #wifi) so the phone's back button works.

**S1 Home (from the wireframe)**

- Cover photo: full width, 200 px high, object-fit cover. Shimmer skeleton while loading. No cover set: gradient from background to accent.
- Language pill: top right over the cover, 32 px high, dark translucent background, shows EN or RU (Roman Urdu).
- Logo: circle 88 px, 4 px border in the background colour, overlapping the cover bottom by 44 px, 16 px from the left. No logo: first letter of the name.
- Name: Poppins 22 px, 600, right of the logo, maximum 2 lines. Tagline: 14 px muted, maximum 2 lines.
- Open status chip: Open now until 11:00 PM (green) or Closed, opens at 12:00 PM (muted), computed from the hours in Asia/Karachi.
- Welcome message: 14 px paragraph under the header row, 16 px side margin, maximum 160 characters.
- Contact and social bar (full width card, radius 16): a row of up to 6 social icons (40 px circles) and a row with Call, WhatsApp and Directions buttons (icon and label, 44 px high). Icons are an inline SVG set.
- Feature blocks (the All features area): vertical stack, 12 px gap. Each block is a card (radius 16, minimum height 64, padding 16) with an icon in a 44 px accent circle, title 16 px 600, subtitle 12 px muted and a right chevron. The Google review block uses the button colour fill. Only enabled blocks are shown, in the order stored in restaurants.blocks.
- Footer: Powered by Tapnosh, Privacy and Terms link, 24 px top margin, safe-area padding at the bottom.

Default block order, with icon names (lucide) and subtitles: Google review (star, Leave us a review), Wi-Fi (wifi, Free Wi-Fi password), Menu (utensils, See our menu), Today's deals (tag, Offers today), Find Your Taste (sparkles, Not sure what to eat?), Daily spin (gift, Spin to win), Daily Challenge (brain, Today's riddle), Table Trivia (users, Play with your table), Games (gamepad-2, Pass the time), Kids' Corner (smile, Fun for little ones), Testimonials (message-circle, What guests say), Split bill (calculator, Share the bill), Payment details (wallet, Pay by bank or wallet), Feedback (message-square, Tell us how we did).

States for every screen: loading skeleton, friendly error with Retry, and an offline banner reading You are offline. Games still work.

**S3 Wi-Fi.** Network name row and password row (monospaced), each with a Copy button and a Copied toast. Below, a white 200 px QR card with the Wi-Fi string (WIFI:T:WPA;S:name;P:password;;) and the caption Scan with your camera to join (Android). Also the note Open your phone's Wi-Fi settings and paste the password.

**S4 Pic menu.** A vertical list of images. Tapping one opens a full-screen viewer with pinch zoom, swipe between pages and a page counter.

**S5 Digital menu (from the wireframe)**

- Sticky header: heading Food Categories (16 px 600), then a horizontally scrolling row of pills (height 40, horizontal padding 16, radius 999). First pill All. Selected pill uses the button colour; others use surface with a 1 px line.
- Search field under the pills: height 44, radius 22, search icon, placeholder Search, clear button, 150 ms debounce. To its right a 44 px Filter button.
- Filter bottom sheet: Vegetarian toggle, Spicy toggle, tag chips (multi-select), Sort (Default, Price low to high, Price high to low, Most loved), Favourites only toggle, buttons Reset and Show N dishes.
- Grid: 2 columns, 12 px gap, 16 px outer padding. When All is selected, show a category heading row before each category's cards.
- Dish card: aspect ratio 3:4, radius 16, photo full bleed. A gradient from transparent to rgba(0,0,0,0.75) covers the lower 50 percent. White text: name 16 px 600 (one line, ellipsis), description 12 px (two lines, with a small chevron-down), price 15 px 700 shown as Rs 450. Heart chip top right: 32 px high white pill at 90 percent opacity, heart icon 18 px (outline, filled red when this device has hearted it) and the count.
- Badges top left: Best seller (accent fill) and Most loved (heart icon). Sold out: photo at 60 percent greyscale with a centred Sold out pill. No photo: surface colour with a category icon.
- Tapping a card or its chevron opens the dish detail bottom sheet (full height): 4:3 photo (960 size), name 22 px, price, tag chips, full description, a large heart button with count, and Close. The heart chip on the card toggles without opening the sheet.
- Empty state: No dishes found, with a Reset filters button.

**S6 Find Your Taste.** Full screen with 4 progress dots. Each question shows a 22 px title and a 2 x 2 grid of answer cards (minimum height 88, radius 16, icon and label); choosing one advances after 250 ms; a back arrow goes to the previous question. Result screen: title Your top picks, three full-width dish cards, a Closest matches note when answers were relaxed, and two buttons: Try again (secondary) and Surprise me (primary).

**S7 Today's deals.** A list of active deal cards: optional 16:9 photo, title 18 px 600, text 14 px, and an end chip (Ends 30 Nov or Today only). The block is hidden when no deal is active.

**S8 Testimonials.** Cards with the quote (14 px), the name (12 px muted) and stars if a rating exists. Hidden when there are none.

**S9 Split bill.** Bill total field (numeric keypad), tip chips (0, 5, 10, 15, Custom), a people stepper (1 to 20, 44 px buttons) and a result card: Each person pays Rs X (28 px 700), with the total including tip below and a Copy button. Amounts are rounded up to the next whole rupee.

**S10 Payment details.** Sections for Bank transfer (bank, account title, account number, IBAN), Easypaisa and JazzCash, each field with a Copy button, and a payment QR image that enlarges on tap. Footer note: Please check the account name before you send money.

**S11 Kids' Corner.** A 2 x 2 grid of large game tiles (Colouring, Memory match, Puzzle, Doodle). A Cartoons card appears when the central admin list contains active, available videos. The card opens a thumbnail grid and loads one privacy-enhanced YouTube player only after a tap. Cartoons require an internet connection. Games are full screen with large controls, sound off by default (toggle), and New game and Home buttons 56 px high.

**S12 Games hub.** 2 x 2 tiles for the enabled adult games, each showing the best score kept on the phone.

**S13 Daily Spin.** Header with the line Spins left today: 2. A permission card first: We use your location only to check you are at the restaurant. We do not store it. with an Allow location button. The wheel is an SVG, 300 px, 8 segments alternating accent and surface colours with labels, and a fixed pointer at the top. A full-width Spin button (56 px). Each server error code has its own plain message and a Try again button. The result modal shows the prize and a Save voucher button. A Vouchers list shows cards with the prize, Expires in 1 d 4 h, and a Redeem button; used vouchers are greyed and marked Used.

**Redeem screen.** Full screen navy. Prize name 28 px 700, a live clock (HH:MM:SS, 40 px), an animated moving gradient band so a screenshot is obvious, the 6 character code, a 10 minute countdown ring and the line Show this screen to the staff, plus a Done button.

**S14 Daily Challenge.** Header with a streak chip (Streak 3). A question card (18 px 600), four option buttons (56 px), and a Hint link that reveals the hint. After answering: the chosen option turns green or red, the explanation appears, and the line Come back tomorrow for a new riddle. A collapsed Yesterday's answer card. When the location is not verified: Play anywhere. Your streak counts when you play at the restaurant. with an Allow location button.

**S15 Table Trivia.** Lobby: title Table 5, player chips with unique 2–20 character profanity-filtered nicknames, question-count/category/difficulty settings, Start game, Play solo, and the hint Others at your table can tap the card or scan the QR code to join. Question screen: a full-width timer bar (20 seconds, shrinking), question 20 px 600, four answer buttons, and a counter of how many players have answered. Reveal screen (4 seconds): correct option highlighted and a mini scoreboard. End screen: podium, the full list, restaurant top 10 today and all time with the current player highlighted, and Play again.

**S16 Paused page.** Restaurant name if known and the message This page is taking a short break. Please ask a team member for the menu. No features. Footer as usual.

**S17 Language.** English and Roman Urdu. The choice is stored on the phone and applies immediately. Dish and category names use the \_ru fields when Roman Urdu is chosen and fall back to English when empty.

### 5.4 Admin and Restaurant Panel design

- **Layout:** cream background, white cards, navy sidebar (240 px) on desktop with a gold active item. On phones the sidebar becomes a bottom tab bar of at most 5 items. The Restaurant Panel is mobile-first because owners use phones.
- **Tables:** 14 px text, 48 px rows, sticky header, cream hover. Status chips (pill, 12 px 600): trial gold-soft, active success, unpaid warning, paused danger, cancelled grey.
- **Forms:** one column, labels above, helper text 12 px, inline validation. Primary button gold with navy text, secondary outlined, destructive red with a confirmation dialog (deleting an account needs the business name typed).
- **Feedback:** toasts bottom right; empty states with an icon, one line and one action; skeletons while loading.
- **Admin screens:** Login, Dashboard, Restaurants (list with search and status filter; detail tabs Overview, Billing, Page, Cards), Cards, New Cards, Settings (prices and constants), Audit log.
- **Admin Dashboard tiles:** Cards created, Active cards, Accounts paid, Accounts unpaid, In trial, Paused, plus a Due in the next 7 days list.
- **Restaurant Panel screens:** Login, Home (7 day stats and Most loved dishes), Menu (categories and dishes with drag reorder and an inline availability switch), Dish form (photo upload cropped to 4:3, names in English and Roman Urdu, description, price, tag chips, best seller and available switches), Deals, Testimonials, Wi-Fi and hours, Payment details, Spin prizes (Advanced only), Account (change password, read-only plan and packs). Items for packs the account does not own show a locked card: Available in Premium. Contact Tapnosh.

## 6. Function specification, part A: accounts, admin, panel and public page

### 6.1 Conventions

- JSON API. Success: { data }. Failure: { error: { code, message } } with the right HTTP status. Codes are snake\_case; the client maps each code to an i18n message.
- Lists use page and page\_size (default 25, maximum 100).
- Roles: admin, owner, public. Middleware requireRole checks the session; owner routes always filter by the session's account\_id.
- A feature endpoint returns 403 pack\_required when the account does not own the pack and 403 server\_features\_disabled when the plan is one-time or the page is not live.

### 6.2 Auth

- POST /api/auth/login { username, password } sets the session cookie. Errors: 401 invalid\_credentials, 429 too\_many\_attempts.
- POST /api/auth/logout. POST /api/panel/password { current, new } (minimum 10 characters).
- POST /api/admin/accounts/:id/reset-password returns a temporary password once; the owner must change it at the next login. There is no email reset.

### 6.3 Account status: computeStatus(account, todayKey)

Rules, in order:

1. cancelled stays cancelled.
2. If the plan is monthly or yearly and paid\_until is set: today <= paid\_until gives active; today <= paid\_until + grace\_days gives unpaid (page still live); otherwise paused.
3. If the plan is onetime and a non-voided onetime payment exists: active, with server features disabled (check before the rules below).
4. If there is no payment yet: today <= trial\_ends\_at gives trial; otherwise paused. A one-time plan with no non-voided onetime payment follows this rule.

It returns { status, pageLive (trial, active or unpaid), serverFeaturesEnabled (pageLive and the plan is not onetime) }. A cron job at 00:05 Asia/Karachi stores the status for every account, and the public page endpoint also calls the function on every read, so a stale cron never keeps a page live wrongly.

### 6.4 Admin: accounts and payments

- **createAccount** { business\_name, owner\_name, owner\_phone, plan, packs: [{ pack, amount\_rs, paid\_on, note }], notes, trial\_days?, first\_payment? }: starts a trial (trial\_ends\_at = today + trial\_days, default 7) and creates the owner user with a username generated from the business name and a temporary password. Each pack entry is a payment row in the same transaction; amount 0 requires a note. `first_payment` may contain { kind: first or onetime, amount_rs, paid_on } and is recorded atomically with account creation. Status is always computed from trial_ends_at, paid_until and plan; no flag may bypass computeStatus.
- **updateAccount**. Pack flags are never directly set. **grantPack** adds a pack payment; **revokePack** voids that payment row.
- **changePlan** { account\_id, plan, payment? }: the only action that changes `accounts.plan`. It may record a payment in the same transaction and writes an audit row with the old and new plans. A payment row never changes the account plan.
- **recordPayment** { account\_id, kind, amount\_rs, paid\_on, note }. For first or renewal: covers\_from = the later of paid\_until + 1 day and paid\_on; covers\_to = covers\_from + 1 month (monthly) or + 1 year (yearly), using calendar overflow when the target day does not exist; `plan_at_payment` records the plan used. For pack: the request also requires `pack` (basic, premium or advanced); amount 0 requires a note. For onetime: the account plan must already be onetime, otherwise return `plan_mismatch`; it does not change the plan or paid_until. A complimentary payment has amount 0, requires an admin-entered `covers_to` and a note, and is active through that date, then unpaid and paused after the normal grace period.
- Every payment create, edit or void recomputes the account in the same transaction, using non-voided payment rows only. Rebuild pack flags and coverage in `paid_on` order. First and renewal periods use `plan_at_payment`; complimentary periods use their entered `covers_to`. Editing changes only `amount_rs`, `paid_on` and `note`, never `kind`; change kind by voiding and recording a new payment. Rows are never deleted. Voiding an onetime payment is allowed and leaves the plan unchanged. Every change writes an audit\_log row.
- **cancelAccount** { leave\_reason }: the account stays active until paid\_until, then the cron sets cancelled. One-time accounts cannot be cancelled. The leave\_reason is shown on the account record.
- **GET /api/admin/dashboard** returns cards\_total, cards\_active, accounts\_by\_status, paid\_count (status active), unpaid\_count (status unpaid), paused\_count, trials\_count and the due\_next\_7\_days list.

### 6.5 Admin: restaurants and the Website tab

- **createRestaurant** { account\_id, name, address, location }: the slug is made from the name (lowercase, hyphens, numeric suffix if taken). Location accepts a pasted Google Maps link or lat and lng (latitude -90 to 90, longitude -180 to 180).
- **updateRestaurantPage** validations: name 1 to 60 characters; tagline up to 80; welcome message up to 160; hours per day are closed or open and close times (a close earlier than the open means after midnight); up to 6 social items with platform in instagram, facebook, tiktok, whatsapp, youtube, website and an https url; phone numbers are normalised (03xx becomes +923xx); google\_review\_url must be an https link on google.com or g.page; radius\_m 30 to 500; theme colours are 6 digit hex.
- **updateBlocks**: the server drops any block key the account's packs do not allow and stores the order.
- **Image upload** POST /api/admin/uploads and /api/panel/uploads: multipart with two files (w480 and w960) and a kind (logo, cover, dish, deal, pic\_menu, payment\_qr). The server checks the type (JPEG, PNG, WebP) and the size (3 MB per file), stores them in R2 as restaurants/{id}/{kind}/{ulid}-{480 or 960}.webp, deletes the previous keys when replacing, and returns the keys. Images are served from BASE\_URL/img/{key} with immutable caching.
- **prepareImage(file, kind)** in the browser: resizes to 480 and 960 px wide (cover: 960 and 1440), converts to WebP at quality 0.8 and strips EXIF data.

### 6.6 Admin: cards

- **createCards** { restaurant\_id, tables: list of table numbers or a count }: for each, a unique code (retry on collision), chip\_type (default NTAG213), write\_protected true, and a random 8 hex character chip password stored encrypted.
- **exportProgrammingSheet**: CSV with code, url, table, chip\_password for the NFC writing app. Requires the admin's password again and writes an audit entry.
- **QR code** GET /api/admin/cards/:id/qr.svg generates the QR code for the card address on the server.
- **reassignCard** { card\_id, restaurant\_id, table\_number }: because the card code points to a restaurant in the database, a returned card can be given to a new restaurant without rewriting the chip.
- **setCardStatus** (active or retired). The list filters by restaurant, status and search text (code or table).

### 6.7 Public: page, menu and events

- **GET /api/public/restaurants/:slug?t=&c=** returns the restaurant config for enabled blocks only (branding, hours, theme, image urls, social, contact, Google review link, blocks, Wi-Fi if enabled, pic menu, feedback link, enabled games, hasActiveDeals) plus status and serverFeatures. It never returns billing data, chip data or content of packs the account does not own. If the page is not live it returns { status: paused } only. Cache-Control: public, max-age=60.
- **GET /api/public/restaurants/:slug/menu** returns categories, dishes, heart counts and the ids of the most loved dishes (cached 60 seconds). **POST /api/public/hearts/mine** returns the dish ids this device has hearted.
- **POST /api/public/device** issues a device token if none is valid and returns it; middleware turns the token into a device id.
- **POST /api/public/events** { restaurant\_slug, card\_code, type, meta }: the type must be in the allowed list; page\_open is de-duplicated per device per 30 minutes; limit 60 per minute per device. The server records a tap event itself when /t/{code} is opened (once per 5 minutes per device).

### 6.8 Restaurant Panel functions

All require the owner role and are scoped to the account. When the account has several restaurants, a branch selector appears in the header.

- **Website:** owners can edit restaurant branding, description, address, prize radius, theme and available feature blocks, and upload a logo or cover. Apply the same validation and pack rules as the Admin Website tab.
- **Menu display:** owners select Digital Picture Menu or Digital Product Menu when entitled. Switching retains both menus. Product dishes may reference up to eight related dishes from the same restaurant.

- **Menu:** createCategory, updateCategory, reorderCategories, deleteCategory (refused while it holds dishes), createDish, updateDish, deleteDish, reorderDishes, setAvailability (one tap), setBestSeller. Validation: price is an integer from 1 to 100000; name up to 60 characters; description up to 200; tags from the fixed list, at most 6; at most 300 dishes per restaurant.
- **Pic menu:** add, remove and reorder images, at most 12 (Basic pack).
- **Hours and Wi-Fi:** updateHours; updateWifi (name up to 32 characters, password up to 63).
- **Payment details:** updatePaymentDetails with field validation; the last changed time is shown.
- **Testimonials:** create, update, hide, delete; at most 30; text up to 280 characters.
- **Deals:** create, update, switch off, delete. A deal is live when active is true and starts\_on <= today <= ends\_on (dayKey). At most 10 live deals.
- **Spin prizes** (Advanced): create, update, delete; at most 8 active prizes; weight 1 to 100; daily\_cap 1 to 200 or unlimited. The system keeps at least one try-again prize (it adds a default one if none exists). The form shows each prize's probability (weight divided by the total) and warns when real prizes total more than 60 percent.
- **Stats:** GET /api/panel/stats?range=7 or 30 returns card taps, page opens, unique devices, menu opens, quiz completions, spins, vouchers won, vouchers redeemed, riddle plays, trivia games, the top 5 most loved dishes, and a per-day series of taps.
- **Account:** change password; read-only plan, packs and paid\_until.

## 7. Function specification, part B: diner features

### 7.1 Shared helpers (in src/shared, all with unit tests)

- **dayKey(date)** returns YYYY-MM-DD in Asia/Karachi. **dayNumber(dayKey)** returns the number of days since 2026-01-01.
- **haversineMeters(lat1, lng1, lat2, lng2)** returns the distance in metres.
- **checkLocation(restaurant, lat, lng, accuracy\_m)** returns one of: ok, imprecise (accuracy worse than 100 m), too\_far (distance greater than the restaurant's radius\_m, default 100). The client reports location\_denied itself when the permission is refused. Coordinates are never stored or logged.
- **verifyTurnstile(token, ip)** calls Cloudflare's verification endpoint and returns true or false.
- **weightedPick(items)** uses crypto.getRandomValues, never Math.random.
- **Device token:** the server issues a random 128-bit token; the client keeps it in a cookie, localStorage and IndexedDB and restores any copy that is missing. The server stores only a hash.
- **Error codes:** invalid\_credentials, too\_many\_attempts, pack\_required, server\_features\_disabled, page\_not\_live, turnstile\_failed, rate\_limited, closed\_now, spin\_limit\_reached, imprecise, too\_far, already\_answered, voucher\_expired, voucher\_used, room\_full, room\_not\_found, invalid\_state.

### 7.2 Digital menu, search and filters (in the browser)

- **normalise(text):** lower case, remove accents, collapse spaces.
- **Search:** every word typed must match the start of a word in the dish name, description, category name or tags.
- **Filters:** tags combine with AND; sort options are Default (admin order), Price low to high, Price high to low, Most loved (hearts descending).
- **Favourites:** the dish ids returned by the server for this device, kept also in localStorage so the filter works offline.

### 7.3 Hearts

**POST /api/public/dishes/:id/heart** toggles this device's heart. Checks: the dish exists, the restaurant page is live, the Premium pack is owned, rate limit 30 per minute per device, Turnstile verified once per session. It inserts or deletes the dish\_hearts row and returns { hearted, count }. **Most loved:** the 3 dishes with the most hearts, each with at least 5 hearts (both numbers are settings).

### 7.4 Find Your Taste: recommend(dishes, answers, heartCounts)

A pure function with unit tests. It uses only available dishes. Answers: mood (light, filling, sweet, drink), spice (mild, medium, spicy, any), diet (vegetarian, non-vegetarian, any), budget (low, medium, high, any).

1. **Question options** are hidden when no dish could match them (for example no spicy dish means the spice question is skipped).
2. **Hard rules:** diet vegetarian requires the vegetarian tag; non-vegetarian requires chicken, beef or seafood; spice mild excludes spicy; spice spicy requires spicy. Dishes tagged drink are excluded unless mood is drink; dishes tagged dessert are excluded unless mood is sweet. Mood light needs the light tag, filling needs filling, sweet needs sweet or dessert, drink needs drink.
3. **Budget bands** are the thirds of the available dish prices: low is at or below the 33rd percentile, high is at or above the 67th, medium is between.
4. **Score:** mood +3, spice +2, diet +2, budget +1, best seller +0.5, plus hearts divided by the highest heart count times 0.5.
5. **Relaxing:** if fewer than 3 dishes pass, drop budget first, then spice, then mood. Diet is never relaxed. The result lists which answers were relaxed so the screen can show Closest matches.
6. Return the top 3 by score. **Surprise me** picks one random dish that passes the hard rules. Record a quiz\_done event.

### 7.5 Daily spin (server)

**POST /api/public/spin** { restaurant\_slug, lat, lng, accuracy\_m, turnstile }. Checks in this order, each with its error code:

1. Turnstile passes (turnstile\_failed). 2. Valid device token. 3. Page is live and server features are enabled (page\_not\_live, server\_features\_disabled). 4. Advanced pack owned (pack\_required). 5. The restaurant is open now, using hours in Asia/Karachi (closed\_now). 6. This device has fewer than 2 spin\_plays for this restaurant for today's dayKey (spin\_limit\_reached). 7. checkLocation returns ok (imprecise or too\_far).

Prize selection: load the active prizes. For each real prize that has a daily\_cap, count today's wins and drop the prize if it is used up. Pick with weightedPick over the remaining weights (try-again prizes included). Record the play and the voucher in one D1 batch. The cap check is part of the insert (INSERT ... SELECT only while the count is below the cap) so two simultaneous spins cannot both win the last prize; if no row is inserted, fall back to a try-again result.

**Wheel:** buildWheel(prizes) fills 8 slots: each real prize takes one slot (at most 5) and try-again prizes fill the rest, alternating so no two real prizes sit together. The server returns the 8 labels and the winning slot index; the client only animates to that slot. Response: { segments, winningIndex, prize, voucher: { id, code, expires\_at } or null, spinsLeft }.

**Vouchers:** the code is 6 characters from the no look-alike alphabet; expires\_at is won\_at plus 48 hours. **GET /api/public/vouchers?restaurant\_slug** lists this device's vouchers, with status computed on read (valid, redeemed, expired). **POST /api/public/vouchers/:id/redeem** checks that the device owns the voucher, it is valid and not expired, then sets redeemed\_at and returns { code, prizeName, redeemedAt, displayUntil } where displayUntil is 10 minutes later. Redeeming is final; the client asks for confirmation first (Only tap Redeem when you are with the staff).

### 7.6 Daily Challenge (riddle)

- **GET /api/public/riddle/today?restaurant_slug&c** returns an active riddle without the correct index, plus this device's attempt, any riddle attempted yesterday, and the device's streak. The server records each shown riddle and keeps the same daily selection after refresh. It skips riddles already shown to the device or at the resolved active card's restaurant table.
- If the active bank has no unseen riddles, return `riddle_bank_empty`; show a friendly message and offer a restart. **POST /api/public/riddle/restart** requires the device and Turnstile, resolves the table from the card code, and clears the exhausted device/table deck only after the bank is exhausted.
- **POST /api/public/riddle/answer** { riddle_id, choice, restaurant\_slug, lat, lng, accuracy\_m, turnstile }: the id must have been served to this device today; one attempt per device per day (`already_answered`). `at_restaurant` is true when the restaurant page is live, the Advanced pack is owned and `checkLocation` is ok; location is optional, so the riddle can be played anywhere.
- **Streak:** only when at\_restaurant. If last\_counted\_day is empty or more than STREAK\_MAX\_GAP\_DAYS ago (setting, default 7), current becomes 1. If it is the same day, nothing changes. Otherwise current increases by 1. best is the maximum; last\_counted\_day is today. Any answer given at the restaurant counts, right or wrong. Response: { correct, correctIndex, explanation, streak, counted }.

### 7.7 Table Trivia

Constants (settings): QUESTION\_SECONDS 20, REVEAL\_SECONDS 4, question counts 10, 20, 30, 40 or 100, MAX\_PLAYERS 8, ROOM\_TTL 2 hours, POLL\_MS 1500.

- **POST /api/public/trivia/join** { slug, table, nickname, questionCount, category, difficulty, turnstile }: finds the room for that restaurant and table that is in lobby or playing and not expired, otherwise creates a lobby. Adds the device as a player (a device rejoining keeps its player). Nicknames are 2–20 characters, profanity filtered, and unique in the room; if the choice is taken, the server assigns a suffix. Errors: `room_full`.
- **POST /api/public/trivia/:roomId/start**: only in lobby, any player. The server picks the requested number of unique matching questions from D1 (balanced easy, medium, hard by default), none repeated in the room, and sets `started_at` to now plus 3 seconds. If the question pool is too small, return `question_pool_empty`.
- **GET /api/public/trivia/:roomId/state?playerId=** is called every POLL\_MS. The state is derived from timestamps, so no timers or background workers are needed: elapsed = now - started\_at; cycle = QUESTION\_SECONDS + REVEAL\_SECONDS; qIndex = floor(elapsed / cycle); within the cycle the first 20 seconds are answering and the rest is reveal; when qIndex is 10 or more the room is finished (persist status finished). The answering phase never returns the correct option.
- **POST /api/public/trivia/:roomId/answer** { playerId, qIndex, choice }: accepted only inside the answering window of that qIndex, once per player per question. Score for a correct answer is 100 + round(50 x (1 - secondsUsed / 20)); wrong is 0.
- **Ranking:** score, then total answer time; equal values share a rank. Finished games add to that restaurant's top 10 today and all-time boards. The all-time board keeps nickname, score, date and anonymous game identifiers after room cleanup; the current player is highlighted. **Play again** creates a new lobby for the same table.
- **Solo mode:** a Turnstile-protected POST starts a requested filtered round; answer choices are submitted for server scoring. No prizes are attached to Trivia.
- **Offline practice:** an unranked, single-device number round generates its own questions locally, uses no server question bank or write endpoint, and keeps its score on the device. It does not support table multiplayer, server leaderboard entries, or category filters; the difficulty and round length still apply.
- A daily cron deletes rooms older than 24 hours. A scheduled Worker syncs Open Trivia DB content into D1; player requests never call that service. Turnstile is required on every Trivia write.

### 7.8 Games (all in the browser, lazy loaded)

| Game | Rules and controls | Scoring and notes |
| --- | --- | --- |
| Snake | 20 x 20 canvas grid, starts at length 3, 8 moves per second, +1 speed every 5 food up to 16. Progressive levels every 50 points with obstacles & golden bonus food, particle bursts, Web Audio SFX. Swipe or on-screen arrows. | 10 points per food (+30 bonus food). Best score in localStorage. Pauses when the tab is hidden. |
| Sky Shooter | Portrait canvas. Drag left and right to move; the ship fires every 300 ms. Waves of enemies descend (wave n has 5 + 2n) with enemy types, power-up shields/rapid fire, starfield parallax, explosions & SFX. 3 lives. | 10 points per enemy (25 for armored). Frame loop capped at 60 per second. |
| Block Drop | 10 x 20 board, 7 standard piece shapes in our own colours, ghost landing preview, line-clear flash & SFX. Tap to rotate, swipe to move, swipe down to drop fast, next piece preview. Do not use the name Tetris or its logo. | Lines cleared: 100, 300, 500, 800 times the level. Level up every 10 lines. |
| Truth and Dare | A deck of prompts per language with Spice/Party intensity levels (Mild, Party, Bold), animated card flip & SFX. Buttons Truth and Dare, one Skip per turn. Optional player names (up to 8, kept in memory only) with a Who is next picker that never repeats the last player. | No repeats until the deck is used up. |
| 2048 | Vendored from `gabrielecirulli/2048` (MIT) under `/page/games/2048/`. Original 4×4 sliding number merge game. | Saved inside game frame. |
| 3D Stack Tower | Isometric 3D perspective blocks with overhang slicing, falling 3D debris, 5x perfect streak widen, and camera pan. | +10 per floor (+25 perfect). Best score in localStorage. |
| Astray 3D Maze | Vendored from `wwwtyro/Astray` (Unlicense) under `/page/games/astray-3d/`. WebGL 3D maze built with Three.js + Box2dWeb. | Level progression inside game. |
| Parity | Vendored from `abejfehr/parity` (MIT) under `/page/games/parity/`. Number grid puzzle with 40+ levels. | Level progression inside game. |
| Sudoku | Vendored from `baruchel/sudoku-js` (MIT) under `/page/games/sudoku/`. Mobile-friendly Sudoku with difficulty levels. | Local progress inside game. |
| Asteroids | Vendored from `dmcinnes/HTML5-Asteroids` (MIT) under `/page/games/asteroids/`. Classic HTML5 canvas Asteroids with levels. | Local score inside game. |
| Prism | Vendored from `Zolmeister/prism` (MIT) under `/page/games/prism/`. Color-matching puzzle game. | Local progress inside game. |
| Zop | Vendored from `Zolmeister/zop` (MIT) under `/page/games/zop/`. Color-connecting puzzle game. | Local progress inside game. |
| Colouring (kids) | 6 original SVG pictures (fish, house, car, flower, burger, ice cream; no licensed characters), 12 colours, tap a region to fill, Undo and Reset. | No saving or sharing. |
| Memory Match (kids) | 4, 6 or 8 pairs on a grid; local best-move records, timer, restart and win state. | Moves and time. |
| Sliding Puzzle (kids) | 3 x 3 or 4 x 4; built-in/restaurant photos or a device photo processed locally. Shuffle by valid moves, with touch, drag and keyboard controls. | Moves, timer and local best. |
| Doodle Pad (kids) | Full-screen canvas, palette, 3 brush sizes, eraser, undo/redo, clear, PNG save and timed Doodle Rush. | Local drawing only; no upload. |

Browser games are lazy loaded and cached by the service worker for offline play. Kids' games keep progress on-device. Table Trivia and Daily Challenge need a connection for shared play, scoring, and server no-repeat rules; Trivia also has local number-practice mode offline. Sound is off by default. Kids' Corner games do not load ads or external game frames. In the Premium pack the owner picks 2 adult games; Advanced enables all 12. Kids' Corner is in Premium and Advanced.

### 7.9 Other blocks

- **Google review:** opens google\_review\_url in a new tab.
- **Feedback:** WhatsApp opens https://wa.me/{number}?text={encoded: Hello {restaurant}, feedback from table {n}: }; Instagram opens https://ig.me/m/{username}.
- **Contact buttons:** tel link, wa.me link and the Google Maps link.
- **Wi-Fi copy:** Clipboard API with a text-selection fallback.
- **Language:** a dictionary of keys in English and Roman Urdu; the choice is stored on the phone.
- **Social icons:** a fixed inline SVG set for the six platforms.

## 8. Phased build prompts

Give the agent one phase at a time together with this document. Each prompt below is complete. After each phase, the agent must run the tests, report the diner page bundle size and list what to test by hand.

### Phase 0: project setup

> You are building Tapnosh. Read docs/SPEC.md first, especially sections 3 and 4. Phase 0 task: create the repository layout from section 3.2 with TypeScript strict, one Hono Worker that serves the API and static assets, Vite apps for admin, panel and page (the page uses Preact), Tailwind CSS, Drizzle with D1 and a migrations folder, Better Auth wired to D1, a staging and a production environment in wrangler.jsonc, a GitHub Actions workflow that runs tests, applies migrations and deploys, AGENTS.md exactly as in section 3.9, the shared helpers dayKey, dayNumber, haversineMeters, weightedPick and the fixed constants (tags, nicknames), and the two i18n dictionaries (English and Roman Urdu). Add a health endpoint at /api/health. Do not build any feature yet. Done when: all unit tests for the helpers pass, the staging deploy serves the health endpoint, and you report the bundle sizes.

### Phase 1: foundation and the Admin

> Read docs/SPEC.md. Phase 1 task: create migrations for accounts, payments, users, restaurants, cards, events, audit\_log and settings (section 4). Implement login with username and password, with the lock rule in section 3.6, and the owner and admin roles. Build the Admin app: Login, Dashboard (section 6.4), Accounts and Restaurants list and detail with the Billing tab, recordPayment and cancelAccount, computeStatus (section 6.3) with the daily cron, the Cards list and the New Cards form, QR generation, the programming sheet export with password re-entry, chip password encryption with AES-GCM, and reassignCard. Follow the design in sections 5.1 and 5.4. Add a seed script with 2 demo accounts. Tests required: computeStatus for every branch including the grace period and onetime plans, recordPayment date maths, card code generation without look-alike characters, chip password encryption round trip, owner scoping. Done when: you can create an account, record a payment, create cards for a restaurant and export the sheet.

### Phase 2: diner page core and the Website tab

> Read docs/SPEC.md. Phase 2 task: implement the public config endpoint, device bootstrap, the /t/{code} redirect, the events endpoint, and the diner page screens S1, S3, S4, S16 and S17 plus the Google review, contact and social, feedback and footer blocks, exactly as in sections 5.2, 5.3, 6.7 and 7.9. Build the Admin Website tab: all branding fields with validation, theme pickers with the contrast rule, opening hours, location, blocks toggle and order limited by the packs, image upload with prepareImage and R2 (section 6.5), and a live phone preview. Add the Privacy and Terms page with placeholder text. Tests required: opening-hours chip including overnight hours, theme contrast function, pack filtering of blocks and of the public config, image validation. Done when: a seeded restaurant renders correctly on a real phone, the paused page shows for an unpaid-and-expired account, and the diner bundle is within budget. A demo card for the 7 day trial can be made at this point.

### Phase 3: Restaurant Panel and Premium content

> Read docs/SPEC.md. Phase 3 task: build the Restaurant Panel (section 5.4) with menu, categories and dishes including photo upload, availability and best seller, pic menu images, hours and Wi-Fi, payment details, testimonials, deals and basic stats (section 6.8). Build the diner screens S5 to S10 (digital menu with search and filters, dish detail, hearts and Most loved, Find Your Taste, Today's deals, testimonials, split bill, payment details) following sections 5.3, 7.2, 7.3 and 7.4. Enforce pack checks and account scoping on every endpoint. Tests required: recommend() for every rule and relaxation case, Most loved thresholds, deal live rule, search and filter helpers, and a test that an owner cannot read or change another account's data. Done when: a real restaurant menu can be entered on a phone and the pilot can start.

### Phase 4: games

> Read docs/SPEC.md. Phase 4 task: build Kids' Corner and the four adult games exactly as in sections 5.3 and 7.8, lazy loaded, with a service worker for offline play, the games\_enabled selection (Premium chooses 2 of 4), best scores in localStorage and the game\_play event. Do not add outside links, ads or tracking. Tests required: the sliding puzzle shuffle is always solvable, Block Drop line scoring and level speed, Truth and Dare never repeats until the deck is exhausted, Memory Match pairs logic. Done when: all games run on a low-end Android phone at a smooth frame rate with no connection after the first load.

### Phase 5: spin, vouchers and Daily Challenge

> Read docs/SPEC.md. Phase 5 task: implement checkLocation, Turnstile verification, the spin endpoint with every check in section 7.5 and the atomic prize cap, buildWheel, vouchers with redeem, the spin prizes screen in the Restaurant Panel, the riddle endpoints with the streak rule in section 7.6, and the diner screens S13 and S14 including the redeem screen. Import the riddle bank from the seed file. Tests required, using a fake clock: 2 spins per device per day and the reset at midnight Asia/Karachi, location ok, imprecise and too\_far, closed\_now, prize cap with two simultaneous spins, voucher expiry after 48 hours, redeem only once, riddle once per day, streak gap rules. Done when: every error code produces a clear message on the phone and no coordinates appear in the database or logs.

### Phase 6: Table Trivia

> Read docs/SPEC.md. Phase 6 task: implement the Table Trivia endpoints and state machine in section 7.7 using timestamps only, the lobby, question, reveal and end screens (S15), polling every 1.5 seconds, solo mode and the question bank import. Tests required: state derivation at the boundaries of every question and reveal, one answer per player per question, scoring and ranking with ties, room expiry and full room. Done when: four phones at one table can play a full game with correct scores.

### Phase 7: hardening and launch

> Read docs/SPEC.md. Phase 7 task: add rate limits and Turnstile to every public write, put Cloudflare Access in front of /admin, enable D1 Time Travel and the weekly export to R2 and write a restore guide, add error logging with an alert when the site is down, write the real Privacy and Terms text from the facts in section 3.8, run an accessibility and performance pass on the diner page, and complete the checklists in section 10. Done when: the staging site passes every checklist item and the production deploy is ready.

## 9. Content generation prompts

The question banks are content, not code. Generate them in separate sessions, save them as seed files (one JSON file per bank) and import them in the phases above. AI-written facts can be wrong, so every bank needs the review step at the end of this section.

### 9.1 Trivia bank (200 questions)

> Write 200 original multiple-choice trivia questions for a family restaurant game, in English and in Roman Urdu (Urdu written in Latin letters, natural spoken style, not a word-for-word translation). Each question has: category (food, world, science, cricket, Pakistan, movies and music in general terms, everyday life), difficulty (easy, medium, hard in the ratio 40, 40, 20 percent), four options, exactly one correct option, and a needs\_review flag set to true whenever you are not completely sure of the answer. Rules: write the questions yourself and do not copy any existing quiz book or website; no questions whose answer changes over time (records, office holders, prices); no trick or ambiguous questions; nothing about religion, politics, alcohol, dating or violence; keep each question under 120 characters. Output a JSON array with the fields id, category, difficulty, question\_en, question\_ru, options\_en, options\_ru, correct\_index.

### 9.2 Riddle bank (365 riddles)

> Write 365 original riddles for a Daily Challenge, each with four answer options and one correct option. Mix logic puzzles, word puzzles, number puzzles and food-themed riddles (about 25 percent). Wordplay riddles do not translate, so write the Roman Urdu version as an adapted riddle with the same answer idea, not a literal translation. Each riddle has a one-line hint and a one-line explanation of the answer. No copied riddles from books or websites, family-friendly, and mark needs\_review true if any answer could be disputed. Output a JSON array with the fields id, question\_en, question\_ru, options\_en, options\_ru, correct\_index, hint\_en, hint\_ru, explanation\_en, explanation\_ru.

### 9.3 Truth and Dare prompts (100 per language)

> Write 50 truth questions and 50 dares in English and the same in Roman Urdu, for friends and families sitting at a restaurant table. Everything must be light, funny and suitable for all ages. Do not include alcohol, dating, sexual topics, politics, religion, money, anything physically risky, touching other people, or anything involving the staff or other tables. Every dare must be doable from the seat in under one minute (for example, speak in an accent, name five foods in ten seconds, imitate a famous sound). Output a JSON array with the fields id, type (truth or dare), text\_en, text\_ru.

### 9.4 Colouring pictures

> Create 6 original, simple colouring pictures as SVG files for children (fish, house, car, flower, burger, ice cream). Each picture is made of 8 to 20 closed shapes with a thick outline, each shape a separate path with its own id so a tap can fill it. No licensed or cartoon characters, no text, viewBox 0 0 400 400.

### 9.5 Review step for all banks

The agent second-checks every answer in a fresh session and flags doubts. Then a person reviews every item with needs\_review true and at least 20 percent of the rest, with a native Roman Urdu reader checking the Roman Urdu text for naturalness. Remove any question that cannot be verified.

## 10. Test and launch checklists

### 10.1 Test checklist

- Real devices: an iPhone (Safari), a current Android phone (Chrome) and a low-end Android phone.
- NFC tap opens the page on both phones; the QR code opens the same page; the card address redirects correctly.
- English and Roman Urdu on every screen; long names and long descriptions do not break any layout.
- Menu with 100 dishes scrolls smoothly; photos load lazily; search and filters give correct results.
- Location: allowed, denied, approximate only (iPhone), and too far away each show the right message.
- Midnight reset: using a fake clock, spins and the riddle reset at midnight Asia/Karachi and not at midnight UTC.
- Voucher: redeem once only, expires after 48 hours, the redeem screen shows the live clock.
- Trial expiry, unpaid, grace period and paused states each show the right page.
- Security: an owner cannot read or change another account's data; rate limits trigger; script text pasted into every text field is shown safely; uploads of non-images are refused.
- Backup: restore a copy of the database from Time Travel and from the weekly export.
- Performance: diner page home on a throttled mobile connection loads within the budget in section 3.7; accessibility pass on contrast, focus and touch sizes.

### 10.2 Launch checklist

- BASE\_URL is final and the domain is under your control before any card or QR code is printed.
- Chips are programmed with the card address and write-protected with a password; passwords are stored in the Admin.
- Privacy and Terms text is final and linked from every page.
- The two pilot restaurants have complete pages, menus and prizes, and a demo card is working.
- Alerts are on for site-down and for error spikes; a weekly export to R2 is running.

## 11. Open items and assumptions

These are settings or assumptions the build must support but that are not finally decided. Nothing here blocks the build.

1. **Domain:** BASE\_URL is undecided. The address on the cards and QR codes must be one you control, and it must be final before printing.
2. **Agreement:** how customers accept the terms (paper, PDF or message) is undecided.
3. **Fair-use limit:** free changes by Craftivance for monthly and yearly customers (default 3 per month).
4. **Streak rule (assumption):** the streak counts any answer given at the restaurant, and a visit streak may have gaps up to 7 days (STREAK\_MAX\_GAP\_DAYS). Set it to 1 for a strict daily streak.
5. **Spin limit (assumption):** 2 spins per device per restaurant per day, not 2 across all restaurants.
6. **Most loved:** top 3 dishes with at least 5 hearts (settings).
7. **Wheel:** 8 segments with a default of 3 try-again segments.
8. **Chips:** default type NTAG213; confirm the chosen chips support the write password.
9. **Brand colours:** exact values from the logo file.
10. **Login:** confirm that Better Auth supports username sign-in; if not, use a synthetic internal email per user.
11. **Legal:** business registration, tax on invoices and a lawyer's review of the agreement and of the Privacy and Terms text.
12. **Prices:** every price, fee and limit comes from the settings table so the two-year price rise needs no code change.

## 12. Public landing page

- **Audience and tone:** Restaurant owners. English copy with light Roman Urdu touches (`"Ustaad / Enjoy kar!"`), no language switcher, no "Sign in" / "Panel login" button, and **no prices or amounts** anywhere on the public page, meta tags, or structured data. Pricing is discussed on WhatsApp.
- **3D scroll story:** Pinned 5-scene GSAP + ScrollTrigger sequence with CSS 3D transforms (lazy-loaded): (1) floating blank PVC card with desktop pointer tilt, (2) 3D flip into the navy/gold Tapnosh table card (`tapnosh-logo-reversed.svg`, `Table No. 001`, `"Ustaad / Enjoy kar!"`, curved tap ring, non-scannable placeholder QR graphic), (3) drop onto a stylised restaurant table, (4) phone slide-in and tap with expanding ripples, (5) crisp HTML demo restaurant page with staggered feature buttons. `prefers-reduced-motion: reduce` falls back to a static stacked sequence.
- **Post-story sections:** How it works (3 steps), Feature showcase, Why restaurants love it, Get started (`Start 7-day free trial` + `WhatsApp us`), FAQ (no amounts), Final CTA band, sticky mini CTA bar, and footer (`© Tapnosh`, `Powered by Craftivance` link editable in Admin, Privacy/Terms).
- **CMS & caching:** All copy, CTA links, Craftivance link, FAQ, feature cards, section order, visibility toggles, and demo images are stored in `landing_content` (D1), validated by `LandingContentSchema` (Zod, `https://` and `wa.me` only), served from `GET /api/public/landing` with edge caching (`Cache-Control: public, max-age=60`), and edited from the Admin **Landing Page** tab with live preview and per-section reset.
- **Analytics:** `POST /api/public/landing/cta` records anonymous `whatsapp` and `trial` tap counts in `landing_cta_events` (no PII or cookies) and surfaces 7-day totals on the Admin Dashboard.
