# Visual refresh

The landing page, diner page, and admin and restaurant panels share locally bundled Lucide icons. The icon license is in `licenses/lucide-LICENSE.txt`. Feature cards use illustrated covers and support keyboard focus and pointer hover. Motion is reduced when the device requests it.

Daily Challenge and Table Trivia use distinct surfaces for questions, selectable answers, inputs, and actions. Panel navigation and menu choices have visible selected states. The landing page includes a locally hosted restaurant photograph generated with Magnific.

## Performance

The production diner build on 23 December 2026 contained 92,036 bytes of gzipped initial JavaScript across the entry and its static import. This is below the 120 KB budget. Initial CSS was 14,378 bytes gzipped. Lazy game and feature chunks are excluded from the initial total.

## Verification

- Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` for static and unit checks.
- Build with `pnpm build`. If the linked dependency directory is read-only, use the project Vite configurations with `--configLoader runner`.
- Run the responsive checks in `tests/e2e/admin-responsive.spec.ts`, `tests/e2e/panel-website-menu.spec.ts`, `tests/e2e/landing.spec.ts`, and `tests/e2e/diner-features.spec.ts` against a local server.
- The public landing and diner screens and both sign-in screens were reviewed in a browser. Authenticated panel checks used mocked API responses in Playwright.
