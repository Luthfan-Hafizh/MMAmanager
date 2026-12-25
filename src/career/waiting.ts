// What waits on the player (roadmap item 44): Home's first band and the inbox's "Needs you" read
// this. A fight night, the decisions with the day each runs out, a camp to set up, a report not
// read yet, what the team warns of, and a bank below zero: only what waits, each with the one
// thing to do about it. Reading it changes nothing in the world.

import type { Bout, Fighter, Message, MMAEvent, World } from "../model/types";
import { fmtDate, nextDow } from "../core/time";
import { money } from "../core/util";
import { fightNight } from "../sim/advance";
import { fullName, recordText } from "../world/core";
import { blocking, lastDay } from "./inbox";
import { CUT_WITH, SPARRING_NAMES } from "./camp";
import { campLine, campWarnings, type CampLine, type FixAct } from "./campline";
import { guideNow } from "./guide";
import { SITE_NAMES } from "./staff";
import { overdraft } from "./bank";

export type NeedKind = "guide" | "fight" | "decision" | "camp" | "report" | "team" | "money";

export interface Need {
  key: string;
  kind: NeedKind;
  /** The fighter it's about. */
  fighter?: string;
  from: string;
  title: string;
  /** The facts that decide it, in a line. */
  line?: string;
  /** The last day to answer, when it runs out. */
  by?: number;
  tone?: "bad" | "warn";
  /** The one button: a page to open, or a fix made on the spot (career/campline.ts). */
  label: string;
  to?: string;
  fix?: FixAct;
  /** The message behind a decision. */
  msg?: Message;
  /** An offer that holds nothing up: it can be left, and on its last day it answers itself. */
  open?: true;
}

/** The last day to answer, where it runs out: the fight's or the contract's offer, or an invitation. */
export function deadlineOf(w: World, m: Message): number | undefined {
  if (m.done) return undefined;
  const offers = m.kind === "offer" ? w.career.fightOffers : m.kind === "contract" ? w.career.contractOffers : [];
  return offers.find((o) => o.id === m.ref && o.status === "open")?.expires ?? lastDay(m);
}

/** "today", "tomorrow" or the date: how a deadline reads. */
export function deadlineText(w: World, by: number): string {
  return by <= w.day ? "today" : by === w.day + 1 ? "tomorrow" : `by ${fmtDate(by, { year: false })}`;
}

/** The decisions waiting, the ones that run out soonest first. */
export function decisions(w: World): Message[] {
  const at = new Map(w.inbox.map((m, i) => [m.id, i]));
  const by = new Map<string, number>();
  const list = blocking(w).filter((m) => !m.past);
  for (const m of list) by.set(m.id, deadlineOf(w, m) ?? Infinity);
  return list.sort((a, b) => (by.get(a.id)! < by.get(b.id)! ? -1 : by.get(a.id)! > by.get(b.id)! ? 1 : at.get(a.id)! - at.get(b.id)!));
}

/** What an offer comes to, in a line: who, where and when, and the money. */
function offerLine(w: World, m: Message): string | undefined {
  if (m.kind === "offer") {
    const o = w.career.fightOffers.find((x) => x.id === m.ref);
    const opp = o ? w.fighters[o.opp] : undefined;
    const ev = o ? w.events[o.ev] : undefined;
    if (!o || !opp) return undefined;
    const purse = o.show ? `${money(o.show)}${o.win ? ` + ${money(o.win)} to win` : " flat"}` : "no purse";
    return [`${fullName(opp)} (${recordText(opp)})`, ev ? `${ev.name}, ${fmtDate(o.day, { year: false })}` : fmtDate(o.day, { year: false }), purse].join(" · ");
  }
  if (m.kind === "contract") {
    const o = w.career.contractOffers.find((x) => x.id === m.ref);
    return o ? `${o.fights} ${o.fights === 1 ? "fight" : "fights"} · ${money(o.show)}${o.win ? ` + ${money(o.win)} to win` : " flat"}` : undefined;
  }
  return undefined;
}

/** A fighter's booked fight with its camp, if there is one under way. */
export function campOf(w: World, f: Fighter | undefined): { b: Bout; line: CampLine } | null {
  const b = f?.booked ? w.bouts[f.booked] : undefined;
  if (!f || !b || b.status !== "booked" || b.pending || f.status !== "active") return null;
  const line = campLine(w, f, b);
  return line ? { b, line } : null;
}

/** The scout's report message still unread, for the camp under way. */
export function unreadReport(w: World, f: Fighter, b: Bout): Message | undefined {
  return w.inbox.find((m) => m.fighter === f.id && !m.read && !m.past && !!m.ref && m.ref.startsWith(`scout:${b.id}:`));
}

/**
 * The offers still open that hold nothing up: a month abroad, an exhibition, a scan. Left alone, they
 * answer themselves with a no on their last day (career/inbox.ts), so Today names them while they last.
 */
export function invitations(w: World): Need[] {
  const many = w.career.mode === "manager";
  return w.inbox
    .map((m) => ({ m, by: lastDay(m) }))
    .filter((x): x is { m: Message; by: number } => x.by !== undefined && x.by >= w.day && !!x.m.fighter && w.career.fighters.includes(x.m.fighter))
    .sort((a, b) => a.by - b.by)
    .map(({ m, by }) => {
      const f = w.fighters[m.fighter!];
      return {
        key: m.id,
        kind: "decision" as const,
        fighter: m.fighter,
        from: many && f && !m.subject.includes(f.surname) ? `${m.from} · ${f.surname}` : m.from,
        title: m.subject,
        by,
        label: "Look at it",
        to: `/inbox/${m.id}`,
        msg: m,
        open: true as const,
      };
    });
}

/** Everything that waits on the player, the most pressing first. */
export function needsYou(w: World): Need[] {
  const out: Need[] = [];
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f);
  const many = w.career.mode === "manager";
  const of = (f: Fighter) => (many ? `${f.surname}: ` : "");
  const fn = fightNight(w);
  if (fn) {
    const on = fn.bouts.map((id) => w.bouts[id]).filter((b) => b && (w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl) && (b.status === "booked" || b.awaiting));
    out.push({
      key: "fight",
      kind: "fight",
      from: "Fight night",
      title: fn.name,
      line: on.map((b) => `${w.fighters[b.a].surname} vs ${w.fighters[b.b].surname}`).join(" · "),
      label: "To the fight",
      to: "/fightnight",
    });
  }
  for (const m of decisions(w)) {
    const f = m.fighter ? w.fighters[m.fighter] : undefined;
    out.push({
      key: m.id,
      kind: "decision",
      fighter: m.fighter,
      from: many && f && !m.subject.includes(f.surname) ? `${m.from} · ${f.surname}` : m.from,
      title: m.subject,
      line: offerLine(w, m),
      by: deadlineOf(w, m),
      label: "Answer",
      to: `/inbox/${m.id}`,
      msg: m,
    });
  }
  // An agency is its clients: with none, signing one is what there is to do.
  // (The guide's first step says it already.)
  if (many && !mine.length && guideNow(w)?.step !== "sign") {
    out.push({
      key: "sign",
      kind: "team",
      from: "Your agency",
      title: "Sign your first fighter",
      line: "No clients yet. Pitch to fighters at every level: your reputation and your cut decide who says yes.",
      label: "Scouting",
      to: "/scouting",
    });
  }
  const warnings: Need[] = [];
  for (const f of mine) {
    const at = campOf(w, f);
    const camp = w.career.fc[f.id]?.camp;
    if (!at || !camp) continue;
    const { b, line } = at;
    const opp = w.fighters[b.a === f.id ? b.b : b.a];
    const page = w.career.fighters.length > 1 ? `/fight/${f.id}` : "/fight";
    // The camp's first decision: who helps, where, the cut. It's asked in the first week after the
    // signing, and again when the camp proper starts six weeks out, until the page has been opened.
    const out6 = b.day - w.day;
    if (!camp.looked && out6 > 7 && (w.day - camp.start < 7 || (out6 <= 42 && out6 > 28))) {
      const with_ = [SPARRING_NAMES[camp.sparring].toLowerCase(), CUT_WITH[camp.nutrition]];
      if (camp.site && camp.site !== "home") with_.push(SITE_NAMES[camp.site].toLowerCase());
      out.push({
        key: `camp-${b.id}`,
        kind: "camp",
        fighter: f.id,
        from: many ? `${f.surname}'s camp` : "The camp",
        title: `${of(f)}Set up the camp for ${opp?.surname ?? "the fight"}`,
        line: camp.paid ? `As it stands: ${with_.join(", ")}. Change any of it when you like.` : camp.cost > 0 ? `${money(camp.cost)} from the bank on ${fmtDate(nextDow(w.day + 1, 0), { dow: true, year: false })}: ${with_.join(", ")}.` : `As it stands: ${with_.join(", ")}.`,
        label: "Set it up",
        to: `${page}?tab=camp`,
      });
    }
    const rep = unreadReport(w, f, b);
    if (rep) {
      out.push({
        key: rep.id,
        kind: "report",
        fighter: f.id,
        from: rep.from,
        title: rep.subject,
        line: "What the tape shows, and how sure the scout is of it. Set the plan from it.",
        label: "Read it",
        to: `${page}?tab=opponent`,
        msg: rep,
      });
    }
    for (const x of campWarnings(w, f, b, line)) {
      // The first sentence is what's wrong, the rest what to do about it.
      const cut = x.text.search(/[.:] /);
      warnings.push({
        key: `${b.id}:${x.from}:${x.text.slice(0, 24)}`,
        kind: "team",
        fighter: f.id,
        from: x.from,
        title: `${of(f)}${cut > 0 ? x.text.slice(0, cut) : x.text.replace(/\.$/, "")}`,
        line: cut > 0 ? x.text.slice(cut + 2).replace(/^./, (c) => c.toUpperCase()) : undefined,
        tone: x.tone,
        label: x.fix?.label ?? "See the camp",
        to: x.fix ? undefined : `${page}?tab=camp`,
        fix: x.fix?.act,
      });
    }
  }
  out.push(...warnings.sort((a, b) => (a.tone === "bad" ? 0 : 1) - (b.tone === "bad" ? 0 : 1)));
  // The guided first camp leads, and stands in for the row it's about (career/guide.ts).
  const g = guideNow(w);
  if (g?.to) {
    const own = g.msg ? out.findIndex((n) => n.msg?.id === g.msg) : g.step === "night" || (g.step === "anight" && g.mark === "fight") ? out.findIndex((n) => n.kind === "fight") : -1;
    const was = own >= 0 ? out.splice(own, 1)[0] : undefined;
    const rest = out.filter((n) => n.kind !== "camp" && n.kind !== "report");
    out.length = 0;
    const kind = w.career.guide?.kind;
    out.push({ key: "guide", kind: "guide", fighter: w.career.guide!.f || was?.fighter, title: was?.title ?? g.title, line: was?.line ?? g.say, by: was?.by, msg: was?.msg, from: `${kind === "agency" ? "Guided first weeks" : kind === "owner" ? "Guided first card" : "Guided first camp"} · ${g.n} of ${g.of}`, label: "Show me", to: g.to }, ...rest);
  }
  if (w.career.money < 0 && !w.inbox.some((m) => m.ref === "bank" && m.needs && !m.done)) {
    const limit = overdraft(w);
    out.push({
      key: "money",
      kind: "money",
      from: "The bank",
      title: `The bank is at ${money(w.career.money)}`,
      line: `${limit ? `The overdraft ends at ${money(-limit)}. ` : "There's no overdraft now. "}A purse, a job or lower costs brings it back.`,
      tone: "bad",
      label: "Money",
      to: "/finances",
    });
  }
  return out;
}

/** Tonight's card, once the player's fights on it are in the books. */
export function doneTonight(w: World): MMAEvent | null {
  // A fighter who retired after tonight's farewell still has tonight's result to see.
  const retired = w.career.retiredAt === w.day && w.career.retiredFighter ? [w.career.retiredFighter] : [];
  for (const id of [...w.career.fighters, ...retired]) {
    const f = w.fighters[id];
    const last = f?.bouts[f.bouts.length - 1];
    const b = last ? w.bouts[last] : null;
    const ev = b ? w.events[b.ev] : null;
    if (b && ev && b.status === "done" && b.day === w.day && ev.status === "done") return ev;
  }
  return null;
}
