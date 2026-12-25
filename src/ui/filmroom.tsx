// The film room under a finished bout: how your plan did, and the tape to study either fighter. And
// the words about "him" turned round for a woman, for everything written about an opponent.

import { useState } from "react";
import { forOpponent } from "../engine/plan";
import { fitWord, TELLS } from "../engine/planfit";
import type { Bout, Fighter, World } from "../model/types";
import { peekIntel, tapesLeft, watchTape } from "../career/intel";
import { changed } from "../state/store";
import { readerWords } from "../career/clientwords";
import { WhyCard } from "./why";

/** Tell and factor texts are written about "him": turn them round for a woman. */
export function forSex(t: string, f: Fighter): string {
  return forOpponent(t, f.sex);
}

/** The same for a line that speaks to the player's fighter: in an agency career it names the client. */
export function aboutThem(w: World, me: Fighter | undefined, opp: Fighter, t: string): string {
  return readerWords(w, me, forSex(t, opp));
}

/** Under a finished bout: your plan's grade, if it was yours, and the tape to study either fighter. */
export function BoutStudy({ w, b }: { w: World; b: Bout }) {
  const [msg, setMsg] = useState<string | null>(null);
  const g = w.career.grades?.[b.id];
  const others = [b.a, b.b].map((id) => w.fighters[id]).filter((x): x is Fighter => !!x && !w.career.fighters.includes(x.id));
  const watched = others.every((x) => peekIntel(w, x.id)?.tapes.includes(b.id));
  const left = tapesLeft(w);
  const mine = w.career.fighters.find((id) => id === b.a || id === b.b);
  const me = mine ? w.fighters[mine] : undefined;
  const opp = mine ? w.fighters[mine === b.a ? b.b : b.a] : undefined;
  const why = !!w.career.whys?.[b.id]?.length;
  if (!g && !others.length && !why) return null;
  return (
    <div className="bout-study">
      {g && (
        <div className="grade-card">
          <div className={`grade g-${g.grade}`}>{g.grade}</div>
          <div>
            <div className="k">The game plan · {forOpponent(fitWord(g.fit), opp?.sex).toLowerCase()}{g.sheet ? ` · the report ${g.sheet.right} of ${g.sheet.of} right` : ""}</div>
            {g.worked.slice(0, 2).map((t) => <div key={t} className="small good">✔ {opp ? aboutThem(w, me, opp, t) : t}</div>)}
            {g.hurt.slice(0, 2).map((t) => <div key={t} className="small warn">! {opp ? aboutThem(w, me, opp, t) : t}</div>)}
            {g.missed.length > 0 && opp && <div className="small dim">Missed: {aboutThem(w, me, opp, `he ${g.missed.map((t) => TELLS[t].text).join("; he ")}`)}.</div>}
          </div>
        </div>
      )}
      <WhyCard w={w} b={b} />
      {others.length > 0 && (
        <div className="row">
          <button className="btn sm" disabled={watched || left <= 0} onClick={(e) => { e.stopPropagation(); const r = watchTape(w, b); if (!r.ok) setMsg(r.why ?? "Not now."); else { setMsg(r.found.length ? `Found: ${r.found.map((x) => `${w.fighters[x.id]?.surname} ${forSex(TELLS[x.tell].text, w.fighters[x.id])}`).join("; ")}.` : "Nothing new on this one."); changed(); } }}>{watched ? "Studied" : "Study this fight"}</button>
          <span className="tiny dim">{msg ?? `The film room: habits of ${others.map((x) => x.surname).join(" and ")} show on tape. ${left} ${left === 1 ? "tape" : "tapes"} left this week.`}</span>
        </div>
      )}
    </div>
  );
}
