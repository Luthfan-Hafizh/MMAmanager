// Commentary after retirement: a seat in a promotion's broadcast booth, alongside the booth's own
// voices (career/broadcast.ts). Before each card the producer asks for the main event's call on
// air: who wins, and how. A call that lands raises the producers' opinion and the retired
// fighter's name; a run of bad ones and the seat goes to someone else. Paid by the card.

import { fmtDate } from "../core/time";
import { clamp, money } from "../core/util";
import { PROMOTIONS, type PromoId, the } from "../data/promotions";
import type { Bout, Fighter, MMAEvent, Message, World } from "../model/types";
import { addNews, fullName, touch } from "../world/core";
import { notify } from "./inbox";
import { ledger } from "./money";
import { youAre } from "./clientwords";

const FEE: Record<string, number> = { major: 6000, league: 3000, regional: 800, local: 300 };

/** The retired fighter, if the career has one. */
function retired(w: World): Fighter | null {
  const id = w.career.retiredFighter;
  return id ? (w.fighters[id] ?? null) : null;
}

/** The promotion that would put the retired fighter in its booth: the last one fought for, if it's big enough and the name is known. */
export function boothOffer(w: World): { promo: PromoId; fee: number } | null {
  const f = retired(w);
  if (!f || w.career.mode !== "fighter" || w.career.fighters.length || w.career.booth) return null;
  for (let k = f.bouts.length - 1; k >= 0; k--) {
    const b = w.bouts[f.bouts[k]];
    if (!b || b.status !== "done") continue;
    const tier = PROMOTIONS[b.promo].tier;
    if (tier === "amateur" || tier === "tryout") continue;
    if (tier === "local" && f.pop < 15) return null;
    if ((tier === "major" || tier === "league") && f.pop < 20 && (f.legacy ?? 0) < 40) return null;
    return { promo: b.promo, fee: Math.round(FEE[tier] * (1 + f.pop / 200) / 50) * 50 };
  }
  return null;
}

export function joinBooth(w: World): string {
  const o = boothOffer(w);
  const f = retired(w);
  if (!o || !f) return "";
  w.career.booth = { promo: o.promo, since: w.day, rating: Math.round(clamp(45 + f.pop / 4, 40, 75)), fee: o.fee, calls: 0, right: 0, asked: [], picks: {} };
  const p = PROMOTIONS[o.promo];
  if (p.tier === "major" || p.tier === "league") addNews(w, { kind: "other", promo: o.promo, fighters: [f.id], text: `${fullName(f)} joins ${p.short}'s broadcast team.` });
  notify(w, { kind: "info", fighter: f.id, from: `${p.short} broadcast`, subject: "Welcome to the booth", body: `A headset, a seat cageside and ${money(o.fee)} a card. Before each main event the producer will ask for your call on air: who wins, and how. Get them right and the producers notice; get too many wrong and the seat goes to someone else.` });
  touch(w);
  return `${youAre(w, f)} in ${the(o.promo)}'s booth now.`;
}

export function leaveBooth(w: World): string {
  const bt = w.career.booth;
  if (!bt) return "";
  w.career.booth = undefined;
  touch(w);
  return `Headset off: ${bt.calls} calls, ${bt.right} right.`;
}

/** The booth's next card: the promotion's next event with a main event booked. */
export function boothNext(w: World): { ev: MMAEvent; main: Bout } | null {
  const bt = w.career.booth;
  if (!bt) return null;
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (!ev || ev.promo !== bt.promo || ev.status === "done") continue;
    const main = ev.bouts.map((x) => w.bouts[x]).find((b) => b && b.status === "booked");
    if (main) return { ev, main };
  }
  return null;
}

/** Each morning: the producer's question, two days before a card. */
export function boothDaily(w: World): void {
  const bt = w.career.booth;
  const f = retired(w);
  if (!bt || !f || w.career.mode !== "fighter" || w.career.fighters.length) return;
  const nx = boothNext(w);
  if (!nx || nx.ev.day - w.day > 2 || nx.ev.day < w.day || bt.asked.includes(nx.ev.id)) return;
  bt.asked = [...bt.asked, nx.ev.id].slice(-10);
  const A = w.fighters[nx.main.a];
  const B = w.fighters[nx.main.b];
  if (!A || !B) return;
  const p = PROMOTIONS[bt.promo];
  notify(w, {
    kind: "media",
    fighter: f.id,
    ref: nx.main.id,
    from: `${p.short} broadcast`,
    subject: `Your call: ${A.surname} vs ${B.surname}`,
    body: `${nx.ev.name}, ${fmtDate(nx.ev.day, { dow: true, year: false })}. The producer wants your call for the main event on the pre-show: who wins, and how.${nx.main.odds !== undefined ? ` The line has ${nx.main.odds >= 0.5 ? A.surname : B.surname} the favourite.` : ""}`,
    facts: [
      { k: A.surname, v: `${A.rec.w}-${A.rec.l}${A.rec.d ? `-${A.rec.d}` : ""}` },
      { k: B.surname, v: `${B.rec.w}-${B.rec.l}${B.rec.d ? `-${B.rec.d}` : ""}` },
    ],
    needs: true,
    actions: [
      { id: "booth:a:fin", label: `${A.surname} inside the distance` },
      { id: "booth:a:dec", label: `${A.surname} on the cards` },
      { id: "booth:b:fin", label: `${B.surname} inside the distance` },
      { id: "booth:b:dec", label: `${B.surname} on the cards` },
    ],
    data: { ev: nx.ev.id },
  });
}

/** The call, made on air. */
export function answerBooth(w: World, m: Message, action: string): string {
  const bt = w.career.booth;
  const b = m.ref ? w.bouts[m.ref] : undefined;
  if (!bt || !b || b.status !== "booked") return "The card has gone ahead without the call.";
  const [, side, how] = action.split(":");
  bt.picks[b.id] = `${side}:${how}`;
  const who = w.fighters[side === "a" ? b.a : b.b];
  touch(w);
  return `On air: "${who?.surname ?? "?"} ${how === "fin" ? "doesn't need the judges" : "on the cards"}." The producer nods: it's on the record now.`;
}

/** After a card of the booth's promotion: the fee, and the call against the result. */
export function boothAfterEvent(w: World, ev: MMAEvent): void {
  const bt = w.career.booth;
  const f = retired(w);
  if (!bt || !f || ev.promo !== bt.promo || w.career.mode !== "fighter" || w.career.fighters.length) return;
  ledger(w, { amount: bt.fee, what: `Commentary: ${ev.name}`, cat: "salary", fighter: f.id });
  const main = ev.bouts.map((x) => w.bouts[x]).find((b) => b && bt.picks[b.id]);
  if (!main) {
    if (bt.asked.includes(ev.id)) bt.rating = clamp(bt.rating - 1, 0, 100);
    touch(w);
    return;
  }
  const pick = bt.picks[main.id];
  delete bt.picks[main.id];
  const r = main.res;
  if (!r || main.status !== "done") return;
  const [side, how] = pick.split(":");
  const fin = r.method === "KO" || r.method === "TKO" || r.method === "SUB";
  const winner = r.winner;
  const sideRight = winner === side;
  const howRight = sideRight && (how === "fin" ? fin : r.method === "DEC");
  const upset = sideRight && main.odds !== undefined && (side === "a" ? main.odds < 0.4 : main.odds > 0.6);
  const d = howRight ? (upset ? 7 : 5) : sideRight ? 2 : winner ? -3 : 0;
  bt.rating = clamp(bt.rating + d, 0, 100);
  bt.calls++;
  if (sideRight) bt.right++;
  if (howRight) f.pop = clamp(f.pop + (upset ? 0.8 : 0.3), 0, 100);
  const A = w.fighters[main.a];
  const B = w.fighters[main.b];
  const p = PROMOTIONS[bt.promo];
  const line = howRight
    ? upset
      ? "Called the upset, and how it happened. The clip of the call goes round after the result."
      : "Right on both counts: the winner and the way. The producer is happy."
    : sideRight
      ? "The right winner, the wrong way. Half marks in the truck."
      : winner
        ? "The wrong call, on air, in front of everyone. It happens."
        : "No winner to call: the night ended without one.";
  if (bt.rating < 20) {
    w.career.booth = undefined;
    notify(w, { kind: "info", fighter: f.id, from: `${p.short} broadcast`, subject: "The booth goes another way", body: `${line} After ${bt.calls} calls, ${bt.right} right, ${the(p.id)} gives the seat to someone else. Thanks for the work.` });
  } else {
    notify(w, { kind: "info", fighter: f.id, from: `${p.short} broadcast`, subject: `${A?.surname ?? "?"} vs ${B?.surname ?? "?"}: ${howRight ? "you called it" : sideRight ? "half right" : "the call missed"}`, body: `${line} ${money(bt.fee)} for the night. Calls so far: ${bt.right} right of ${bt.calls}.`, facts: [{ k: "Producers' opinion", v: `${bt.rating}/100`, tone: d > 0 ? "good" : d < 0 ? "bad" : undefined }] });
  }
  touch(w);
}
