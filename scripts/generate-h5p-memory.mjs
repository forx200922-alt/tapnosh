import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const gameRoot = resolve(projectRoot, "src/page/public/games/h5p-memory");
const artworkRoot = resolve(projectRoot, "content/colouring");
const playerRoot = resolve(projectRoot, "node_modules/h5p-standalone/dist");

copyFileSync(resolve(playerRoot, "frame.bundle.js"), resolve(gameRoot, "frame.bundle.js"));
const playerCss = readFileSync(resolve(playerRoot, "styles/h5p.css"), "utf8");
const localPlayerCss = playerCss
  .replace(/^\s*\*width:\s*100%;\r?\n/gmu, "")
  .replace(/url\((['"]?)(\.\.\/(?:fonts|images)\/[^)'"\s]+)\1\)/gu, (_match, _quote, sourceUrl) => {
    const sourcePath = sourceUrl.split(/[?#]/u)[0];
    const localPath = sourcePath.slice(3);
    const destination = resolve(gameRoot, localPath);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(resolve(playerRoot, "styles", sourcePath), destination);
    return `url('${localPath}')`;
  });
for (const license of ["fonts/inter/LICENSE.txt", "fonts/open-sans/OFL.txt"]) {
  const destination = resolve(gameRoot, license);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(resolve(playerRoot, license), destination);
}
writeFileSync(resolve(gameRoot, "h5p.css"), localPlayerCss);

const cards = [
  { source: "burger.svg", image: "burger.svg", en: "Burger", ur: "Burger" },
  { source: "car.svg", image: "car.svg", en: "Car", ur: "Gaari" },
  { source: "fish.svg", image: "fish.svg", en: "Fish", ur: "Machhli" },
  { source: "flower.svg", image: "flower.svg", en: "Flower", ur: "Phool" },
  { source: "house.svg", image: "house.svg", en: "House", ur: "Ghar" },
  { source: "ice-cream.svg", image: "ice-cream.svg", en: "Ice cream", ur: "Ice cream" },
  { source: "studio/easy-apple.svg", image: "apple.svg", en: "Apple", ur: "Seb" },
  { source: "studio/easy-butterfly.svg", image: "butterfly.svg", en: "Butterfly", ur: "Titli" },
];

const locales = {
  en: {
    cardTurns: "Card turns",
    timeSpent: "Time spent",
    feedback: "Great work!",
    tryAgain: "Play again",
    closeLabel: "Close",
    label: "Memory Match. Find the matching pictures.",
    labelInstructions: "Use arrow keys to move. Press Enter or Space to turn a card.",
    done: "All cards found.",
    cardPrefix: "Card %num:",
    cardUnturned: "Not turned yet. Tap to turn.",
    cardTurned: "Turned.",
    cardMatched: "Match found.",
    cardMatchedA11y: "Your cards match!",
    cardNotMatchedA11y: "These cards do not match. Turn another card and try again.",
  },
  ur: {
    cardTurns: "Card palatne ki tadaad",
    timeSpent: "Laga hua waqt",
    feedback: "Shabash!",
    tryAgain: "Dobara khelein",
    closeLabel: "Band karein",
    label: "Memory Match. Milti tasveerein dhoondein.",
    labelInstructions: "Cards tak jane ke liye arrow keys. Card palatne ke liye Enter ya Space dabayein.",
    done: "Tamam cards mil gaye.",
    cardPrefix: "Card %num:",
    cardUnturned: "Abhi nahi palta. Palatne ke liye tap karein.",
    cardTurned: "Palat diya.",
    cardMatched: "Jor mil gaya.",
    cardMatchedA11y: "Cards ka jor mil gaya!",
    cardNotMatchedA11y: "Yeh cards match nahi huay. Doosra card palat kar koshish karein.",
  },
};

for (const [locale, strings] of Object.entries(locales)) {
  for (const pairCount of [4, 6, 8]) {
    const contentRoot = resolve(gameRoot, "content", `${locale}-${pairCount}`);
    const imageRoot = resolve(contentRoot, "images");
    mkdirSync(imageRoot, { recursive: true });
    const selectedCards = cards.slice(0, pairCount);
    for (const card of selectedCards) {
      copyFileSync(resolve(artworkRoot, card.source), resolve(imageRoot, card.image));
    }
    const content = {
      cards: selectedCards.map((card) => ({
        description: card[locale],
        image: {
          path: `images/${card.image}`,
          mime: "image/svg+xml",
          copyright: { license: "U", author: "Tapnosh" },
          width: 512,
          height: 512,
        },
        imageAlt: card[locale],
        matchAlt: card[locale],
      })),
      l10n: strings,
      behaviour: { useGrid: true, allowRetry: true },
      lookNFeel: { themeColor: "#D99A2B" },
    };
    writeFileSync(resolve(contentRoot, "content.json"), `${JSON.stringify(content, null, 2)}\n`);
  }
}
