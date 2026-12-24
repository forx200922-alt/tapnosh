// Locale labels for the adapted Jochen Voss sliding puzzle.
const language = new URLSearchParams(window.location.search).get("lang") === "ur" ? "ur" : "en";
const strings = {
  en: {
    title: "Sliding Picture Puzzle",
    instructions: "Slide the pieces into place to reveal the food picture.",
    start: "Start the game",
    attribution: "Original puzzle by Jochen Voss. Tapnosh adapted it for this game page.",
    modificationDate: "Tapnosh version modified on December 20, 2026.",
    credits: "Credits",
    changes: "This version uses Tapnosh food illustrations and styling. The original photographs and music are not included.",
    source: "Download complete source code",
    license: "Read the GNU AGPL v3 license",
    licenseCopy: "This program is free software under GNU AGPL v3 or later. The full license text is available in COPYING.",
    playAgain: "Play again"
  },
  ur: {
    title: "Tasveer ki Puzzle",
    instructions: "Khanon ko sahi jagah khiska kar khane ki tasveer mukammal karein.",
    start: "Game shuru karein",
    attribution: "Asal puzzle Jochen Voss ne banayi. Tapnosh ne ise is game page ke liye tayyar kiya.",
    modificationDate: "Tapnosh ne is version ko 20 December 2026 ko tabdeel kiya.",
    credits: "Shukriya aur hawalay",
    changes: "Is version mein Tapnosh ki khane ki tasveerein aur design hain. Asal tasveerein aur music shamil nahin.",
    source: "Mukammal source code download karein",
    license: "GNU AGPL v3 license parhein",
    licenseCopy: "Yeh program GNU AGPL v3 ya baad ke version ke tehat azad software hai. Mukammal license COPYING mein hai.",
    playAgain: "Dobara khelen"
  }
};
document.documentElement.lang = language === "ur" ? "ur-Latn" : "en";
for (const element of document.querySelectorAll("[data-i18n]")) {
  const key = element.getAttribute("data-i18n");
  if (key && key in strings[language]) element.textContent = strings[language][key];
}
