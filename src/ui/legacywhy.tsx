// Where a legacy comes from: the reasons behind the points (world/legacy.ts legacyParts), as a
// short line on the all-time list and as a list with bars on the number one's card and the
// fighter's page.

import type { Fighter, World } from "../model/types";
import { legacyParts, type LegacyPart } from "../world/legacy";

/** The biggest reasons in one line: "Belts won 60 · Title defences 84 · Pound for pound 95". */
export function WhyLine({ w, f, n = 3 }: { w: World; f: Fighter; n?: number }) {
  const parts = legacyParts(w, f).slice(0, n);
  if (!parts.length) return null;
  return (
    <div className="tiny dim why-line">
      {parts.map((p, i) => (
        <span key={p.why} title={p.hint}>
          {i ? " · " : ""}
          {p.label} <b>{p.pts}</b>
        </span>
      ))}
    </div>
  );
}

/** Every reason, largest first, with its share of the total as a bar; past `max`, the rest in one row. */
export function WhyList({ w, f, max = 8 }: { w: World; f: Fighter; max?: number }) {
  const all = legacyParts(w, f);
  if (!all.length) return null;
  const total = all.reduce((s, p) => s + p.pts, 0);
  const shown: LegacyPart[] = all.length > max ? all.slice(0, max - 1) : all;
  const rest = all.slice(shown.length);
  if (rest.length) shown.push({ why: "earlier", label: `${rest.length} more`, hint: rest.map((p) => `${p.label} ${p.pts}`).join(", "), pts: rest.reduce((s, p) => s + p.pts, 0) });
  return (
    <ul className="why-list">
      {shown.map((p) => (
        <li key={p.label} title={p.hint}>
          <span>{p.label}</span>
          <b className="num">{p.pts}</b>
          <div className="heat">
            <i style={{ width: `${Math.max(2, (p.pts / total) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
