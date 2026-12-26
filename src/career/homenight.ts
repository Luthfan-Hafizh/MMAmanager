// A main event at home. A ranked fighter or a champion can ask the promotion for a card in their own
// country with their name at the top of it, the way the UFC takes a Fight Night to a fighter's home
// and lets them headline. The matchmaker answers in a few days, on the ranking, the form, the name,
// how well they get on and what the country is as a market. A yes finds the night (a card already
// going there, or one that can move), and the fight comes with it: five rounds, top of the bill.

import { noise, type Rng } from "../core/rng";
import { fmtDate, isMonday, ymd } from "../core/time";
import { capital, clamp, plural, lowerStart } from "../core/util";
import { readerWords } from "./clientwords";
import { clockOf } from "../data/clock";
import { countryOf, landOf } from "../data/countries";
import { PROMOTIONS, type PromoId, the, The } from "../data/promotions";
import type { Bout, Fact, Fighter, MMAEvent, Message, World } from "../model/types";
import { hallFor, takeTo } from "../world/calendar";
import { addNews, availableFrom, fullName, isChampion, isInterim, rankOf, touch, withRng } from "../world/core";
import { defenceGap, offerFight, orderCard, wantsOffer } from "../world/matchmaking";
import { fansIn } from "./fans";
import { notify } from "./inbox";
import { adjustRapport, rapport } from "./promoter";
import { onSeries } from "../world/oneseries";

export interface HomePlace {
  city: string;
  country: string;
  /** The promotion isn't taking cards to the country itself: the nearest place it goes. */
  near?: boolean;
}

/** Countries the big promotions aren't taking cards to, and the nearest place they go. */
const NEAREST: Record<string, string> = {
  RU: "Abu Dhabi, AE", IR: "Abu Dhabi, AE", AF: "Abu Dhabi, AE", SY: "Abu Dhabi, AE",
  UA: "Warsaw, PL", BY: "Warsaw, PL", CU: "Miami, US", VE: "Miami, US", MM: "Bangkok, TH",
};

/** Second cities with an arena for a big show, in countries where the biggest promotions would otherwise pick the capital. */
const ARENA_TOWNS = new Set(["Barcelona", "Milan", "Turin", "Gothenburg", "Rotterdam", "Busan", "Guadalajara", "Monterrey", "Astana", "Porto", "Batumi"]);

const split = (s: string) => {
  const [city, country] = s.split(", ");
  return { city, country: country ?? "US" };
};

/** Where a card at home would be: the fighter's own city if it holds shows, else the nearest big one. Null when the promotion never goes there. */
export function homePlace(f: Fighter, promo: PromoId): HomePlace | null {
  const p = PROMOTIONS[promo];
  const own = p.cities.map(split).filter((c) => c.country === f.country).map((c) => c.city);
  const big = p.tier === "major" || p.tier === "league";
  // A regional show stays in its region: only the countries it already visits.
  if (!big && !own.length) return null;
  if (big && NEAREST[f.country]) return { ...split(NEAREST[f.country]), near: true };
  const land = countryOf(f.country);
  const known = [...new Set([...own, ...(land.cities ?? [])])];
  // The fighter's own town, when a show this size goes to towns like it: a big fight country, or a town with an arena.
  if (known.includes(f.hometown) && (!big || land.talent >= 5 || own.includes(f.hometown) || ARENA_TOWNS.has(f.hometown))) return { city: f.hometown, country: f.country };
  // A small town: a big city on the same clock, not the promotion's own base.
  const list = known.filter((c) => c !== "Las Vegas");
  const hour = clockOf(f.hometown, f.country);
  const city = list.find((c) => clockOf(c, f.country) === hour) ?? list[0] ?? f.hometown;
  return city ? { city, country: f.country } : null;
}

const holder = (w: World, f: Fighter) => isChampion(w, f) || isInterim(w, f);

/** Ranked, or with a belt, at a show that keeps rankings: the ones a promotion builds a home card around. */
export function mayHeadline(w: World, f: Fighter): boolean {
  return f.status === "active" && !!f.promo && PROMOTIONS[f.promo].rankSize > 0 && rankOf(w, f) !== null && !!homePlace(f, f.promo);
}

/** Days before the promotion talks about it again: after a not yet, a no, a night that was agreed, and one that fell through. */
const WAIT = { later: 90, no: 150, yes: 540, off: 60 };

export interface AskCheck {
  ok: boolean;
  why: string;
}

export function canAskHome(w: World, f: Fighter): AskCheck {
  const no = (why: string) => ({ ok: false, why: readerWords(w, f, why) });
  if (!mayHeadline(w, f)) return no("Ranked fighters and champions can ask for a card at home.");
  const promo = f.promo!;
  const h = w.career.fc[f.id]?.homeNight;
  if (h && h.outcome === undefined) return no(`Waiting for ${the(promo)}'s answer (by ${fmtDate(h.due)}).`);
  const ev = h?.ev ? w.events[h.ev] : undefined;
  if (h?.outcome === "yes" && ev && ev.status !== "done" && ev.day >= w.day) return no(`Agreed: the main event of ${ev.name} in ${ev.city}, ${fmtDate(ev.day)}.`);
  if (h?.outcome && w.day < h.day + WAIT[h.outcome]) return no(`${h.outcome === "yes" ? `You had your night at home` : h.outcome === "off" ? "The last night at home went on without you" : h.outcome === "later" ? `${The(promo)} said not yet on ${fmtDate(h.day)}` : `${The(promo)} said no on ${fmtDate(h.day)}`}: ask again from ${fmtDate(h.day + WAIT[h.outcome])}.`);
  if (w.promos[promo].contender[f.div] === f.id && w.promos[promo].champs[f.div]) return no("You're next for the belt: the title fight comes first.");
  if (f.contract && f.contract.left <= 0) return no("The deal is done: sign a new one first.");
  return { ok: true, why: "" };
}

/** How soon a night at home could be: the next card that isn't made yet, fit, rested, and clear of a booked fight. */
function soonest(w: World, f: Fighter): number {
  const p = PROMOTIONS[f.promo!];
  const b = f.booked ? w.bouts[f.booked] : undefined;
  let day = Math.max(w.day + p.lead + 5, availableFrom(f) + 28);
  if (b && b.status === "booked") day = Math.max(day, b.day + 84);
  // A champion asking for the night wants the fight: a plan of big fights only doesn't put it off.
  else if (f.lastFight !== null) day = Math.max(day, f.lastFight + (holder(w, f) ? Math.min(defenceGap(w, f, p.tier), 150) - 20 : 70));
  return day;
}

/** The night itself: a card already going to the country, or the next one that can move there. */
export function homeCard(w: World, f: Fighter, place: HomePlace): { ev: MMAEvent; there: boolean } | null {
  const promo = f.promo!;
  const from = soonest(w, f);
  // The UFC puts its belts on the numbered cards; a Fight Night is the contender's to headline.
  const kind = promo !== "ufc" ? null : holder(w, f) ? "numbered" : "fightnight";
  const list = w.upcoming
    .map((id) => w.events[id])
    .filter((e): e is MMAEvent => !!e && e.promo === promo && e.status === "planned" && e.day >= from && e.day <= w.day + 230 && !e.rtu && !e.champ && !e.home && (!e.series || e.series === "numbered" || (e.country === place.country && onSeries(w, f, e))) && (!kind || e.kind === kind) && !e.bouts.some((id) => w.bouts[id]?.headline || w.bouts[id]?.kind === "title"));
  const there = list.filter((e) => e.country === place.country);
  const same = there.find((e) => e.city === place.city) ?? there[0];
  if (same) return { ev: same, there: true };
  const free = list.filter((e) => !e.real && !e.special);
  // The shows in the promotion's own building move first: nobody has bought a ticket for those.
  const ev = free.find((e) => e.city === "Las Vegas") ?? free[0];
  return ev ? { ev, there: false } : null;
}

export type HomeVerdict = "yes" | "later" | "no";

export interface HomeCase {
  score: number;
  verdict: HomeVerdict;
  reasons: { text: string; d: number }[];
}

/** Why the promotion would build a card around this fighter at home, or wouldn't: the case, scored. */
export function homeCase(w: World, f: Fighter): HomeCase {
  const R: { text: string; d: number }[] = [];
  const add = (d: number, text: string) => {
    const v = Math.round(d);
    if (v) R.push({ text, d: v });
  };
  const promo = f.promo!;
  const p = PROMOTIONS[promo];
  const place = homePlace(f, promo);
  const r = rankOf(w, f);
  if (isChampion(w, f)) add(34, "The champion: the biggest night a country can have");
  else if (isInterim(w, f)) add(28, "The interim champion");
  else if (r !== null) add(r <= 5 ? 24 : r <= 10 ? 14 : 6, `Ranked #${r}`);
  if (f.streak > 0) add(Math.min(f.streak, 4) * 5, `${plural(f.streak, "win")} in a row`);
  else if (f.streak < 0) add(f.streak * 12, `${plural(-f.streak, "loss", "losses")} in a row`);
  add((f.pop - 40) * 0.5, f.pop >= 40 ? "A name that sells tickets" : "Not a big enough name yet to fill an arena");
  const rap = rapport(w, f.id, promo);
  add((rap - 50) * 0.3, rap >= 50 ? "A good relationship with the matchmaker" : "A poor relationship with the matchmaker");
  if (place) {
    const land = countryOf(place.country);
    const at = landOf(place.country);
    const card = homeCard(w, f, place);
    if (card?.there) add(20, `${The(p.id)} is going to ${card.ev.city} anyway, on ${fmtDate(card.ev.day)}`);
    const past = Object.values(w.events).filter((e) => e.promo === promo && e.status === "done" && e.country === place.country && e.kind !== "tournament");
    const last = past.length ? Math.max(...past.map((e) => e.day)) : null;
    if (!card?.there) {
      if (last !== null && w.day - last < 240) add(-10, `${The(p.id)} was in ${at} in ${monthOf(last)}`);
      else if (last === null || w.day - last > 730) add(5, `A crowd in ${at} that has been waiting for a card`);
      add(land.talent >= 10 ? 10 : land.talent >= 3 ? 5 : land.talent < 1 ? -6 : 0, land.talent >= 3 ? `${capital(at)} fills arenas` : `${capital(at)} is a small market: the name has to sell it`);
    }
    const fans = fansIn(w, f, place.country);
    if (fans >= 50) add(6, `A following in ${at}`);
  }
  R.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const score = clamp(20 + R.reduce((a, x) => a + x.d, 0), 0, 100);
  return { score, verdict: score >= 50 ? "yes" : score >= 30 ? "later" : "no", reasons: R };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthOf = (day: number) => MONTHS[ymd(day).m];

/** What would turn a no into a yes, in the matchmaker's words. */
function whatElse(w: World, f: Fighter): string {
  const r = rankOf(w, f);
  const out: string[] = [];
  if (f.streak < 2 && !isChampion(w, f)) out.push(f.streak < 0 ? "a win, and another one after it" : "two or three wins in a row");
  if (r !== null && r > 10) out.push("a place in the top ten");
  else if (r !== null && r > 5) out.push("a place in the top five");
  if (f.pop < 45) out.push("a bigger name");
  if (rapport(w, f.id, f.promo!) < 45) out.push("a better relationship with the matchmaker");
  return out.length ? out.slice(0, 2).join(" and ") : "another win";
}

/** Put it to the promotion: the matchmaker answers in a few days. */
export function askHome(w: World, f: Fighter): string {
  const chk = canAskHome(w, f);
  if (!chk.ok) return chk.why;
  const fc = w.career.fc[f.id];
  const place = homePlace(f, f.promo!);
  if (!fc || !place) return "";
  const due = w.day + withRng(w, (rng) => rng.int(2, 4));
  fc.homeNight = { day: w.day, due };
  touch(w);
  return `Asked ${the(f.promo!)} for a main event in ${place.city}: the answer comes by ${fmtDate(due)}.`;
}

/** "home:ask" or "home:no", from the manager's tip. */
export function answerHome(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  if (!f) return "";
  return action === "home:ask" ? askHome(w, f) : `Another time: the question is on the Contracts page, under A main event ${f.promo && homePlace(f, f.promo)?.near ? "near" : "at"} home.`;
}

/** Each day: the answers that are due; on Mondays, a word from the manager the first time the promotion would listen. */
export function homeNightDaily(w: World, rng: Rng): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc) continue;
    const h = fc.homeNight;
    if (h && h.outcome === undefined && w.day >= h.due) reply(w, rng, f);
    else if (h?.outcome === "yes" && h.ev) keep(w, rng, f);
    else if (!h && isMonday(w.day) && fc.homeTip === undefined && mayHeadline(w, f) && canAskHome(w, f).ok) tip(w, f);
  }
}

function tip(w: World, f: Fighter): void {
  const c = homeCase(w, f);
  const place = homePlace(f, f.promo!)!;
  if (c.verdict !== "yes" || f.booked || !homeCard(w, f, place)) return;
  w.career.fc[f.id].homeTip = w.day;
  const you = w.career.mode === "fighter" ? "you" : fullName(f);
  notify(w, {
    kind: "contract",
    fighter: f.id,
    from: w.career.fc[f.id].manager?.name ?? (w.career.mode === "manager" ? "Your matchmaking desk" : "Head coach"),
    subject: `A main event in ${place.city}?`,
    body: `${The(f.promo!)} builds cards around fighters like ${you} now. Ask it for one ${place.near ? `as close to home as it goes, in ${place.city}` : `at home, in ${place.city}`}, with ${you} in the main event: five rounds and ${place.near ? "a crowd that travelled for it" : "your own crowd"}. I think it would listen. You can ask any time on the Contracts page, under A main event ${place.near ? "near" : "at"} home.`,
    facts: c.reasons.slice(0, 3).map(reasonFact),
    actions: [
      { id: "home:ask", label: `Ask ${the(f.promo!)}`, primary: true, hint: "A yes puts the next fight at the top of that card, over five rounds." },
      { id: "home:no", label: "Not now", hint: "Nothing changes. It can be asked any time on the Contracts page." },
    ],
  });
}

const reasonFact = (r: { text: string; d: number }): Fact => ({ k: r.text, v: `${r.d > 0 ? "+" : ""}${r.d}`, tone: r.d > 0 ? "good" : "bad" });

function reply(w: World, rng: Rng, f: Fighter): void {
  const fc = w.career.fc[f.id];
  const h = fc.homeNight!;
  h.day = w.day;
  const you = w.career.mode === "fighter" ? "you" : fullName(f);
  const promo = f.promo;
  const place = promo && mayHeadline(w, f) ? homePlace(f, promo) : null;
  if (!promo || !place) {
    h.outcome = "later";
    h.day = w.day - WAIT.later;
    notify(w, { kind: "contract", fighter: f.id, from: "The matchmaker", subject: "About the card at home", body: "A card is built around a ranked fighter or a champion, and that's no longer the case. Ask again when it is." });
    return;
  }
  const p = PROMOTIONS[promo];
  const from = `${p.short} matchmaker`;
  const c = homeCase(w, f);
  const facts: Fact[] = [{ k: "The case", v: `${c.score} of 100`, tone: c.verdict === "yes" ? "good" : c.verdict === "later" ? "warn" : "bad" }, ...c.reasons.slice(0, 4).map(reasonFact)];
  if (c.verdict !== "yes") {
    h.outcome = c.verdict;
    const bad = c.reasons.find((r) => r.d < 0);
    notify(w, {
      kind: "contract",
      fighter: f.id,
      from,
      subject: c.verdict === "later" ? `A card in ${place.city}: not yet` : `No card in ${place.city} for now`,
      body: c.verdict === "later"
        ? `${The(p.id)} likes the idea of a night in ${place.city} with ${you} at the top of it, but not yet. Come back with ${whatElse(w, f)}. Ask again from ${fmtDate(w.day + WAIT.later)}.`
        : `${The(p.id)} won't build a card around ${you} now${bad ? `: ${lowerStart(bad.text)}` : ""}. Come back with ${whatElse(w, f)}. Ask again from ${fmtDate(w.day + WAIT.no)}.`,
      facts,
    });
    return;
  }
  const card = homeCard(w, f, place);
  if (!card) {
    // The case is made and no night fits: the door stays open, and the wait is short.
    h.outcome = "later";
    h.day = w.day - WAIT.later + 30;
    notify(w, { kind: "contract", fighter: f.id, from, subject: `A card in ${place.city}: no night free yet`, body: `${The(p.id)} wants to do it, but no card in the next seven months can move to ${place.city} and leave ${you} a full camp. Ask again from ${fmtDate(w.day + 30)}: the calendar will have more on it.`, facts });
    return;
  }
  const { ev, there } = card;
  h.outcome = "yes";
  agree(w, f, card, place);
  adjustRapport(w, f, promo, 1, `A main event in ${ev.city}, agreed`);
  // The fight comes with it, unless one is booked or on the table first: then it's made with the card.
  const o = wantsOffer(w, f, ev) ? offerFight(w, rng, ev, f) : null;
  orderCard(w, ev);
  const opp = o ? w.fighters[o.opp] : undefined;
  const home = place.near ? `as close to home as ${the(p.id)} goes` : "at home";
  notify(w, {
    kind: "contract",
    fighter: f.id,
    from,
    subject: `Yes: you headline in ${ev.city}`,
    body: `${there ? `${The(p.id)} is in ${ev.city} on ${fmtDate(ev.day)}, and the main event is ${w.career.mode === "fighter" ? "yours" : `${fullName(f)}'s`}` : `${The(p.id)} takes its ${fmtDate(ev.day)} card to ${ev.city}, with ${you} in the main event`}: five rounds, ${home}. ${opp ? `The opponent is ${fullName(opp)}, and the bout agreement is in Messages.` : `The opponent comes when the card is made, about ${plural(Math.round(p.lead / 7), "week")} before the night.`}`,
    facts: [
      { k: "The night", v: `${fmtDate(ev.day)}, ${ev.venue}, ${ev.city}`, tone: "good" },
      ...(opp ? [{ k: "Against", v: `${fullName(opp)} (${opp.rec.w}-${opp.rec.l}${opp.rec.d ? `-${opp.rec.d}` : ""})` }] : [{ k: "Before it", v: "No other fight in the ten weeks before" }]),
      ...facts,
    ],
  });
  addNews(w, { kind: "booking", promo, ev: ev.id, fighters: [f.id], big: true, text: `${there ? `${fullName(f)} will headline ${the(p.id)}'s night in ${ev.city}` : `${The(p.id)} goes to ${ev.city}`} on ${fmtDate(ev.day)}${there ? "" : `: ${fullName(f)} headlines${place.near ? "" : " at home"}`}.` });
  touch(w);
}

/** The card is this fighter's: it goes to the place if it isn't going there already, and nothing else moves it. */
function agree(w: World, f: Fighter, card: { ev: MMAEvent; there: boolean }, place: HomePlace): void {
  const fc = w.career.fc[f.id];
  const h = fc.homeNight!;
  const { ev, there } = card;
  h.ev = ev.id;
  h.was = there ? undefined : { city: ev.city, country: ev.country, venue: ev.venue };
  if (!there) takeTo(w, ev, place.city, place.country, hallFor(place.city, ev.promo, ev.kind === "numbered"));
  ev.home = f.id;
  fc.life = fc.life ?? { last: -999, seen: {} };
  // The matchmaker reads this when the fight is made (world/matchmaking.ts): the card is this fighter's to headline.
  fc.life.flags = { ...fc.life.flags, homeEv: ev.id };
  // The promotion's own idea of a homecoming (a life event) has had its answer.
  fc.life.seen.homecard = w.day;
}

/** The promise is over: the card is anybody's again. */
function release(w: World, f: Fighter, ev: MMAEvent | undefined): void {
  if (ev?.home === f.id) ev.home = undefined;
  const flags = w.career.fc[f.id]?.life?.flags;
  if (flags && flags.homeEv === ev?.id) delete flags.homeEv;
}

/**
 * The main event at home moved to another card (postponed, or an opponent who needs the time): the
 * night is over for this fighter, and the fight isn't the top of the bill wherever it went. What to
 * say about it, or nothing when it wasn't a night at home.
 */
export function homeLeft(w: World, f: Fighter, b: Bout, from: MMAEvent, to: MMAEvent): string {
  const fc = w.career.fc[f.id];
  const h = fc?.homeNight;
  const asked = h?.outcome === "yes" && h.ev === from.id;
  if (!asked && fc?.life?.flags?.homeEv !== from.id) return "";
  release(w, f, from);
  b.headline = undefined;
  if (asked) {
    h.outcome = "off";
    h.day = w.day;
  }
  const again = asked ? ` Ask for another night at home from ${fmtDate(w.day + WAIT.off)}.` : "";
  return to.country === from.country ? ` It isn't the night in ${from.city} any more, and not the main event.${again}` : ` It isn't at home any more: the new date is in ${to.city}.${again}`;
}

/** Days a fight needs on the calendar to come with a camp (world/matchmaking.ts). */
const CAMP_DAYS = 28;

/**
 * The promise kept, day by day: a belt won on the way makes the night bigger (the UFC's belts are for
 * the numbered cards), the offer is made as soon as it can be, and a night that can't happen any more
 * (hurt, gone, turned down) is said out loud instead of going quiet.
 */
function keep(w: World, rng: Rng, f: Fighter): void {
  const fc = w.career.fc[f.id];
  const h = fc.homeNight!;
  const ev = w.events[h.ev!];
  if (!ev || ev.status === "done" || ev.day < w.day) {
    if (ev?.home === f.id) release(w, f, ev);
    return;
  }
  const bout = f.booked ? w.bouts[f.booked] : undefined;
  if (bout?.ev === ev.id) return;
  const p = PROMOTIONS[ev.promo];
  const from = `${p.short} matchmaker`;
  // `longer`: days on top of the usual wait, for a night turned down.
  const off = (subject: string, body: string, longer = 0) => {
    release(w, f, ev);
    h.outcome = "off";
    h.day = w.day + longer;
    notify(w, { kind: "contract", fighter: f.id, from, subject, body: `${body} Ask for another from ${fmtDate(h.day + WAIT.off)}.` });
  };
  // Gone from the promotion, or from the sport: nothing to say.
  if (f.promo !== ev.promo || f.status !== "active") {
    release(w, f, ev);
    h.outcome = "off";
    h.day = w.day;
    return;
  }
  const you = w.career.mode === "fighter" ? "you" : fullName(f);
  const You = w.career.mode === "fighter" ? "You" : fullName(f);
  if (ev.promo === "ufc" && ev.kind !== "numbered" && holder(w, f)) {
    // A belt since the yes: it's a title fight now, on the next numbered card that can go there.
    const place = homePlace(f, ev.promo);
    const was = h.was;
    release(w, f, ev);
    const next = place ? homeCard(w, f, place) : null;
    if (!place || !next) {
      ev.home = f.id;
      return off(`The night in ${ev.city}, after the belt`, `A belt is fought for on the numbered cards, and none of the next ones can go to ${ev.city}. The ${fmtDate(ev.day)} card goes on without ${you}.`);
    }
    const old = { day: ev.day, city: ev.city };
    // The smaller card goes back where it was, if nobody is on it yet.
    if (was && ev.status === "planned" && !ev.bouts.length) takeTo(w, ev, was.city, was.country, was.venue);
    agree(w, f, next, place);
    notify(w, {
      kind: "contract",
      fighter: f.id,
      from,
      subject: `${next.ev.city} gets a title fight`,
      body: `${You} ${w.career.mode === "fighter" ? "have" : "has"} a belt now, and belts are fought for on the numbered cards. So the night at home gets bigger: not the ${fmtDate(old.day)} card, but ${next.ev.name} in ${next.ev.city}, with the title on the line and ${you} at the top of it.`,
      facts: [{ k: "The night", v: `${fmtDate(next.ev.day)}, ${next.ev.venue}, ${next.ev.city}`, tone: "good" }, { k: "Was", v: `${fmtDate(old.day)}, a Fight Night in ${old.city}` }],
    });
    addNews(w, { kind: "booking", promo: ev.promo, ev: next.ev.id, fighters: [f.id], big: true, text: `${next.ev.name} goes to ${next.ev.city} on ${fmtDate(next.ev.day)}: ${fullName(f)} defends the belt ${place.near ? "there" : "at home"}.` });
    touch(w);
    return;
  }
  const offers = w.career.fightOffers.filter((o) => o.fighter === f.id && o.ev === ev.id);
  if (offers.some((o) => o.status === "open")) return;
  const left = ev.day - w.day;
  if (left > p.lead) return; // the card isn't being made yet
  const no = offers.find((o) => o.status === "declined" || o.status === "expired");
  // Waiting for the belt instead is no refusal; a main event asked for and then turned down is.
  if (no) return off(`${ev.city} goes on without ${you}`, no.home === "contender" ? `The belt comes first, then: ${ev.name} in ${ev.city} goes on with somebody else at the top of it.` : `${You} turned the main event down, so ${ev.name} in ${ev.city} goes on with somebody else at the top of it.`, no.home === "contender" ? 0 : 90);
  if (availableFrom(f) > ev.day - 21) {
    // Signed for it and then out of it: the card was made, and somebody else is at the top of it now.
    if (offers.some((o) => o.status === "accepted")) return off(`${ev.city} goes on without ${you}`, `${You} won't be fit for ${fmtDate(ev.day)}, so the card in ${ev.city} goes on with another main event. ${The(p.id)} would still like to do it another time.`);
    return off(`The night in ${ev.city}: not fit in time`, `${You} won't be fit for ${fmtDate(ev.day)}, and the card is being made now. It goes on without ${you}; ${the(p.id)} would still like to do it another time.`);
  }
  if (left < CAMP_DAYS) return off(`The night in ${ev.city}: no fight`, `${The(p.id)} couldn't find ${you} the right opponent in time, and there's no camp left to have. ${ev.name} goes on without ${you}.`);
  if ((isMonday(w.day) || left === p.lead) && wantsOffer(w, f, ev) && offerFight(w, rng, ev, f)) orderCard(w, ev);
}

/** How the chances look from here, for the page: a little fog, as the matchmaker keeps the exact answer to themselves. */
export function homeOutlook(w: World, f: Fighter): { word: string; tone: "good" | "warn" | "bad"; c: HomeCase } {
  const c = homeCase(w, f);
  const s = c.score + (noise(`home:${f.id}:${ymd(w.day).y}:${ymd(w.day).m}`) - 0.5) * 6;
  return s >= 52 ? { word: "Likely", tone: "good", c } : s >= 42 ? { word: "Could go either way", tone: "warn", c } : { word: "Not yet", tone: "bad", c };
}
