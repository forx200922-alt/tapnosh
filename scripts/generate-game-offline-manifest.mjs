import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { relative, resolve, sep } from "node:path";

const root = resolve("src/page/public/games");
const manifestPath = resolve(root, "offline-manifest.json");
const files = [];

async function visit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (path === manifestPath) continue;
    if (entry.isDirectory()) await visit(path);
    else if (entry.isFile() && !/\.(?:avif|bmp|gif|ico|jpe?g|png|psd|svg|webp)$/iu.test(entry.name)) files.push(relative(root, path).split(sep).join("/"));
  }
}

await visit(root);
files.sort();
const hash = createHash("sha256");
for (const file of files) { hash.update(file); hash.update(await readFile(resolve(root, file))); }
await writeFile(manifestPath, `${JSON.stringify({ files, revision: hash.digest("hex") }, null, 2)}\n`, "utf8");
console.log(`Wrote offline manifest for ${files.length} local game files`);
