import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

// These cues are approved for English lyrics. The source also supplies the
// official short name and validates every fully-qualified Unicode sequence.
const approved = [
  ["❤️", "heart|love|red heart"],
  ["💕", "love|affection|two hearts"],
  ["💔", "broken heart|heartbreak|brokenhearted"],
  ["❤️‍🔥", "heart on fire|burning love"],
  ["💖", "sparkling heart"],
  ["💞", "revolving hearts|fall in love"],
  ["🤍", "white heart"],
  ["😊", "smile|smiling|joy"],
  ["😂", "tears of joy|laughing"],
  ["😢", "tear|crying|sad"],
  ["😭", "sobbing|weeping"],
  ["🥹", "holding back tears"],
  ["😴", "sleep|sleeping|asleep"],
  ["😌", "relief|relieved"],
  ["🫂", "hug|embrace"],
  ["💋", "kiss|kiss mark"],
  ["🫶", "heart hands"],
  ["🌧️", "rain|rainy|rainfall|cloud with rain"],
  ["☔", "rain|umbrella|raindrop"],
  ["⛈️", "thunderstorm|thunder|storm"],
  ["⚡", "lightning|lightning bolt"],
  ["☀️", "sun|sunshine|sunlight"],
  ["🌤️", "sun behind cloud"],
  ["🌈", "rainbow"],
  ["❄️", "snow|snowflake|snowfall"],
  ["⛄", "snowman"],
  ["🌬️", "wind|wind face"],
  ["🌀", "cyclone|whirlwind"],
  ["🌪️", "tornado"],
  ["🌫️", "fog|foggy|mist"],
  ["☁️", "cloud|cloudy"],
  ["💧", "droplet|water drop"],
  ["🌊", "wave|ocean|sea|ocean wave"],
  ["🏝️", "desert island|island"],
  ["🏖️", "beach|shore"],
  ["🏔️", "snow capped mountain|mountain"],
  ["🌋", "volcano"],
  ["🏜️", "desert|sand dunes"],
  ["🗻", "mount fuji"],
  ["🌙", "moon|crescent moon|moonlight"],
  ["🌕", "full moon"],
  ["🌑", "new moon"],
  ["🌒", "waxing crescent moon"],
  ["⭐", "star|starlight"],
  ["🌟", "star|shining star|glowing star"],
  ["🌠", "shooting star|falling star|meteor"],
  ["✨", "sparkle|sparkles|stardust"],
  ["🌌", "milky way|galaxy"],
  ["🪐", "ringed planet|saturn"],
  ["🌍", "planet earth|world"],
  ["🌅", "sunrise|dawn"],
  ["🌇", "sunset|dusk"],
  ["🌃", "night sky|nighttime"],
  ["🔥", "flame|fire|burning"],
  ["🕯️", "candle"],
  ["💡", "light bulb"],
  ["🏮", "lantern|paper lantern"],
  ["🪔", "oil lamp"],
  ["🌹", "rose|red rose"],
  ["🌻", "sunflower"],
  ["🌷", "tulip"],
  ["🌸", "cherry blossom"],
  ["🌼", "blossom|flower|daisy"],
  ["🥀", "wilted flower|wilted rose"],
  ["💐", "bouquet"],
  ["🌱", "seedling|sprout"],
  ["🍂", "fallen leaf|autumn leaves"],
  ["🍁", "maple leaf"],
  ["🍃", "leaf fluttering in wind|leaves"],
  ["🌿", "herb"],
  ["🌲", "evergreen tree|pine tree|forest"],
  ["🌳", "tree|deciduous tree"],
  ["🌴", "palm tree"],
  ["🌵", "cactus"],
  ["🍄", "mushroom"],
  ["🪷", "lotus"],
  ["🍀", "four leaf clover"],
  ["🦋", "butterfly"],
  ["🐝", "bee|honeybee"],
  ["🐦", "bird"],
  ["🕊️", "dove"],
  ["🦉", "owl"],
  ["🦅", "eagle"],
  ["🦢", "swan"],
  ["🦜", "parrot"],
  ["🐺", "wolf"],
  ["🦊", "fox"],
  ["🐈", "cat"],
  ["🐕", "dog"],
  ["🐾", "paw prints"],
  ["🐇", "rabbit|bunny"],
  ["🦌", "deer"],
  ["🐎", "horse"],
  ["🦄", "unicorn"],
  ["🐋", "whale"],
  ["🐬", "dolphin"],
  ["🐚", "shell|seashell|spiral shell"],
  ["🐢", "turtle"],
  ["🐠", "tropical fish"],
  ["🦭", "seal"],
  ["🎵", "music|melody|musical note"],
  ["🎶", "music|song|musical notes"],
  ["🎤", "microphone"],
  ["🎸", "guitar"],
  ["🎹", "piano|musical keyboard"],
  ["🎻", "violin"],
  ["🥁", "drum"],
  ["🎷", "saxophone"],
  ["🎺", "trumpet"],
  ["🎧", "headphones"],
  ["💃", "woman dancing"],
  ["🩰", "ballet|ballet shoes"],
  ["🎭", "theater masks|performing arts"],
  ["🎨", "art palette"],
  ["🎬", "clapper board"],
  ["🎪", "circus tent"],
  ["🎆", "fireworks"],
  ["🎇", "sparkler"],
  ["🎈", "balloon"],
  ["🎉", "celebration|party popper"],
  ["🎁", "wrapped gift"],
  ["🏠", "house|home"],
  ["🌉", "bridge at night|bridge"],
  ["🏙️", "cityscape"],
  ["🏰", "castle"],
  ["🗼", "tokyo tower"],
  ["⛺", "tent|camping"],
  ["⚓", "anchor"],
  ["⛵", "sailboat|sailing"],
  ["🚢", "ship"],
  ["🚂", "locomotive|steam engine"],
  ["🚆", "train"],
  ["🚲", "bicycle"],
  ["✈️", "airplane|plane"],
  ["🚀", "rocket"],
  ["👩‍🚀", "woman astronaut"],
  ["🧭", "compass"],
  ["🗺️", "world map"],
  ["🛣️", "motorway|highway"],
  ["🔑", "key|door key"],
  ["🔒", "lock|padlock"],
  ["🚪", "door|doorway"],
  ["🪞", "mirror"],
  ["🔔", "bell"],
  ["⏳", "hourglass"],
  ["⏰", "alarm clock"],
  ["📖", "book|open book"],
  ["✉️", "envelope|love letter"],
  ["💌", "love letter"],
  ["📷", "camera"],
  ["📻", "radio"],
  ["🖼️", "framed picture"],
  ["☕", "coffee|hot beverage"],
  ["🫖", "teapot"],
  ["🍵", "tea"],
  ["🍎", "apple|red apple"],
  ["🍓", "strawberry"],
  ["🍒", "cherry|cherries"],
  ["🍋", "lemon"],
  ["🍊", "orange|tangerine"],
  ["🍯", "honey|honey pot"],
  ["🍦", "ice cream|soft ice cream"],
  ["🍰", "cake|shortcake"],
  ["💎", "diamond|gem stone"],
  ["👑", "crown"],
  ["💍", "wedding ring"],
  ["🪶", "feather"],
  ["🪽", "wing"],
  ["🫧", "bubble|bubbles"],
  ["🪁", "kite"],
];

const sourceDir = process.argv[2];
const output = process.argv[3];
if (!sourceDir || !output)
  throw Error(
    "Usage: node scripts/build-emoji-index.mjs SOURCE_DIR OUTPUT_JSON",
  );
const xml = readFileSync(join(sourceDir, "en.xml"), "utf8");
const sequenceData = readFileSync(join(sourceDir, "emoji-test.txt"), "utf8");
if (
  !xml.includes('<language type="en"/>') ||
  !sequenceData.includes("# Version: 17.0")
) {
  throw Error("Expected English CLDR and Unicode Emoji 17.0 source files");
}
const unescape = (text) =>
  text.replace(
    /&(amp|lt|gt|quot|apos);/g,
    (_, name) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[name],
  );
const normalizedEmoji = (emoji) => emoji.replace(/\uFE0F/g, "");
const keyword = (text) =>
  text
    .trim()
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("-", " ")
    .replace(/\s+/g, " ");
const annotations = new Map();
for (const match of xml.matchAll(
  /<annotation cp="([^"]+)"([^>]*)>([^<]+)<\/annotation>/gu,
)) {
  const key = normalizedEmoji(unescape(match[1]));
  const annotation = annotations.get(key) ?? { name: "", terms: new Set() };
  const value = unescape(match[3]);
  if (match[2].includes('type="tts"')) annotation.name = value;
  for (const term of value.split("|")) annotation.terms.add(keyword(term));
  annotations.set(key, annotation);
}
const sequences = new Map();
let category = "";
for (const line of sequenceData.split(/\r?\n/)) {
  if (line.startsWith("# group: ")) category = line.slice(9);
  const row = /^([0-9A-F ]+)\s*;\s*fully-qualified\s*#/u.exec(line);
  if (row)
    sequences.set(
      String.fromCodePoint(
        ...row[1]
          .trim()
          .split(/ +/)
          .map((hex) => Number.parseInt(hex, 16)),
      ),
      category,
    );
}
const result = approved.map(([emoji, terms]) => {
  const group = sequences.get(emoji);
  const annotation = annotations.get(normalizedEmoji(emoji));
  if (!group || !annotation?.name)
    throw Error("Missing CLDR or fully qualified emoji entry: " + emoji);
  return {
    emoji,
    name: annotation.name,
    category: group,
    keywords: [...new Set(terms.split("|").map(keyword))].map((term) => ({
      term,
      cldr: annotation.terms.has(term),
    })),
  };
});
const sha256 = (contents) =>
  createHash("sha256").update(contents).digest("hex");
writeFileSync(
  output,
  JSON.stringify(
    {
      cldrVersion: "48.2",
      emojiVersion: "17.0",
      sourceSha256: {
        annotations: sha256(xml),
        sequences: sha256(sequenceData),
      },
      entries: result,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Generated ${result.length} emoji entries and ${result.reduce((count, emoji) => count + emoji.keywords.length, 0)} keyword associations.`,
);
