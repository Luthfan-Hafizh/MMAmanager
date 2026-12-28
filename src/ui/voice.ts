// Whose voice a message is in: the name over the words, and the letters and colour of the octagon beside
// them. Today and Messages use it, so the head coach looks the same there as in a conversation
// (story/people.ts). The words themselves stay as the game wrote them.

import { whole } from "../core/util";
import type { Fighter, Message, World } from "../model/types";
import { brandOn, PROMO_IDS, type PromoId } from "../data/promotions";
import { headCoachOf } from "../career/staff";
import { initialsOf, personOf } from "../story/people";
import { fullName } from "../world/core";
import { MSG_TONE } from "./messages";

export interface Voice {
  name: string;
  initials: string;
  color: string;
}

const SUIT = "var(--p-matchmaker)";
const MIC = "var(--p-reporter)";
const CARE = "var(--p-kid)";
const MONEY = "var(--p-manager)";
const HOME = "var(--p-family)";
const STAFF = "var(--p-staff)";
const COACH = "var(--p-coach)";

/** The colour of a voice nobody in the people's list has, by what it's about. */
const TONE: Record<(typeof MSG_TONE)[Message["kind"]], string> = { gold: "var(--gold)", red: COACH, green: MONEY, blue: "var(--p-desk)", amber: HOME };

const BY: [RegExp, string][] = [
  [/matchmaker|promoter|office$|events$|rankings$|contender series|road to ufc|^ufc|^pfl|^mvp|promotion/i, SUIT],
  [/media|press|broadcast|podcast|interview|social|phone|fan club|reporter/i, MIC],
  [/doctor|physio|commission|anti-doping|neurolog/i, CARE],
  [/bank|accountant|sponsor|dealer/i, MONEY],
  [/family|home$|^home/i, HOME],
  [/coach|corner/i, COACH],
  [/team|scout|analyst|film|nutrition|strength|partner|camp$/i, STAFF],
];

/** The promotion a line is from, when it's from one by its whole name ("Ultimate Fighting Championship"). */
const promoOf = (from: string): string | undefined => {
  for (const p of PROMO_IDS as PromoId[]) for (const day of [-Infinity, Infinity]) if (brandOn(p, day).name === from) return brandOn(p, day).short;
  return undefined;
};

const short = (from: string): string => {
  const promo = promoOf(from);
  if (promo) return initialsOf(promo);
  // "UFC matchmaker", "PFL media team": the promotion's own letters say it best.
  const lead = /^([A-Z0-9]{2,4})\b/.exec(from)?.[1];
  return lead ?? initialsOf(from.replace(/^(The|Your|A) /, ""));
};

/** The octagon beside an adviser's words: the same letters and colour as in their messages. */
export const faceOf = (who: string, role: "manager" | "coach" | "analyst"): { initials: string; color: string } => ({ initials: short(who.split(",")[0]), color: role === "manager" ? MONEY : role === "coach" ? COACH : STAFF });

/** The voice behind a `from` line; `m` for a message, whose people and kind say more. */
export function voiceOf(w: World, from: string, m?: Message): Voice {
  const f = m?.fighter ? w.fighters[m.fighter] : w.fighters[w.career.fighters[0]];
  // The gym's own head coach is "Your head coach" here, as in a conversation.
  const own = f && w.career.mode !== "manager" ? (/^((the|your) )?head coach$/i.test(from) || from === headCoachOf(w, f).name ? "coach" : /^(your )?manager$/i.test(from) ? "manager" : null) : null;
  const p = own && f ? personOf(w, f, own) : null;
  if (p) return { name: p.name, initials: p.initials, color: p.color };
  // An agency's messages say whose head coach it is.
  if (w.career.mode === "manager" && f && m && /^((the|your) )?head coach$/i.test(from)) return { name: `${f.surname}'s head coach`, initials: "HC", color: COACH };
  const color = promoOf(from) ? SUIT : BY.find(([re]) => re.test(from))?.[1] ?? (m ? TONE[MSG_TONE[m.kind]] : SUIT);
  // Somebody of the team by name: "Maria Costa, strength coach".
  return { name: from, initials: short(from), color };
}

/** Who speaks for a camp: the coach, or whoever is paid to see to the cut; for a client, the client's camp. */
export function campVoice(w: World, f: Fighter, from: string): { v: Voice; about?: string } {
  if (w.career.fighters.length > 1 || w.career.mode === "manager")
    return { v: { name: `${f.surname}'s camp`, initials: initialsOf(fullName(f)), color: COACH }, about: from === "The cut" ? "The cut" : /camp$/i.test(from) ? undefined : from };
  if (from === "The cut" && w.career.fc[f.id]?.camp?.nutrition) return { v: { name: "The camp's nutritionist", initials: "NU", color: CARE }, about: "The cut" };
  if (from === "The cut" || from === "The camp") return { v: voiceOf(w, "Head coach"), about: from };
  if (from === "Film room") return { v: { name: from, initials: "FR", color: STAFF } };
  return { v: voiceOf(w, from) };
}

/** A text's sentences. ("Royval vs. Taira" and "Rountree Jr. fights" are not two.) */
function sentences(text: string): string[] {
  const out: string[] = [];
  for (const p of text.split(/(?<=[.!?]["\u201d]?)[ \u00a0]+(?=["\u201cA-Z0-9$+])/)) {
    if (out.length && /\b(vs|Jr|Sr|St|Dr|No|Mr|Ms)\.$/.test(out[out.length - 1])) out[out.length - 1] += ` ${p}`;
    else out.push(p);
  }
  return out;
}

/** The first words of a message: whole sentences, as many as fit, never cut inside one. */
export function opening(body: string, max = 200): string {
  const [first = "", ...rest] = sentences(body.replace(/\s+/g, " ").trim());
  let out = first;
  for (const p of rest) {
    if (out.length + p.length + 1 > max) break;
    out += ` ${p}`;
  }
  return out;
}

/** No quotation is open at the end of these words. */
const closed = (s: string) => (s.match(/\u201c/g)?.length ?? 0) <= (s.match(/\u201d/g)?.length ?? 0) && (s.match(/"/g)?.length ?? 0) % 2 === 0;

/**
 * A message in paragraphs: as they were written, and a long run of sentences broken into twos and
 * threes, never in the middle of somebody's words. What it's about stands alone at the top.
 */
export function paragraphs(body: string): string[] {
  const out: string[] = [];
  // ("Round" and its number stay on one line, and so does a record.)
  for (const block of whole(body).replace(/\b(round|rounds|part|UFC) (\d)/gi, "$1\u00a0$2").split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)) {
    if (block.length <= 260 || block.includes("\n")) {
      out.push(block);
      continue;
    }
    let now = "";
    for (const s of sentences(block)) {
      if (now.length >= 80 && now.length + s.length > 210 && closed(now)) {
        out.push(now);
        now = s;
      } else now = now ? `${now} ${s}` : s;
    }
    if (now.length < 60 && out.length) out[out.length - 1] += ` ${now}`;
    else out.push(now);
  }
  return out;
}
