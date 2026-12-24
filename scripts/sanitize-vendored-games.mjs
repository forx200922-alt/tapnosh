import { readFile, writeFile } from "node:fs/promises";

const games = ["2048", "asteroids", "astray-3d", "parity", "prism", "sudoku", "zop"];

for (const game of games) {
  const path = new URL(`../src/page/public/games/${game}/index.html`, import.meta.url);
  const original = await readFile(path, "utf8");
  let html = original;
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, (tag) =>
    /GoogleAnalyticsObject|Clay\(['"]init['"]|fbAsyncInit|adsbygoogle|(?:src|href)\s*=\s*['"](?:https?:)?\/\//iu.test(tag) ? "" : tag);
  html = html.replace(/<link\b[^>]*href\s*=\s*['"](?:https?:)?\/\/[^>]*>/giu, "");
  html = html.replace(/<a\b[^>]*href\s*=\s*['"](?:https?:)?\/\/[^>]*>([\s\S]*?)<\/a>/giu, "$1");
  html = html.replace(/<ins\b[^>]*class\s*=\s*['"]adsbygoogle['"][^>]*><\/ins>/giu, "");
  html = html.replace(/<div\b[^>]*class\s*=\s*['"]fb-like['"][^>]*><\/div>/giu, "");
  if (game === "zop" && !html.includes(".z-footer .right{display:none")) {
    html = html.replace(/<\/head>/iu, "<style>.z-footer .right{display:none!important}.z-game-over .buttons .button:first-child{display:none!important}</style></head>");
  }
  if (game === "zop") html = html.replace(/Clay\("client\.share\.any",\{text:[^}]*\}\)/gu, "void 0");
  if (game === "prism" && !html.includes("#share{display:none")) {
    html = html.replace(/<\/head>/iu, "<style>#share{display:none!important}</style></head>");
  }
  if (html !== original) await writeFile(path, html, "utf8");
}

const prismPath = new URL("../src/page/public/games/prism/js/main.js", import.meta.url);
const prismOriginal = await readFile(prismPath, "utf8");
let prism = prismOriginal;
prism = prism.replace(/Events\.on\('gameOver', function\(\) \{[\s\S]*?\n\}\)\s*\n\s*Events\.on\('gameOverAdRemoved'/u,
  "Events.on('gameOver', function() { Events.emit('gameOverAdRemoved') })\n\nEvents.on('gameOverAdRemoved'");
prism = prism.replace(/\s*var \$challengeButton = document\.createElement\('button'\)[\s\S]*?Events\.emit\('challengeFriend'\)\s*\}\)/u, "");
prism = prism.replace(/\s*\$gameOverBox\.appendChild\(\$challengeButton\)/u, "");
prism = prism.replace(/Events\.on\('challengeFriend', function\(\) \{[\s\S]*?\n\}\)\s*\n/u, "");
prism = prism.replace(/Clay\('ui\.ads\.banner'[\s\S]*?(?=window\.addEventListener\('load')/u, "");
if (prism !== prismOriginal) await writeFile(prismPath, prism, "utf8");
