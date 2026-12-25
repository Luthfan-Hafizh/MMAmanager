// The answers to a message, as buttons. What the bank won't pay for is off, with the reason under
// the row (career/bank.ts). The inbox and fight week draw their decisions with it.

import type { Message, MessageAction, World } from "../model/types";
import { cantChoose } from "../career/bank";
import { readerWords } from "../career/clientwords";
import { choiceOdds, type TeamView } from "../career/eventstory";
import { Link } from "./router";

export function Choices({ w, m, onPick, small, keys }: { w: World; m: Message; onPick: (a: MessageAction) => void; small?: boolean; /** The number keys answer too. */ keys?: boolean }) {
  return (
    <>
      {(m.actions ?? []).map((a, i) => {
        const no = cantChoose(w, m, a);
        return (
          <button key={a.id} type="button" className={`btn${small ? " sm" : ""}${a.primary ? " primary" : a.danger ? " danger" : ""}`} disabled={!!no} title={no ?? (small ? a.hint : undefined)} onClick={() => onPick(a)}>
            {keys && i < 9 && m.actions!.length > 1 && <kbd className="key-hint">{i + 1}</kbd>}
            {a.label}{m.kind === "offer" && a.id === "decline" ? "…" : ""}
          </button>
        );
      })}
    </>
  );
}

/** A chance of something going wrong ("a 70% chance of a fine"): a risk, never told in the green of a good one. */
const RISK = /\d+% chance [^.;:]*?(?:gives way|\bcut\b|bruise|spreads|complaint|backlash|\bcrash|\bfine\b|shows up|arrest|backfires|drops\b|\bwalks?\b|sprain|banned)/i;

/** The odds on an answer: how likely the good thing is, or how big the risk. */
function OddsTag({ hint }: { hint: string }) {
  const { pct, band } = choiceOdds(hint);
  if (pct === undefined) return null;
  if (RISK.test(hint)) return <i className={`mini-tag${pct >= 35 ? " bad" : ""}`}>{pct}% risk</i>;
  return <i className={`mini-tag ${band === "likely" ? "good" : band === "even" ? "gold" : ""}`}>{pct}%, {band}</i>;
}

/**
 * The same answers with everything known about each on the answer itself: what it does, the odds, how
 * long it lasts, and what somebody on the team says about it.
 */
export function Replies({ w, m, onPick, view }: { w: World; m: Message; onPick: (a: MessageAction) => void; view?: TeamView | null }) {
  const mine = m.fighter ? w.fighters[m.fighter] : undefined;
  const voice = view && (w.career.mode === "manager" && view.who === "Your manager" ? "The office" : view.who);
  return (
    <div className="rps" role="group" aria-label="Your answer">
      {view && <p className="rps-h">{voice} has a word on each</p>}
      {(m.actions ?? []).map((a, i) => {
        const no = cantChoose(w, m, a);
        const od = choiceOdds(a.hint);
        const word = view?.lines[a.id];
        return (
          <button key={a.id} type="button" className={`rp${a.danger ? " danger" : ""}`} disabled={!!no} title={no ?? undefined} onClick={() => onPick(a)}>
            <kbd>{i + 1}</kbd>
            <span className="rp-t">
              <b>{a.label}</b>
              {a.hint && <small>{a.hint}</small>}
            </span>
            {(od.band || (od.lasts && view) || word) && (
              <span className="rp-v">
                {(od.band || (od.lasts && view)) && (
                  <span className="row tight">
                    {a.hint && <OddsTag hint={a.hint} />}
                    {od.lasts && view && <i className="mini-tag">Lasts {od.lasts}</i>}
                  </span>
                )}
                {word && <q>{readerWords(w, mine, word)}</q>}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Under the buttons: why some of them are off. */
export function TooDear({ w, m }: { w: World; m: Message }) {
  const off = (m.actions ?? []).map((a) => ({ a, no: cantChoose(w, m, a) })).filter((x) => x.no);
  if (!off.length) return null;
  return (
    <p className="too-dear">
      <b>{off.length === 1 ? `"${off[0].a.label}" is too dear for now.` : "Some of this is too dear for now."}</b> {off[off.length - 1].no} <Link to="/finances" className="textlink">Money</Link>
    </p>
  );
}
