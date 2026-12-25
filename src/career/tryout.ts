// The Contender Series. Most fighters reach the UFC from the regional scene the
// way they do in real life, through Dana White's tryouts: an invitation in early
// summer, one fight on a Tuesday night in Las Vegas between August and October,
// and a UFC contract for a winner who impresses (most finishers, many of the
// dominant decisions, a few of the close ones). Losing there costs only the
// chance: the fighter goes back to the regional show and can be asked again.

import type { Rng } from "../core/rng";
import { fmtDate, ymd, dayOf } from "../core/time";
import type { DivisionId } from "../data/divisions";
import { PROMOTIONS, type PromoId, the } from "../data/promotions";
import { ovrOf } from "../model/attributes";
import type { Fighter, Message, MMAEvent, World } from "../model/types";
import { addNews, availableFrom, fullName, isChampion, touch } from "../world/core";
import { metRecently, offerFight, orderCard, withdraw } from "../world/matchmaking";
import { setOdds } from "../world/odds";
import { tryoutProspect } from "../world/market";
import { closeMessages, notify } from "./inbox";
import { acceptFight, declineFight } from "./offers";
import { heldByBracket } from "../world/grandprix";
import { withA } from "../core/util";

/** The season a Contender Series week belongs to (2017 was the first). */
export function seasonOf(ev: MMAEvent): number {
  return ymd(ev.day).y - 2016;
}

/** This season's weeks whose cards aren't made yet, soonest first. */
export function openWeeks(w: World): MMAEvent[] {
  const lead = PROMOTIONS.dwcs.lead;
  const out: MMAEvent[] = [];
  for (const id of w.upcoming) {
    const e = w.events[id];
    if (!e || e.promo !== "dwcs" || e.status !== "planned" || e.day - lead < w.day + 7) continue;
    if (out.length && seasonOf(e) !== seasonOf(out[0])) break;
    out.push(e);
  }
  return out;
}

/**
 * Why the scouts would invite a fighter to this week's season, or null: a
 * regional or local fighter, never in the UFC, 33 or younger, five wins or more
 * at the level the UFC looks for, and the record (a belt, a run, or a clean one).
 */
export function tryoutReady(w: World, f: Fighter, week: MMAEvent): string | null {
  if (!f.promo || f.status !== "active" || heldByBracket(w, f)) return null;
  const tier = PROMOTIONS[f.promo].tier;
  if (tier !== "regional" && tier !== "local") return null;
  if (f.tags?.includes("ufc-alum")) return null;
  if ((week.day - f.birth) / 365.25 > 33) return null;
  const { w: won, l: lost } = f.rec;
  // A young prospect unbeaten or nearly gets a look before the overall catches up.
  const young = (week.day - f.birth) / 365.25 <= 26 && lost <= Math.max(1, won / 4) && ovrOf(f.attrs) >= 59;
  if (won < 5 || (ovrOf(f.attrs) < 62 && !young)) return null;
  if (availableFrom(f) > week.day - 28) return null;
  if (isChampion(w, f)) return `the ${PROMOTIONS[f.promo].short} title`;
  if (young && ovrOf(f.attrs) < 62) return `${withA(`${won}-${lost}`)} record at ${Math.floor((week.day - f.birth) / 365.25)}`;
  if (f.streak >= 3) return `${f.streak} wins in a row`;
  if (f.streak >= 1 && lost <= Math.max(2, won / 2)) return withA(`${won}-${lost} record`);
  return null;
}

/** The looser bar for a fighter put on the list by a pitch: four wins, a 58 overall, 33 or younger. */
export function pitchedReady(w: World, f: Fighter, week: MMAEvent): string | null {
  if (!f.promo || f.status !== "active" || heldByBracket(w, f)) return null;
  const tier = PROMOTIONS[f.promo].tier;
  if (tier !== "regional" && tier !== "local") return null;
  if (f.tags?.includes("ufc-alum")) return null;
  if ((week.day - f.birth) / 365.25 > 33) return null;
  if (f.rec.w < 4 || f.rec.l > f.rec.w || ovrOf(f.attrs) < 58) return null;
  if (availableFrom(f) > week.day - 28) return null;
  return withA(`${f.rec.w}-${f.rec.l} record`);
}

/** A pitch the UFC said yes to, in season: this season's invitation, now. False when the season's cards are gone. */
export function pitchedInvite(w: World, f: Fighter): boolean {
  const weeks = openWeeks(w);
  if (weeks.length < 2 || weeks[0].day - w.day > 110) return false;
  const fc = w.career.fc[f.id];
  const season = seasonOf(weeks[0]);
  if (!fc || (fc.tryout && fc.tryout.season === season)) return false;
  const why = tryoutReady(w, f, weeks[0]) ?? pitchedReady(w, f, weeks[0]);
  if (!why) return false;
  invite(w, f, season, weeks, `${why}, and your pitch`);
  return true;
}

/** The season the next invitations go out for (this year's, if they haven't yet). */
export function nextSeason(w: World): number {
  const weeks = openWeeks(w);
  const y = ymd(w.day).y;
  return weeks.length ? seasonOf(weeks[0]) : y - 2016 + (w.day > dayOf(y, 9, 15) ? 1 : 0);
}

function refOf(season: number, f: Fighter): string {
  return `tryout:${season}:${f.id}`;
}

/**
 * Monthly, from early summer: the invitations. A fighter who qualifies hears
 * from the Contender Series once a season (a champion or a real talent almost
 * surely); an invitation left two weeks without an answer is taken as a no.
 */
export function tryoutInvites(w: World, rng: Rng): void {
  const weeks = openWeeks(w);
  if (weeks.length < 2 || weeks[0].day - w.day > 110) return;
  const season = seasonOf(weeks[0]);
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active") continue;
    const t = fc.tryout;
    if (t && t.season === season) {
      if (t.yes === undefined && w.day > t.day + 14) {
        t.yes = false;
        closeMessages(w, refOf(season, f), "No answer");
      }
      continue;
    }
    // On this season's list after a pitch, or back after the two more wins Dana White asked
    // for: invited whatever the draw, on a looser bar.
    const listed = fc.dwcsList === season;
    const note = !!fc.dwcsNote && fc.dwcsNote.season < season && f.rec.w >= fc.dwcsNote.wins + 2;
    const why = tryoutReady(w, f, weeks[0]) ?? (listed || note ? pitchedReady(w, f, weeks[0]) : null);
    if (!why) continue;
    const o = ovrOf(f.attrs);
    if (!listed && !note && !rng.chance(isChampion(w, f) || o >= 68 ? 0.9 : o >= 65 ? 0.7 : 0.5)) continue;
    invite(w, f, season, weeks, note ? "two more wins since Dana White asked for more" : listed ? `${why}, and a pitch the matchmakers remembered` : why);
  }
}

function invite(w: World, f: Fighter, season: number, weeks: MMAEvent[], why: string): void {
  const fc = w.career.fc[f.id];
  if (!fc || !f.promo) return;
  fc.tryout = { season, day: w.day };
  const who = w.career.mode === "manager" ? fullName(f) : "you";
  const short = PROMOTIONS[f.promo].short;
  const first = weeks[0].day;
  const last = weeks[weeks.length - 1].day;
  notify(w, {
    kind: "contract",
    fighter: f.id,
    ref: refOf(season, f),
    from: "Dana White's Contender Series",
    subject: `Invitation: the Contender Series, Season ${season}`,
    body: `The UFC's scouts have been watching ${who} at ${short} (${why}), and Dana White wants ${who} on the Contender Series this summer: one fight, three rounds, on a Tuesday night in Las Vegas. Win and impress and a UFC contract is likely; lose, and it's back to ${short} with the door open next year. The ${short} deal lets ${w.career.mode === "manager" ? "the fighter" : "you"} go. Say yes and the week is set; the opponent comes when the card is made.`,
    needs: true,
    actions: [
      { id: "tryout:yes", label: "Accept the invitation", primary: true, hint: "One fight on a Tuesday in Las Vegas, with a UFC contract likely for a win that impresses." },
      { id: "tryout:no", label: "Not this year", danger: true, hint: `Back to work at ${short}. The door is open again next year.` },
    ],
    facts: [
      { k: "When", v: `One Tuesday between ${fmtDate(first, { year: false })} and ${fmtDate(last, { year: false })}` },
      { k: "Where", v: "Meta APEX, Las Vegas" },
      { k: "At stake", v: "A UFC contract for a winner who impresses", tone: "good" },
      { k: "Who gets one", v: "Nine finishers in ten, most dominant decisions, a third of the close ones" },
      { k: "Purse", v: "$5,000 + $5,000 to win" },
      { k: "Answer by", v: fmtDate(w.day + 14) },
    ],
  });
}

/** The first week of the season a fighter can make: the card not yet made, fit three weeks out. */
function weekFor(w: World, f: Fighter, after = -1): MMAEvent | null {
  for (const e of openWeeks(w)) {
    if (e.day <= after) continue;
    if (availableFrom(f) > e.day - 21) continue;
    if (f.booked) {
      const b = w.bouts[f.booked];
      if (b && Math.abs(b.day - e.day) < 42) continue;
    }
    return e;
  }
  return null;
}

/** The answer to the invitation. */
export function answerTryout(w: World, m: Message, action: string): string {
  const f = m.fighter ? w.fighters[m.fighter] : null;
  const fc = f ? w.career.fc[f.id] : null;
  const t = fc?.tryout;
  if (!f || !t) return "";
  if (action === "tryout:yes") {
    const week = weekFor(w, f);
    if (!week) {
      t.yes = false;
      return "The season's cards are already made. The scouts will look again next summer.";
    }
    t.yes = true;
    t.ev = week.id;
    touch(w);
    return `Accepted: ${week.name}, ${fmtDate(week.day)}. The opponent comes when the card is made.`;
  }
  t.yes = false;
  touch(w);
  return "Not this year. The scouts will look again next summer.";
}

/** An accepted invitation holds the weeks around the tryout: no other fight is offered then. */
export function tryoutHold(w: World, f: Fighter, day: number): boolean {
  const t = w.career.fc[f.id]?.tryout;
  if (!t?.yes || t.done || !t.ev) return false;
  const d = w.events[t.ev]?.day;
  return d !== undefined && day > d - 42 && day < d + 28;
}

/**
 * A Contender Series week's card: a player's fighter who accepted the invitation
 * for it is booked first, against the best prospect at the weight (or one from
 * elsewhere); hurt or busy, the week moves later in the season. A fighter who
 * qualified after the invitations went out may be offered a spot that opened up.
 */
export function bookTryouts(w: World, rng: Rng, ev: MMAEvent, byDiv: Map<DivisionId, Fighter[]>): void {
  const season = seasonOf(ev);
  const mates = (a: Fighter, b: Fighter) => !!a.gym && a.gym === b.gym;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const fc = w.career.fc[id];
    if (!f || !fc || f.status !== "active") continue;
    const t = fc.tryout;
    if (t?.yes && !t.done && t.ev === ev.id) {
      // Signed with the UFC since saying yes: the spot goes to someone else.
      if (signedBig(w, f)) {
        leaveTryout(w, rng, f);
        continue;
      }
      const fit = !f.booked && availableFrom(f) <= ev.day - 21 && (f.lastFight === null || ev.day - f.lastFight >= 35);
      if (!fit) {
        const later = weekFor(w, f, ev.day);
        if (later) {
          t.ev = later.id;
          notify(w, { kind: "info", fighter: f.id, from: "Dana White's Contender Series", subject: `Contender Series: moved to ${later.name.split(", ").pop()}`, body: `You can't make ${ev.name}, so the tryout moves to ${later.name} on ${fmtDate(later.day)}.` });
        } else {
          t.yes = false;
          notify(w, { kind: "info", fighter: f.id, from: "Dana White's Contender Series", subject: "No Contender Series this year", body: `You can't make any of this season's weeks. The scouts will look again next summer.` });
        }
        continue;
      }
      const list = byDiv.get(f.div) ?? [];
      const j = list.findIndex((x) => !x.booked && !mates(f, x) && !metRecently(w, f, x, 120));
      const opp = j >= 0 ? list.splice(j, 1)[0] : tryoutProspect(w, rng, f.div);
      const offer = offerFight(w, rng, ev, f, opp, "tryout");
      if (offer) {
        acceptFight(w, offer.id);
        t.done = true;
      }
      continue;
    }
    // A spot that opened up, for a fighter who qualified after the invitations went out.
    if (t && t.season === season) continue;
    if (f.booked || w.career.fightOffers.some((o) => o.fighter === f.id && o.status === "open")) continue;
    if (f.lastFight !== null && ev.day - f.lastFight < 49) continue;
    if (signedBig(w, f) || !tryoutReady(w, f, ev) || !rng.chance(0.2)) continue;
    const opp = (byDiv.get(f.div) ?? []).find((x) => !x.booked && !mates(f, x) && !metRecently(w, f, x, 120));
    if (!opp) continue;
    fc.tryout = { season, day: w.day, ev: ev.id };
    offerFight(w, rng, ev, f, opp, "tryout");
  }
}

/** The big promotion a fighter is signed to, now or for when the current deal is done, or null. */
export function signedBig(w: World, f: Fighter): PromoId | null {
  const big = (p: PromoId | null | undefined): p is PromoId => !!p && (PROMOTIONS[p].tier === "major" || PROMOTIONS[p].tier === "league");
  const next = w.career.fc[f.id]?.next?.promo;
  return big(f.promo) ? f.promo : big(next) ? next : null;
}

/**
 * Signed with a big promotion (the UFC above all): there is nothing left to try out for.
 * The invitation is closed, the week let go, an open offer for a Contender Series fight
 * withdrawn, and a booked one handed to another prospect (a new one from the regional
 * scene, with a week or more to go; otherwise the card loses the fight). A regional or
 * local deal keeps the tryout: those let a fighter go to the Contender Series.
 */
export function leaveTryout(w: World, rng: Rng, f: Fighter): boolean {
  const fc = w.career.fc[f.id];
  const to = fc ? signedBig(w, f) : null;
  if (!fc || !to) return false;
  let gone = false;
  const t = fc.tryout;
  if (t && !t.done && t.yes !== false && t.season >= ymd(w.day).y - 2016) {
    t.yes = false;
    t.ev = undefined;
    closeMessages(w, refOf(t.season, f), `Signed with ${the(to)}`);
    gone = true;
  }
  for (const o of w.career.fightOffers) {
    if (o.fighter !== f.id || o.status !== "open" || o.promo !== "dwcs") continue;
    declineFight(w, o.id, true, "moved");
    gone = true;
  }
  const b = f.booked ? w.bouts[f.booked] : null;
  const ev = b ? w.events[b.ev] : null;
  if (b && ev && b.status === "booked" && ev.promo === "dwcs" && ev.status !== "done") {
    const days = ev.day - w.day;
    const stay = w.fighters[b.a === f.id ? b.b : b.a];
    f.booked = null;
    const sub = days >= 7 && stay ? tryoutProspect(w, rng, b.div) : null;
    if (sub && !sub.booked) {
      if (b.a === f.id) b.a = sub.id;
      else b.b = sub.id;
      b.replaced = f.id;
      b.sub = sub.id;
      b.notice = days;
      b.shortNotice = true;
      sub.booked = b.id;
      setOdds(w, b);
      orderCard(w, ev);
      addNews(w, { kind: "booking", promo: "dwcs", fighters: [f.id, sub.id, stay.id], text: `${fullName(f)} is off ${ev.name} after signing with ${the(to)}. ${fullName(sub)} gets the chance against ${fullName(stay)}.` });
    } else withdraw(w, rng, b, f.id, `signed with ${the(to)}`);
    if (fc.camp?.bout === b.id) fc.camp = null;
    gone = true;
  }
  if (!gone) return false;
  notify(w, {
    kind: "contract",
    fighter: f.id,
    from: "Dana White's Contender Series",
    subject: "No tryout needed",
    body: `${w.career.mode === "manager" ? `${fullName(f)} is` : "You're"} under contract with ${the(to)} now, so the Contender Series spot goes to another prospect. ${b && ev?.promo === "dwcs" ? "The camp ends; the first fight on the new deal comes from the matchmaker." : "The summer is free for the first fight on the new deal."}`,
  });
  touch(w);
  return true;
}
