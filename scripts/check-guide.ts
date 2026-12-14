// The guided first camp (src/career/guide.ts, roadmap item 31), played through as the pages play it.
//   - the first offer is there on day one, with time for a camp: on a regional show, at a pro debut
//     and on an amateur circuit, in several countries;
//   - the seven steps come in order and a finished one never comes back; each says where it's done,
//     and a message it names is there, waiting;
//   - "Skip the guide" ends it from any step; a declined offer and a fight that falls through leave
//     it waiting for the next; a save and a reload keep its place;
//   - a late call is never sold as a full camp, and no big promotion rings a fighter yet to win;
//   - the world of a seed is the same with the guide or without: the fighters, the cards, the draws.
//   npm run check:guide

import rosterJson from "../public/data/roster.json";
import { addControlled, createWorld, type NewGameOptions } from "../src/world/create";
import type { RosterFile } from "../src/world/real";
import { advanceDay, fightNight, openFightNight, quickSim, resolvePlayerBout } from "../src/sim/advance";
import { answer } from "../src/career/actions";
import { AGENCY_STEPS, endGuide, GUIDE_STEPS, guideDone, guideNow, guideOk, guideSays, markOf, markOn, type GuideMark } from "../src/career/guide";
import { findCall } from "../src/career/shortnotice";
import { PROMOTIONS } from "../src/data/promotions";
import { packNow, unpack } from "../src/state/codec";
import type { World } from "../src/model/types";

const roster = rosterJson as unknown as RosterFile;
const fails: string[] = [];
const ok = (what: string, yes: boolean, more = "") => {
  if (!yes) fails.push(`${what}${more ? ` (${more})` : ""}`);
  return yes;
};

type Start = "amateur" | "debut" | "regional";
const make = (start: Start, country: string, div: string, sex: "M" | "F", seed: number, guide = true): World =>
  createWorld(roster, {
    name: "Guide",
    seed,
    mode: "fighter",
    difficulty: "normal",
    guide,
    created: { first: "Guide", surname: "Test", sex, country, div, age: 21, height: 70, reach: 72, stance: "orthodox", art: "wrestling", talent: "prospect", start },
  } as unknown as NewGameOptions);

/** Where each control is found. */
const PAGE: Record<GuideMark, RegExp> = {
  offer: /^\/inbox\//,
  training: /^\/training$/,
  team: /^\/fight\?tab=camp$/,
  report: /^\/fight\?tab=opponent$/,
  plan: /^\/fight\?tab=plan$/,
  media: /^\/inbox\//,
  scale: /^\/inbox\//,
  fight: /^\/fightnight$/,
  corner: /^\/fightnight$/,
  why: /^\/fightnight$/,
  purse: /^\/inbox\//,
  scout: /^\/scouting$/,
  card: /^\/promoter$/,
  tickets: /^\/promoter$/,
  books: /^\/promoter$/,
};

/** A decision that isn't the guide's, answered the plain way. */
const tidy = (w: World) => {
  const mine = guideNow(w)?.msg;
  for (const m of [...w.inbox]) if (m.needs && !m.done && m.id !== mine) answer(w, m.id, (m.actions?.find((a) => a.primary) ?? m.actions?.[0] ?? { id: "ok" }).id);
};

/** The step under way done the way its page does it, or a day gone by. */
function act(w: World, decline = false): void {
  const now = guideNow(w);
  const m = now?.msg ? w.inbox.find((x) => x.id === now.msg) : undefined;
  switch (now?.mark) {
    case "offer":
      answer(w, m!.id, decline ? "decline" : "accept");
      return;
    case "media":
    case "scale":
      answer(w, m!.id, (m!.actions?.find((a) => a.primary) ?? m!.actions![0]).id);
      return;
    case "training":
    case "team":
    case "report":
    case "plan":
    case "why":
    case "purse":
      guideDone(w, now.mark);
      return;
    case "fight":
      for (let ev, k = 0; (ev = fightNight(w)) && k < 12; k++) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
      return;
    default:
      tidy(w);
      for (let ev, k = 0; (ev = fightNight(w)) && k < 12; k++) for (const b of openFightNight(w, ev)) resolvePlayerBout(w, b, quickSim(w, b));
      advanceDay(w);
  }
}

/** The guide played from where it stands to its end, or until `stop`: what was seen on the way. */
function play(w: World, who: string, stop?: (w: World) => boolean): string[] {
  let seen: string[] = [];
  let top = 0;
  const from = w.day;
  let bout = w.career.guide?.bout;
  for (let i = 0; i < 400 && w.day - from < 200; i++) {
    const now = guideNow(w);
    if (!now || stop?.(w)) break;
    // The fight it followed fell through and another is signed: that one has a fight week of its own.
    if (w.career.guide?.bout !== bout) {
      if (bout) (seen = seen.filter((m) => m !== "media" && m !== "scale")), (top = 0);
      bout = w.career.guide?.bout;
    }
    ok(`${who}: steps run from 1 to 7`, now.n >= top, `step ${now.n} "${now.title}" after step ${top}`);
    top = Math.max(top, now.n);
    ok(`${who}: the coach has something to say`, now.say.length > 20 && !/undefined|NaN/.test(now.say), now.say);
    if (now.mark) {
      const at = now.mark;
      ok(`${who}: ${at} is done where it says`, PAGE[at].test(now.to ?? ""), now.to);
      ok(`${who}: ${at} is marked`, markOn(w, at));
      if (now.msg) {
        const m = w.inbox.find((x) => x.id === now.msg);
        ok(`${who}: ${at}'s message is there`, !!m && now.to === `/inbox/${now.msg}`);
        if (m) ok(`${who}: ${at}'s message wears the mark`, markOf(w, m) === at, String(markOf(w, m)));
        if (m && at !== "purse") ok(`${who}: ${at}'s message waits for an answer`, !!m.needs && !m.done && !!m.actions?.length);
      }
      const lead = guideOk(w, at);
      if (lead?.to) ok(`${who}: ${at}'s button leads somewhere`, lead.to.startsWith("/"));
      if (seen[seen.length - 1] !== at) seen.push(at);
    } else ok(`${who}: without a page to go to, the days go by`, !now.to);
    act(w);
  }
  return seen;
}

const t0 = Date.now();

// The whole way, from three starts in four countries.
const ORDER = ["offer", "training", "team", "report", "plan", "media", "scale", "fight", "why", "purse"];
for (const start of ["debut", "regional", "amateur"] as Start[])
  for (const [country, div, sex, seed] of [["US", "LW", "M", 1], ["ID", "BW", "M", 2], ["BR", "WFLY", "F", 3], ["ZA", "WW", "M", 4]] as const) {
    const who = `${start} in ${country}`;
    const w = make(start, country, div, sex, seed);
    const f = w.fighters[w.career.fighters[0]];
    const o = w.career.fightOffers.find((x) => x.fighter === f.id && x.status === "open");
    if (!ok(`${who}: an offer on the first day`, !!o && guideNow(w)?.mark === "offer", guideNow(w)?.say)) continue;
    ok(`${who}: time for a camp`, o!.day - w.day >= 28 && o!.day - w.day <= 84, `${o!.day - w.day} days`);
    const days = o!.day - w.day;
    const seen = play(w, who);
    ok(`${who}: every step, once, in order`, seen.join() === ORDER.join(), seen.join(", "));
    ok(`${who}: over and done`, w.career.guide?.over === "done" && !guideNow(w));
    console.log(`  ${who.padEnd(16)} ${PROMOTIONS[o!.promo].short.padEnd(16)} in ${String(days).padStart(2)} days: ${seen.length} controls, ${f.amateur ? `${f.am.w}-${f.am.l}` : `${f.rec.w}-${f.rec.l}`}`);
  }

// Skipped at every control, and a save taken there.
{
  const w = make("debut", "BR", "FW", "M", 31);
  const seen = new Set<string>();
  for (let i = 0; i < 400 && !w.career.guide?.over; i++) {
    const now = guideNow(w)!;
    const at = now.mark ?? `waiting (step ${now.n})`;
    if (!seen.has(at)) {
      seen.add(at);
      const back = unpack(JSON.parse(packNow(w)));
      const then = guideNow(back);
      ok(`saved at ${at}: the same step after a reload`, then?.n === now.n && then?.mark === now.mark && then?.to === now.to && then?.say === now.say, `${then?.n} ${then?.mark}`);
      const gone = structuredClone(w);
      endGuide(gone, "skipped");
      ok(`skipped at ${at}: nothing of it shows`, !guideNow(gone) && gone.inbox.every((m) => !markOf(gone, m)) && (Object.keys(PAGE) as GuideMark[]).every((m) => !markOn(gone, m)));
    }
    act(w);
  }
  ok("skips and saves at every control", ORDER.every((m) => seen.has(m)), [...seen].join(", "));
}

// A declined offer: the guide waits on its first step, and the next offer gets it going.
{
  const w = make("debut", "US", "LW", "M", 7);
  act(w, true);
  const now = guideNow(w);
  ok("a declined offer: still the first step", now?.n === 1 && !now.to, `${now?.n} ${now?.to}`);
  const seen = play(w, "after a declined offer");
  ok("a declined offer: the next one finishes the guide", seen.join() === ORDER.join() && w.career.guide?.over === "done", seen.join(", "));
}

// A late call: the coach says what it is, and the big promotions don't ring a fighter yet to win a pro fight.
{
  const w = make("debut", "US", "LW", "M", 7);
  const f = w.fighters[w.career.fighters[0]];
  const o = w.career.fightOffers.find((x) => x.fighter === f.id && x.status === "open")!;
  const soon = structuredClone(w);
  const late = soon.career.fightOffers.find((x) => x.id === o.id)!;
  late.shortNotice = true;
  for (const days of [1, 4, 13]) {
    late.day = soon.day + days;
    const say = guideSays(soon, "offer");
    ok(`a late call ${days} days out: no camp promised`, !/full camp|enough for a camp|accept it and we start/.test(say) && say.includes(`${days} day${days === 1 ? "" : "s"} away`), say);
  }
  answer(w, guideNow(w)!.msg!, "decline");
  for (const promo of ["ufc", "pfl", "one"] as const) {
    // Not every promotion has its first card filled on day one: any bout will do, on one of its dates.
    const ev = Object.values(w.events).find((e) => e.promo === promo && e.status !== "done")!;
    const b = { ...Object.values(w.bouts).find((x) => x.status === "booked")!, ev: ev.id, promo, div: f.div, kind: "regular" as const };
    const roster = Object.values(w.fighters).filter((x) => x.promo === promo && x.div === f.div && x.status === "active");
    const rings = () => roster.filter((x) => findCall(w, ev, b, x, 10)).length;
    const [attrs, won, show] = [f.attrs, f.rec.w, f.promo];
    const at = rings();
    // On a regional roster at their level: with the wins the call does come, without a win it still doesn't.
    [f.attrs, f.promo] = [structuredClone(roster[0].attrs), "lfa"];
    const green = rings();
    f.rec.w = 9;
    const later = rings();
    [f.attrs, f.rec.w, f.promo] = [attrs, won, show];
    ok(`${promo}: no late call for a 0-0 fighter`, !at && !green && later > 0, `${at} at the start, ${green} with the level alone, ${later} with nine wins, of ${roster.length}`);
  }
}

// The fight falls through in camp: the steps done stay done, and the next fight carries on.
{
  const w = make("regional", "US", "WW", "M", 8);
  for (let i = 0; i < 3; i++) act(w);
  const did = [...w.career.guide!.did];
  const f = w.fighters[w.career.fighters[0]];
  const b = w.bouts[w.career.guide!.bout!];
  ok("falls through: the offer, the week and the cut are done", did.join() === "offer,training,team", did.join());
  b.status = "cancelled";
  f.booked = null;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  opp.booked = null;
  const now = guideNow(w);
  ok("falls through: no page to go to until the next offer", !!now && !now.to && /fell through/.test(now.say), now?.say);
  const open = () => w.career.fightOffers.some((o) => o.fighter === f.id && o.status === "open");
  for (let i = 0; i < 250 && !open(); i++) act(w);
  ok("falls through: the next offer is named once it's in", open() && /next offer is in/.test(guideNow(w)?.say ?? ""), guideNow(w)?.say);
  const seen = play(w, "after a fight that fell through", (x) => !!x.career.guide?.over);
  ok("falls through: only what's left comes after", !seen.includes("training") && !seen.includes("team") && seen.includes("report") && seen.includes("purse"), seen.join(", "));
}

// The same world with the guide and without, but for the offer.
for (const seed of [11, 12]) {
  const a = make("debut", "GB", "FLY", "M", seed);
  const b = make("debut", "GB", "FLY", "M", seed, false);
  const o = a.career.fightOffers[0];
  const out = new Set([o?.opp, o?.fighter]);
  ok(`seed ${seed}: no guide, no offer on day one`, !b.career.guide && !b.career.fightOffers.length);
  ok(`seed ${seed}: the same draws`, a.rng === b.rng, `${a.rng} ${b.rng}`);
  const same = Object.keys(b.fighters).filter((id) => !out.has(id) && JSON.stringify(a.fighters[id]) !== JSON.stringify(b.fighters[id]));
  ok(`seed ${seed}: the same fighters`, Object.keys(a.fighters).length === Object.keys(b.fighters).length && !same.length, `${same.length} differ`);
  const cards = Object.keys(b.events).filter((id) => id !== o?.ev && JSON.stringify(a.events[id]) !== JSON.stringify(b.events[id]));
  ok(`seed ${seed}: the same cards`, !cards.length, `${cards.length} differ`);
}

// An agency has no first camp: its own four steps instead, from signing a prospect, and the world
// is the same with them or without.
{
  const opts = { name: "A", seed: 5, mode: "manager", difficulty: "normal", agency: "Check" };
  const w = createWorld(roster, { ...opts, guide: true } as unknown as NewGameOptions);
  const plain = createWorld(roster, opts as unknown as NewGameOptions);
  const now = guideNow(w);
  ok("an agency's guide is its own", w.career.guide?.kind === "agency" && now?.step === "sign" && now.n === 1 && now.of === AGENCY_STEPS.length && now.to === "/scouting", `${w.career.guide?.kind} ${now?.step} ${now?.to}`);
  ok("an agency's guide marks the scouting page, not a camp's", markOn(w, "scout") && !markOn(w, "training") && !markOn(w, "team") && !w.career.fightOffers.length);
  ok("an agency's guide draws nothing", w.rng === plain.rng && JSON.stringify(Object.keys(w.fighters)) === JSON.stringify(Object.keys(plain.fighters)), `${w.rng} ${plain.rng}`);
  // An empty stable gets no offers: the guide stays on signing, with no button to leave it so.
  ok("an empty stable can't be left as it is", guideOk(w, "scout") === null);
  guideDone(w, "scout");
  ok("an empty stable keeps the guide on signing", guideNow(w)?.step === "sign" && markOn(w, "scout"), guideNow(w)?.step);
  const client = Object.values(w.fighters).find((f) => f.status === "active" && !f.ctrl && !f.agent && f.promo !== "ufc");
  if (client) addControlled(w, client);
  ok("a stable can be left as it is", !!client && guideOk(w, "scout")?.label === "Leave the stable as it is");
  guideDone(w, "scout");
  ok("an agency's first step, done, doesn't come back", guideNow(w)?.step === "aoffer", guideNow(w)?.step);
  endGuide(w, "skipped");
  ok("an agency's guide skips like a fighter's", !guideNow(w) && !markOn(w, "scout"));
  ok("no agency guide without asking", !plain.career.guide && !guideNow(plain));
}
ok("seven steps", GUIDE_STEPS.length === 7);

console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (const f of [...new Set(fails)]) console.log(`  FAIL ${f}`);
console.log(fails.length ? `\n${new Set(fails).size} problem(s) with the guided first camp` : "The guided first camp runs from the offer to the purse.");
process.exit(fails.length ? 1 : 0);
