export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
export const round1 = (v: number) => Math.round(v * 10) / 10;
export const sum = (a: readonly number[]) => a.reduce((s, x) => s + x, 0);
export const mean = (a: readonly number[]) => (a.length ? sum(a) / a.length : 0);

export function median(a: readonly number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function groupBy<T, K extends string | number>(items: readonly T[], key: (t: T) => K): Record<K, T[]> {
  const out = {} as Record<K, T[]>;
  for (const it of items) {
    const k = key(it);
    (out[k] ||= []).push(it);
  }
  return out;
}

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

/** "an 11.6% cut", "a 9.8% cut": the article a number takes when it's read out. */
export function aAn(v: string | number): string {
  return /^(8|11(\D|$)|18(\D|$))/.test(String(v)) ? "an" : "a";
}

export function pct(v: number, digits = 0): string {
  return `${(v * 100).toFixed(digits)}%`;
}

/**
 * Words put together from names: a name that ends in a full stop (Raul Rosas Jr.)
 * at the end of a sentence would otherwise end it twice.
 */
export function tidyText(s: string): string {
  return s.replace(/(?<!\.)\.\.(?!\.)/g, ".");
}

/** "a day's notice", "12 days' notice". */
export function noticeText(days: number): string {
  return days === 1 ? "a day's notice" : `${days} days' notice`;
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

export function kgOf(lb: number): number {
  return Math.round(lb * 0.4536 * 10) / 10;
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
