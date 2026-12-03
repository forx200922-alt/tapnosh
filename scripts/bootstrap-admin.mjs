import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { hashPassword } from "better-auth/crypto";

const environment = process.env.TAPNOSH_BOOTSTRAP_ENV;
const username = process.env.TAPNOSH_ADMIN_USERNAME?.trim().toLowerCase();
const password = process.env.TAPNOSH_ADMIN_PASSWORD;

if (!environment || !["local", "staging", "production"].includes(environment)) {
  throw new Error("Set TAPNOSH_BOOTSTRAP_ENV to local, staging, or production.");
}
if (!username || !/^[a-z0-9._-]{3,32}$/u.test(username)) {
  throw new Error("TAPNOSH_ADMIN_USERNAME must be 3–32 lowercase letters, numbers, dots, underscores, or hyphens.");
}
if (!password || password.length < 10 || password.length > 128) {
  throw new Error("TAPNOSH_ADMIN_PASSWORD must be 10–128 characters.");
}

const databaseName = environment === "local" ? "tapnosh-local" : `tapnosh-${environment}`;
const wrangler = join(process.cwd(), "node_modules", "wrangler", "bin", "wrangler.js");
const targetArgs = environment === "local" ? ["--local"] : ["--remote", "--env", environment];

function execute(args) {
  const result = spawnSync(process.execPath, [wrangler, "d1", "execute", databaseName, ...targetArgs, ...args], {
    cwd: process.cwd(), encoding: "utf8", windowsHide: true,
  });
  if (result.error || result.status !== 0) throw new Error("Wrangler D1 command failed. Check the selected account and environment.");
  return result.stdout;
}

function readAdminCount(output) {
  const start = output.indexOf("[");
  if (start < 0) throw new Error("Could not read the admin count from Wrangler.");
  const parsed = JSON.parse(output.slice(start));
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  for (const entry of entries) {
    for (const row of entry.results ?? []) {
      if (typeof row.admin_count === "number") return row.admin_count;
    }
  }
  throw new Error("Could not read the admin count from Wrangler.");
}

const result = execute(["--command", "SELECT COUNT(*) AS admin_count FROM user WHERE role = 'admin'", "--json"]);
if (readAdminCount(result) !== 0) throw new Error("An admin already exists in this environment; bootstrap is one-time only.");

const now = Date.now();
const id = createUlid(now);
const authAccountId = createUlid(now + 1);
const email = `${username}@admins.tapnosh.invalid`;
const passwordHash = await hashPassword(password);
const sql = [
  "INSERT INTO user (id, name, email, emailVerified, image, createdAt, updatedAt, username, role, accountId, mustChangePassword)",
  `VALUES ('${id}', 'Tapnosh Admin', '${email}', 0, NULL, ${now}, ${now}, '${username}', 'admin', NULL, 0);`,
  "INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)",
  `VALUES ('${authAccountId}', '${id}', 'credential', '${id}', '${passwordHash}', ${now}, ${now});`,
].join("\n");

const directory = await mkdtemp(join(tmpdir(), "tapnosh-admin-"));
const sqlPath = join(directory, "bootstrap.sql");
try {
  await writeFile(sqlPath, sql, { encoding: "utf8", mode: 0o600 });
  execute(["--file", sqlPath]);
  process.stdout.write(`Created the first admin user '${username}' in ${environment}.\n`);
} finally {
  await rm(directory, { recursive: true, force: true });
}

function createUlid(timestamp) {
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let time = BigInt(timestamp);
  let encodedTime = "";
  for (let index = 0; index < 10; index += 1) {
    encodedTime = alphabet[Number(time & 31n)] + encodedTime;
    time >>= 5n;
  }
  let random = 0n;
  for (const byte of randomBytes(10)) random = (random << 8n) | BigInt(byte);
  let encodedRandom = "";
  for (let index = 0; index < 16; index += 1) {
    encodedRandom = alphabet[Number(random & 31n)] + encodedRandom;
    random >>= 5n;
  }
  return encodedTime + encodedRandom;
}
