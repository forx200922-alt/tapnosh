import { readFile, writeFile } from "node:fs/promises";

const environment = process.argv[2];
if (environment !== "staging" && environment !== "production") {
  throw new Error("Pass staging or production as the target environment");
}

const prefix = environment.toUpperCase();
const configPath = new URL("../wrangler.jsonc", import.meta.url);
const config = JSON.parse(await readFile(configPath, "utf8"));
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || config.account_id;
const databaseId = process.env[`${prefix}_D1_ID`] || config.env[environment].d1_databases[0].database_id;
const baseUrl = process.env[`${prefix}_BASE_URL`] || config.env[environment].vars?.BASE_URL;
const turnstileSiteKey = process.env[`${prefix}_TURNSTILE_SITE_KEY`] || config.env[environment].vars?.TURNSTILE_SITE_KEY;

if (accountId === undefined || !/^[a-f\d]{32}$/i.test(accountId)) {
  throw new Error("CLOUDFLARE_ACCOUNT_ID must be a 32-character account ID");
}
if (databaseId === undefined || !/^[a-f\d-]{36}$/i.test(databaseId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(databaseId)) {
  throw new Error(`${prefix}_D1_ID must be a D1 database ID`);
}
if (baseUrl !== undefined && new URL(baseUrl).protocol !== "https:") {
  throw new Error(`${prefix}_BASE_URL must be an HTTPS URL`);
}

config.account_id = accountId;
config.env[environment].d1_databases[0].database_id = databaseId;
config.env[environment].vars ??= {};
if (baseUrl !== undefined) {
  config.env[environment].vars.BASE_URL = baseUrl;
}
if (turnstileSiteKey !== undefined) {
  config.env[environment].vars.TURNSTILE_SITE_KEY = turnstileSiteKey;
}
await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
