# Phase 4: Games performance

Build command: `pnpm build:page` (Vite production build).

| Asset | Raw | Gzip |
| --- | ---: | ---: |
| Initial JavaScript (`main`) | 160.29 kB | 55.88 kB |
| Initial CSS | 51.53 kB | 11.33 kB |
| Kids' Colouring studio (lazy) | 86.20 kB | 8.53 kB |
| Memory Match (lazy) | 4.76 kB | 1.70 kB |
| Truth or Dare (lazy) | 32.53 kB | 8.15 kB |
| Trivia view (lazy) | 13.53 kB | 4.66 kB |
| Daily views (lazy) | 9.35 kB | 3.67 kB |
| PhotoSwipe JavaScript (loaded on image interaction) | 58.76 kB | 17.05 kB |
| PhotoSwipe CSS | 4.34 kB | 1.40 kB |

Sliding Puzzle uses its self-hosted Webpuzzle game assets under `src/page/public/games/webpuzzle/`; the runtime is loaded only when selected and is not part of the Vite JavaScript chunks. The corresponding source archive and license are served with the game.

Games remain split into lazy chunks. Kids' Colouring's interface is lazy-loaded, each picture is a separate asset, and the initial JavaScript is below the 120 kB gzip budget. The production build completed successfully. Lighthouse was not run in this workspace.

Snake, Sky Shooter, and Doodle Pad are original local games loaded as separate chunks only when selected. Playwright covers their phone layouts and verifies they work offline after the page cache is ready. No third-party game requests are made. The latest full Playwright run passed 31/31 tests; the full results are in [`../PHASE-7-CHECKLIST.md`](../PHASE-7-CHECKLIST.md).
