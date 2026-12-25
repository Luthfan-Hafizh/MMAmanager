// What the press remembers. A prediction made at a press conference comes back: praised after
// the fight when it lands, thrown back at the next media day when it doesn't. The reporters are
// the same people from session to session, each with an outlet of their own, and a reporter who
// wrote down an answer once asks about it again. The opponent answers what was said, a day or
// two later, and that can grow into a rivalry (career/rivals.ts). A publicist on the team gets
// more out of every session and softens the fallout; and a fighter can walk out of the room.
// All the reporters, outlets and lines are the game's own.

import { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { clamp, money, plural } from "../core/util";
import { PROMOTIONS } from "../data/promotions";
import type { AnswerTone, Bout, Fighter, MediaSession, Message, World } from "../model/types";
import { addNews, fullName, touch } from "../world/core";
import { notify } from "./inbox";
import { ledger } from "./money";
import { addHeat, addPop, stageMul } from "./rivals";

/** One question as media.ts builds them, with a reporter named in advance. */
export type PressQ = { q: string; answers: { tone: AnswerTone; text: string; callout?: string; claim?: string }[]; first?: number; topic?: string; who?: string };

const MAX_SAID = 8;
const MAX_MEMO = 12;

// ---- The publicist -------------------------------------------------------------------------------

/** How much more popularity a publicist of this quality gets out of the press, in percent. */
export function prPct(q: number): number {
  return Math.max(5, Math.round(10 + (q - 55) * 0.8));
}

/** The fighter's publicist: quality, and Damage control (0..1), if one is hired. */
export function prOf(w: World, f: Fighter): { q: number; damage: number; name: string } | null {
  const fc = w.career.fc[f.id];
  const q = fc?.team?.pr;
  const p = fc?.staff?.pr;
  if (!q || !p) return null;
  return { q, damage: clamp(p.n[1] / 20, 0, 1), name: `${p.first} ${p.last}` };
}

/** Popularity from a session, with the publicist's share: only gains grow. */
export function prPop(w: World, f: Fighter, pop: number): number {
  const pr = prOf(w, f);
  return pr && pop > 0 ? pop * (1 + prPct(pr.q) / 100) : pop;
}

/** A fine or a loss of popularity, softened by the publicist's Damage control (up to 40%). */
export function prSoften(w: World, f: Fighter, x: number): number {
  const pr = prOf(w, f);
  return pr ? x * (1 - 0.4 * pr.damage) : x;
}

// ---- Predictions --------------------------------------------------------------------------------

/** Whether a claim came true: true, false, or "half" (won, but not the way it was called). */
export function claimResult(b: Bout, f: Fighter, claim: string): boolean | "half" | null {
  const r = b.res;
  if (!r || b.status !== "done") return null;
  if (r.method === "NC") return null;
  const won = r.winner === (b.a === f.id ? "a" : "b");
  if (!won) return false;
  if (claim === "win" || claim === "sweep") return true;
  const [kind, n] = claim.split(":");
  const by = Number(n) || 9;
  const fin = r.method === "KO" || r.method === "TKO" || r.method === "SUB";
  const ok = kind === "fin" ? fin : kind === "ko" ? r.method === "KO" || r.method === "TKO" : kind === "sub" ? r.method === "SUB" : true;
  return ok && r.round <= by ? true : "half";
}

/** The answered prediction of a session before a fight, kept to come back. */
function keepClaim(w: World, s: MediaSession): void {
  if (s.kind === "postfight") return;
  const fc = w.career.fc[s.fighter];
  if (!fc) return;
  for (const q of s.questions) {
    const a = q.picked !== undefined ? q.answers[q.picked] : undefined;
    if (!a?.claim) continue;
    const said = (fc.said ??= []).filter((x) => x.bout !== s.bout);
    said.push({ bout: s.bout, claim: a.claim, text: a.text, day: w.day });
    fc.said = said.slice(-MAX_SAID);
  }
}

/** The last prediction that came true or missed, not yet asked about, for a fight other than this one. */
function lastCall(w: World, f: Fighter, notBout: string): { c: NonNullable<ReturnType<typeof callsOf>>[number]; res: boolean | "half" } | null {
  const list = callsOf(w, f);
  for (let k = list.length - 1; k >= 0; k--) {
    const c = list[k];
    if (c.bout === notBout) continue;
    const b = w.bouts[c.bout];
    if (!b || b.status !== "done") continue;
    if (c.back) return null;
    const res = claimResult(b, f, c.claim);
    return res === null ? null : { c, res };
  }
  return null;
}

function callsOf(w: World, f: Fighter) {
  return w.career.fc[f.id]?.said ?? [];
}

const quote = (t: string) => `"${t.replace(/^"|"$/g, "")}"`;

/** Before the next fight: a prediction that missed, thrown back once. */
function missQuestion(w: World, f: Fighter, opp: Fighter, b: Bout): PressQ | null {
  const x = lastCall(w, f, b.id);
  if (!x || x.res === true) return null;
  const was = w.bouts[x.c.bout];
  const them = was ? w.fighters[was.a === f.id ? was.b : was.a] : undefined;
  x.c.back = true;
  if (x.res === "half")
    return {
      first: 1.8,
      topic: "prediction-back",
      q: `Last time you told us ${quote(x.c.text)} You won, but not like that. Are you making a call this time?`,
      answers: [
        { tone: "respect", text: "A win's a win. I'll stop telling you how." },
        { tone: "confident", text: "I was close. This time I'll be exact." },
        { tone: "trash", text: `${opp.surname} won't last as long as ${them?.surname ?? "the last one"} did.` },
        { tone: "funny", text: "I was only a round or two out. Nobody's perfect." },
        { tone: "deflect", text: "No predictions this week." },
      ],
    };
  return {
    first: 2,
    topic: "prediction-back",
    q: `Before your last fight you said ${quote(x.c.text)} ${them ? `${them.surname} had other ideas.` : "It went the other way."} Why should anyone believe your prediction this time?`,
    answers: [
      { tone: "respect", text: "Fair question. I got it wrong, and I learned from it." },
      { tone: "confident", text: "One fight. Look at the rest of my record." },
      { tone: "trash", text: "Ask me again after I put this one away." },
      { tone: "funny", text: "My mum has been banned from making predictions." },
      { tone: "deflect", text: "I'm not here to talk about the last one." },
    ],
  };
}

/** After the fight: a prediction that came true, asked about in the room. */
export function calledIt(w: World, f: Fighter, b: Bout): PressQ | null {
  const c = callsOf(w, f).find((x) => x.bout === b.id);
  if (!c || c.back || claimResult(b, f, c.claim) !== true || c.claim === "win") return null;
  c.back = true;
  return {
    first: 3,
    topic: "called-it",
    q: `At fight week you told us ${quote(c.text)} And that's how it went. How did you know?`,
    answers: [
      { tone: "confident", text: "I told you. I see these things before they happen." },
      { tone: "respect", text: "The camp did the work. I just said it out loud." },
      { tone: "trash", text: "Everyone laughed when I said it. Nobody's laughing now." },
      { tone: "funny", text: "I'm taking requests for lottery numbers." },
    ],
  };
}

// ---- The reporters' memory ----------------------------------------------------------------------

/** A line that still means something months later: a claim about the division, the belt or the fighter's own future. */
const LASTING = /\b(nobody|no one|anyone|best|belts?|champion|division|until|not done|be back|first of many|this weight|both weights|baddest|on top|comebacks)\b/i;
/** And one that doesn't: about that night, that opponent, or an answer to the press's own memory. */
const PASSING = /\b(he|him|his|she|her|hers|tonight|tomorrow|this one|fight night|this fight|on the night|judges|payday|that fight|in the gym|my night|me here)\b|^(Every word|I'd say it|Everyone laughed|Win this|Ask )/i;

/** Whether a reporter can come back to this answer: "Do you still stand by that?" has to make sense. */
export function quotable(text: string): boolean {
  return LASTING.test(text) && !PASSING.test(text);
}

/** Keep the answers worth remembering, by the reporter who asked: never an answer about an earlier answer. */
function keepMemos(w: World, s: MediaSession): void {
  const fc = w.career.fc[s.fighter];
  if (!fc) return;
  const b = w.bouts[s.bout];
  const memos = (fc.press ??= []);
  for (const q of s.questions) {
    const a = q.picked !== undefined ? q.answers[q.picked] : undefined;
    if (!a || a.claim || q.back || (a.tone !== "trash" && a.tone !== "confident") || !quotable(a.text)) continue;
    memos.push({ who: q.who, q: q.q, a: a.text, tone: a.tone, day: w.day, ev: b?.ev });
  }
  fc.press = memos.slice(-MAX_MEMO);
}

/** A reporter who wrote an answer down months ago asks about it again. */
function memoQuestion(w: World, f: Fighter): PressQ | null {
  const fc = w.career.fc[f.id];
  // Saves from before the rule keep lines that can't be asked about ("Every word. Write it down again."): passed over.
  const m = (fc?.press ?? []).filter((x) => !x.used && quotable(x.a) && w.day - x.day >= 60 && w.day - x.day <= 720).pop();
  if (!m) return null;
  m.used = true;
  const ev = m.ev ? w.events[m.ev] : undefined;
  const months = Math.max(2, Math.round((w.day - m.day) / 30.4));
  const ago = months >= 22 ? "Two years ago" : months >= 17 ? "A year and a half ago" : months >= 11 && months <= 13 ? "A year ago" : `${plural(months, "month")} ago`;
  // How the fights have gone since decides what there is to stand by.
  const since = f.bouts.map((id) => w.bouts[id]).filter((x) => x?.res && x.day >= m.day);
  const lost = since.filter((x) => x.res!.winner && x.res!.winner !== (x.a === f.id ? "a" : "b")).length;
  const long = months >= 11;
  return {
    first: 1.5,
    topic: "memo",
    who: m.who,
    q: `${ago}${ev ? `, at ${ev.name}` : ""}, you told me ${quote(m.a)} ${lost ? "It hasn't all gone that way since. Do you still believe it?" : "Do you still stand by that?"}`,
    answers: [
      { tone: "confident", text: lost ? "I do. One bad night doesn't change it." : "Every word. Write it down again." },
      { tone: "respect", text: long ? "I'd say it differently now. I've learned a lot since." : "I'd say it with less noise now. The work hasn't changed." },
      { tone: "trash", text: "I'd say it louder." },
      { tone: "funny", text: "You keep notes? I need a better PR team." },
      { tone: "deflect", text: "That was then. Ask me about this fight." },
    ],
  };
}

/** The questions the press brings back before a fight: a missed prediction, a reporter's memory. */
export function comebackQuestions(w: World, f: Fighter, opp: Fighter, b: Bout): PressQ[] {
  return [missQuestion(w, f, opp, b), memoQuestion(w, f)].filter((q): q is PressQ => !!q);
}

// ---- The opponent answers -----------------------------------------------------------------------

/** The line from the session the opponent would answer: the sharpest thing said about them. */
function lineToAnswer(s: MediaSession): string | null {
  const said = s.questions.map((q) => (q.picked !== undefined ? q.answers[q.picked] : null)).filter((a): a is NonNullable<typeof a> => !!a && !a.act);
  const a = said.find((x) => x.tone === "trash") ?? said.find((x) => x.claim && x.tone === "confident");
  return a ? a.text : null;
}

/** After the session: the opponent's camp answers in a day or two, when there's something to answer. */
function scheduleReply(w: World, s: MediaSession): void {
  if (s.kind === "postfight") return;
  const fc = w.career.fc[s.fighter];
  const opp = w.fighters[s.opp];
  if (!fc || !opp || opp.ctrl || w.career.fighters.includes(opp.id) || !lineToAnswer(s)) return;
  const b = w.bouts[s.bout];
  if (!b || b.status !== "booked" || b.day - w.day < 3) return;
  fc.replyDue = { session: s.id, day: w.day + (s.kind === "presser" ? 2 : 1) };
}

/** Each morning: the opponent's answers that are due. */
export function pressbookDaily(w: World): void {
  for (const id of w.career.fighters) {
    const fc = w.career.fc[id];
    const due = fc?.replyDue;
    if (!due || due.day > w.day) continue;
    fc.replyDue = undefined;
    const s = w.career.media?.find((x) => x.id === due.session);
    const f = w.fighters[id];
    const opp = s ? w.fighters[s.opp] : undefined;
    const b = s ? w.bouts[s.bout] : undefined;
    const line = s ? lineToAnswer(s) : null;
    if (!s || !f || !opp || !b || b.status !== "booked" || !line) continue;
    sendReply(w, s, f, opp, b, line);
  }
}

function sendReply(w: World, s: MediaSession, f: Fighter, opp: Fighter, b: Bout, line: string): Message {
  const rng = new Rng(`${w.seed}:${s.id}:reply`);
  const he = f.sex === "F" ? "she" : "he";
  const t = opp.pers.temperament;
  const retort =
    t < 9
      ? rng.pick([`Tell ${he === "she" ? "her" : "him"} to say it to my face on fight night.`, "I'll remember every word when the door closes.", `Keep talking. I'm going to enjoy shutting ${he === "she" ? "her" : "him"} up.`])
      : t > 13
        ? rng.pick(["Words are cheap. I'll answer in the cage.", `${he === "she" ? "She" : "He"} can say what ${he} wants. I've heard it all before.`, "I'm not here to talk. I'm here to win."])
        : rng.pick([`That's a big call for someone who's never been in there with me.`, `Funny. ${he === "she" ? "She" : "He"} didn't sound that sure at the face-off.`, `Save some of that for the post-fight interview. ${he === "she" ? "She'll" : "He'll"} need it.`]);
  const pr = prOf(w, f);
  const mgr = w.career.mode === "manager";
  return notify(w, {
    kind: "media",
    fighter: f.id,
    ref: b.id,
    from: `${fullName(opp)}'s camp`,
    subject: `${opp.surname} answers`,
    body: `${opp.first} ${opp.surname}, asked about what ${mgr ? f.surname : "you"} said (${quote(line)}): "${retort}" The clip is going round.`,
    facts: [{ k: "Fight", v: `${fmtDate(b.day, { year: false })}` }],
    needs: true,
    actions: [
      { id: "pb:fire", label: "Fire back", hint: "More heat, more eyes on the fight, and a little more wound up on the night." },
      { id: "pb:calm", label: "Let the fight do the talking", primary: true, hint: "Less heat. A calmer week." },
      ...(pr ? [{ id: "pb:pr", label: `Let ${pr.name} answer`, hint: "The publicist's statement: the clip turned into attention, without the edge." }] : []),
    ],
    data: { session: s.id, opp: opp.id },
  });
}

/** The answer to the opponent's answer. */
export function answerPressbook(w: World, m: Message, action: string): string {
  const s = m.data?.session ? w.career.media?.find((x) => x.id === m.data!.session) : undefined;
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const opp = m.data?.opp ? w.fighters[String(m.data.opp)] : undefined;
  const b = m.ref ? w.bouts[m.ref] : undefined;
  if (!f || !opp || !b || b.status !== "booked") return "The fight is off; nobody's listening now.";
  const side = b.a === f.id ? "a" : "b";
  const opt = action.slice(3);
  const ev = w.events[b.ev];
  if (opt === "fire") {
    const heat = addHeat(w, f, opp, 8, `Words in fight week${ev ? `, ${ev.name}` : ""}`);
    const gain = addPop(f, 0.4 * stageMul(f));
    b.mprep = { ...(b.mprep ?? {}), [side]: clamp((b.mprep?.[side] ?? 0) - 0.004, -0.06, 0.06) };
    touch(w);
    return `The reply goes out, and so does the clip of it. Heat with ${opp.surname}: ${heat}. Popularity +${gain.toFixed(1)}.`;
  }
  if (opt === "pr") {
    const pr = prOf(w, f);
    const heat = addHeat(w, f, opp, 3, `A statement in fight week${ev ? `, ${ev.name}` : ""}`);
    const gain = addPop(f, prPop(w, f, 0.35 * stageMul(f)));
    touch(w);
    return `${pr?.name ?? "The publicist"} puts out a short statement: sharp, a little funny, nothing that can be thrown back. Popularity +${gain.toFixed(1)}; heat ${heat}.`;
  }
  b.mprep = { ...(b.mprep ?? {}), [side]: clamp((b.mprep?.[side] ?? 0) + 0.004, -0.06, 0.06) };
  addHeat(w, f, opp, -2);
  touch(w);
  void s;
  return "No reply. The week stays about the work.";
}

// ---- Walking out --------------------------------------------------------------------------------

/**
 * Walk out of the room: the rest of the questions go unanswered. A fighter who lives on
 * controversy gains from the clip; most lose a little. A fine before a fight; more heat.
 */
export function walkOutEffects(w: World, s: MediaSession): string {
  const f = w.fighters[s.fighter];
  const opp = w.fighters[s.opp];
  const b = w.bouts[s.bout];
  if (!f || !opp || !b) return "";
  s.walked = true;
  const parts: string[] = [];
  const loud = f.pers.controversy >= 12;
  const pop = loud ? 0.4 * stageMul(f) : -prSoften(w, f, 0.6 * stageMul(f));
  s.pop += pop;
  s.heat += 6;
  if (s.kind !== "postfight") {
    const fine = Math.round(prSoften(w, f, (s.kind === "presser" ? 1 : 0.5) * fineOf(b)) / 50) * 50;
    if (fine > 0) {
      s.fine += fine;
      if (w.career.mode === "fighter") ledger(w, { amount: -fine, what: "Fined for walking out of the press", cat: "fine", fighter: f.id });
      parts.push(`The promotion fines ${money(fine)}.`);
    }
  }
  const tier = PROMOTIONS[b.promo].tier;
  if (tier === "major" || tier === "league") addNews(w, { kind: "booking", promo: b.promo, ev: b.ev, fighters: [f.id, opp.id], text: `${fullName(f)} walks out of the ${s.kind === "postfight" ? "post-fight press conference" : s.kind === "presser" ? "press conference" : "media day"}.` });
  const pr = prOf(w, f);
  if (pr && !loud) parts.push(`${pr.name} is on the phone before the door shuts.`);
  return [loud ? "The clip is everywhere within the hour. The fans eat it up." : "The room watches the door close. The clip won't help.", ...parts].join(" ");
}

/** The promotion's fine for the press (media.ts tierFine's table). */
function fineOf(b: Bout): number {
  const t = PROMOTIONS[b.promo].tier;
  return t === "major" ? 10000 : t === "league" ? 5000 : t === "regional" ? 2000 : 500;
}

// ---- After a session ----------------------------------------------------------------------------

/** What a finished session leaves behind: a prediction kept, answers remembered, the opponent's reply on its way. */
export function afterSession(w: World, s: MediaSession): void {
  keepClaim(w, s);
  keepMemos(w, s);
  scheduleReply(w, s);
}
