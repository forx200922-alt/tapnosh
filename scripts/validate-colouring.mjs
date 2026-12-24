import { readFile, stat } from "node:fs/promises";
import { z } from "zod";

const Picture = z.strictObject({
  id: z.string().regex(/^(easy|medium|hard)-[a-z-]+$/),
  title: z.strictObject({ en: z.string().min(1), ru: z.string().min(1) }),
  category: z.string().min(1),
  level: z.enum(["easy", "medium", "hard"]),
  regionCount: z.number().int().positive(),
  estimatedMinutes: z.number().int().positive(),
  thumbnail: z.string().regex(/^[a-z-]+\.svg$/),
});
const manifest = z.array(Picture).length(48).parse(JSON.parse(await readFile(new URL("../content/colouring/manifest.json", import.meta.url), "utf8")));
const seen = new Set();
const counts = { easy: 0, medium: 0, hard: 0 };
const limits = { easy: [4, 10, 60], medium: [12, 30, 28], hard: [35, 90, 28] };

for (const picture of manifest) {
  if (seen.has(picture.id)) throw new Error(`Duplicate picture: ${picture.id}`);
  seen.add(picture.id);
  counts[picture.level] += 1;
  if (!picture.id.startsWith(`${picture.level}-`) || picture.thumbnail !== `${picture.id}.svg`) throw new Error(`Manifest mismatch: ${picture.id}`);
  const [minimum, maximum, minimumSize] = limits[picture.level];
  if (picture.regionCount < minimum || picture.regionCount > maximum) throw new Error(`Region count outside ${picture.level} range: ${picture.id}`);
  const path = new URL(`../content/colouring/studio/${picture.id}.svg`, import.meta.url);
  if ((await stat(path)).size > 8192) throw new Error(`Picture exceeds 8 KB: ${picture.id}`);
  const svg = await readFile(path, "utf8");
  if (!/<svg\b[^>]*viewBox="0 0 600 600"/u.test(svg)) throw new Error(`Wrong viewBox: ${picture.id}`);
  if (/<(?:script|foreignObject|image|iframe)\b|\b(?:href|xlink:href|on[a-z]+)\s*=|url\s*\(/iu.test(svg)) throw new Error(`Unsafe SVG content: ${picture.id}`);
  const regionGroup = /<g id="regions">([\s\S]*?)<\/g>/u.exec(svg)?.[1];
  if (!regionGroup) throw new Error(`Missing regions group: ${picture.id}`);
  if (!/<g id="outline"[^>]*pointer-events="none"/u.test(svg)) throw new Error(`Missing noninteractive outline: ${picture.id}`);
  const paths = [...regionGroup.matchAll(/<path\b[^>]*\/>/gu)].map((match) => match[0]);
  if (paths.length !== picture.regionCount) throw new Error(`Wrong region count: ${picture.id}`);
  const regionIds = new Set();
  for (const pathMarkup of paths) {
    const id = /\bid="([^"]+)"/u.exec(pathMarkup)?.[1];
    const number = Number(/\bdata-num="([^"]+)"/u.exec(pathMarkup)?.[1]);
    const d = /\bd="([^"]+)"/u.exec(pathMarkup)?.[1];
    if (!id || regionIds.has(id)) throw new Error(`Missing or duplicate region id: ${picture.id}`);
    regionIds.add(id);
    if (!Number.isInteger(number) || number < 1 || number > 24) throw new Error(`Invalid colour number: ${picture.id}/${id}`);
    if (!d || !/[zZ]\s*$/u.test(d)) throw new Error(`Open path: ${picture.id}/${id}`);
    const rectangle = /^M([\d.]+) ([\d.]+)H([\d.]+)V([\d.]+)H[\d.]+Z$/u.exec(d);
    if (!rectangle) throw new Error(`Region bounds cannot be verified: ${picture.id}/${id}`);
    const width = Number(rectangle[3]) - Number(rectangle[1]);
    const height = Number(rectangle[4]) - Number(rectangle[2]);
    if (width < minimumSize || height < minimumSize) throw new Error(`Region too small: ${picture.id}/${id}`);
  }
}

if (Object.values(counts).some((count) => count !== 16)) throw new Error(`Expected 16 pictures per level, found ${JSON.stringify(counts)}`);
process.stdout.write(`Validated ${manifest.length} pictures.\n`);
