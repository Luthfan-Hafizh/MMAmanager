// In front of the press: the press conference five or six weeks out for the
// big fights, media day in fight week, and the press conference after the
// fight. The questions come from the fight and the fighters (the records, the
// run, the cut, the stakes, the bad blood, what the opponent has been saying,
// and for a rematch how the last one ended: a knockout, a submission, the
// cards, a disqualification, a no contest);
// every answer moves the popularity, the heat and how the fighter arrives on
// the night, and the opponent answers back in character. Too much trash talk
// at a press conference can turn into a shoving match and a fine.

import type { Rng } from "../core/rng";
import { capital, lowerStart, clamp, countWord, money, nth, noticeText, plural, withA, tidyText } from "../core/util";
import { ageAt, fmtDate } from "../core/time";
import { altitudeOf, metres, townOf } from "../data/altitude";
import { countryOf, landOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, the, The } from "../data/promotions";
import { FIGHT_STYLES } from "../data/fightstyles";
import { lowDetail, methodPhrase, roundWords } from "../engine/sim";
import { groundScore, groupScore } from "../model/attributes";
import type { AnswerTone, Bout, Fighter, MediaKind, MediaQuestion, MediaSession, Message, World } from "../model/types";
import type { DivisionId } from "../data/divisions";
import { addNews, beltsOf, fullName, isChampion, isInterim, nextId, rankOf, recordText, stageFights, touch, withRng } from "../world/core";
import { isBeltFight } from "../world/belts";
import { billNo } from "../world/stories";
import { recordStanding } from "../world/legacy";
import { fightStyle } from "../world/fightstyle";
import { notify } from "./inbox";
import { ledger } from "./money";
import { addHeat, addMoment, addPop, fightHype, heatOf, hypeLabel, seriesOf, stageMul } from "./rivals";
import { calloutTargets } from "./fightweek";
import { bmfEligible, callOut } from "./social";
import { callSuperfight, canCallSuperfight, superfightTarget } from "./superfight";
import { boutLimit } from "./shortnotice";
import { afterSession, calledIt, comebackQuestions, prPop, prSoften, walkOutEffects } from "./pressbook";
import { faceQuestion, followReply, headlines, pressOn, reporterFelt, roomAfter, roomWorth, yourReporter } from "../story/press";

export const TONE_NAME: Record<AnswerTone, string> = { respect: "Respectful", confident: "Confident", trash: "Trash talk", funny: "Funny", deflect: "Deflect" };

const OUTLETS = ["Cageside Daily", "The Fight Ledger", "Octagon Weekly", "Ground Game Radio", "The Fight Desk", "Corner Talk", "MMA Wire", "The Undercard"];
export const REPORTERS = ["Mike Ortega", "Sarah Lindqvist", "Tom Okafor", "Ben Carrow", "Lena Park", "Jon Ferris", "Alex Moreau", "Rui Santos", "Kate Moloney", "Darren Hale", "Nadia Petrova", "Chris Walden"];

export function tierFine(b: Pick<Bout, "promo">): number {
  const tier = PROMOTIONS[b.promo].tier;
  return tier === "major" ? 10000 : tier === "league" ? 5000 : tier === "regional" ? 2000 : 500;
}

/** The fights that get a press conference weeks out: the big nights. */
export function bigFight(w: World, b: Bout): boolean {
  const tier = PROMOTIONS[b.promo].tier;
  const ev = w.events[b.ev];
  const belt = b.kind === "title" || b.kind === "interim" || b.kind === "vacant" || b.kind === "bmf";
  if (tier === "major") return belt || (ev?.kind === "numbered" && b.order === 0);
  if (tier === "league") return belt || (b.order === 0 && ev?.series !== "friday" && ev?.series !== "inner");
  if (tier === "regional") return b.kind === "title" || b.kind === "vacant";
  return false;
}

function pick<T>(rng: Rng, list: T[]): T {
  return list[Math.floor(rng.next() * list.length)];
}

/** Fill in the opponent's pronouns: {he} {him} {his} {He} {His}. */
function pro(text: string, f: Fighter): string {
  const she = f.sex === "F";
  return text.replace(/\{he\}/g, she ? "she" : "he").replace(/\{He\}/g, she ? "She" : "He").replace(/\{him\}/g, she ? "her" : "him").replace(/\{his\}/g, she ? "her" : "his").replace(/\{His\}/g, she ? "Her" : "His");
}

/**
 * A question and its answers. `first` puts it ahead of the rest (a farewell 3, a rematch 2, the
 * opponent's words or how the last fight ended 1; small talk -1, asked only when there's room).
 * Of the questions on one `topic` (the run, the rankings, the danger, the weight, age, camp), one is asked.
 */
type Q = { q: string; answers: { tone: AnswerTone; text: string; callout?: string; claim?: string }[]; first?: number; topic?: string; who?: string } | null;

function sideOf(b: Bout, f: Fighter): "a" | "b" {
  return b.a === f.id ? "a" : "b";
}

/** What the opponent will say this time, from the personality and the heat. */
function oppTone(w: World, rng: Rng, opp: Fighter, f: Fighter): AnswerTone {
  const heat = heatOf(w, f.id, opp.id);
  const c = opp.pers.controversy + heat / 12;
  if (rng.chance(clamp((c - 8) / 14, 0.04, 0.8))) return "trash";
  if (rng.chance(0.45)) return "confident";
  return "respect";
}

/** What the opponent says, in character; `met` is how their last fight with the fighter went for them. */
function oppLinesFor(rng: Rng, opp: Fighter, f: Fighter, tone: AnswerTone, kind: MediaKind, met?: boolean | null): string[] {
  const n = f.surname;
  if (kind === "postfight") return [];
  if (tone === "trash")
    return [
      met === true
        ? pick(rng, [`I beat ${n} once. The second time will be easier.`, `${n} knows exactly what happens. ${f.sex === "F" ? "She" : "He"}'s been there.`])
        : met === false
          ? pick(rng, [`${n} got lucky last time. Luck doesn't last.`, `I gave ${n} that win. I'm taking it back.`])
          : pick(rng, [`${n} is a paper tiger. I'm going to expose that.`, `I've seen ${n}'s best and I'm not impressed.`, `${n} doesn't belong in there with me, and everybody knows it.`, `I'm going to embarrass ${n} in front of the whole world.`, `${n} is a nice fighter. Nice doesn't win fights.`, `${n} talks to the cameras like ${f.sex === "F" ? "she" : "he"}'s already won. Let's see the same face on Saturday.`]),
      pick(rng, [`Round one. Maybe round two if I feel generous.`, `Enjoy the money, ${n}. It's the last good payday.`, `Look at ${f.sex === "F" ? "her" : "him"}. ${f.sex === "F" ? "She" : "He"}'s already scared.`, `Book ${n} a seat for the next card. In the crowd.`, `I'll be home in time for dinner.`]),
    ];
  if (met === true) return [tone === "confident" ? `I've beaten ${n} before. Nothing has changed.` : `${n} will have improved since our first fight. I'm ready for a better version.`];
  if (met === false) return [tone === "confident" ? `I learned a lot from losing to ${n}. This time is different.` : `${n} beat me fair. I've worked hard for this chance.`];
  if (tone === "confident") return [pick(rng, [`I respect ${n}, but this is my time.`, `I've been here before. ${n} hasn't.`, `It won't go the distance.`, `This is the night people find out who I am.`, `I've seen everything ${n} does. None of it surprises me.`])];
  return [pick(rng, [`${n} is a great fighter and I've prepared for a hard fight.`, `Nothing but respect. May the best one win.`, `${n} has earned everything ${f.sex === "F" ? "she" : "he"} has. On fight night I try to take it.`, `Two people who work hard. It'll be a great fight for the fans.`])];
}

/** Fight week before the farewell: why now, the career, and whether it really is the last. */
function farewellQuestions(w: World, f: Fighter, opp: Fighter): Q[] {
  const promo = f.promo;
  const s = promo ? PROMOTIONS[promo].short : "";
  const n = promo ? stageFights(w, f, promo) : 0;
  const champ = isChampion(w, f);
  const belts = f.reigns > 0 ? `, ${f.reigns === 1 ? "a title reign" : `${f.reigns} title reigns`}` : "";
  // A place in the all-time book, if there is one to mention.
  const top = recordStanding(w, f)[0];
  const book = top?.startsWith("Holds ") || top?.startsWith("Shares ") ? top.replace(/^(Holds|Shares) /, "").replace(/ \(\d+\)$/, "") : top?.split(", ")[0];
  const age = Math.floor(ageAt(f.birth, w.day));
  return [
    {
      first: 3,
      q: `This is billed as your last fight${champ ? ", and you're walking away as the champion" : ""}. Why now, at ${age}?`,
      answers: [
        { tone: "respect", text: champ ? "I want to hand the belt on in the cage, not have it taken from me in a year." : "My body told me before anyone else did. I'd rather leave on my own terms than be told." },
        { tone: "confident", text: "Because I want to go out on top, and I will." },
        { tone: "funny", text: "My family asked me to. They negotiate harder than any matchmaker." },
        { tone: "deflect", text: "I'll talk about all of that after Saturday. There's still a fight to win." },
      ],
    },
    {
      first: 2,
      q: `${recordText(f)}${n ? `, ${plural(n, "fight")} on ${s} cards` : ""}${belts}${book ? `, ${book}` : ""}. How do you want to be remembered?`,
      answers: [
        { tone: "respect", text: "As someone who showed up, fought anyone they put in front of me and never ducked a name." },
        { tone: "confident", text: f.reigns > 0 ? "As one of the best to ever do it. The record says it for me." : "As someone nobody wanted to fight. Ask around." },
        { tone: "funny", text: "As the one with the best walkout music." },
        { tone: "deflect", text: "That's for you lot to write, not me." },
      ],
    },
    {
      q: "Fighters always come back. Is this really the last one?",
      answers: [
        { tone: "respect", text: "It's the last one. I've made my peace with it." },
        { tone: "confident", text: "One more, then it's done. I don't do comebacks." },
        { tone: "funny", text: "Ask me again in a year, when I'm bored." },
        { tone: "deflect", text: "Saturday first. Everything else after." },
      ],
    },
    {
      q: `Why ${opp.surname} for the send-off?`,
      answers: [
        { tone: "respect", text: "{He}'s earned it. I wanted my last fight to mean something, against someone who'll test me." },
        { tone: "confident", text: "I wanted a real fight to finish on, not a farewell tour. {He} is that." },
        { tone: "trash", text: "I wanted to go out with a win, and {he} looked like one." },
        { tone: "deflect", text: "The promotion asked, I said yes. That's all there is to it." },
      ],
    },
  ];
}

/** After the farewell: the last words of the career. No callouts and no rematch: the gloves stay in the cage. */
function farewellPost(w: World, f: Fighter, b: Bout, opp: Fighter): Q[] {
  const res = b.res;
  if (!res) return [];
  const won = res.winner === sideOf(b, f);
  const lost = res.winner !== null && !won;
  const how = res.method === "DEC" ? "on the cards" : `by ${methodPhrase(res.method, res.detail)} in ${roundWords(res)}`;
  const out: Q[] = [];
  if (won)
    out.push({
      q: `You go out a winner, ${how}. What was going through your mind when you put the gloves down?`,
      answers: [
        { tone: "respect", text: "Gratitude. For my team, my family, and everyone who ever stood across from me, {him} too." },
        { tone: "confident", text: "That I did it my way, from the first fight to the last." },
        { tone: "funny", text: "Mostly that I never have to cut weight again." },
        { tone: "deflect", text: "I'll need a few days before I can put that into words." },
      ],
    });
  else
    out.push({
      q: lost ? `Not the ending you wanted: ${opp.surname} won ${how}. How does it feel to walk away on a loss?` : "The last fight ends without a winner. How does it feel to finish like that?",
      answers: [
        { tone: "respect", text: lost ? `It stings tonight. ${opp.surname} earned it, and I'm proud of the whole road.` : "A fight that close was a good way to say goodbye. I wouldn't change it." },
        { tone: "confident", text: "One night doesn't change what I did in this sport." },
        { tone: "funny", text: "At least I don't have to watch the replay with my coach on Monday." },
        { tone: "deflect", text: "It hurts tonight. It won't in a year." },
      ],
    });
  out.push({
    q: "Who do you want to thank?",
    answers: [
      { tone: "respect", text: "My coaches, my training partners, and every fan who ever bought a ticket." },
      { tone: "confident", text: "My family first. They took every hit with me, and never once got paid for it." },
      { tone: "funny", text: "My cutman. Years of holding my face together." },
      { tone: "deflect", text: "Everyone who was there. They know who they are." },
    ],
  });
  if (lost)
    out.push({
      q: `Any advice for ${opp.surname}, on the way out?`,
      answers: [
        { tone: "respect", text: "Enjoy every one of these nights. It goes faster than you think." },
        { tone: "confident", text: "Keep showing up and stay hungry. {He} has what it takes." },
        { tone: "funny", text: "Save your money." },
        { tone: "deflect", text: "{He} doesn't need advice from me tonight." },
      ],
    });
  out.push({
    q: "What's next for you?",
    answers: [
      { tone: "respect", text: "Giving back: coaching the ones coming up behind me." },
      { tone: "confident", text: "Building something outside the cage as good as what I built inside it." },
      { tone: "funny", text: "Sleep. A lot of sleep." },
      { tone: "deflect", text: "Time with my family. The rest can wait." },
    ],
  });
  return out;
}

/** A stoppage that wasn't a beating: an injury, or the doctor's call. */
function hurtEnd(detail: string): boolean {
  return /injur|doctor/i.test(detail);
}

/** A choke: what the neck went through. */
function choke(detail: string): boolean {
  return /choke|guillotine|triangle|darce|anaconda|ezekiel|von flue|peruvian|crucifix/i.test(detail);
}

/** "the doctor's call" or "a knee injury": how a hurt stoppage reads in a question. */
function hurtWords(detail: string): string {
  return /doctor/i.test(detail) ? "the doctor's call" : withA(lowDetail(detail));
}

/** "an armbar", "a rear-naked choke". */
/** The blow that ended it: "punches", "a head kick", "elbows and punches", "a knee to the body". */
function blowWords(detail: string): string {
  const d = lowDetail(detail);
  return /s$/.test(d.split(" and ")[0]) ? d : withA(d);
}

/** The foul behind a disqualification: "an eye poke", "repeated fouls", "strikes to the back of the head". */
function foulWords(detail: string): string {
  const d = lowDetail(detail);
  if (!d) return "a foul";
  return /^(repeated|strikes|grabbing|holding)/.test(d) ? d : withA(d);
}

/** The last finished fight before a day: the bout, the opponent, and how it ended for the fighter. */
function lastBefore(w: World, f: Fighter, day: number): { b: Bout; opp?: Fighter; won: boolean | null } | null {
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const p = w.bouts[f.bouts[k]];
    if (!p || p.status !== "done" || !p.res || p.day >= day) continue;
    return { b: p, opp: w.fighters[p.a === f.id ? p.b : p.a], won: p.res.winner === null ? null : p.res.winner === (p.a === f.id ? "a" : "b") };
  }
  return null;
}

/**
 * They've met before. With a series behind them, a question about the series; and always one about
 * how the last fight ended, from the fighter's side: a knockout, an injury, a submission, the cards
 * (close or clear), a disqualification, a no contest, a draw.
 */
function rematchQuestions(w: World, f: Fighter, opp: Fighter, b: Bout): Q[] {
  const s = seriesOf(w, f.id, opp.id, b.day);
  const last = s.fights[s.fights.length - 1];
  const res = last?.bout.res;
  if (!res) return [];
  const out: Q[] = [];
  const n = s.fights.length;
  const tally = `${s.w}-${s.l}${s.d ? `-${s.d}` : ""}`;
  if (n >= 2)
    out.push(
      s.w === s.l
        ? {
            first: 2,
            q: `${countWord(n)} fights, and ${s.w ? `${s.w === 1 ? "a win" : `${s.w} wins`} each` : "still nothing between you"}. Does this one settle it?`,
            answers: [
              { tone: "respect", text: "It does. {He}'s brought the best out of me every time." },
              { tone: "confident", text: "After this one, nobody will ask for another." },
              { tone: "trash", text: "I'm ending this rivalry, and maybe {his} career with it." },
              { tone: "funny", text: "We've spent more time together than some married couples." },
            ],
          }
        : s.w > s.l
          ? {
              first: 2,
              q: `You lead the series ${tally}. What's left to prove against ${opp.surname}?`,
              answers: [
                { tone: "respect", text: "Nothing's guaranteed. {He}'s got better every time we've fought." },
                { tone: "confident", text: "That the gap between us is getting bigger." },
                { tone: "trash", text: "Nothing. {He}'s only here because {he} keeps asking." },
                { tone: "deflect", text: "Old fights don't count on the night." },
              ],
            }
          : {
              first: 2,
              q: `${opp.surname} leads the series ${s.l}-${s.w}${s.d ? `-${s.d}` : ""}. Why will this one be different?`,
              answers: [
                { tone: "respect", text: "{He}'s been the better fighter so far. I've worked hard to close the gap." },
                { tone: "confident", text: "Because I've finally figured {him} out." },
                { tone: "trash", text: "{He}'s been lucky. Luck runs out." },
                { tone: "deflect", text: "I don't care about the scoreboard, only this fight." },
              ],
            },
    );
  const lead = n >= 2 ? 1 : 2;
  const then = n >= 2 ? "last time" : "the first time";
  const fight = n >= 2 ? "Your last fight" : "Your first fight";
  const d = lowDetail(res.detail);
  const rd = roundWords(res);
  const stopped = res.method === "KO" || res.method === "TKO";
  const corner = stopped && /corner/i.test(res.detail);
  const close = res.method === "DEC" && (res.verdict === "split" || res.verdict === "majority");
  if (last.won === false) {
    if (stopped && hurtEnd(res.detail))
      out.push({
        first: lead,
        q: `${fight} with ${opp.surname} ended on ${hurtWords(res.detail)} in ${rd}. Do you feel {he} really beat you?`,
        answers: [
          { tone: "respect", text: "{He} got the win and I won't take it away from {him}. Now we finish what we started." },
          { tone: "confident", text: "No. I was just getting going." },
          { tone: "trash", text: "{He} knows {he} didn't beat me. My body did." },
          { tone: "deflect", text: "I'm healthy now. That's all that matters." },
        ],
      });
    else if (stopped)
      out.push({
        first: lead,
        q: `${opp.surname} stopped you${corner ? "" : ` with ${blowWords(res.detail)}`} in ${rd} ${then}${corner ? ", when your corner threw in the towel" : ""}. How do you keep that from happening again?`,
        answers: [
          { tone: "respect", text: "{He} caught me clean, no excuses. We've fixed what let it happen." },
          { tone: "confident", text: "That was a different version of me. This time I'm the one standing at the end." },
          { tone: "trash", text: "A lucky shot. Lightning doesn't strike twice." },
          { tone: "deflect", text: "I've watched it once. That was enough." },
        ],
      });
    else if (res.method === "SUB")
      out.push({
        first: lead,
        q: `${opp.surname} submitted you with ${withA(d)} in ${rd} ${then}. Have you closed that hole?`,
        answers: [
          { tone: "respect", text: "{He} found a mistake and punished it. We've drilled that position every day since." },
          { tone: "confident", text: "{He} won't get that hold on me again. Not a chance." },
          { tone: "trash", text: "{He} got lucky in a scramble. Standing up, {he}'s got nothing." },
          { tone: "funny", text: choke(res.detail) ? "I've done so much neck work I can't turn my head." : "I've drilled that escape so much I do it in my sleep." },
        ],
      });
    else if (res.method === "DQ")
      out.push({
        first: lead,
        q: `You were disqualified for ${foulWords(res.detail)} ${then} you met. Will that be on your mind?`,
        answers: [
          { tone: "respect", text: "It was a mistake and I own it. {He} deserved better than that night." },
          { tone: "confident", text: "I'll beat {him} clean this time, and nobody can argue." },
          { tone: "trash", text: "{He} was looking for a way out, and {he} found one." },
          { tone: "deflect", text: "I've said everything I'm going to say about that night." },
        ],
      });
    else if (close)
      out.push({
        first: lead,
        q: `${opp.surname} got a ${res.verdict} decision ${then}, and plenty of people thought you won. Do you feel robbed?`,
        answers: [
          { tone: "respect", text: "It was close, and {he} got the nod. This time I'll make it clear." },
          { tone: "confident", text: "This time there won't be anything for the judges to argue about." },
          { tone: "trash", text: "Everybody saw who won that fight. Even {him}." },
          { tone: "deflect", text: "I'm not here to talk about the judges." },
        ],
      });
    else
      out.push({
        first: lead,
        q: `${opp.surname} beat you on the cards ${then}. What changes?`,
        answers: [
          { tone: "respect", text: "{He} was better that night. I've learned from every round of it." },
          { tone: "confident", text: "I'm not leaving it to the judges this time." },
          { tone: "trash", text: "{He} ran all night. That isn't fighting." },
          { tone: "deflect", text: "New fight, new plan." },
        ],
      });
  } else if (last.won === true) {
    if (stopped && hurtEnd(res.detail))
      out.push({
        first: lead,
        q: `${fight} ended when ${opp.surname} couldn't go on (${d}). Does it feel like a real win?`,
        answers: [
          { tone: "respect", text: "Not the way I wanted to win. That's why I wanted this rematch." },
          { tone: "confident", text: "I was winning before it happened, and I'll win again." },
          { tone: "trash", text: "{He} was looking for a way out." },
          { tone: "deflect", text: "A win's a win. This is a new fight." },
        ],
      });
    else if (stopped)
      out.push({
        first: lead,
        q: `You stopped ${opp.surname}${corner ? "" : ` with ${blowWords(res.detail)}`} in ${rd} ${then}${corner ? ", when {his} corner threw in the towel" : ""}. Why should this one go any differently?`,
        answers: [
          { tone: "respect", text: "{He}'s not the type to come back the same. I expect a better {him}." },
          { tone: "confident", text: "It won't. Same result, maybe sooner." },
          { tone: "trash", text: "{He} still sees it when {he} closes {his} eyes." },
          { tone: "funny", text: "Maybe I'll let {him} see the next round this time." },
        ],
      });
    else if (res.method === "SUB")
      out.push({
        first: lead,
        q: `You submitted ${opp.surname} with ${withA(d)} ${then}. Will {he} have an answer now?`,
        answers: [
          { tone: "respect", text: "{He}'ll have worked on it, so I've found new ways." },
          { tone: "confident", text: "Same hold or a new one, I'll get {him} again." },
          { tone: "trash", text: "{He} can drill it all {he} wants. {He} still taps." },
          { tone: "deflect", text: "Every fight is different." },
        ],
      });
    else if (res.method === "DQ")
      out.push({
        first: lead,
        q: `${opp.surname} was disqualified for ${foulWords(res.detail)} ${then} you met. Is this the win you never got to finish?`,
        answers: [
          { tone: "respect", text: "Nobody wanted it to end like that. Now we settle it properly." },
          { tone: "confident", text: "I was winning before it happened. This time I finish it." },
          { tone: "trash", text: "{He} fouled because {he} was losing, and {he} knows it." },
          { tone: "deflect", text: "That's in the past. This is a clean slate." },
        ],
      });
    else if (close)
      out.push({
        first: lead,
        q: `You got a ${res.verdict} decision ${then}. Do you need to leave no doubt this time?`,
        answers: [
          { tone: "respect", text: "It was close. {He} deserves this rematch." },
          { tone: "confident", text: "I won then, and I'll win clearer now." },
          { tone: "trash", text: "{He}'s been crying about the judges ever since." },
          { tone: "deflect", text: "I won. The judges saw it, and that's that." },
        ],
      });
    else
      out.push({
        first: lead,
        q: `You beat ${opp.surname} on the cards ${then}. Has {he} earned the rematch?`,
        answers: [
          { tone: "respect", text: "{He} has. It'll be harder this time." },
          { tone: "confident", text: "{He} can have as many as {he} wants. Same result." },
          { tone: "trash", text: "No. {He} got it because nobody else wants to fight me." },
          { tone: "deflect", text: "The promotion makes the fights." },
        ],
      });
  } else if (res.method === "NC")
    out.push({
      first: lead,
      q: /overturn/i.test(res.detail) ? `${fight} with ${opp.surname} was overturned to a no contest. Does that still sting?` : `${fight} with ${opp.surname} ended in a no contest${d ? ` (${d})` : ""}. Unfinished business?`,
      answers: [
        { tone: "respect", text: "Nobody wanted it to end like that. Now we get a real result." },
        { tone: "confident", text: "I was winning. This time I finish the job." },
        { tone: "trash", text: "{He} took the easy way out. Not this time." },
        { tone: "deflect", text: "It's a new fight. I don't look back." },
      ],
    });
  else
    out.push({
      first: lead,
      q: `${fight} with ${opp.surname} was a draw. Who wins it outright this time?`,
      answers: [
        { tone: "respect", text: "It was close then and it'll be close again. I'll find the extra few percent." },
        { tone: "confident", text: "Me, and it won't go to the cards." },
        { tone: "trash", text: "I won the first one. This time the judges won't get a say." },
        { tone: "funny", text: "Neither of us has slept properly since." },
      ],
    });
  return out;
}

/**
 * How the fighter's last fight ended, against someone else: a knockout or a submission taken, an
 * injury, a disqualification either way, a close decision lost, a no contest, a highlight-reel
 * finish. The ones the press can't stop asking about go first.
 */
function lastOutQuestion(w: World, f: Fighter, opp: Fighter, b: Bout): Q {
  const p = lastBefore(w, f, b.day);
  const res = p?.b.res;
  if (!p || !res || !p.opp || p.opp.id === opp.id) return null;
  const who = p.opp.surname;
  const d = lowDetail(res.detail);
  const stopped = res.method === "KO" || res.method === "TKO";
  const corner = stopped && /corner/i.test(res.detail);
  const close = res.method === "DEC" && (res.verdict === "split" || res.verdict === "majority");
  if (p.won === false) {
    if (stopped && hurtEnd(res.detail))
      return {
        first: 1,
        topic: "run",
        q: `Your last fight, against ${who}, ended on ${hurtWords(res.detail)}. Are you fully healthy?`,
        answers: [
          { tone: "respect", text: "The doctors cleared me and I've had a full camp." },
          { tone: "confident", text: "Better than ever. You'll see." },
          { tone: "funny", text: "Healthier than my bank balance after the hospital bills." },
          { tone: "deflect", text: "I'm here, aren't I?" },
        ],
      };
    if (stopped)
      return {
        first: 1,
        topic: "run",
        q: corner ? `Your corner threw in the towel against ${who} last time out. Any doubts about your chin?` : `${who} stopped you with ${blowWords(res.detail)} last time out. Any doubts about your chin?`,
        answers: [
          { tone: "respect", text: "It happens to everybody in this sport. I took the time I needed." },
          { tone: "confident", text: "My chin is fine. Ask {him} on fight night." },
          { tone: "trash", text: "One shot. I'll land a lot more than one." },
          { tone: "deflect", text: "That's behind me." },
        ],
      };
    if (res.method === "SUB")
      return {
        first: 1,
        topic: "run",
        q: `${who} submitted you with ${withA(d)} last time out. Has the grappling come on since?`,
        answers: [
          { tone: "respect", text: "A lot. I've spent this whole camp on the mat." },
          { tone: "confident", text: "{He} won't get me down, never mind tap me." },
          { tone: "trash", text: "That was a lucky scramble. Don't expect a repeat." },
          { tone: "deflect", text: "Ask me after the fight." },
        ],
      };
    if (res.method === "DQ")
      return {
        first: 1,
        topic: "run",
        q: `You were disqualified for ${foulWords(res.detail)} against ${who}. Will you hold back now?`,
        answers: [
          { tone: "respect", text: "It was a mistake and I've learned from it. I'll fight hard, and clean." },
          { tone: "confident", text: "I don't need to foul to win. I'll prove it." },
          { tone: "trash", text: "The referee had a bad night, not me." },
          { tone: "deflect", text: "I've said all I'm going to say about that." },
        ],
      };
    if (close)
      return {
        first: 1,
        topic: "run",
        q: `You lost a ${res.verdict} decision to ${who} last time out. Did you feel robbed?`,
        answers: [
          { tone: "respect", text: "It was close. I should have done more, and this time I will." },
          { tone: "confident", text: "This one won't go anywhere near the judges." },
          { tone: "trash", text: "Everybody saw who won. The judges didn't." },
          { tone: "deflect", text: "It's done. This is a new fight." },
        ],
      };
    return {
      topic: "run",
      q: `You're coming off a loss to ${who}. What did you learn?`,
      answers: [
        { tone: "respect", text: "A lot. Losses teach you more than wins." },
        { tone: "confident", text: "That I'm better than that night. You'll see the difference." },
        { tone: "trash", text: "Nothing. {He} won't get a fight like that out of me twice." },
        { tone: "deflect", text: "That's behind me. I only think about this fight." },
      ],
    };
  }
  if (p.won === true) {
    if (res.method === "DQ")
      return {
        first: 1,
        topic: "run",
        q: `Your last win came when ${who} was disqualified for ${foulWords(res.detail)}. Does it feel like a real win?`,
        answers: [
          { tone: "respect", text: "Not the way I wanted it. I'm here to win one properly." },
          { tone: "confident", text: "I was winning before it happened. This time there's no doubt." },
          { tone: "trash", text: "That foul came from somebody who was losing." },
          { tone: "deflect", text: "A win's a win." },
        ],
      };
    if (stopped && !hurtEnd(res.detail))
      return {
        first: 1,
        topic: "run",
        q: corner ? `${who}'s corner threw in the towel against you last time out. Can we expect another stoppage?` : `You ${res.method === "KO" ? "knocked out" : "stopped"} ${who} with ${blowWords(res.detail)} last time out. Can we expect another?`,
        answers: [
          { tone: "respect", text: "If it comes, it comes. I won't go hunting for it." },
          { tone: "confident", text: "Keep the highlight reel running." },
          { tone: "trash", text: "{He}'s seen it too. {He}'s been thinking about it all camp." },
          { tone: "funny", text: "My mum has watched it more than I have." },
        ],
      };
    if (res.method === "SUB")
      return {
        first: 1,
        topic: "run",
        q: `You tapped ${who} with ${withA(d)} last time out. Is that the plan again?`,
        answers: [
          { tone: "respect", text: "If {he} gives it to me, I'll take it." },
          { tone: "confident", text: "I can finish anyone, anywhere." },
          { tone: "trash", text: "{He}'s seen what I do to people on the mat. {He}'s next." },
          { tone: "deflect", text: "You'll see on the night." },
        ],
      };
    if (close)
      return {
        topic: "run",
        q: `You edged ${who} on a ${res.verdict} decision last time out. Do you need to look better here?`,
        answers: [
          { tone: "respect", text: "It was a hard night against a good fighter. I learned a lot." },
          { tone: "confident", text: "I won. This time I'll make it obvious." },
          { tone: "trash", text: `{He}'s easier to read than ${who}.` },
          { tone: "deflect", text: "A win's a win." },
        ],
      };
    return null;
  }
  if (res.method === "NC")
    return {
      first: 1,
      topic: "run",
      q: `Your last fight, against ${who}, ended in a no contest${d && !/overturn/i.test(res.detail) ? ` (${d})` : ""}. Frustrating?`,
      answers: [
        { tone: "respect", text: "Very. All that work and nothing to show for it. I'm hungry." },
        { tone: "confident", text: "I was winning that fight. {He}'s going to pay for it." },
        { tone: "funny", text: "I got paid and didn't get hit. Could be worse." },
        { tone: "deflect", text: "It's behind me." },
      ],
    };
  return {
    topic: "run",
    q: `Your last fight, against ${who}, was a draw. Did it leave you hungrier?`,
    answers: [
      { tone: "respect", text: "It did. I should have done more, and I've worked on it." },
      { tone: "confident", text: "No more draws. This one ends with my hand raised." },
      { tone: "funny", text: "Half a win. I want the other half." },
      { tone: "deflect", text: "It's behind me." },
    ],
  };
}

/** How the opponent's last fight ended, against someone else: stopped, submitted, disqualified, or a run going. */
function oppLastQuestion(w: World, f: Fighter, opp: Fighter, b: Bout): Q {
  const p = lastBefore(w, opp, b.day);
  const res = p?.b.res;
  if (!p || !res || !p.opp || p.opp.id === f.id) return null;
  const who = p.opp.surname;
  const stopped = res.method === "KO" || res.method === "TKO";
  if (p.won === false && stopped && !hurtEnd(res.detail))
    return {
      topic: "danger",
      q: `${opp.surname} was stopped by ${who} last time out. Will you be testing {his} chin early?`,
      answers: [
        { tone: "respect", text: "{He}'s tough. One loss doesn't change that." },
        { tone: "confident", text: "If the chance is there, I'll take it." },
        { tone: "trash", text: "Once a chin goes, it doesn't come back." },
        { tone: "deflect", text: "I don't plan around {his} last fight." },
      ],
    };
  if (p.won === false && res.method === "DQ")
    return {
      topic: "danger",
      q: `${opp.surname} was disqualified for ${foulWords(res.detail)} in {his} last fight. Are you expecting a dirty fight?`,
      answers: [
        { tone: "respect", text: "{He} made a mistake. I expect a clean fight." },
        { tone: "confident", text: "Whatever {he} tries, I'll be ready for it." },
        { tone: "trash", text: "That's who {he} is. The referee will have a busy night." },
        { tone: "deflect", text: "That's the referee's job, not mine." },
      ],
    };
  if (p.won === false && res.method === "SUB") {
    const grappler = groundScore(f.attrs) > groupScore(f.attrs, "striking");
    return {
      topic: "danger",
      q: `${opp.surname} was submitted by ${who} last time out. Is that where you take it?`,
      answers: [
        { tone: "respect", text: "{He}'ll have worked on it. I won't assume anything." },
        { tone: "confident", text: grappler ? "If it hits the mat, it ends on the mat." : "I don't need the mat. I'll do it standing." },
        { tone: "trash", text: "{He} taps under pressure. Everybody's seen it." },
        { tone: "deflect", text: "We'll see where it goes." },
      ],
    };
  }
  if (p.won === true && opp.streak >= 4)
    return {
      topic: "danger",
      q: `${opp.surname} has won ${opp.streak} in a row. How do you end that run?`,
      answers: [
        { tone: "respect", text: "{He}'s earned every one of those. I'm the hardest test yet." },
        { tone: "confident", text: "Every run ends. Mine starts where {his} stops." },
        { tone: "trash", text: "Against who? Look at the names." },
        { tone: "deflect", text: "I'm not thinking about {his} record." },
      ],
    };
  return null;
}

/**
 * A fight at another weight, asked the way it is. Home is the division the fighter is in: a fight
 * away from it is a visit (a short-notice call, a fight up for the right opponent), counted, and
 * home stays home; a move makes the new weight home, and the first fight after it is the one at
 * "the new weight"; a fight back home after a visit is a return. A catchweight has no question.
 */
function weightQuestion(w: World, f: Fighter, b: Bout, prev: Bout | undefined): Q {
  if (b.catchweight || !DIVISIONS[b.div] || !DIVISIONS[f.div]) return null;
  const name = (d: DivisionId) => DIVISIONS[d].name.toLowerCase();
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const at = name(b.div);
  const upFrom = (d: DivisionId) => DIVISIONS[b.div].limit > DIVISIONS[d].limit;
  const gapFrom = (d: DivisionId) => ["a weight", "two weights", "three weights"][Math.abs(DIVISIONS[b.div].order - DIVISIONS[d].order) - 1] ?? "a few weights";
  const done = f.bouts.map((id) => w.bouts[id]).filter((x): x is Bout => !!x && x.status === "done");
  // The fights already fought at this weight, in this world.
  const been = done.filter((x) => x.day < b.day && x.div === b.div).length;
  // The whole record fought in this world: then a first fight at a weight is a first. A record from
  // before it (a real fighter's) may hold fights at any weight, so then the questions don't count.
  const known = f.rec.w + f.rec.l + f.rec.d + f.am.w + f.am.l + f.am.d <= done.length;
  const upA: NonNullable<Q>["answers"] = [
    { tone: "respect", text: "Better. I'm not killing myself on the cut any more." },
    { tone: "confident", text: "Stronger, and just as fast. The big ones are in trouble." },
    { tone: "trash", text: "{He}'s going to feel how heavy my hands are now." },
    { tone: "funny", text: "I can eat dinner again. It's been beautiful." },
  ];
  const downA: NonNullable<Q>["answers"] = [
    { tone: "respect", text: "It's a hard cut, but the team has it under control." },
    { tone: "confident", text: "I'll be the biggest, strongest fighter at this weight." },
    { tone: "trash", text: "{He}'s about to find out what a real big hitter feels like." },
    { tone: "funny", text: "I haven't seen a pizza in eight weeks. Ask me how I feel." },
  ];
  // Away from home: a visit.
  if (b.div !== f.div) {
    const home = name(f.div);
    const up = upFrom(f.div);
    const late = b.sub === f.id || !!b.shortNotice;
    // A night back at the weight called home before the move up.
    if (f.home === b.div)
      return {
        topic: "weight",
        q: `A night back at ${at}${late ? ", on short notice" : ""}. Is ${home} home now?`,
        answers: [
          { tone: "respect", text: `${cap(home)} is home now. This fight made sense, so I took it.` },
          { tone: "confident", text: "I know this weight better than anyone in the building." },
          { tone: "trash", text: "{He} picked the wrong night to meet me at my old weight." },
          { tone: "deflect", text: "Whatever weight they ask, I'm there." },
        ],
      };
    if (been)
      return {
        topic: "weight",
        q: known ? `Your ${nth(been + 1)} fight at ${at}${late ? ", and another on short notice" : ""}. Is ${home} still home?` : `Back at ${at}${late ? ", on short notice again" : ""}. Is ${home} still home?`,
        answers: [
          { tone: "respect", text: `${cap(home)} is home. I take the fights that make sense.` },
          { tone: "confident", text: "I can win at both weights, and I'm going to prove it." },
          { tone: "trash", text: "{He} should worry about my hands, not my weight." },
          { tone: "deflect", text: "Whatever weight they ask, I'm there." },
        ],
      };
    if (late)
      return {
        topic: "weight",
        q: known ? `Short notice, and ${gapFrom(f.div)} ${up ? "up" : "down"} from ${home}: your first fight at ${at}. How does it feel?` : `Short notice, and ${gapFrom(f.div)} ${up ? "up" : "down"} from ${home}. How does ${at} feel?`,
        answers: up
          ? [
              { tone: "respect", text: "Strange, honestly. But this fight was too good to turn down." },
              { tone: "confident", text: "No cut, a full tank. {He}'s the one with the problem." },
              { tone: "trash", text: "{He}'s going to feel how heavy my hands are at this weight." },
              { tone: "funny", text: "No cut this time. I've been eating like a king." },
            ]
          : [
              { tone: "respect", text: "A hard cut on short notice. The team got me there." },
              { tone: "confident", text: "I made the weight. Now {he} has to deal with me." },
              { tone: "trash", text: "{He}'s about to find out what a real big hitter feels like." },
              { tone: "funny", text: "I haven't seen a pizza in two weeks. Ask me how I feel." },
            ],
      };
    return {
      topic: "weight",
      q: known ? `Your first fight at ${at}, ${gapFrom(f.div)} ${up ? "up" : "down"} from ${home}. Here to stay, or a one-off?` : `${cap(gapFrom(f.div))} ${up ? "up" : "down"} from ${home} for this one. Here to stay at ${at}, or a one-off?`,
      answers: [{ tone: "respect", text: `One fight at a time. ${cap(home)} is still home for now.` }, ...(up ? upA : downA).slice(1)],
    };
  }
  // Home, the first fight since a move.
  const mv = f.moved;
  if (mv && mv.from !== b.div && DIVISIONS[mv.from]) {
    const up = upFrom(mv.from);
    const from = name(mv.from);
    // Back at the weight called home before: a return, not a new weight.
    if (f.home === b.div || mv.back)
      return {
        topic: "weight",
        q: `Back ${up ? "up" : "down"} at ${at}, after the time at ${from}. Why the move back?`,
        answers: [
          { tone: "respect", text: `${cap(at)} is where I fight best. The team and I agreed on it.` },
          { tone: "confident", text: `I learned a lot at ${from}. Now I bring it home.` },
          { tone: "trash", text: "{He} is about to meet a better version of me than the one who left." },
          { tone: "funny", text: "The scale and I talked it over. We're back together." },
        ],
      };
    if (!been)
      return { topic: "weight", q: known ? `Your first fight at ${at}, ${up ? "up" : "down"} from ${from}. How does the new weight feel?` : `${cap(at)} now, ${up ? "up" : "down"} from ${from}. How does the weight feel?`, answers: up ? upA : downA };
    return {
      topic: "weight",
      q: known ? `${cap(at)} for good now, after ${been === 1 ? "one fight" : `${been} fights`} there. Why make the move?` : `${cap(at)} for good now. Why make the move?`,
      answers: [up ? upA[0] : downA[0], { tone: "confident", text: "I've already won at this weight. Now I want the belt here." }, ...(up ? upA : downA).slice(2)],
    };
  }
  // Home again after a fight at another weight.
  if (prev && prev.div !== b.div && DIVISIONS[prev.div])
    return {
      topic: "weight",
      q: `Back at ${at} after the fight at ${name(prev.div)}. Good to be home?`,
      answers: [
        { tone: "respect", text: "It's where I belong. I took that fight because it made sense." },
        { tone: "confident", text: "I proved something there. Now this division gets the best of me." },
        { tone: "trash", text: "{He}'s going to wish I'd stayed away." },
        { tone: "funny", text: "My bathroom scales missed me." },
      ],
    };
  return null;
}

/**
 * The rest of the fight's story: a long layoff, a first night on this stage (either side), ranks or
 * odds far apart, the years between them, a new weight, a training partner across the cage, a late
 * replacement.
 */
function storyQuestions(w: World, f: Fighter, opp: Fighter, b: Bout): Q[] {
  const out: Q[] = [];
  const prev = lastBefore(w, f, b.day);
  if (prev && b.day - prev.b.day >= 300)
    out.push({
      q: `This is your first fight in ${plural(Math.round((b.day - prev.b.day) / 30.4), "month")}. Any worries about ring rust?`,
      answers: [
        { tone: "respect", text: "It's been a long time, and I've missed it. I'll be sharp." },
        { tone: "confident", text: "Rust? I've been sparring with the best in the gym every day." },
        { tone: "trash", text: "I could take two years off and still beat {him}." },
        { tone: "funny", text: "The only rust is on my car." },
      ],
    });
  if (prev && stageFights(w, f, b.promo) === 0)
    out.push({
      q: `Your first fight in ${the(b.promo)}. Nerves?`,
      answers: [
        { tone: "respect", text: "It's what I've worked for since I was a kid. I'm going to enjoy every second." },
        { tone: "confident", text: "No. I've waited a long time for this, and I belong here." },
        { tone: "trash", text: `${The(b.promo)} should have signed me years ago.` },
        { tone: "deflect", text: "Same cage, same work." },
      ],
    });
  else if (lastBefore(w, opp, b.day) && stageFights(w, opp, b.promo) === 0)
    out.push({
      q: `It's ${opp.surname}'s first fight in ${the(b.promo)}. Are you the welcoming committee?`,
      answers: [
        { tone: "respect", text: "Everyone gets a first night here. I'll make sure {he} remembers it." },
        { tone: "confident", text: "Welcome to the big leagues." },
        { tone: "trash", text: "{He} won't want a second one." },
        { tone: "funny", text: "I'll bring a cake." },
      ],
    });
  // Ranks far apart, outside the fights for a belt or a title shot (those have their own question).
  if (!isBeltFight(b) && b.kind !== "eliminator") {
    const rf = rankOf(w, f);
    const ro = rankOf(w, opp);
    if (ro !== null && ro > 0 && (rf === null || rf - ro >= 4))
      out.push({
        topic: "rank",
        q: `${opp.surname} is ranked number ${ro}${rf === null ? ", and you're not ranked" : `, you're number ${rf}`}. Is this your chance?`,
        answers: [
          { tone: "respect", text: "It's the biggest chance I've had. {He}'s earned that spot, and I want it." },
          { tone: "confident", text: "Beat {him}, take the spot. That's the plan." },
          { tone: "trash", text: "{He}'s ranked on old wins. I'm about to fix the list." },
          { tone: "deflect", text: "Rankings don't win fights." },
        ],
      });
    else if (rf !== null && rf > 0 && rf <= 10 && (ro === null || ro - rf >= 5))
      out.push({
        topic: "rank",
        q: `You're number ${rf}, and ${opp.surname} ${ro === null ? "isn't ranked" : `is number ${ro}`}. What do you get out of this one?`,
        answers: [
          { tone: "respect", text: "Every fight counts, and {he}'s dangerous. I'm not overlooking {him}." },
          { tone: "confident", text: "A statement. I want to look like the best in the division." },
          { tone: "trash", text: "Not much, honestly. {He} should thank me for the payday." },
          { tone: "deflect", text: "I fight whoever they put in front of me." },
        ],
      });
  }
  if (b.odds !== undefined) {
    const mine = b.a === f.id ? b.odds : 1 - b.odds;
    if (mine <= 0.3)
      out.push({
        topic: "odds",
        q: "The bookmakers have you as a big underdog. Do they know something?",
        answers: [
          { tone: "respect", text: "{He}'s earned being the favourite. I like being the underdog." },
          { tone: "confident", text: "The odds don't fight. I do." },
          { tone: "trash", text: "Put your house on me. Easiest money you'll ever make." },
          { tone: "funny", text: "I've put my purse on me. Don't tell my family." },
        ],
      });
    else if (mine >= 0.75)
      out.push({
        topic: "odds",
        q: "You're a heavy favourite. Is there a danger of overlooking {him}?",
        answers: [
          { tone: "respect", text: "Never. {He} can beat anyone on {his} night." },
          { tone: "confident", text: "I'm the favourite for a reason." },
          { tone: "trash", text: "The odds should be longer." },
          { tone: "deflect", text: "I don't look at the odds." },
        ],
      });
  }
  const gap = Math.floor(ageAt(f.birth, b.day) - ageAt(opp.birth, b.day));
  if (gap >= 8)
    out.push({
      topic: "age",
      q: `${opp.surname} is ${plural(gap, "year")} younger than you. Is youth on {his} side?`,
      answers: [
        { tone: "respect", text: "{He}'s got the legs, I've got the experience. It'll be a good fight." },
        { tone: "confident", text: "Experience beats youth on fight night." },
        { tone: "trash", text: "{He} was in school when I had my first fight." },
        { tone: "funny", text: "I've got socks older than {him}." },
      ],
    });
  else if (gap <= -8)
    out.push({
      topic: "age",
      q: `You're ${plural(-gap, "year")} younger than ${opp.surname}. A changing of the guard?`,
      answers: [
        { tone: "respect", text: "{He}'s a great of this sport. I grew up watching {him}." },
        { tone: "confident", text: "{His} time is up. Mine starts now." },
        { tone: "trash", text: "I'm here to retire {him}." },
        { tone: "deflect", text: "Age doesn't matter in there." },
      ],
    });
  const weight = weightQuestion(w, f, b, prev?.b);
  if (weight) out.push(weight);
  if (f.gym && f.gym === opp.gym)
    out.push({
      first: 1,
      q: "You two train in the same gym. How strange is it to fight a training partner?",
      answers: [
        { tone: "respect", text: "We know each other inside out. May the better one win, and we'll have a meal after." },
        { tone: "confident", text: "I know all {his} secrets. {He} knows a few of mine, but not enough." },
        { tone: "trash", text: "I've been beating {him} in sparring for years." },
        { tone: "deflect", text: "In the cage, {he}'s an opponent like any other." },
      ],
    });
  if (b.shortNotice && b.sub === opp.id)
    out.push({
      q: `${opp.surname} stepped in on ${b.notice !== undefined ? noticeText(b.notice) : "short notice"}. Does a new opponent change your camp?`,
      answers: [
        { tone: "respect", text: "{He}'s brave to take it. I respect that a lot." },
        { tone: "confident", text: "I prepared for anybody. Nothing changes." },
        { tone: "trash", text: "{He}'s here for the payday, and {he}'ll earn it the hard way." },
        { tone: "deflect", text: "A new name, the same job." },
      ],
    });
  return out;
}

/**
 * The matchup on paper: reach or height, the stances, five rounds for the first time, a record
 * nobody has finished, a scale missed last time, a line that moved this week, and a card high
 * above the sea or far from home. One question per topic, like the rest.
 */
function matchupQuestions(w: World, rng: Rng, f: Fighter, opp: Fighter, b: Bout): Q[] {
  const out: Q[] = [];
  const reach = Math.round(opp.reach - f.reach);
  const tall = Math.round(opp.height - f.height);
  if (reach >= 3)
    out.push({
      topic: "body",
      q: `${opp.surname} has ${withA(`${reach}-inch`)} reach advantage. How do you get inside?`,
      answers: [
        { tone: "respect", text: "{He} uses that reach well. We've worked on closing the distance every day." },
        { tone: "confident", text: "Reach means nothing when you're backing up." },
        { tone: "trash", text: "Long arms, short heart. We'll see how long {he} keeps them out there." },
        { tone: "funny", text: "I've been doing arm stretches. Two more inches by fight night." },
      ],
    });
  else if (reach <= -3)
    out.push({
      topic: "body",
      q: `You've got ${-reach} inches of reach on ${opp.surname}. Is the jab the key?`,
      answers: [
        { tone: "respect", text: "It's a tool. {He}'ll have a plan for it, so I need more than one." },
        { tone: "confident", text: "{He} has to walk through the jab to get to me. Good luck." },
        { tone: "trash", text: "{He}'ll be punching air all night." },
        { tone: "deflect", text: "We'll see what the fight asks for." },
      ],
    });
  else if (Math.abs(tall) >= 3)
    out.push({
      topic: "body",
      q: tall > 0 ? `${opp.surname} is ${tall} inches taller. Does the size worry you?` : `You're ${-tall} inches taller than ${opp.surname}. How do you use it?`,
      answers:
        tall > 0
          ? [
              { tone: "respect", text: "{He} carries it well. I've had taller partners all camp." },
              { tone: "confident", text: "The bigger they are, the louder they land." },
              { tone: "funny", text: "I'll bring a stepladder." },
              { tone: "deflect", text: "Size isn't skill." },
            ]
          : [
              { tone: "respect", text: "Carefully. {He}'s used to fighting bigger people." },
              { tone: "confident", text: "From the outside, where {he} can't reach me." },
              { tone: "trash", text: "{He}'s going to get a sore neck looking up at me." },
              { tone: "deflect", text: "Height doesn't win fights. Skills do." },
            ],
    });
  // The stances: a southpaw against an orthodox fighter, or a switch-hitter.
  if (opp.stance === "southpaw" && f.stance === "orthodox")
    out.push({
      topic: "stance",
      q: `${opp.surname} is a southpaw. How much of camp went on lefties?`,
      answers: [
        { tone: "respect", text: "All of it. We flew in two left-handers, and they gave me a hard time." },
        { tone: "confident", text: "Southpaws don't bother me. The right hand is waiting." },
        { tone: "funny", text: "Half my gym is left-handed now. I've been turned around for weeks." },
        { tone: "deflect", text: "We prepared for everything {he} does." },
      ],
    });
  else if (f.stance === "southpaw" && opp.stance === "orthodox")
    out.push({
      topic: "stance",
      q: "Orthodox fighters hate meeting a southpaw. Is the stance your edge?",
      answers: [
        { tone: "respect", text: "It helps, but {he}'s seen lefties before. It won't win it alone." },
        { tone: "confident", text: "{He} hasn't seen a left hand like this one." },
        { tone: "trash", text: "{He}'s going to be walking into it all night." },
        { tone: "deflect", text: "It's just how I stand." },
      ],
    });
  else if (opp.stance === "switch" && f.stance !== "switch")
    out.push({
      topic: "stance",
      q: `${opp.surname} switches stances. Does that change how you prepare?`,
      answers: [
        { tone: "respect", text: "It makes {him} hard to read. We drilled both sides." },
        { tone: "confident", text: "Whatever stance {he} picks, the result is the same." },
        { tone: "funny", text: "I'll wait until {he} decides, then I'll decide." },
        { tone: "deflect", text: "We've seen it on tape. We're ready." },
      ],
    });
  // Five rounds: the first time for one of them.
  if (b.rounds === 5) {
    const five = (x: Fighter) => x.bouts.some((id) => {
      const p = w.bouts[id];
      return !!p && p.id !== b.id && p.status === "done" && p.rounds === 5;
    });
    if (!five(f))
      out.push({
        topic: "rounds",
        q: "Your first five-round fight. Is the gas tank ready for twenty-five minutes?",
        answers: [
          { tone: "respect", text: "We trained for six rounds, just in case. I'm ready for all of it." },
          { tone: "confident", text: "It won't need five." },
          { tone: "funny", text: "Twenty-five minutes? I've done longer queues at the airport." },
          { tone: "deflect", text: "However long it takes." },
        ],
      });
    else if (!five(opp))
      out.push({
        topic: "rounds",
        q: `${opp.surname} has never been past three rounds. Do you take {him} into deep water?`,
        answers: [
          { tone: "respect", text: "{He}'s prepared for it, I'm sure. But I've been there, and that counts." },
          { tone: "confident", text: "Rounds four and five are mine. I've lived there." },
          { tone: "trash", text: "{He}'ll be looking for the exit by round three." },
          { tone: "deflect", text: "We'll see where it goes." },
        ],
      });
  }
  // A record nobody has finished.
  const or = opp.rec;
  const fights = or.w + or.l + or.d;
  if (fights >= 8 && or.koL + or.subL === 0)
    out.push({
      topic: "danger",
      q: `${opp.surname} has never been finished in ${plural(fights, "fight")}. Are you the first?`,
      answers: [
        { tone: "respect", text: "That tells you how tough {he} is. I'm ready for fifteen hard minutes." },
        { tone: "confident", text: "There's a first time for everything." },
        { tone: "trash", text: "{He} hasn't met me yet." },
        { tone: "deflect", text: "If it comes, it comes." },
      ],
    });
  // The scale last time.
  const missed = (x: Fighter) => {
    const p = lastBefore(w, x, b.day)?.b;
    return !!p?.weighIn && (p.a === x.id ? !!p.weighIn.missA : !!p.weighIn.missB);
  };
  if (missed(f))
    out.push({
      topic: "weight",
      q: "You missed weight last time out. Any worries about the scale this week?",
      answers: [
        { tone: "respect", text: "It was on me, and I've fixed it. A nutritionist from the first day of camp." },
        { tone: "confident", text: "I'm on weight already. It won't happen again." },
        { tone: "funny", text: "I haven't looked at a biscuit in two months." },
        { tone: "deflect", text: "That's behind me." },
      ],
    });
  else if (missed(opp))
    out.push({
      topic: "weight",
      q: `${opp.surname} missed weight last time out. Do you expect {him} on the mark?`,
      answers: [
        { tone: "respect", text: "I'm sure {he}'s learned from it. I'll worry about my own weight." },
        { tone: "confident", text: "On the mark or not, the result's the same." },
        { tone: "trash", text: "I've told my team to bring a calculator for the fine." },
        { tone: "deflect", text: "That's {his} problem." },
      ],
    });
  // The line moved this week.
  if (b.open !== undefined && b.odds !== undefined) {
    const now = b.a === f.id ? b.odds : 1 - b.odds;
    const was = b.a === f.id ? b.open : 1 - b.open;
    if (was - now >= 0.07)
      out.push({
        topic: "odds",
        q: "The money has moved towards {him} this week. Do the bettors know something?",
        answers: [
          { tone: "respect", text: "People like {him}, and fair enough. Saturday decides it." },
          { tone: "confident", text: "Good. Better odds for everyone back home who backs me." },
          { tone: "funny", text: "That's just my cousin betting against me again." },
          { tone: "deflect", text: "I don't follow the odds." },
        ],
      });
    else if (now - was >= 0.07)
      out.push({
        topic: "odds",
        q: "The money has come in on you this week. Does that add pressure?",
        answers: [
          { tone: "respect", text: "It's nice that people believe in me. I still have to do it." },
          { tone: "confident", text: "They've seen the same thing I have." },
          { tone: "trash", text: "The ones who backed {him} are already regretting it." },
          { tone: "deflect", text: "Pressure is for people who aren't prepared." },
        ],
      });
  }
  // High above the sea, or a long way from home.
  const ev = w.events[b.ev];
  const high = ev ? altitudeOf(ev.city) : 0;
  const atHome = altitudeOf(f.hometown) > 0;
  if (ev && high && !atHome)
    out.push({
      topic: "travel",
      q: `${townOf(ev.city) === "mexico city" ? "Mexico City" : ev.city.split(",")[0]} sits ${metres(high)} above sea level. How's the gas tank coping?`,
      answers: [
        { tone: "respect", text: "We came early and we respected it. The lungs are getting used to it." },
        { tone: "confident", text: "I don't get tired. Altitude or not." },
        { tone: "funny", text: "Walking up the hotel stairs is my new cardio." },
        { tone: "deflect", text: "It's the same air for both of us." },
      ],
    });
  else if (ev && ev.country !== f.country && countryOf(ev.country).region !== countryOf(f.country).region)
    out.push({
      topic: "travel",
      q: pick(rng, ["A long way from home for this one. How have you handled the travel?", "How's the body clock after the flight?"]),
      answers: [
        { tone: "respect", text: "We flew in early. The body has caught up, and the team has made it feel like home." },
        { tone: "confident", text: "I could fight anywhere, any time zone." },
        { tone: "funny", text: "I'm awake at three every morning. Great for room service." },
        { tone: "deflect", text: "I'm here to work, not to sightsee." },
      ],
    });
  return out;
}

/**
 * Small talk, for when the fight has little story: camp, the plan, the opponent, the fighter's life,
 * the night around them. Each one has a few ways of being asked, and some come from the fighter's
 * world (a made-up gym's head coach by name, a teammate on the same card, the flag far from home, the main
 * event), so media day doesn't ask the same two things every time. Asked last.
 */
function smallTalk(w: World, rng: Rng, f: Fighter, opp: Fighter, b: Bout): Q[] {
  const g = w.gyms[f.gym];
  const gym = g?.name;
  const ev = w.events[b.ev];
  const tier = PROMOTIONS[b.promo].tier;
  const all: NonNullable<Q>[] = [
    {
      q: pick(rng, gym ? [`How has camp at ${gym} gone?`, `Walk us through camp at ${gym}.`, `What did you work on most at ${gym} this time?`] : ["How has camp gone?", "Walk us through camp.", "What did you work on most this camp?"]),
      answers: [
        { tone: "respect", text: pick(rng, ["Hard. The best camp I've had, and the team pushed me every day.", "Every weakness, every day. The coaches didn't let anything slide."]) },
        { tone: "confident", text: pick(rng, ["Perfect. I'm in the best shape of my life.", "No injuries, no shortcuts. I've never been this ready."]) },
        { tone: "funny", text: pick(rng, ["My training partners are glad it's over.", "Ask my sparring partners. They've been hiding from me."]) },
        { tone: "deflect", text: "Camp's done. Now it's time to fight." },
      ],
    },
    {
      q: pick(rng, ["What's the game plan?", "Where is this fight won?", "Standing or on the floor: where does this one go?"]),
      answers: [
        { tone: "respect", text: pick(rng, ["Stay sharp, stay patient, and take what {he} gives me.", "Wherever {he}'s weakest. That's where I'll take it."]) },
        { tone: "confident", text: pick(rng, ["Go in there and impose myself. Simple.", "Wherever I want it to go. That was the point of the camp."]) },
        { tone: "funny", text: pick(rng, ["Win. Then a burger.", "Plan A is win. There's no plan B, my coach says so."]) },
        { tone: "deflect", text: "If I told you, it wouldn't be a plan." },
      ],
    },
    {
      q: pick(rng, ["What do you rate most about {him} as a fighter?", "What's the most dangerous thing {he} does?", "Where is {he} best?"]),
      answers: [
        { tone: "respect", text: pick(rng, ["{His} heart. {He} never stops coming forward.", "{He}'s tough and {he}'s smart. Nobody gets here by accident."]) },
        { tone: "confident", text: "{He}'s good. I'm better." },
        { tone: "trash", text: pick(rng, ["Nothing stands out. That's the problem.", "{His} hype. That's the most dangerous thing about {him}."]) },
        { tone: "deflect", text: "I'll tell you after the fight." },
      ],
    },
    {
      q: pick(rng, ["Have you watched much of {him} on tape?", "What did the tape tell you about {him}?", "How many of {his} fights have you watched?"]),
      answers: [
        { tone: "respect", text: "Every fight. {He} deserves to be studied." },
        { tone: "confident", text: pick(rng, ["Enough to know where it ends.", "Enough to see the habits. {He} has a few."]) },
        { tone: "trash", text: pick(rng, ["I fell asleep halfway through the first one.", "Two fights. They were the same fight."]) },
        { tone: "deflect", text: "My coaches watch the tape. I train." },
      ],
    },
    {
      q: pick(rng, ["What do you do to switch off in fight week?", "How do you spend fight week when you're not training?", "What does a quiet hour look like for you this week?"]),
      answers: [
        { tone: "respect", text: "Time with my family. They keep me calm." },
        { tone: "confident", text: "I don't switch off. I'm locked in." },
        { tone: "funny", text: pick(rng, ["Cooking shows. I can't eat, so I watch.", "Video games. I lose a lot, it keeps me humble."]) },
        { tone: "deflect", text: "Nothing special. Rest and focus." },
      ],
    },
    {
      q: pick(rng, ["What would a win here do for you?", "Where does a win here take you?", "What's at stake for you in this one?"]),
      answers: [
        { tone: "respect", text: "It moves me forward, and it pays the bills. That's enough." },
        { tone: "confident", text: pick(rng, ["It puts everyone on notice.", "It puts my name where it belongs."]) },
        { tone: "trash", text: "Not much. Beating {him} is expected." },
        { tone: "deflect", text: "Win first, then we'll see." },
      ],
    },
    {
      q: pick(rng, ["What's the first thing you'll eat after the weigh-in?", "What's waiting for you after the scale?"]),
      answers: [
        { tone: "funny", text: pick(rng, ["Pancakes. A tower of them.", "My mum's cooking. She's flown in with a suitcase of it.", "Pizza. I've been dreaming about it for eight weeks."]) },
        { tone: "respect", text: "Whatever the nutritionist says. They've been right so far." },
        { tone: "confident", text: "Water and rice. The feast is after I win." },
        { tone: "deflect", text: "I'll think about food on Sunday." },
      ],
    },
    {
      q: pick(rng, ["Who are you fighting for?", "Who will be watching you back home?"]),
      answers: [
        { tone: "respect", text: "My family. They've given up as much as I have for this." },
        { tone: "confident", text: "Myself. Everyone who doubted me can watch too." },
        { tone: "funny", text: "My bank manager." },
        { tone: "deflect", text: "Everyone who helped me get here. They know who they are." },
      ],
    },
    {
      q: pick(rng, ["Do you read what people say about you online?", "Social media has plenty to say about this fight. Do you look?"]),
      answers: [
        { tone: "respect", text: "Some of it. The fans who send kind messages deserve a reply." },
        { tone: "confident", text: "I don't need to. I know what I am." },
        { tone: "funny", text: "Only the nice ones. My mum reads them first." },
        { tone: "deflect", text: "My phone's off until the fight's over." },
      ],
    },
    {
      q: pick(rng, ["How do you handle the nerves when the cage door shuts?", "Do you still get nervous before the walk?"]),
      answers: [
        { tone: "respect", text: "Everyone gets nervous. The day you don't, you should stop." },
        { tone: "confident", text: "That's when I'm calmest. The cage is home." },
        { tone: "funny", text: "The walk is the scary part. Once the door shuts, I know where I am." },
        { tone: "deflect", text: "I don't think about it. I just go." },
      ],
    },
  ];
  // The head coach: a real one isn't named, here or in the answer.
  if (g?.headCoach) {
    const coach = g.real ? "your head coach" : g.headCoach;
    all.push({
      q: pick(rng, [`What has ${coach} told you about this one?`, `${capital(coach)} will be in your corner. What makes it work between you?`]),
      answers: [
        { tone: "respect", text: `Everything I am in there, I owe to ${g.real ? "my coach" : g.headCoach}. I listen.` },
        { tone: "confident", text: "That we've done the work, and now I go and show it." },
        { tone: "funny", text: "To stop talking to the press and go and rest." },
        { tone: "deflect", text: "That stays between us." },
      ],
    });
  }
  // A fight away from home: a word for the people watching there.
  if (ev && ev.country !== f.country) {
    const home = landOf(f.country);
    all.push({
      q: pick(rng, [`A message for the fans watching back in ${home}?`, `You're a long way from ${home}. What does the flag mean to you on the walk?`]),
      answers: [
        { tone: "respect", text: `Thank you. Every message from ${home} gets read, and I carry all of you in there.` },
        { tone: "confident", text: `Stay up late, ${home}. It's going to be a good night.` },
        { tone: "funny", text: "Set an alarm. And don't tell my grandmother how late it starts." },
        { tone: "deflect", text: "They know I'm fighting for them." },
      ],
    });
  }
  // The big shows pay a bonus for the best performances.
  if (tier === "major" || tier === "league")
    all.push({
      q: pick(rng, [`${The(b.promo)} pays a bonus for the best performances. Is it on your mind?`, "Are you thinking about the performance bonus?"]),
      answers: [
        { tone: "respect", text: "If I win the right way, the bonus takes care of itself." },
        { tone: "confident", text: "I've already picked out what I'm spending it on." },
        { tone: "funny", text: "My landlord is thinking about it more than I am." },
        { tone: "deflect", text: "The win is the only number I care about." },
      ],
    });
  // The rest of the night: the main event, if this isn't it, and a teammate on the same card.
  const main = ev ? w.bouts[ev.bouts[0]] : undefined;
  const A = main ? w.fighters[main.a] : undefined;
  const B = main ? w.fighters[main.b] : undefined;
  if (main && A && B && main.id !== b.id && main.status === "booked" && A.id !== opp.id && B.id !== opp.id)
    all.push({
      q: `${A.surname} against ${B.surname} headlines the card. Who wins it?`,
      answers: [
        { tone: "respect", text: `Two great fighters. ${A.surname}, just, on the cards.` },
        { tone: "confident", text: `${B.surname}, and it won't be close.` },
        { tone: "funny", text: "I'll be in the back with an ice pack. Tell me tomorrow." },
        { tone: "deflect", text: "I'm only thinking about my fight." },
      ],
    });
  const mate = (ev?.bouts ?? [])
    .map((id) => w.bouts[id])
    .filter((x) => !!x && x.id !== b.id && x.status === "booked")
    .flatMap((x) => [x.a, x.b])
    .map((id) => w.fighters[id])
    .find((x) => !!x && x.id !== f.id && x.id !== opp.id && x.gym === f.gym);
  if (mate)
    all.push({
      q: `Your teammate ${fullName(mate)} is on this card too. Who has the better night?`,
      answers: [
        { tone: "respect", text: `We both win. I'll be cheering ${mate.surname} on from the back, and we celebrate together.` },
        { tone: "confident", text: "Me. Then we argue about it on the flight home." },
        { tone: "funny", text: `Whoever gets a bonus buys dinner. ${mate.surname} is already nervous.` },
        { tone: "deflect", text: "Two wins for the gym. That's all that matters." },
      ],
    });
  return shuffle(rng, all).slice(0, 2).map((q) => ({ ...q, first: -1 }));
}

export function preQuestions(w: World, rng: Rng, f: Fighter, b: Bout, opp: Fighter, otone: AnswerTone): Q[] {
  const ev = w.events[b.ev];
  const when = fmtDate(b.day, { year: false });
  const out: Q[] = [];
  const champ = isChampion(w, f);
  const r = f.rec;
  const or = opp.rec;
  const heat = heatOf(w, f.id, opp.id);
  // A farewell: the last fight of the career (career/farewell.ts). No question about what's next.
  const farewell = b.farewell === f.id;
  if (farewell) out.push(...farewellQuestions(w, f, opp));
  else if (b.farewell === opp.id)
    out.push({
      first: 3,
      q: `It's ${opp.surname}'s last fight, and the whole arena will be there for ${opp.sex === "F" ? "her" : "him"}. Are you here to spoil the farewell?`,
      answers: [
        { tone: "respect", text: "It's an honour to share the cage with {him} on {his} last night. I'll give {him} the fight {he} deserves." },
        { tone: "confident", text: "Somebody has to be the last name on {his} record. It'll be me." },
        { tone: "trash", text: "I'm retiring {him} for real. {He} won't be thinking about a comeback." },
        { tone: "deflect", text: "I'm here to win a fight. The send-off is {his} story, not mine." },
      ],
    });
  // They've met before: the series, and how the last one ended.
  out.push(...rematchQuestions(w, f, opp, b));
  // The danger in front of them: the power, the submissions, or both.
  if (or.koW >= 4 && or.koW >= or.subW * 2)
    out.push({
      topic: "danger",
      q: `${opp.surname} has ${plural(or.koW, "knockout")} in ${plural(or.w, "win")}. How do you deal with that power?`,
      answers: [
        { tone: "respect", text: "{He} can end it with one shot. I won't give {him} the chance." },
        { tone: "confident", text: "{He}'s never hit anyone like me, and {he}'s never been hit by anyone like me." },
        { tone: "trash", text: "Power means nothing if you can't land. {He} won't land." },
        { tone: "funny", text: "Keep my hands up. My mum told me that one." },
      ],
    });
  else if (or.subW >= 4 && or.subW >= or.koW * 2)
    out.push({
      topic: "danger",
      q: `${or.subW} of ${opp.surname}'s ${plural(or.w, "win")} came by submission. How careful do you have to be on the mat?`,
      answers: [
        { tone: "respect", text: "Very. One mistake and {he}'ll take it. We've drilled every escape." },
        { tone: "confident", text: "{He} has to get me down first, and {he} won't." },
        { tone: "trash", text: "{He}'s never tried it on someone like me." },
        { tone: "deflect", text: "I'll go wherever the fight goes." },
      ],
    });
  else if (or.koW + or.subW >= 3)
    out.push({
      topic: "danger",
      q: `${opp.surname} has ${or.koW} knockout${or.koW === 1 ? "" : "s"}${or.subW ? ` and ${or.subW} submission${or.subW === 1 ? "" : "s"}` : ""} in ${plural(or.w, "win")}. What worries you most?`,
      answers: [
        { tone: "respect", text: "{He}'s dangerous everywhere, and I've prepared for all of it." },
        { tone: "confident", text: "Nothing. I've seen it all on tape, and I've got answers for it." },
        { tone: "trash", text: "Those were against nobodies. {He}'s never fought anyone like me." },
        { tone: "funny", text: "Honestly? The traffic on the way to the arena." },
      ],
    });
  // What the opponent has been saying.
  if (otone === "trash")
    out.push({
      q: `${opp.surname} says you're ${pick(rng, farewell ? ["finished long before this farewell", "living off old wins", "a name from another era"] : ["a paper tiger", "not on " + (opp.sex === "F" ? "her" : "his") + " level", "a gatekeeper at best", "one punch from retirement"])}. Your response?`,
      answers: [
        { tone: "respect", text: `{He} can say what {he} wants. I'll answer on ${when}.` },
        { tone: "confident", text: "Talk is cheap. I'll make {him} eat those words." },
        { tone: "trash", text: "{He} talks because {he}'s scared, and everyone in this room can see it." },
        { tone: "deflect", text: "I don't read what {he} says. I'm focused on me." },
      ],
    });
  // The stakes. Whose belt it is goes by the bout's weight, not the fighter's own: a champion
  // moving up for a second belt is the challenger there.
  const ps = w.promos[b.promo];
  const div = DIVISIONS[b.div].name.toLowerCase();
  const defending = ps?.champs[b.div] === f.id;
  const interimHeld = ps?.interim[b.div] === f.id;
  const myBelts = beltsOf(w, f).filter((d) => d !== b.div);
  const oppBelts = beltsOf(w, opp).filter((d) => d !== b.div);
  if (b.kind === "bmf")
    out.push({
      q: "The BMF title is on the line. What does that belt mean to you?",
      answers: [
        { tone: "respect", text: "It's the fans' belt. I'll give them a war." },
        { tone: "confident", text: "It means I'm the baddest in the sport, and I'll prove it." },
        { tone: "trash", text: `${opp.surname} isn't a BMF. {He} only talks tough on social media.` },
        { tone: "funny", text: "It means I can't say no to anything for a year." },
      ],
    });
  else if (b.stake === "unify")
    // The champion against the interim champion: whichever side the fighter is on, the fight is for the belt itself.
    out.push(
      defending
        ? {
            q: `${opp.surname} holds the interim belt. On ${when} the two belts become one. Who walks out the champion?`,
            answers: [
              { tone: "respect", text: "{He} earned that belt the hard way. Now we find out who the real champion is." },
              { tone: "confident", text: "There's one champion in this division. {He}'ll find out who it is." },
              { tone: "trash", text: "An interim belt is a placeholder. I'm taking it off {him}." },
              { tone: "deflect", text: "Belts don't fight. I'm focused on beating {him}." },
            ],
          }
        : {
            q: `You hold the interim ${div} belt. Beat ${opp.surname} on ${when} and you're the undisputed champion. What would that mean?`,
            answers: [
              { tone: "respect", text: "Everything. {He}'s the champion until somebody beats {him}, and I want to be the one who does." },
              { tone: "confident", text: "I've been the best in this division for a while. After this nobody can argue." },
              { tone: "trash", text: "{He}'s been keeping my belt warm. I'm collecting it." },
              { tone: "deflect", text: "Undisputed or not, I just want to win the fight." },
            ],
          },
    );
  else if (b.stake === "interim-defence" && interimHeld)
    out.push({
      q: `You're putting the interim belt on the line against ${opp.surname}, with the champion still to come. A risk worth taking?`,
      answers: [
        { tone: "respect", text: "A champion fights whoever's next. Interim or not, I want to earn it." },
        { tone: "confident", text: "It's not a risk. {He}'s a step on the way to the real belt." },
        { tone: "trash", text: "{He} should thank me for the title shot." },
        { tone: "deflect", text: "The promotion makes the fights. I win them." },
      ],
    });
  else if (b.kind === "interim")
    out.push({
      q: b.stake === "interim-defence" ? `${opp.surname} holds the interim belt. Take it on ${when} and the champion is next. What would it mean?` : `This is for the interim ${div} title. Win, and the champion is next. What would it mean?`,
      answers: [
        { tone: "respect", text: "It's a big step. The real belt is the one I want, and this is the way to it." },
        { tone: "confident", text: `Interim on ${when}, undisputed next.` },
        { tone: "trash", text: `It means ${opp.surname} goes back to the queue.` },
        { tone: "funny", text: "An interim belt still looks good on the mantelpiece." },
      ],
    });
  else if (b.kind === "title" && defending && oppBelts.length)
    // A champion from another weight comes for this one.
    out.push({
      q: `${opp.surname} is the ${DIVISIONS[oppBelts[0]].name.toLowerCase()} champion and wants your belt too. Champion against champion: does that change anything?`,
      answers: [
        { tone: "respect", text: "{He}'s earned the right to try. It's the biggest fight there is." },
        { tone: "confident", text: "{He}'s a champion at another weight. This one is mine." },
        { tone: "trash", text: "{He}'s greedy. {He}'ll go home with the belt {he} came with and a loss." },
        { tone: "deflect", text: "A champion or a contender, I prepare the same way." },
      ],
    });
  else if (b.kind === "title" && !defending && myBelts.length)
    // The fighter is the champion at another weight, going after a second belt.
    out.push({
      q: `You're already the ${DIVISIONS[myBelts[0]].name.toLowerCase()} champion. Why risk it all for a second belt?`,
      answers: [
        { tone: "respect", text: "Legacy. I want to be remembered with the best who ever did it." },
        { tone: "confident", text: "Because I can. Two belts, and nobody argues about who's the best." },
        { tone: "trash", text: "{He}'s the easiest champion in the sport. A free belt." },
        { tone: "funny", text: "One belt was getting lonely." },
      ],
    });
  else if (b.kind === "title" && defending)
    out.push({
      q: `You're the champion. ${opp.surname} says your reign ends on ${when}. Does the pressure feel any different?`,
      answers: [
        { tone: "respect", text: "Every challenger brings something new. I respect {him} and I'll be ready." },
        { tone: "confident", text: "Pressure is for the challenger. I'm the champion for a reason." },
        { tone: "trash", text: "{He}'s another name on my list of defences." },
        { tone: "deflect", text: "I don't think about pressure. Just the work." },
      ],
    });
  else if (b.kind === "title" || b.kind === "vacant")
    out.push({
      q: b.kind === "vacant" ? `The ${div} title is vacant, and one of you leaves with it on ${when}. What would the belt mean to you?` : `This is for the ${div} title. What would the belt mean to you?`,
      answers: [
        { tone: "respect", text: "Everything. It's for my family and my team." },
        { tone: "confident", text: "It means I was right all along. It's coming home with me." },
        { tone: "trash", text: `It means ${opp.surname} goes back to being a nobody.` },
        { tone: "funny", text: "It'll look good next to my bed." },
      ],
    });
  else if (b.order === 0 && ev && !farewell)
    out.push({
      q: `You're headlining ${ev.name}. Is this the biggest night of your career?`,
      answers: [
        { tone: "respect", text: "It's an honour. I won't waste it." },
        { tone: "confident", text: "It's the first of many." },
        { tone: "trash", text: "It should have happened a long time ago." },
        { tone: "deflect", text: "It's another fight. Same cage, same work." },
      ],
    });
  // The run they're on, and how the last fight ended (a loss, a knockout, a disqualification...),
  // unless it was against this opponent: the rematch questions have that.
  const lastOut = lastOutQuestion(w, f, opp, b);
  if (lastOut) out.push(lastOut);
  if (f.streak >= 3)
    out.push({
      topic: "run",
      q: `${f.streak} wins in a row. What's changed?`,
      answers: [
        { tone: "respect", text: "My team. We've done the work and it's showing." },
        { tone: "confident", text: "I've figured it out. Nobody in the division can stop me right now." },
        { tone: "trash", text: "Nothing. The others just aren't very good." },
        { tone: "funny", text: "I started eating vegetables." },
      ],
    });
  else if (f.streak <= -2 && !lastOut?.first)
    out.push({
      topic: "run",
      q: `${-f.streak} losses in a row. Is this a must-win?`,
      answers: [
        { tone: "respect", text: "Every fight is a must-win. I know what's at stake." },
        { tone: "confident", text: "It's the start of the next run. Watch." },
        { tone: "trash", text: "Bad luck runs out, and {he}'s the one who pays for it." },
        { tone: "deflect", text: "I'm not thinking about the last two. Just this one." },
      ],
    });
  else if (r.l === 0 && r.w >= 5)
    out.push({
      topic: "run",
      q: `Still unbeaten at ${recordText(f)}. Does the zero weigh on you?`,
      answers: [
        { tone: "respect", text: "The zero goes one day. I just want to be the best I can be." },
        { tone: "confident", text: "It's not going anywhere." },
        { tone: "trash", text: `${opp.surname} is going to be another win on the record.` },
        { tone: "deflect", text: "I don't think about it." },
      ],
    });
  // The cut, the notice.
  const limit = boutLimit(b);
  const over = (f.walk - limit) / limit;
  if (over >= 0.15)
    out.push({
      topic: "weight",
      q: `You walk around at ${Math.round(f.walk)} lb and fight at ${limit}. Is that cut safe?`,
      answers: [
        { tone: "respect", text: "We've got a nutritionist and a plan. It's hard, but it's safe." },
        { tone: "confident", text: "It's the price of being the biggest one in there. I'll make it." },
        { tone: "funny", text: "Ask me after the scale. I'll be in a sauna until then." },
        { tone: "deflect", text: "Ask me again at the weigh-ins." },
      ],
    });
  else if (over >= 0.1)
    out.push({
      topic: "weight",
      q: `You walk around at ${Math.round(f.walk)} lb. How's the cut to ${limit} going?`,
      answers: [
        { tone: "respect", text: "The team has it under control. I'll be on weight." },
        { tone: "confident", text: "I'll be on weight and bigger than {him} on the night." },
        { tone: "trash", text: "Better than {his}. Ask {him} about {his} cut." },
        { tone: "deflect", text: "Ask me again at the weigh-ins." },
      ],
    });
  else if ((opp.walk - limit) / limit >= 0.13)
    out.push({
      topic: "weight",
      q: `${opp.surname} cuts a lot of weight for this one. Will you be the smaller one on the night?`,
      answers: [
        { tone: "respect", text: "Probably. Size isn't everything, and I'll be faster." },
        { tone: "confident", text: "Big cuts mean tired legs. I'll make {him} pay for it late." },
        { tone: "trash", text: "{He}'ll be drained before {he} walks out." },
        { tone: "deflect", text: "I'll worry about my weight, not {his}." },
      ],
    });
  if (b.shortNotice && b.sub === f.id)
    out.push({
      q: `You took this fight on ${b.notice !== undefined ? noticeText(b.notice) : "a few days' notice"}. Smart, or reckless?`,
      answers: [
        { tone: "respect", text: "It's a big chance and I wasn't going to let it pass." },
        { tone: "confident", text: "I'm always in shape. Short notice suits me." },
        { tone: "trash", text: "{He} should be worried. A short camp and I'll still beat {him}." },
        { tone: "deflect", text: "Ask me after the fight." },
      ],
    });
  // Bad blood.
  if (heat >= 25)
    out.push({
      q: "There's real bad blood between you two. Is this personal?",
      answers: [
        { tone: "respect", text: "No. It's business. I respect what {he}'s done." },
        { tone: "confident", text: "It's personal now, and I'm going to settle it." },
        { tone: "trash", text: "I don't like {him}. I'm going to hurt {him}." },
        { tone: "deflect", text: "It's a fight. I'll let it do the talking." },
      ],
    });
  // The styles: one side of the opponent's game, and what the fighter has for it.
  const ost = fightStyle(opp);
  const side = rng.pick(["s", "w", "g"] as const);
  const asked = lowerStart(FIGHT_STYLES[ost[side]].name);
  const grappler = groundScore(f.attrs) > groupScore(f.attrs, "striking");
  out.push(
    side === "s"
      ? {
          q: `${opp.surname} is ${withA(asked)}. Do you want to stand and trade with {him}?`,
          answers: [
            { tone: "respect", text: "{He}'s dangerous on the feet. I'll pick my moments." },
            { tone: "confident", text: grappler ? "I don't have to. I'll take {him} where {he} doesn't want to go." : "I'll beat {him} at {his} own game." },
            { tone: "trash", text: grappler ? "{He} can't stop a takedown. {He}'ll find out early." : "{He}'s never been hit by somebody like me." },
            { tone: "deflect", text: "You'll see on the night." },
          ],
        }
      : side === "w"
        ? {
            q: `${opp.surname} is ${withA(asked)}. What happens when {he} shoots for the takedown?`,
            answers: [
              { tone: "respect", text: "{He}'s a great wrestler. We've wrestled every day of this camp." },
              { tone: "confident", text: grappler ? "Let {him}. I'm happy wherever it goes." : "{He} won't get me down. Simple as that." },
              { tone: "trash", text: "{He}'ll be exhausted by round two. They always are." },
              { tone: "deflect", text: "Ask me after the fight." },
            ],
          }
        : {
            q: `${opp.surname} is ${withA(asked)}. Are you worried about {his} game on the mat?`,
            answers: [
              { tone: "respect", text: "{His} ground game is world class. I won't be careless." },
              { tone: "confident", text: grappler ? "I'm happy to go there with {him}." : "{He} has to get me down first." },
              { tone: "trash", text: grappler ? "My ground game is better than {his}, and {he}'ll find out." : "Jiu-jitsu doesn't work when you're asleep." },
              { tone: "deflect", text: "Wherever it goes, I'm ready for it." },
            ],
          },
  );
  // What comes next: not in a fight for a belt (a unification asked "the title?" of a fight for
  // the title itself), nor of an interim champion, whose next fight is for the belt anyway.
  // On another promotion's night (the Contender Series, Road to UFC) what's next is a UFC contract,
  // asked below, not the home promotion's title.
  const rank = rankOf(w, f);
  if (b.promo === f.promo && rank !== null && rank > 0 && rank <= 10 && !champ && !farewell && !isBeltFight(b) && !isInterim(w, f))
    out.push(b.kind === "eliminator" ? {
      topic: "rank",
      q: "It's a title eliminator: win, and you're next for the belt. Does it feel close?",
      answers: [
        { tone: "respect", text: "Close, but {he}'s in the way and {he}'s dangerous. This one first." },
        { tone: "confident", text: "Win this and the belt is next. That's the plan." },
        { tone: "trash", text: "The champion is watching, and the champion is worried." },
        { tone: "deflect", text: "Ask my manager." },
      ],
    } : {
      topic: "rank",
      q: "Win this, and what's next? The title?",
      answers: [
        { tone: "respect", text: "One fight at a time. This one first." },
        { tone: "confident", text: "Win this and I'm next for the belt. Simple." },
        { tone: "trash", text: "The champion is watching, and the champion is worried." },
        { tone: "deflect", text: "Ask my manager." },
      ],
    });
  // A guest on another promotion's night: the Contender Series hands out contracts, Road to UFC is a bracket.
  if (b.promo === "dwcs")
    out.push({
      first: 1,
      topic: "rank",
      q: "Win and impress, and Dana White hands out a UFC contract. Do you need a finish?",
      answers: [
        { tone: "respect", text: "A win first. If the finish is there, I'll take it." },
        { tone: "confident", text: "I'm not leaving it to the judges. Dana will have to sign me." },
        { tone: "trash", text: "{He}'s the last thing between me and the UFC. Not for long." },
        { tone: "deflect", text: "I just want to perform. The contract is Dana's call." },
      ],
    });
  else if (b.rtu)
    out.push({
      first: 1,
      topic: "rank",
      q: b.rtu.round >= 2 ? "The Road to UFC final: one win from a UFC contract. What would it mean?" : `${b.rtu.round === 0 ? "Three wins" : "Two wins"} from a UFC contract. Can you go all the way?`,
      answers: [
        { tone: "respect", text: "One fight at a time. {He}'s all I'm thinking about." },
        { tone: "confident", text: b.rtu.round >= 2 ? "Everything. And I'm taking it." : "All the way. I came here to win the whole thing." },
        { tone: "trash", text: "{He}'s just the next name on the bracket." },
        { tone: "deflect", text: "Ask me after the fight." },
      ],
    });
  // A champion at home, on someone else's night: the belt isn't on the line, the name is.
  if (b.promo !== f.promo && champ && f.promo)
    out.push({
      first: 1,
      topic: "home-belt",
      q: `You hold the ${PROMOTIONS[f.promo].short} ${DIVISIONS[f.div].name.toLowerCase()} title. Why put your name on the line here?`,
      answers: [
        { tone: "respect", text: "The belt was a step. The UFC was always the goal." },
        { tone: "confident", text: "I've beaten everyone worth beating at home. There's nothing left for me there." },
        { tone: "trash", text: "{He} gets a champion on {his} big night. Bad luck for {him}." },
        { tone: "deflect", text: "The belt can wait. This is the chance." },
      ],
    });
  // Home or away, and the home town itself.
  const town = (s?: string) => (s ?? "").split(",")[0].trim().toLowerCase();
  if (ev && ev.country === f.country && town(ev.city) === town(f.hometown))
    out.push({
      q: `${ev.city} is your home town. The arena will be full of people who knew you before any of this. Pressure, or a boost?`,
      answers: [
        { tone: "respect", text: "Fighting in front of the people I grew up with is a dream." },
        { tone: "confident", text: "My city, my night. Nobody takes that from me." },
        { tone: "trash", text: "{He}'s walking into my town. Bad idea." },
        { tone: "funny", text: "The hard part was the ticket list. My whole street wants in." },
      ],
    });
  else if (ev && ev.country === f.country)
    out.push({
      q: `Fighting at home in ${ev.city}. Pressure, or a boost?`,
      answers: [
        { tone: "respect", text: "It's a dream to fight in front of my people." },
        { tone: "confident", text: "They're going to see something special." },
        { tone: "trash", text: "{He}'s walking into my house. Bad idea." },
        { tone: "funny", text: "The only pressure is finding enough tickets for my family." },
      ],
    });
  else if (ev && ev.country === opp.country)
    out.push({
      q: `${opp.surname} is fighting at home${town(ev.city) === town(opp.hometown) ? `, in ${ev.city}, where ${opp.sex === "F" ? "she" : "he"} grew up` : ""}. A whole arena against you. Bothered?`,
      answers: [
        { tone: "respect", text: "I love it. That's what we do this for." },
        { tone: "confident", text: "I'll quiet them down early." },
        { tone: "trash", text: "They'll be cheering for me by round two." },
        { tone: "deflect", text: "I won't hear them." },
      ],
    });
  const age = ageAt(f.birth, w.day);
  if (age >= 35 && !farewell)
    out.push({
      topic: "age",
      q: `At ${Math.floor(age)}, how many more of these do you have in you?`,
      answers: [
        { tone: "respect", text: "As many as my body lets me. I still love this." },
        { tone: "confident", text: "Age is a number. Watch me on fight night." },
        { tone: "trash", text: "Enough to beat kids like {him}." },
        { tone: "deflect", text: "I'm not thinking about that." },
      ],
    });
  // How the opponent's last fight went, the rest of the story, and small talk if there's room.
  out.push(oppLastQuestion(w, f, opp, b), ...storyQuestions(w, f, opp, b), ...matchupQuestions(w, rng, f, opp, b), ...smallTalk(w, rng, f, opp, b));
  return out;
}

/**
 * The last question: how it ends. The confident answer goes by how the fighter wins (the knockouts,
 * the submissions, the cards), the belt, and what happened the last time they met.
 */
function prediction(w: World, rng: Rng, f: Fighter, b: Bout, opp: Fighter): Q {
  if (b.farewell === f.id)
    return {
      q: "Last prediction of your career?",
      answers: [
        { tone: "respect", text: "However it ends, I'll leave everything I have in there." },
        { tone: "confident", text: "I'm going out with my hand raised. Write it down." },
        { tone: "trash", text: "{He}'s the last name on my record, and it goes in the win column." },
        { tone: "funny", text: "A win, a speech, and the longest holiday of my life." },
      ],
    };
  const r = f.rec;
  const wins = Math.max(1, r.w);
  const ko = r.koW / wins;
  const sub = r.subW / wins;
  const round = ["one", "two", "three"][rng.int(0, Math.min(3, b.rounds) - 1)];
  const series = seriesOf(w, f.id, opp.id, b.day);
  const met = series.fights[series.fights.length - 1];
  const belt = isBeltFight(b);
  const defending = belt && (w.promos[b.promo]?.champs[b.div] === f.id || (b.kind === "bmf" && w.promos[b.promo]?.bmf?.holder === f.id));
  const finish = r.w >= 3 && ko >= 0.45 ? `Knockout, round ${round}.` : r.w >= 3 && sub >= 0.4 ? `Submission, round ${round}.` : null;
  const rn = round === "one" ? 1 : round === "two" ? 2 : 3;
  const generic = pick(rng, ["A finish, inside two rounds.", `I win every round. All ${b.rounds === 5 ? "five" : "three"} of them.`, "A dominant win, however it comes."]);
  const confident =
    met?.won === true
      ? "Same as last time. Maybe quicker."
      : met?.won === false
        ? "Different fight, different result. My hand gets raised."
        : defending
          ? "'And still.' That's what they'll announce on the night."
          : belt
            ? "I leave with the belt. Simple."
            : (finish ?? generic);
  // What the confident call claims, for the press to hold it to after the fight (career/pressbook.ts).
  const claim = confident === finish ? (finish.startsWith("Knockout") ? `ko:${rn}` : `sub:${rn}`) : confident.startsWith("A finish, inside two") ? "fin:2" : "win";
  const trashSub = sub > ko;
  return {
    q: pick(rng, ["Prediction?", "How does it end?", "Give us a prediction.", "Call it. How does this one end?"]),
    answers: [
      { tone: "respect", text: pick(rng, ["I'll win. However it comes, I'm ready.", "A hard fight, and my hand raised at the end.", "It'll be tough. I'll find a way."]) },
      { tone: "confident", text: confident, claim },
      { tone: "trash", text: pick(rng, trashSub ? ["{He} taps, and early.", "{He}'ll be tapping before the crowd sits down."] : ["{He}'s not hearing the bell for round two.", "{He}'ll be looking at the lights before the halfway point."]), claim: trashSub ? "sub:1" : "fin:1" },
      { tone: "funny", text: pick(rng, ["My mum says round one, and she's never wrong.", "A win, then I eat everything in the hotel.", "I win, and then I sleep for a week."]) },
    ],
  };
}

/** Capital first letter. */
function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * One more question after the fight, from the night itself: an upset, a knockdown survived, a
 * bonus, a run of wins, a home crowd, a first fight on this stage; after a loss, what comes next.
 * The night picks it, so two wins don't end on the same question.
 */
function nightQuestion(w: World, rng: Rng, f: Fighter, b: Bout, opp: Fighter, won: boolean): Q {
  const res = b.res;
  if (!res) return null;
  const side = sideOf(b, f);
  // A belt won or lost has its own questions: the dedication, what now.
  if (res.belt?.[side]) return null;
  const ev = w.events[b.ev];
  const home = !!ev && ev.country === f.country;
  const town = home && townOf(ev.city) === townOf(f.hometown) ? ev.city.split(",")[0] : null;
  const pool: NonNullable<Q>[] = [];
  if (won) {
    const mine = b.odds === undefined ? 0.5 : side === "a" ? b.odds : 1 - b.odds;
    if (mine <= 0.35)
      pool.push({
        q: pick(rng, ["Nobody gave you a chance tonight. What do you say to the bookmakers?", "You came in the underdog. Did that drive you?"]),
        answers: [
          { tone: "respect", text: "The odds were fair on paper. {He}'s a great fighter. Tonight was mine." },
          { tone: "confident", text: "I told you all week. Now you know." },
          { tone: "funny", text: "I hope my cousin bet on me this time." },
          { tone: "deflect", text: "I never look at the odds." },
        ],
      });
    const downs = res.stats?.[side === "a" ? 1 : 0]?.kd ?? 0;
    if (downs > 0)
      pool.push({
        q: `${opp.surname} put you down${downs > 1 ? ` ${plural(downs, "time")}` : ""}. What went through your head?`,
        answers: [
          { tone: "respect", text: "That was a real shot, credit to {him}. I just knew I had to get back up." },
          { tone: "confident", text: "I was never out. I knew exactly where I was." },
          { tone: "funny", text: "That I'd better get up before my mum saw it." },
          { tone: "deflect", text: "That's fighting. You get hit, you keep going." },
        ],
      });
    const fotn = !!res.bonus?.includes("fotn");
    if (fotn || res.bonus?.includes(`potn-${side}`))
      pool.push({
        q: fotn ? "Fight of the night. Was it as hard as it looked?" : "That's a performance bonus. What are you spending it on?",
        answers: fotn
          ? [
              { tone: "respect", text: "Harder. {He} brought everything. I'll be sore for a week, and it was worth it." },
              { tone: "confident", text: "Hard, but I was always a step ahead." },
              { tone: "funny", text: "Ask me tomorrow, when I can feel my face." },
              { tone: "deflect", text: "The fans enjoyed it. That's what matters." },
            ]
          : [
              { tone: "respect", text: "My family first. They've waited a long time for this." },
              { tone: "confident", text: "Nothing yet. There's another one coming next time." },
              { tone: "funny", text: "A very large dinner. Tonight." },
              { tone: "deflect", text: "The accountant gets it first." },
            ],
      });
    if (f.streak >= 3)
      pool.push({
        q: pick(rng, [`That's ${f.streak} in a row. How far can this run go?`, `${f.streak} straight wins. Is anyone stopping you?`]),
        answers: [
          { tone: "respect", text: "One fight at a time. The run takes care of itself." },
          { tone: "confident", text: "All the way to the belt." },
          { tone: "trash", text: "Nobody in this division can. Line them up." },
          { tone: "deflect", text: "I'll enjoy tonight first." },
        ],
      });
    if (home)
      pool.push({
        q: town ? `A win at home in ${town}. What did that crowd do for you?` : "A win in front of your own country. What did the crowd do for you?",
        answers: [
          { tone: "respect", text: "I heard every one of them. This one belongs to them." },
          { tone: "confident", text: "They gave me another gear. Nobody beats me here." },
          { tone: "funny", text: "Half of them are my relatives. The other half want tickets next time." },
          { tone: "deflect", text: "It was special. Now I need some sleep." },
        ],
      });
    if (stageFights(w, f, b.promo) === 1)
      pool.push({
        q: `Your first fight in ${the(b.promo)}, and a win. How does it feel?`,
        answers: [
          { tone: "respect", text: "It's a dream. I'm grateful to everyone who got me here." },
          { tone: "confident", text: "Like the first of many." },
          { tone: "funny", text: "Better than the nerves this morning, I can tell you that." },
          { tone: "deflect", text: "It's one win. There's a lot of work left." },
        ],
      });
    if (!pool.length)
      pool.push({
        q: pick(rng, ["Who do you want to thank tonight?", "Who was the first person you thought of when your hand went up?"]),
        answers: [
          { tone: "respect", text: "My coaches, my teammates, my family. Nobody does this alone." },
          { tone: "confident", text: "Myself, for once. I did the work." },
          { tone: "funny", text: "The cook at the hotel. Big night tonight." },
          { tone: "deflect", text: "They know who they are." },
        ],
      });
    return pick(rng, pool);
  }
  if (f.streak <= -2 && ageAt(f.birth, w.day) < 34)
    pool.push({
      q: `That's ${-f.streak} losses in a row. Is it time for changes in the camp?`,
      answers: [
        { tone: "respect", text: "We'll look at everything, me first. Something isn't working." },
        { tone: "confident", text: "No. The camp is right. I need to be better on the night." },
        { tone: "deflect", text: "That's a conversation for the team, not for tonight." },
      ],
    });
  if (home)
    pool.push({
      q: town ? `A loss at home, in ${town}. How hard is that?` : "A loss in front of your own country. How hard is that?",
      answers: [
        { tone: "respect", text: "I'm sorry I couldn't give them the win. They deserved it, and they'll get one." },
        { tone: "confident", text: "I'll be back here, and it'll be different." },
        { tone: "deflect", text: "It hurts. That's all I can say tonight." },
      ],
    });
  if (!pool.length)
    pool.push({
      q: pick(rng, ["Will you take some time off now?", "What's next for you?"]),
      answers: [
        { tone: "respect", text: "Time with my family, then back to the gym. I'll be back." },
        { tone: "confident", text: "Straight back to work. I'll be back sooner than people think." },
        { tone: "deflect", text: "I'll sit down with my team this week." },
      ],
    });
  return pick(rng, pool);
}

/**
 * After the fight. A belt won or kept gets its own question; then how it ended, asked the way the
 * fight ended (a knockout, the corner, an injury, a submission, a disqualification, a close or a
 * wide decision, a no contest, a draw); then what's next.
 */
function postQuestions(w: World, rng: Rng, f: Fighter, b: Bout, opp: Fighter): Q[] {
  const res = b.res;
  if (!res) return [];
  const side = sideOf(b, f);
  const won = res.winner === side;
  const lost = res.winner !== null && !won;
  const out: Q[] = [];
  const d = lowDetail(res.detail);
  const rd = roundWords(res);
  const stopped = res.method === "KO" || res.method === "TKO";
  const hurt = stopped && hurtEnd(res.detail);
  const corner = stopped && /corner/i.test(res.detail);
  const close = res.method === "DEC" && (res.verdict === "split" || res.verdict === "majority");
  const belt = res.belt?.[side] ?? "";
  if (won) {
    if (/^Won the BMF/.test(belt))
      out.push({
        q: "The BMF title is yours. How does it feel?",
        answers: [
          { tone: "respect", text: "It's the fans' belt. I gave them a war, and so did {he}." },
          { tone: "confident", text: "I always knew I was the baddest one out there." },
          { tone: "funny", text: "I'm wearing it to the shops tomorrow." },
          { tone: "deflect", text: "Ask me tomorrow. Tonight I celebrate." },
        ],
      });
    else if (/^Won the interim/.test(belt))
      out.push({
        q: "The interim belt is yours. Is the champion next?",
        answers: [
          { tone: "respect", text: "That's the plan. The real belt is the one I want." },
          { tone: "confident", text: "There's only one champion in this division, and it's going to be me." },
          { tone: "trash", text: "The champion has been hiding. No more." },
          { tone: "deflect", text: "Tonight I enjoy this one." },
        ],
      });
    else if (/^(Won the|Unified)/.test(belt))
      out.push({
        q: /^Unified/.test(belt) ? "One champion, one belt, and it's you. Who do you dedicate it to?" : "You're the champion. Who do you dedicate it to?",
        answers: [
          { tone: "respect", text: "My family and my team. They sacrificed as much as I did." },
          { tone: "confident", text: "Everyone who said I couldn't do it." },
          { tone: "funny", text: "My mum. She's been telling the neighbours for years." },
          { tone: "deflect", text: "I'll take tonight to let it sink in." },
        ],
      });
    else if (/^Defended/.test(belt))
      out.push({
        q: "Another successful defence. How long can you keep this going?",
        answers: [
          { tone: "respect", text: "As long as I keep working. Every challenger makes me better." },
          { tone: "confident", text: "Until there's nobody left." },
          { tone: "trash", text: "Line them up. Nobody in this division can take it." },
          { tone: "funny", text: "Until my knees say no." },
        ],
      });
    if (res.method === "DQ")
      out.push({
        q: `${opp.surname} was disqualified for ${foulWords(res.detail)}. Not the way you wanted to win?`,
        answers: [
          { tone: "respect", text: "Not like that. I hope we can do it again properly." },
          { tone: "confident", text: "I was winning before it happened. The foul came because {he} knew it." },
          { tone: "trash", text: "{He} fouled because {he} couldn't handle it." },
          { tone: "deflect", text: "I need to see the doctor, then I'll watch it back." },
        ],
      });
    else if (hurt)
      out.push({
        q: `It ended on ${hurtWords(res.detail)} in ${rd}. Not the way you wanted to win?`,
        answers: [
          { tone: "respect", text: "Not like that. I wish {him} a quick recovery." },
          { tone: "confident", text: "I was breaking {him} down. It was coming anyway." },
          { tone: "trash", text: "{He} was looking for a way out." },
          { tone: "deflect", text: "A win's a win. I'll take it." },
        ],
      });
    else if (corner)
      out.push({
        q: `${opp.surname}'s corner threw in the towel in ${rd}. The right call?`,
        answers: [
          { tone: "respect", text: "The right call. {He}'s tough, and {he}'ll be back." },
          { tone: "confident", text: "I was going to finish it either way." },
          { tone: "trash", text: "They saved {him} from worse." },
          { tone: "deflect", text: "That's for {his} corner to answer." },
        ],
      });
    else if (stopped)
      out.push({
        q: `${cap(methodPhrase(res.method, res.detail))} in ${rd}. Walk us through it.`,
        answers: [
          { tone: "respect", text: "We saw something in the film and it worked. Credit to my coaches, and to {him}." },
          { tone: "confident", text: "I told you all what would happen." },
          { tone: "funny", text: "I closed my eyes and threw it." },
          { tone: "trash", text: "{He} wasn't ready for that level." },
        ],
      });
    else if (res.method === "SUB")
      out.push({
        q: `${cap(withA(d))} in ${rd}. When did you know you had it?`,
        answers: [
          { tone: "respect", text: "As soon as {he} gave me the position. We drilled it all camp." },
          { tone: "confident", text: "The moment the fight hit the mat." },
          { tone: "funny", text: choke(res.detail) ? "When {his} face changed colour." : "When I heard {him} shout." },
          { tone: "trash", text: "{He} was always going to tap. I just picked the moment." },
        ],
      });
    else if (close)
      out.push({
        q: `A ${res.verdict} decision. Did you think you'd done enough?`,
        answers: [
          { tone: "respect", text: "It was close. {He} deserves a lot of credit. It could have gone either way." },
          { tone: "confident", text: "I won the bigger rounds. I never doubted it." },
          { tone: "trash", text: "Anyone who scored it for {him} needs glasses." },
          { tone: "deflect", text: "A win's a win." },
        ],
      });
    else if (res.cards?.length && res.cards.every(([x, y]) => Math.abs(x - y) >= 3))
      out.push({
        q: "A clean sweep on the cards. Were you hunting the finish?",
        answers: [
          { tone: "respect", text: "I tried. {He}'s tough, and {he} wouldn't go." },
          { tone: "confident", text: "I won every minute. The finish will come next time." },
          { tone: "funny", text: "I wanted to give the judges something to do." },
          { tone: "deflect", text: "A win is a win." },
        ],
      });
    else
      out.push({
        q: "A decision win. How did it feel in there?",
        answers: [
          { tone: "respect", text: "Hard. {He} made me work for every round. Credit to {him}." },
          { tone: "confident", text: "I was in control the whole way." },
          { tone: "funny", text: "Long. My legs are already telling me about it." },
          { tone: "trash", text: "{He} wasn't ready for that level." },
        ],
      });
    out.push(nightQuestion(w, rng, f, b, opp, true));
    const answers: { tone: AnswerTone; text: string; callout?: string }[] = [];
    const ps = f.promo ? w.promos[f.promo] : null;
    const champId = ps?.champs[f.div];
    const champ = champId && champId !== f.id ? w.fighters[champId] : null;
    const rank = rankOf(w, f);
    if (champ && rank !== null && rank <= 5) answers.push({ tone: "confident", text: `${champ.surname}. Give me the belt.`, callout: champ.id });
    for (const t of calloutTargets(w, f).filter((x) => x.id !== opp.id).slice(0, 2)) if (t.id !== champ?.id) answers.push({ tone: "trash", text: rank === 0 ? `${t.surname}. Get in line and I'll see you there.` : `${t.surname}. I want ${t.sex === "F" ? "her" : "him"} next.`, callout: t.id });
    // A champion can go after the champion at the next weight.
    const sf = canCallSuperfight(w, f) ? superfightTarget(w, f) : null;
    if (sf) answers.unshift({ tone: "confident", text: `${sf.t.surname}. Champion against champion, at ${DIVISIONS[sf.div].name.toLowerCase()}. Two belts.`, callout: `super:${sf.t.id}` });
    const holder = w.promos.ufc?.bmf?.holder;
    if (bmfEligible(w, f) && holder && holder !== f.id) answers.push({ tone: "confident", text: `The BMF title. ${w.fighters[holder]?.surname ?? "The holder"}, let's go.`, callout: `bmf:${holder}` });
    answers.push({ tone: "respect", text: "Whoever the promotion wants. I'll be ready." });
    out.push({ q: "Who's next?", answers: answers.slice(0, 4) });
  } else if (lost) {
    if (/^Lost the (interim )?title$/.test(belt))
      out.push({
        q: "You came in the champion and you leave without the belt. What now?",
        answers: [
          { tone: "respect", text: "{He} earned it tonight. I'll be back to take it." },
          { tone: "confident", text: "I want it back. Give me the rematch.", callout: opp.id },
          { tone: "deflect", text: "Time with my family first. Then we'll talk." },
        ],
      });
    if (res.method === "DQ")
      out.push({
        q: `You were disqualified for ${foulWords(res.detail)}. What happened?`,
        answers: [
          { tone: "respect", text: "It was my fault. I apologise to {him} and to the fans." },
          { tone: "confident", text: "It was an accident. I was winning that fight." },
          { tone: "trash", text: "{He} was looking for a way out, and {he} found one." },
          { tone: "deflect", text: "It all happened so fast. I need to see it." },
        ],
      });
    else if (hurt)
      out.push({
        q: `The fight ended on ${hurtWords(res.detail)}. How bad is it?`,
        answers: [
          { tone: "respect", text: "I'll see the doctors. Credit to {him}, {he} was better tonight." },
          { tone: "confident", text: "I'll be back. That wasn't the real fight." },
          { tone: "deflect", text: "I don't know yet. I need the scans." },
        ],
      });
    else if (corner)
      out.push({
        q: `Your corner threw in the towel in ${rd}. Was it the right call?`,
        answers: [
          { tone: "respect", text: "They know me better than anyone. I trust them." },
          { tone: "confident", text: "I wanted to keep going. I'm not done." },
          { tone: "deflect", text: "We'll talk about it as a team." },
        ],
      });
    else if (stopped)
      out.push({
        q: `You were stopped with ${blowWords(res.detail)} in ${rd}. What happened?`,
        answers: [
          { tone: "respect", text: `${opp.surname} caught me clean. No excuses.` },
          { tone: "confident", text: "One shot. I'll be back stronger." },
          { tone: "deflect", text: "I need to watch it back before I say anything." },
        ],
      });
    else if (res.method === "SUB")
      out.push({
        q: `${opp.surname} got ${withA(d)} in ${rd}. What went wrong?`,
        answers: [
          { tone: "respect", text: "{He} was a step ahead on the mat. Back to the gym." },
          { tone: "confident", text: "One mistake, and {he} made me pay. It won't happen again." },
          { tone: "deflect", text: "I need to watch it back." },
        ],
      });
    else if (close)
      out.push({
        q: `A ${res.verdict} decision went against you. Did you think you'd won?`,
        answers: [
          { tone: "respect", text: "It was close. {He} got the nod, fair enough." },
          { tone: "confident", text: "I thought I did enough. I'll be back." },
          { tone: "trash", text: "I won that fight. The judges got it wrong." },
          { tone: "deflect", text: "I need to watch it back." },
        ],
      });
    else
      out.push({
        q: "What happened tonight?",
        answers: [
          { tone: "respect", text: `${opp.surname} was better tonight. No excuses.` },
          { tone: "deflect", text: "I need to watch it back before I say anything." },
          { tone: "confident", text: "One bad night. I'll be back stronger." },
          ...(res.method === "DEC" ? [{ tone: "trash" as AnswerTone, text: "I thought I won. The judges got it wrong." }] : []),
        ],
      });
    out.push(nightQuestion(w, rng, f, b, opp, false));
    const dec = res.method === "DEC";
    const near = close || (dec && res.cards?.some(([x, y]) => Math.abs(x - y) <= 1));
    if (near && !/^Lost the (interim )?title$/.test(belt))
      out.push({
        q: "Do you want the rematch?",
        answers: [
          { tone: "respect", text: "One day. I've got work to do first." },
          { tone: "confident", text: "Run it back. I want it now.", callout: opp.id },
          { tone: "trash", text: "{He} knows {he} didn't win. Give me the rematch.", callout: opp.id },
          { tone: "deflect", text: "I'll talk to my team." },
        ],
      });
    if (ageAt(f.birth, w.day) >= 34 && f.streak <= -2)
      out.push({
        q: "Is this the end of the road?",
        answers: [
          { tone: "respect", text: "I'll sit down with my family and decide." },
          { tone: "confident", text: "No chance. I'm not done." },
          { tone: "deflect", text: "Not tonight. Ask me in a few weeks." },
        ],
      });
  } else if (res.method === "NC") {
    out.push({
      q: /accident/i.test(res.detail) ? "An accidental foul, and it's a no contest. Where do you go from here?" : "A no contest. Where do you go from here?",
      answers: [
        { tone: "respect", text: "Nobody wanted it to end like that. Let's do it again.", callout: opp.id },
        { tone: "confident", text: "I was winning. Run it back.", callout: opp.id },
        { tone: "deflect", text: "I need to see what happened first." },
      ],
    });
  } else {
    out.push({
      q: `A ${/split|majority|technical/.exec(d)?.[0] ?? ""}${/split|majority|technical/.test(d) ? " " : ""}draw. Fair result?`,
      answers: [
        { tone: "respect", text: "Close fight. We'll do it again." },
        { tone: "confident", text: "I thought I did enough.", callout: opp.id },
        { tone: "trash", text: "{He} got gifted a draw. I won that.", callout: opp.id },
      ],
    });
  }
  return out;
}

function shuffle<T>(rng: Rng, a: T[]): T[] {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

function build(rng: Rng, opp: Fighter, list: Q[]): MediaQuestion[] {
  const used = new Set<string>();
  // A reporter named in advance (one who remembers an answer) is in the room first.
  for (const q of list) if (q?.who) used.add(q.who);
  return list.filter((q): q is NonNullable<Q> => !!q).map((q) => {
    let who = pick(rng, REPORTERS);
    for (let k = 0; k < 4 && used.has(who); k++) who = pick(rng, REPORTERS);
    // The draw still happens, so the questions after it come out as they did: each reporter writes for one outlet.
    pick(rng, OUTLETS);
    if (q.who) who = q.who;
    else used.add(who);
    const back = q.topic === "memo" || q.topic === "prediction-back" || q.topic === "called-it";
    return { who, outlet: outletOf(who), q: pro(q.q, opp), answers: q.answers.map((a) => ({ ...a, text: pro(a.text, opp) })), ...(back ? { back } : {}) };
  });
}

/** The outlet a reporter writes for: always the same one. */
export function outletOf(who: string): string {
  const k = REPORTERS.indexOf(who);
  return OUTLETS[(k >= 0 ? k : who.length) % OUTLETS.length];
}

export function sessionsOf(w: World): MediaSession[] {
  return (w.career.media = w.career.media ?? []);
}

export function sessionById(w: World, id: string): MediaSession | undefined {
  return w.career.media?.find((s) => s.id === id);
}

/** Open a press session for a fighter and a bout. */
export function startSession(w: World, rng: Rng, f: Fighter, b: Bout, kind: MediaKind): MediaSession {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const otone = oppTone(w, rng, opp, f);
  let qs: Q[];
  if (kind === "postfight") qs = b.farewell === f.id ? farewellPost(w, f, b, opp) : [calledIt(w, f, b), ...postQuestions(w, rng, f, b, opp)];
  else {
    const pool = shuffle(rng, preQuestions(w, rng, f, b, opp, otone).filter(Boolean));
    // The farewell, the history between them, the opponent's words and how the last fight ended get
    // asked about first; small talk only if there's room; one question per topic; a prediction always ends it.
    // The press remember: a question this fighter heard word for word in the last three sessions
    // before a fight goes to the back of the queue, behind the small talk.
    const heard = new Set(sessionsOf(w).filter((x) => x.fighter === f.id && x.kind !== "postfight").slice(-3).flatMap((x) => x.questions.map((q) => q.q)));
    const lead = (q: Q) => (q?.first ?? (q?.q.startsWith(opp.surname + " says") ? 1 : 0)) - (q && heard.has(pro(q.q, opp)) ? 1.5 : 0);
    pool.sort((x, y) => lead(y) - lead(x));
    const topics = new Set<string>();
    const asked = pool.filter((q) => !q?.topic || (!topics.has(q.topic) && !!topics.add(q.topic)));
    // A farewell gets one more: it is the last time the press have the fighter.
    // The press remember: a prediction that missed, an answer a reporter wrote down (career/pressbook.ts).
    const back = b.farewell === f.id ? [] : comebackQuestions(w, f, opp, b);
    qs = [...back, ...asked.slice(0, Math.max(1, (kind === "presser" ? 4 : 3) + (b.farewell === f.id ? 1 : 0) - back.length)), prediction(w, rng, f, b, opp)];
  }
  const s: MediaSession = {
    id: nextId(w, "ms"),
    kind,
    fighter: f.id,
    bout: b.id,
    opp: opp.id,
    day: w.day,
    // "Rountree Jr." at the end of a sentence has its stop already.
    questions: build(rng, opp, qs).map((q) => ({ ...q, q: tidyText(q.q), answers: q.answers.map((a) => ({ ...a, text: tidyText(a.text) })) })),
    oppLines: oppLinesFor(rng, opp, f, otone, kind, seriesOf(w, opp.id, f.id, b.day).fights.slice(-1)[0]?.won),
    done: false,
    pop: 0,
    heat: 0,
    prep: 0,
    fine: 0,
    room: 50,
  };
  yourReporter(w, f, s, outletOf);
  if (kind === "presser" && b.farewell !== f.id) s.questions.push(faceQuestion(w, s, opp));
  const list = sessionsOf(w);
  list.push(s);
  // Keep the open ones and the last few finished.
  while (list.length > 14) {
    const k = list.findIndex((x) => x.done);
    list.splice(k >= 0 ? k : 0, 1);
  }
  return s;
}

export const KIND_NAME: Record<MediaKind, string> = { presser: "Press conference", mediaday: "Media day", postfight: "Post-fight press conference" };

/** Daily: the press conference for a big fight, five or six weeks out. */
export function pressDaily(w: World, rng: Rng): void {
  void rng;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f?.booked) continue;
    const b = w.bouts[f.booked];
    if (!b || b.status !== "booked" || b.pending) continue;
    const days = b.day - w.day;
    if (days < 26 || days > 42 || !bigFight(w, b)) continue;
    if (w.inbox.some((m) => m.kind === "media" && m.ref === b.id && m.fighter === f.id && m.data?.kind === "presser")) continue;
    const ev = w.events[b.ev];
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const hype = fightHype(w, b);
    notify(w, {
      kind: "media",
      fighter: f.id,
      ref: b.id,
      from: `${PROMOTIONS[b.promo].short} media team`,
      subject: `Press conference: ${f.surname} vs ${opp.surname}${billNo(w, b)}`,
      body: `${The(b.promo)} is selling ${ev?.name ?? "the event"} with a press conference ${ev ? `in ${ev.city}` : ""}, ${plural(days, "day")} before the fight. ${opp.surname} will be there. The press will ask about the fight, the run you're on and whatever ${opp.surname} has been saying. Skipping it costs a fine and the promotion remembers.`,
      needs: true,
      actions: [
        { id: "press:go", label: "Go to the press conference", primary: true, hint: `${opp.surname} is on the same stage. What's said there sells the fight.` },
        { id: "press:skip", label: "Skip it", danger: true, hint: "A fine, and the promotion remembers." },
      ],
      facts: [
        { k: "Event", v: `${ev?.name ?? "?"}, ${fmtDate(b.day)}` },
        { k: "Opponent", v: `${fullName(opp)} (${recordText(opp)})` },
        { k: "Fight hype", v: `${hype} · ${hypeLabel(hype)}` },
        { k: "Heat", v: heatOf(w, f.id, opp.id) ? `${heatOf(w, f.id, opp.id)} of 100` : "None yet" },
        { k: "Skipping", v: `${money(tierFine(b))} fine`, tone: "warn" },
      ],
      data: { kind: "presser", bout: b.id },
    });
  }
}

/** The session behind a press message, opened the first time it's asked for. */
export function openSession(w: World, m: Message): MediaSession | null {
  const kind = m.data?.kind as MediaKind | undefined;
  const b = m.ref ? w.bouts[m.ref] : undefined;
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  if (!kind || !b || !f) return null;
  const sid = m.data?.session as string | undefined;
  const have = sid ? sessionById(w, sid) : undefined;
  if (have) return have;
  const s = withRng(w, (rng) => startSession(w, rng, f, b, kind));
  s.msg = m.id;
  m.data = { ...(m.data ?? {}), session: s.id };
  touch(w);
  return s;
}

/** What an answer weighs beside an ordinary question's: a second question half, the face-off a little more. */
const weightOf = (q: MediaQuestion): number => (q.follow === "face" ? 0.7 : q.follow ? 0.5 : 1);

/** Answer one question. Returns the room's reaction or the opponent's comeback; a second question may come of it (story/press.ts). */
export function answerQuestion(w: World, s: MediaSession, qi: number, ai: number): string {
  const q = s.questions[qi];
  const f = w.fighters[s.fighter];
  const opp = w.fighters[s.opp];
  if (!q || q.picked !== undefined || !f || !opp || s.done) return "";
  const a = q.answers[ai];
  if (!a) return "";
  q.picked = ai;
  const n = Math.max(2, s.questions.filter((x) => !x.follow).length);
  const mul = weightOf(q);
  const per = (2.5 / n) * mul;
  const tm = stageMul(f);
  const fx: Record<AnswerTone, [number, number, number]> = {
    respect: [0.35, -3, 0.012],
    confident: [0.75, 2, 0.006],
    trash: [0.8 + f.pers.controversy / 20, 8, f.pers.temperament >= 11 ? 0.004 : -0.012],
    funny: [0.9, 0, 0.004],
    deflect: [0.05, -1, 0.01],
  };
  const [p, h, pr] = fx[a.tone];
  s.pop += p * per * tm * (s.kind === "postfight" ? 1.2 : 1);
  s.heat += h * mul * (s.kind === "postfight" ? 0.6 : 1);
  s.prep += pr * per;
  s.room = roomAfter(s, a.tone);
  const reply = followReply(w, s, q, a) ?? withRng(w, (rng) => {
    const theirs = s.oppLines.length > 1 ? "trash" : "calm";
    if (s.kind === "postfight") {
      if (a.tone === "funny") return "The room laughs.";
      if (a.tone === "trash") return "That one will be all over the internet by morning.";
      if (a.callout) return "The cameras swing to the front row. The matchmaker is listening.";
      return pick(rng, ["The room nods along.", "A few claps from the back.", "The journalist moves on."]);
    }
    if (a.tone === "trash") return theirs === "trash" || opp.pers.temperament < 10 ? `${opp.surname} grabs the microphone: "${pick(rng, ["Keep talking. It only makes it sweeter.", "Say that to my face on fight night.", "You'll be quiet soon enough."])}"` : `${opp.surname} just smiles and shakes ${opp.sex === "F" ? "her" : "his"} head.`;
    if (a.tone === "funny") return "The room laughs. Even the security guys.";
    if (a.tone === "respect") return `${opp.surname} nods.`;
    if (a.tone === "confident") return pick(rng, ["A cheer from the fans at the back.", `${opp.surname} smirks.`, "The headline writes itself."]);
    return "The journalist moves on.";
  });
  q.reply = reply;
  const next = pressOn(w, s, qi);
  if (next) s.questions.splice(qi + 1, 0, next);
  // The other corner at the microphone is the room's answer: one of them is enough.
  if (next?.follow === "opp") q.reply = undefined;
  touch(w);
  return reply;
}

export function sessionComplete(s: MediaSession): boolean {
  return s.questions.every((q) => q.picked !== undefined);
}

function closeMsg(w: World, s: MediaSession, done: string): void {
  const m = s.msg ? w.inbox.find((x) => x.id === s.msg) : undefined;
  if (m) {
    m.done = done;
    m.needs = false;
    m.read = true;
  }
}

/** Wrap up: apply what was said, the face-off at the end, and close the message. */
export function finishSession(w: World, s: MediaSession): string {
  if (s.done) return s.summary ?? "";
  const f = w.fighters[s.fighter];
  const opp = w.fighters[s.opp];
  const b = w.bouts[s.bout];
  if (!f || !opp || !b) return "";
  const side = sideOf(b, f);
  const ev = w.events[b.ev];
  const tones = s.questions.filter((q) => !q.follow).map((q) => (q.picked !== undefined ? q.answers[q.picked].tone : "deflect"));
  const face = s.questions.find((q) => q.follow === "face" && q.picked !== undefined);
  const nose = face?.answers[face.picked!].tone;
  // The second questions count half, and leaning in at the face-off more than any of them.
  const trash = s.questions.reduce((sum, q) => sum + (q.picked !== undefined && q.answers[q.picked].tone === "trash" ? (q.follow === "face" ? 1.5 : weightOf(q)) : 0), 0);
  const parts: string[] = [];
  withRng(w, (rng) => {
    // A press conference that gets heated can end in a shoving match.
    if (s.kind !== "postfight" && trash >= 1) {
      const p = clamp(trash * 0.12 + (f.pers.temperament < 9 ? 0.1 : 0) + (heatOf(w, f.id, opp.id) >= 50 ? 0.1 : 0) + (s.oppLines.length > 1 ? 0.06 : 0) - 0.05, 0, 0.6) * (nose === "respect" || nose === "funny" ? 0.3 : 1);
      if (rng.chance(p)) {
        s.scuffle = true;
        s.fine = Math.round(prSoften(w, f, tierFine(b)) / 50) * 50;
        s.pop += 1 * stageMul(f);
        s.heat += 10;
        if (w.career.mode === "fighter") ledger(w, { amount: -s.fine, what: `Fined after the ${KIND_NAME[s.kind].toLowerCase()} scuffle`, cat: "fine", fighter: f.id });
        parts.push(`It boils over at the face-off: shoving, security in between, and ${withA(money(s.fine))} fine.`);
        const tier = PROMOTIONS[b.promo].tier;
        if (tier === "major" || tier === "league") addNews(w, { kind: "booking", promo: b.promo, ev: b.ev, fighters: [f.id, opp.id], text: `Tempers flare at the ${ev?.name ?? ""} ${KIND_NAME[s.kind].toLowerCase()}: ${fullName(f)} and ${fullName(opp)} have to be separated.` });
      }
    }
    // A name called out after the fight.
    if (s.kind === "postfight") {
      for (const q of s.questions) {
        const a = q.picked !== undefined ? q.answers[q.picked] : undefined;
        if (!a?.callout) continue;
        if (a.callout.startsWith("super:")) {
          const r = callSuperfight(w, f);
          if (r) parts.push(r);
          continue;
        }
        const bmf = a.callout.startsWith("bmf:");
        const t = w.fighters[bmf ? a.callout.slice(4) : a.callout];
        if (t && t.id !== f.id) {
          const r = callOut(w, rng, f, t, a.tone === "trash" ? "trash" : "callout", { viaTalk: true, asBmf: bmf });
          parts.push(r.reply);
        }
      }
    }
  });
  const last = s.kind === "postfight" && b.farewell === f.id;
  if (last) s.heat = 0;
  // A room that was with you writes more of it, and one you lost writes less.
  s.pop += roomWorth(s) * stageMul(f);
  reporterFelt(w, f, s);
  const gained = addPop(f, prPop(w, f, s.pop));
  afterSession(w, s);
  const heat = s.heat ? addHeat(w, f, opp, s.heat, `${KIND_NAME[s.kind]}${ev ? `, ${ev.name}` : ""}`) : heatOf(w, f.id, opp.id);
  if (s.kind !== "postfight") {
    b.mprep = { ...(b.mprep ?? {}), [side]: clamp((b.mprep?.[side] ?? 0) + s.prep, -0.06, 0.06) };
    if (s.kind === "mediaday") {
      const media = trash >= 1 ? "trash" : tones.filter((t) => t === "confident" || t === "funny").length >= tones.length / 2 ? "confident" : "respect";
      b.media = { ...(b.media ?? {}), [side]: media };
      const ot = s.oppLines.length > 1 ? "trash" : s.oppLines.length ? "confident" : "respect";
      if (!b.media[side === "a" ? "b" : "a"]) b.media = { ...b.media, [side === "a" ? "b" : "a"]: ot };
    }
  }
  // The line people will remember.
  const best = s.questions.map((q) => (q.picked !== undefined ? q.answers[q.picked] : null)).find((a) => a && !a.act && (a.tone === "trash" || a.tone === "funny" || a.callout)) ?? (s.questions[0].picked !== undefined ? s.questions[0].answers[s.questions[0].picked] : null);
  if (best) addMoment(w, f, "press", `${KIND_NAME[s.kind]}${ev ? `, ${ev.name}` : ""}: "${best.text}"`, opp.id);
  const mood = s.prep > 0.008 ? "focused" : s.prep < -0.004 ? "wound up" : "settled";
  s.summary = [Math.abs(gained) < 0.05 ? "Popularity unchanged." : `Popularity ${gained >= 0 ? "+" : ""}${gained.toFixed(1)}.`, last ? `The last words of the career, and the sport hears them.` : `Heat with ${opp.surname}: ${heat}.`, s.kind !== "postfight" ? `${w.career.mode === "manager" ? `${f.surname} leaves` : "You leave"} ${mood}.` : "", ...parts].filter(Boolean).join(" ");
  s.heads = headlines(w, s, OUTLETS);
  s.done = true;
  closeMsg(w, s, s.summary);
  touch(w);
  return s.summary;
}

/** Walk out of the room: the questions left go unanswered (career/pressbook.ts walkOutEffects). */
export function walkOut(w: World, s: MediaSession): string {
  if (s.done) return s.summary ?? "";
  const said = walkOutEffects(w, s);
  const sum = finishSession(w, s);
  s.summary = `Walked out. ${said} ${sum}`;
  closeMsg(w, s, s.summary);
  return s.summary;
}

/** Skip it: a fine (none after a fight) and the fans notice. */
export function skipSession(w: World, m: Message): string {
  const b = m.ref ? w.bouts[m.ref] : undefined;
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const kind = m.data?.kind as MediaKind | undefined;
  if (!b || !f || !kind) return "";
  const sid = m.data?.session as string | undefined;
  const s = sid ? sessionById(w, sid) : undefined;
  if (s) {
    s.done = true;
    s.skipped = true;
    s.summary = "Skipped.";
  }
  if (kind === "postfight") return "You skip the press conference.";
  const fine = kind === "presser" ? tierFine(b) : Math.round(tierFine(b) / 2);
  addPop(f, -0.5 * stageMul(f));
  if (w.career.mode === "fighter") ledger(w, { amount: -fine, what: `Fined for missing the ${KIND_NAME[kind].toLowerCase()}`, cat: "fine", fighter: f.id });
  if (kind === "mediaday") b.media = { ...(b.media ?? {}), [sideOf(b, f)]: "skip" };
  return `You skip the ${KIND_NAME[kind].toLowerCase()}. The promotion fines ${money(fine)}${kind === "mediaday" ? "; the extra rest helps" : ""}.`;
}

/** For the checks and the 'answer for me' path: play a session the way the fighter talks. */
export function autoPlay(w: World, m: Message): string {
  const s = openSession(w, m);
  if (!s) return "";
  const style = w.career.fc[s.fighter]?.mediaStyle ?? "confident";
  const want: AnswerTone = style === "humble" ? "respect" : style === "trash" ? "trash" : "confident";
  // An answer can bring another question: until there are none.
  for (let i = 0; i < s.questions.length; i++) {
    const q = s.questions[i];
    if (q.picked !== undefined) continue;
    const k = q.answers.findIndex((a) => a.tone === want);
    answerQuestion(w, s, i, k >= 0 ? k : 0);
  }
  return finishSession(w, s);
}

/** The last press conference: after the farewell, win or lose, on any stage. */
export function offerFarewellPress(w: World, f: Fighter, b: Bout): void {
  if (!b.res) return;
  const won = b.res.winner === sideOf(b, f);
  const lost = b.res.winner !== null && !won;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  notify(w, {
    kind: "media",
    fighter: f.id,
    ref: b.id,
    from: `${PROMOTIONS[b.promo].short} media team`,
    subject: "The last press conference",
    body: `${won ? `The win over ${opp.surname} was the last one` : lost ? `The loss to ${opp.surname} was the last fight` : "That was the last fight"}, and the gloves stay in the cage. The press want a few words on the career, the people behind it and what comes after. You don't have to go.`,
    actions: [
      { id: "press:go", label: "Say goodbye", primary: true, hint: "Your own last words on the career: what it was, who it was for, and what you're proudest of." },
      { id: "press:skip", label: "Leave it to the fight", hint: "No press. The night says it for you." },
    ],
    data: { kind: "postfight", bout: b.id },
  });
}

/** The post-fight press conference: offered after the big fights. */
export function offerPostFight(w: World, f: Fighter, b: Bout): void {
  const tier = PROMOTIONS[b.promo].tier;
  if (!(tier === "major" || tier === "league" || bigFight(w, b))) return;
  if (!b.res) return;
  const won = b.res.winner === sideOf(b, f);
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  notify(w, {
    kind: "media",
    fighter: f.id,
    ref: b.id,
    from: `${PROMOTIONS[b.promo].short} media team`,
    subject: `Post-fight press conference${won ? "" : ": after the loss"}`,
    body: won ? `The press want to hear about the win over ${opp.surname}, and who's next.` : `The press want to hear from you after the loss to ${opp.surname}. You don't have to go.`,
    actions: [
      { id: "press:go", label: "Talk to the press", primary: true, hint: won ? "The win told in your words, and a name for the next one." : "Your side of it, on the record." },
      { id: "press:skip", label: "Skip it", hint: "Nothing changes." },
    ],
    data: { kind: "postfight", bout: b.id },
  });
}
