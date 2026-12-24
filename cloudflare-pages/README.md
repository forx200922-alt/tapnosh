# Hosting Tapnosh on Cloudflare Pages

The Pages build produces `dist/_worker.js` and the static apps in `dist/`. The handler uses Pages' `ASSETS` binding and the existing Hono routes. The regular Wrangler Worker deployment remains available.

For Git integration, create a Pages project connected to the GitHub repository. Set the build command to `pnpm build:pages`, the output directory to `dist`, and the Node version to 22 or newer. Choose the intended production branch in the Pages dashboard. Configure `DB` as a D1 binding and `MEDIA` as an R2 binding for each environment before testing. Use separate resources for previews.

Set `BASE_URL` to the exact HTTPS Pages hostname or custom domain, and set `ENVIRONMENT` appropriately. Configure `BETTER_AUTH_SECRET`, `TURNSTILE_SECRET_KEY`, `CHIP_KEY`, and any optional values such as `TURNSTILE_SITE_KEY` as environment variables or encrypted secrets as appropriate. Keep secrets out of Git. Apply the project's D1 migrations to the selected database before serving traffic. Configure Cloudflare Access for `/admin` as described in `docs/SECURITY.md`.

For a CLI-managed Pages project, copy `wrangler.jsonc.example` to `cloudflare-pages/wrangler.jsonc`, replace every placeholder, and review the bindings. After building, deploy with `pnpm exec wrangler pages deploy dist --config cloudflare-pages/wrangler.jsonc`. Do not commit the filled-in configuration if it contains private settings.

Pages does not run the Worker's scheduled handler. Keep the existing scheduled Worker configured against the intended database for retention, account status and trivia jobs. Verify `/api/health`, login, media uploads and diner routes in the target environment. A successful build alone does not verify those bindings.
