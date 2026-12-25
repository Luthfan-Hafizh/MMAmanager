// A belt's whole history on one line of years: every reign as long as it lasted, a tick in it for
// each defence, interim reigns on a line of their own. Point at a reign (or tap it) for its story.

import { useState, type ReactNode } from "react";
import { plural } from "../../core/util";
import { useWidth } from "../screen";

export interface BeltSpan {
  key: string;
  /** The surname, for the block; the whole name for the line under it. */
  short: string;
  name: ReactNode;
  plain: string;
  /** Years with a fraction: 2012.7. */
  from: number;
  to: number;
  now?: boolean;
  interim?: boolean;
  defences: number;
  /** "22 Sep 2012 to 4 Aug 2018". */
  dates: string;
  /** How it began and how it ended. */
  how: string;
}

/** About how wide a name is in the block's narrow type. */
const wide = (s: string) => s.length * 7.4 + 14;

export function BeltLine({ spans }: { spans: BeltSpan[] }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<string | null>(null);
  if (spans.length < 3) return null;
  const from = Math.min(...spans.map((s) => s.from));
  const to = Math.max(...spans.map((s) => s.to));
  const x = (y: number) => ((y - from) / Math.max(0.5, to - from)) * w;
  const years: number[] = [];
  const every = [1, 2, 3, 5, 10].find((n) => ((to - from) / n) * 46 <= Math.max(1, w)) ?? 10;
  for (let y = Math.ceil(from); y <= to; y++) if (y % every === 0 && x(y) < w - 26) years.push(y);
  const cur = spans.find((s) => s.key === at) ?? spans.find((s) => s.now && !s.interim) ?? spans[spans.length - 1];
  const lane = (list: BeltSpan[], cls: string) => (
    <div className={`tl-lane ${cls}`}>
      {list.map((s) => {
        const left = x(s.from);
        const width = Math.max(4, x(s.to) - left - 2);
        const room = Math.floor((width - 12) / 6);
        return (
          <button
            key={s.key}
            type="button"
            className={`${s.now ? "now" : ""}${s.key === cur.key ? " at" : ""}`}
            style={{ left, width }}
            aria-label={`${s.plain}, ${s.dates}, ${plural(s.defences, "defence")}`}
            aria-pressed={s.key === cur.key}
            onMouseEnter={() => setAt(s.key)}
            onFocus={() => setAt(s.key)}
            onClick={() => setAt(s.key)}
          >
            {width >= wide(s.short) && <b>{s.short}</b>}
            {!s.interim && s.defences > 0 && room > 0 && <i aria-hidden="true">{Array.from({ length: Math.min(room, s.defences) }, (_, k) => <u key={k} />)}</i>}
          </button>
        );
      })}
    </div>
  );
  const interim = spans.filter((s) => s.interim);
  return (
    <figure className="tl">
      <div className="tl-box" ref={box} onMouseLeave={() => setAt(null)}>
        {w > 0 && (
          <>
            {lane(spans.filter((s) => !s.interim), "full")}
            {interim.length > 0 && lane(interim, "int")}
            <div className="tl-years" aria-hidden="true">{years.map((y) => <span key={y} style={{ left: x(y) }}>{y}</span>)}</div>
          </>
        )}
      </div>
      <figcaption aria-live="polite">
        <strong>{cur.name}</strong>
        <span>{cur.interim ? "Interim, " : ""}{cur.dates}</span>
        <span>{cur.defences ? plural(cur.defences, "defence") : "No defences"}</span>
        <span>{cur.how}</span>
      </figcaption>
      <p className="tl-key"><i aria-hidden="true"><u /></i> A defence{interim.length > 0 && <><b aria-hidden="true" /> An interim belt</>}</p>
    </figure>
  );
}
