# Admin responsive design verification

The admin layout was checked in Chromium at 1024 × 574, 526 × 557 and 375 × 557. The responsive test uses intercepted API responses and does not write to live records.

The test covers navigation and scroll reset, dashboard metrics, account payment and delete dialogs, restaurant details, card selection and editing, QR links, card generation feedback, support empty states, billing fields, riddle search and pagination, and landing preview.

## Build sizes

The production diner entry measured 169.67 kB raw and 58.31 kB gzip, below the 120 kB gzip budget. Its CSS measured 59.12 kB raw and 12.86 kB gzip. The admin entry measured 562.88 kB raw and 163.19 kB gzip. Vite reports its existing large-chunk warning.

## Reproduce

Run `pnpm build:admin`, then `pnpm exec vite preview --config vite.admin.config.ts --host 127.0.0.1 --port 5197` in a separate terminal. Set `PLAYWRIGHT_BASE_URL` to `http://127.0.0.1:5197` and run `pnpm exec playwright test tests/e2e/admin-responsive.spec.ts`. Run `pnpm typecheck` for strict TypeScript verification.
