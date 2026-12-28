// The guided first camp (roadmap item 31): a first career learns the game by playing its first
// fight. Seven steps, each done on its own page, with a line from the head coach beside the one
// control it's about (ui/guide.tsx). What the world shows for itself (a fight signed, fight week,
// the night, the result) is read from the world; only the rest is kept, in career.guide, so a
// finished step never comes back. "Skip the guide" ends it at any point.
//
// The same notes take an agency through its first weeks (a prospect signed, the first offer, the
// fight plan, the night) and a promotion's new owner through the first card (the main event, the
// ticket price, the night, the books): `kind` on career.guide says which.

import { ticketMoney } from "./modes";
import { cutsText } from "./share";
import type { Bout, Fighter, Message, World } from "../model/types";
import { Rng } from "../core/rng";
import { fmtDate } from "../core/time";
import { money, plural } from "../core/util";
import { PROMOTIONS } from "../data/promotions";
import { offerFight, wantsOffer } from "../world/matchmaking";
import { campCost } from "./camp";
import { campMul } from "./grind";
import { boutLimit } from "./shortnotice";
import { headCoachOf, nutritionOf } from "./staff";

export type GuideStep = "offer" | "training" | "team" | "opponent" | "week" | "night" | "after";
export const GUIDE_STEPS: { id: GuideStep; title: string }[] = [
  { id: "offer", title: "The offer" },
  { id: "training", title: "The training week" },
  { id: "team", title: "The weight cut" },
  { id: "opponent", title: "The opponent" },
  { id: "week", title: "Fight week" },
  { id: "night", title: "Fight night" },
  { id: "after", title: "After the fight" },
];

/** An agency's first weeks, and a promotion's first card under its new owner. */
export type GuideStepX = "sign" | "aoffer" | "aplan" | "anight" | "card" | "tickets" | "first" | "books";
export const AGENCY_STEPS: { id: GuideStepX; title: string }[] = [
  { id: "sign", title: "Sign a prospect" },
  { id: "aoffer", title: "The first offer" },
  { id: "aplan", title: "The fight plan" },
  { id: "anight", title: "Fight night" },
];
export const OWNER_STEPS: { id: GuideStepX; title: string }[] = [
  { id: "card", title: "The main event" },
  { id: "tickets", title: "Ticket prices" },
  { id: "first", title: "The first card" },
  { id: "books", title: "The books" },
];

/** The controls a step points at. Each page marks its own. */
type FighterMark = "offer" | "training" | "team" | "report" | "plan" | "media" | "scale" | "fight" | "corner" | "why" | "purse";
export type GuideMark = FighterMark | "scout" | "card" | "tickets" | "books";
const STEP_OF: Record<FighterMark, GuideStep> = {
  offer: "offer",
  training: "training",
  team: "team",
  report: "opponent",
  plan: "opponent",
  media: "week",
  scale: "week",
  fight: "night",
  corner: "night",
  why: "after",
  purse: "after",
};

/** What career.guide keeps: the fighter, the fight it follows, and what's done. */
export interface Guide {
  f: string;
  bout?: string;
  did: (GuideStep | GuideStepX | "report" | "why")[];
  over?: "done" | "skipped";
  /** An agency's first weeks or a promotion's first card; none for a fighter's first camp. */
  kind?: "agency" | "owner";
  /** The day it started (an agency's or an owner's). */
  since?: number;
}

export interface GuideNow {
  step: GuideStep | GuideStepX;
  /** 1 to 7 (1 to 4 for an agency's or an owner's). */
  n: number;
  /** How many steps in all. */
  of: number;
  title: string;
  /** What the coach says of it. */
  say: string;
  /** The page it's done on and the control to find there; neither while days have to pass first. */
  to?: string;
  mark?: GuideMark;
  /** The message it's answered in. */
  msg?: string;
}

/** The shortest camp a first offer comes with, and the longest wait for it, in days. */
const FIRST = { from: 28, to: 84 };

/** Switch the guide on for a new fighter career: the first offer is there on the first day. An agency's starts on its first day. */
export function startGuide(w: World): void {
  if (w.career.mode === "manager" && w.career.agency) {
    w.career.guide = { kind: "agency", f: "", did: [], since: w.day };
    return;
  }
  const f = w.fighters[w.career.fighters[0]];
  if (w.career.mode !== "fighter" || !f) return;
  w.career.guide = { f: f.id, did: [] };
  if (openOffer(w, f)) return;
  const cards = Object.values(w.events)
    .filter((e) => e.promo === f.promo && e.status !== "done" && e.day - w.day >= FIRST.from && e.day - w.day <= FIRST.to)
    .sort((a, b) => a.day - b.day);
  // From a draw of its own: the world is the same for a seed with the guide or without.
  for (const ev of cards) if (wantsOffer(w, f, ev) && offerFight(w, new Rng(w.seed ^ 0x6a1d3), ev, f)) return;
}

const openOffer = (w: World, f: Fighter) => w.career.fightOffers.find((o) => o.fighter === f.id && o.status === "open");

/** The guide under way, with its fighter. */
function running(w: World): { g: Guide; f: Fighter } | null {
  const g = w.career.guide;
  if (!g || g.over || g.kind || w.career.mode !== "fighter") return null;
  const f = w.fighters[g.f];
  return f && w.career.fighters.includes(f.id) ? { g, f } : null;
}

/** A fight signed while the guide is on: the one it follows. An agency's follows its client's first. */
export function guideSigned(w: World, f: Fighter, b: Bout): void {
  const g = w.career.guide;
  if (g?.kind === "agency" && !g.over && !g.bout && w.career.fighters.includes(f.id)) {
    g.f = f.id;
    g.bout = b.id;
    guideDid(w, "aoffer");
    return;
  }
  const on = running(w);
  if (!on || on.f.id !== f.id) return;
  on.g.bout = b.id;
  guideDid(w, "offer");
}

/** A step, or a part of one, is done: it doesn't come back. */
export function guideDid(w: World, what: GuideStep | GuideStepX | "report" | "why"): void {
  const g = w.career.guide;
  if (g && !g.over && !g.did.includes(what)) g.did.push(what);
}

export function endGuide(w: World, how: "done" | "skipped"): void {
  const g = w.career.guide;
  if (g && !g.over) g.over = how;
}

/** The step under way and what the coach says of it; nothing once the guide is over, or without it. */
export function guideNow(w: World): GuideNow | null {
  const x = w.career.guide;
  if (x?.kind && !x.over) return x.kind === "agency" ? agencyNow(w, x) : ownerNow(w, x);
  const on = running(w);
  if (!on) return null;
  const { g, f } = on;
  const step = (id: GuideStep, say: string, where?: { to: string; mark: GuideMark; msg?: string }): GuideNow => {
    const n = GUIDE_STEPS.findIndex((s) => s.id === id);
    return { step: id, n: n + 1, of: GUIDE_STEPS.length, title: GUIDE_STEPS[n].title, say, ...where };
  };
  const letter = (m: Message, mark: GuideMark) => ({ to: `/inbox/${m.id}`, mark, msg: m.id });
  // Somebody else in your place (hurt in camp, and the card went on without you) is no fight of yours: the next one is.
  const made = g.bout ? w.bouts[g.bout] : undefined;
  const b = made && (made.a === f.id || made.b === f.id) ? made : undefined;

  // The night itself, then what came of it.
  if (b?.status === "done") {
    const purse = purseOf(w, f, b);
    if (!g.did.includes("why") && b.day === w.day && w.career.whys?.[b.id]?.length) return step("after", guideSays(w, "why"), { to: "/fightnight", mark: "why" });
    if (purse) return step("after", guideSays(w, "purse"), letter(purse, "purse"));
    return null;
  }
  if (b && b.status === "booked" && !b.pending) {
    if (b.day <= w.day) return step("night", guideSays(w, "fight"), { to: "/fightnight", mark: "fight" });
    // Fight week's own decisions come before a camp step left undone.
    const wait = w.inbox.find((m) => m.needs && !m.done && !m.past && m.ref === b.id && m.fighter === f.id && markOf(w, m));
    if (wait) return step("week", guideSays(w, markOf(w, wait)!), letter(wait, markOf(w, wait)!));
    if (b.day - w.day > 3) {
      if (!g.did.includes("training")) return step("training", guideSays(w, "training"), { to: "/training", mark: "training" });
      if (!g.did.includes("team")) return step("team", guideSays(w, "team"), { to: "/fight?tab=camp", mark: "team" });
      if (!g.did.includes("opponent")) {
        const read = g.did.includes("report");
        return step("opponent", guideSays(w, read ? "plan" : "report"), read ? { to: "/fight?tab=plan", mark: "plan" } : { to: "/fight?tab=opponent", mark: "report" });
      }
      return step("week", `The camp runs itself from here, a week at a time. Continue until fight week: media day is on ${fmtDate(b.day - 3, { dow: true, year: false })}.`);
    }
    return step("week", "Fight week. Continue takes you to the next thing on the list: the media, the scale, then the fight.");
  }

  // No fight yet, or the one signed fell through.
  const o = openOffer(w, f);
  const m = o && w.inbox.find((x) => x.ref === o.id && x.needs && !x.done);
  if (!g.did.includes("offer")) {
    if (m) return step("offer", guideSays(w, "offer"), letter(m, "offer"));
    return step("offer", "The matchmaker is looking for your first fight. Continue moves the days on, and an offer stops them.");
  }
  // The steps done stay done: the next fight carries on from the first one left.
  const left = (["training", "team", "opponent"] as const).find((s) => !g.did.includes(s)) ?? "week";
  return step(left, m ? "That fight fell through, and the next offer is in. Answer it, and we carry on from where we were." : "That fight fell through. It happens to everyone: Continue, and the next offer comes.");
}

/** The control a message is marked with, if the guide is at its step: the offer, the media, the scale, the purse. */
export function markOf(w: World, m: Message): GuideMark | null {
  const x = w.career.guide;
  if (x?.kind === "agency" && !x.over) {
    const now = guideNow(w);
    return now?.mark === "offer" && now.msg === m.id ? "offer" : null;
  }
  const on = running(w);
  if (!on || m.past) return null;
  const { g, f } = on;
  if (m.fighter !== f.id) return null;
  if (m.kind === "offer") return !g.did.includes("offer") && m.needs && !m.done ? "offer" : null;
  if (!g.bout || m.ref !== g.bout) return null;
  if (m.kind === "media" && m.data?.kind === "mediaday") return "media";
  if (m.kind === "weighin") return "scale";
  const b = w.bouts[g.bout];
  if (b?.status === "done" && m.kind === "money" && purseOf(w, f, b)?.id === m.id) return "purse";
  return null;
}

/** Whether a page's mark belongs to the step under way. */
export function markOn(w: World, at: GuideMark): boolean {
  const now = guideNow(w);
  if (w.career.guide?.kind) return now?.mark === at;
  if (at === "scout" || at === "card" || at === "tickets" || at === "books") return false;
  if (!now?.mark || now.step !== STEP_OF[at]) return false;
  // Fight week's two messages and the night's two parts come one after the other; the rest of a step shows together.
  if (at === "corner") return !w.career.guide!.did.includes("night");
  if (at === "media" || at === "scale" || at === "why" || at === "purse") return now.mark === at;
  return true;
}

/** The accountant's message for the night's purse. */
function purseOf(w: World, f: Fighter, b: Bout): Message | undefined {
  return w.inbox.find((m) => m.kind === "money" && m.ref === b.id && m.fighter === f.id);
}

/** One line from the head coach on a control, with the facts as they stand. */
export function guideSays(w: World, at: GuideMark): string {
  if (w.career.guide?.kind) return xSays(w, at);
  const g = w.career.guide;
  const f = g ? w.fighters[g.f] : undefined;
  const b = g?.bout ? w.bouts[g.bout] : undefined;
  if (!g || !f) return "";
  switch (at) {
    case "offer": {
      const o = openOffer(w, f);
      const days = o ? o.day - w.day : 42;
      const weeks = Math.round(days / 7);
      const am = !!o && PROMOTIONS[o.promo].tier === "amateur";
      const what = am ? "An offer is who and when: amateurs fight for the record, not a purse." : "An offer is who, when and for how much.";
      // A late call isn't one to hurry into.
      if (days < 21) return `${what} This one is ${plural(days, "day")} away: ${o?.shortNotice && !am ? "better money, and no time for a camp" : "not much time for a camp"}. Take it if you like the fight. If not, turn it down: another offer comes.`;
      return `${what} ${plural(weeks, "week")} is ${weeks >= 8 ? "time for a full camp" : weeks >= 4 ? "enough for a camp" : "a short camp, but a camp"}: accept it and we start.`;
    }
    case "training":
      return "I build the week around what you want to work on. Pick a focus and how hard we go, or leave it balanced and normal.";
    case "team": {
      const limit = b ? boutLimit(b) : f.walk;
      const cut = ((f.walk - limit) / f.walk) * 100;
      const lead = `You walk at ${f.walk} lb and the limit is ${limit}: ${cut.toFixed(0)}% to lose.`;
      if (f.walk <= limit) return `You're already inside the ${limit} lb limit: there's no weight to cut for this one.`;
      const camp = w.career.fc[f.id]?.camp;
      const team = camp ? nutritionOf(w, f) > camp.nutrition : false;
      if (team) return `${lead} The nutritionist on your team has it in hand.`;
      const price = camp && b ? helpPrice(w, f, b) : 0;
      if (camp?.paid || !price) return `${lead} A nutritionist makes a cut safer.`;
      return `${lead} A nutritionist for this camp (${money(price)}) makes that safer${cut > 12 ? ", and this is a hard one" : cut > 9 ? "" : ", though a cut this size can be done alone"}.`;
    }
    case "report":
      return "What the scout expects, and how sure each line is. Read it first: a wrong line sounds as sure as a right one.";
    case "plan":
      return "My read of the fight, and the plan that goes with it. Take it as it is, or change anything you like below.";
    case "media":
      return "Media day. Answer the questions one by one or set the tone: trash talk sells the fight, and it fires them up too.";
    case "scale": {
      const m = b && w.inbox.find((x) => x.kind === "weighin" && x.ref === b.id && x.needs && !x.done);
      if (m?.data?.step === "miss") return "Over the limit. The extra hour can still make it, at a price on the night.";
      if (m?.data?.step === "oppmiss") return "You made it and they didn't, so it's your call: the fight with their fine, more of it, or no fight.";
      return "The scale is behind us. One look for the cameras, then it's food, water and sleep.";
    }
    case "fight":
      return "Watch it live. Calls come up during the round, and between rounds you have a minute to change the plan.";
    case "corner":
      return "One minute. Put a note in the plan or change it yourself, say what the minute is for, then start the round.";
    case "why":
      return "What decided it, the biggest thing first. This is where the next camp starts.";
    case "purse": {
      const m = b && purseOf(w, f, b);
      if (b && PROMOTIONS[b.promo].tier === "amateur") return "Nobody pays an amateur: the licence, the medicals and the trip are what the record costs.";
      if (m?.facts?.some((x) => x.k === "In the bank" && x.tone === "bad")) return "The night cost more than it paid, as a small show's often does: the gross, then what the team and the costs took.";
      return "What the night paid: the gross, what the team and the costs take, and what reached the bank.";
    }
    default:
      return "";
  }
}

/** What a nutritionist for the camp costs, over doing it yourself. */
function helpPrice(w: World, f: Fighter, b: Bout): number {
  const camp = w.career.fc[f.id]?.camp;
  if (!camp) return 0;
  const tier = PROMOTIONS[b.promo].tier;
  const mul = campMul(w, f, camp.site);
  return campCost({ ...camp, nutrition: 1 }, tier, mul) - campCost({ ...camp, nutrition: 0 }, tier, mul);
}

/** The button on the coach's note, for a step that can be left as it stands: its words, and where it leads. */
export function guideOk(w: World, at: GuideMark): { label: string; to?: string } | null {
  if (w.career.guide?.kind) {
    switch (at) {
      case "scout":
        // An empty stable gets no offers: signing someone is the only way on.
        return w.career.fighters.length ? { label: "Leave the stable as it is" } : null;
      case "plan":
        return { label: "Good with this plan" };
      case "card":
        return { label: "Leave it to the matchmaker" };
      case "tickets":
        return { label: "Leave it as it is" };
      case "why":
      case "books":
        return { label: "Done" };
      default:
        return null;
    }
  }
  switch (at) {
    case "training":
    case "team":
      return { label: "Leave it as it is" };
    case "report":
      return { label: "On to the plan", to: "/fight?tab=plan" };
    case "plan":
      return { label: "Good with this plan" };
    case "why": {
      const g = w.career.guide;
      const b = g?.bout ? w.bouts[g.bout] : undefined;
      const m = g && b ? purseOf(w, w.fighters[g.f], b) : undefined;
      return m ? { label: "Now the purse", to: `/inbox/${m.id}` } : { label: "Done" };
    }
    case "purse":
      return { label: "Done" };
    default:
      return null;
  }
}

/** The note's button pressed, or the control it marks used: the step is done. */
export function guideDone(w: World, at: GuideMark): void {
  const g = w.career.guide;
  if (g?.kind) {
    const now = guideNow(w);
    if (!now || now.mark !== at) return;
    guideDid(w, now.step);
    // The last note read: the guide is over.
    if (at === "why" || at === "books") endGuide(w, "done");
    return;
  }
  if (at === "scout" || at === "card" || at === "tickets" || at === "books") return;
  if (at === "report") return guideDid(w, "report");
  if (at === "why") {
    guideDid(w, "why");
    if (!guideOk(w, "why")?.to) endGuide(w, "done");
    return;
  }
  if (at === "purse") return endGuide(w, "done");
  if (at === "plan") guideDid(w, "report");
  guideDid(w, STEP_OF[at]);
}

/** Who says it. */
export function guideCoach(w: World): string {
  const g = w.career.guide;
  if (g?.kind === "agency") return "Your assistant";
  if (g?.kind === "owner") return "Your matchmaker";
  const f = g ? w.fighters[g.f] : undefined;
  return f ? headCoachOf(w, f).name : "Your head coach";
}

/** What the guide's end says, by whose it was. */
export function guideEndText(w: World): string {
  const k = w.career.guide?.kind;
  if (k === "agency") return "That was a client's first fight with you, from the offer to the night. How to play has the rest.";
  if (k === "owner") return "That was your first card, from the main event to the books. How to play has the rest.";
  return "That was one fight, from the offer to the purse. How to play has the rest.";
}

// ---------- an agency's first weeks ----------

/** The client fight the agency's guide follows: the one signed under it, or the first booked since it began. */
export function guideBout(w: World): Bout | undefined {
  const g = w.career.guide;
  if (!g || g.kind !== "agency") return g?.bout ? w.bouts[g.bout] : undefined;
  if (g.bout && w.bouts[g.bout] && w.bouts[g.bout].status !== "cancelled") return w.bouts[g.bout];
  let best: Bout | undefined;
  for (const id of w.career.fighters) {
    const f = w.fighters[id];
    for (let k = (f?.bouts.length ?? 0) - 1; k >= 0; k--) {
      const b = w.bouts[f!.bouts[k]];
      if (!b || b.status === "cancelled" || b.day < (g.since ?? 0)) continue;
      if (!best || b.day < best.day) best = b;
    }
  }
  return best;
}

function xStep(list: { id: GuideStepX; title: string }[], id: GuideStepX, say: string, where?: { to: string; mark: GuideMark; msg?: string }): GuideNow {
  const n = list.findIndex((s) => s.id === id);
  return { step: id, n: n + 1, of: list.length, title: list[n].title, say, ...where };
}

function agencyNow(w: World, g: Guide): GuideNow | null {
  if (w.career.mode !== "manager" || !w.career.agency) return null;
  const step = (id: GuideStepX, say: string, where?: { to: string; mark: GuideMark; msg?: string }) => xStep(AGENCY_STEPS, id, say, where);
  // No clients, no offers: back to signing one, however far the guide got.
  if (!g.did.includes("sign") || !w.career.fighters.length) return step("sign", xSays(w, "scout"), { to: "/scouting", mark: "scout" });
  const b = guideBout(w);
  if (!b) {
    const m = w.inbox.find((x) => x.kind === "offer" && x.needs && !x.done && !x.past && !!x.fighter && w.career.fighters.includes(x.fighter));
    if (m) return step("aoffer", xSays(w, "offer"), { to: `/inbox/${m.id}`, mark: "offer", msg: m.id });
    return step("aoffer", "Offers for your clients come in Messages. Continue moves the days on, and an offer stops them.");
  }
  const mine = w.career.fighters.includes(b.a) ? b.a : b.b;
  if (b.status === "booked") {
    if (b.day <= w.day) return step("anight", xSays(w, "fight"), { to: "/fightnight", mark: "fight" });
    if (!g.did.includes("aplan")) return step("aplan", xSays(w, "plan"), { to: `/fight/${mine}?tab=plan`, mark: "plan" });
    return step("anight", `The camp runs itself from here. Continue until fight night: ${fmtDate(b.day, { dow: true, year: false })}.`);
  }
  // The night just fought: what decided it, once.
  if (b.status === "done" && b.day >= w.day - 1 && !g.did.includes("anight")) return step("anight", xSays(w, "why"), { to: "/fightnight", mark: "why" });
  return null;
}

// ---------- a promotion's first card ----------

/** Start the owner's guide when a promotion is bought, unless a guide is under way or the player has skipped one before. */
export function startOwnerGuide(w: World): void {
  const g = w.career.guide;
  if (!w.career.promoter || (g && !g.over) || g?.over === "skipped") return;
  w.career.guide = { kind: "owner", f: "", did: [], since: w.day };
}

/** The owned promotion's next card that hasn't been run. */
function ownerCard(w: World) {
  const pr = w.career.promoter;
  if (!pr) return undefined;
  return Object.values(w.events)
    .filter((e) => e.promo === pr.id && e.status !== "done" && e.day >= w.day)
    .sort((a, b) => a.day - b.day)[0];
}

function ownerNow(w: World, g: Guide): GuideNow | null {
  const pr = w.career.promoter;
  if (!pr) return null;
  const step = (id: GuideStepX, say: string, where?: { to: string; mark: GuideMark }) => xStep(OWNER_STEPS, id, say, where);
  const ran = Object.values(w.events).some((e) => e.promo === pr.id && e.status === "done" && e.day >= (g.since ?? 0));
  if (!ran) {
    if (!g.did.includes("card") && ownerCard(w)) return step("card", xSays(w, "card"), { to: "/promoter", mark: "card" });
    if (!g.did.includes("tickets")) return step("tickets", xSays(w, "tickets"), { to: "/promoter", mark: "tickets" });
    const ev = ownerCard(w);
    return step("first", ev ? `The card runs itself: Continue until ${ev.name} on ${fmtDate(ev.day, { dow: true, year: false })}, and the books come after.` : "Continue: the next card is on the calendar, and the books come after it.");
  }
  if (!g.did.includes("books")) return step("books", xSays(w, "books"), { to: "/promoter", mark: "books" });
  return null;
}

/** The lines of an agency's and an owner's guide. */
function xSays(w: World, at: GuideMark): string {
  const a = w.career.agency;
  const pr = w.career.promoter;
  switch (at) {
    case "scout": {
      const lead = `An agency is its clients. These are the ones worth a call, with the chance they sign at your ${a?.cut ?? 20}% before you've said a word.`;
      if (w.career.fighters.length) return `${lead} Sit down with one, or leave the stable as it is for now.`;
      // Offers come for clients: with none, there is nothing to wait for.
      return w.career.pitches.length ? `${lead} No clients yet, and offers only come for clients: sit down with someone else.` : `${lead} Sit down with one: offers only come for clients.`;
    }
    case "offer":
      return `A fight offer for a client: who, when and for how much. ${cutsText(w)} of the purse is yours. Accept it, ask for more, or turn it down and wait for the next.`;
    case "plan":
      return "The coach's read of the fight and the plan that goes with it. Your client fights it: take it as it is, or change anything below.";
    case "fight":
      return "Your client's fight is on. Watch it live: calls come up during the rounds, and the corner has a minute between them.";
    case "why":
      return "What decided it, the biggest thing first. The purse, and your cut of it, is in Messages.";
    case "card": {
      const ev = ownerCard(w);
      return ev
        ? `${ev.name} (${fmtDate(ev.day, { year: false })}) needs a main event: two of your free fighters at one weight. The popular ones sell tickets, and a champion makes it a title fight.`
        : "The next card needs a main event: two of your free fighters at one weight.";
    }
    case "tickets":
      return `A ticket costs ${pr ? money(ticketMoney(pr.id, pr.price)) : "$45"}. Dearer tickets thin the crowd and cheaper ones fill it: each price shows what it would bring in.`;
    case "books":
      return pr
        ? `The first card's books: the gate and the TV money in, the purses and the venue out. ${pr.profit >= 0 ? `${money(pr.profit)} made so far.` : `${money(-pr.profit)} down so far: small shows often start that way.`}`
        : "";
    default:
      return "";
  }
}
