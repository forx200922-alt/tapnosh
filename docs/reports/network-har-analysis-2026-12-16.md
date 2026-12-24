# Supplied network HAR analysis

## Scope and reliability

The supplied file `C:\Users\Asadullah Sheikh\Downloads\download` is a 600,006-byte HAR 1.2 capture. It starts at `/panel`, then records diner interactions at `/r/werv`, including Trivia and game screens. Its JSON is truncated inside the last image response body, so a standards-compliant HAR parser cannot read it. A raw metadata scan recovered 45 request records; 32 recorded total times of at least 500 ms.

This is a mixed, malformed session capture, not a controlled first-load performance trace. It contains no LCP, CLS, connection profile, or reliable page-navigation boundary. The repeated 570–650 ms wait/receive component appears on remote assets, tiny local responses, and 404s, so those raw totals do not isolate the server or browser cost. A fresh local check of `/api/health`, `/api/public/restaurants/werv/menu`, `/api/public/restaurants/werv/payment-details`, and `/r/werv` measured 173 ms for the first health request, then 21–100 ms for the remaining warm requests. Treat the table as request-level evidence, not as a Lighthouse baseline.

## Every request recorded at 500 ms or more

Times and body sizes below are from the HAR. Repeated rows are separate requests in the capture.

| Time | Status | Resource | Size | Finding |
| ---: | ---: | --- | ---: | --- |
| 3,566 ms | 200 | `html-classic.itch.zone/html/19695639/index.html` | 12.3 kB | Creator-hosted Color Quest document; external frame and network cost. |
| 3,246 ms | 200 | `html-classic.itch.zone/html/20763001/index.html` | 587.6 kB | Creator-hosted Inside the Lines document; unusually large HTML response. |
| 2,913 ms | 200 | `html-classic.itch.zone/html/19695639/assets/index-BzlKszCy.js` | 295.6 kB | Color Quest runtime downloaded from the creator host. |
| 2,145 ms | 200 | `html-classic.itch.zone/html/19695639/assets/index-DLeUx2we.css` | 55.0 kB | Color Quest stylesheet downloaded from the creator host. |
| 1,927 ms | 204 | `itch.io/html-callback` | 0 B | Platform callback from the embedded game. |
| 1,878 ms | 200 | `localhost:8787/api/public/trivia/solo` | 3.1 kB | Local solo-Trivia request in this mixed session; timing is not repeatable in the warm local check. |
| 1,877 ms | 200 | `googletagmanager.com/gtag/js?id=G-JNRNM31J09` | 487.7 kB | Third-party analytics script loaded by an embedded game. |
| 1,844 ms | 200 | `localhost:8787/api/public/trivia/solo/score` | 71 B | Local solo-Trivia score request in this mixed session; timing is not repeatable in the warm local check. |
| 1,347 ms | 200 | `localhost:8787/page/assets/sliding-puzzle-In5CqdkF.js` | 1.6 kB | Lazy game module requested after a diner opened the puzzle. |
| 1,337 ms | 200 | `googletagmanager.com/gtag/js?id=G-TDRC0HB16T` | 551.8 kB | Second third-party analytics script from the embedded-game session. |
| 1,027 ms | 200 | `localhost:8787/img/restaurants/.../cover-....webp` | 36.6 kB | Cover image; small response, with most recorded time in the capture's wait/receive component. |
| 992 ms | 200 | `static.itch.io/upload_embed.min.js?1797388861` | 31.1 kB | itch.io frame bootstrap script. |
| 966 ms | 200 | `static.itch.io/upload_embed.min.js?1797388861` | 31.1 kB | Duplicate frame bootstrap request. |
| 917 ms | 200 | `static.itch.io/htmlgame.js` | 0.6 kB | itch.io frame runtime. |
| 914 ms | 200 | `itch.io/embed-upload/19695639?color=1d2939` | 7.4 kB | Color Quest embed document. |
| 883 ms | 200 | `static.itch.io/upload_embed.css?1797388861` | 12.7 kB | itch.io frame stylesheet. |
| 866 ms | 200 | `localhost:8787/page/assets/memory-match-BTLlziTR.js` | 1.3 kB | Lazy game module requested after a diner opened Kids' Corner. |
| 805 ms | 200 | `static.itch.io/upload_embed.css?1797388861` | 12.7 kB | Duplicate frame stylesheet request. |
| 780 ms | 200 | `googletagmanager.com/gtag/js?id=G-JNRNM31J09` | 487.7 kB | Repeat analytics request recorded in the second frame/session. |
| 738 ms | 200 | `localhost:8787/api/public/restaurants/werv/payment-details` | 137 B | Local API request; not reproduced by the warm local check. |
| 704 ms | 200 | `static.itch.io/lib.min.js?1797388861` | 127.4 kB | Shared itch.io frame library. |
| 693 ms | 200 | `localhost:8787/api/public/restaurants/werv/menu` | 56 B | Local API request; not reproduced by the warm local check. |
| 689 ms | 200 | `static.itch.io/lib.min.js?1797388861` | 127.4 kB | Duplicate shared frame library request. |
| 682 ms | 200 | `static.itch.io/htmlgame.js` | 0.6 kB | Duplicate itch.io frame runtime. |
| 647 ms | 200 | `localhost:8787/page/assets/sliding-puzzle-In5CqdkF.js` | 1.6 kB | Repeat puzzle module request. |
| 627 ms | 404 | `html-classic.itch.zone/html/19695639/_vercel/insights/script.js` | 0 B | Broken third-party analytics endpoint inside Color Quest. |
| 625 ms | 200 | `localhost:8787/img/restaurants/.../cover-....webp` | 36.6 kB | Repeat cover image request. |
| 619 ms | 200 | `localhost:8787/page/assets/doodle-pad-atZRvYMz.js` | 1.8 kB | Lazy Doodle Pad module request. |
| 602 ms | 404 | `localhost:8787/favicon.ico` | 0 B | Browser requested a favicon that the diner document had not declared. |
| 601 ms | 200 | `localhost:8787/page/assets/entry-9FM3qsJr.js` | 8.1 kB | Lazy games entry module requested after opening the games screen. |
| 600 ms | 200 | `challenges.cloudflare.com/.../new/normal` | 624.3 kB | Required Turnstile challenge document. |
| 600 ms | 200 | `challenges.cloudflare.com/.../new/invisible` | 0 B | Required Turnstile challenge request. |

## Changes made from the evidence

- Replaced the two unrelated third-party colouring frames with the local Kids' Colouring studio. The page now selects from the 48 validated local pictures, supports tap/drag and keyboard fills, undo/redo/reset, and saves progress locally. Its browser regression test asserts that opening and playing Colouring makes no `itch.io` requests and still works offline after the selected artwork has loaded.
- Fixed the Turnstile render options: `size: "invisible"` was invalid, and the default render execution was being followed by another `execute()` call. The page now renders in `execution: "execute"` mode and calls `execute()` once. A focused browser test checks those options. Cloudflare documents `normal`, `flexible`, and `compact` as sizes and `execute` as the deferred execution mode ([widget configuration](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/)).
- Added the existing Tapnosh SVG favicon to the diner document so a browser can use it instead of requesting the missing `/favicon.ico`.
- At the time of this HAR capture, three user-requested creator games still loaded from itch.io after Play and required internet access; their payloads are not represented in this HAR's slow rows. The current game slots use local Tapnosh replacements, which are lazy-loaded and covered by offline browser tests. Commercial-use permission for the referenced creator builds remains unverified; see [`GAME-LICENSES.md`](../GAME-LICENSES.md).

The HAR has no upload request, so it cannot identify the original logo/cover upload failure. The upload diagnosis and fallback fix are recorded in [`phase5-performance.md`](phase5-performance.md). Lighthouse and staging limitations remain recorded in [`PHASE-7-CHECKLIST.md`](../PHASE-7-CHECKLIST.md); this capture does not replace those checks.
