# Tapnosh Security Rules

This file wins over every other document when there is a conflict. Words used: **MUST** and **MUST NOT** are not optional. If a rule here cannot be followed, stop and ask the owner; never work around it.

---

## 1. What we protect, and from whom

**What matters most:**

1. **Restaurant and business data:** accounts, payment records, restaurant details, owner logins. A leak or a change by the wrong person damages trust and the business.
2. **The integrity of the cards:** if someone changes where a card points, a diner could be sent to a harmful site, and the restaurant will blame Tapnosh.
3. **The fairness of rewards:** spins, vouchers and prize caps. Abuse costs restaurants money.
4. **Diners' privacy:** especially location. Children use the Kids' Corner.
5. **Availability:** a table card that does not open is a broken product.

**Who might attack, and how:**

| Who | What they try |
|---|---|
| A curious or mischievous diner | Rewrite the NFC card with their phone, replay old links, fake their location, spam spins and hearts, type scripts into fields |
| A competing or unhappy restaurant | Read another restaurant's data, break its page, get free features |
| An automated bot | Guess logins, flood public endpoints, fill the database |
| Someone who steals an owner's phone or password | Edit menus, payment details or prizes |
| A mistake by us or by the AI agent | Leak a secret, remove a permission check, log coordinates |

## 2. Trust boundaries

Nothing from the phone is trusted. Everything the browser sends is a suggestion: ids, prices, times, scores, locations, answers. The server re-checks permissions, limits, time and results on every request.

Three zones, kept apart:

- **Public** (diner page and public API): anonymous, rate limited, no secrets, only the data a diner may see.
- **Owner** (Restaurant Panel): authenticated, limited to one account's data.
- **Admin** (Craftivance): authenticated, protected a second time by Cloudflare Access.

## 3. Accounts, passwords and sessions

1. Passwords MUST be hashed by the auth library with its strong default algorithm. MUST NOT be stored, logged or emailed in plain text.
2. Minimum password length 10. Reject passwords found in a common-password list.
3. Login attempts: 5 failures per username in 15 minutes locks that username for 15 minutes. Also rate limit by IP. The error message is always the same (invalid username or password) and never says which part was wrong.
4. There is no email-based reset. Only the admin can reset an owner's password, which creates a temporary password shown once. The owner MUST change it at next login.
5. Sessions use cookies that are `HttpOnly`, `Secure` and `SameSite=Lax`. Session lifetime: 30 days for owners with sliding renewal, 12 hours for admin. Logout destroys the session on the server.
6. Changing a password logs out every other session of that user.
7. The Admin MUST sit behind Cloudflare Access (one-time code to the business owner's email) in addition to its own login.
8. The business owner's Cloudflare, GitHub and email accounts MUST use two-factor authentication. Compromise of any of them compromises everything.

## 4. Authorization (who may do what)

1. Roles: `admin`, `owner`, public. Every non-public route declares its required role, and a test fails if a route has none.
2. **Every owner query MUST filter by the session's `account_id`.** The id of the account is never taken from the request body or URL as the source of truth.
3. Every id from the client (dish, deal, prize, restaurant) is looked up together with the owner's account, so a guessed id of another account returns not found.
4. Feature access is checked on the server by pack and plan (`pack_required`, `server_features_disabled`). Hiding a button in the page is not security.
5. Required tests: for each owner endpoint, a test where owner A tries to read and change owner B's data and fails.

`tests/unit/route-authorization.test.ts` enumerates registered `/api/admin/*` and `/api/panel/*` routes and asserts that requests without a session are rejected before reaching handlers.

## 5. Input validation and injection

1. Every request body, query and header value is validated with Zod. Unknown fields are rejected or dropped. Lengths are limited as in the spec.
2. All database access uses bound parameters through Drizzle. MUST NOT build SQL by joining strings.
3. All text shown on a page is escaped by the framework. MUST NOT use `innerHTML`, `dangerouslySetInnerHTML` or similar with user text. Restaurant text (names, dishes, deals, testimonials) is plain text only.
4. Links entered by owners (social, Google review, payment) MUST be `https` and on an allowed pattern; never `javascript:` or `data:`.
5. Phone numbers, colors, hours and coordinates are parsed into strict formats, not stored as free text.
6. Redirects only go to addresses built from `BASE_URL` and the card's own record. No open redirects.

## 6. Public endpoint abuse

1. Every public write (heart, spin, riddle answer and restart, Trivia join/start/answer/solo scoring) requires a valid device token and a Turnstile token verified on the server.
2. Rate limits (per device and per IP): hearts 30 per minute, events 60 per minute, spin 5 per minute, trivia answers 60 per minute, login as in section 3. Return `rate_limited`.
3. The device token is a random 128-bit value. The server stores only a hash. A missing or invalid token gets a new one and never reveals whether another existed.
4. Device tokens identify a browser, not a person. They are a fairness tool, not a security boundary, and they can be cleared. Prize caps and the 48 hour voucher expiry are what limit the damage; keep both.
5. Public responses contain only what a diner may see: no billing data, no account ids, no chip data, no unpublished content, no content of packs the account does not own.
6. Cache public data for at most 60 seconds so changes (and paused pages) take effect quickly.

## 7. Location and privacy

1. Location is requested only when a feature needs it, after an explanation (see UX-RULES.md).
2. The server computes pass or fail. It MUST NOT store, log or return coordinates or accuracy. Error responses do not include the distance.
3. Diner records include a hashed device token, hearts, spin and riddle records, vouchers, streak and anonymous events. Trivia also stores filtered 2–20 character display names, scores and play dates for its restaurant top-ten board; no phone numbers or emails are collected.
4. Trivia display names are server-filtered for profanity before being stored or shown to other players. Never accept a client score or answer key as authoritative.
5. Kids' games send only a `game_play` event with the game name. Cartoons load YouTube thumbnails and, after a tap, a privacy-enhanced YouTube player. Do not add tracking or analytics for cartoons. The player can contact YouTube under its policies.
6. The Privacy and Terms page states exactly this, in plain language, and is linked from every page. If the product ever collects something new, the page is updated first.
7. Data retention: events older than 12 months are deleted; trivia rooms are deleted after 24 hours; top-ten leaderboard entries remain for all-time rankings and are deleted with their restaurant; expired vouchers are kept for 30 days for support, then deleted. A deleted account's restaurants, cards, dishes and photos are deleted (cards are retired and keep no restaurant link).

## 8. NFC cards and the printed address

1. Every chip MUST be programmed with the card address (`BASE_URL/t/{code}`) and **write-protected with a password**. A chip that anyone can rewrite is a way to send diners to a harmful site.
2. Chip passwords are stored encrypted with AES-GCM using the `CHIP_KEY` secret. A new random IV is used for every encryption. Revealing a password requires the admin to enter their own password again, and writes an audit log entry. Exports of the programming sheet do the same.
3. Do not permanently lock chips. The ability to rewrite them with the password is the recovery plan for a changed address.
4. The card code is random and carries no information. Reassigning a card changes the database mapping, so a returned card never needs rewriting.
5. Periodically (every visit or at least every 6 months), tap each card and confirm it opens the correct page. If a card has been tampered with, replace the chip and rotate its code.
6. The QR code encodes the same address. QR codes cannot be changed once printed, so `BASE_URL` MUST be final and under the owner's control before printing.

## 9. Spins, vouchers and trivia (fairness)

1. Spin outcomes, prize caps, the 2 per day limit, the day boundary and the opening hours check are all decided on the server with the server's clock in `Asia/Karachi`.
2. The prize cap check is part of the insert so that two simultaneous spins cannot both win the last prize.
3. A voucher belongs to the device that won it, expires 48 hours after winning, and can be redeemed once. Redeeming is final and atomic.
4. Trivia answers are accepted only inside the server-derived answering window; the correct option is never sent before the reveal phase.
5. Use `crypto.getRandomValues` for every random choice that affects a prize.

## 10. Uploads

1. Accept only JPEG, PNG and WebP. Check the real content type from the file bytes, not the filename or the header.
2. Limit each file to 3 MB after browser compression. Reject others.
3. Store under server-generated keys; never use the uploaded name in a path.
4. Serve images with `Content-Type` fixed to the image type, `X-Content-Type-Options: nosniff`, and immutable caching.
5. Only the owner's own account can upload to its restaurants. Replacing an image deletes the old object.

## 11. Browser protections (headers)

Set these on every response from the Worker:

```
Content-Security-Policy: default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src 'self' https://challenges.cloudflare.com https://h5p.org https://html-classic.itch.zone https://www.youtube-nocookie.com; img-src 'self' data: blob: https://i.ytimg.com; style-src 'self' 'unsafe-inline'; connect-src 'self' https://challenges.cloudflare.com; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
```

Adjust the policy if a rule blocks something the spec requires, but never loosen it with `unsafe-eval` or wildcard sources. Say so in the report.

**CSRF:** state-changing requests accept only `POST`, `PUT`, `PATCH` and `DELETE`, require a matching `Origin` header, and rely on `SameSite=Lax` cookies. No state change through `GET`.

**CORS:** no cross-origin access. Do not add `Access-Control-Allow-Origin: *`.

## 12. Secrets and configuration

1. Secrets (`CHIP_KEY`, the auth secret, the Turnstile secret, any API keys) live only in Wrangler secrets per environment. Staging and production use different values.
2. Files that hold secrets (`.env`, `.dev.vars`) MUST be listed in `.gitignore` before the first commit. Add a pre-commit check that refuses commits containing key-like strings.
3. If a secret is ever pasted into code, a commit, a chat or a log, treat it as leaked: rotate it immediately.
4. MUST NOT paste secrets, passwords or real customer data into an AI agent session. Use the seed script's fake data.
5. The production database is never used for local testing.

## 13. Dependencies and the AI agent

1. Use a lockfile and exact versions. Add a dependency only when needed; for each new one, state in the report what it is, why, and whether it is actively maintained.
2. Run `pnpm audit` in CI and fail the build on high or critical findings.
3. Prefer widely used, maintained libraries. Do not add a package that has few users, no recent updates or an unclear owner.
4. Never use a package that runs install scripts without reading them.
5. **Review every change the AI agent makes before it is merged.** Look especially at auth, permissions, queries, headers and anything that touches secrets. A passing test is not proof of safety.
6. Agents MUST NOT disable a check, lower a limit, skip a test or add a bypass to make something work. If they think one is necessary, they ask first.

## 14. Logging, monitoring and backups

1. Log: request id, route, status, role, account id (when known) and error codes. MUST NOT log passwords, tokens, chip passwords, coordinates, accuracy, full request bodies or image data.
2. The audit log records: logins of admin, password resets, payments recorded and voided, chip password reveals, exports, account cancellations and deletions.
3. Alerts: the site is down, error rate spikes, login failures spike, rate limits trigger unusually often.
4. D1 Time Travel is on. A weekly export goes to a private R2 bucket. A restore from both MUST be tested before launch and every six months after.
5. Photos live in a private R2 bucket served only through the Worker.

## 15. If something goes wrong

1. **Stop the damage:** pause the affected restaurant or feature, or the whole site, using the account status or a Worker route switch.
2. **Rotate:** change every secret that might be exposed and force a logout of all sessions.
3. **Check:** use the audit log, request logs and database to see what was touched.
4. **Restore:** from Time Travel or the weekly export if data was changed.
5. **Tell:** if a restaurant's data was exposed, tell that restaurant promptly and plainly.
6. **Learn:** write down what happened and add a test or a rule so it cannot happen again.

## 16. Required security tests

- An owner cannot read or change another account's data (every owner route).
- Every non-public route rejects unauthenticated requests.
- Login lock after 5 failures; same error message for wrong username and wrong password.
- A paused account's page returns only the paused message.
- Spin: 2 per day limit, reset at midnight `Asia/Karachi`, cap check with two simultaneous spins, location pass and fail without any coordinates stored.
- Voucher: redeem twice fails; expired voucher fails.
- Public write endpoints fail without a Turnstile token and with a bad one.
- Text such as `<script>alert(1)</script>` entered in every owner field is displayed as text and never runs.
- Uploading a non-image or an oversized file is refused.
- Chip passwords round-trip through encryption and never appear in logs or responses.
- Security headers are present on every response.

## 17. Before every release

- [ ] `pnpm audit` shows no high or critical issues.
- [ ] All required security tests pass.
- [ ] No secret in the repository, the history or the logs.
- [ ] Headers checked on the staging site.
- [ ] Rate limits and Turnstile active on every public write.
- [ ] Cloudflare Access active on `/admin`.
- [ ] Backup restore tested within the last six months.
- [ ] Privacy and Terms page matches what the system really collects.
- [ ] Two-factor authentication on the owner's Cloudflare, GitHub and email accounts.
