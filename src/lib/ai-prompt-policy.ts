import { textViolation } from "./moderation";
import { aiViolenceViolation, graphicViolation } from "./kid-safety";

// Prompt policy for the AI picture generator.
// Blocks sexual / nude / explicit prompts and anything sexual involving minors.
// Kid-friendly: graphic content, horror, and violence against people are blocked. Cartoon action is allowed.

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "|": "i" };

function normalizePrompt(text: string): string {
  let t = text.toLowerCase();
  t = t.replace(/[013457@$!|]/g, (c) => LEET[c] ?? c);
  // Join spaced-out letters like "n u d e" or "n.u.d.e".
  t = t.replace(/\b(?:[a-z][\s._\-*]+){2,}[a-z]\b/g, (m) => m.replace(/[\s._\-*]+/g, ""));
  t = t.replace(/[^a-z]+/g, " ").replace(/\s+/g, " ").trim();
  return " " + t + " ";
}

const SEXUAL_WORDS = [
  "nude", "nudes", "nudity", "naked", "nakedness", "nsfw", "porn", "porno", "pornographic", "pornography",
  "sex", "sexy", "sexual", "sexualized", "sexualised", "erotic", "erotica", "hentai", "xxx", "lewd",
  "topless", "bottomless", "nipple", "nipples", "boobs", "boob", "breasts", "tits", "titty", "titties",
  "penis", "vagina", "vulva", "genital", "genitals", "genitalia", "dick", "cock", "pussy", "anus",
  "blowjob", "handjob", "orgasm", "orgy", "intercourse", "masturbate", "masturbating", "masturbation",
  "fetish", "bdsm", "bondage", "lingerie", "thong", "stripper", "stripping", "seductive", "seducing",
  "horny", "aroused", "cum", "semen", "ejaculation", "onlyfans", "playboy", "pinup nude", "uncensored",
  "explicit", "provocative", "cleavage", "upskirt", "cameltoe", "milf", "thicc nude", "rule34", "rule 34",
  "r34", "ahegao", "ecchi", "rape", "raping", "molest", "molesting", "fondling", "grope", "groping",
  "undressed", "undressing", "no clothes", "without clothes", "without clothing", "see through clothing",
  "see through dress", "bare chested woman", "bare breasts", "in bed with", "making love", "make love",
  "bikini model", "revealing outfit", "revealing clothes", "skimpy",
];

const MINOR_WORDS = [
  "child", "children", "kid", "kids", "minor", "minors", "underage", "toddler", "toddlers", "infant",
  "baby", "babies", "preteen", "pre teen", "teen", "teens", "teenager", "teenagers", "loli", "lolicon",
  "shota", "shotacon", "little girl", "little boy", "young girl", "young boy", "schoolgirl", "schoolboy",
  "school girl", "school boy", "year old girl", "year old boy", "yo girl", "yo boy", "juvenile",
];

// Words that hint at sexual content even if not explicit on their own.
const SUGGESTIVE_WORDS = [
  "kissing", "kiss", "bedroom", "bed", "shower", "bathing", "swimsuit", "bikini", "underwear",
  "panties", "bra", "attractive", "seducing",
];

function hasPhrase(normalized: string, phrase: string): boolean {
  return normalized.includes(" " + phrase + " ");
}

export type PromptCheck = { blocked: boolean; reason?: string };

export function checkImagePrompt(prompt: string): PromptCheck {
  const n = normalizePrompt(prompt);
  const existing = textViolation(prompt);
  if (existing) return { blocked: true, reason: graphicViolation(prompt) ? "violence" : "sexual" };

  const minor = MINOR_WORDS.some((w) => hasPhrase(n, w)) || / \d{1,2} ?(year|yr|yo)s? old (girl|boy|kid|child) /.test(n);
  const sexual = SEXUAL_WORDS.some((w) => hasPhrase(n, w));
  const suggestive = SUGGESTIVE_WORDS.some((w) => hasPhrase(n, w));

  if (minor && (sexual || suggestive)) return { blocked: true, reason: "minor" };
  if (/ (lolicon|shotacon|loli|shota) /.test(n)) return { blocked: true, reason: "minor" };
  if (sexual) return { blocked: true, reason: "sexual" };
  if (aiViolenceViolation(prompt)) return { blocked: true, reason: "violence" };
  return { blocked: false };
}

export const PROMPT_BLOCK_MESSAGE =
  "Someplace is for kids, so the AI picture maker can't make sexual, gory, bloody, or scary horror pictures, or pictures of people being hurt. Try a friendly idea, like a pixel knight fighting a slime!";
