import { writeFileSync } from "node:fs";

const commonTruths = [
  ["What food always makes you smile?", "Kaunsa khana aap ko hamesha muskura deta hai?"],
  ["What silly word makes you laugh?", "Kaunsa ajeeb sa lafz aap ko hansa deta hai?"],
  ["Which fruit would make the best superhero?", "Kaunsa phal sab se acha superhero ban sakta hai?"],
  ["What would you name a friendly robot chef?", "Dostana robot bawarchi ka naam kya rakhein ge?"],
  ["What is your funniest made-up food combination?", "Aap ka banaya hua sab se mazedaar food combination kya hai?"],
  ["If your plate could talk, what would it say?", "Agar aap ki plate bol sakti, to kya kehti?"],
  ["Which sound makes you laugh every time?", "Kaunsi awaaz aap ko har baar hansa deti hai?"],
  ["What is a small thing that made your day better?", "Aaj kis chhoti si baat ne aap ka din acha banaya?"],
  ["What would you call a new ice-cream flavour?", "Naye ice cream flavour ka kya naam rakhein ge?"],
  ["Which animal would be the funniest restaurant helper?", "Kaunsa janwar restaurant ka sab se mazedaar helper hoga?"],
  ["What is your favourite thing to draw?", "Aap ko sab se zyada kya banana pasand hai?"],
  ["If you could invent a dessert, what would it be?", "Agar aap nayi mithai bana sakte, to woh kya hoti?"],
];
const commonDares = [
  ["Name five foods in ten seconds.", "Das second mein paanch khanon ke naam batayein."],
  ["Describe a banana like a sports commentator.", "Kelay ko sports commentator ki tarah bayan karein."],
  ["Make up a two-line song about soup.", "Soup ke bare mein do misron ka gana banayein."],
  ["Say your favourite snack in a robot voice.", "Apne pasandeeda snack ka naam robot ki awaz mein kahein."],
  ["Give an imaginary pizza a royal title.", "Tasawwurati pizza ko shahi laqab dein."],
  ["Name three crunchy foods with a dramatic voice.", "Purjosh awaz mein teen kurkuray khanon ke naam batayein."],
  ["Invent a silly new name for a spoon.", "Chamach ke liye aik naya mazedaar naam banayein."],
  ["Give a ten-second weather report for your plate.", "Apni plate ke liye das second ki mausam report dein."],
  ["Describe your drink using only three words.", "Apne mashroob ko sirf teen alfaaz mein bayan karein."],
  ["Pretend to host a one-sentence cooking show.", "Aik jumlay ka cooking show host karne ki acting karein."],
  ["Make a tiny drumroll with your fingertips on the table.", "Ungliyon se table par chhota sa drumroll karein."],
  ["Name four colours without looking away from your plate.", "Plate se nazar hataye baghair chaar rang batayein."],
];
const categoryPrompts = {
  friends: {
    truth: [
      ["What activity can make any group laugh?", "Kaunsi activity kisi bhi group ko hansa sakti hai?"],
      ["What new rule would you add to a party game?", "Party game mein kaunsa naya rule shamil karenge?"],
      ["Which fictional character would be a great quiz teammate?", "Kaunsa fictional kirdar quiz mein acha teammate hoga?"],
      ["What silly talent would you add to a team?", "Team mein kaunsi mazedaar salahiyat shamil karenge?"],
      ["What would you call a team that loves desserts?", "Mithai pasand karne wali team ka kya naam rakhen ge?"],
      ["Which board game could you explain to a new player?", "Naye khilari ko kaunsa board game samjha sakte hain?"],
      ["What friendly challenge would you enjoy with friends?", "Doston ke saath kaunsa dostana challenge pasand karenge?"],
      ["If your friend group had a mascot, what would it be?", "Aap ke doston ke group ka mascot kya ho sakta hai?"],
      ["What is a fun way to choose a game together?", "Mil kar game chunne ka mazedaar tareeqa kya hai?"],
      ["What made-up award should your group create?", "Aap ke group ko kaunsa naya award banana chahiye?"],
      ["What trip memory could you describe in one sentence?", "Safar ki kaunsi yaad aik jumlay mein suna sakte hain?"],
      ["What would you name a snack invented by your group?", "Aap ke group ke banaye snack ka kya naam hoga?"],
    ],
    dare: [
      ["Act out a five-second silent movie about finding dessert.", "Mithai dhoondhne par paanch second ki khamosh acting karein."],
      ["Use three words from the group to make a silly sentence.", "Group ke diye hue teen alfaaz se mazedaar jumla banayein."],
      ["Make a five-second team cheer using only your voice.", "Sirf apni awaaz se paanch second ka team cheer karein."],
      ["Name three games in ten seconds.", "Das second mein teen games ke naam batayein."],
      ["Describe a spoon as if it were a famous trophy.", "Chamach ko mashhoor trophy samajh kar bayan karein."],
      ["Find two things at your place that share a colour.", "Apni jagah par aik rang ki do cheezein dhoondein."],
      ["Tell a one-line joke about the weather.", "Mausam ke bare mein aik jumlay ka lateefa sunayein."],
      ["Make a short clapping rhythm with your own hands.", "Apne haathon se chhoti si taali ki rhythm banayein."],
      ["Invent a friendly team name from two foods.", "Do khanon ke naam se dostana team name banayein."],
      ["Give the group a kind, funny award title.", "Group ko acha aur mazedaar award ka laqab dein."],
      ["Write an imaginary sports headline about soup in the air.", "Hawa mein soup ke bare mein tasawwurati sports headline likhein."],
      ["Draw a tiny shape in the air and let the group guess it.", "Hawa mein chhoti si shakal banayein aur group ko guess karne dein."],
    ],
  },
  family: {
    truth: [
      ["Which family story do you enjoy hearing again?", "Ghar ki kaunsi kahani dobara sunna pasand hai?"],
      ["Which food would you pack for an imaginary picnic?", "Tasawwurati picnic ke liye kaunsa khana pack karenge?"],
      ["What skill from a family member would you like to learn?", "Ghar ke kisi fard se kaunsi skill seekhna chahenge?"],
      ["What would you name a family spaceship?", "Family ke spaceship ka kya naam rakhen ge?"],
      ["Which song at home can make you smile?", "Ghar mein kaunsa gana aap ko muskura deta hai?"],
      ["What is a board game you like playing at home?", "Ghar par kaunsa board game khelna pasand hai?"],
      ["What colour would you choose for a family flag?", "Family ke jhande ke liye kaunsa rang chunein ge?"],
      ["What home activity could you teach someone?", "Ghar ki kaunsi activity kisi ko sikha sakte hain?"],
      ["What funny title would you give a family recipe?", "Ghar ki recipe ko kya mazedaar laqab dein ge?"],
      ["Which happy photo moment would you recreate?", "Khushi wali tasveer ka kaunsa lamha dobara banayenge?"],
      ["If your home had a friendly mascot, what animal would it be?", "Agar ghar ka friendly mascot hota to kaunsa janwar hota?"],
      ["What simple activity would make a nice family tradition?", "Kaunsi sada activity family ki achi riwayat ban sakti hai?"],
    ],
    dare: [
      ["Describe a family meal like a ten-second sports event.", "Family meal ko das second ke sports event ki tarah bayan karein."],
      ["Tap a gentle beat with your own fingertips.", "Apni ungliyon se halki si beat banayein."],
      ["Give a weather forecast for an imaginary family picnic.", "Tasawwurati family picnic ke liye mausam ki report dein."],
      ["Make a sentence using mango, moon, and spoon.", "Aam, chaand aur chamach ke alfaaz se jumla banayein."],
      ["Announce that an imaginary dinner is ready in a cheerful voice.", "Khush awaz mein elan karein ke tasawwurati dinner tayyar hai."],
      ["Name five fruits in ten seconds.", "Das second mein paanch phalon ke naam batayein."],
      ["Create a three-word motto for your family team.", "Family team ke liye teen alfaaz ka motto banayein."],
      ["Narrate reaching for your cup like a nature documentary.", "Apna cup uthane ko nature documentary ki tarah bayan karein."],
      ["Say the days of the week in reverse order.", "Haftay ke din ulte tartib se batayein."],
      ["Name one ingredient that made a favourite dish memorable.", "Pasandeeda dish ko yaadgar banane wala aik ingredient batayein."],
      ["Describe an imaginary picnic using three cheerful words.", "Tasawwurati picnic ko teen khushgawar alfaaz mein bayan karein."],
      ["Pretend to host a quiet family game-show finale.", "Khamosh family game-show ke final ki mezbani ki acting karein."],
    ],
  },
  spicy: {
    truth: [
      ["Which menu item would make the funniest mascot?", "Menu ki kaunsi cheez sab se mazedaar mascot banegi?"],
      ["Which food deserves its own fan club?", "Kaunsa khana apna fan club deserve karta hai?"],
      ["What colour would make a dessert look dramatic?", "Mithai ko dramatic dikhane ke liye kaunsa rang hoga?"],
      ["What playful title would you choose as a taste tester?", "Taste tester ke liye kaunsa dilchasp laqab chunein ge?"],
      ["Which topping would you enter in a pretend food contest?", "Tasawwurati food contest mein kaunsi topping bhejein ge?"],
      ["What style would your meal's theme song have?", "Aap ke khane ke theme song ka style kaisa hoga?"],
      ["Which fruit would win a tiny fashion show?", "Kaunsa phal chhota fashion show jeet sakta hai?"],
      ["What restaurant would you invent for friendly pets?", "Dostana pets ke liye kaisa restaurant banayenge?"],
      ["Which dish would you give a funny new name?", "Kaunsi dish ko mazedaar naya naam dein ge?"],
      ["What harmless food opinion would start a friendly debate?", "Khanay ki kaunsi be-zarar rai dostana behas shuru kar sakti hai?"],
      ["Which snack would be the star of a pretend cooking show?", "Tasawwurati cooking show ka star snack kaunsa hoga?"],
      ["What would you name a dessert made for astronauts?", "Astronauts ke liye bani mithai ka kya naam hoga?"],
    ],
    dare: [
      ["Pitch a plain cracker like it is a hidden treasure.", "Saday cracker ko chhupa khazana samajh kar pesh karein."],
      ["Make a playful advertisement for a glass of water.", "Aik glass pani ka dilchasp ishtihar banayein."],
      ["Say the word crispy in three different silly voices.", "Crispy ka lafz teen mazedaar awazon mein kahein."],
      ["Invent a high-energy menu title for a bowl of rice.", "Chawal ki piyali ke liye purjosh menu title banayein."],
      ["Tell the made-up story behind an imaginary sauce.", "Tasawwurati sauce ki banawati kahani sunayein."],
      ["Give a five-star review to an imaginary napkin.", "Tasawwurati napkin ko five-star review dein."],
      ["Create a funny slogan for a spoon.", "Chamach ke liye mazedaar slogan banayein."],
      ["Name a pretend food festival for one fruit.", "Aik phal ke liye tasawwurati food festival ka naam rakhein."],
      ["Describe a dessert using only sound effects.", "Mithai ko sirf awaazon se bayan karein."],
      ["Announce an imaginary contest where everyone stays seated.", "Tasawwurati muqable ka elan karein jismein sab baithe rahen."],
      ["Pitch a vegetable as a superhero in one sentence.", "Aik jumlay mein sabzi ko superhero ki tarah pesh karein."],
      ["Describe an invisible sandwich like a news reporter.", "Ghair-maujood sandwich ko news reporter ki tarah bayan karein."],
    ],
  },
};
const categories = {
  fun: { truth: [
    ["If a vegetable had a theme song, which one would you pick?", "Agar kisi sabzi ka theme song hota to kaunsa chunte?"], ["What would your superhero snack be called?", "Aap ke superhero snack ka kya naam hota?"], ["Which food would make the silliest hat?", "Kaunsa khana sab se mazedaar topi ban sakta hai?"], ["What would you put on a menu for tiny dragons?", "Chhotay dragons ke menu mein kya rakhein ge?"], ["Which dessert would win a dance contest?", "Kaunsi mithai dance muqabla jeet sakti hai?"], ["What funny name would you give a pet potato?", "Aloo ke pet ka kya mazedaar naam rakhein ge?"], ["Which kitchen tool would make a funny superhero?", "Kaunsa kitchen tool mazedaar superhero ban sakta hai?"], ["What would a pancake say before a big flip?", "Palatne se pehle pancake kya kehta?"]], dare: [
    ["Pretend your napkin is a royal flag for five seconds.", "Paanch second ke liye napkin ko shahi jhanda samjhein."], ["Make up a silly name for today's meal.", "Aaj ke khane ka mazedaar naam banayein."], ["Show how a sleepy penguin would sit.", "Dikhayein ke neend mein penguin kaise baithta."], ["Say one sentence as a cheerful cartoon chef.", "Khush cartoon chef ban kar aik jumla kahein."], ["Make a quiet sound effect for a flying sandwich.", "Urte hue sandwich ki halki si awaaz nikaalein."], ["Invent a two-word name for a new fruit.", "Naye phal ke liye do alfaaz ka naam banayein."], ["Pretend your spoon is conducting a tiny orchestra.", "Chamach se chhota orchestra chalane ki acting karein."], ["Give your drink a dramatic introduction.", "Apne mashroob ka purjosh taaruf karayein."] ] },
  friends: { truth: [
    ["What is a kind thing a friend did that you remember?", "Dost ki kaunsi achi baat aap ko yaad hai?"], ["What game do you enjoy playing with friends?", "Doston ke saath kaunsa game khelna pasand hai?"], ["What makes a group activity fun for you?", "Aap ke liye group activity kis baat se mazedaar banti hai?"], ["What is a funny memory you are happy to share?", "Kaunsi mazedaar yaad aap khushi se share karenge?"], ["Which skill would you like to learn with a friend?", "Dost ke saath kaunsi skill seekhna chahenge?"], ["What is a good way to cheer up a friend?", "Dost ka mood acha karne ka acha tareeqa kya hai?"], ["What song makes a road trip feel fun?", "Kaunsa gana safar ko mazedaar bana deta hai?"], ["What is your favourite way to celebrate a small win?", "Chhoti kamyabi manane ka aap ka pasandeeda tareeqa kya hai?"]], dare: [
    ["Give the player on your left a friendly compliment.", "Apne baen taraf khilari ki achi baat batayein."], ["Invent a team name with the people at your table.", "Apni table ke logon ke saath team ka naam banayein."], ["Describe your group as a weather forecast.", "Apne group ko mausam ki report ki tarah bayan karein."], ["Name three things a good teammate does.", "Acha teammate kya karta hai, teen baatein batayein."], ["Make a short cheer for your table team.", "Apni table team ke liye chhota cheer banayein."], ["Ask another player which game they like, then share yours.", "Kisi khilari se pasandeeda game pooch kar apna batayein."], ["Give someone at the table a silly award title.", "Table par kisi ko mazedaar award ka laqab dein."], ["Make up a friendly handshake using only your own hands.", "Sirf apne haathon se dostana handshake banayein."] ] },
  family: { truth: [
    ["What meal reminds you of a happy family day?", "Kaunsa khana khushgawar ghar ke din ki yaad dilata hai?"], ["Which family game do you enjoy most?", "Ghar walon ke saath kaunsa game sab se zyada pasand hai?"], ["What is a funny family saying you can share?", "Ghar ki kaunsi mazedaar baat aap share kar sakte hain?"], ["What is something you learned from a family member?", "Ghar ke kisi fard se aap ne kya seekha?"], ["Which family recipe would you like to learn?", "Ghar ki kaunsi recipe seekhna chahenge?"], ["What is a kind family tradition you like?", "Ghar ki kaunsi achi riwayat aap ko pasand hai?"], ["What activity makes a family afternoon fun?", "Ghar walon ke saath dopahar ko kya karna mazedaar hai?"], ["Which story from home makes you smile?", "Ghar ki kaunsi kahani aap ko muskura deti hai?"]], dare: [
    ["Name a favourite family meal and one ingredient in it.", "Pasandeeda ghar ke khane aur us ka aik ingredient batayein."], ["Say one kind thing you appreciate about your family.", "Ghar walon ki aik achi baat batayein jo aap ko pasand hai."], ["Make a quiet rhythm by tapping your own knees.", "Apne ghutnon par halki si rhythm banayein."], ["Describe a family picnic in three cheerful words.", "Family picnic ko teen khushgawar alfaaz mein bayan karein."], ["Invent a safe, silly name for a family team.", "Family team ke liye mehfooz mazedaar naam banayein."], ["Share one hobby you could try with a family member.", "Aik hobby batayein jo ghar ke kisi fard ke saath karna chahenge."], ["Give a one-line thank-you for a meal you enjoyed.", "Pasandeeda khane ke liye aik jumlay mein shukriya kahein."], ["Pretend to announce a family board-game final.", "Family board game final ka elan karne ki acting karein."] ] },
  spicy: { truth: [
    ["What harmless opinion about food would you defend?", "Khanay ke bare mein apni kaunsi be-zarar rai par qaim rahenge?"], ["What is the boldest colour you would wear?", "Aap sab se numaya kaunsa rang pehnen ge?"], ["Which unusual but tasty topping would you try?", "Kaunsi anokhi magar mazedaar topping azmayenge?"], ["What is a small challenge you would like to try?", "Aap kaunsa chhota challenge azmana chahenge?"], ["What funny award would you give yourself?", "Apne aap ko kaunsa mazedaar award dein ge?"], ["What is the most dramatic way to order your favourite snack?", "Pasandeeda snack mangwane ka sab se dramatic tareeqa kya hoga?"], ["Which food pairing sounds odd but might work?", "Khanon ka kaunsa ajeeb jora shayad acha lage?"], ["What bold but kind compliment would you give this table?", "Is table ko kaunsi purjosh aur achi tareef dein ge?"]], dare: [
    ["Pitch your favourite snack like it is a grand invention.", "Pasandeeda snack ko azeem ijad ki tarah pesh karein."], ["Give your meal a five-star review in a dramatic voice.", "Apne khane ka dramatic awaz mein five-star review dein."], ["Name a pretend restaurant with a very bold menu.", "Bohat purjosh menu wale tasawwurati restaurant ka naam batayein."], ["Say one sentence as a confident food critic.", "Pur-aitemad food critic ban kar aik jumla kahein."], ["Describe a simple sandwich as a luxury dish.", "Sada sandwich ko mehnga dish samajh kar bayan karein."], ["Invent a playful slogan for your favourite dessert.", "Pasandeeda mithai ke liye dilchasp slogan banayein."], ["Name three flavours for a pretend spicy-free sauce.", "Tasawwurati baghair mirch sauce ke teen flavours batayein."], ["Give the table a playful award for good taste.", "Achi choice par table ko mazedaar award dein."] ] },
};

const output = [];
for (const [category, banks] of Object.entries(categories)) {
  for (const type of ["truth", "dare"]) {
    const common = category === "fun" ? type === "truth" ? commonTruths : commonDares : categoryPrompts[category][type];
    const unique = banks[type];
    for (const [index, [text_en, text_ru]] of [...common, ...unique].entries()) {
      output.push({ id: `${category}-${type}-${String(index + 1).padStart(2, "0")}`, category, type, text_en, text_ru });
    }
  }
}
writeFileSync("content/seed/truth-dare.json", `${JSON.stringify(output, null, 2)}\n`);
