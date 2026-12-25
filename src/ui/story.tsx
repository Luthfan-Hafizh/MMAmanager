// The fighter's own story at a glance: the brand, the named finish, the nemesis, the boxing
// record, the trips abroad and a reinvention under way.

import { fmtDate } from "../core/time";
import { money, plural } from "../core/util";
import type { Fighter, World } from "../model/types";
import { brandOf, merchMonthly } from "../career/brand";
import { followers, compact } from "../career/rivals";
import { FighterLink, Panel } from "./components";
import { challengeText } from "../career/modes";

export function StoryPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  if (!fc) return null;
  const b = brandOf(w, f);
  const rows: [string, React.ReactNode][] = [];
  const earned = w.career.ledger.filter((e) => e.fighter === f.id && (e.cat === "purse" || e.cat === "bonus") && e.amount > 0).reduce((a, e) => a + e.amount, 0);
  rows.push(["Brand", <>{b}/100 · {compact(followers(f.pop))} followers{merchMonthly(b) ? ` · merchandise ${money(merchMonthly(b))}/month` : ""}</>]);
  if (earned > 0) rows.push(["Earned fighting", <>{money(earned)}</>]);
  if (fc.signature) rows.push(["Signature", <>The "{fc.signature.name}" · {plural(fc.signature.n, "finish", "finishes")}</>]);
  if (fc.nemesis) rows.push(["Nemesis", <><FighterLink w={w} id={fc.nemesis.id} />{fc.nemesis.beaten ? ` · beaten ${fmtDate(fc.nemesis.beaten, { year: true })}` : ""}</>]);
  if (fc.boxRec) rows.push(["Boxing", <>{fc.boxRec.w}-{fc.boxRec.l} in the ring</>]);
  if (fc.boxing) rows.push(["Boxing night", <>{fmtDate(fc.boxing.day)}</>]);
  if (fc.reinvent && fc.reinvent.until > w.day) rows.push(["Rebuilding", <>Toward {fc.reinvent.pillar} until {fmtDate(fc.reinvent.until)}</>]);
  if (fc.trip) rows.push(["Abroad", <>{fc.trip.place} until {fmtDate(fc.trip.until)}</>]);
  else if (fc.trips?.length) rows.push(["Trips", <>{fc.trips.map((t) => t.place.split(",")[0]).join(", ")}</>]);
  const ch = w.career.fighters[0] === f.id ? challengeText(w) : null;
  if (ch) rows.push(["Challenge", <>{ch}</>]);
  if (fc.brain) rows.push(["Scans", <span className="bad">{fc.brain === 3 ? "The doctor says stop" : fc.brain === 2 ? "Changes on the scans" : "First signs of wear"}</span>]);
  return (
    <Panel title="The name">
      <dl className="kv">
        {rows.map(([k, v]) => (
          <span key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></span>
        ))}
      </dl>
    </Panel>
  );
}
