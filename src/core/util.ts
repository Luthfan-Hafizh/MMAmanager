export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const round1 = (v: number) => Math.round(v * 10) / 10;
export const sum = (a: readonly number[]) => a.reduce((s, x) => s + x, 0);
export const mean = (a: readonly number[]) => (a.length ? sum(a) / a.length : 0);

export function money(v: number, opts: { sign?: boolean; exact?: boolean } = {}): string {
  const neg = v < 0;
  const a = Math.abs(v);
  let s: string;
  if (!opts.exact && a >= 1_000_000) s = `$${(a / 1_000_000).toFixed(a >= 10_000_000 ? 1 : 2)}M`;
  else if (!opts.exact && a >= 10_000) s = `$${Math.round(a / 1000)}k`;
  else s = `$${Math.round(a).toLocaleString("en-US")}`;
  if (neg) return `-${s}`;
  return opts.sign && v > 0 ? `+${s}` : s;
}

/** The first letter big, for the start of a sentence. */
export const capital = (s: string): string => s.replace(/^./, (c) => c.toUpperCase());

/** Short names said as a word, not letter by letter. */
const SAID = new Set(["LUX", "HEX", "ROAD", "RIZIN", "SHOOTO"]);

/**
 * The article the next word takes when it's read out: an elite coach, a unanimous decision, an
 * 11-0 record, an $8,000 fine, an LFA champion, a UFC contract.
 */
export function aAn(v: string | number): string {
  const s = String(v).replace(/^["'“‘($+]+/, "");
  const num = /^\d{1,3}/.exec(s)?.[0];
  // Numbers: eight, eleven, eighteen and the eighties, with whatever thousands follow ("1100" is no 11).
  if (num) return num[0] === "8" || ((num === "11" || num === "18") && !/^\d{3}/.test(s)) ? "an" : "a";
  const word = /^[\p{L}]+/u.exec(s)?.[0] ?? "";
  if (!word) return "a";
  // An abbreviation goes letter by letter: an M-M-A debut, a U-F-C debut; ONE is the word.
  if (/^[A-Z]{2,5}$/.test(word) && word !== "ONE" && !SAID.has(word)) return /^[AEFHILMNORSX]/.test(word) ? "an" : "a";
  if (/^(?:one|once|ones|uni(?!n|m)\p{L}*|unanim\p{L}*|us(?:e|u|a)\p{L}*|uk\p{L}+|ugan\p{L}+|urug\p{L}+|eu\p{L}+|ew\p{L}+|uti\p{L}+|uto\p{L}+)$/iu.test(word)) return "a";
  return /^(?:[aeiouáéíóúàèìòùäëïöüâêîôûåæøœ]|hour|honest|hono|heir)/iu.test(word) ? "an" : "a";
}

/** The words with their article in front: withA("elite coach") is "an elite coach". */
export function withA(s: string): string {
  return `${aAn(s)} ${s}`;
}

/** The same at the start of a sentence: "An elite coach". */
export function WithA(s: string): string {
  return `${aAn(s) === "an" ? "An" : "A"} ${s}`;
}

/** A chance (0 to 1) to open a sentence with: "An 82% chance", "A 45% chance". */
export function chanceOf(p: number): string {
  return `${WithA(`${Math.round(p * 100)}%`)} chance`;
}

export function pct(v: number, digits = 0): string {
  return `${(v * 100).toFixed(digits)}%`;
}

/** A surname that begins small, at the start of a sentence: "De Vries answers", but "vs. de Vries". */
const SMALL_START = /(^["“]?|(?<!\b(?:vs|v|Jr|Sr|St))[.!?]["”]? ["“]?)((?:de|van|von|da|das|dos|do|di|der|den|del|della|la|le|el|al|du|ten|ter|bin) (?:\p{Ll}+ )?\p{Lu})/gu;

/**
 * A record or a score kept in one piece where a sentence wraps ("29-15", never "29-" and "15" under it):
 * a word joiner, which nobody sees, on each side of its hyphens. For what's drawn, not for what's kept.
 */
export function whole(s: string): string {
  return s.replace(/(?<![\d.])\d{1,3}(?:[-–]\d{1,3}){1,2}(?![\d%])/g, (x) => x.replace(/[-–]/g, "\u2060$&\u2060"));
}

/**
 * Words put together from names and parts: a name that ends in a full stop (Raul Rosas Jr.) at the
 * end of a sentence doesn't end it twice, one that begins small takes a capital at the start of
 * one, a part left empty leaves no gap, and a sentence starts with a word: "Seven weeks to get ready."
 */
export function tidyText(s: string): string {
  return s
    .replace(/(?<!\.)\.\.(?!\.)/g, ".")
    .replace(/([?!]):(?=\s)/g, "$1")
    .replace(/(\S) {2,}(?=\S)/g, "$1 ")
    .replace(SMALL_START, (_, before: string, name: string) => before + name[0].toUpperCase() + name.slice(1))
    .replace(BARE_START, (_, before: string, n: string) => before + countWord(Number(n)))
    .trim();
}

/** One to nine in figures at the start of a sentence, unless it's a measure, a count of something ("3 of 4 landed") or a number's own ("the No. 1 contender"). */
const BARE_START = /(^|(?<!\b(?:No|vs|St|Jr|Sr))[.!?] )([1-9])(?= (?!(?:lb|kg|cm|km|m|to|of|or|and|x|v|vs|a\.m|p\.m)\b)[a-z])/g;

/** "a day's notice", "12 days' notice". */
export function noticeText(days: number): string {
  return days === 1 ? "a day's notice" : `${days} days' notice`;
}

/** One to nine in words, for the start of a sentence. */
export function countWord(n: number): string {
  return ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][n] ?? String(n);
}

/**
 * A line or a label put into another ("Against it: the money's light", "sign with the UFC"): a small
 * letter to start, unless it starts with a name or an abbreviation. `toLowerCase` would take the
 * capitals of the names inside it too.
 */
export function lowerStart(s: string, ...names: (string | undefined)[]): string {
  if (/^(?:\p{Lu}{2}|I\b|D'Arce|Dutch|Muay|Thai|Greco|Brazilian|Superman)/u.test(s) || names.some((n) => n && s.startsWith(n))) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export function plural(n: number, one: string, many = one + "s"): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const NTH = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** "second", "tenth", then "11th": an ordinal in words while it reads well. */
export function nth(n: number): string {
  return NTH[n - 1] ?? ordinal(n);
}

/** A reach in inches, marked as about right ("~79\"") where no figure is published for a real fighter. */
export const reachText = (f: { reach: number; reachGuess?: boolean }) => `${f.reachGuess ? "~" : ""}${f.reach}"`;

export function heightText(inches: number): string {
  const i = Math.round(inches);
  return `${Math.floor(i / 12)}'${i % 12}"`;
}

export function cmOf(inches: number): number {
  return Math.round(inches * 2.54);
}

export function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Letters that aren't a plain one with a mark, so they don't come apart on their own. */
const PLAIN: Record<string, string> = { "ł": "l", "đ": "d", "ø": "o", "ð": "d", "ı": "i", "ß": "ss", "æ": "ae", "œ": "oe", "þ": "th" };

/** A name the way it comes out on any keyboard, for the search boxes: "Paweł" is found by "pawel", "Štefan" by "stefan". */
export function plainName(s: string): string {
  return s
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\x00-\x7f]/g, (c) => PLAIN[c] ?? c);
}

export function listText(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function by<T>(f: (t: T) => number, desc = false) {
  return (a: T, b: T) => (desc ? f(b) - f(a) : f(a) - f(b));
}
