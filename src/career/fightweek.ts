// Fight week and the media: what a fighter says on media day changes the hype,
// the money that follows, and how both fighters arrive on the night. After a
// win, the microphone: call someone out, or ask for the title shot.

import { habitOf } from "./habits";
import { cleanFinish } from "../engine/sim";
import type { Rng } from "../core/rng";
import { chanceOf, clamp, money, withA } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, Fighter, World } from "../model/types";
import { addNews, fullName, rankOf, isChampion, rosterOf, touch, withRng } from "../world/core";
import { rtuLabel } from "../world/roadtoufc";
import { billNo } from "../world/stories";
import { notify, closeMessages } from "./inbox";
import { ledger } from "./money";
import { addHeat, addMoment, heatOf } from "./rivals";
import { bmfEligible, callOut } from "./social";
import { callSuperfight, canCallSuperfight, superfightTarget } from "./superfight";

export type Tone = "respect" | "confident" | "trash" | "skip";

export const TONES: Record<Tone, { label: string; desc: string }> = {
  respect: { label: "Show respect", desc: "Credit the opponent, talk about the work. A calm week." },
  confident: { label: "Confident", desc: "Predict the win, sell the fight. A little hype." },
  trash: { label: "Trash talk", desc: "Get under their skin. Big hype and a bigger draw, but it fires them up, and a short temper can boil over." },
  skip: { label: "Skip the media", desc: "Rest instead. The promotion fines you and the fans notice." },
};

const TIER_MUL: Record<string, number> = { amateur: 0.3, local: 0.5, regional: 0.8, tryout: 1, league: 1.3, major: 1.8 };

/** Preparation change on the night: your own tone, and the opponent's if they went at you. */
export function mediaPrep(b: Bout, side: "a" | "b", f: Fighter): number {
  const mine = b.media?.[side];
  const theirs = b.media?.[side === "a" ? "b" : "a"];
  let p = 0;
  if (mine === "respect") p += 0.03;
  if (mine === "confident") p += 0.02;
  if (mine === "skip") p += 0.04;
  if (mine === "trash") p += f.pers.temperament >= 11 ? 0.02 : -0.05;
  if (theirs === "trash") p += 0.05;
  // The face-off: calm helps, a shove can cost focus, and being shoved fires you up.
  const fo = b.faceoff?.[side];
  const fo2 = b.faceoff?.[side === "a" ? "b" : "a"];
  if (fo === "respect" || fo === "stare") p += 0.01;
  if (fo === "shove" && f.pers.temperament < 11) p -= 0.02;
  if (fo2 === "shove") p += 0.03;
  else if (fo2 === "talk") p += 0.01;
  // What was said to the press weeks before.
  p += clamp(b.mprep?.[side] ?? 0, -0.06, 0.06);
  return p;
}

function aiTone(rng: Rng, f: Fighter): Tone {
  const c = f.pers.controversy;
  if (rng.chance(clamp((c - 8) / 14, 0.03, 0.75))) return "trash";
  if (rng.chance(0.5)) return "confident";
  return "respect";
}

/** Three days before a player's fight: media day. */
export function fightWeekDaily(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    if (!f?.booked) continue;
    const b = w.bouts[f.booked];
    if (!b || b.status !== "booked" || b.pending) continue;
    if (b.day - w.day !== 3) continue;
    const side = b.a === f.id ? "a" : "b";
    if (b.media?.[side]) continue;
    const opp = w.fighters[side === "a" ? b.b : b.a];
    b.media = { ...(b.media ?? {}), [side === "a" ? "b" : "a"]: b.media?.[side === "a" ? "b" : "a"] ?? aiTone(rng, opp) };
    const ev = w.events[b.ev];
    const oppTone = b.media[side === "a" ? "b" : "a"];
    const heat = heatOf(w, f.id, opp.id);
    const theirLine =
      oppTone === "trash"
        ? `${opp.surname} has already been talking: "${pick(rng, ["I'm going to embarrass him", "He doesn't belong in there with me", "Nobody will remember his name on Sunday", "He's a paper champion in the making"]).replace(/him|his|He/g, (m) => (f.sex === "F" ? { him: "her", his: "her", He: "She" }[m as "him"] ?? m : m))}."`
        : oppTone === "confident"
          ? `${opp.surname} says it won't go the distance.`
          : `${opp.surname} has been respectful all week.`;
    if (habitOf(w, "media") === "team") {
      // The team takes the questions: calm for most, a prediction from a fighter who likes the cameras.
      const tone: Tone = f.pers.controversy >= 13 ? "confident" : "respect";
      const text = answerMedia(w, b, f, tone);
      notify(w, {
        kind: "media",
        fighter: f.id,
        ref: b.id,
        from: "Your team",
        subject: `Media day: ${f.surname} vs ${opp.surname}${billNo(w, b)}`,
        body: `Fight week at ${ev?.name ?? "the event"}. ${theirLine} The team took the questions for you: ${TONES[tone].label.toLowerCase()}. Settings switches this off.`,
        done: text,
        data: { kind: "mediaday", bout: b.id },
      });
      continue;
    }
    notify(w, {
      kind: "media",
      fighter: f.id,
      ref: b.id,
      from: `${PROMOTIONS[b.promo].short} media team`,
      subject: `Media day: ${f.surname} vs ${opp.surname}${billNo(w, b)}`,
      body: `Fight week at ${ev?.name ?? "the event"}: media day is today. ${theirLine}${heat >= 30 ? ` The press know about the bad blood (heat ${heat}).` : ""} Take the questions one by one, or set the tone and let the day run.`,
      needs: true,
      actions: [
        { id: "press:go", label: "Answer the questions", primary: true, hint: "The press room, one question at a time." },
        ...(Object.keys(TONES) as Tone[]).map((t) => ({ id: `media:${t}`, label: TONES[t].label, danger: t === "skip", hint: TONES[t].desc })),
      ],
      data: { kind: "mediaday", bout: b.id },
    });
  }
}

function pick<T>(rng: Rng, a: T[]): T {
  return a[Math.floor(rng.next() * a.length)];
}

export function answerMedia(w: World, b: Bout, f: Fighter, tone: Tone): string {
  const side = b.a === f.id ? "a" : "b";
  const opp = w.fighters[side === "a" ? b.b : b.a];
  b.media = { ...(b.media ?? {}), [side]: tone };
  const tm = TIER_MUL[PROMOTIONS[b.promo].tier] ?? 1;
  const ev = w.events[b.ev];
  let text = "";
  const tier = PROMOTIONS[b.promo].tier;
  const fine = tier === "major" ? 10000 : tier === "league" ? 5000 : tier === "regional" ? 2000 : 500;
  if (tone === "respect") {
    f.pop = clamp(f.pop + 0.5 * tm, 0, 100);
    text = `You keep it respectful. A quiet, focused week.`;
  } else if (tone === "confident") {
    f.pop = clamp(f.pop + 1.2 * tm, 0, 100);
    text = `You predict a finish. The fans like it.`;
  } else if (tone === "trash") {
    f.pop = clamp(f.pop + (2 + f.pers.controversy / 6) * tm, 0, 100);
    text = `You went after ${opp.surname} at the press conference. The clip is everywhere.`;
    const scuffle = withRng(w, (rng) => rng.chance(0.2 + (f.pers.temperament < 9 ? 0.15 : 0)));
    if (scuffle) {
      f.pop = clamp(f.pop + 1 * tm, 0, 100);
      if (w.career.mode === "fighter") ledger(w, { amount: -fine, what: "Fined for the face-off scuffle", cat: "fine", fighter: f.id });
      text += ` The face-off turns into a shoving match: security steps in and the commission fines you ${money(fine)}.`;
      if (tier === "major" || tier === "league") addNews(w, { kind: "booking", promo: b.promo, ev: b.ev, fighters: [f.id, opp.id], text: `Tempers flare at the ${ev?.name} face-offs: ${fullName(f)} and ${fullName(opp)} have to be separated.` });
    } else if (tier === "major" || tier === "league") {
      addNews(w, { kind: "booking", promo: b.promo, ev: b.ev, fighters: [f.id, opp.id], text: `${fullName(f)} lays into ${fullName(opp)} before ${ev?.name}.` });
    }
    text += f.pers.temperament < 11 ? " Careful: the anger could cost focus on the night." : "";
  } else {
    f.pop = clamp(f.pop - 0.5 * tm, 0, 100);
    if (w.career.mode === "fighter") ledger(w, { amount: -Math.round(fine / 2), what: "Fined for missing media day", cat: "fine", fighter: f.id });
    text = `You skip the media. The promotion fines ${money(Math.round(fine / 2))}; the extra rest helps.`;
  }
  touch(w);
  return text;
}

// ---------- after the fight ----------

/** Candidates for a call-out after a win. */
export function calloutTargets(w: World, f: Fighter): Fighter[] {
  if (!f.promo) return [];
  const ps = w.promos[f.promo];
  const ranks = ps.ranks[f.div] ?? [];
  const r = rankOf(w, f);
  const out: Fighter[] = [];
  const add = (id: string | null | undefined) => {
    if (!id || id === f.id) return;
    const x = w.fighters[id];
    if (x && x.status === "active" && x.promo === f.promo && !out.includes(x) && x.gym !== f.gym) out.push(x);
  };
  if (r === 0) {
    // A champion's next challenger: the one the promotion has named, then the top of the rankings.
    add(ps.contender[f.div]);
    for (const id of ranks.slice(0, 4)) add(id);
  } else if (r !== null && r > 0) {
    for (let k = Math.max(0, r - 4); k < r - 1; k++) add(ranks[k]);
  } else if (r === null) {
    for (const id of ranks.slice(-4)) add(id);
  }
  if (!out.length) {
    // No rankings here: whoever is on a run a step above. The champion's name is for somebody with a run of
    // their own: one win and a shout at the champion gets you laughed at.
    const run = f.streak >= 3;
    const belt = ps.champs[f.div];
    const pool = rosterOf(w, f.promo, f.div).filter((x) => x.id !== f.id && x.streak >= 1 && (run || x.id !== belt));
    const want = f.elo + (run ? 90 : 35);
    pool.sort((a, b) => Math.abs(a.elo - want) - Math.abs(b.elo - want) || (a.id < b.id ? -1 : 1));
    if (run) add(belt);
    for (const x of pool.slice(0, 3)) add(x.id);
  }
  return out.slice(0, 3);
}

/** The chance the promotion says yes to a title shot asked for in the cage, by the rank asking. */
const titleNod = (r: number): number => (r === 1 ? 0.85 : r <= 3 ? 0.55 : 0.3);

export function offerMicrophone(w: World, f: Fighter, b: Bout): void {
  // A guest on another promotion's night (the Contender Series, Road to UFC), signed elsewhere or to
  // nobody: what's next is a UFC contract, never the home promotion's belt or rankings.
  if (b.promo !== f.promo) return guestMicrophone(w, f, b);
  if (!f.promo || PROMOTIONS[f.promo].tier === "amateur") return;
  // Not the one just beaten: the rankings haven't moved yet, so they can still be listed above.
  const beaten = b.a === f.id ? b.b : b.a;
  const targets = calloutTargets(w, f).filter((t) => t.id !== beaten);
  const r = rankOf(w, f);
  const ps = w.promos[f.promo];
  const champ = ps.champs[f.div];
  const canAskTitle = !!champ && champ !== f.id && r !== null && r > 0 && r <= 5 && f.streak >= 2;
  const sf = canCallSuperfight(w, f) ? superfightTarget(w, f) : null;
  if (!targets.length && !canAskTitle && !sf) return;
  const actions: { id: string; label: string; primary?: boolean; hint: string }[] = targets.map((t, i) => {
    const rank = rankOf(w, t);
    return {
      id: `callout:${t.id}`,
      label: r === 0 && i === 0 ? `Next: ${t.surname}${rank ? ` (#${rank})` : ""}` : `Call out ${t.surname}`,
      hint: `The matchmaker looks at it for five months. ${t.surname}${rank === 0 ? ", the champion," : rank && !(r === 0 && i === 0) ? `, #${rank},` : ""} takes it personally.`,
    };
  });
  if (canAskTitle) actions.unshift({ id: "titleshot", label: "Ask for the title shot", primary: true, hint: `${chanceOf(titleNod(r!))} they name you as the next challenger tonight. A no costs nothing.` });
  if (sf) actions.push({ id: "superfight", label: `Champion vs champion: ${sf.t.surname} at ${DIVISIONS[sf.div].name.toLowerCase()}`, hint: "For a second belt. If the promotion likes it, it can be your next fight; the call stands for eight months." });
  const holder = w.promos.ufc?.bmf?.holder;
  const finish = b.res && cleanFinish(b.res.method, b.res.detail);
  if (bmfEligible(w, f) && holder !== f.id && (finish || f.pop >= 55)) actions.push({ id: "bmfcall", label: holder ? `Call for the BMF title (${w.fighters[holder]?.surname ?? "the holder"})` : "Call for the vacant BMF title", hint: holder ? "The holder answers in public, and the fans remember who asked." : "The promotion hears it for a year, and the fans remember who asked." });
  actions.push({ id: "callout:none", label: "Thank the fans", hint: "No name, no promise: the matchmaker decides what's next." });
  const ask = canAskTitle
    ? `At #${r} on ${withA(`${f.streak}-fight run`)}, the belt is a fair ask. `
    : r === 0
      ? `The champion speaks first: name the next challenger${sf ? `, or go after ${fullName(sf.t)}, the ${DIVISIONS[sf.div].name.toLowerCase()} champion, for a second belt` : ""}. `
      : "";
  notify(w, {
    kind: "media",
    fighter: f.id,
    ref: b.id,
    from: "Post-fight interview",
    subject: `The microphone is yours, ${f.surname}`,
    body: `You get the post-fight interview inside the cage. ${ask}Who's next?`,
    actions,
  });
}

/**
 * The interview on someone else's night: a Contender Series contract to ask Dana White for, a Road
 * to UFC bracket to win. A champion at home hears that the belt wasn't on the line.
 */
function guestMicrophone(w: World, f: Fighter, b: Bout): void {
  const belt = isChampion(w, f) ? ` The ${PROMOTIONS[f.promo!].short} belt wasn't on the line tonight: this one was about the UFC.` : "";
  let body: string;
  let ask: { id: string; label: string; hint: string };
  if (b.promo === "dwcs") {
    body = `You get the post-fight interview inside the cage.${belt} Dana White hands out the contracts at the end of the night. What's the message?`;
    ask = { id: "mic:contract", label: "Ask Dana White for the contract", hint: "A few more people know the name. The contracts are decided by the fights." };
  } else if (b.rtu) {
    const final = b.rtu.round >= 2;
    body = final
      ? `You won the ${rtuLabel(b.rtu)}, and the UFC contract that comes with it.${belt} What's the message?`
      : `You get the post-fight interview after winning the ${rtuLabel(b.rtu)}.${belt} The bracket names the next opponent: the ${b.rtu.round === 0 ? "semifinal" : "final"} comes next. What's the message?`;
    ask = final
      ? { id: "mic:ufc", label: "Tell the UFC you're ready", hint: "A few more people know the name before the first UFC card." }
      : { id: "mic:bracket", label: "Promise to win the tournament", hint: "A few more people know the name. The bracket picks the opponent either way." };
  } else return;
  notify(w, {
    kind: "media",
    fighter: f.id,
    ref: b.id,
    from: "Post-fight interview",
    subject: `The microphone is yours, ${f.surname}`,
    body,
    actions: [{ ...ask, primary: true }, { id: "callout:none", label: "Thank the fans", hint: "Nothing asked for: the fight does the talking." }],
  });
}

export function answerMicrophone(w: World, f: Fighter, action: string): string {
  // On a guest night: the words, a little attention, and nothing promised.
  if (action === "mic:contract" || action === "mic:bracket" || action === "mic:ufc") {
    const said = action === "mic:contract" ? "Dana, I'm ready for the UFC. Give me the contract." : action === "mic:bracket" ? "I came here to win the whole thing. Whoever is next, I'll be ready." : "UFC, I'm ready. Put me on the next card.";
    f.pop = clamp(f.pop + 0.5, 0, 100);
    addMoment(w, f, "talk", `In the cage: "${said}"`);
    return `"${said}"`;
  }
  const fc = w.career.fc[f.id];
  if (!fc) return "";
  if (!f.promo) {
    // The last fight of the deal: the words are heard all the same, and a new contract has to come first.
    const t = w.fighters[action.split(":")[1] ?? ""];
    f.pop = clamp(f.pop + 0.5, 0, 100);
    if (!t || !action.startsWith("callout:")) return `You thank the fans and the team.`;
    addHeat(w, f, t, 8, "Called out after a win");
    addMoment(w, f, "callout", `In the cage: "${t.surname}, you're next."`, t.id);
    return `You call out ${fullName(t)}. The contract is over, so a new deal comes first.`;
  }
  const ps = w.promos[f.promo];
  if (action === "superfight") return callSuperfight(w, f) || `You thank the fans and the team.`;
  if (action === "bmfcall") {
    const holder = w.promos.ufc?.bmf?.holder ? w.fighters[w.promos.ufc.bmf.holder] : null;
    if (holder && holder.id !== f.id) {
      const r = withRng(w, (rng) => callOut(w, rng, f, holder, "callout", { viaTalk: true, asBmf: true }));
      return `You want the BMF title. ${r.reply}`;
    }
    fc.bmfCall = w.day + 360;
    f.pop = clamp(f.pop + 1, 0, 100);
    addMoment(w, f, "callout", '"Make the BMF fight. The fans want it, and so do I."');
    return `You ask for the vacant BMF title. The promotion likes the sound of it.`;
  }
  if (action === "titleshot") {
    const r = rankOf(w, f) ?? 99;
    const champId = ps.champs[f.div];
    const champ = champId ? w.fighters[champId] : null;
    const ok = withRng(w, (rng) => rng.chance(titleNod(r)));
    f.pop = clamp(f.pop + 1, 0, 100);
    if (ok && champ) {
      ps.contender[f.div] = f.id;
      addNews(w, { kind: "ranking", promo: f.promo, fighters: [f.id, champ.id], text: `${fullName(f)} asks for the title and gets the nod: next in line for ${fullName(champ)}.` });
      return `The promotion agrees: you're next for the ${DIVISIONS[f.div].name.toLowerCase()} title.`;
    }
    return "The promotion wants one more win first.";
  }
  const id = action.split(":")[1];
  if (id === "none") return `You thank the fans and the team.`;
  const t = w.fighters[id];
  if (!t) return "";
  fc.callout = { target: id, until: w.day + 150 };
  f.pop = clamp(f.pop + 0.8, 0, 100);
  addHeat(w, f, t, 12, "Called out after a win");
  addMoment(w, f, "callout", `In the cage: "${t.surname}, you're next."`, t.id);
  const big = PROMOTIONS[f.promo].tier === "major" || PROMOTIONS[f.promo].tier === "league";
  if (big || t.pop > 30) addNews(w, { kind: "booking", promo: f.promo, fighters: [f.id, id], text: `${fullName(f)} calls out ${fullName(t)}${isChampion(w, t) ? ", the champion" : ""}.` });
  return `You call out ${fullName(t)}. The matchmaker will look at it.`;
}

/** The matchmaker's view of a call-out: the target, if it can be made. */
export function calloutFor(w: World, f: Fighter): string | null {
  const fc = w.career.fc[f.id];
  const c = fc?.callout;
  if (!c || c.until < w.day) return null;
  const t = w.fighters[c.target];
  if (!t || t.status !== "active" || t.promo !== f.promo || t.div !== f.div) return null;
  return c.target;
}

export function clearCallout(w: World, f: Fighter, opp: string): void {
  const fc = w.career.fc[f.id];
  if (fc?.callout?.target === opp) fc.callout = undefined;
}

export { closeMessages };
