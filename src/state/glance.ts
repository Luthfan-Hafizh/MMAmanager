// A career in one sentence, for the title screen: who's next, what happened last. Worked out when
// the career is saved, so the list of careers tells it without opening one. The title screen
// loads this file: nothing here may pull in the engine.

import { fmtDate, weeksText } from "../core/time";
import { countWord } from "../core/util";
import type { Bout, Fighter, World } from "../model/types";
import { lastBout, offeredFight, recordText, resultFor, signedFight } from "../world/core";

const HOW: Record<string, string> = { KO: "by knockout", TKO: "by TKO", SUB: "by submission", DEC: "on the judges' cards", DQ: "by disqualification" };

const other = (w: World, b: Bout, f: Fighter) => w.fighters[b.a === f.id ? b.b : b.a]?.surname ?? "somebody new";
const away = (n: number) => (n <= 0 ? "tonight" : n === 1 ? "tomorrow" : `in ${weeksText(n)}`);

/** The last fight: "Beat Demirci by knockout, 9 days ago". */
function lastLine(w: World, f: Fighter): string {
  const b = lastBout(w, f);
  if (!b?.res) return "The first fight is still to come";
  const r = resultFor(b, f.id);
  const n = w.day - b.day;
  const when = n === 0 ? "today" : n === 1 ? "yesterday" : n < 14 ? `${n} days ago` : n < 300 ? `in ${fmtDate(b.day, { year: false }).replace(/^\d+ /, "")}` : `in ${fmtDate(b.day).replace(/^\d+ /, "")}`;
  return r === "W" ? `Beat ${other(w, b, f)} ${HOW[b.res.method] ?? ""}, ${when}`.replace(" ,", ",") : r === "L" ? `Lost to ${other(w, b, f)} ${HOW[b.res.method] ?? ""}, ${when}`.replace(" ,", ",") : r === "D" ? `A draw with ${other(w, b, f)}, ${when}` : `A fight with ${other(w, b, f)} that doesn't count, ${when}`;
}

function fighterLine(w: World, f: Fighter): string {
  if (f.retired !== undefined) return `Retired, at ${recordText(f)}.`;
  const b = signedFight(w, f);
  if (b) {
    const n = b.day - w.day;
    const city = w.events[b.ev]?.city;
    return n <= 1 ? `${other(w, b, f)} ${away(n)}${city ? `, in ${city}` : ""}.` : `${other(w, b, f)} is next, ${away(n)}: ${fmtDate(b.day, { year: false, dow: true })}${city ? ` in ${city}` : ""}.`;
  }
  const o = offeredFight(w, f);
  if (o) return `A fight is on the table: ${other(w, o, f)}, ${fmtDate(o.day, { year: false })}.`;
  if (f.injury && f.injury.until > w.day) return `Hurt, and out until ${fmtDate(f.injury.until, { year: false })}. ${lastLine(w, f)}.`;
  return `${lastLine(w, f)}. Nothing is booked.`;
}

/** Where a career stands, in a sentence. */
export function glanceOf(w: World): string {
  const own = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f);
  if (w.career.mode !== "manager") return own[0] ? fighterLine(w, own[0]) : "The fighting is done.";
  if (!own.length) return "Nobody on the books yet.";
  const next = own.map((f) => ({ f, b: signedFight(w, f) })).filter((x): x is { f: Fighter; b: Bout } => !!x.b).sort((a, b) => a.b.day - b.b.day);
  const n = `${countWord(own.length)} ${own.length === 1 ? "client" : "clients"}`;
  return next.length ? `${n}, ${countWord(next.length).toLowerCase()} with a fight booked. ${next[0].f.surname} is next, ${away(next[0].b.day - w.day)}.` : `${n}, and no fight booked for any of them.`;
}
