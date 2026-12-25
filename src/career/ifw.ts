// International Fight Week: every July the UFC's fan week in Las Vegas puts the sport's
// matchmakers, managers and media in one place. An agency that goes ($3,500 for the
// trip) gets three meetings: pitches that week skip the usual wait between calls and
// land more often, and the trip itself warms the big promotions to the agency. In a
// fighter's career the manager goes, if there is one.

import { dayOf, fmtDate, nextDow, ymd } from "../core/time";
import { money } from "../core/util";
import type { Message, World } from "../model/types";
import { touch } from "../world/core";
import { notify } from "./inbox";
import { ledger } from "./money";
import { adjustTies } from "./promoter";

export const IFW_COST = 3500;
export const IFW_MEETINGS = 3;

/** The week: Monday to Sunday around the second Saturday of July. */
export function ifwDates(year: number): { from: number; to: number } {
  const sat = nextDow(dayOf(year, 6, 8), 5);
  return { from: sat - 5, to: sat + 1 };
}

/** Monthly: in June, the invitation to this year's Fight Week. */
export function ifwMonthly(w: World): void {
  const y = ymd(w.day).y;
  const { from, to } = ifwDates(y);
  if (w.day > from - 20 || w.day < from - 50) return;
  if (w.career.ifw?.year === y) return;
  if (w.career.mode === "manager") {
    w.career.ifw = { year: y, from, to, meetings: IFW_MEETINGS };
    notify(w, {
      kind: "info",
      from: "International Fight Week",
      ref: `ifw:${y}`,
      subject: `International Fight Week, ${fmtDate(from, { year: false })} to ${fmtDate(to, { year: false })}`,
      body: `The UFC's week in Las Vegas: every matchmaker, manager and reporter in the sport in one place. Go, and the agency gets ${IFW_MEETINGS} meetings: pitches that week skip the usual wait between calls and land more often.`,
      needs: true,
      actions: [
        { id: "ifw:go", label: `Go to Las Vegas (${money(IFW_COST)})`, primary: true, hint: `${IFW_MEETINGS} pitches with no waiting between calls, and a better chance with each.` },
        { id: "ifw:skip", label: "Not this year", hint: "Nothing changes." },
      ],
      facts: [
        { k: "When", v: `${fmtDate(from)} to ${fmtDate(to)}` },
        { k: "Meetings", v: `${IFW_MEETINGS} pitches, no waiting between calls`, tone: "good" },
        { k: "Cost", v: money(IFW_COST) },
      ],
    });
  } else {
    // A fighter's manager goes on their own dime.
    const managed = w.career.fighters.some((id) => !!w.career.fc[id]?.manager);
    w.career.ifw = { year: y, from, to, meetings: IFW_MEETINGS, going: managed };
    if (managed) notify(w, { kind: "info", from: "Your manager", subject: "Off to International Fight Week", body: `Your manager is in Las Vegas from ${fmtDate(from, { year: false })} to ${fmtDate(to, { year: false })}: pitches that week (on the Contracts page) skip the wait and land more often.` });
  }
  touch(w);
}

export function answerIfw(w: World, m: Message, action: string): string {
  const i = w.career.ifw;
  if (!i || i.going !== undefined) return "";
  if (action === "ifw:go") {
    i.going = true;
    ledger(w, { amount: -IFW_COST, what: "International Fight Week, Las Vegas", cat: "travel" });
    adjustTies(w, "ufc", 2);
    adjustTies(w, "pfl", 1);
    touch(w);
    return `Booked: Las Vegas, ${fmtDate(i.from, { year: false })} to ${fmtDate(i.to, { year: false })}. ${IFW_MEETINGS} meetings to use on the Contracts page that week.`;
  }
  i.going = false;
  void m;
  return "Not this year.";
}
