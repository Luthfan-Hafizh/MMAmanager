// Turning a fight down: the reasons, each with how the matchmaker will take it as
// things stand, and the relationship it is spent from.

import { useEffect, useRef } from "react";
import { PROMOTIONS, The } from "../data/promotions";
import { wordsFor } from "../career/clientwords";
import type { FightOffer, World } from "../model/types";
import { askChoices, FAVOUR_DAYS, favourFrom, type SnAsk } from "../career/snasks";
import { fmtDate } from "../core/time";
import { declineChoices, rapport, rapportLabel, rapportTone, type DeclineReason } from "../career/promoter";

/** A list opened by a press comes into view: the button that opened it may stand far above or below. */
function useComesUp(on = true) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on || !ref.current) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    ref.current.scrollIntoView({ behavior: still ? "auto" : "smooth", block: ref.current.offsetHeight > window.innerHeight * 0.7 ? "start" : "center" });
    ref.current.querySelector<HTMLElement>(".decline-row")?.focus({ preventScroll: true });
  }, []);
  return ref;
}

export function DeclinePicker({ w, o, onPick, onCancel }: { w: World; o: FightOffer; onPick: (r: DeclineReason) => void; onCancel: () => void }) {
  const at = useComesUp();
  const choices = declineChoices(w, o);
  const r = rapport(w, o.fighter, o.promo);
  const tone = rapportTone(r);
  return (
    <div className="decline" role="group" aria-label="Why turn it down" ref={at}>
      <div className="decline-h">
        <b>Tell the matchmaker why</b>
        <span className="small">
          {PROMOTIONS[o.promo].short}: <span className={tone === "good" ? "good" : tone === "bad" ? "bad" : tone === "warn" ? "gold-t" : ""}>{rapportLabel(r).toLowerCase()} terms ({Math.round(r)})</span>
        </span>
      </div>
      <div className="decline-list">
        {choices.map((c) => (
          <button key={c.id} type="button" className={`decline-row ${c.tone}`} onClick={() => onPick(c.id)}>
            <span className="dr-say">
              <b>{c.label}</b>
              {c.best && <em>Best reason</em>}
            </span>
            <span className="dr-take">{c.take}</span>
            <span className="dr-cost">{c.raise ? "Asks for more" : c.cost ? `−${c.cost}` : "No cost"}</span>
          </button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button type="button" className="btn sm ghost" onClick={onCancel}>Keep the offer</button>
        <span className="tiny dim">Whoever you turn down is off the table for about four months: the next offer is someone else.</span>
      </div>
    </div>
  );
}

/** One thing to ask for before saying yes: on a short-notice call, or on an ordinary offer. Without `onCancel` it stands open beside the answer. */
export function AskPicker({ w, o, onPick, onCancel }: { w: World; o: FightOffer; onPick: (a: SnAsk) => void; onCancel?: () => void }) {
  const at = useComesUp(!!onCancel);
  const choices = askChoices(w, o);
  const ODDS = { likely: ["good", "Likely yes"], even: ["warn", "Could go either way"], long: ["bad", "Long shot"] } as const;
  return (
    <div className="decline" role="group" aria-label="Ask for something" ref={at}>
      <div className="decline-h">
        <b>{o.shortNotice ? wordsFor(w, w.fighters[o.fighter])("They need you: ask for one thing") : o.yes ? "Before you sign: anything to ask for?" : "Ask for one thing first"}</b>
        <span className="small">One ask per {o.shortNotice ? "call" : "offer"}. A no keeps the offer as it was.</span>
      </div>
      <div className="decline-list">
        {choices.map((c) => (
          <button key={c.id} type="button" className={`decline-row ${ODDS[c.odds][0]}`} onClick={() => onPick(c.id)}>
            <span className="dr-say"><b>{c.label}</b></span>
            <span className="dr-take">"{c.say}" {c.take}</span>
            <span className="dr-cost">{ODDS[c.odds][1]}</span>
          </button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        {onCancel && <button type="button" className="btn sm ghost" onClick={onCancel}>Don't ask</button>}
        <span className="tiny dim">{o.shortNotice ? "The closer the fight and the better your terms with the matchmaker, the likelier a yes." : "A belt, a place in the top five, a following and good terms with the matchmaker make a yes likelier."}</span>
      </div>
    </div>
  );
}

/** Where a fighter stands with a promotion's matchmaker, and what moved it lately. */
export function RapportLine({ w, fighter, promo }: { w: World; fighter: string; promo: FightOffer["promo"] }) {
  const r = rapport(w, fighter, promo);
  const tone = rapportTone(r);
  return (
    <>
      <span className={`rapport ${tone ?? ""}`} title="Your working relationship with the matchmaker: taking fights, saving cards, winning and making weight build it; weak excuses, missed weight and unanswered offers wear it down.">
        Matchmaker: {rapportLabel(r).toLowerCase()} terms
      </span>
      {/* On a line of its own: inside the matchmaker's words it ran out of a narrow column. */}
      <FavourChip w={w} fighter={fighter} promo={promo} line />
    </>
  );
}

/** The favour a promotion owes for a short-notice save (career/snasks.ts), while it lasts and isn't spent. */
export function FavourChip({ w, fighter, promo, block, line }: { w: World; fighter: string; promo: FightOffer["promo"]; block?: boolean; line?: boolean }) {
  const v = favourFrom(w, fighter, promo);
  if (!v || v.used) return null;
  const until = fmtDate(v.day + FAVOUR_DAYS, { year: false });
  const say = wordsFor(w, w.fighters[fighter]);
  return (
    <span className={`mini-tag good${line ? " favour-line" : ""}`} style={block ? { gridColumn: "1 / -1", justifySelf: "start" } : line ? undefined : { marginLeft: 6 }} title={say(`You saved ${w.events[v.ev]?.name ?? "a card"} on short notice. ${v.paid ? "The thank-you on the purse is paid; " : "The next offer comes with 10% more; "}one fight can be turned down at no cost until ${until}.`)}>
      {say(`${The(promo)} owes you one`)} <span className="favour-until">· to {until}</span>
    </span>
  );
}
