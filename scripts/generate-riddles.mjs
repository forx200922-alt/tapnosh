import { writeFile } from "node:fs/promises";

const food = [
  ["apple", "seb", "fruit", "crisp with a core holding small seeds", "crunchy hota hai aur beech mein chhote beej hote hain", "An apple has a seeded core.", "Seb ke beech mein beej hote hain."],
  ["banana", "kela", "fruit", "curved, soft inside, and easy to peel", "thora mura hua hota hai, andar se naram aur chilka asani se utarta hai", "A banana has a peel and a curved shape.", "Kelay ka chilka aur mura hua shape hota hai."],
  ["lemon", "lemon", "fruit", "a small citrus fruit known for sharp sour juice", "chhota khatta citrus phal hai jis ka ras tez hota hai", "Lemon juice tastes sharply sour.", "Lemon ka ras khatta hota hai."],
  ["watermelon", "tarbooz", "fruit", "a large fruit with green rind and juicy red flesh", "bara phal hai jis ka chilka hara aur guda laal hota hai", "Watermelon has green rind and red flesh.", "Tarbooz ka chilka hara aur guda laal hota hai."],
  ["mango", "aam", "fruit", "a fragrant stone fruit with a large flat seed", "khushboo wala phal hai jis ke beech bara chapta beej hota hai", "A mango has one large flat stone.", "Aam ke beech bara chapta beej hota hai."],
  ["orange", "malta", "fruit", "a round citrus fruit whose segments are easy to separate", "gol citrus phal hai jis ki phankain alag ho jati hain", "An orange separates into juicy segments.", "Malte ki ras bhari phankain alag hoti hain."],
  ["grapes", "angoor", "fruit", "many small round fruits grow together in a bunch", "chhote gol danay aik guchay mein lagte hain", "Grapes grow in bunches.", "Angoor guchay mein ugte hain."],
  ["pear", "nashpati", "fruit", "a sweet fruit wider at the bottom than at the top", "meetha phal hai jo neeche se chora aur upar se patla hota hai", "A pear has a wider base and narrow top.", "Nashpati neeche se chori aur upar se patli hoti hai."],
  ["peach", "aaru", "fruit", "a soft fruit with fuzzy skin and one hard stone", "naram phal hai jis ke chilkay par roay aur beech mein sakht gutli hoti hai", "A peach has fuzzy skin and a stone.", "Aaru ke chilkay par roay aur beech mein gutli hoti hai."],
  ["pineapple", "ananas", "fruit", "a tropical fruit with a spiky crown and rough skin", "tropical phal hai jis ke upar nokdar pattay aur bahar khurdura chilka hota hai", "A pineapple has a leafy crown.", "Ananas ke upar pattay ka taaj hota hai."],
  ["strawberry", "strawberry", "fruit", "a red berry with tiny seeds visible on its outside", "laal berry hai jis ke chhote beej bahar nazar aate hain", "Its seeds sit on the outside.", "Is ke beej bahar hotay hain."],
  ["carrot", "gajar", "vegetable", "a crunchy orange root that grows underground", "kurkuri narangi jar hai jo zameen ke neeche ugti hai", "A carrot is an orange root.", "Gajar narangi jar hoti hai."],
  ["potato", "aloo", "vegetable", "a starchy tuber often stored in a cool dark place", "starch wali sabzi hai jo aksar thandi andheri jagah rakhi jati hai", "A potato is a starchy tuber.", "Aloo starch wala tuber hai."],
  ["spinach", "palak", "vegetable", "a leafy green that softens quickly when cooked", "hari pattay wali sabzi hai jo pakne par jaldi naram hoti hai", "Spinach leaves wilt when cooked.", "Palak pakne par naram ho jati hai."],
  ["cauliflower", "phool gobhi", "vegetable", "a white vegetable made of many tight flower-like clusters", "safed sabzi hai jo phool jaisay ghane hisson se banti hai", "Its head is made of clustered florets.", "Is ka safed hissa ghane phoolon jaisa hota hai."],
  ["cucumber", "kheera", "vegetable", "a cool watery vegetable often eaten raw in slices", "thandi pani wali sabzi hai jo aksar kachi kaat kar khayi jati hai", "Cucumber is often sliced into salads.", "Kheera aksar salad mein kaata jata hai."],
  ["tomato", "tamatar", "vegetable", "a juicy red fruit used like a vegetable in many dishes", "ras bhara laal phal hai jo bohat se khanon mein sabzi ki tarah istemal hota hai", "Tomato is botanically a fruit.", "Tamatar botany ke hisab se phal hai."],
  ["onion", "piyaz", "vegetable", "a layered bulb that can make eyes water when cut", "parat dar bulb hai jise kaatne se aankhon mein pani aa sakta hai", "Cutting onion can make eyes water.", "Piyaz kaatne se aankhon mein pani aa sakta hai."],
  ["corn", "makai", "grain", "rows of yellow kernels sit on a cob", "peelay danay bal mein qataron mein lage hote hain", "Its kernels grow on a cob.", "Is ke danay bal par ugte hain."],
  ["rice", "chawal", "grain", "small grains swell when boiled and are a staple in many meals", "chhote danay ubalne par phoolte hain aur kai khanon ka bunyadi hissa hain", "Rice grains are boiled for a meal.", "Chawal ke danay paka kar khaye jate hain."],
  ["bread", "double roti", "bread", "a baked loaf made from dough and sliced for sandwiches", "aate ki baked loaf hai jo sandwich ke liye slice hoti hai", "Bread is baked as a loaf.", "Double roti loaf ki shakal mein bake hoti hai."],
  ["chapati", "chapati", "bread", "a thin round flatbread cooked on a hot griddle", "patli gol roti hai jo garam taway par pakti hai", "Chapati cooks on a griddle.", "Chapati garam taway par pakti hai."],
  ["lentils", "daal", "legume", "small dried pulses soften into a nourishing pot of food", "sookhay chhote danay pak kar narm daal ban jate hain", "Lentils soften when simmered.", "Daal ke danay pak kar narm ho jate hain."],
];

const romanNames = new Map(food.map((item) => [item[0], item[1]]));

const objects = [
  ["clock", "ghari", "I have hands that point, but I never clap.", "Mere kaante waqt batate hain, magar main taali nahin baja sakti."], ["book", "kitab", "I hold many pages but I have no voice.", "Mere andar bohat se safhay hain magar meri awaaz nahin."],
  ["key", "chabi", "I turn in a lock to let a door open.", "Main taale mein ghoom kar darwaza kholti hoon."], ["umbrella", "chhata", "I open above your head when rain arrives.", "Barish aaye to main sar ke upar khul jata hoon."],
  ["toothbrush", "toothbrush", "I visit teeth with bristles but never taste food.", "Mere bristles daanton ko saaf karte hain, main khana nahin chakhta."], ["mirror", "aina", "I return your image but keep no picture.", "Main aap ka aks dikhata hoon magar tasveer mehfooz nahin rakhta."],
  ["candle", "mom batti", "I grow shorter as my small flame gives light.", "Meri chhoti lau roshni deti hai aur main dheere dheere chhoti hoti hoon."], ["backpack", "bag", "I carry books on your back with two straps.", "Main do pattiyon ke sath kitaabein aap ki peeth par uthata hoon."],
  ["cup", "pyala", "I hold a drink and have a handle on one side.", "Main mashroob rakhta hoon aur meri aik taraf handle hai."], ["stairs", "seedhiyan", "I help you go up and down without moving myself.", "Main khud hile baghair aap ko upar neeche le jati hoon."],
  ["envelope", "lifafa", "I hide a letter behind a folded flap.", "Main muray hue dhakkan ke andar khat chhupata hoon."], ["ruler", "scale", "I measure a line and often mark centimetres.", "Main lambai napta hoon aur aksar centimetres ke nishan rakhta hoon."],
  ["comb", "kanghi", "I pass between strands to tidy hair.", "Main baalon ke darmiyan se guzar kar unhein sanwarta hoon."], ["kettle", "ketli", "I heat water and pour it through a spout.", "Main pani garam karta hoon aur naali se undelta hoon."],
  ["notebook", "copy", "I keep handwritten lessons between ruled covers.", "Main lakeeron walay cover ke andar likhay sabaq rakhti hoon."], ["window", "khirki", "I let light in while a frame holds clear glass.", "Mere frame mein saaf sheesha roshni andar aane deta hai."],
  ["shoes", "jootay", "I travel under your feet as a pair.", "Main jora ban kar aap ke paon ke neeche chalta hoon."], ["fan", "pankha", "I spin blades to move air around a room.", "Mere par ghoom kar kamray mein hawa chalate hain."],
  ["calendar", "calendar", "I arrange dates in boxes so you can plan days.", "Main tareekhon ko khanon mein rakhta hoon taa-ke aap din plan karein."], ["bell", "ghanti", "I ring when someone pulls or presses me.", "Koi mujhe kheenche ya dabaye to main bajti hoon."],
  ["basket", "tokri", "I gather fruit in an open woven container.", "Main khuli buni hui tokri mein phal jama karti hoon."], ["scissors", "qainchi", "I have two blades joined in the middle for cutting.", "Mere do dhaar darmiyan se juray hain aur kaatne ke kaam aate hain."],
  ["pencil", "pencil", "I leave a mark that an eraser can remove.", "Main nishan banata hoon jise rubber mita sakti hai."], ["soap", "sabun", "I make bubbles to help wash away dirt.", "Main jhaag bana kar mail dhone mein madad karta hoon."],
  ["towel", "toliya", "I soak up water after a bath.", "Nahanay ke baad main jism ka pani sokh leta hoon."], ["flashlight", "torch", "I send a beam ahead when the room is dark.", "Kamra andhera ho to main aagay roshni ki kiran bhejti hoon."],
  ["magnet", "magnet", "I can pull some metal objects without touching them.", "Main kuch dhati cheezon ko baghair chhuye apni taraf kheench sakta hoon."], ["bridge", "pul", "I span a gap so people can cross over it.", "Main faslay ke upar raasta banata hoon taa-ke log paar ja sakein."],
  ["ladder", "seedhi", "I have rungs you climb to reach a higher place.", "Mere paidan charh kar aap oonchi jagah tak pohanchte hain."], ["mailbox", "dak ka dabba", "I wait outside for letters to be placed inside.", "Main bahar khara khaton ka intezar karta hoon."],
  ["map", "naqsha", "I show places and routes on a flat page.", "Main seedhay safhay par maqamat aur rastay dikhata hoon."],
];

const wordList = ["bread", "spoon", "mango", "plate", "lemon", "chair", "bottle", "garden", "pencil", "window", "carpet", "planet", "market", "napkin", "tomato", "basket", "orange", "school", "cookie", "button", "pillow", "candle", "rabbit", "pocket", "bridge", "camera", "flower", "kitchen", "pepper", "silver", "puzzle"];

function rotate(values, start) { return values.map((_, index) => values[(index + start) % values.length]); }
function record(id, questionEn, questionRu, optionsEn, optionsRu, answer, hintEn, hintRu, explanationEn, explanationRu) {
  const optionIndex = optionsEn.indexOf(answer);
  if (optionIndex < 0 || optionsEn.length !== 4 || optionsRu.length !== 4) throw new Error(`invalid choices for riddle ${id}`);
  return { id, question_en: questionEn, question_ru: questionRu, options_en: optionsEn, options_ru: optionsRu, correct_index: optionIndex, hint_en: hintEn, hint_ru: hintRu, explanation_en: explanationEn, explanation_ru: explanationRu };
}

const riddles = [];
for (const [name, roman, category, clueEn, clueRu, explainEn, explainRu] of food) {
  const categoryFoods = food.filter((item) => category === "grain" || category === "bread" || category === "legume"
    ? ["grain", "bread", "legume"].includes(item[2]) : item[2] === category);
  const targetIndex = categoryFoods.findIndex((item) => item[0] === name);
  for (let variant = 0; variant < 4; variant += 1) {
    const group = Array.from({ length: 4 }, (_, offset) => categoryFoods[(targetIndex + offset) % categoryFoods.length][0]);
    const options = rotate(group, variant % group.length);
    const answer = name;
    const romanOptions = options.map((choice) => romanNames.get(choice));
    const startersEn = [`I am ${clueEn}. Which food am I?`, `A plate clue: ${clueEn}. Name the food.`, `At the table, ${clueEn}. What is it?`, `Think of food: ${clueEn}. Which one fits?`];
    const startersRu = [`${clueRu}. Yeh kaunsa khana hai?`, `Plate ka ishara: ${clueRu}. Naam batayein.`, `Khanay mein ${clueRu}. Yeh kya hai?`, `Khanay ka sochiye: ${clueRu}. Kaunsa jawab hai?`];
    riddles.push(record(riddles.length + 1, startersEn[variant], startersRu[variant], options, romanOptions, answer, `Look for the food described as ${clueEn}.`, `Us khanay ko dhoondein jis ki nishani yeh hai: ${clueRu}.`, explainEn, explainRu));
  }
}

for (let index = 0; index < 91; index += 1) {
  const kind = index % 3;
  const n = Math.floor(index / 3) + 2;
  let sequence; let answer; let step; let ruleEn; let ruleRu;
  if (kind === 0) {
    step = (n % 9) + 2;
    sequence = [n, n + step, n + step * 2, n + step * 3]; answer = n + step * 4;
    ruleEn = `add ${step} each time`; ruleRu = `har martaba ${step} jama karein`;
  } else if (kind === 1) {
    step = n;
    sequence = [n, n * 2, n * 3, n * 4]; answer = n * 5;
    ruleEn = `add ${n} each time`; ruleRu = `har martaba ${n} jama karein`;
  } else {
    sequence = [n ** 2, (n + 1) ** 2, (n + 2) ** 2, (n + 3) ** 2]; answer = (n + 4) ** 2; step = 2 * (n + 3) + 1;
    ruleEn = `these are consecutive square numbers`; ruleRu = `yeh lagatar adadon ke murabba hain`;
  }
  const choices = rotate([answer, answer + step, answer - step, answer + step * 2].map(String), index % 4);
  const answerText = String(answer);
  const answerIndex = choices.indexOf(answerText);
  const options = choices.map(Number);
  const optionsRu = choices;
  const sequenceText = sequence.join(", ");
  const answerId = riddles.length + 1;
  const explanationEn = `The pattern is ${ruleEn}; the next number is ${answer}.`;
  const explanationRu = `Tarteeb mein ${ruleRu}; agla adad ${answer} hai.`;
  const entry = record(answerId, `What number comes next: ${sequenceText}, ?`, `Yeh silsila dekhein: ${sequenceText}, ? Agla adad kya hai?`, options.map(String), optionsRu, answerText, `Find the rule connecting the numbers: ${ruleEn}.`, `Adadon ka qanoon dhoondein: ${ruleRu}.`, explanationEn, explanationRu);
  if (entry.correct_index !== answerIndex) throw new Error("number answer placement mismatch");
  riddles.push(entry);
}

for (let index = 0; index < 91; index += 1) {
  const objectIndex = index % objects.length;
  const [answer, romanAnswer, clue, clueRu] = objects[objectIndex];
  const variation = Math.floor(index / objects.length);
  const promptsEn = [`I am this: ${clue} What am I?`, `Which everyday thing fits this clue: ${clue}`, `Solve this household clue: ${clue} Name it.`];
  const promptsRu = [`${clueRu} Main kya hoon?`, `Is ishare se rozmarra ki kaunsi cheez murad hai: ${clueRu}`, `Ghar ki cheez ka ishara: ${clueRu} Naam batayein.`];
  const optionsEn = rotate(objects.slice(objectIndex, objectIndex + 4).map((item) => item[0]).length === 4 ? objects.slice(objectIndex, objectIndex + 4).map((item) => item[0]) : [...objects.slice(objectIndex), ...objects.slice(0, 4 - (objects.length - objectIndex))].map((item) => item[0]), index % 4);
  const correct = optionsEn.indexOf(answer);
  const optionsRu = optionsEn.map((name) => objects.find((item) => item[0] === name)?.[1] ?? name);
  const entry = record(riddles.length + 1, promptsEn[variation] ?? promptsEn[0], promptsRu[variation] ?? promptsRu[0], optionsEn, optionsRu, answer,
    `Think of an object used for this job: ${clue}`, `Is kaam mein istemal hone wali cheez sochein: ${clueRu}`,
    `${answer} is the object described by the clue.`, `${romanAnswer} hi ishare mein bayan ki gayi cheez hai.`);
  if (entry.correct_index !== correct) throw new Error("logic answer placement mismatch");
  riddles.push(entry);
}

for (let index = 0; index < 91; index += 1) {
  const word = wordList[index % wordList.length];
  const kind = Math.floor(index / wordList.length);
  let questionEn; let questionRu; let answer; let hintEn; let hintRu; let explanationEn; let explanationRu;
  if (kind === 0) {
    answer = word[0].toUpperCase(); questionEn = `Which letter starts the written word “${word}”?`; questionRu = `Likhe hue English lafz “${word}” ka pehla harf kya hai?`;
    hintEn = "Read the word from left to right."; hintRu = "Lafz ko baen se daen parhein.";
    explanationEn = `The first letter of “${word}” is ${answer}.`; explanationRu = `“${word}” ka pehla harf ${answer} hai.`;
  } else if (kind === 1) {
    answer = word.at(-1).toUpperCase(); questionEn = `Which letter finishes the written word “${word}”?`; questionRu = `Likhe hue English lafz “${word}” ka aakhri harf kya hai?`;
    hintEn = "Look at the far right end."; hintRu = "Bilkul aakhri hissa dekhein.";
    explanationEn = `The last letter of “${word}” is ${answer}.`; explanationRu = `“${word}” ka aakhri harf ${answer} hai.`;
  } else {
    const letters = [...word].filter((letter) => "aeiou".includes(letter)); answer = String(letters.length);
    questionEn = `How many vowel letters are in “${word}”?`; questionRu = `English lafz “${word}” mein kitne vowel letters hain?`;
    hintEn = "Count only a, e, i, o and u."; hintRu = "Sirf a, e, i, o aur u ginein.";
    explanationEn = `The vowels in “${word}” are ${letters.join(", ")}; there are ${letters.length}.`; explanationRu = `“${word}” mein vowel ${letters.join(", ")} hain, yani ${letters.length}.`;
  }
  const allChoices = kind === 2 ? ["0", "1", "2", "3", "4", "5"] : [...new Set([...word, ..."abcdefghijklmnopqrstuvwxyz"])].slice(0, 26).map((letter) => letter.toUpperCase());
  const distractors = kind === 2 ? allChoices.filter((choice) => choice !== answer).slice(0, 3) : allChoices.filter((choice) => choice !== answer).slice(0, 3);
  const options = rotate([answer, ...distractors], index % 4);
  riddles.push(record(riddles.length + 1, questionEn, questionRu, options, options, answer, hintEn, hintRu, explanationEn, explanationRu));
}

if (riddles.length !== 365 || new Set(riddles.map(({ id }) => id)).size !== 365) throw new Error(`expected 365 distinct ids, got ${riddles.length}`);
await writeFile(new URL("../content/seed/riddles.json", import.meta.url), `${JSON.stringify(riddles, null, 2)}\n`, "utf8");
console.log(`Wrote ${riddles.length} riddles`);
