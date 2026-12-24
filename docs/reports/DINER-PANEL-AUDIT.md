# Diner and restaurant panel audit

## Scope and evidence

Floto initially returned HTTP 401 on initialization. After OAuth connection, a separate Codex session successfully listed Floto projects and returned an empty list. The current session did not expose Floto tools directly. Local Worker and isolated Playwright mocks were used for the click-through audit. The live owner login failed, so authenticated production behavior remains unverified.

## Diner

The isolated click-through reached Wi-Fi, both menu entries, deals, taste quiz, spin, challenge, trivia, games, kids, testimonials, split bill, payment details and feedback. The review link was intercepted. Four adult game introductions and four kids game introductions opened. Gameplay was not exhaustively tested.

The broader mocked phone test passed with two selector adjustments. Menu filtering and picture-menu gesture tests passed. Daily location denial and challenge checks passed. The spin redemption test was interrupted by a process memory error. The local diner language switch and image viewers were also checked manually.

## Restaurant panel

An isolated mocked session reached Home, Picture Menu, Restaurant website, Deals, Guest feedback, Setup, Games and Account without page errors. Website editing and menu switching passed in mocked tests. Feedback filtering passed on retry. The full range of forms, saves and permissions remains unverified.

## Findings

- Artwork test expects SVG while the feature component renders PNG images. Update the test to assert the intended image element.
- Split-bill test searches for a plus symbol while the control has the accessible name Increase people. Update the selector.
- The product editor test matches two Digital Product Menu buttons. Scope it to the intended group. Review whether both controls are needed.
- The mock enabled both menu entries. Server code in public/routes.ts applies filterMenuModeBlocks, which removes pic_menu in digital mode and removes menu and find_your_taste in picture mode. The duplicate mock entries do not establish a production defect.

## Remaining verification

Provide the reachable diner URL and intended restaurant panel URL or account access to create a Floto review. No Floto projects were listed, and the local Worker is not reachable from Floto's cloud. Verify real account entitlements and all forms in a disposable environment. Check game play, actual location and verification flows, and offline recovery. No production writes were made.

The rebuilt HTML references main and constants JS files. Local gzip measurement totals 88,412 bytes for these initial JS files (86.34 KiB), below the 120 KB budget. Initial CSS adds 14,723 bytes gzipped. Deferred feature chunks are excluded.


## Additional browser checks

Shared Table Trivia passed for two and four isolated diners. The offline test opened ten game boards and failed its final cache assertion because 16 game-art SVG paths were cached. Source confirms service-worker.ts explicitly precaches GAME_ART; the assertion conflicts with this behavior.

The responsive frame test failed its minimum-height assertion for the games row (computed min-height was 0). Source restaurant-home.css explicitly sets min-height: 0 for grid cards with aspect-ratio artwork. The assertion targets the old row layout. A follow-up browser check measured the games card at 154 x 177, 189 x 202 and 214 x 219 pixels at viewport widths 360, 430 and 1024 respectively. All exceeded 44 pixels in both dimensions.


