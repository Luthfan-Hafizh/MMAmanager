// After the fight: the report, the money, the doctors, and the next step.

import { gradeFacts, gradePlan, habitOf } from "./intel";
import { campReport, reportScore } from "./scout";
import { techAfterFight } from "./techniques";
import { nemesisAfterFight } from "./circle";
import { signatureAfterFight } from "./arc";
import type { Rng } from "../core/rng";
import { clock, fmtDate } from "../core/time";
import { money, nth, ordinal, plural, WithA } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, The } from "../data/promotions";
import { ovr } from "../model/attributes";
import type { Bout, Fact, Fighter, Reign, World } from "../model/types";
import { hitsTheChin, methodPhrase, roundWords, type FightOutcome } from "../engine/sim";
import { beltsOf, beltsText, fullName, rankOf, titleWeights, weightsText } from "../world/core";
import { notify } from "./inbox";
import { headlinerBonus, payPurse } from "./money";
import { achievementText, checkAchievements, grantQuiet } from "./achievements";
import { clearCallout, offerMicrophone } from "./fightweek";
import { offerFarewellPress, offerPostFight } from "./media";
import { addHeat, addMoment, addPop, heatOf, REAL_RIVALRY, rivalry, seriesOf, stageMul } from "./rivals";
import { boutLimit } from "./shortnotice";
import { neckWork } from "./training";
import { beltNote, currentReign } from "../world/belts";
import { DEFENCE_GAP } from "../world/matchmaking";
import { adjustRapport } from "./promoter";
import { offerTwoBelts } from "./superfight";
import { askReign } from "./reign";
import { chinKOs, earnSignature, SIGNATURES } from "../world/traits";
import { isBeltFight } from "../world/belts";
import { jobAfterFight } from "./job";
import { headCoachOf } from "./staff";
import { moraleShift, teamTrust } from "./trust";
import { askRaises } from "./raises";
import { keepWhy, whyFor } from "./why";
import { settleRead } from "./coachread";
import { pressAfterWin } from "../story/standing";
import { cutOf } from "./share";
import { youOr } from "./clientwords";

/** What a fight did to the player's belt, told in the result message, and the promotion's own word for a belt newly won. */
interface BeltOutcome {
  subject: string;
  lead: string;
  facts: Fact[];
  promo?: { subject: string; body: string; facts: Fact[] };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const defences = (n: number) => `${n} defence${n === 1 ? "" : "s"}`;

/** The reign that ended in this fight. */
function endedHere(w: World, b: Bout, id: string, interim: boolean): Reign | undefined {
  const ps = w.promos[b.promo];
  for (let k = ps.reigns.length - 1; k >= 0; k--) {
    const r = ps.reigns[k];
    if (r.fighter === id && r.div === b.div && !!r.interim === interim && r.lost === b.day) return r;
  }
  return undefined;
}

/** The promotion's message to a new champion: what the belt asks of them now. */
function newChampion(w: World, b: Bout, f: Fighter, opp: Fighter): NonNullable<BeltOutcome["promo"]> {
  const p = PROMOTIONS[b.promo];
  const div = DIVISIONS[b.div].name.toLowerCase();
  const ev = w.events[b.ev];
  const months = Math.round((DEFENCE_GAP[p.tier] ?? 120) / 30.4);
  return {
    subject: `${p.short} ${div} champion`,
    body: `You're the new ${p.short} ${div} champion${ev ? `, crowned at ${ev.name}` : ""}. From here every fight at ${div} is for the belt: the matchmaker books a defence against the top contender about every ${plural(months, "month")}, unless the champion's plan asks for more or fewer, and turning down two in a row costs the title.`,
    facts: [
      { k: "Belt", v: `${p.short} ${DIVISIONS[b.div].name}`, tone: "good" },
      { k: "Won", v: `${fmtDate(b.day)}${ev ? `, ${ev.name}` : ""}` },
      { k: "Beat", v: fullName(opp) },
      { k: "First defence", v: `In about ${plural(months, "month")}` },
    ],
  };
}

function beltOutcome(w: World, b: Bout, f: Fighter, opp: Fighter, how: string, when: string, oppRank: number | null | undefined): BeltOutcome | null {
  const note = beltNote(b, f.id);
  if (!note) return null;
  const p = PROMOTIONS[b.promo];
  const ps = w.promos[b.promo];
  const div = DIVISIONS[b.div].name.toLowerCase();
  const title = `${p.short} ${div} title`;
  const ev = w.events[b.ev];
  const by = `by ${how}${when ? ` ${when}` : ""}${ev ? ` at ${ev.name}` : ""}`;
  const them = fullName(opp);
  const ranked = oppRank ? `${them} (#${oppRank})` : them;
  const reign = currentReign(w, b.promo, b.div, f.id);
  const since: Fact[] = reign ? [{ k: "Champion since", v: fmtDate(reign.won) }] : [];
  const count = (r?: Reign) => Math.max(1, r?.defenses ?? 1);
  const own = w.career.mode === "fighter";
  const who = youOr(w, f);
  if (note.startsWith("Defended the title")) {
    const d = count(reign);
    return {
      subject: `${cap(nth(d))} title defence: beat ${them}`,
      lead: `${who} kept the ${title}, beating ${ranked} ${by}.${reign ? ` That's the ${nth(d)} defence of a reign that began on ${fmtDate(reign.won)}.` : ""}`,
      facts: [{ k: "Belt", v: `Retained · ${ordinal(d)} defence`, tone: "good" }, ...since],
    };
  }
  if (note === "Unified the titles") {
    if (reign && reign.won < b.day) {
      // The champion beat the interim champion: one belt again, and it counts as a defence.
      const d = count(reign);
      return {
        subject: `Unified the titles: beat ${them}`,
        lead: `${who} beat the interim champion, ${them}, ${by}: one ${div} champion again, and it's ${own ? "you" : f.surname}. It counts as the ${nth(d)} defence.`,
        facts: [{ k: "Belt", v: `Unified · ${ordinal(d)} defence`, tone: "good" }, ...since],
      };
    }
    return {
      subject: `Undisputed champion: beat ${them}`,
      lead: `${who} beat the champion, ${them}, ${by}: from interim champion to the undisputed ${p.short} ${div} champion.`,
      facts: [{ k: "Belt", v: "Unified: the undisputed champion", tone: "good" }],
      promo: newChampion(w, b, f, opp),
    };
  }
  if (note === "Won the title" || note === "Won the vacant title") {
    const vacant = note === "Won the vacant title";
    // A second belt at another weight: the double champion.
    // A belt at a second weight: the double champion, holding both or not.
    const divs = titleWeights(w, f, b.promo);
    const firstHere = w.promos[b.promo].reigns.filter((r) => r.fighter === f.id && !r.interim && r.div === b.div).length === 1;
    const double = divs.length >= 2 && firstHere;
    const both = beltsOf(w, f).length >= 2;
    const dbl = !double ? "" : both
      ? ` ${own ? "You now hold" : `${f.surname} now holds`} the ${p.short} ${beltsText(w, f)} at the same time: a double champion, which only the very best have ever been.`
      : ` ${WithA(p.short)} champion at ${weightsText(divs)}: ${own ? "you're" : `${f.surname} is`} a double champion, a two-weight world champion, which only the very best have ever been.`;
    return {
      subject: double ? `Double champion: beat ${them}` : `${vacant ? "Won the vacant title" : "Won the title"}: beat ${them}`,
      lead: (vacant ? `${who} beat ${ranked} ${by} for the vacant ${title}: ${own ? "you're" : `${f.surname} is`} the champion.` : `${who} beat the champion, ${them}, ${by}, and ${own ? "you're" : "is"} the new ${p.short} ${div} champion.`) + dbl,
      facts: [{ k: "Belt", v: vacant ? "Won the vacant title" : "Won the title", tone: "good" }, ...(double ? [{ k: both ? "Belts held" : "Champion at", v: `Double champion: ${both ? beltsText(w, f) : weightsText(divs)}`, tone: "good" as const }] : [])],
      promo: newChampion(w, b, f, opp),
    };
  }
  if (note === "Won the interim title") {
    return {
      subject: `Interim champion: beat ${them}`,
      lead: `${who} beat ${ranked} ${by} for the interim ${title}.`,
      facts: [{ k: "Belt", v: "Won the interim title", tone: "good" }],
    };
  }
  if (note === "Defended the interim title") {
    const d = count(currentReign(w, b.promo, b.div, f.id, true));
    return {
      subject: `Interim title defence: beat ${them}`,
      lead: `${who} kept the interim ${title}, beating ${ranked} ${by}${d > 1 ? `: the ${nth(d)} interim defence` : ""}. The unification with the champion is still to come.`,
      facts: [{ k: "Belt", v: `Interim title retained${d > 1 ? ` · ${ordinal(d)} defence` : ""}`, tone: "good" }],
    };
  }
  if (note === "Lost the title shot") {
    return {
      subject: `Defeat to ${them} in the title fight`,
      lead: `${who} came up short against the champion: ${them} won ${by} and keeps the ${title}.`,
      facts: [{ k: "Belt", v: "Title shot lost", tone: "bad" }],
    };
  }
  if (note === "Lost the title" || note.startsWith("Lost the title:")) {
    const old = endedHere(w, b, f.id, false);
    const months = old ? Math.max(1, Math.round((b.day - old.won) / 30.4)) : 0;
    const clause = note.includes("rematch clause");
    const rematch = clause || ps.contender[b.div] === f.id;
    // A champion of two weights has the other belt still.
    const still = beltsOf(w, f);
    const next = still.length
      ? ` ${own ? "You're" : `${f.surname} is`} still the ${weightsText(still)} champion.`
      : clause ? " The rematch clause holds: the next fight is for the belt." : rematch ? " The promotion wants the immediate rematch." : old && old.defenses === 0 ? " Without a defence on the record there's no immediate rematch: back to the contenders." : " No immediate rematch: back to the contenders.";
    return {
      subject: `Lost the title to ${them}`,
      lead: `${who} lost the ${title} to ${them} ${by}.${old ? ` The reign lasted ${months} month${months === 1 ? "" : "s"}, with ${defences(old.defenses)}.` : ""}${next}`,
      facts: [
        { k: "Belt", v: "Lost the title", tone: "bad" },
        ...(old ? [{ k: "The reign", v: `${fmtDate(old.won)} to ${fmtDate(b.day)}, ${defences(old.defenses)}` }] : []),
        ...(still.length ? [{ k: "Still holds", v: `The ${beltsText(w, f)}`, tone: "good" as const }] : rematch ? [{ k: "Next", v: "The rematch", tone: "good" as const }] : []),
      ],
    };
  }
  if (note === "Lost the interim title") {
    return {
      subject: `Lost the interim title to ${them}`,
      lead: `${who} lost ${b.stake === "unify" ? "the unification" : "the interim title"} to ${them} ${by}, and the interim belt goes with it.`,
      facts: [{ k: "Belt", v: "Lost the interim title", tone: "bad" }],
    };
  }
  if (note.startsWith("Kept the title")) {
    return {
      subject: `${note.includes("draw") ? "Draw" : "No contest"} with ${them}: the belt stays`,
      lead: `${cap(how)} with ${them}${ev ? ` at ${ev.name}` : ""}: ${own ? "you keep" : `${f.surname} keeps`} the ${title}${ps.contender[b.div] === opp.id ? ", and the promotion wants the rematch" : ""}.`,
      facts: [{ k: "Belt", v: note.includes("draw") ? "Kept (draw)" : "Kept (no contest)", tone: "warn" }, ...since],
    };
  }
  if (note.startsWith("Missed weight")) {
    return {
      subject: `Victory over ${them}, but no belt`,
      lead: `${who} beat ${them} ${by}, but missed weight and could not win the ${title}.`,
      facts: [{ k: "Belt", v: "Not eligible: missed weight", tone: "warn" }],
    };
  }
  if (note === "Won the BMF title") return { subject: `The BMF title: beat ${them}`, lead: `${who} beat ${them} ${by} and took the BMF title.`, facts: [{ k: "Belt", v: "Won the BMF title", tone: "good" }] };
  if (note === "Defended the BMF title") return { subject: `Still the BMF: beat ${them}`, lead: `${who} beat ${them} ${by} and kept the BMF title.`, facts: [{ k: "Belt", v: "Kept the BMF title", tone: "good" }] };
  if (note === "Lost the BMF title") return { subject: `Lost the BMF title to ${them}`, lead: `${who} lost the BMF title to ${them} ${by}.`, facts: [{ k: "Belt", v: "Lost the BMF title", tone: "bad" }] };
  if (note.startsWith("Kept the BMF title")) return { subject: `Draw with ${them}: still the BMF`, lead: `${cap(how)} with ${them}: the BMF title stays with ${own ? "you" : f.surname}.`, facts: [{ k: "Belt", v: "Kept the BMF title (draw)", tone: "warn" }] };
  return null;
}

export function afterFightCareer(w: World, rng: Rng, b: Bout, o: FightOutcome, chinBefore: Record<string, number> = {}): void {
  nemesisAfterFight(w, b);
  for (const id of [b.a, b.b]) if (w.fighters[id]?.ctrl) signatureAfterFight(w, w.fighters[id], b);
  // The moves the fight was won and fought with grow (career/techniques.ts).
  const learned = new Map<string, Fact[]>();
  for (const id of [b.a, b.b]) if (w.fighters[id]?.ctrl) learned.set(id, techAfterFight(w, w.fighters[id], b));
  for (const side of ["a", "b"] as const) {
    const f = w.fighters[b[side]];
    if (!f.ctrl) continue;
    const opp = w.fighters[side === "a" ? b.b : b.a];
    const fc = w.career.fc[f.id];
    const won = o.winner === side;
    const lost = o.winner !== null && o.winner !== side;
    const mine = o.stats[side === "a" ? 0 : 1];
    const theirs = o.stats[side === "a" ? 1 : 0];
    const how = methodPhrase(o.method, o.detail);
    // A decision after a tournament bout's extra round says so in the method itself.
    const when = o.method === "DEC" || o.method === "DRAW" ? (o.ot ? "" : `after ${b.rounds} rounds`) : `in ${roundWords(o)} (${Math.floor(o.time / 60)}:${String(o.time % 60).padStart(2, "0")})`;
    const at = when ? ` ${when}` : "";
    // The belt, if there was one on it: a defence reads as a defence, a new title as a new title.
    const belt = beltOutcome(w, b, f, opp, how, when, side === "a" ? b.rankB : b.rankA);
    // What the fight leaves to be said in words, a paragraph each. Its numbers stand in the facts under them.
    const lines = [
      belt?.lead ?? (won ? `${youOr(w, f)} beat ${fullName(opp)} by ${how}${at}.` : lost ? `${youOr(w, f)} lost to ${fullName(opp)} by ${how}${at}.` : `${youOr(w, f)} and ${fullName(opp)} fought to a ${how}.`),
    ];
    // The game plan, graded: what it did, what it missed on the tape (career/intel.ts).
    const camp = fc?.camp && fc.camp.bout === b.id ? fc.camp : null;
    const rep = camp ? campReport(w, f, opp, b, 2) : null;
    const grade = camp && rep ? gradePlan(w, f, opp, b, camp.plan, won, reportScore(rep), rep.habits.filter((h) => h.real).map((h) => h.tell)) : null;
    if (grade && fc) {
      const all = (w.career.grades ??= {});
      all[b.id] = grade;
      const keys = Object.keys(all);
      if (keys.length > 40) for (const k of keys.slice(0, keys.length - 40)) delete all[k];
      fc.planLog = [...(fc.planLog ?? []), habitOf(camp!.plan)].slice(-6);
    }
    // Why it went that way (career/why.ts): the causes with their numbers, for the result screen and the fight's page.
    if (fc) {
      keepWhy(w, b.id, whyFor(w, b, o, f, camp, rep));
      // The head coach's read, settled: his record, trust if you overruled him, and its line (career/coachread.ts).
      settleRead(w, f, b, camp);
    }
    // A knockout costs some of the chin for good; neck work builds a little back.
    const chinWas = chinBefore[f.id];
    const chinLost = chinWas === undefined ? 0 : chinWas - f.attrs.chin;
    const chinFmt = (v: number) => v.toFixed(chinLost < 0.15 ? 2 : 1);
    if (chinLost >= 0.05) lines.push(`The knockout took something off the chin. Neck work in the strength sessions builds some of it back${neckWork(f) < 0.995 ? ", if less after every knockout" : ""}.`);
    if (beltNote(b, f.id) === "Won the interim title") {
      const ch = w.promos[b.promo].champs[b.div];
      const pron = DIVISIONS[b.div].sex === "F" ? "she" : "he";
      lines.push(`You're the interim champion, and every fight from here is for that belt: a defence while ${ch ? fullName(w.fighters[ch]) : "the champion"} is out, the unification when ${pron}'s back. Lose one and the belt goes with it.`);
    }
    // Job security: a loss on a last chance ends the deal one way or another; a win buys time (career/job.ts).
    const cut = fc ? jobAfterFight(w, f, b, won, lost) : "";
    if (cut) lines.push(cut);
    const r = rankOf(w, f);
    // The farewell: the fighter retires after the card (career/farewell.ts).
    const farewell = b.farewell === f.id;
    if (farewell) lines.push(`That was the farewell: the gloves stay in the middle of the cage.`);
    else if (f.contract && f.contract.left === 0 && PROMOTIONS[b.promo].tier !== "amateur")
      lines.push(
        f.contract.trial
          ? won
            ? "That was the one-fight deal, and it's won: the talk on the full contract comes in the next few days."
            : "That was the one-fight deal. Whether there's more is the promotion's call: the answer comes in the next few days."
          : "That was the last fight on the contract. Talks on the next deal start now.",
      );
    // Milestones the fight earned, told here rather than as a message each.
    const got = checkAchievements(w, f, b);
    const facts: Fact[] = [
      { k: "Result", v: won ? "Win" : lost ? "Loss" : b.res?.method === "NC" ? "No contest" : "Draw", tone: won ? "good" : lost ? "bad" : undefined },
      ...(belt?.facts ?? []),
      ...(farewell ? [{ k: "Farewell", v: "The last fight of the career" }] : []),
      { k: "Record now", v: `${f.rec.w}-${f.rec.l}${f.rec.d ? `-${f.rec.d}` : ""}` },
      { k: "Ranking", v: r === 0 ? "Champion" : r ? `#${r}` : "Unranked" },
      { k: "Strikes", v: `${mine.sigL} of ${mine.sigA} landed, ${theirs.sigL} taken` },
      { k: "Takedowns", v: `${mine.tdL} of ${mine.tdA}` },
      { k: "Control", v: clock(Math.round(mine.ctrl)) },
      ...(mine.kd || theirs.kd ? [{ k: "Knockdowns", v: theirs.kd ? `${mine.kd} scored, ${theirs.kd} suffered` : `${mine.kd}`, tone: (mine.kd > theirs.kd ? "good" : mine.kd < theirs.kd ? "bad" : undefined) as Fact["tone"] }] : []),
      ...(grade ? gradeFacts(grade, opp.sex) : []),
      ...(learned.get(f.id) ?? []),
    ];
    const weeksOut = Math.round((f.susp - w.day) / 7);
    if (f.susp > w.day + 8) facts.push({ k: "Medical suspension", v: `To ${fmtDate(f.susp)} (${weeksOut} week${weeksOut === 1 ? "" : "s"})`, tone: f.susp - w.day > 60 ? "bad" : "warn" });
    if (f.injury && f.injury.until > w.day) facts.push({ k: "Injury", v: `${f.injury.name}, fight-ready ${fmtDate(f.injury.until)}`, tone: "bad" });
    if (chinLost >= 0.05) facts.push({ k: "Chin", v: `${chinFmt(chinWas)} → ${chinFmt(f.attrs.chin)}`, tone: "bad" });
    if (got.length) facts.push({ k: got.length > 1 ? "Milestones" : "Milestone", v: got.map(achievementText).join("; "), tone: "good" });
    notify(w, {
      kind: "result",
      fighter: f.id,
      ref: b.id,
      from: headCoachOf(w, f).name,
      subject: belt?.subject ?? (won ? `Victory over ${fullName(opp)}` : lost ? `Defeat to ${fullName(opp)}` : `Draw with ${fullName(opp)}`),
      body: lines.join("\n\n"),
      facts,
    });
    // Traits earned and lost in the cage (world/traits.ts).
    if (fc) traitsAfterFight(w, f, b, fc, won, lost, theirs.kd, chinBefore[f.id]);
    // A belt newly won: the promotion's own word on what it asks now.
    if (belt?.promo) notify(w, { kind: "title", fighter: f.id, ref: b.id, from: PROMOTIONS[b.promo].short, ...belt.promo });
    // A second belt (a champion-versus-champion fight won): one of them has to go.
    if (won && !farewell) offerTwoBelts(w, f, b);
    // The only belt held: how the reign is run (career/reign.ts). A second belt asks which to keep first.
    if (belt?.promo && w.promos[b.promo].champs[b.div] === f.id && beltsOf(w, f).length === 1) askReign(w, f);
    if (fc) {
      fc.camp = null;
      fc.campBout = undefined;
      fc.progress.push({ day: w.day, ovr: ovr(f.attrs) });
      // What the fighter page measures the next camp's work against.
      fc.since = { day: w.day, attrs: { ...f.attrs }, fight: true };

      // Back to a normal week: the coach makes the first one light (career/coachweek.ts); a week written by hand is set light here.
      if (fc.plan.custom && (fc.plan.template === "camp" || fc.plan.template === "taper")) fc.plan = { ...fc.plan, intensity: 0, template: "light", week: ["boxing", "recovery", "bjj", "rest", "film", "recovery", "drilling", "rest", "conditioning", "rest"] };
    }
    // Morale, one number with its reason (career/trust.ts). A head coach of your own with the gift of
    // lifting a fighter takes some of the sting out of a loss (their Motivation).
    const sting = fc?.team?.head && fc.staff?.head ? 1 - (fc.staff.head.n[2] - 10) * 0.03 : 1;
    if (won) moraleShift(w, f, 10, `Beat ${fullName(opp)}`);
    else if (lost) moraleShift(w, f, -12 * sting, `Lost to ${fullName(opp)}`);
    if (won) teamTrust(w, f, 2, `A win together: ${fullName(opp)}`);
    // A big night (a belt won, or a top-five name beaten in the big leagues), and the people who built it ask for their share.
    const oppRank = side === "a" ? b.rankB : b.rankA;
    const big = won && (belt?.promo || (oppRank && oppRank <= 5 && ["major", "league"].includes(PROMOTIONS[b.promo].tier)));
    if (big && !farewell) askRaises(w, f, b, belt?.promo ? "a belt won" : `beating the #${oppRank}`);
    // The main-card spot from a short-notice deal: the bigger audience remembers the name, win or lose.
    if (b.feature && (b.a === f.id || b.b === f.id)) addPop(f, won ? 0.8 : 0.4);
    // The reporter who follows the career writes it up, warmly or not (story/standing.ts).
    if (won) addPop(f, pressAfterWin(w, f) * stageMul(f));
    clearCallout(w, f, opp.id);
    if (b.kind === "bmf" && fc) fc.bmfCall = undefined;
    // A rivalry settled in the cage: the winner cashes in, and the heat cools unless it was close.
    // A loss leaves the rematch to want; one win apiece makes the trilogy.
    const heat = heatOf(w, f.id, opp.id);
    const rv = rivalry(w, f.id, opp.id);
    const feud = heat >= 25 || (rv?.peak ?? 0) >= REAL_RIVALRY;
    if (feud && (won || lost)) {
      if (won) addPop(f, (Math.max(heat, 25) / 25) * stageMul(f));
      const close = o.verdict === "split" || o.verdict === "majority";
      const s = seriesOf(w, f.id, opp.id);
      const score = s.fights.length > 1 ? ` (${s.w}–${s.l}${s.d ? `–${s.d}` : ""} between them)` : "";
      const level = s.fights.length >= 2 && s.w === s.l;
      if (level) {
        addHeat(w, f, opp, 15, `${won ? "Beat" : "Lost to"} ${opp.surname}: one apiece, and the trilogy sells itself`);
        addMoment(w, f, "life", `${won ? "Evened" : "Lost"} the series with ${opp.surname}${score}. There's only one way to settle it.`, opp.id);
      } else if (lost) {
        // The loser wants it back: the heat barely drops, a close one even rises.
        addHeat(w, f, opp, close ? 6 : -heat * 0.1, `Lost to ${opp.surname}${close ? ", and it was close" : ""}: wants the rematch${score}`);
        addMoment(w, f, "life", `Lost the grudge match to ${opp.surname}${score}. It isn't over.`, opp.id);
      } else {
        addHeat(w, f, opp, close ? -heat * 0.1 : -heat * 0.45, `Beat ${opp.surname}${close ? ", but it was close" : ""}${score}`);
        addMoment(w, f, "life", close ? `Beat ${opp.surname}${score}, but ${opp.surname}'s camp is already asking for the rematch.` : `Settled the rivalry with ${opp.surname} in the cage${score}.`, opp.id);
      }
    }
    // After the farewell there is no next fight to call for: the last press conference says goodbye.
    if (won && !farewell) offerMicrophone(w, f, b);
    if (farewell) offerFarewellPress(w, f, b);
    else offerPostFight(w, f, b);
    void rng;
  }
}

/** Comeback heart for winning twice after being dropped, big-fight fighter for three title wins, and a granite chin that cracks. */
function traitsAfterFight(w: World, f: Fighter, b: Bout, fc: NonNullable<World["career"]["fc"][string]>, won: boolean, lost: boolean, droppedTimes: number, chinWas: number | undefined): void {
  const tell = (subject: string, body: string) => notify(w, { kind: "training", fighter: f.id, ref: b.id, from: headCoachOf(w, f).name, subject, body });
  if (won && droppedTimes > 0) {
    fc.dropWins = (fc.dropWins ?? 0) + 1;
    if (fc.dropWins >= 2 && earnSignature(f, "comeback")) tell("New trait: Comeback heart", `You've been dropped and come back to win twice now. That's a reputation: ${SIGNATURES.comeback.desc.toLowerCase()} ${SIGNATURES.comeback.effect}`);
  }
  if (won && isBeltFight(b)) {
    fc.titleWins = (fc.titleWins ?? 0) + 1;
    if (fc.titleWins >= 3 && f.hid.bigFight < 16) {
      f.hid.bigFight = 16;
      tell("New trait: Big-fight fighter", `Three title fights won: you rise to the occasion. ${SIGNATURES.bigFight.effect}`);
    }
  }
  // Two knockout losses (three over a long career) crack a granite chin.
  const fights = f.rec.w + f.rec.l + f.rec.d;
  const limit = fights >= 30 ? 2 : 1;
  if (lost && b.res && hitsTheChin(b.res.method, b.res.detail) && chinKOs(f) === limit + 1 && (chinWas ?? f.attrs.chin) >= 16.5) {
    if (f.traits?.includes("granite")) f.traits = f.traits.filter((t) => t !== "granite");
    tell("Trait lost: Granite chin", `${chinKOs(f)} knockout losses now: your granite chin has cracked, and the opponents know it.`);
  }
}

export function payControlled(w: World, b: Bout): void {
  if (!b.res) return;
  for (const side of ["a", "b"] as const) {
    const f = w.fighters[b[side]];
    if (!f.ctrl) continue;
    const won = b.res.winner === side;
    const bonusCount = (b.res.bonus ?? []).filter((x) => x === "fotn" || x === `potn-${side}`).length;
    const finish = won && (b.res.method === "KO" || b.res.method === "TKO" || b.res.method === "SUB");
    const missedMe = side === "a" ? b.weighIn?.missA : b.weighIn?.missB;
    const missedThem = side === "a" ? b.weighIn?.missB : b.weighIn?.missA;
    const limit = boutLimit(b);
    const other = side === "a" ? "b" : "a";
    const myW = side === "a" ? b.weighIn?.a ?? limit : b.weighIn?.b ?? limit;
    const fine = missedMe ? b.fineCut?.[side] ?? (myW - limit > 2.5 ? 0.3 : 0.2) : 0;
    let fineIn = 0;
    if (missedThem) {
      const opp = w.fighters[side === "a" ? b.b : b.a];
      const oppW = side === "a" ? b.weighIn?.b ?? limit : b.weighIn?.a ?? limit;
      const oppShow = opp.contract?.show ?? PROMOTIONS[b.promo].showLow;
      fineIn = oppShow * 2 * (b.fineCut?.[other] ?? (oppW - limit > 2.5 ? 0.3 : 0.2));
    }
    const p = payPurse(w, f, b, won, bonusCount, finish, fine, fineIn, headlinerBonus(f, b));
    // What the night came to, beside what was agreed: people talk about the cheque afterwards (story/talks).
    b.purses = { ...(b.purses ?? {}), [side]: { show: p.show, win: p.win, ...(b.purses?.[side] ?? {}), bonus: p.bonus, finish: p.finish, fine: p.fine, total: p.total } };
    const parts = [`Show ${money(p.show)}`];
    if (p.win) parts.push(`win ${money(p.win)}`);
    if (p.compliance) parts.push(`compliance pay ${money(p.compliance)}`);
    if (p.bonus) parts.push(`bonus ${money(p.bonus)}`);
    if (p.finish) parts.push(`finish bonus ${money(p.finish)}`);
    if (p.headline) parts.push(`headliner bonus ${money(p.headline)}`);
    if (p.fine) parts.push(`weight fine -${money(p.fine)}`);
    const mine = w.career.mode === "fighter";
    const heldNote = p.held ? ` ${The(b.promo)} held back ${money(p.held)} of US tax (${Math.round(p.heldRate * 100)}% of the purse, for a fighter from abroad): it's settled at the year's end against the tax at home, and what's over comes back.` : "";
    // Nobody pays an amateur: the night is what it cost.
    const amateur = PROMOTIONS[b.promo].tier === "amateur" && !p.total;
    const body = mine && amateur
      ? `Amateurs fight for the record, not a purse. The night cost ${money(p.fees + p.travel)}: the licence and the medicals${p.travel ? ", the trip and the hotel" : ""}.`
      : mine
      ? `${parts.join(", ")}: ${money(p.total)} gross.${heldNote} ${p.tax ? `${money(p.tax)} is set aside for the tax due at the year's end.` : "Nothing to set aside for tax yet: the year's costs still cover it."}`
      : `${fullName(f)}: ${parts.join(", ")}. ${money(p.total)} gross; your commission is ${money(Math.round((p.show + p.win + p.bonus + p.finish + p.headline) * (cutOf(w, f.id) / 100)))}.`;
    // The purse as a fighter reads it: gross, held back, the team, costs, tax, and what's left.
    const facts: Fact[] = mine
      ? [
          { k: "Gross", v: amateur ? "None (amateur)" : money(p.total) },
          ...(p.held ? [{ k: "Held back (US tax)", v: `-${money(p.held)}`, tone: "warn" as const }] : []),
          ...(amateur ? [] : [{ k: "The team", v: `-${money(p.gym + p.head + p.manager)} (${[p.head ? `gym ${money(p.gym)}, head coach ${money(p.head)}` : `the gym and head coach ${money(p.gym)}`, p.manager ? `manager ${money(p.manager)}` : ""].filter(Boolean).join(", ")})` }]),
          { k: "Costs", v: p.travel ? `-${money(p.fees + p.travel)} (fees ${money(p.fees)}, travel ${money(p.travel)})` : `-${money(p.fees)} (licence, medicals, fees)` },
          ...(amateur ? [] : [{ k: "Tax set aside", v: p.tax ? `-${money(p.tax)} (due at the year's end)` : "None yet" }]),
          ...(p.tickets ? [{ k: "Tickets", v: `${p.tickets.amount >= 0 ? "+" : "-"}${money(Math.abs(p.tickets.amount))} (${p.tickets.sold} sold of the quota)`, tone: p.tickets.amount < 0 ? ("warn" as const) : undefined }] : []),
          ...(p.advance ? [{ k: "Advance repaid", v: `-${money(p.advance)}` }] : []),
          { k: "In the bank", v: money(p.net), tone: p.net >= 0 ? ("good" as const) : ("bad" as const) },
        ]
      : [];
    notify(w, { kind: "money", fighter: f.id, ref: b.id, from: "Accountant", subject: mine && amateur ? `The night's costs: ${money(p.fees + p.travel)}` : mine && p.net < 0 ? `A purse of ${money(p.total)}, and ${money(-p.net)} of your own on top` : `Purse: ${money(mine ? p.net : p.total)}`, body, facts: facts.length ? facts : undefined, read: false });
    if (bonusCount) {
      // The bonuses are known only once the card is over, so the milestone is earned here.
      const first = grantQuiet(w, f, "bonus");
      notify(w, { kind: "result", fighter: f.id, from: PROMOTIONS[b.promo].short, subject: (b.res.bonus ?? []).includes("fotn") ? "Fight of the Night!" : "Performance of the Night!", body: `You take home a ${money(100000)} bonus${bonusCount > 1 ? " twice over" : ""}.${first ? ` Milestone: ${achievementText("bonus")}.` : ""}` });
    }
    // The matchmaker remembers a good night: a win, a finish, a bonus, a belt.
    const them = w.fighters[b[other]];
    const belt = !!beltNote(b, f.id)?.startsWith("Won");
    const gain = (won ? 2 + (finish ? 1 : 0) : 0) + (bonusCount ? 2 : 0) + (belt ? 3 : 0);
    if (gain) adjustRapport(w, f, b.promo, gain, won ? `Beat ${them.surname}${finish ? " inside the distance" : ""}${bonusCount ? ", with a bonus" : ""}${belt ? ", and the belt" : ""}` : `A bonus against ${them.surname}`);
  }
}
