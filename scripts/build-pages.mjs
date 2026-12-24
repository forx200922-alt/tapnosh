import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

// Pages advanced mode uses the same bundled request handler as the Worker.
const temporaryDirectory = await mkdtemp(join(tmpdir(), "tapnosh-pages-"));
try {
  const result = spawnSync(process.execPath, [
    resolve("node_modules/wrangler/bin/wrangler.js"), "deploy", "--dry-run",
    "--env", "", "--outdir", temporaryDirectory,
  ], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Wrangler could not bundle the Pages handler");
  const bundle = await readFile(join(temporaryDirectory, "index.js"), "utf8");
  await writeFile(resolve("dist/_worker.js"), bundle.replace(/^\/\/# sourceMappingURL=.*$/mu, ""));
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
