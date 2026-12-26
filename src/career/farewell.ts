// Farewell fights. A fighter near the end can ask the promotion to bill the next fight
// as the last one, and the promotion says yes only for the fighters who built it: a
// former champion (an interim belt counts), a challenger who fought for the title twice
// in a long run there, a fan favourite with 25 fights on its cards, one of the sport's
// stars, a Hall of Fame career. Everyone else hears no, and can still retire whenever
// they like. A yes puts the send-off high on a big card (in the fighter's own country
// when there is one) against an opponent the fighter picks: unfinished business, a
// fellow veteran or the next generation, or for a champion the contenders, since a
// champion's last fight is a defence. It pays half as much again, and the fighter
// retires after it, win or lose.

import { ageAt, fmtDate } from "../core/time";
import { money, plural, WithA, lowerStart } from "../core/util";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, type PromoId, the, The } from "../data/promotions";
import type { Bout, Fact, Farewell, FarewellPast, Fighter, Message, MMAEvent, World } from "../model/types";
import { addNews, fightsInPromo, firstName, fullName, rankLabel, rankOf, recordText, rosterOf, stageFights, touch, withRng } from "../world/core";
import { KNOWN_TITLES } from "../world/legacy";
import { offerFight, orderCard, readyFor } from "../world/matchmaking";
import { farewellPay, fightOfferPay } from "./money";
import { acceptFight } from "./offers";
import { notify } from "./inbox";
import { adjustRapport } from "./promoter";
import { retirePlayer } from "./retire";
import { youAre, youOr } from "./clientwords";
import { beltCard, bigCard, onSeries } from "../world/oneseries";

/** The bars; any one is enough. */
export const FAREWELL_BARS = { titleFights: 2, titleRun: 15, longRun: 25, fans: 50, bonuses: 10, star: 80, starRun: 8, hof: 90 };
/** A no stands for six months; a yes holds for a year. */
const NO_DAYS = 180;
const YES_DAYS = 365;

export interface FarewellBar {
  /** What the promotion looks for, in a few words. */
  k: string;
  /** The bar in full. */
  need: string;
  /** The fighter's numbers. */
  v: string;
  met: boolean;
}

export interface FarewellCase {
  promo: PromoId;
  ok: boolean;
  bars: FarewellBar[];
  /** In the matchmaker's words: what earned it, or what is missing. */
  why: string;
}

/** Title reigns at the promotion: this world's, the real ones before it, and the UFC's known counts. */
function reignsAt(w: World, f: Fighter, promo: PromoId, past?: FarewellPast): { n: number; interimOnly: boolean; now: boolean } {
  const ps = w.promos[promo];
  const here = ps.reigns.filter((r) => r.fighter === f.id);
  const known = promo === "ufc" ? KNOWN_TITLES[f.id]?.[0] ?? 0 : 0;
  const n = Math.max(here.length + (past?.reigns ?? 0), known);
  const full = here.some((r) => !r.interim) || (past ? past.reigns > past.interim : false) || known > 0;
  return { n, interimOnly: n > 0 && !full, now: ps.champs[f.div] === f.id || ps.interim[f.div] === f.id };
}

/** Title fights and fight-night bonuses at the promotion in this world. */
function inWorld(w: World, f: Fighter, promo: PromoId): { titleFights: number; bonuses: number } {
  let titleFights = 0;
  let bonuses = 0;
  for (const id of f.bouts) {
    const b = w.bouts[id];
    if (!b || b.status !== "done" || b.promo !== promo) continue;
    if (b.kind === "title" || b.kind === "interim" || b.kind === "vacant") titleFights++;
    const side = b.a === f.id ? "a" : "b";
    for (const x of b.res?.bonus ?? []) if (x === "fotn" || x === `potn-${side}`) bonuses++;
  }
  return { titleFights, bonuses };
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** What the promotion weighs, and its answer. Null when there is no promotion to ask. */
export function farewellCase(w: World, f: Fighter, past?: FarewellPast): FarewellCase | null {
  const promo = f.promo;
  if (!promo || f.amateur || f.status !== "active") return null;
  const p = PROMOTIONS[promo];
  if (p.tier === "amateur" || p.tier === "tryout") return null;
  const B = FAREWELL_BARS;
  // The record table's count where there is one: the roster's is sometimes the whole career.
  const fights = fightsInPromo(w, f, promo) + (past?.fights ?? (f.prior?.promo === promo ? f.prior.n : 0));
  const iw = inWorld(w, f, promo);
  const titleFights = iw.titleFights + (past?.titleFights ?? 0);
  const bonuses = iw.bonuses + (past?.bonuses ?? 0);
  const rg = reignsAt(w, f, promo, past);
  const pop = Math.round(f.pop);
  const legacy = Math.round(f.legacy ?? 0);
  const s = p.short;
  const bars: FarewellBar[] = [
    { k: "A title reign", need: `${WithA(s)} title reign (an interim one counts)`, v: rg.n ? `${plural(rg.n, "reign")}${rg.interimOnly ? ", interim" : ""}` : "None", met: rg.n >= 1 },
    { k: "A title challenger", need: `${B.titleFights} title fights and ${B.titleRun} fights on ${s} cards`, v: `${plural(titleFights, "title fight")} in ${plural(fights, "fight")}`, met: titleFights >= B.titleFights && fights >= B.titleRun },
    { k: "A fan favourite", need: `${B.longRun} fights on ${s} cards, and a popularity of ${B.fans} or ${B.bonuses} bonuses`, v: `${plural(fights, "fight")}, popularity ${pop}, ${plural(bonuses, "bonus", "bonuses")}`, met: fights >= B.longRun && (pop >= B.fans || bonuses >= B.bonuses) },
    { k: "A star", need: `A popularity of ${B.star} and ${B.starRun} fights on ${s} cards`, v: `Popularity ${pop}`, met: pop >= B.star && fights >= B.starRun },
    { k: "A Hall of Famer", need: `A legacy of ${B.hof}`, v: `Legacy ${legacy}`, met: legacy >= B.hof },
  ];
  const ok = bars.some((b) => b.met);
  const own = w.career.mode === "fighter";
  const name = fullName(f);
  const div = DIVISIONS[f.div].name.toLowerCase();
  let why: string;
  if (bars[0].met) why = `${youAre(w, f)} ${rg.now ? `the ${s} ${div} champion` : rg.interimOnly ? `a former interim ${s} champion` : `a former ${s} champion`}, with ${plural(fights, "fight")} on our cards`;
  else if (bars[1].met) why = `${youOr(w, f)} fought for the ${s} title ${times(titleFights)} in ${plural(fights, "fight")} on our cards`;
  else if (bars[2].met) why = `${own ? "You've" : `${name} has`} fought ${plural(fights, "time")} on our cards, and the fans have been there for every one`;
  else if (bars[3].met) why = `${youAre(w, f)} one of the biggest names in the sport`;
  else if (bars[4].met) why = `${own ? "You have" : `${name} has`} a Hall of Fame career`;
  else why = `A farewell billing is for the fighters who built ${the(promo)}: a former champion, a title challenger with years on our cards, a fan favourite with ${B.longRun} fights here. ${own ? "You have" : `${firstName(f)} has`} ${plural(fights, "fight")} here, ${titleFights ? plural(titleFights, "title fight") : "no title fight"} and a popularity of ${pop}`;
  return { promo, ok, bars, why };
}

/** The fighter's farewell with the current promotion, if one was asked for. */
export function farewellOf(w: World, f: Fighter): Farewell | undefined {
  const st = w.career.fc[f.id]?.farewell;
  return st && st.promo === f.promo ? st : undefined;
}

/** The ending is settled: a farewell asked for, agreed or booked. No call-outs and no next opponent after this. */
export function farewellSet(w: World, f: Fighter): boolean {
  return !!farewellOf(w, f) || (!!f.booked && w.bouts[f.booked]?.farewell === f.id);
}

/** The booked fight billed as the farewell. */
export function farewellBout(w: World, f: Fighter): Bout | null {
  const st = farewellOf(w, f);
  const b = st?.bout ? w.bouts[st.bout] : undefined;
  return b && b.status === "booked" && b.farewell === f.id ? b : null;
}

/** The choice of opponent waiting in the inbox. */
export function farewellChoice(w: World, f: Fighter): Message | undefined {
  return w.inbox.find((m) => m.fighter === f.id && m.data?.farewell && m.needs && !m.done);
}

/** Ask the promotion. The answer comes as a message; a yes asks for the opponent. */
export function askFarewell(w: World, f: Fighter, past?: FarewellPast): { text: string; msg?: string } {
  const fc = w.career.fc[f.id];
  const c = farewellCase(w, f, past);
  if (!fc || !c) return { text: "A farewell fight is asked of the promotion you fight for: sign with one first." };
  const p = PROMOTIONS[c.promo];
  const st = farewellOf(w, f);
  if (st && farewellBout(w, f)) return { text: "The farewell fight is already booked." };
  if (st && !st.ok && w.day < st.until) return { text: st.called ? `You called the farewell off: ${the(p.id)} won't bill another before ${fmtDate(st.until)}.` : `${The(p.id)} said no on ${fmtDate(st.day)}. Ask again from ${fmtDate(st.until)}.` };
  // The yes still holds: the choice of opponent again.
  if (st?.ok && w.day < st.until) return sendChoices(w, f);
  fc.farewell = { promo: c.promo, day: w.day, ok: c.ok, until: w.day + (c.ok ? YES_DAYS : NO_DAYS), past };
  if (!c.ok) {
    const m = notify(w, {
      kind: "info",
      fighter: f.id,
      from: `${p.short} matchmaker`,
      subject: "No farewell billing",
      body: `${c.why}. The end can come whenever you choose; we just won't bill a fight as the send-off. If the career changes, ask again from ${fmtDate(fc.farewell.until)}.`,
      facts: c.bars.map((b) => ({ k: b.k, v: b.met ? b.v : `${b.v}. Needs ${lowerStart(b.need)}`, tone: b.met ? "good" : undefined })),
    });
    touch(w);
    return { text: `${The(p.id)} said no: farewell fights are for its legends.`, msg: m.id };
  }
  return sendChoices(w, f, c.why);
}

interface Choice {
  f: Fighter;
  tag: string;
  why: string;
}

type Met = { id: string; r: "W" | "L" | "D" | "NC" };

/** Who the fighter has met, newest first: this world's fights, then the real ones before it. */
function meetings(w: World, f: Fighter, past?: FarewellPast): Met[] {
  const out: Met[] = [];
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done" || !b.res) continue;
    const side = b.a === f.id ? "a" : "b";
    out.push({ id: side === "a" ? b.b : b.a, r: b.res.method === "NC" ? "NC" : !b.res.winner ? "D" : b.res.winner === side ? "W" : "L" });
  }
  return [...out, ...(past?.met ?? [])];
}

const tally = (list: Met[]) => {
  const n = (r: Met["r"]) => list.filter((m) => m.r === r).length;
  return `${n("W")}-${n("L")}${n("D") ? `-${n("D")}` : ""}`;
};

function championHere(w: World, f: Fighter, promo: PromoId): boolean {
  return w.promos[promo].reigns.some((r) => r.fighter === f.id) || (promo === "ufc" && !!KNOWN_TITLES[f.id]);
}

/** Up to three opponents free for the card, each with what the fight would be. */
export function farewellOpponents(w: World, f: Fighter, ev: MMAEvent, past?: FarewellPast): Choice[] {
  const promo = ev.promo;
  const ps = w.promos[promo];
  const d = f.div;
  const champ = ps.champs[d] ?? null;
  const interim = ps.interim[d] ?? null;
  const s = PROMOTIONS[promo].short;
  const pool = rosterOf(w, promo, d).filter((x) => x.id !== f.id && !x.ctrl && x.status === "active" && !(f.gym && x.gym === f.gym) && readyFor(w, x, ev));
  const age = (x: Fighter) => Math.floor(ageAt(x.birth, w.day));
  const picks: Choice[] = [];
  const taken = new Set<string>();
  const add = (x: Fighter | undefined, tag: string, why: string) => {
    if (!x || taken.has(x.id) || picks.length >= 3) return;
    taken.add(x.id);
    picks.push({ f: x, tag, why });
  };
  // A champion's last fight is a defence, against a contender.
  if (champ === f.id || interim === f.id) {
    const named = ps.contender[d] ? pool.find((x) => x.id === ps.contender[d]) : undefined;
    if (named) add(named, "The No. 1 contender", `named for the next title shot, ${recordText(named)}`);
    const ranked = pool
      .map((x) => ({ x, r: rankOf(w, x) }))
      .filter((y) => y.x.id !== champ && y.x.id !== interim && y.r !== null && y.r > 0 && y.r <= 8)
      .sort((a, b) => a.r! - b.r!);
    for (const y of ranked) add(y.x, `The #${y.r} contender`, `${y.x.streak >= 2 ? `${y.x.streak} wins in a row` : `${age(y.x)} years old`}, ${recordText(y.x)}`);
    return picks;
  }
  // Belt holders fight for their belts.
  const free = pool.filter((x) => x.id !== champ && x.id !== interim);
  // Unfinished business: the last one who beat the fighter, or else a rematch or a trilogy.
  const met = meetings(w, f, past);
  const series = (id: string) => met.filter((m) => m.id === id);
  const metFree = [...new Set(met.map((m) => m.id))].map((id) => free.find((x) => x.id === id)).filter((x): x is Fighter => !!x);
  const beatMe = metFree.find((x) => series(x.id)[0].r === "L");
  if (beatMe) add(beatMe, "Unfinished business", `beat you the last time you met (${tally(series(beatMe.id))} between you)`);
  else {
    const again = [...metFree].sort((a, b) => b.pop - a.pop)[0];
    if (again) {
      const n = series(again.id).length;
      add(again, n === 1 ? "The rematch" : n === 2 ? "The trilogy" : `Fight number ${n + 1}`, `${tally(series(again.id))} between you in ${plural(n, "fight")}`);
    }
  }
  // A fellow veteran: a former champion, or a long career on these cards.
  const worth = (x: Fighter) => x.pop + (x.legacy ?? 0) * 0.5 + (championHere(w, x, promo) ? 25 : 0);
  const vet = free
    .filter((x) => !taken.has(x.id) && age(x) >= 30 && (championHere(w, x, promo) || stageFights(w, x, promo) >= 15 || (x.legacy ?? 0) >= 25))
    .sort((a, b) => worth(b) - worth(a))[0];
  if (vet) add(vet, championHere(w, vet, promo) ? "A former champion" : "A fellow veteran", `${championHere(w, vet, promo) ? `a former ${s} champion` : `a long career on ${s} cards`}, ${age(vet)} years old`);
  // The next generation: the best-ranked fighter under 30, or a young one on a run.
  const young =
    free.filter((x) => !taken.has(x.id) && age(x) < 30 && (rankOf(w, x) ?? 0) > 0).sort((a, b) => rankOf(w, a)! - rankOf(w, b)!)[0] ??
    free.filter((x) => !taken.has(x.id) && age(x) < 28 && x.streak >= 2).sort((a, b) => b.pop - a.pop)[0];
  if (young) add(young, "The next generation", `${age(young)} years old${young.streak >= 2 ? `, ${young.streak} wins in a row` : ", and rising"}`);
  // Short of three: the biggest names free.
  for (const x of [...free].sort((a, b) => b.pop - a.pop)) {
    if (picks.length >= 3) break;
    add(x, "A big name", `${rankLabel(w, x) ? `${rankLabel(w, x)}, ` : ""}popularity ${Math.round(x.pop)}`);
  }
  return picks;
}

/** The card for the farewell: a big one, in the fighter's country if the promotion has one there, eight weeks or more away. */
export function farewellEvent(w: World, f: Fighter): MMAEvent | null {
  if (!f.promo) return null;
  const ps = w.promos[f.promo];
  const champ = ps.champs[f.div] === f.id || ps.interim[f.div] === f.id;
  let best: MMAEvent | null = null;
  let top = -Infinity;
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (!ev || ev.promo !== f.promo || ev.status === "done" || ev.rtu || ev.champ) continue;
    if (ev.kind === "tryout" || ev.kind === "amateur" || ev.kind === "tournament") continue;
    // The UFC's title fights go on the numbered cards.
    if ((champ && !beltCard(ev)) || (ev.series && !onSeries(w, f, ev))) continue;
    const days = ev.day - w.day;
    if (days < 42 || days > 200 || !readyFor(w, f, ev)) continue;
    const s = (bigCard(ev) ? 3 : ev.series === "inner" || ev.series === "friday" ? 0 : ev.kind === "standard" ? 1 : 0) + (ev.country === f.country ? 4 : 0) + (days <= 120 ? 2 : days <= 160 ? 0 : -2) - days / 200;
    if (s > top) {
      top = s;
      best = ev;
    }
  }
  return best;
}

/** The message that books it: the card, the purse, and the opponents to pick from. */
function sendChoices(w: World, f: Fighter, why?: string): { text: string; msg?: string } {
  const st = farewellOf(w, f)!;
  const p = PROMOTIONS[st.promo];
  const from = `${p.short} matchmaker`;
  const lead = why ? `${why}. ` : "";
  // One choice open at a time.
  for (const m of w.inbox) {
    if (m.fighter === f.id && m.data?.farewell && m.needs && !m.done) {
      m.needs = false;
      m.done = "Replaced by a new message";
      m.read = true;
    }
  }
  const booked = f.booked ? w.bouts[f.booked] : null;
  if (booked && booked.status === "booked") {
    if (booked.pending || booked.promo !== st.promo) return { text: "Answer the fight offer on the table first." };
    const opp = w.fighters[booked.a === f.id ? booked.b : booked.a];
    const ev = w.events[booked.ev];
    const m = notify(w, {
      kind: "info",
      fighter: f.id,
      from,
      subject: `Your farewell: ${fullName(opp)} at ${ev?.name ?? "the next card"}?`,
      body: `${lead}You're booked against ${fullName(opp)} at ${ev?.name} on ${fmtDate(booked.day)}. We can bill that one as the farewell: it moves up the card and pays half as much again, and you retire after it, win or lose. Or keep it a normal fight; the yes holds until ${fmtDate(st.until)}.`,
      needs: true,
      facts: [
        { k: "The fight", v: `${fullName(opp)} (${recordText(opp)}${rankLabel(w, opp) ? `, ${rankLabel(w, opp)}` : ""})` },
        { k: "Card", v: `${ev?.name}, ${fmtDate(booked.day)}, ${ev?.city}` },
      ],
      actions: [
        { id: "farewell:this", label: "Make it the farewell", primary: true, hint: "Higher on the card for half as much again, and the last fight, win or lose." },
        { id: "farewell:later", label: "Not yet", hint: `A normal fight. The yes holds until ${fmtDate(st.until)}.` },
      ],
      data: { farewell: 1, bout: booked.id },
    });
    touch(w);
    return { text: `${The(p.id)} says yes.`, msg: m.id };
  }
  // A deal with no fights left: the farewell comes on a one-fight extension.
  let extended = false;
  if (f.contract && f.contract.promo === st.promo && f.contract.left <= 0) {
    f.contract.left = 1;
    f.contract.fights += 1;
    f.contract.end = Math.max(f.contract.end, w.day + 220);
    extended = true;
  }
  const ev = farewellEvent(w, f);
  const opts = ev ? farewellOpponents(w, f, ev, st.past) : [];
  if (!ev || !opts.length) {
    const m = notify(w, {
      kind: "info",
      fighter: f.id,
      from,
      subject: "Your farewell fight",
      body: `${lead}We'll bill your next fight as the farewell${ev ? ", but nobody at your weight is free for the next big card" : " as soon as you're fit to fight on one of our cards"}. Book it from your profile ${ev ? "in a few weeks" : "then"}: the yes holds until ${fmtDate(st.until)}.`,
      data: { farewell: 1 },
    });
    touch(w);
    return { text: `${The(p.id)} says yes: book the date from your profile ${ev ? "in a few weeks" : "when you're fit"}.`, msg: m.id };
  }
  const pay = fightOfferPay(w, f, st.promo, false);
  const champ = w.promos[st.promo].champs[f.div] === f.id || w.promos[st.promo].interim[f.div] === f.id;
  const home = ev.country === f.country;
  const facts: Fact[] = [
    { k: "Card", v: `${ev.name}, ${fmtDate(ev.day)}` },
    { k: "Where", v: `${ev.venue}, ${ev.city}, ${countryOf(ev.country).name}${home ? " (home soil)" : ""}`, tone: home ? "good" : undefined },
    { k: "Purse", v: `${money(farewellPay(pay.show))} + ${money(farewellPay(pay.win))} to win`, tone: "good" },
  ];
  const m = notify(w, {
    kind: "info",
    fighter: f.id,
    from,
    subject: `Your farewell fight: ${ev.name}`,
    body: `${lead}We'll bill your next fight as the farewell: ${ev.name} on ${fmtDate(ev.day)} in ${ev.city}${home ? ", on home soil" : ""}. It goes high on the card and pays half as much again${extended ? ", on a one-fight extension of your deal" : ""}${champ ? ". The belt is on the line one last time, so it's against a contender" : ", and you pick who's across the cage"}. Win or lose, you retire after it.`,
    needs: true,
    facts,
    actions: [...opts.map((o, i) => ({ id: `farewell:${o.f.id}`, label: `Fight ${fullName(o.f)}`, primary: i === 0, hint: `${o.tag}, ${recordText(o.f)}${rankLabel(w, o.f) ? `, ${rankLabel(w, o.f)}` : ""}. ${o.why.charAt(0).toUpperCase()}${o.why.slice(1).replace(/\.$/, "")}.` })), { id: "farewell:later", label: "Not yet", hint: "No fight is made. The door stays open." }],
    data: { farewell: 1, event: ev.id },
  });
  touch(w);
  return { text: `${The(p.id)} says yes: pick the opponent.`, msg: m.id };
}

/** The answer to a farewell message: an opponent picked, the booked fight made the farewell, or not yet. */
export function answerFarewell(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const st = f ? farewellOf(w, f) : undefined;
  if (!f || !st || !st.ok || f.status !== "active") return "The farewell is off.";
  const p = PROMOTIONS[st.promo];
  const pick = action.slice("farewell:".length);
  if (pick === "later") return `Not yet. ${The(p.id)}'s yes holds until ${fmtDate(st.until)}: book it from your profile.`;
  if (pick === "this") {
    const b = w.bouts[String(m.data?.bout ?? "")];
    if (!b || b.status !== "booked" || (b.a !== f.id && b.b !== f.id)) return "That fight is off.";
    return billBooked(w, f, b);
  }
  const ev = w.events[String(m.data?.event ?? "")];
  const opp = w.fighters[pick];
  if (f.booked || !ev || ev.status === "done" || !opp || opp.promo !== st.promo || !readyFor(w, f, ev) || !readyFor(w, opp, ev)) {
    // Taken since the message came: new choices.
    const again = f.booked ? null : sendChoices(w, f);
    return `${opp ? fullName(opp) : "That opponent"} is no longer free for that card.${again?.msg ? " The matchmaker has sent new choices." : ""}`;
  }
  const o = withRng(w, (rng) => offerFight(w, rng, ev, f, opp, "regular"));
  const b = o ? ev.bouts.map((id) => w.bouts[id]).find((x) => x?.pending === o.id) : undefined;
  if (!o || !b) return "The matchmaker couldn't make the fight.";
  // The pick was the yes: the offer it made needs no answer of its own.
  w.inbox = w.inbox.filter((x) => x.ref !== o.id);
  // A farewell is not an eliminator: the winner doesn't go on.
  if (b.kind === "eliminator") b.kind = o.kind = "regular";
  b.farewell = f.id;
  st.bout = b.id;
  // The usual purse, for a farewell called off; acceptFight pays the farewell's.
  st.was = { show: o.show, win: o.win };
  acceptFight(w, o.id);
  orderCard(w, ev);
  touch(w);
  return `It's set: the farewell fight against ${fullName(opp)} at ${ev.name}, ${fmtDate(ev.day)}.`;
}

/** A fight already signed, billed as the farewell: up the card, and the purse goes up by half. */
function billBooked(w: World, f: Fighter, b: Bout): string {
  const st = farewellOf(w, f)!;
  const side = b.a === f.id ? "a" : "b";
  const pu = b.purses?.[side];
  if (pu) {
    st.was = { show: pu.show, win: pu.win };
    pu.show = farewellPay(pu.show);
    pu.win = farewellPay(pu.win);
  }
  if (b.kind === "eliminator") b.kind = "regular";
  b.farewell = f.id;
  st.bout = b.id;
  const ev = w.events[b.ev];
  if (ev) orderCard(w, ev);
  const opp = w.fighters[side === "a" ? b.b : b.a];
  addNews(w, { kind: "booking", promo: b.promo, ev: b.ev, fighters: [f.id, opp.id], big: true, text: `${fullName(f)} will retire after ${ev?.name ?? "the next fight"}: the fight with ${fullName(opp)} is the farewell.` });
  touch(w);
  return `${ev?.name ?? "The fight"} is the farewell: you retire after the fight with ${fullName(opp)}.`;
}

/** Keep fighting after all: the fight stays on as a normal one, and the promotion won't bill another for a while. */
export function callOffFarewell(w: World, f: Fighter): string {
  const fc = w.career.fc[f.id];
  const st = farewellOf(w, f);
  if (!fc || !st) return "";
  const p = PROMOTIONS[st.promo];
  const b = farewellBout(w, f);
  if (b) {
    delete b.farewell;
    const side = b.a === f.id ? "a" : "b";
    const pu = b.purses?.[side];
    if (pu) {
      pu.show = st.was?.show ?? Math.round(pu.show / 1.5 / 100) * 100;
      pu.win = st.was?.win ?? Math.round(pu.win / 1.5 / 100) * 100;
    }
    const ev = w.events[b.ev];
    if (ev) orderCard(w, ev);
    const opp = w.fighters[side === "a" ? b.b : b.a];
    addNews(w, { kind: "other", promo: b.promo, ev: b.ev, fighters: [f.id, opp.id], text: `${fullName(f)} isn't retiring after all: the fight with ${fullName(opp)}${ev ? ` at ${ev.name}` : ""} goes on, no longer billed as a farewell.` });
  }
  adjustRapport(w, f, st.promo, -4, "Called off the farewell fight");
  fc.farewell = { promo: st.promo, day: w.day, ok: false, called: true, until: w.day + NO_DAYS, past: st.past };
  touch(w);
  return `The farewell is off${b ? ": the fight goes on at the usual purse" : ""}. ${The(p.id)} won't bill another before ${fmtDate(fc.farewell.until)}.`;
}

/** After a card: whoever fought their farewell on it retires. */
export function farewellAfterNight(w: World, ev: MMAEvent): void {
  // A client's night is seen to the end first: the news comes with the morning (farewellDaily).
  if (ev.status !== "done" || w.career.mode === "manager") return;
  for (const id of ev.bouts) {
    const b = w.bouts[id];
    if (!b?.farewell || b.status !== "done") continue;
    const f = w.fighters[b.farewell];
    if (f?.ctrl && f.status === "active" && w.career.fighters.includes(f.id)) retirePlayer(w, f, { farewell: b });
  }
}

/** Daily: a farewell fought on another path retires the fighter; one that fell through is billed again. */
export function farewellDaily(w: World): void {
  for (const id of [...w.career.fighters]) {
    const f = w.fighters[id];
    const st = f ? farewellOf(w, f) : undefined;
    if (!f || !st?.bout) continue;
    const b = w.bouts[st.bout];
    if (b?.status === "done") {
      if (f.status === "active" && b.farewell === f.id) retirePlayer(w, f, { farewell: b });
      continue;
    }
    if (b && b.status === "booked" && b.farewell === f.id && (b.a === f.id || b.b === f.id)) continue;
    // Off: the farewell isn't. The next fight is billed instead.
    st.bout = undefined;
    st.was = undefined;
    if (f.status !== "active" || !st.ok) continue;
    if (b?.farewell === f.id) delete b.farewell;
    const p = PROMOTIONS[st.promo];
    notify(w, {
      kind: "info",
      fighter: f.id,
      from: `${p.short} matchmaker`,
      subject: "The farewell fight is off",
      body: `${b?.why ? `${b.why.charAt(0).toUpperCase()}${b.why.slice(1).replace(/\.$/, "")}. ` : ""}The farewell isn't: we'll bill another fight as the send-off.`,
    });
    sendChoices(w, f);
  }
}
