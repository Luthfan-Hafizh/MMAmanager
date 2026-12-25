// "Where you are now", on the guide's first page: up to three answers that fit the career today.

import { helpLine, named } from "./book";
import { nowLines } from "./now";
import { Link } from "../router";

/** Its first words, enough to know whether to read on: a sentence, and the next one when the first is short. */
const opening = (t: string): string => {
  let out = "";
  for (const x of t.split(/(?<=[.!?])\s+/)) {
    out = out ? `${out} ${x}` : x;
    if (out.length >= 48) break;
  }
  return out;
};

export function NowList({ path }: { path: (part: string, line?: string) => string }) {
  const list = nowLines();
  if (!list.length) return null;
  return (
    <section>
      <header className="hb-h"><h2>Where you are now</h2></header>
      <ul className="hb-now">
        {list.map((x) => {
          const l = helpLine(x.part, x.line)!;
          return (
            <li key={`${x.part}/${x.line}`}>
              <Link to={path(x.part, x.line)}>
                <small>{x.why}</small>
                <b>{l.h}</b>
                <span>{opening(named(l.t))}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
