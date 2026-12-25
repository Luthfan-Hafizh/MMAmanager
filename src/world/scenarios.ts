// Sandbox scenarios for the data editor: one click reshapes this world into a story to play
// out. Each is a set of changes to the world as it stands; the editor warns they can't be undone.

import { ageAt, ageYears } from "../core/time";
import { clamp, listText } from "../core/util";
import { DIVISIONS, type DivisionId } from "../data/divisions";
import { PROMOTIONS, type PromoId, the, The } from "../data/promotions";
import { ATTRS, ovrOf } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { addNews, fullName, rankLabel, recordText, touch } from "./core";
import { chronicle } from "./history";
import { retireFighter } from "./market";
import { vacate } from "./titles";
import { updateRankings } from "./rankings";

export interface Scenario {
  id: string;
  name: string;
  what: string;
  /** Who it would touch in this world as it stands, or why there's nothing here for it to do. */
  now: (w: World) => { ok: boolean; text: string };
  run: (w: World) => string;
}

const mine = (w: World): Fighter | null => w.fighters[w.career.fighters[0] ?? ""] ?? null;

const ufcChamps = (w: World): Fighter[] => Object.values(w.promos.ufc.champs).filter((x): x is string => !!x).map((id) => w.fighters[id]).filter((f) => f && !f.ctrl);
const prospects = (w: World): Fighter[] => Object.values(w.fighters)
  .filter((f) => f.status === "active" && !f.ctrl && ageAt(f.birth, w.day) <= 22)
  .sort((a, b) => b.hid.pot - a.hid.pot)
  .slice(0, 20);
const named = (list: Fighter[], n = 3): string => (list.length > n ? `${list.slice(0, n).map(fullName).join(", ")} and ${list.length - n} more` : listText(list.map(fullName)));

function boost(f: Fighter, by: number): void {
  for (const k of ATTRS) f.attrs[k] = clamp(f.attrs[k] + by, 1, 20);
}

export const SCENARIOS: Scenario[] = [
  {
    id: "vacant",
    name: "Thrones empty",
    what: "Every UFC champion retires at once. Every belt is vacant: the next year decides a new generation.",
    now: (w) => { const c = ufcChamps(w); return c.length ? { ok: true, text: `${named(c)} would retire.` } : { ok: false, text: "No UFC champion is left to retire." }; },
    run: (w) => {
      const champs = ufcChamps(w);
      for (const f of champs) retireFighter(w, f, "the end of an era");
      updateRankings(w, "ufc");
      const text = `The end of an era: ${champs.length} UFC champions retire within a week of each other. Every belt is up for grabs.`;
      addNews(w, { kind: "title", promo: "ufc", big: true, text });
      chronicle(w, "shake", text);
      return `${champs.length} champions retired.`;
    },
  },
  {
    id: "golden",
    name: "Golden generation",
    what: "Twenty of the world's young prospects get a real jump in potential and skill: a class for the ages arrives now.",
    now: (w) => { const c = prospects(w); return c.length ? { ok: true, text: `${named(c)}, all 22 or younger.` } : { ok: false, text: "Nobody here is 22 or younger." }; },
    run: (w) => {
      const list = prospects(w);
      for (const f of list) {
        f.hid.pot = clamp(f.hid.pot + 10, 0, 99);
        boost(f, 1);
      }
      addNews(w, { kind: "other", big: true, fighters: list.slice(0, 5).map((f) => f.id), text: `Scouts call it the best crop of young fighters ever seen: ${list.slice(0, 3).map(fullName).join(", ")} and more.` });
      return `${list.length} prospects raised.`;
    },
  },
  {
    id: "comeback",
    name: "Last chance",
    what: "Your fighter is 35, coming off three losses, with the morale on the floor. Win your way back.",
    now: (w) => { const f = mine(w); return f ? { ok: true, text: `${fullName(f)} is ${ageYears(f.birth, w.day)} and ${recordText(f)} now.` } : { ok: false, text: "There's no fighter of yours to change." }; },
    run: (w) => {
      const f = mine(w);
      if (!f) return "No fighter of yours to change.";
      const born = f.birth - Math.round((35 - ageAt(f.birth, w.day)) * 365.25);
      f.birth = born;
      f.rec.l += 3;
      f.rec.decL += 1;
      f.rec.koL += 2;
      f.streak = -3;
      f.dmg += 40;
      const fc = w.career.fc[f.id];
      f.morale = 25;
      if (fc) fc.morale = 25;
      return `${fullName(f)} is 35 and on a three-fight skid.`;
    },
  },
  {
    id: "titleshot",
    name: "Straight to the top",
    what: "Your fighter becomes the number one contender in the division, with the skills to match. The title fight is next.",
    now: (w) => {
      const f = mine(w);
      if (!f) return { ok: false, text: "There's no fighter of yours to change." };
      if (!f.promo || !PROMOTIONS[f.promo].rankSize) return { ok: false, text: `${fullName(f)} needs to be at a promotion with rankings.` };
      if (w.promos[f.promo].champs[f.div] === f.id) return { ok: false, text: `${fullName(f)} has the belt already.` };
      const at = rankLabel(w, f);
      return { ok: true, text: `${fullName(f)} is ${at || "unranked"} at ${DIVISIONS[f.div].name.toLowerCase()} in ${the(f.promo)} now.` };
    },
    run: (w) => {
      const f = mine(w);
      if (!f || !f.promo || !PROMOTIONS[f.promo].rankSize) return "Your fighter needs to be at a ranked promotion.";
      const ps = w.promos[f.promo];
      if (ps.champs[f.div] === f.id) return "Your fighter has the belt already.";
      const need = 76 - ovrOf(f.attrs);
      if (need > 0) boost(f, Math.min(4, need / 4));
      const list = (ps.ranks[f.div] ?? []).filter((id) => id !== f.id);
      ps.ranks[f.div] = [f.id, ...list];
      ps.contender[f.div] = f.id;
      f.pop = Math.max(f.pop, 45);
      return `${fullName(f)} is the number one contender at ${DIVISIONS[f.div].name.toLowerCase()}.`;
    },
  },
  {
    id: "superleague",
    name: "League wars",
    get what() { return `${The("pfl")} and ONE land huge broadcast deals: their prestige and purses jump, and the bidding for free agents heats up.`; },
    now: (w) => { const r = w.hist?.rise ?? {}; return (["pfl", "one"] as PromoId[]).every((x) => (r[x] ?? 0) >= 20) ? { ok: false, text: "They can't get any richer than they are." } : { ok: true, text: `Prestige now: ${PROMOTIONS.pfl.short} ${Math.round(PROMOTIONS.pfl.prestige)}, ONE ${Math.round(PROMOTIONS.one.prestige)}, the UFC ${Math.round(PROMOTIONS.ufc.prestige)}.` }; },
    run: (w) => {
      const h = (w.hist ??= {});
      const rise = (h.rise ??= {});
      for (const id of ["pfl", "one"] as PromoId[]) rise[id] = Math.min(20, (rise[id] ?? 0) + 10);
      const text = `The league wars begin: ${the("pfl")} and ONE sign record broadcast deals and promise UFC-level purses.`;
      addNews(w, { kind: "other", big: true, text });
      chronicle(w, "promo", text);
      return "The leagues are rich.";
    },
  },
  {
    id: "doublechamp",
    name: "Belt for the taking",
    what: "The champion of your fighter's division vacates. The next title fight is for the vacant belt.",
    now: (w) => {
      const f = mine(w);
      if (!f?.promo) return { ok: false, text: f ? `${fullName(f)} isn't signed anywhere.` : "There's no fighter of yours to change." };
      const id = w.promos[f.promo].champs[f.div as DivisionId];
      const c = id ? w.fighters[id] : null;
      return !c ? { ok: false, text: "The belt is vacant already." } : c.ctrl ? { ok: false, text: `${fullName(c)} has the belt, and is yours.` } : { ok: true, text: `${fullName(c)} holds the ${PROMOTIONS[f.promo].short} ${DIVISIONS[f.div].name.toLowerCase()} belt now.` };
    },
    run: (w) => {
      const f = mine(w);
      if (!f?.promo) return "No promotion.";
      const id = w.promos[f.promo].champs[f.div as DivisionId];
      const c = id ? w.fighters[id] : null;
      if (!c || c.ctrl) return "There's no champion to move.";
      vacate(w, c, "vacated");
      addNews(w, { kind: "title", promo: f.promo, fighters: [c.id], big: true, text: `${fullName(c)} vacates the ${PROMOTIONS[f.promo].short} ${DIVISIONS[f.div].name.toLowerCase()} title to chase a superfight.` });
      return `${fullName(c)} vacated.`;
    },
  },
];

export function runScenario(w: World, id: string): string {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) return "";
  const out = s.run(w);
  touch(w);
  return out;
}
