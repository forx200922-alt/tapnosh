# Tapnosh

Tapnosh supplies NFC cards for restaurant tables. This repository contains one Hono Worker, four Vite apps (including the public landing page), shared TypeScript helpers, Drizzle migrations, and the deployment workflow.

## Local commands

- `pnpm dev` — build the web apps and run the Worker on Cloudflare's local runtime. Open `http://localhost:8787/panel` for the restaurant panel.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e` — checks.
- `pnpm build` — build the landing page, Admin, Restaurant Panel, and Diner Page into `dist/`.
- `pnpm build:landing` — build the public landing page into `dist/landing/`.
- `pnpm db:generate`, `pnpm db:migrate:local`, `pnpm db:migrate:staging` — database commands.
- `pnpm db:seed:local` — insert two demo accounts in the local D1 database.
- `pnpm admin:bootstrap` — create the first admin one time. Set `TAPNOSH_BOOTSTRAP_ENV` (`local`, `staging`, or `production`), `TAPNOSH_ADMIN_USERNAME`, and `TAPNOSH_ADMIN_PASSWORD` in the environment first. The script refuses to run if an admin already exists and removes its temporary SQL file after use.
- `pnpm deploy:staging` — build and deploy the staging Worker.

After changing a web app, stop and restart `pnpm dev` to rebuild its assets and refresh Wrangler's asset manifest. If HTML loads but the panel is blank, restart the server and check the browser's network tab for missing JavaScript files.

The Worker expects per-environment Wrangler secrets for `BETTER_AUTH_SECRET`, `TURNSTILE_SECRET_KEY`, and `CHIP_KEY`. GitHub Actions also needs `CLOUDFLARE_API_TOKEN` as an environment secret and `CLOUDFLARE_ACCOUNT_ID`, `STAGING_D1_ID`, `STAGING_BASE_URL`, `PRODUCTION_D1_ID`, and `PRODUCTION_BASE_URL` as environment variables. The staging workflow applies migrations and verifies `/api/health`; production deploys only from `main`.

Read `AGENTS.md` and `docs/SPEC.md` before making changes.
