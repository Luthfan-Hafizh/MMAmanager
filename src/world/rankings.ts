// Rankings the way the UFC now makes them: a rating model in the spirit of Elo
// (the Meta UFC Rankings, launched 22 June 2026). Who you beat counts most; a finish
// adds a little; fighting often helps; after eighteen months out the score
// decays faster and faster; and a winner always moves above the fighter beaten.
// A champion who loses the belt goes straight to number one, as on the UFC's
// rankings, and stays there until fighting again. A fighter can hold places at
// two weights at once: beat a ranked fighter a division up or down and that
// division ranks you too, in the place of the fighter beaten.

import { clamp, plural } from "../core/util";
import { endKind, isFinish } from "../engine/sim";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../data/divisions";
import { PROMOTIONS, PROMO_IDS, rankSizeOf, type PromoId } from "../data/promotions";
import type { Bout, Fighter, World } from "../model/types";
import { addNews, fightsInPromo, fullName, rankNumber, resultFor, rosterOf, stageFights, teammates } from "./core";
import { notify } from "../career/inbox";

const INACTIVE_FROM = 548; // eighteen months

export function activityScore(w: World, f: Fighter): number {
  let recent = 0;
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done") continue;
    if (w.day - b.day > 365) break;
    recent++;
  }
  const idle = f.lastFight === null ? 400 : w.day - f.lastFight;
  let s = Math.min(3, recent) * 7;
  if (idle > INACTIVE_FROM) s -= 22 * (Math.exp((idle - INACTIVE_FROM) / 200) - 1);
  return s;
}

export function rankScore(w: World, f: Fighter): number {
  return f.elo + activityScore(w, f);
}

/** Elo with a small bonus for a finish and a larger step in title fights. */
export function eloUpdate(w: World, b: Bout, winner: Fighter | null, a: Fighter, bb: Fighter): void {
  const ea = 1 / (1 + Math.pow(10, (bb.elo - a.elo) / 400));
  const sa = winner === null ? 0.5 : winner === a ? 1 : 0;
  const ka = kFactor(w, a, b);
  const kb = kFactor(w, bb, b);
  const fin = b.res && isFinish(b.res.method) && endKind(b.res.method, b.res.detail) !== "injury" ? 4 : 0;
  let da = ka * (sa - ea) + (sa === 1 ? fin : 0);
  let db = kb * (1 - sa - (1 - ea)) + (sa === 0 ? fin : 0);
  // Stepping in on short notice, or going up a weight for the fight: a loss is forgiven more easily.
  const forgiven = (f: Fighter) => (!!b.shortNotice && b.sub === f.id) || DIVISIONS[b.div].limit > DIVISIONS[f.div].limit;
  if (da < 0 && forgiven(a)) da *= 0.5;
  if (db < 0 && forgiven(bb)) db *= 0.5;
  a.elo = Math.round(a.elo + da);
  bb.elo = Math.round(bb.elo + db);
  // A winner always moves above the fighter beaten, within the promotion's list.
  if (winner && a.div === bb.div && a.promo && a.promo === bb.promo && PROMOTIONS[a.promo].rankSize > 0) {
    const loser = winner === a ? bb : a;
    const sw = rankScore(w, winner);
    const sl = rankScore(w, loser);
    if (sw <= sl) winner.elo += Math.round(sl - sw + 4);
  }
}

/**
 * A win at another weight counts at home too. Over a ranked fighter there it is worth at least the place
 * two below theirs (four below, against someone smaller): beating the number five a weight up makes a
 * top-seven fighter. A streak built on short-notice calls a weight up used to leave the home list as it was.
 */
export function creditAtHome(w: World, f: Fighter, b: Bout, opp: Fighter): void {
  if (f.promo !== b.promo || f.div === b.div) return;
  const r = rankNumberOf(w, b.promo, b.div, opp.id);
  if (r === null) return;
  const ps = w.promos[b.promo];
  const list = (ps.ranks[f.div] ?? []).filter((id) => id !== ps.interim[f.div]);
  if (!list.length || ps.champs[f.div] === f.id || ps.interim[f.div] === f.id) return;
  const up = DIVISIONS[b.div].limit > DIVISIONS[f.div].limit;
  const holder = w.fighters[list[Math.min(list.length, Math.max(1, r) + (up ? 2 : 4)) - 1]];
  if (!holder || holder.id === f.id) return;
  const short = rankScore(w, holder) + 1 - rankScore(w, f);
  if (short > 0) f.elo += Math.round(short);
}

/** A rating moves faster while it is still settling: a newcomer's first fights at a level count more. */
function kFactor(w: World, f: Fighter, b: Bout): number {
  const n = f.promo ? stageFights(w, f, f.promo) : 6;
  let k = 30 + 20 * clamp(1 - n / 6, 0, 1);
  if (b.kind === "title" || b.kind === "interim" || b.kind === "vacant") k *= 1.25;
  return k;
}

/** Off a promotion's lists the moment a fighter leaves it (signed elsewhere, released, retired), not at its next update. */
export function unrank(w: World, f: Fighter, promo: PromoId): void {
  const ps = w.promos[promo];
  if (!ps) return;
  for (const d of Object.keys(ps.ranks) as DivisionId[]) {
    const list = ps.ranks[d];
    if (list?.includes(f.id)) ps.ranks[d] = list.filter((x) => x !== f.id);
    if (ps.contender[d] === f.id) ps.contender[d] = null;
  }
}

/**
 * Moved weight and yet to win at the new one (career/moves.ts): no ranking there until
 * then, as in the UFC. A champion's or former champion's name, or a place already earned
 * there with a win, is ranked straight away.
 */
export function outUntilFight(f: Fighter, promo: PromoId, d: DivisionId): boolean {
  const m = f.moved;
  return !!m && m.promo === promo && f.div === d && !m.star && !m.earned;
}

/** Proven here: has fought on this stage (or was on the roster when the world began). */
function provenHere(w: World, f: Fighter, promo: PromoId): boolean {
  if (f.promo === promo && f.joined <= w.start) return true;
  return fightsInPromo(w, f, promo) >= 1;
}

/**
 * Champions who have just lost the belt (or an interim champion theirs) and
 * haven't fought since: they go straight to number one, for up to eighteen
 * months out.
 */
export function justDethroned(w: World, promo: PromoId, d: DivisionId): Set<string> {
  const ps = w.promos[promo];
  const out = new Set<string>();
  for (const r of ps.reigns) {
    if (r.div !== d || r.lost === undefined || (r.ended !== "lost" && r.ended !== "unified")) continue;
    if (w.day - r.lost > INACTIVE_FROM) continue;
    const f = w.fighters[r.fighter];
    if (!f || f.status !== "active" || f.promo !== promo || f.div !== d || f.lastFight !== r.lost) continue;
    if (ps.champs[d] === f.id || ps.interim[d] === f.id) continue;
    out.add(f.id);
  }
  return out;
}

/**
 * Fighters from the weights either side who have beaten someone here in the last
 * eighteen months, and more often than they lost here: ranked here as well, in
 * the place they took from the fighter beaten, as on the UFC's rankings where a
 * fighter can hold places at two weights at once.
 */
function crossWeighters(w: World, promo: PromoId, d: DivisionId): { f: Fighter; s: number }[] {
  const out: { f: Fighter; s: number }[] = [];
  const nb = neighbourDivisions(d);
  for (const od of [nb.up, nb.down]) {
    if (!od) continue;
    for (const f of rosterOf(w, promo, od)) {
      const x = f.xw?.find((e) => e.promo === promo && e.div === d);
      if (!x || x.score === undefined || x.beat.length <= x.lost || w.day - x.last > INACTIVE_FROM || f.status !== "active") continue;
      out.push({ f, s: x.score });
    }
  }
  return out;
}

/** A fighter's number on a division's list: 0 champion, 1-15, or null. */
function rankNumberOf(w: World, promo: PromoId, d: DivisionId, id: string): number | null {
  const ps = w.promos[promo];
  if (ps.champs[d] === id) return 0;
  const list = ps.ranks[d] ?? [];
  const i = list.indexOf(id);
  return i >= 0 ? rankNumber(list, ps.interim[d] ?? null, i) : null;
}

export function updateRankings(w: World, promo: PromoId, divs?: DivisionId[]): void {
  const p = PROMOTIONS[promo];
  if (!p.rankSize) return;
  const ps = w.promos[promo];
  for (const d of divs ?? p.divisions) {
    const champ = ps.champs[d] ?? null;
    const interim = ps.interim[d] ?? null;
    const pool = rosterOf(w, promo, d).filter((f) => f.id !== champ && f.id !== interim && f.status === "active" && !outUntilFight(f, promo, d));
    const scored = [
      ...pool.filter((f) => provenHere(w, f, promo)).map((f) => ({ f, s: rankScore(w, f) })),
      // Fighters from the weights either side who beat someone here.
      ...crossWeighters(w, promo, d).filter((x) => x.f.id !== champ && x.f.id !== interim),
    ]
      .filter((x) => x.s > -1e9)
      .sort((x, y) => y.s - x.s);
    // The champion who just lost the belt is number one until fighting again.
    const back = justDethroned(w, promo, d);
    // New signings yet to fight here fill the places still open, below everyone
    // who has (best record and rating first): a thin roster still ranks in full.
    const fresh = pool
      .filter((f) => !provenHere(w, f, promo))
      .map((f) => ({ f, s: rankScore(w, f) }))
      .sort((x, y) => y.s - x.s);
    const list = [...scored.filter((x) => back.has(x.f.id)), ...scored.filter((x) => !back.has(x.f.id)), ...fresh];
    // Ten or fifteen numbered places (five in a small division); an interim champion heads them without a number.
    const ids = list.slice(0, rankSizeOf(promo, d)).map((x) => x.f.id);
    if (interim) ids.unshift(interim);
    const was = new Set(ps.ranks[d] ?? []);
    ps.prevRanks[d] = ps.ranks[d] ?? [];
    ps.ranks[d] = ids;
    // Ranked at a second weight: the news, and a word to the player.
    ids.forEach((id, i) => {
      const f = w.fighters[id];
      if (!f || f.div === d || was.has(id)) return;
      const n = rankNumber(ids, interim, i);
      const text = `${fullName(f)} is ranked at ${DIVISIONS[d].name.toLowerCase()} too, at #${n}, after a win there.`;
      if (promo === "ufc" || promo === "pfl" || promo === "one") addNews(w, { kind: "ranking", promo, fighters: [id], text });
      if (f.ctrl) {
        const beat = f.xw?.find((x) => x.promo === promo && x.div === d)?.beat.slice(-1)[0];
        notify(w, {
          kind: "ranking",
          fighter: id,
          from: `${PROMOTIONS[promo].short} rankings`,
          subject: `Ranked at ${DIVISIONS[d].name.toLowerCase()}: #${n}`,
          body: `You're in the ${PROMOTIONS[promo].short} ${DIVISIONS[d].name.toLowerCase()} rankings at #${n}${beat && w.fighters[beat] ? `, in the place of ${fullName(w.fighters[beat])}` : ""}, as well as at ${DIVISIONS[f.div].name.toLowerCase()}. The matchmaker can now offer fights at either weight; a loss up there costs the place, and it lapses after eighteen months without a fight at that weight.`,
          facts: [
            { k: DIVISIONS[d].name, v: `#${n}`, tone: "good" },
            { k: DIVISIONS[f.div].name, v: ((): string => { const r = rankNumberOf(w, promo, f.div, id); return r === 0 ? "Champion" : r ? `#${r}` : "Unranked"; })() },
          ],
        });
      }
    });
    // Peak rank for the record.
    ids.forEach((id, i) => {
      const f = w.fighters[id];
      const n = rankNumber(ids, interim, i);
      if (promo === "ufc" && (f.peakRank === undefined || n < f.peakRank)) f.peakRank = n;
    });
    if (champ) {
      const f = w.fighters[champ];
      if (f && promo === "ufc") f.peakRank = 0;
    }
  }
}

/**
 * Lists the rules no longer match (a save from before the open places were
 * filled, or a division that now ranks five): ranked again, keeping the last
 * movement, so the arrows still show the last month's moves.
 */
export function refitRankings(w: World): void {
  for (const id of PROMO_IDS) {
    if (!PROMOTIONS[id].rankSize) continue;
    const ps = w.promos[id];
    for (const d of PROMOTIONS[id].divisions) {
      const want = rankSizeOf(id, d) + (ps.interim[d] ? 1 : 0);
      if ((ps.ranks[d] ?? []).length === want) continue;
      const prev = ps.prevRanks[d] ?? [];
      updateRankings(w, id, [d]);
      ps.prevRanks[d] = prev;
    }
  }
}

/**
 * The lists of a save from before a name left them the day it should have: nobody retired, gone to
 * another promotion or now the champion keeps a number, and a title fight isn't promised to somebody
 * who has left.
 */
export function tidyRankings(w: World): void {
  for (const id of PROMO_IDS) {
    const ps = w.promos[id];
    if (!ps || !PROMOTIONS[id].rankSize) continue;
    const here = (x: string | null | undefined) => !!x && w.fighters[x]?.status === "active" && w.fighters[x].promo === id;
    for (const d of Object.keys(ps.ranks) as DivisionId[]) {
      const list = ps.ranks[d];
      if (list?.some((x) => !here(x) || x === ps.champs[d])) ps.ranks[d] = list.filter((x) => here(x) && x !== ps.champs[d]);
    }
    for (const d of Object.keys(ps.contender) as DivisionId[]) if (ps.contender[d] && !here(ps.contender[d])) ps.contender[d] = null;
  }
}

/** Movement since the last update: positive is up. */
export function rankMove(w: World, promo: PromoId, d: DivisionId, id: string): number | "new" | null {
  const ps = w.promos[promo];
  // Places among the numbered contenders: the belt holders above them don't count.
  const numbered = (list: string[] | undefined) => (list ?? []).filter((x) => x !== ps.interim[d] && x !== ps.champs[d]);
  const now = numbered(ps.ranks[d]).indexOf(id);
  if (now < 0) return null;
  // The first ranking has nothing to compare with: no arrows, no "new" for everybody.
  if (!ps.prevRanks[d]?.length) return null;
  const before = numbered(ps.prevRanks[d]).indexOf(id);
  if (before < 0) return "new";
  return before - now;
}

/** How long a contender's win over somebody keeps them above pound for pound: four years. */
const P4P_HEAD = 1460;

/**
 * Whether `x` has the better of `y` pound for pound: they met, `x` won the last one and hasn't lost
 * since. A champion's win counts for as long as that lasts; a contender's for four years, and never
 * over a champion.
 */
function better(w: World, x: Fighter, y: Fighter, champs: Set<string>): boolean {
  if (champs.has(y.id) && !champs.has(x.id)) return false;
  for (let k = x.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[x.bouts[k]];
    if (!b?.res || b.am || PROMOTIONS[b.promo]?.tier === "amateur") continue;
    if (w.day - b.day > P4P_HEAD && !champs.has(x.id)) return false;
    const side = b.a === x.id ? "a" : "b";
    const won = b.res.winner === side;
    if (b.a === y.id || b.b === y.id) return won;
    if (b.res.winner && !won) return false;
  }
  return false;
}

/**
 * Pound for pound in a promotion: rating against the division, plus the belt and recent form; then
 * head to head, as the panel has it. Nobody stands above a fighter who beat them in their last meeting.
 */
export function p4pOf(w: World, promo: PromoId, n: number): string[] {
  const scored: { id: string; s: number }[] = [];
  const ps = w.promos[promo];
  for (const d of PROMOTIONS[promo].divisions) {
    const roster = rosterOf(w, promo, d);
    if (!roster.length) continue;
    const scores = roster.map((f) => rankScore(w, f));
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const sd = Math.sqrt(scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length) || 1;
    const top = new Set([...(ps.ranks[d] ?? []).slice(0, 6)]);
    for (const f of roster) {
      const champ = ps.champs[d] === f.id;
      if (!champ && !top.has(f.id)) continue;
      let s = (rankScore(w, f) - mean) / sd;
      if (champ) s += 1.2;
      s += clamp(f.streak, -2, 6) * 0.08;
      if (DIVISIONS[d].sex === "F") s -= 0.15;
      scored.push({ id: f.id, s });
    }
  }
  scored.sort((a, b) => b.s - a.s);
  const champs = new Set(Object.values(ps.champs).filter((x): x is string => !!x));
  const order: string[] = [];
  for (const { id } of scored.slice(0, n + 10)) {
    const x = w.fighters[id];
    const beaten = order.findIndex((y) => better(w, x, w.fighters[y], champs));
    let at = beaten < 0 ? order.length : beaten;
    // Where three have beaten each other in a ring, not over somebody who holds a win over them.
    for (let i = at; i < order.length; i++) if (better(w, w.fighters[order[i]], x, champs)) at = i + 1;
    order.splice(at, 0, id);
  }
  return order.slice(0, n);
}

/** The UFC's pound-for-pound top fifteen and the PFL's top ten. */
export function updateP4P(w: World): void {
  w.p4p = p4pOf(w, "ufc", 15);
  if (w.promos.pfl) w.promos.pfl.p4p = p4pOf(w, "pfl", 10);
  if (w.promos.one) w.promos.one.p4p = p4pOf(w, "one", 10);
}

/** After a card: name a number one contender who has earned it. */
/** The current run of wins, counted only where they came in this promotion, and how many of them were finishes. */
function runHere(w: World, f: Fighter, promo: PromoId): { wins: number; finishes: number } {
  let wins = 0;
  let finishes = 0;
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done" || !b.res) continue;
    const side = b.a === f.id ? "a" : "b";
    if (b.res.winner !== side) break;
    if (b.promo !== promo) break;
    wins++;
    if (b.res.method === "KO" || b.res.method === "TKO" || b.res.method === "SUB") finishes++;
  }
  return { wins, finishes };
}

/**
 * A show without rankings still has belts, and the matchmaker still knows who has earned a go at
 * one: three straight wins on its cards, or two finishes in a row. The best such run, the player's
 * fighters included, is named next for the title (or, with the belt vacant, for the vacant title).
 */
function nameLocalContenders(w: World, promo: PromoId): void {
  const ps = w.promos[promo];
  const p = PROMOTIONS[promo];
  for (const d of p.divisions) {
    const champ = ps.champs[d];
    const cur = ps.contender[d];
    if (cur) {
      const c = w.fighters[cur];
      if (!c || c.status !== "active" || c.promo !== promo || c.div !== d || (c.streak < 0 && !(champ && owedRematch(w, c, champ))) || cur === champ) ps.contender[d] = null;
      else continue;
    }
    let best: { f: Fighter; score: number } | null = null;
    for (const f of rosterOf(w, promo, d)) {
      if (f.id === champ || f.status !== "active" || f.div !== d) continue;
      const run = runHere(w, f, promo);
      if (run.wins < 3 && !(run.wins >= 2 && run.finishes >= 2)) continue;
      if (champ && lostToRecently(w, f, champ, 365) && run.wins < 4) continue;
      const score = run.wins * 100 + run.finishes * 40 + f.elo / 10;
      if (!best || score > best.score) best = { f, score };
    }
    if (!best) continue;
    const f = best.f;
    ps.contender[d] = f.id;
    if (!f.ctrl) continue;
    const run = runHere(w, f, promo);
    const holder = champ ? w.fighters[champ] : null;
    const title = `${p.short} ${DIVISIONS[d].name.toLowerCase()} title`;
    notify(w, {
      kind: "title",
      fighter: f.id,
      from: `${p.short} matchmaker`,
      subject: holder ? "Next in line for the belt" : "A shot at the vacant belt",
      body: `${run.wins} straight wins on ${p.short} cards${run.finishes ? `, ${run.finishes === run.wins ? "all of them" : run.finishes} inside the distance` : ""}: you're next for the ${title}.${holder ? ` The champion, ${fullName(holder)}, defends against you next, once both are fit.` : " The belt is vacant: the next fight is for it."}`,
      facts: [
        { k: "Belt", v: title, tone: "good" },
        { k: "Run here", v: `${plural(run.wins, "win")}, ${plural(run.finishes, "finish", "finishes")}` },
        ...(holder ? [{ k: "Champion", v: fullName(holder) }] : []),
      ],
    });
  }
}

export function nameContenders(w: World, promo: PromoId): void {
  const ps = w.promos[promo];
  const p = PROMOTIONS[promo];
  if (!p.rankSize) {
    if (p.tier === "local" || p.tier === "regional") nameLocalContenders(w, promo);
    return;
  }
  for (const d of p.divisions) {
    const champ = ps.champs[d];
    const cur = ps.contender[d];
    if (cur) {
      const c = w.fighters[cur];
      // A losing streak ends a contender's claim, except the one the loss itself gave: the former
      // champion owed the immediate rematch (a long reign, a close fight or the rematch clause,
      // world/results.ts) has just lost, to the champion, and is next all the same.
      if (!c || c.status !== "active" || c.promo !== promo || c.div !== d || (c.streak < 0 && !(champ && owedRematch(w, c, champ))) || cur === champ) ps.contender[d] = null;
      else continue;
    }
    if (!champ) continue;
    const holder = w.fighters[champ];
    // Who can be named: at this weight (a number one from another weight is ranked here, but the
    // title shot goes to the division's own), not beaten by the champion lately, and not the
    // champion's gym mate unless the two have agreed to fight.
    const fits = (f: Fighter | undefined, mates = false): f is Fighter =>
      !!f && f.status === "active" && f.promo === promo && f.div === d && f.id !== champ && !lostToRecently(w, f, champ) && (mates || !(holder && teammates(f, holder)));
    // A title eliminator's winner was told the next shot was theirs: it is, unless they've lost since.
    const queued = ps.next?.[d];
    if (queued && ps.next) delete ps.next[d];
    const owed = queued ? w.fighters[queued] : undefined;
    let pick: Fighter | undefined = fits(owed) && owed.streak >= 1 ? owed : undefined;
    // Otherwise the best claim in the top three on a run of two or more: the run, the place in
    // the rankings, and the cards saved on short notice along the way. A tie goes up the rankings.
    const top = (ps.ranks[d] ?? []).slice(0, 3).map((id) => w.fighters[id]);
    const claim = (f: Fighter, i: number) => Math.min(f.streak, 10) + (2 - i) + Math.min(savedCards(w, f), 3);
    let best = -1;
    if (!pick) {
      for (let i = 0; i < top.length; i++) {
        const f = top[i];
        if (!fits(f) || f.streak < 2) continue;
        const c = claim(f, i);
        if (c > best) {
          best = c;
          pick = f;
        }
      }
    }
    // The player's fighter would have had it but for a gym mate with the belt: the team asks again.
    const mate = pick === owed && owed ? undefined : top.find((f, i) => fits(f, true) && f.ctrl && f.streak >= 2 && !fits(f) && claim(f, i) > best);
    if (mate && holder && !holder.ctrl) mateHoldsBelt(w, promo, d, mate, holder);
    if (!pick) continue;
    ps.contender[d] = pick.id;
    if (pick.ctrl && holder) toldNext(w, promo, d, pick, holder, pick === owed);
  }
}

/** The wins in the current run that came on short notice: the cards a fighter saved. */
function savedCards(w: World, f: Fighter): number {
  let n = 0;
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done" || !b.res) continue;
    const r = resultFor(b, f.id);
    if (r === "NC") continue;
    if (r !== "W") break;
    if (b.shortNotice) n++;
  }
  return n;
}

/** The player's fighter named next for the belt: the run that did it, and what happens now. */
function toldNext(w: World, promo: PromoId, d: DivisionId, f: Fighter, holder: Fighter, elim: boolean): void {
  // Already booked for a belt (a champion's late withdrawal made it an interim fight): nothing new to tell.
  const booked = f.booked ? w.bouts[f.booked] : undefined;
  if (booked && (booked.kind === "title" || booked.kind === "interim" || booked.kind === "vacant")) return;
  const p = PROMOTIONS[promo];
  const belt = `${p.short} ${DIVISIONS[d].name.toLowerCase()} title`;
  const saved = savedCards(w, f);
  const last = w.bouts[f.bouts[f.bouts.length - 1]];
  const why = elim && last?.kind === "eliminator" && resultFor(last, f.id) === "W" ? "The eliminator won" : `${f.streak === 1 ? "The last one won" : `${f.streak} wins in a row`}${saved ? `, ${saved === f.streak ? "every one" : saved} on short notice` : ""}`;
  notify(w, {
    kind: "title",
    fighter: f.id,
    from: `${p.short} matchmaker`,
    subject: "Next in line for the belt",
    body: `${why}: you're next for the ${belt}, against ${fullName(holder)}. The offer comes once both are free; until then, no short-notice calls that could cost the shot.`,
    facts: [
      { k: "Belt", v: belt, tone: "good" },
      { k: "Champion", v: fullName(holder) },
      { k: "Run", v: plural(f.streak, "win") },
    ],
  });
}

/** A gym mate holds the belt and the two haven't agreed to fight: the shot goes past the player's fighter. Asked once a champion. */
function mateHoldsBelt(w: World, promo: PromoId, d: DivisionId, f: Fighter, holder: Fighter): void {
  const ref = `matebelt:${f.id}:${holder.id}`;
  if (w.inbox.some((m) => m.ref === ref)) return;
  const p = PROMOTIONS[promo];
  notify(w, {
    kind: "life",
    fighter: f.id,
    ref,
    from: "The team",
    subject: `${holder.surname} has the belt, and your gym`,
    body: `${fullName(holder)} holds the ${p.short} ${DIVISIONS[d].name.toLowerCase()} title and trains in your room. Teammates don't fight here unless both say yes, so the matchmaker is looking past you for the next shot. Say the word and it's there to be earned; or find another gym.`,
    needs: false,
    data: { mate: holder.id },
    actions: [
      { id: "mate:fight", label: "We'd fight for the belt", primary: true, hint: "The shot can be earned like anybody's. The room gets a little colder." },
      { id: "mate:refuse", label: "Never: teammates don't fight", hint: `Morale up. No title shot here while ${holder.surname} has the belt.` },
      { id: "mate:leave", label: "Find another gym", danger: true, hint: "Morale down, a new room and new coaches. The shot is open again." },
    ],
  });
}

/**
 * A title eliminator won: next for the belt, at once with nobody named (the rankings name them
 * after the card, world/results.ts), else next after the contender already named.
 */
export function eliminatorWon(w: World, b: Bout, winner: Fighter): void {
  const ps = w.promos[b.promo];
  const champ = ps?.champs[b.div];
  if (!PROMOTIONS[b.promo].rankSize || !champ || champ === winner.id || winner.div !== b.div || winner.promo !== b.promo) return;
  const holder = w.fighters[champ];
  if (holder && teammates(winner, holder)) return;
  if (ps.contender[b.div] === winner.id) return;
  // First come, first served: a fighter already next (an earlier eliminator's winner, or a
  // contender an owed rematch put back) keeps the place while still unbeaten since.
  const q = ps.next?.[b.div] ? w.fighters[ps.next[b.div]!] : undefined;
  if (q && q.id !== winner.id && q.status === "active" && q.promo === b.promo && q.div === b.div && q.streak >= 1) return;
  (ps.next ??= {})[b.div] = winner.id;
}

/**
 * The fighter's last fight was a title fight in which they lost the belt to this champion, within
 * the year: the rematch the belt's loss earned. A challenger who came up short is owed nothing.
 */
export function owedRematch(w: World, f: Fighter, champId: string): boolean {
  const b = w.bouts[f.bouts[f.bouts.length - 1]];
  if (!b?.res || b.kind !== "title" || w.day - b.day > 365) return false;
  const other = b.a === f.id ? b.b : b.a;
  const won = b.res.winner === (b.a === f.id ? "b" : "a");
  if (other !== champId || !won) return false;
  return (w.promos[b.promo]?.reigns ?? []).some((r) => r.fighter === f.id && r.div === b.div && !r.interim && r.lost !== undefined && Math.abs(r.lost - b.day) <= 1);
}

export function lostToRecently(w: World, f: Fighter, otherId: string, days = 730): boolean {
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done" || !b.res) continue;
    if (w.day - b.day > days) break;
    const opp = b.a === f.id ? b.b : b.a;
    if (opp !== otherId) continue;
    const mine = b.a === f.id ? "a" : "b";
    return b.res.winner !== null && b.res.winner !== mine;
  }
  return false;
}

/**
 * Entry rating when a fighter signs with a promotion: the level of the pool
 * there. At the UFC and the PFL a newcomer starts among the unranked, however
 * good, and has to win a way into the rankings like everyone already there.
 */
export function entryElo(promo: PromoId, ovr: number, elo: number): number {
  const tier = PROMOTIONS[promo].tier;
  const top = tier === "major" ? 10 : tier === "league" ? 30 : 320;
  const fresh = ratingFor(tier, ovr);
  return Math.round(clamp(0.7 * fresh + 0.3 * Math.min(elo, fresh + 60), BASE[tier] - 150, BASE[tier] + top));
}

const BASE: Record<string, number> = { major: 1480, league: 1420, tryout: 1400, regional: 1250, local: 1150, amateur: 1000 };
const SLOPE: Record<string, number> = { major: 12, league: 11, tryout: 10, regional: 10, local: 9, amateur: 8 };
const CENTRE: Record<string, number> = { major: 72, league: 68, tryout: 68, regional: 61, local: 54, amateur: 46 };

/** The rating that a fighter of this quality usually holds at this level. */
export function ratingFor(tier: string, ovr: number): number {
  return BASE[tier] + (ovr - CENTRE[tier]) * SLOPE[tier];
}

export function rankingNews(w: World, promo: PromoId, d: DivisionId): void {
  const ps = w.promos[promo];
  const firstOf = (list: string[] | undefined) => (list ?? []).find((id) => id !== ps.interim[d]);
  const first = firstOf(ps.ranks[d]);
  const before = firstOf(ps.prevRanks[d]);
  if (first && first !== before && promo === "ufc") {
    const f = w.fighters[first];
    addNews(w, { kind: "ranking", promo, fighters: [first], text: `${fullName(f)} is the new number one contender at ${DIVISIONS[d].name.toLowerCase()}.` });
  }
}
