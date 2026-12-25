// What in the guide fits where the career stands today: a fight in five weeks, an offer on the
// table, an account below zero. Three at most, the most pressing first.

import { fightNight } from "../../sim/advance";
import { feudOf, feudOpen } from "../../career/feud";
import { weeksText } from "../../core/time";
import { countWord, money, plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS, the, The } from "../../data/promotions";
import type { World } from "../../model/types";
import { getState } from "../../state/store";
import { isChampion, offeredFight, signedFight } from "../../world/core";
import { helpLine } from "./book";

export interface NowLine {
  part: string;
  line: string;
  /** Why it's here. */
  why: string;
}

export function helpNow(w: World): NowLine[] {
  const out: (NowLine & { v: number })[] = [];
  /** `v`: how pressing it is; the ones added without it stand in the order they come. */
  const add = (part: string, line: string, why: string, v = 0) => {
    if (helpLine(part, line) && !out.some((x) => x.part === part && x.line === line)) out.push({ part, line, why, v });
  };
  const c = w.career;
  const agency = c.mode === "manager";
  const mine = c.fighters.map((id) => w.fighters[id]).filter((f) => f && f.status !== "retired");
  const f = mine[0];
  const name = (x: typeof f) => (agency ? x.surname : "You");
  if (fightNight(w)) add("night", "watch", "Tonight", 9);
  if (!f) {
    if (agency) {
      add("agency", "worth", "Nobody on the books yet");
      add("agency", "sit", "The first client");
      add("agency", "cut", "Before you sign them");
    } else add("ways", "afterwards", "The career is over");
  }
  if (c.money < 0) add("money", "bank", `The account is at ${money(c.money)}`, 5);
  for (const x of mine) {
    const b = signedFight(w, x);
    const days = b ? b.day - w.day : 0;
    const offer = c.contractOffers.find((o) => o.fighter === x.id && o.status === "open");
    if (offer) add("deals", "table", `${The(offer.promo)} ${agency ? `wants ${x.surname}` : "wants you"}`, 7);
    if (offeredFight(w, x)) add("ladder", "offers", agency ? `${x.surname} has a fight offer` : "A fight offer is waiting", 6);
    if (b && days > 0) {
      const o = w.fighters[b.a === x.id ? b.b : b.a];
      const when = `${o.surname} in ${weeksText(days)}`;
      if (days <= 7) add("night", "fight-week", when.replace("in tomorrow", "tomorrow"), 8);
      else {
        add("plan", "plan", when, 3);
        add("plan", "report", `Who ${o.surname} is`, 2);
      }
    }
    if (x.injury && x.injury.until > w.day && (b || x.promo === "ufc")) add("camp", x.promo === "ufc" ? "rehab" : "hurt", `${name(x)} ${agency ? "is" : "are"} hurt`, 4);
  }
  if (c.promoter) add("ways", "own", `${The(c.promoter.id)} is yours`);
  if (agency && f) {
    add("agency", "market", plural(mine.length, "client") + ", and what the promotions need");
    add("agency", "promises", "To keep them");
    add("agency", "cut", "What you keep of a purse");
  } else if (f) {
    const x = feudOf(w, f);
    if (x && feudOpen(w, x)) add("press", "argument", `${w.fighters[x.with].surname} hasn't had the last word`);
    if (isChampion(w, f)) add("rank", "pace", `Champion at ${DIVISIONS[f.div].name.toLowerCase()}`);
    if (f.fatigue >= 70) add("fighter", "fatigue", "You're worn out");
    if (!signedFight(w, f)) add("camp", "between", "Nothing booked");
    if (f.amateur) add("ladder", "circuit", `On ${the(f.promo ?? "immaf")}'s circuit`);
    else if (!c.fc[f.id]?.manager) add("deals", "manager", "Nobody speaks for you yet");
    if (f.promo && PROMOTIONS[f.promo].tier === "regional") add("ladder", "steps", `What comes after ${the(f.promo)}`);
    add("rank", "next-shot", f.promo ? `The way to ${the(f.promo)}'s belt` : "The way to a belt");
    add("fighter", "week", `${countWord(10)} sessions a week`);
    add("talk", "who", "People to talk to");
  }
  return out.sort((a, b) => b.v - a.v).slice(0, 3);
}

/** The world the guide is read in, if there is one. */
export function nowLines(): NowLine[] {
  const w = getState().world;
  return w ? helpNow(w) : [];
}
