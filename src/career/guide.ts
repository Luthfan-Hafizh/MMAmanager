// The guided first camp (roadmap item 31): a first career learns the game by playing its first
// fight. Seven steps, each done on its own page, with a line from the head coach beside the one
// control it's about (ui/guide.tsx). What the world shows for itself (a fight signed, fight week,
// the night, the result) is read from the world; only the rest is kept, in career.guide, so a
// finished step never comes back. "Skip the guide" ends it at any point.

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

/** The controls a step points at. Each page marks its own. */
export type GuideMark = "offer" | "training" | "team" | "report" | "plan" | "media" | "scale" | "fight" | "corner" | "why" | "purse";
const STEP_OF: Record<GuideMark, GuideStep> = {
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
  did: (GuideStep | "report" | "why")[];
  over?: "done" | "skipped";
}

export interface GuideNow {
  step: GuideStep;
  /** 1 to 7. */
  n: number;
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

/** Switch the guide on for a new fighter career: the first offer is there on the first day. */
export function startGuide(w: World): void {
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
  if (!g || g.over || w.career.mode !== "fighter") return null;
  const f = w.fighters[g.f];
  return f && w.career.fighters.includes(f.id) ? { g, f } : null;
}

/** A fight signed while the guide is on: the one it follows. */
export function guideSigned(w: World, f: Fighter, b: Bout): void {
  const on = running(w);
  if (!on || on.f.id !== f.id) return;
  on.g.bout = b.id;
  guideDid(w, "offer");
}

/** A step, or a part of one, is done: it doesn't come back. */
export function guideDid(w: World, what: GuideStep | "report" | "why"): void {
  const g = w.career.guide;
  if (g && !g.over && !g.did.includes(what)) g.did.push(what);
}

export function endGuide(w: World, how: "done" | "skipped"): void {
  const g = w.career.guide;
  if (g && !g.over) g.over = how;
}

/** The step under way and what the coach says of it; nothing once the guide is over, or without it. */
export function guideNow(w: World): GuideNow | null {
  const on = running(w);
  if (!on) return null;
  const { g, f } = on;
  const step = (id: GuideStep, say: string, where?: { to: string; mark: GuideMark; msg?: string }): GuideNow => {
    const n = GUIDE_STEPS.findIndex((s) => s.id === id);
    return { step: id, n: n + 1, title: GUIDE_STEPS[n].title, say, ...where };
  };
  const letter = (m: Message, mark: GuideMark) => ({ to: `/inbox/${m.id}`, mark, msg: m.id });
  const b = g.bout ? w.bouts[g.bout] : undefined;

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
      return `${what} ${weeks} weeks is ${weeks >= 8 ? "time for a full camp" : weeks >= 4 ? "enough for a camp" : "a short camp, but a camp"}: accept it and we start.`;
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
  const f = g ? w.fighters[g.f] : undefined;
  return f ? headCoachOf(w, f).name : "Your head coach";
}
