// Weather at the open-air cards. The big shows are under a roof; the one summer stadium card a
// year goes outdoors (world/specialcards.ts), and four of its stadiums have no roof to close.
// The night is hot, wet or neither, read from the city's climate that month and fixed per card
// (the same forecast on every reload). In fight week the forecast reaches the player's fighters
// on the card, and the camp's answer settles how much of it tells on the night: heat drains the
// gas tank and slows the refill, rain makes the canvas slick (kicks slip, takedowns come easier).
// world/results.ts conditionFor turns it into the night's condition; engine/sim.ts plays it.

import { Rng } from "../core/rng";
import { ymd } from "../core/time";
import { clamp, money } from "../core/util";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, Fighter, Message, MMAEvent, World } from "../model/types";
import { firstName, fullName } from "../world/core";
import { notify } from "./inbox";
import { ledger } from "./money";

export type Sky = "heat" | "rain";

export interface Weather {
  sky: Sky;
  /** How bad: 0.3 a warm night or a drizzle, 1 a furnace or a downpour. */
  level: number;
  /** The temperature at the first bell, °C. */
  temp: number;
}

interface Climate {
  /** By month, January first: the chance of a hot night, of rain, and the usual evening temperature (°C). */
  heat: number[];
  rain: number[];
  temp: number[];
}

/** The open-air stadiums and their weather. The domes and the retractable roofs stay dry. */
const OPEN_AIR: Record<string, Climate> = {
  "Tottenham Hotspur Stadium": {
    heat: [0, 0, 0, 0, 0.02, 0.06, 0.1, 0.08, 0.02, 0, 0, 0],
    rain: [0.36, 0.3, 0.3, 0.28, 0.28, 0.26, 0.24, 0.27, 0.27, 0.34, 0.37, 0.36],
    temp: [5, 5, 7, 9, 13, 16, 18, 18, 15, 12, 8, 6],
  },
  "Allianz Parque": {
    heat: [0.25, 0.3, 0.2, 0.05, 0, 0, 0, 0, 0.03, 0.1, 0.12, 0.2],
    rain: [0.55, 0.5, 0.45, 0.25, 0.18, 0.12, 0.1, 0.1, 0.2, 0.3, 0.38, 0.5],
    temp: [23, 23, 22, 20, 17, 16, 15, 17, 18, 20, 21, 22],
  },
  "Etihad Park": {
    heat: [0, 0, 0.02, 0.2, 0.6, 0.9, 0.97, 0.97, 0.85, 0.5, 0.05, 0],
    rain: [0.05, 0.05, 0.04, 0.02, 0, 0, 0, 0, 0, 0, 0.02, 0.04],
    temp: [20, 21, 24, 28, 32, 34, 36, 36, 33, 30, 25, 22],
  },
  "Estadio Azteca": {
    heat: [0, 0, 0, 0.05, 0.05, 0, 0, 0, 0, 0, 0, 0],
    rain: [0.05, 0.06, 0.1, 0.18, 0.35, 0.6, 0.7, 0.7, 0.6, 0.3, 0.1, 0.05],
    temp: [13, 14, 17, 18, 19, 18, 17, 17, 17, 16, 14, 13],
  },
};

/** Countries where a hot night is just a night. */
const HOT_HOMES = new Set(["AE", "SA", "QA", "KW", "BH", "OM", "EG", "IQ", "JO", "IN", "TH", "PH", "MY", "ID", "SG", "VN", "BR", "MX", "NG", "GH", "SN", "AU", "PK"]);

export function openAir(ev: MMAEvent | undefined): boolean {
  return !!ev && ev.special === "stadium" && !!OPEN_AIR[ev.venue];
}

/** The night's weather at an open-air card, or null for a dry, mild one (or a roof). */
export function weatherFor(w: World, ev: MMAEvent | undefined): Weather | null {
  if (!ev || !openAir(ev)) return null;
  const c = OPEN_AIR[ev.venue];
  const m = ymd(ev.day).m;
  const rng = new Rng(`${w.seed}:${ev.id}:wx`);
  const r = rng.next();
  const base = c.temp[m];
  if (r < c.heat[m]) {
    const temp = Math.max(base + rng.int(0, 3), 27);
    return { sky: "heat", level: clamp((temp - 24) / 12, 0.3, 1), temp };
  }
  if (r < c.heat[m] + c.rain[m]) return { sky: "rain", level: Math.round(rng.range(0.4, 1) * 100) / 100, temp: base - rng.int(1, 3) };
  return null;
}

export function weatherWords(x: Weather): string {
  if (x.sky === "heat") return `${x.temp}°C and ${x.level > 0.7 ? "heavy" : "warm"} at the first bell`;
  return x.level > 0.7 ? `heavy rain over the open roof, ${x.temp}°C` : `rain on and off, ${x.temp}°C`;
}

const sideOf = (b: Bout, f: Fighter): "a" | "b" => (b.a === f.id ? "a" : "b");

/**
 * How ready this fighter is for it, 0..1. The player's fighters: what the camp chose (nothing
 * chosen, nothing done). Everyone else: the home climate, experience, and a camp that may or
 * may not have bothered, fixed per fighter and card.
 */
export function readyFor(w: World, b: Bout, f: Fighter, x: Weather): number {
  const mine = b.wx?.[sideOf(b, f)];
  if (w.career.fighters.includes(f.id)) return Math.max(0, mine ?? 0);
  const rng = new Rng(`${w.seed}:${b.ev}:${f.id}:wx`);
  let r = rng.range(0, 0.45) + (f.rec.w + f.rec.l >= 15 ? 0.15 : 0);
  if (x.sky === "heat" && HOT_HOMES.has(f.country)) r += 0.35;
  return clamp(r, 0, 0.9);
}

/** What the weather leaves on a fighter's night: heat on the gas tank, a wet canvas under the feet. */
export function weatherEdge(w: World, b: Bout, f: Fighter): { heat?: number; wet?: number } {
  const x = weatherFor(w, w.events[b.ev]);
  if (!x) return {};
  const ready = readyFor(w, b, f, x);
  // A week in a hot room (ready 0.8) takes about 40% of the heat's drain away: in even fights the
  // acclimatised fighter wins about 57 of 100 against one who did nothing, the cooling kit about 54.
  const v = Math.round(x.level * (1 - (x.sky === "heat" ? 0.5 : 0.7) * ready) * 100) / 100;
  return x.sky === "heat" ? { heat: v } : { wet: v };
}

/** The cooling kit for a hot night, by the size of the show. */
function iceCost(b: Bout): number {
  const t = PROMOTIONS[b.promo].tier;
  return t === "major" ? 1500 : t === "league" ? 1000 : 400;
}

/** Each morning: the forecast for the player's fighters booked on an open-air card within six days. */
export function weatherDaily(w: World): void {
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    const b = f?.booked ? w.bouts[f.booked] : undefined;
    if (!f || !b || b.status !== "booked" || b.pending) continue;
    const days = b.day - w.day;
    if (days < 1 || days > 6) continue;
    const side = sideOf(b, f);
    if (b.wx?.[side] !== undefined) continue;
    const ev = w.events[b.ev];
    const x = weatherFor(w, ev);
    if (!x || !ev) continue;
    (b.wx ??= {})[side] = -1;
    forecast(w, f, b, ev, x, days);
  }
}

function forecast(w: World, f: Fighter, b: Bout, ev: MMAEvent, x: Weather, days: number): Message {
  const mgr = w.career.mode === "manager";
  const who = mgr ? `${firstName(f)}'s` : "your";
  const cost = iceCost(b);
  const heat = x.sky === "heat";
  return notify(w, {
    kind: "camp",
    fighter: f.id,
    ref: b.id,
    from: mgr ? `${firstName(f)}'s coach` : "Your coach",
    subject: heat ? `A hot night at ${ev.venue}` : `Rain forecast for ${ev.venue}`,
    body: heat
      ? `The forecast for ${ev.name}: ${weatherWords(x)}, and no roof. Five minutes in that heat feels like ten. The gas tank goes faster and comes back slower between rounds, for both of them. How does ${who} camp handle it?`
      : `The forecast for ${ev.name}: ${weatherWords(x)}, and no roof to close. A wet canvas changes a fight: the standing leg goes on a kick, and a takedown is easier to finish on a slick mat. How does ${who} camp handle it?`,
    facts: [
      { k: "Fight in", v: `${days} day${days === 1 ? "" : "s"}` },
      { k: "Venue", v: `${ev.venue}, open air` },
      { k: "Forecast", v: heat ? `${x.temp}°C` : x.level > 0.7 ? "Heavy rain" : "Showers", tone: "warn" },
    ],
    needs: true,
    actions: heat
      ? [
          { id: "wx:acclim", label: "Train in the heat this week", primary: true, hint: "Midday sessions in a hot room: tiring now (sharpness down a little), but on the night the heat takes much less out of the tank." },
          { id: "wx:ice", label: `Cooling kit in the corner (${money(cost)})`, hint: "Ice vests, cold towels, an extra cooler between rounds. Takes the edge off." },
          { id: "wx:none", label: "Fight as planned", hint: "The heat is the same for both. Some handle it better than others." },
        ]
      : [
          { id: "wx:grip", label: "Drill on a wet mat", primary: true, hint: "A session on a soaked mat: short steps, kicks thrown balanced. Far fewer slips on the night." },
          { id: "wx:word", label: "Tell the corner to watch the footing", hint: "Free: stay off the painted logos, keep the stance short. Helps a little." },
          { id: "wx:none", label: "Fight as planned", hint: "Kick as usual and hope the leg holds." },
        ],
    data: { bout: b.id, sky: x.sky },
  });
}

/** The camp's answer to the forecast. */
export function answerWeather(w: World, m: Message, action: string): string {
  const b = m.ref ? w.bouts[m.ref] : undefined;
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  if (!b || !f || b.status !== "booked") return "The fight is off; the forecast doesn't matter now.";
  const side = sideOf(b, f);
  const opt = action.slice(3);
  const set = (v: number) => ((b.wx ??= {})[side] = v);
  if (opt === "acclim") {
    set(0.8);
    f.sharp = clamp(f.sharp - 2, 0, 100);
    f.fatigue = clamp(f.fatigue + 5, 0, 100);
    return "Sessions at noon with the heaters on. Hard days, and the body starts to learn: on the night, the heat will cost less.";
  }
  if (opt === "ice") {
    set(0.45);
    const cost = iceCost(b);
    if (w.career.mode === "fighter") ledger(w, { amount: -cost, what: "Cooling kit for the corner", cat: "camp", fighter: f.id });
    else ledger(w, { amount: -cost, what: `${fullName(f)}: cooling kit for the corner`, cat: "camp", fighter: f.id });
    return `Ice vests and an extra cooler, ${money(cost)}. Between rounds the corner will have something to fight the heat with.`;
  }
  if (opt === "grip") {
    set(0.8);
    f.sharp = clamp(f.sharp - 1, 0, 100);
    return "A session on a mat soaked with buckets of water: short steps, the kicks thrown balanced. Slipping will be rare on the night.";
  }
  if (opt === "word") {
    set(0.35);
    return "The corner knows: off the painted logos, a shorter stance, and only the kicks that are there.";
  }
  set(0);
  return m.data?.sky === "heat" ? "No changes. The heat is the same for both of them." : "No changes. The canvas is wet for both of them.";
}
