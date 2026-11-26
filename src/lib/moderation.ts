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
]);

profanity.addWhitelist(allowedWords);

function normalizeText(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[0]/g, "o")
    .replace(/[1!]/g, "i")
    .replace(/[3]/g, "e")
    .replace(/[5$]/g, "s")
    .replace(/[7]/g, "t");
}

export function checkTextSafety(text: string): boolean {
  const normalized = normalizeText(text);
  const segments = normalized
    .split(/\s+/)
    .map((segment) => segment.replace(/[^\p{L}\p{N}]+/gu, ""));
  const words = [
    ...(normalized.match(/[\p{L}\p{N}]+/gu) ?? []),
    ...segments,
  ];
  for (let start = 0; start < segments.length; start++) {
    if (segments[start].length !== 1) continue;

    let joined = "";
    for (let end = start; end < segments.length && end < start + 16; end++) {
      if (segments[end].length !== 1) break;
      joined += segments[end];
      if (joined.length >= 3) words.push(joined);
    }
  }

  return words.every(
    (word) =>
      !explicitWords.has(word) &&
      (allowedWords.includes(word) || !profanity.check(word))
  );
}

export function notifyModerationToast() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("replay:moderation-toast"));
  }
}
