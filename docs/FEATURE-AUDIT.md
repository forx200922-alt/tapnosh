# Feature audit — diner page

Audit date: 17 December 2026. This records the current implementation and the automated evidence present in this change round. “Partial” means the feature exists or has lower-level coverage, but the full diner interaction has not yet been proven by a dedicated Playwright test. It is not a claim that the feature is broken.

| Feature | Expected behaviour | Status | Root cause / evidence gap | Fix or current implementation | Playwright evidence |
| --- | --- | --- | --- | --- | --- |
| Branding block | Show restaurant name, logo, cover, tagline and welcome using its theme | Verified | Phone test checks the configured name, logo, cover, tagline, welcome message and theme background; logo and cover viewers are opened and closed | Existing config-driven branding, theme and lazy PhotoSwipe viewer | `tests/e2e/diner-features.spec.ts` — phone branding and logo/cover viewer flow |
| Contact details | Phone, WhatsApp and map actions use configured details | Verified | Phone-width test asserts the configured `tel:`, WhatsApp and map destinations | Existing configured contact links | `tests/e2e/diner-features.spec.ts` — diner feature blocks test |
| Social icons | Render configured social links | Verified | Phone-width test asserts the configured social URL | Existing configured social links | `tests/e2e/diner-features.spec.ts` — diner feature blocks test |
| Google review | Open configured review URL | Verified | Phone-width test activates the block and asserts the opened URL | Existing review block | `tests/e2e/diner-features.spec.ts` — diner feature blocks test |
| Wi-Fi | Copy network details, show QR and connection guidance | Verified | Phone-width test checks QR URL and guidance, copies both values, and forces the clipboard fallback | Existing Wi-Fi view with copy controls and QR | `tests/e2e/diner-features.spec.ts` — diner feature blocks test |
| Pic menu | Browse printed-menu images and open image viewer | Verified | Phone tests cover two-page gallery navigation, page counter, touch swipe, pinch zoom, close button, back-button close and lazy loading on first open | Existing lazy-loaded PhotoSwipe gallery | `tests/e2e/diner-features.spec.ts` — menu gallery controls and mobile touch gesture flow |
| Digital menu | Categories, search, hearts and saved favourites, best sellers and sold-out state | Verified | Phone tests cover 100 dishes, category/search, lazy photos, heart toggles, local favourite storage, favourites-only and tag filters, price and most-loved sorts, and reset | Existing menu screen and server-backed hearts | `tests/e2e/diner-features.spec.ts` — 100-dish and menu interactions; `tests/unit/menu.test.ts` — filter/ranking logic |
| Today’s deals | Display currently active deals | Partial | Phone test asserts title, description and expiry rendering from the deals API fixture; database-to-page coverage is still absent | Existing deals view and live-deal filtering | `tests/e2e/diner-features.spec.ts` — deal rendering; `tests/unit/deals.test.ts` — rule |
| Daily spin | Enforce 2/device/restaurant/day, location within 100m, and voucher expiry after 48h | Partial | Phone coverage now exercises denied permission, imprecise and too-far location, closed restaurant, daily-limit rejection, allowed-location payload, and successful voucher redemption; real-device location and D1-backed browser enforcement of the atomic prize cap remain external/integration checks | Existing server-checked spin and voucher endpoints | `tests/e2e/diner-features.spec.ts` — rejection-code messaging, allowed-location payload and success/redeem flows; `tests/unit/phase5-api.test.ts` — server rules and atomic cap |
| Find Your Taste | Recommend menu dishes from quiz answers | Partial | Phone test completes mood, spice, diet and budget answers, checks ranked picks and Surprise Me, and restarts; it uses a fixture menu rather than persisted menu data | Existing quiz uses digital-menu data | `tests/e2e/diner-features.spec.ts` — complete fixture-backed quiz flow; `tests/unit/recommend.test.ts` — ranking logic |
| Table trivia | Join or play solo and display question/game state | Verified | Four isolated browser contexts complete a ten-question shared round and see consistent scoring, the four-player board, and both restaurant leaderboards; 20- and 100-question solo rounds are also covered | Existing lazy-loaded trivia view and server endpoints | `tests/e2e/diner-features.spec.ts` — 20- and 100-question solo rounds, single-device shared round, and four-device shared round; `tests/unit/phase6-api.test.ts` — four-player scoring and question-key secrecy |
| Daily challenge riddle | Daily question, location check and visit streak with 7-day gap rule | Partial | Phone tests cover the answer, hint, explanation, allowed-location payload and displayed server streak; D1-backed browser integration for the 7-day visit rule remains untested | Existing server-checked riddle endpoint and view | `tests/e2e/diner-features.spec.ts` — answer and allowed-location flows; `tests/unit/phase5-api.test.ts` — server streak rules |
| Split bill | Calculate equal shares from entered total and party size | Verified | Phone test enters a total, changes tip and party size, and checks the per-person and tipped totals | Existing split calculator | `tests/e2e/diner-features.spec.ts` — split calculator controls and results; `tests/unit/split-bill.test.ts` |
| Payment details / QR | Display configured payment instructions and QR | Verified | Phone-width test checks bank and wallet sections, copies the account number, and expands the QR | Existing display-only payment details view | `tests/e2e/diner-features.spec.ts` — diner feature blocks test |
| Testimonials | Display configured guest testimonials | Partial | Phone test checks quote, author and accessible rating rendering from the API fixture; panel-save-to-public-render coverage remains absent | Fixed view route mismatch in `src/page/premium-views.tsx` | `tests/e2e/diner-features.spec.ts` — testimonial rendering |
| Language switch | Switch between English and Roman Urdu and persist language choice | Partial | Home smoke test verifies switching and language attribute, not every screen | Existing shared dictionaries and stored preference | `tests/e2e/hardening.spec.ts` — language switch |
| Kids’ Corner | Show enabled kids’ games and allow play | Works | Browser smoke coverage opens all four implemented kids’ games on a phone | Existing lazy-loaded kids’ games | `tests/e2e/games.spec.ts` — all games and offline test |
| Adult games | Show entitled games and allow play | Works | Browser smoke coverage opens all four adult games on a phone | Existing lazy-loaded adult games | `tests/e2e/games.spec.ts` — all games and offline test |
| Powered by Tapnosh footer | Show product attribution and legal links | Verified | Phone test asserts active attribution, Privacy and Terms destinations, and both linked content views; paused-page legal links are also checked | Existing localized footer and legal views | `tests/e2e/diner-features.spec.ts` — active footer and legal views; `tests/e2e/hardening.spec.ts` — paused footer |
| Service paused page | Show neutral paused message, restaurant identity and footer without active features | Works | Generic unavailable wording did not match UX copy | Updated to use localized `pausedMessage` from the shared dictionaries | `tests/e2e/hardening.spec.ts` — paused-page test |
| “Pay your fee to Tapnosh” | Tell an owner their account is overdue and service is paused | Partial | This is a restaurant-panel billing state, not a diner-page feature; the panel state has no dedicated e2e test | Existing panel billing status/banner; account status calculation covered at unit level | `tests/unit/account-status.test.ts` and `tests/unit/ledger-d1.test.ts` (logic only) |

## Plan and pack visibility

Public configuration filters blocks against the account plan, packs and enabled features; blocks with no active deal are omitted. The rules have unit coverage in `tests/unit/blocks.test.ts` and `tests/unit/public-api.test.ts`. A complete Playwright matrix across every plan, pack and add-on is still needed.

## Remaining audit work

The rows marked partial need dedicated browser tests for their full diner interaction and, where appropriate, mobile and Roman Urdu states. No feature is marked broken based solely on missing test coverage. Phase 1.3’s full feature-by-feature Playwright verification is therefore not complete yet.

## Restaurant panel audit

| Area | Expected behaviour | Status | Evidence / remaining work |
| --- | --- | --- | --- |
| Sign-in and session | One account username/password; session gates panel routes | Partial | Local owner login is exercised by `tests/e2e/changes01.spec.ts`; invalid-login, expiry and sign-out flows need browser coverage. |
| Account/branch scoping | Owners can only read and edit their own account’s branches | Partial | `tests/unit/panel-scope.test.ts` covers scoping; add a request-level test against every route family. |
| Multi-branch | Owner can switch branches and see branch-specific content | Partial | Selector is shown for multiple branches; no multi-branch browser fixture exists. |
| Feedback inbox | Show recent feedback with guest and table details; filter by rating | Partial | Browser coverage verifies newest-first rendering, anonymous/name display, table labels, and rating filtering; the browser API is mocked, while public D1 storage is covered separately. |
| Menu editor | Manage categories, dishes, photos, price, availability, best seller and taste tags | Partial | Components and server validation exist; no end-to-end persistence test across all fields. |
| Website setup | Edit Wi-Fi, hours, blocks, branding and uploads | Partial | Branding upload and partial-save persistence have browser tests; remaining settings and plan locks need coverage. |
| Deals and testimonials | Create/edit, publish and reflect on diner page | Partial | Panel components and endpoints exist; no cross-surface save-and-render test. |
| Payments and prizes | Save display-only payment details; manage server-limited spin prizes | Partial | Routes and forms exist; comprehensive persistence and cap UI tests remain. |
| Usage stats | Show taps, spins and most-loved dishes | Partial | Stats view exists; no assertions for real aggregated data. |
| Mobile usability and states | Usable at 360px with loading, empty, error and success feedback | Partial | Mobile navigation is verified at 360px; each editor’s empty/loading/error/success states need browser checks. |

## Cover editor

Cover editing stores the compressed source plus `cover_position` and a separate `cover_zoom` setting (1x–3x). The editor supports dragging the focus point, sliders, reset, and a mobile-sized live preview; the diner page applies the same object-fit, focal origin and zoom. Migration `0016-cover-zoom.sql` is additive. Its local D1 backup is `.wrangler/pre-phase3-local-backup.sql`. Browser checks verify upload dimensions, partial-save persistence and focus dragging; no pixel comparison is automated.

## Change round status

Admin and restaurant panels use the same responsive sidebar behavior while retaining separate role-specific destinations. At phone widths each shows four destination icons and a fifth More button. The More menu contains the remaining destinations; the restaurant panel also exposes sign-out there.

The landing page reads its WhatsApp URL and pricing from the public site-config endpoint. The WhatsApp action is available only when `TAPNOSH_WHATSAPP` is configured; there is no number in the current environment. The visual uses a card/phone hero with pointer tilt and a scroll reveal, not the full multi-scene scrollytelling sequence described in the change brief.

The bilingual Truth-or-Dare seed contains 160 unique English and Roman Urdu prompts across four categories. `tests/unit/games-logic.test.ts` checks both language banks for duplicates and verifies the 150+ card minimum. The colouring studio contains 48 generated geometric SVGs; `docs/COLOURING-REPORT.md` records that the prompt's detailed original character art is still outstanding. The expanded browser suite verifies current game flows, diner feature views, landing page, billing lock, and panel cover/navigation flows; it does not cover every feature, plan and language combination.
