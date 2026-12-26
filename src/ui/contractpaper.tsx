// A contract on paper: the terms written out as clauses, the promotion's signature already on
// it, and a line for the fighter's. Signing draws the name in ink and stamps the paper.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The dialogs sit on the page itself, above the game's bars and outside any animated page. */
const onTop = (el: ReactNode) => createPortal(el, document.body);
import { fmtDate, fmtLong } from "../core/time";
import { money } from "../core/util";
import { PROMOTIONS, type PromoId, the } from "../data/promotions";
import { countryOf } from "../data/countries";
import { DIVISIONS } from "../data/divisions";
import type { Contract, ContractOffer, Fighter, World } from "../model/types";
import { fullName, nickName } from "../world/core";
import { Signature } from "./signature";

/** The terms a paper shows, from an offer or a signed contract alike. */
export interface PaperTerms {
  promo: PromoId;
  fights: number;
  show: number;
  win: number;
  escal: number;
  signBonus: number;
  champClause: boolean;
  start: number;
  end: number;
  rematch?: boolean;
  headline?: number;
  outClause?: boolean;
  matchRight?: boolean;
  trial?: boolean;
  friday?: boolean;
  /** Signed now, starting when the current deal is done. */
  later?: boolean;
}

export function termsOfOffer(w: World, o: ContractOffer): PaperTerms {
  const f = w.fighters[o.fighter];
  const later = !!(o.approach && f?.promo && f.promo !== o.promo && f.contract && f.contract.left > 0);
  const start = later && f?.contract ? Math.max(w.day, f.contract.end) : w.day;
  return { promo: o.promo, fights: o.fights, show: o.show, win: o.win, escal: o.escal, signBonus: o.signBonus, champClause: o.champClause, start, end: start + o.termDays, rematch: o.rematch, headline: o.headline, outClause: o.outClause, matchRight: o.matchRight, trial: o.trial, later };
}

export function termsOfContract(c: Contract): PaperTerms {
  return { promo: c.promo, fights: c.fights, show: c.show, win: c.win, escal: c.escal, signBonus: c.signBonus, champClause: c.champClause, start: c.start, end: c.end, rematch: c.rematch, headline: c.headline, outClause: c.outClause, matchRight: c.matchRight, trial: c.trial };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n === 1 ? "one" : n} ${n === 1 ? one : many}`;

/** The clauses, in order: what a promotion's paper would spell out. */
function clauses(w: World, f: Fighter, t: PaperTerms): { h: string; p: string }[] {
  const p = PROMOTIONS[t.promo];
  const big = p.tier === "major" || p.tier === "league";
  const out: { h: string; p: string }[] = [];
  out.push({
    h: "The bouts",
    p: `The Fighter agrees to compete in ${plural(t.fights, "professional bout")} for the Promotion${t.later ? ", beginning when the Fighter's current agreement is complete" : ""}, between ${fmtLong(t.start)} and ${fmtLong(t.end)}. Bouts are scheduled for three rounds of five minutes; main events and championship bouts for five. Opponents, dates and venues are set by the Promotion.`,
  });
  out.push({
    h: "The purse",
    p: t.win
      ? `For each bout the Fighter receives ${money(t.show, { exact: true })} to show and a further ${money(t.win, { exact: true })} for a win.${t.escal ? ` After every win both figures rise by ${money(t.escal, { exact: true })}.` : ""}`
      : `For each bout the Fighter receives a flat purse of ${money(t.show, { exact: true })}, win or lose.${t.escal ? ` After every win it rises by ${money(t.escal, { exact: true })}.` : ""}`,
  });
  if (t.signBonus) out.push({ h: "Signing bonus", p: `On signing, the Promotion pays the Fighter ${money(t.signBonus, { exact: true })}, not to be repaid.` });
  if (t.trial) out.push({ h: "One bout to prove it", p: "This agreement covers a single bout. Should the Fighter win it, the Promotion's full multi-bout agreement follows on its standard terms; a loss ends the relationship." });
  if (t.friday) out.push({ h: "ONE Friday Fights", p: "The Fighter's bouts under this agreement take place on ONE Friday Fights at Lumpinee Stadium, Bangkok. On the results there the Promotion may replace this agreement with a main-roster agreement of four bouts, worth no less than US$100,000 in show and win money together." });
  if (t.champClause) out.push({ h: "Champion's clause", p: "Should the Fighter hold a championship of the Promotion when this agreement would end, it extends automatically, one bout at a time, for as long as the title is held." });
  if (t.rematch) out.push({ h: "Immediate rematch", p: "Should the Fighter lose a championship of the Promotion, the Fighter's next bout is the rematch for that title." });
  if (t.headline) out.push({ h: "Headliner bonus", p: `The Promotion pays the Fighter ${money(t.headline)} for every card the Fighter headlines, on top of the purse.` });
  if (t.outClause) out.push({ h: "Out clause", p: "The Ultimate Fighting Championship may sign the Fighter at any time during this agreement, which then ends without penalty." });
  if (t.matchRight) out.push({ h: "Right to match", p: "When this agreement ends, the Promotion may match any other promotion's offer to the Fighter and keep the Fighter on those terms." });
  out.push({
    h: "Exclusivity",
    p: big || t.promo === "ufc"
      ? "The Fighter competes in mixed martial arts for no other promotion while this agreement runs."
      : "The Fighter may accept an offer from a major league; the Promotion will not stand in the way of that step.",
  });
  out.push({
    h: "Weight and medicals",
    p: `The Fighter shall make the contracted weight${f.div ? ` (${DIVISIONS[f.div].name.toLowerCase()}, ${DIVISIONS[f.div].limit} lb, one pound allowed in non-title bouts)` : ""} and pass the athletic commission's medicals. A missed weight forfeits a share of the purse to the opponent.`,
  });
  out.push({ h: "Conduct and media", p: "The Fighter attends the Promotion's press conferences, media days and weigh-ins, and wears only approved sponsors' marks in the venue." });
  return out;
}

/** The promotion's signatory: a title, never a real person's name. */
const signatory = (id: PromoId) => (PROMOTIONS[id].tier === "major" || PROMOTIONS[id].tier === "league" ? "Chief Executive Officer" : "Promoter and matchmaker");

export function ContractPaper({ w, f, t, state, onSign, note }: { w: World; f: Fighter; t: PaperTerms; state: "read" | "signing" | "signed" | "failed" | "on-file"; onSign?: () => void; note?: string }) {
  const p = PROMOTIONS[t.promo];
  const cs = clauses(w, f, t);
  const allIn = t.fights * (t.show + t.win) + t.signBonus + (t.escal * Math.max(0, t.fights - 1) * t.fights) / 2;
  const signedDay = state === "on-file" ? t.start : w.day;
  const agent = w.career.mode === "manager" ? w.career.agency?.name ?? w.career.name : null;
  const kind = t.trial ? "One-Bout Agreement" : p.tier === "major" || p.tier === "league" ? "Promotional and Ancillary Rights Agreement" : "Fighter Agreement";
  return (
    <article className={`paper paper-${state}`} aria-label={`${p.name}: ${kind}`}>
      <header className="paper-head">
        <div className="paper-mark">{p.short}</div>
        <div>
          <div className="paper-org">{p.name}</div>
          <div className="paper-kind">{kind}</div>
        </div>
        <div className="paper-no">No. {t.promo.toUpperCase()}-{String(Math.abs([...f.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, t.start)) % 100000).padStart(5, "0")}</div>
      </header>
      <p className="paper-intro">
        This agreement is made on <b>{fmtLong(signedDay)}</b> between <b>{p.name}</b> ("the Promotion") and <b>{nickName(f)}</b>, of {f.hometown ? `${f.hometown}, ` : ""}{countryOf(f.country).name} ("the Fighter"){agent ? <>, represented by <b>{agent}</b></> : null}.
      </p>
      <ol className="paper-clauses">
        {cs.map((c) => (
          <li key={c.h}><b>{c.h}.</b> {c.p}</li>
        ))}
      </ol>
      <div className="paper-sum">
        <div><span>Bouts</span><b>{t.fights}</b></div>
        <div><span>Per bout</span><b>{money(t.show)}{t.win ? ` + ${money(t.win)}` : ""}</b></div>
        <div><span>Runs to</span><b>{fmtDate(t.end, { year: true })}</b></div>
        <div><span>Worth, all won</span><b>{money(Math.round(allIn))}</b></div>
      </div>
      <footer className="paper-sigs">
        <div className="paper-sig">
          <div className="paper-ink pre"><Signature name={`for ${the(p.id)}`} seed={`promo:${t.promo}`} form="full" /></div>
          <div className="paper-line" />
          <span>For {p.name}</span>
          <small>{signatory(t.promo)}</small>
        </div>
        <div className="paper-sig mine">
          {state === "read" && onSign ? (
            <button className="paper-signhere" onClick={onSign}>
              <span className="paper-x">✕</span> Sign here
            </button>
          ) : (
            <div className={`paper-ink${state === "failed" ? " smudged" : ""}`}><Signature name={fullName(f)} seed={f.id} writing={state === "signing"} /></div>
          )}
          <div className="paper-line" />
          <span>{fullName(f)}</span>
          <small>The Fighter{agent ? `, by the agency` : ""}</small>
        </div>
      </footer>
      {note && <p className={`paper-note${state === "failed" ? " bad" : ""}`}>{note}</p>}
    </article>
  );
}

/**
 * The signing table: the paper in a dialog. "Sign here" draws the name, then `sign` runs (the
 * real signContract); if the deal went through the paper is stamped, if not the reason shows.
 */
export function SignDialog({ w, f, offer, sign, onClose }: { w: World; f: Fighter; offer: ContractOffer; sign: () => string; onClose: () => void }) {
  const [state, setState] = useState<"read" | "signing" | "signed" | "failed">("read");
  const [note, setNote] = useState<string | undefined>();
  const terms = useRef(termsOfOffer(w, offer)).current;
  const box = useRef<HTMLDivElement>(null);
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && state !== "signing") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [state]);
  // Signed from the button under a paper longer than the screen: the ink, and then the word on it, are at its foot.
  useEffect(() => {
    if (state !== "read") box.current?.parentElement?.scrollTo({ top: 99_999, behavior: reduce ? "auto" : "smooth" });
  }, [state]);
  const go = () => {
    setState("signing");
    window.setTimeout(() => {
      const text = sign();
      const ok = offer.status !== "open";
      setNote(text);
      setState(ok ? "signed" : "failed");
    }, reduce ? 0 : 1900);
  };
  return onTop(
    <div className="paper-overlay" role="dialog" aria-modal="true" aria-label="Sign the contract" onClick={(e) => e.target === e.currentTarget && state !== "signing" && onClose()}>
      <div className="paper-desk" ref={box} tabIndex={-1}>
        <ContractPaper w={w} f={f} t={terms} state={state} onSign={go} note={note} />
        <div className="paper-acts">
          {state === "read" && (
            <>
              <button className="btn primary" onClick={go}>Sign the contract</button>
              <button className="btn" onClick={onClose}>Not yet</button>
            </>
          )}
          {state === "signing" && <span className="small dim">Signing…</span>}
          {(state === "signed" || state === "failed") && <button className="btn primary" onClick={onClose}>{state === "signed" ? "Done" : "Back"}</button>}
        </div>
      </div>
    </div>
  );
}

/** A deal already signed, read from the contracts page. */
export function PaperDialog({ w, f, c, onClose }: { w: World; f: Fighter; c: Contract; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return onTop(
    <div className="paper-overlay" role="dialog" aria-modal="true" aria-label="The contract" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="paper-desk" tabIndex={-1}>
        <ContractPaper w={w} f={f} t={termsOfContract(c)} state="on-file" />
        <div className="paper-acts">
          <button className="btn primary" onClick={onClose}>Close</button>
          <button className="btn" onClick={() => window.print()}>Print</button>
        </div>
      </div>
    </div>
  );
}
