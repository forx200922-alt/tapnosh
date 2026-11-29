# AGENTS.md: Tapnosh

This file is for you, the AI coding agent. Read it at the start of every session, before touching any code.

## What this project is

Tapnosh supplies NFC cards, one per restaurant table. A diner taps the card (or scans the QR code on it) and a mobile page opens with the restaurant's branding, menu, games and rewards. One Cloudflare Worker app has three surfaces:

- **Admin** (`/admin`): used by the business owner (Craftivance) to manage customer accounts, payments, cards and each restaurant's page.
- **Restaurant Panel** (`/panel`): used by restaurant owners, on their phones, to edit their menu, deals, Wi-Fi, hours, prizes and to see simple stats.
- **Diner Page** (`/r/{slug}`): the public page that opens when a card is tapped.

## Read these first, in this order

1. `docs/SPEC.md`: what to build. Data model, functions, phases and prompts. This is the source of truth.
2. `docs/DESIGN.md`: how it looks and why.
3. `docs/COLOURS.md`: the exact brand colours, scales, contrast and code tokens. Use its tokens; never type a hex value inside a component.
4. `docs/UX-RULES.md`: how it behaves and what it says.
5. `docs/SECURITY.md`: what must never go wrong.

If two documents disagree, stop and ask. Do not choose silently. Priority when asked to decide: SECURITY.md, then SPEC.md, then UX-RULES.md, then DESIGN.md. For a colour value, COLOURS.md always wins.

## How to work

- Build **only the phase you were given**. Never start work from a later phase.
- Do not change any decision in the spec. If something is unclear, missing or conflicting, stop and ask. Do not guess.
- Work in small steps: write the code, write its tests, run them, then continue.
- Commit after each working step with a clear message.
- Prefer boring, well-known solutions over clever ones. Use the stack in the spec, and add a new dependency only when it is clearly needed. Say which one and why.
- Read the existing code before changing it. Follow the patterns already in the repository.

## Stack (fixed)

TypeScript strict everywhere. Hono on Cloudflare Workers. Cloudflare D1 through Drizzle ORM with migrations. Zod for validation. Better Auth for login. React, Vite and Tailwind for Admin and Panel. Preact and Tailwind for the Diner Page. Cloudflare R2 for photos. Cloudflare Turnstile for bot protection. Vitest and Playwright for tests. pnpm, Wrangler and GitHub Actions for tooling.

## Commands

Create these scripts in Phase 0 and keep this list accurate:

- `pnpm dev`: run locally
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`
- `pnpm build`
- `pnpm db:generate`, `pnpm db:migrate:local`, `pnpm db:migrate:staging`
- `pnpm deploy:staging`

Production is deployed only from the main branch by the CI pipeline, never by hand.

## Folder map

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

## Naming conventions

- Folders and files use kebab-case, for example user-menu.tsx.
- Export React and Preact components in PascalCase.
- Keep unit tests next to what they test as name.test.ts; put end-to-end tests in tests/e2e.
- Number migrations 0001-name.sql.
- Write constants in UPPER_SNAKE_CASE.
## Hard rules

1. TypeScript strict. No `any`. No ignored errors. Zod at every boundary: requests, responses, config, uploaded data.
2. Everything that decides a limit, a prize, a score, a price or a time is **server-side**. Never trust the phone.
3. Business day is `Asia/Karachi`. Use only the shared helpers `dayKey` and `dayNumber`. Store timestamps in UTC. Never use the phone's clock for a rule.
4. **Never store or log coordinates, accuracy, passwords, tokens or chip passwords.** Location is used to compute pass or fail only.
5. All prices, fees, limits, radii and thresholds come from `src/shared/constants.ts` or the `settings` table. Never write a number like 600 or 100 inside feature code.
6. No text visible to a person is written in code. Every label is an i18n key with an English and a Roman Urdu value.
7. Every schema change is a new migration. Never edit a migration that has been applied.
8. Every rule has a unit test: status computation, daily reset, spin limit and caps, distance check, voucher expiry, streak, scoring, recommendation.
9. Every owner endpoint filters by the session's `account_id`. Add a test that proves one account cannot read another's data.
10. Never hard-code the domain. Build every address from `BASE_URL`.
11. Keep the diner page within its budget: initial JavaScript at most 120 KB gzipped. Report the size after every phase.
12. No outside links, ads, trackers or third-party scripts on the diner page. Fonts are self-hosted.
13. Follow DESIGN.md for appearance and UX-RULES.md for behavior and wording. Do not invent new styles, colors or copy patterns.

## Never do

- Never put a secret, key or password in code, in a commit, in a log or in a message to me. Secrets live in Wrangler secrets and in `.env` files that are git-ignored.
- Never disable a test to make a build pass. Fix the cause or ask me.
- Never leave a TODO that hides a missing rule. If you cannot finish something, say so in the report.
- Never add a feature that is in the out-of-scope list in the spec.
- Never use the name or logo of an existing game, brand or character.
- Never deploy to production.

## When to stop and ask

Stop and ask me when: the spec is unclear or conflicts with itself or another document; a rule seems impossible or unsafe to implement as written; you need a new dependency; you need to change the data model beyond the phase; something I asked for would break a rule in this file.

## Definition of done

A phase is done only when all of these are true:

- Everything the phase prompt lists is built and works.
- Typecheck, lint, unit tests and the end-to-end tests pass.
- Every new rule has a test, and the test fails when the rule is broken.
- The diner page bundle is within budget.
- No security rule in SECURITY.md is broken.
- The work follows DESIGN.md and UX-RULES.md on a phone-size screen.
- You have written the report below.

## Report at the end of every session

1. What you built, as a list.
2. The tests you added and the result of running them.
3. The diner page bundle size compared with the 120 KB budget.
4. Anything you changed from the spec, and why.
5. Open questions and assumptions.
6. A step-by-step list of what I should test by hand on a real iPhone and a real Android phone.
