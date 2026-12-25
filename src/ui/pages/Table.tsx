// The negotiating table (/contracts/table/<offer>, career/table.ts): the matchmaker across from you, what
// has been said, and what you can say next; the paper as it stands on the right, with what has moved on
// it since you sat down. Signing opens the contract itself; leaving keeps the offer until its day.

import { useEffect, useMemo, useRef, useState } from "react";
import { adviseContract, adviserOf } from "../../career/advisor";
import { wordsFor } from "../../career/clientwords";
import { clauseLeverage, headlineStep, signContract, walksAsChampion, type Ask } from "../../career/offers";
import { rapport, rapportLabel } from "../../career/promoter";
import { perFight } from "../../career/standing";
import { askTerms, movesNow, patienceOf, play, readAsk, saidSoFar, type Step } from "../../career/table";
import { fmtDate } from "../../core/time";
import { capital, money, plural } from "../../core/util";
import { PROMOTIONS, the, The } from "../../data/promotions";
import type { ContractOffer, World } from "../../model/types";
import { initialsOf } from "../../story/people";
import { changed, useWorld } from "../../state/store";
import { fullName, withRng } from "../../world/core";
import { clausesOf, OfferNotes, OffersTable } from "../business/offers";
import { confirmBox, Empty, Panel } from "../components";
import { SignDialog } from "../contractpaper";
import { go, Link } from "../router";
import { forPage, MoodBar, Oct, SceneName, SceneStage, Transcript, type Choice } from "../scene";

/** One line of the paper: the number, and what it was when you sat down. */
function Line({ k, v, was, big }: { k: string; v: string; was?: string; big?: boolean }) {
  const moved = was !== undefined && was !== v;
  return (
    <div className={`tk-fact${big ? "" : " words"}${moved ? " good" : ""}`}>
      {big ? <><b>{v}</b><span>{k}{moved && <em>was {was}</em>}</span></> : <><span>{k}</span><b>{v}</b>{moved && <em>was {was}</em>}</>}
    </div>
  );
}

function PaperNow({ o }: { o: ContractOffer }) {
  const from = o.table?.from ?? { show: o.show, win: o.win, fights: o.fights };
  const extras = clausesOf(o);
  // Walked away from, or taken back: it's only what could have been.
  const off = o.status !== "open" && o.status !== "accepted";
  return (
    <div className={`tk-facts bd-paper${off ? " is-off" : ""}`}>
      <div className="label">{off ? "What was on the paper" : o.status === "accepted" ? "The deal, signed" : "On the paper now"}</div>
      <Line big k={o.win ? "To show" : "A fight, win or lose"} v={money(o.show)} was={money(from.show)} />
      {o.win > 0 && <Line big k="To win, on top" v={money(o.win)} was={money(from.win)} />}
      <Line big k={o.fights === 1 ? "Fight" : "Fights"} v={String(o.fights)} was={String(from.fights)} />
      <Line k="A fight, all in" v={`About ${money(perFight(o.show, o.win))}`} />
      {o.signBonus > 0 && <Line k="The day it's signed" v={money(o.signBonus)} />}
      {extras.length > 0 && <Line k="Clauses" v={capital(extras.join(", "))} />}
    </div>
  );
}

/** Your own terms, all in one go. */
function Written({ w, o, onSend, onClose }: { w: World; o: ContractOffer; onSend: (a: Ask) => void; onClose: () => void }) {
  const f = w.fighters[o.fighter];
  const [show, setShow] = useState(o.show);
  const [win, setWin] = useState(o.win);
  const [fights, setFights] = useState(o.fights);
  const [rematch, setRematch] = useState(!!o.rematch);
  const [headline, setHeadline] = useState(o.headline ?? 0);
  const [noChamp, setNoChamp] = useState(false);
  const [out, setOut] = useState(!!o.outClause);
  const lev = clauseLeverage(w, f, o.promo);
  const big = o.promo === "ufc" || o.promo === "pfl" || o.promo === "one";
  const step = headlineStep(o.show);
  const say = wordsFor(w, f);
  const ask: Ask = { show, win: o.win ? win : 0, fights, rematch, headline, noChamp: noChamp && o.champClause, out: out && !o.outClause };
  const same = show === o.show && (!o.win || win === o.win) && fights === o.fights && rematch === !!o.rematch && headline === (o.headline ?? 0) && !ask.noChamp && !ask.out;
  const by = step >= 25000 ? 5000 : 500;
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, []);
  return (
    <form
      className="bd-write"
      onSubmit={(e) => {
        e.preventDefault();
        if (!same) onSend(ask);
      }}
    >
      <div className="bd-write-n">
        <label className="field">{o.win ? "To show" : "A fight"}<input ref={box} className="input" type="number" min={0} step={by} value={show} onChange={(e) => setShow(Math.max(0, Number(e.target.value)))} /></label>
        {o.win > 0 && <label className="field">To win, on top<input className="input" type="number" min={0} step={by} value={win} onChange={(e) => setWin(Math.max(0, Number(e.target.value)))} /></label>}
        <label className="field">Fights<input className="input" type="number" min={1} max={8} value={fights} onChange={(e) => setFights(Math.max(1, Math.min(8, Number(e.target.value) || 1)))} /></label>
      </div>
      {big && (
        <fieldset className="bd-write-c" disabled={!lev}>
          <legend>{lev ? "Clauses, which cost money at the table" : "Clauses: for champions, top-five contenders and the names that sell"}</legend>
          <label><input type="checkbox" checked={rematch} disabled={!!o.rematch} onChange={(e) => setRematch(e.target.checked)} /> A rematch if the belt is lost <i>about 8%</i></label>
          {o.promo === "ufc" && (
            <label>
              A headliner bonus
              <select className="input" value={headline} onChange={(e) => setHeadline(Number(e.target.value))} aria-label="Headliner bonus, a main event">
                {[...new Set([0, step, step * 2, step * 3, o.headline ?? 0])].sort((a, b) => a - b).filter((v) => v >= (o.headline ?? 0)).map((v) => <option key={v} value={v}>{v === 0 ? "None" : `${money(v)} a main event`}</option>)}
              </select>
              <i>about 6% a step</i>
            </label>
          )}
          {o.champClause && <label><input type="checkbox" checked={noChamp} onChange={(e) => setNoChamp(e.target.checked)} /> No champion's clause: free to go when the deal is done <i>about 6%</i></label>}
          {o.promo === "pfl" && <label><input type="checkbox" checked={out} disabled={!!o.outClause} onChange={(e) => setOut(e.target.checked)} /> {say("A UFC out clause: the UFC can sign you at any time")} <i>about 12%</i></label>}
        </fieldset>
      )}
      <p className="bd-write-r">{same ? "Those are their terms. Change something." : `${readAsk(w, o, ask)}.`}</p>
      <div className="tk-links">
        <button className="btn primary lg" disabled={same}>Slide it across</button>
        <button type="button" className="textlink" onClick={onClose}>Put the pen down</button>
      </div>
    </form>
  );
}

export function DealTable({ oid }: { oid: string }) {
  const w = useWorld();
  const o = w.career.contractOffers.find((x) => x.id === oid);
  const [step, setStep] = useState<Step>("top");
  const [writing, setWriting] = useState(false);
  const [signing, setSigning] = useState(false);
  const live = useRef(o?.status === "open");
  const back = o ? `/contracts/${o.fighter}` : "/contracts";
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !forPage(e) || signing) return;
      if (writing) setWriting(false);
      else if (step !== "top") setStep("top");
      else go(back);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [back, step, writing, signing]);
  const f = o ? w.fighters[o.fighter] : undefined;
  const lines = useMemo(() => (o && f ? [...saidSoFar(w, o)] : []), [w, o, f, o?.table?.log.length]);
  if (!o || !f) return <div className="wrap page-body"><Empty title="That offer is gone">It ran out, or it was answered. <Link to="/contracts" className="textlink">Contracts</Link></Empty></div>;
  const p = PROMOTIONS[o.promo];
  const open = o.status === "open";
  const adv = adviserOf(w, f);
  const read = open ? adviseContract(w, f, o) : null;
  const rap = rapport(w, f.id, o.promo);
  const pat = patienceOf(o);
  const moves = open && !writing ? movesNow(w, o, step) : [];
  const many = w.career.fighters.length > 1;
  const others = w.career.contractOffers.filter((x) => x.fighter === f.id && x.status === "open" && x.id !== o.id);
  const act = async (c: Choice) => {
    const m = moves.find((x) => x.key === c.key);
    if (!m || m.off) return;
    if (m.go) return setStep(m.go);
    if (m.key === "write") return setWriting(true);
    if (m.key === "sign") return setSigning(true);
    if (m.key === "stand" && walksAsChampion(w, f, o)) {
      const yes = await confirmBox({ title: "Stand up?", body: `If they don't stop you, the deal is off, ${wordsFor(w, f)("you're a free agent")} and the ${p.short} title is vacated.`, ok: "Stand up", danger: true });
      if (!yes) return;
    }
    withRng(w, (rng) => play(w, rng, o, m.key));
    setStep("top");
    changed();
  };
  return (
    <>
      <SceneStage
        who={
          <>
            <Oct initials={initialsOf(p.short)} color="#33363f" size="lg" />
            <p className="tk-role">{The(o.promo)} matchmaker, across the table{many ? `, about ${fullName(f)}` : ""}</p>
            <SceneName name={p.short} />
            <MoodBar label="Their patience" word={pat.word} v={pat.v} />
            <MoodBar label={w.career.mode === "manager" ? "Between them" : "Between you"} word={`${rapportLabel(rap)} terms`} v={rap} />
            {read && (
              <div className="tk-mem">
                <div className="label">{adv.name}, quietly</div>
                <p>{read.headline}</p>
              </div>
            )}
          </>
        }
        far={<PaperNow o={o} />}
      >
        <Transcript
          id={`table:${o.id}`}
          lines={lines}
          live={!!live.current}
          call="The matchmaker"
          replies={moves.map((m) => ({ key: m.key, text: m.text, hint: m.hint, off: m.off }))}
          onReply={(c) => void act(c)}
          top={
            <p className="tk-top">
              <b>At the table</b> {o.renewal ? "A new deal" : o.approach ? "An approach" : o.matches ? `An answer to ${the(o.matches)}` : "An offer"}
              <span>{open ? `Answer by ${fmtDate(o.expires, { year: false, dow: true })}` : fmtDate(o.made)}</span>
            </p>
          }
          foot={
            !open ? (
              <div className="tk-over">
                <p className="tk-sum">{o.table?.end ?? (o.status === "accepted" ? "Signed." : o.status === "withdrawn" ? "The offer is gone." : "It's off.")}</p>
                <div className="tk-end">
                  <Link to={back} className="btn primary lg">Contracts</Link>
                  <Link to="/home" className="textlink">Today</Link>
                </div>
              </div>
            ) : writing ? (
              <Written
                w={w}
                o={o}
                onClose={() => setWriting(false)}
                onSend={(ask) => {
                  withRng(w, (rng) => askTerms(w, rng, o, ask));
                  setWriting(false);
                  setStep("top");
                  changed();
                }}
              />
            ) : step === "top" ? (
              <div className="tk-links">
                <Link to={back} className="textlink">Sleep on it</Link>
                <span className="small">The offer stands until {fmtDate(o.expires, { year: false, dow: true })}. {o.patience > 0 ? "" : "Their number won't get better."}</span>
              </div>
            ) : undefined
          }
        />
      </SceneStage>
      <div className="wrap page-body">
        <div className="bd-under">
          <Panel title={open ? "What's in it" : o.status === "accepted" ? "What's in the deal" : "What was in it"} acts={open ? <button className="btn sm" onClick={() => setSigning(true)}>Read the contract</button> : undefined}>
            <OfferNotes w={w} f={f} o={o} />
          </Panel>
          {others.length > 0 && <Panel title="The other offers" hint={plural(others.length, "offer")}><OffersTable offers={[o, ...others]} at={o.id} /></Panel>}
        </div>
      </div>
      {signing && (
        <SignDialog
          w={w}
          f={f}
          offer={o}
          sign={() => withRng(w, (rng) => signContract(w, rng, o.id))}
          onClose={() => {
            setSigning(false);
            changed();
            if (w.career.contractOffers.find((x) => x.id === o.id)?.status !== "open") go(back);
          }}
        />
      )}
    </>
  );
}
