// Everything said and done in public, the latest first: the words as words, the rest as news.

import { useState } from "react";
import { fmtDate } from "../../core/time";
import type { Fighter, World } from "../../model/types";
import { Empty, Panel } from "../components";

const KIND: Record<string, string> = { callout: "Call-out", talk: "Fight talk", press: "Press", faceoff: "Face-off", life: "Life", reply: "The answer" };

/** What was said, apart from where it was said and how it went down. */
function split(text: string): { before: string; words: string; after: string } | null {
  const m = /^([^"]*)"([^"]+)"(.*)$/s.exec(text);
  return m ? { before: m[1].replace(/:\s*$/, "").trim(), words: m[2], after: m[3].trim() } : null;
}

export function SaidPanel({ w, f }: { w: World; f: Fighter }) {
  const [all, setAll] = useState(false);
  const list = w.career.fc[f.id]?.moments ?? [];
  const cut = all ? list : list.slice(0, 7);
  return (
    <Panel title="In the press" hint="What was said and done in public">
      {!list.length && <Empty title="Nothing yet">Call-outs, press conferences, face-offs and the rest show up here.</Empty>}
      <ol className="md-list">
        {cut.map((m, i) => {
          const q = split(m.text);
          return (
            <li key={i}>
              <span>{q?.before || (KIND[m.kind] ?? m.kind)}<time>{fmtDate(m.day, { year: m.day < w.day - 330 })}</time></span>
              {q ? <p className="q">{q.words}</p> : <p>{m.text}</p>}
              {q?.after && <p className="md-after">{q.after}</p>}
            </li>
          );
        })}
      </ol>
      {list.length > 7 && <button className="textlink md-more" onClick={() => setAll(!all)}>{all ? "Fewer" : `${list.length - 7} more`}</button>}
    </Panel>
  );
}
