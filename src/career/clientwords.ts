// What's written to a fighter, told to the manager who reads it.
//
// Most messages speak to the fighter: "the hospital asks whether you'd come", "the promotion wants
// a reason to keep you". In an agency career the reader runs the agency, so the same text speaks
// about the client: "asks whether Petar would come". It changes where every message is made
// (notify, career/inbox.ts) and answered (career/actions.ts), so no text can forget it. What
// somebody says out loud, between quotation marks, stays as it was said; what is the agency's own
// stays "your": your commission, your analyst, the fighter you pitched.

import type { Fact, Fighter, Message, World } from "../model/types";
import { firstName, fullName } from "../world/core";

/** "You're" in your own career, "Petar Ivanov is" to an agency: for a text that isn't made over by `forReader`. */
export const youAre = (w: World, f: Fighter, start = true): string => (w.career.mode === "manager" ? `${fullName(f)} is` : start ? "You're" : "you're");

/** Whose message it is, before a verb in the past, which fits both: "You beat …" in your own career, the name to an agency. */
export const youOr = (w: World, f: Fighter, start = true): string => (w.career.mode === "manager" ? fullName(f) : start ? "You" : "you");

const words = (s: string) => new Set(s.split(" "));

/** Verbs that change more than by an s. */
const ODD: Record<string, string> = { are: "is", were: "was", have: "has", do: "does", go: "goes", "don't": "doesn't", "aren't": "isn't", "weren't": "wasn't", "haven't": "hasn't" };
/** The verbs the texts put after "you": "you stay" is "Petar stays". */
const VERBS = words("agree answer arrive ask beat belong bounce bring call carry change choose come cost drop earn face fall feel fight fill find finish fly forget get give handle hear help hire hit hold hope join keep know land lead learn leave let headline like look lose make miss move need own part pay pick play postpone predict press pull push put reach regret rest retire return ride rise risk run say see sell send show sign sit skip sleep speak spend stand start stay step stop take talk teach tell thank think throw train travel trust try turn wait wake walk want watch wear win wonder work write");
/** Forms that stay as they are: a past, or a verb that helps another. */
const STAYS = words("answered asked became began bought broke brought called came caught chose couldn't could did didn't didn't. did felt found fought gave got had hadn't heard hit held kept knew laughed left lost made may meant met might missed must needed paid picked played promised put ran read said sat saw sent showed signed slept sold spent spoke stayed stood stopped thought told took trained tried turned walked wanted went will woke won won't would wouldn't wrote can can't should shouldn't");
/** What may stand between the two: "you never answer". */
const BETWEEN = words("all almost also already always both even ever hardly just never now often only perhaps rarely really sometimes soon still then usually");
/** Words after a "you" that isn't doing anything: "wants you there", "for you to". */
const AFTER = words("a about after again alone along and apart around as at away back because before behind both by cageside down during early first for from good here home if in instead into it less longer more much nearly next off on once or out over personally publicly right sooner than that the there this three through to together today tomorrow tonight too twice two up when while who with without");
/** Before "you", these keep the verb after it as it is: "would you fight", "makes you look good". */
const HELPED = /(?:^|[\s("])(?:would|will|can|could|should|might|may|must|did|won't|couldn't|wouldn't|let|lets|make|makes|made|help|helps|see|sees|watch|watches|hear|hears)$/i;

/** The agency's own, left as it is. */
const OURS = /("[^"]*"|\b(?:[Yy]our (?:cut|commission|analyst|agency|office|own office|staff|scouts?|matchmaking desk|(?:matchmaking )?liaison|(?:contract )?lawyer|roster|clients?|\d+%)\b|[Yy]ou (?:pitched|turned down|take \d|manage \d|alone\b)|[Tt]hank[- ]you\b|[Yy]our call\b|(?:whichever|whatever|what|before) you pick\b))/;
/** Messages for the agency itself, with a client's name on them: a rival agency, an advance, a licence left to lapse, the standing orders. */
const AGENCY_TW = new Set(["rivalagency", "advance", "paperwork"]);
const forAgency = (m: Pick<Message, "kind" | "data" | "actions">) => m.kind === "client" || AGENCY_TW.has(String(m.data?.tw ?? "")) || !!m.actions?.some((a) => a.id.startsWith("order:"));

const MODAL = /^(?:would|will|can|could|should|might|may|must|did)$/i;
/** What a clause starts with: the "you" after it is doing something. */
const CLAUSE = words("after and as because before but how if once or so than that though unless until what whatever when where whether which while who why");
/** After "you'd", these say "would", not "had". */
const BARE = words("let put read hit held hold run come become");

/** "You …" with a word after it that none of the lists know: the robot reports it, so it gets a place in one. */
export const unknownWords = new Set<string>();

function third(verb: string): string {
  const v = verb.toLowerCase();
  if (ODD[v]) return ODD[v];
  return /(?:s|x|z|ch|sh|o)$/.test(v) ? `${v}es` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ies` : `${v}s`;
}

/** What follows the surname You, and never the pronoun: "You's", "You has", "You answers", "You vs. Nakamura". */
const NAME_YOU = /^(?:['’]s\b|\s+(?:has|is|was|does|vs|(?!always|sometimes|perhaps|besides)[a-z]{2,}[^s\W\d]s)\b)/;
const SAYS_YOU = new RegExp(`.{0,40}(?:\\byou|(?<![\\p{L}\\d] )\\bYou(?!${NAME_YOU.source.slice(1)}))(?:r|rs|rself|'\\p{L}+)?(?!\\p{L}).{0,40}`, "u");

const up = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** One stretch outside quotation marks. `named` says whether the client was named before it. */
function speak(text: string, f: Fighter, named: { yet: boolean }, alone: boolean): string {
  const name = firstName(f);
  const [he, him, his, self] = f.sex === "F" ? ["she", "her", "her", "herself"] : ["he", "him", "his", "himself"];
  // Sentence by sentence: "his" only where the sentence has said whose.
  return text
    .split(/(?<=[.!?:]\s)/)
    .map((sentence) => {
      let out = "";
      let at = 0;
      let subject = false;
      for (const m of sentence.matchAll(/\b([Yy]ou)(r manager|r agent|rself|rs|r|'re|'ve|'ll|'d)?\b/g)) {
        const i = m.index ?? 0;
        if (i < at) continue;
        // SuYoung You is a fighter: a capital in mid-sentence, or "You answers", is a name.
        if (m[1] === "You" && (/[\p{L}\d]\s+$/u.test(sentence.slice(0, i)) || NAME_YOU.test(sentence.slice(i + 3)))) continue;
        const tail = m[2] ?? "";
        const before = sentence.slice(0, i);
        const last = /(\S+)\s+$/.exec(before)?.[1] ?? "";
        out += sentence.slice(at, i);
        at = i + m[0].length;
        const rest = sentence.slice(at);
        const next = /^\s+([\p{L}']+)/u.exec(rest)?.[1].toLowerCase() ?? "";
        const say = (t: string) => void (out += m[1] === "You" ? up(t) : t);
        if (!named.yet && (before.includes(name) || before.includes(f.surname))) named.yet = true;
        // Someone else in the text: the name again, so nobody is taken for somebody else.
        const who = (as: string) => {
          const t = named.yet && alone ? as : name;
          named.yet = true;
          return t;
        };
        if (tail === "r manager" || tail === "r agent") say("the office");
        else if (tail === "rself") say(subject ? self : who(him));
        else if (tail === "rs") {
          // "The microphone is yours, Petrovic": the name once.
          say(`${name}'s`);
          if (rest.startsWith(`, ${f.surname}`)) at += 2 + f.surname.length;
        }
        else if (tail === "r") {
          // "On your own" is alone, whoever it is.
          say(subject || (last.toLowerCase() === "on" && next === "own") ? his : named.yet && alone ? his : `${name}'s`);
          named.yet = true;
        } else if (tail === "'re" && next === "both") say("they're");
        else if (tail) {
          const had = tail === "'d" && (next === "better" || (STAYS.has(next) && !BARE.has(next)) || /ed$/.test(next));
          say(`${who(he)} ${tail === "'re" ? "is" : tail === "'ve" ? "has" : tail === "'ll" ? "will" : had ? "had" : "would"}`);
          subject = true;
        } else if (/\b(?:both|two|one|neither|each|all) of\s+$/i.test(before)) say("them");
        else if (last === "between" && next !== "and") say("them");
        // "If you ever meet again", "the last time you met", "you were partners": the two of them.
        else if (/^\s+(?:ever |never |last )?(?:meet|met)\b(?!\s+(?:\p{Lu}|the\b|a\b|him\b|her\b|them\b|with\b))/u.test(rest) || /^\s+(?:were|are) (?:partners|friends|teammates|rivals)\b/.test(rest)) say("they");
        else if (next === "both" && /^\s+both\s+(?:want|have|know|do|are|get|need)\b/.test(rest)) say("they");
        else if (next === "both") say("them");
        else if (next === "two") {
          say("the two of them");
          at += /^\s+two/.exec(rest)![0].length;
        } else {
          // The verb, or the word before it: "you never answer".
          const gap = /^(\s+)([\p{L}']+)(\s+)([\p{L}']+)/u.exec(rest);
          const mid = gap && BETWEEN.has(gap[2].toLowerCase()) ? gap[4].toLowerCase() : "";
          // A word nobody listed is a verb when "you" starts the clause ("if you risk it"), and a past stays a past.
          const starts = !last || /[,;:.!?]$/.test(last) || CLAUSE.has(last.toLowerCase());
          const past = (v: string) => STAYS.has(v) || (/[^e]ed$/.test(v) && !VERBS.has(v));
          const known = (v: string) => VERBS.has(v) || !!ODD[v] || past(v) || (starts && !!v && !AFTER.has(v) && !BETWEEN.has(v));
          const verb = mid && known(mid) ? mid : next;
          const asked = /^(?:do|are|have|don't|aren't)$/i.test(last) && next;
          if (asked) {
            // "Do you want": "does Petar want".
            const q = third(last);
            out = out.replace(/\S+(\s+)$/, (_, gapAfter: string) => `${/^\p{Lu}/u.test(last) ? up(q) : q}${gapAfter}`);
            say(who(he));
            subject = true;
          } else if (!known(verb)) {

            say(who(next === "and" ? he : him));
          } else {
            const help = HELPED.test(before.trimEnd());
            say(who(help && !MODAL.test(last) ? him : he));
            subject = true;
            const pair = /(?:^|\s)\p{Lu}\S*\s+and\s+$/u.test(before);
            if (!help && !pair && !past(verb)) {
              if (!VERBS.has(verb) && !ODD[verb]) unknownWords.add(`you ${verb}`);
              const lead = mid && verb === mid ? gap![1] + gap![2] + gap![3] : /^\s+/.exec(rest)![0];
              out += lead + third(verb);
              at += lead.length + verb.length;
            }
          }
        }
      }
      if (sentence.includes(name) || sentence.includes(f.surname)) named.yet = true;
      return out + sentence.slice(at);
    })
    .join("");
}

/** A text to the fighter as a text about the client. */
export function aboutClient(text: string, f: Fighter): string {
  if (!/\byou/i.test(text)) return text;
  const parts = text.split(OURS);
  const told = parts.filter((_, i) => i % 2 === 0).join(" ");
  // Nobody else in it: a second mention can be "he" or "she".
  const others = new RegExp(`(?<=[\\p{Ll},;’'] )(?!${[f.first, f.surname].filter(Boolean).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\p{Lu}\\p{Ll}`, "u");
  const alone = !/\b(?:he|she|him|her|his|hers)\b/i.test(told) && !others.test(told);
  const named = { yet: false };
  return parts.map((p, i) => (i % 2 ? p : speak(p, f, named, alone))).join("");
}

/** The words for whoever reads them: the fighter's own career, or the agency's. */
export function readerWords(w: World, f: Fighter | undefined, text: string): string {
  return w.career.mode === "manager" && f?.ctrl ? aboutClient(text, f) : text;
}

/** The same for a page or a panel about one fighter: `say("Your moves")` is "Leo's moves" to the agency. */
export const wordsFor = (w: World, f: Fighter | undefined) => (text: string): string => readerWords(w, f, text);

/** What a client's message still says to the fighter ("you", outside quotation marks): the checks look for it. */
export function saysYou(w: World, m: Message): string | null {
  if (w.career.mode !== "manager" || !m.fighter || !w.fighters[m.fighter]?.ctrl || forAgency(m)) return null;
  for (const s of [m.from, m.subject, m.body, ...(m.facts ?? []).flatMap((x) => [x.k, x.v]), ...(m.actions ?? []).map((a) => a.hint ?? "")]) {
    const told = s.split(OURS).filter((_, i) => i % 2 === 0).join(" ");
    const hit = m.from === s && s === "Your office" ? null : SAYS_YOU.exec(told);
    if (hit) return hit[0];
  }
  return null;
}

/**
 * In your own career, a message that names you like somebody else ("Rio Tester picked up a cut", "Tester stays"),
 * outside a quotation, a billing ("Rio Tester vs Ken Ito") and a match told line by line ("  · …"): the checks look for it.
 */
export function namesYou(w: World, m: Message): string | null {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  if (w.career.mode !== "fighter" || !f?.ctrl) return null;
  const me = f.surname;
  for (const s of [m.subject, m.body, ...(m.actions ?? []).map((a) => a.hint ?? "")]) {
    const told = s.replace(/"[^"]*"|^ {2}· .*$/gm, "\"\"");
    for (let i = told.indexOf(me); i >= 0; i = told.indexOf(me, i + 1)) {
      const before = told.slice(0, i);
      const after = told.slice(i + me.length);
      if (/[\p{L}-]$/u.test(before) || /^[\p{L}-]/u.test(after)) continue;
      if (/^ vs\b/.test(after) || /\bvs\.? (?:\p{Lu}\S* )?$/u.test(before)) continue;
      // Family, a gym or a team with the name on it ("Maya Tester", "Tester Coaching"), or the name called out ("The microphone is yours, Tester").
      const kin = /(\p{Lu}[\p{L}'’.-]*) $/u.exec(before)?.[1];
      if ((kin && kin !== f.first.split(" ").pop()) || /^ \p{Lu}/u.test(after) || (/, $/.test(before) && /^(?:$|[.,!?])/.test(after))) continue;
      return told.slice(Math.max(0, i - 30), i + me.length + 40);
    }
  }
  return null;
}

/** An answer's text, for whoever gave it. */
export function answerWords(w: World, m: Message, text: string): string {
  return forAgency(m) ? text : readerWords(w, m.fighter ? w.fighters[m.fighter] : undefined, text);
}

/** A message as it's made, for whoever reads it. The answers stay as they are: what an agency tells its client to do. */
export function forReader(w: World, m: Message): void {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  if (w.career.mode !== "manager" || !f?.ctrl || forAgency(m)) return;
  const say = (s: string) => aboutClient(s, f);
  m.from = m.from === "Your manager" ? "Your office" : say(m.from);
  m.subject = say(m.subject);
  m.body = say(m.body);
  if (m.facts) m.facts = m.facts.map((x): Fact => ({ ...x, k: say(x.k), v: say(x.v) }));
  if (m.actions) m.actions = m.actions.map((a) => (a.hint ? { ...a, hint: say(a.hint) } : a));
  if (typeof m.data?.why === "string") m.data = { ...m.data, why: say(m.data.why) };
}
