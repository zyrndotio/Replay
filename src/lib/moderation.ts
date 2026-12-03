import profanity from "leo-profanity";

export const CONTENT_SAFETY_MESSAGE =
  "Let's keep Replay cozy and family-friendly — please remove profanity or NSFW words.";

const allowedWords = [
  "alcohol",
  "wine",
  "beer",
  "cheers",
  "drunk",
  "party",
  "bar",
  "selfie",
  "milestone",
  "milestones",
  "cocktail",
  "cocktails",
];

const explicitWords = new Set([
  "anal",
  "blowjob",
  "childporn",
  "dildo",
  "erotic",
  "fetish",
  "hentai",
  "incest",
  "masturbate",
  "masturbation",
  "naked",
  "nude",
  "nudity",
  "nsfw",
  "orgasm",
  "penis",
  "porn",
  "pornography",
  "prostitute",
  "prostitution",
  "rape",
  "rapist",
  "sex",
  "sexual",
  "sexting",
  "topless",
  "vagina",
  "vulva",
  "ass",
  "asshole",
  "bastard",
  "bitch",
  "boob",
  "boobs",
  "breast",
  "breasts",
  "cock",
  "cocks",
  "cum",
  "cunt",
  "dick",
  "dicks",
  "fuck",
  "fucking",
  "fucker",
  "fucked",
  "handjob",
  "horny",
  "jizz",
  "milf",
  "nipple",
  "nipples",
  "orgy",
  "pussy",
  "shit",
  "slut",
  "tit",
  "tits",
  "titties",
  "whore",
  "xxx",
  "bdsm",
  "bondage",
  "cumshot",
  "deepthroat",
  "facial",
  "gangbang",
  "handjob",
  "hardcore",
  "hentai",
  "lesbian",
  "lick",
  "moan",
  "moaning",
  "nude",
  "nudes",
  "onlyfans",
  "pornstar",
  "rimjob",
  "scat",
  "squirting",
  "threesome",
  "threesomes",
  "titfuck",
  "voyeur",
  "wank",
  "wanking",
]);

profanity.addWhitelist(allowedWords);

function normalizeText(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[0]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/[3]/g, "e")
    .replace(/[5$]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/[8]/g, "b")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");
}

export function checkTextSafety(text: string): boolean {
  const normalized = normalizeText(text);

  const words: string[] = normalized.match(/[\p{L}\p{N}]+/gu) ?? [];

  const segments = normalized
    .split(/\s+/)
    .map((s) => s.replace(/[^\p{L}\p{N}]+/gu, ""));

  for (let start = 0; start < segments.length; start++) {
    if (segments[start].length !== 1) continue;
    let joined = "";
    for (let end = start; end < segments.length && end < start + 20; end++) {
      if (segments[end].length !== 1) break;
      joined += segments[end];
      if (joined.length >= 3) words.push(joined);
    }
  }


  const compounds = [
    "blowjob",
    "handjob",
    "rimjob",
    "titfuck",
    "cumshot",
    "deepthroat",
    "onlyfans",
    "childporn",
  ];
  for (const c of compounds) {
    if (normalized.includes(c)) return false;
  }

  return words.every(
    (word) =>
      !explicitWords.has(word) &&
      (allowedWords.some((allowedWord) => allowedWord === word) ||
        !profanity.check(word))
  );
}

export function notifyModerationToast() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("replay:moderation-toast"));
  }
}