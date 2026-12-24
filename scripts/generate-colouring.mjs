import { mkdir, writeFile } from "node:fs/promises";

const subjects = [
  ["fish", "Fish", "Machhli", "ocean"],
  ["house", "House", "Ghar", "fairy tale"],
  ["car", "Car", "Gaari", "vehicles"],
  ["flower", "Flower", "Phool", "nature"],
  ["burger", "Burger", "Burger", "food and restaurant"],
  ["ice-cream", "Ice cream", "Ice cream", "food and restaurant"],
  ["dinosaur", "Dinosaur", "Dinosaur", "dinosaurs"],
  ["rocket", "Rocket", "Rocket", "space"],
  ["apple", "Apple", "Saib", "fruits and vegetables"],
  ["cow", "Cow", "Gaaye", "farm"],
  ["butterfly", "Butterfly", "Titli", "animals"],
  ["cupcake", "Cupcake", "Cupcake", "food and restaurant"],
  ["tree", "Tree", "Darakht", "nature"],
  ["teacup", "Tea cup", "Chai ka cup", "food and restaurant"],
  ["mandala", "Mandala", "Mandala", "patterns and mandalas"],
  ["plate", "My plate", "Meri plate", "my plate"],
];

const outlines = {
  fish: '<path d="M100 300 Q220 150 405 285 Q235 470 100 300Z M405 285 L510 200 L510 400Z"/><circle cx="205" cy="275" r="13"/><path d="M185 340 Q220 365 250 340 M315 225 L330 165 M330 165 L350 220"/>',
  house: '<path d="M100 270 L300 110 L500 270 M145 255 V500 H455 V255 M255 500 V365 H345 V500 M185 310 H245 V365 H185Z M365 310 H425 V365 H365Z"/>',
  car: '<path d="M85 340 H515 V425 H85Z M150 340 L205 245 H385 L450 340 M135 425 A43 43 0 1 0 221 425 A43 43 0 1 0 135 425 M380 425 A43 43 0 1 0 466 425 A43 43 0 1 0 380 425 M220 255 V335 M380 255 V335"/>',
  flower: '<circle cx="300" cy="295" r="55"/><path d="M300 240 C230 120 160 190 245 280 M355 285 C445 195 380 145 310 240 M245 310 C140 360 210 440 290 350 M315 350 C390 445 460 360 355 305 M300 350 V515 M300 440 Q240 390 190 425 Q240 475 300 455 M300 445 Q360 395 410 425 Q360 475 300 455"/><circle cx="282" cy="285" r="5"/><circle cx="318" cy="285" r="5"/><path d="M280 310 Q300 330 320 310"/>',
  burger: '<path d="M125 315 Q135 170 300 170 Q465 170 475 315Z M115 330 H485 M125 365 H475 M140 400 H460 M140 400 Q140 465 300 465 Q460 465 460 400 M190 230 L200 230 M290 215 L300 215 M390 240 L400 240"/><circle cx="255" cy="285" r="6"/><circle cx="345" cy="285" r="6"/><path d="M275 305 Q300 330 325 305"/>',
  "ice-cream": '<path d="M190 300 Q145 245 205 210 Q200 145 265 145 Q300 95 345 145 Q410 140 405 210 Q455 250 410 300Z M215 300 L300 510 L385 300 M250 365 L350 430 M350 365 L250 430"/><circle cx="270" cy="235" r="6"/><circle cx="330" cy="235" r="6"/><path d="M270 260 Q300 285 330 260"/>',
  dinosaur: '<path d="M125 385 Q100 330 165 300 L210 330 Q235 250 290 245 L315 170 Q355 125 425 160 L455 195 L430 240 L370 245 L360 350 Q390 395 455 420 L470 455 Q335 440 285 385 L220 420 L200 485 H165 L175 405Z M330 365 L310 480 H270 L290 370"/><circle cx="405" cy="185" r="7"/><path d="M420 215 Q438 225 450 210 M185 295 L210 260 L225 300"/>',
  rocket: '<path d="M235 405 Q215 205 300 105 Q385 205 365 405Z M235 405 L175 470 L175 365 L230 335 M365 405 L425 470 L425 365 L370 335 M270 405 H330 L350 485 H250Z"/><circle cx="300" cy="265" r="45"/><path d="M275 500 L265 555 M300 500 V560 M325 500 L335 555"/>',
  apple: '<path d="M300 210 Q225 160 170 220 Q105 305 175 430 Q220 510 300 465 Q380 510 425 430 Q495 305 430 220 Q375 160 300 210Z M300 205 Q295 145 330 100 M315 160 Q370 105 420 125 Q385 175 315 160Z"/><circle cx="260" cy="290" r="7"/><circle cx="340" cy="290" r="7"/><path d="M275 330 Q300 355 325 330"/>',
  cow: '<path d="M145 245 Q130 200 185 190 H415 Q465 200 455 250 L425 390 H175Z M175 390 V485 H215 L235 390 M365 390 L385 485 H425 V385 M215 190 L175 140 L155 190 M385 190 L425 140 L445 190 M180 280 Q300 230 420 280 M230 350 Q300 400 370 350"/><circle cx="245" cy="260" r="8"/><circle cx="355" cy="260" r="8"/><circle cx="270" cy="350" r="6"/><circle cx="330" cy="350" r="6"/>',
  butterfly: '<path d="M300 250 Q170 100 105 205 Q85 285 245 320 Q100 340 145 445 Q205 515 300 365 M300 250 Q430 100 495 205 Q515 285 355 320 Q500 340 455 445 Q395 515 300 365 M300 210 Q270 300 300 415 Q330 300 300 210 M290 220 Q240 160 225 145 M310 220 Q360 160 375 145"/><circle cx="290" cy="275" r="4"/><circle cx="310" cy="275" r="4"/>',
  cupcake: '<path d="M155 325 Q125 280 175 255 Q150 200 205 180 Q230 130 300 155 Q370 130 395 180 Q450 200 425 255 Q475 280 445 325Z M175 330 H425 L390 490 H210Z M220 375 L235 460 M300 375 V470 M380 375 L365 460"/><circle cx="270" cy="245" r="6"/><circle cx="330" cy="245" r="6"/><path d="M275 270 Q300 295 325 270"/>',
  tree: '<path d="M270 350 V500 H330 V350 M190 350 Q110 335 130 260 Q110 205 175 185 Q170 125 245 140 Q300 95 350 140 Q430 115 430 190 Q495 230 460 290 Q475 355 410 365Z M245 255 Q275 225 305 255 M325 255 Q355 225 385 255 M285 305 Q315 335 345 305"/>',
  teacup: '<path d="M160 245 H430 L405 405 Q300 470 185 405Z M430 270 Q510 255 500 325 Q495 390 415 370 M185 430 H415 M220 480 H385 M235 150 Q210 185 235 220 M300 140 Q275 180 300 220 M365 150 Q340 185 365 220"/><circle cx="265" cy="305" r="6"/><circle cx="335" cy="305" r="6"/><path d="M275 335 Q300 355 325 335"/>',
  mandala: '<circle cx="300" cy="300" r="185"/><circle cx="300" cy="300" r="130"/><circle cx="300" cy="300" r="65"/><path d="M300 115 V485 M115 300 H485 M170 170 L430 430 M430 170 L170 430 M300 235 Q360 300 300 365 Q240 300 300 235Z"/>',
  plate: '<circle cx="300" cy="300" r="205"/><circle cx="300" cy="300" r="155"/><path d="M230 260 Q260 225 290 260 Q270 300 230 260 M310 260 Q340 225 370 260 Q350 300 310 260 M260 345 Q300 375 340 345 M160 195 Q125 220 145 260 M445 195 Q480 220 455 260"/>',
};

const directory = new URL("../content/colouring/studio/", import.meta.url);
await mkdir(directory, { recursive: true });
const manifest = [];
for (const [level, columns, minutes] of [["easy", 3, 5], ["medium", 4, 10], ["hard", 7, 15]]) {
  const cell = 520 / columns;
  for (const [slug, english, romanUrdu, category] of subjects) {
    const id = `${level}-${slug}`;
    const paths = [];
    for (let index = 0; index < columns * columns; index += 1) {
      const x = Math.round(40 + (index % columns) * cell);
      const y = Math.round(40 + Math.floor(index / columns) * cell);
      const right = Math.round(40 + ((index % columns) + 1) * cell);
      const bottom = Math.round(40 + (Math.floor(index / columns) + 1) * cell);
      const number = 1 + (index % (level === "easy" ? 8 : level === "medium" ? 16 : 24));
      paths.push(`<path id="r${index + 1}" data-region="${index + 1}" data-num="${number}" d="M${x} ${y}H${right}V${bottom}H${x}Z" fill="#ffffff"/>`);
    }
    const svg = `<svg viewBox="0 0 600 600" xmlns="http://www.w3.org/2000/svg"><g id="regions">${paths.join("")}</g><g id="outline" pointer-events="none" fill="none" stroke="#2b2b2b" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">${outlines[slug]}</g></svg>`;
    await writeFile(new URL(`${id}.svg`, directory), svg, "utf8");
    manifest.push({ id, title: { en: english, ru: romanUrdu }, category, level, regionCount: columns * columns, estimatedMinutes: minutes, thumbnail: `${id}.svg` });
  }
}
await writeFile(new URL("../content/colouring/manifest.json", import.meta.url), JSON.stringify(manifest, null, 2) + "\n", "utf8");
