// The press room talks back. An answer can bring a second question from whoever asked it, or the
// other corner to the microphone; a press conference ends with the two of you nose to nose; the room
// has a mood of its own; and the next morning there are headlines, made of what was said.
//
// career/media.ts asks here after every answer. What comes back is answered in the same five tones
// and counts half as much, so a talkative room moves a little more, never twice as much. The dice
// are this file's own: a session's answers move nothing else in the world. A real opponent is told
// about here, not quoted.

import type { AnswerTone, Bout, Fighter, MediaQuestion, MediaSession, World } from "../model/types";
import { Rng } from "../core/rng";
import { clamp, tidyText } from "../core/util";
import { heatOf } from "../career/rivals";
import { MOOD_START, peekState } from "./state";
import { keep, personOf, reporterOf } from "./people";

type Answer = MediaQuestion["answers"][number];
const say = (tone: AnswerTone, text: string): Answer => ({ tone, text });
/** Something done, not said: it isn't quoted afterwards. */
const act = (tone: AnswerTone, text: string): Answer => ({ tone, text, act: true });

const he = (f: Fighter) => (f.sex === "F" ? { he: "she", him: "her", his: "her", He: "She" } : { he: "he", him: "him", his: "his", He: "He" });

// ---------- the second question ----------

interface Press { q: string[]; a: Answer[] }

/** Before a fight: what a reporter says to an answer like that. */
function before(tone: AnswerTone, a: Answer, opp: Fighter, b: Bout, heat: number, lostLast: boolean): Press {
  const p = he(opp);
  const o = opp.surname;
  if (tone === "deflect")
    return {
      q: ["With respect, that isn't an answer. Is there something you'd rather we didn't write?", "People do that when something's wrong. Is something wrong?", `I'll ask it another way, then. What's the one thing about ${o} you'd rather not talk about?`, "Is that you talking, or somebody who told you what to say?"],
      a: [say("respect", "You're right, it wasn't one. The honest version is that I'm nervous, and I like it."), say("confident", "There's nothing to write. That's what a good camp sounds like."), say("funny", "If I told you, you'd have to write it down, and you've only just found your pen."), say("deflect", "Next question.")],
    };
  if (tone === "trash")
    return {
      q: ["That goes on the back page tomorrow. Do you want a moment to take it back?", `${o} will have heard that within the hour. Is that what you want?`, "Is that the fight talking, or do you mean it?"],
      a: [say("trash", "Print it. Use the big letters."), say("confident", "I mean it. I also mean to prove it, which is the part people skip."), say("respect", "Take the edge off it for me. I respect anybody who signs the contract."), say("funny", "Only if you spell my name right.")],
    };
  if (tone === "confident" && a.claim && a.claim !== "win")
    return {
      q: ["And if it goes to the judges?", "You've put it in writing now. What if the bell goes and it hasn't happened?"],
      a: [say("respect", "Then I'll have had a hard night, and I'll still take it."), say("confident", `It won't. But I've got all ${b.rounds === 5 ? "five" : "three"} rounds in me if it does.`), say("funny", "Then I'll want a word with whoever told me to say that."), say("deflect", "Ask me then.")],
    };
  if (tone === "confident")
    return {
      q: [lostLast ? "You sounded sure before the last one, too. What's different?" : "You sound very sure. What would have to go wrong?", `Others have sat in that chair and said the same about ${o}. What do you know that they didn't?`],
      a: lostLast
        ? [say("respect", "I am. I lost, I watched it back, and I didn't enjoy it. That's what's different."), say("confident", "Me. That was the last time that fighter turned up."), say("funny", "I've changed my socks."), say("deflect", "You'll see it on the night.")]
        : [say("respect", "Nothing. I've just worked longer on the answer."), say("confident", `They prepared for ${o}. I've prepared for what ${o} does when that stops working.`), say("trash", `That ${p.he}'s never been in there with somebody who enjoys it.`), say("funny", "Mostly where the exits are."), say("deflect", "You'll see it on the night.")],
    };
  if (tone === "funny")
    return {
      q: [`Joking aside: are you taking ${o} seriously?`, "You're in a very good mood. Is that nerves?", `Can ${o} make a room laugh like that?`],
      a: [say("respect", `I've watched every round ${p.he}'s ever fought. I laugh so I can sleep.`), say("confident", "I'm in a good mood because I've already seen how it ends."), say("trash", `I'm taking ${p.him} more seriously than anybody ever has. That's the sad part.`), say("funny", "Very seriously. I even ironed this.")],
    };
  if (heat >= 40)
    return {
      q: ["With what's between you two, does anybody in this room believe that?", "That's not what you've been saying about each other. Which one do we print?"],
      a: [say("respect", `Both. ${p.He}'s earned it, and I still want to win.`), say("confident", "Believe what you like. Respect and a right hand go fine together."), say("trash", "No. I was being polite. Do you want the other version?"), say("funny", "My coach believes it. It was on a card.")],
    };
  return {
    q: [`That's generous. What's the one thing ${p.he} does better than you?`, "You're very calm about it. Is that real?"],
    a: [say("respect", `${p.He} never panics. I had to learn that one.`), say("confident", "Nothing I haven't got an answer for."), say("funny", "Parking, probably."), say("deflect", "I'll tell you the day after.")],
  };
}

/** After it: the winner is asked one thing, the loser another. */
function after(tone: AnswerTone, opp: Fighter, won: boolean, real: boolean): Press | null {
  const p = he(opp);
  if (won) {
    if (tone === "trash") return { q: ["You've already won. Is there any need for that?", "Would you say it if the two of you were alone?"], a: [say("respect", `No. You're right. ${p.He} was tough, and I'll say the same tomorrow.`), say("trash", "People remember the last word. I like having it."), say("funny", "I've got adrenaline and a microphone. What did you expect?")] };
    if (tone === "deflect") return { q: ["You don't look like somebody who's just won. What is it?"], a: [say("respect", "I'm thinking about one exchange. I got away with something, and I know it."), say("confident", "I'm already on the next one. It's a bad habit."), say("funny", "My hand hurts and somebody's got my phone."), say("deflect", "It's nothing. Next.")] };
    if (tone === "confident") return { q: ["Who says you're ready for what comes next?", "It gets harder from here. Do you know that?"], a: [say("respect", "My coach, and only this morning, and only once."), say("confident", "Nobody. That's how I know."), say("funny", real ? "The barber. Never wrong yet." : "My mother. She's never wrong, and she's never watched a fight."), say("deflect", "Ask me on Monday.")] };
    return null;
  }
  if (tone === "deflect") return { q: ["Take your time. Do you want to stop there?"], a: [say("respect", "No. Ask me. I should be able to sit here after these, too."), say("confident", "When I've said that I'm coming back. I'm coming back."), say("deflect", "Yes. Thank you.")] };
  if (tone === "trash") return { q: ["Is that the disappointment talking?"], a: [say("respect", `Probably. ${p.He} won. Write that instead.`), say("trash", "It's me talking. Disappointment's quieter."), say("funny", "It's the ice pack talking. I'm only holding it.")] };
  if (tone === "confident") return { q: ["You've just lost. What makes you so sure?"], a: [say("respect", "I'm not sure. I'm stubborn. It looks the same from where you're sitting."), say("confident", "I know what I did wrong, and I can start on it on Monday."), say("deflect", "Ask me in three months.")] };
  return null;
}

/** The other corner at the microphone, at a press conference. A real one is told about. */
function cutIn(opp: Fighter, rng: Rng): { q: string; a: Answer[] } {
  const p = he(opp);
  const t = opp.pers.temperament;
  const q = opp.real
    ? rng.pick([`${opp.surname} leans into the microphone before the next hand goes up, and answers. The room makes the noise a room makes.`, `${opp.surname} doesn't wait to be asked. It's short, it isn't friendly, and every phone in the room is up.`, `${opp.surname} answers before anybody can stop it, and then sits back and waits for you.`])
    : `"${t < 9 ? rng.pick(["Say that again. Say it looking at me.", "You're brave with a table between us."]) : t > 13 ? rng.pick(["That's a lot of words for one microphone.", "I'll let you have this one. It's the only one you're getting."]) : rng.pick(["Did somebody write that down for you?", "Keep going. I'm collecting them."])}"`;
  return {
    q,
    a: [say("trash", "I'll say it slower, then. You're going to need the extra time."), say("confident", "You heard me. So did everybody with a ticket."), say("respect", "All right. I'll save the rest for the cage, and so should you."), say("funny", `Somebody get ${p.him} a chair. It's going to be a long evening.`), act("deflect", "Say nothing, and don't look away.")],
  };
}

const LIKELY: Record<AnswerTone, number> = { trash: 0.75, deflect: 0.6, confident: 0.38, funny: 0.36, respect: 0.2 };

/** What an answer brings back: a question to be asked next, or nothing, and the room moves on. */
export function pressOn(w: World, s: MediaSession, qi: number): MediaQuestion | null {
  const q = s.questions[qi];
  const a = q?.picked !== undefined ? q.answers[q.picked] : undefined;
  const f = w.fighters[s.fighter];
  const opp = w.fighters[s.opp];
  const b = w.bouts[s.bout];
  if (!a || q.follow || !f || !opp || !b || b.farewell === f.id) return null;
  const had = s.questions.filter((x) => x.follow && x.follow !== "face").length;
  if (had >= (s.kind === "presser" ? 2 : 1)) return null;
  const rng = new Rng(`${w.seed}:${s.id}:${qi}:on`);
  const heat = heatOf(w, f.id, opp.id);
  // Every session has one: the last question asked is the last chance for it.
  const left = s.questions.slice(qi + 1).filter((x) => x.follow !== "face").length;
  const p = !had && left <= 1 ? 1 : a.tone === "respect" && heat >= 40 ? 0.7 : LIKELY[a.tone];
  if (!rng.chance(p)) return null;
  if (a.tone === "trash" && s.kind === "presser") {
    const x = cutIn(opp, rng);
    return { who: opp.surname, outlet: "", q: x.q, answers: x.a, follow: "opp", back: true };
  }
  const side = b.a === f.id ? "a" : "b";
  const last = f.bouts.map((id) => w.bouts[id]).filter((x) => x?.res && x.id !== b.id && x.day <= w.day).sort((x, y) => y.day - x.day)[0];
  const lostLast = !!last?.res && last.res.winner !== null && last.res.winner !== (last.a === f.id ? "a" : "b");
  const x = s.kind === "postfight" ? after(a.tone, opp, b.res?.winner === side, !!f.real) : before(a.tone, a, opp, b, heat, lostLast);
  return x ? { who: q.who, outlet: q.outlet, q: rng.pick(x.q), answers: x.a, follow: "again", back: true } : null;
}

// ---------- nose to nose ----------

/** The photograph at the end of a press conference: the last thing asked of you, and nobody asks it in words. */
export function faceQuestion(w: World, s: { id: string }, opp: Fighter): MediaQuestion {
  const rng = new Rng(`${w.seed}:${s.id}:face`);
  return {
    who: "The photograph",
    outlet: "",
    q: rng.pick(["The promotion wants its picture. The two of you, nose to nose, and somebody with a headset counting down from three.", `They clear the chairs. You and ${opp.surname}, one step apart, and forty cameras that go quiet at the same time.`, "One more thing before the lights go off: the two of you, face to face, for the poster."]),
    answers: [act("confident", "Hold the stare. Say nothing."), act("respect", "Offer a hand."), act("trash", "Lean in until somebody has to step between you."), act("funny", "Wink at the cameras and walk off first.")],
    follow: "face",
    back: true,
  };
}

function faceReply(w: World, s: MediaSession, a: Answer, opp: Fighter): string {
  const f = w.fighters[s.fighter];
  if (a.tone === "respect") return heatOf(w, f.id, opp.id) + s.heat < 45 || opp.pers.temperament >= 14 ? `${opp.surname} takes it. The photographers sound almost disappointed.` : `${opp.surname} looks at the hand until it goes away.`;
  if (a.tone === "trash") return "Two people in suits earn their money.";
  if (a.tone === "funny") return `The picture everybody uses is of ${opp.surname}, looking at your back.`;
  return "Neither of you blinks. It goes on four seconds longer than anybody wanted.";
}

/** What the room does after an answer to one of these; undefined for an ordinary question. */
export function followReply(w: World, s: MediaSession, q: MediaQuestion, a: Answer): string | undefined {
  const opp = w.fighters[s.opp];
  if (!q.follow || !opp) return undefined;
  if (q.follow === "face") return faceReply(w, s, a, opp);
  if (q.follow === "opp") return a.act ? `It goes quiet. ${opp.surname} looks away first.` : a.tone === "respect" ? "It comes down a notch. You can hear it." : a.tone === "funny" ? "That one gets the bigger laugh." : "The moderator is asking for the next question, twice.";
  return a.tone === "deflect" ? "The next hand goes up." : a.tone === "funny" ? "A laugh, and a line crossed out in a notebook." : a.tone === "trash" ? "That's the one they'll use." : "A nod. The pens are moving.";
}

// ---------- the reporter you know ----------

/** The reporter who has followed this career from the start is in the room and gets the first ordinary question. */
export function yourReporter(w: World, f: Fighter, s: MediaSession, outletOf: (who: string) => string): void {
  const who = reporterOf(w, f);
  if (s.questions.some((q) => q.who === who)) return;
  const q = s.questions.find((x) => !x.back);
  if (!q) return;
  q.who = who;
  q.outlet = outletOf(who);
}

/** How you treated them in front of everybody stays with them. */
export function reporterFelt(w: World, f: Fighter, s: MediaSession): void {
  const who = reporterOf(w, f);
  const tones = s.questions.filter((q) => q.who === who && q.picked !== undefined).map((q) => q.answers[q.picked!].tone);
  const d = clamp(tones.reduce((n, t) => n + (t === "deflect" ? -2 : t === "trash" ? 0 : 1), 0), -4, 2) - (s.walked ? 4 : 0);
  if (!d) return;
  const p = personOf(w, f, "reporter");
  if (!p) return;
  const st = keep(w, f, p);
  st.mood = clamp((st.mood ?? peekState(w, f, "reporter")?.mood ?? MOOD_START.reporter) + d, 0, 100);
}

// ---------- the room ----------

/** How the room is with you: 0-100, 50 when you sit down. The same thing over and over loses it. */
export function roomAfter(s: MediaSession, tone: AnswerTone): number {
  const said = s.questions.filter((q) => q.picked !== undefined).map((q) => q.answers[q.picked!].tone);
  const times = said.filter((t) => t === tone).length;
  const d = tone === "deflect" ? -9 : tone === "funny" ? (times <= 1 ? 11 : times === 2 ? 5 : -5) : tone === "trash" ? (times <= 1 ? 8 : times === 2 ? 4 : -4) : tone === "confident" ? (times <= 2 ? 5 : -2) : times <= 2 ? 4 : -2;
  return clamp((s.room ?? 50) + d, 0, 100);
}
export const roomWord = (v: number): string => (v >= 74 ? "In your hand" : v >= 58 ? "With you" : v >= 42 ? "Listening" : v >= 26 ? "Restless" : "Lost");

/** What the mood is worth at the end, in popularity before the size of the stage: up to a third of a point either way. */
export const roomWorth = (s: MediaSession): number => (s.room === undefined ? 0 : (clamp(s.room - 50, -40, 40) / 40) * 0.35);

// ---------- the next morning ----------

const short = (t: string): string => {
  if (t.length <= 96) return t;
  const at = t.slice(0, 96).search(/[.!?][^.!?]*$/);
  return at > 24 ? t.slice(0, at + 1) : t;
};

/** The headlines a session makes, by outlets of the game's own: what you said, how it went, how it ended. */
export function headlines(w: World, s: MediaSession, outlets: string[]): { outlet: string; text: string }[] {
  const f = w.fighters[s.fighter];
  const opp = w.fighters[s.opp];
  if (!f || !opp) return [];
  const rng = new Rng(`${w.seed}:${s.id}:heads`);
  const papers = rng.shuffle(outlets.slice());
  const said = s.questions.filter((q) => q.picked !== undefined).map((q) => ({ q, a: q.answers[q.picked!] })).filter(({ a }) => !a.act && a.tone !== "deflect");
  const rank: Record<AnswerTone, number> = { trash: 4, funny: 3, confident: 2, respect: 1, deflect: 0 };
  const best = said.slice().sort((x, y) => rank[y.a.tone] - rank[x.a.tone] || (y.a.claim ? 1 : 0) - (x.a.claim ? 1 : 0))[0];
  const out: string[] = [];
  if (best) out.push(`${f.surname}: "${short(best.a.text)}"`);
  const n = f.surname;
  const o = opp.surname;
  const face = s.questions.find((q) => q.follow === "face" && q.picked !== undefined);
  const ft = face?.answers[face.picked!].tone;
  const room = s.room ?? 50;
  if (s.walked) out.push(rng.pick([`An empty chair, and a microphone still on: ${n} walks out`, `${n} leaves. The questions stay`]));
  else if (s.scuffle) out.push(rng.pick([`${n} and ${o} have to be pulled apart`, `It took five people: ${n} and ${o} can't wait for the cage`]));
  else if (ft === "respect") out.push(face?.reply?.includes("takes it") ? `${n} and ${o} shake hands. Remember it` : `${n} offered a hand. ${o} didn't want it`);
  else if (ft === "funny") out.push(`A wink, and ${o} left looking at the back of ${n}`);
  else if (ft === "confident") out.push(`Four seconds too long: ${n} and ${o}, nose to nose`);
  if (room >= 74) out.push(rng.pick([`${n} has the whole room laughing along`, `${n} could have stayed all day. So could we`]));
  else if (room <= 26) out.push(rng.pick([`${n} gives nothing away, and the room notices`, `What ${n} wouldn't say`]));
  else if (out.length < 3 && s.kind === "postfight") out.push(`${n} on what comes next`);
  return out.slice(0, 3).map((t, i) => ({ outlet: papers[i % papers.length], text: tidyText(t) }));
}
