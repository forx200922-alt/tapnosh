import { mkdir, rm, writeFile } from "node:fs/promises";

const [action, environment] = process.argv.slice(2);
if ((action !== "prepare" && action !== "cleanup") || (environment !== "staging" && environment !== "production")) {
  throw new Error("Usage: node scripts/write-worker-secrets.mjs <prepare|cleanup> <staging|production>");
}

const secretFile = new URL(`../.wrangler/${environment}-secrets.json`, import.meta.url);

if (action === "cleanup") {
  await rm(secretFile, { force: true });
} else {
  const secrets = {
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
    CHIP_KEY: process.env.CHIP_KEY,
  };

  for (const [name, value] of Object.entries(secrets)) {
    if (value === undefined || value.length === 0) {
      throw new Error(`Missing required Worker secret: ${name}`);
    }
  }

  await mkdir(new URL("../.wrangler/", import.meta.url), { recursive: true, mode: 0o700 });
  await writeFile(secretFile, `${JSON.stringify(secrets)}\n`, { mode: 0o600 });
}
