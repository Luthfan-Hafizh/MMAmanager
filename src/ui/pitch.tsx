// Pitching fighters to promotions: the pitch itself (the ask, the case for and against, the tape), the
// answers so far, a bidding war, and the needs board the promotions post (career/pitching.ts,
// world/needs.ts). The rows they're called from: business/promos.tsx.

import { useMemo, useState } from "react";
import { fmtDate } from "../core/time";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../data/divisions";
import { PROMOTIONS, type PromoId, the } from "../data/promotions";
import { landOf } from "../data/countries";
import type { Fighter, PitchAskKind, PitchEntry, PromoNeed, World } from "../model/types";
import { ASK_NAME, asksFor, pitchOpponents, pitchTargets, pitchWeights, readPitch, sendAuction, sendPitch, tapeOf } from "../career/pitching";
import { needsFor, visibleNeeds } from "../world/needs";
import { fullName, withRng } from "../world/core";
import { changed, toast } from "../state/store";
import { Empty, Modal, Panel, PromoBadge } from "./components";
import { Link } from "./router";

/** How the last pitch was answered, in a word or two. */
export const pitchAnswer = (e: PitchEntry): { label: string; tone: "good" | "warn" | "bad" } => ANSWER[e.answer];
const ANSWER: Record<PitchEntry["answer"], { label: string; tone: "good" | "warn" | "bad" }> = {
  contract: { label: "Offer", tone: "good" },
  onefight: { label: "One-fight deal", tone: "good" },
  dwcs: { label: "Contender Series", tone: "good" },
  rtu: { label: "Road to UFC", tone: "good" },
  late: { label: "On the list", tone: "good" },
  home: { label: "Home card", tone: "good" },
  opponent: { label: "The fight", tone: "good" },
  notyet: { label: "Not yet", tone: "warn" },
  no: { label: "No", tone: "bad" },
};

export const pitchTone = (p: number) => (p >= 0.5 ? "good" : p >= 0.25 ? "fair" : "bad");

/** The default ask for a promotion, and its read (one that needs a choice made shows the plain case). */
export function firstRead(w: World, f: Fighter, promo: PromoId) {
  const asks = asksFor(w, f, promo);
  const plain = asks.find((a) => a !== "opponent" && a !== "weight") ?? asks[0];
  return { ask: plain, read: readPitch(w, f, promo, plain, plain === "weight" ? { div: pitchWeights(w, f)[0] } : {}) };
}

/** The pitches made for a fighter, the latest first. */
export function PitchTimeline({ w, log }: { w: World; log: PitchEntry[] }) {
  return (
    <div className="pitch-log">
      <div className="label">Pitches</div>
      <ol>
        {log.map((e) => (
          <li key={e.id}>
            <span className="pl-day">{fmtDate(e.day, { year: false })}</span>
            <PromoBadge p={e.promo} />
            <span className="pl-ask">{ASK_NAME[e.ask]}{e.auction ? " (bidding war)" : e.with ? ` (with ${w.fighters[e.with]?.surname ?? "a client"})` : ""}</span>
            <span className={`st ${ANSWER[e.answer].tone}`}>{ANSWER[e.answer].label}</span>
            <span className="pl-note tiny dim">{e.note}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The pitch: what to ask, the case for and against, the tape, and the call. */
export function PitchModal({ w, f, promo, initial, onClose }: { w: World; f: Fighter; promo: PromoId; initial?: PitchAskKind; onClose: () => void }) {
  const asks = asksFor(w, f, promo);
  const [ask, setAsk] = useState<PitchAskKind>(initial && asks.includes(initial) ? initial : firstRead(w, f, promo).ask);
  const weights = pitchWeights(w, f);
  const opps = useMemo(() => (ask === "opponent" ? pitchOpponents(w, f) : []), [w, f, ask]);
  const partners = w.career.mode === "manager" ? w.career.fighters.filter((id) => id !== f.id).map((id) => w.fighters[id]).filter((x) => x && x.status === "active") : [];
  const [div, setDiv] = useState<DivisionId | undefined>(weights[0]);
  const [opp, setOpp] = useState<string | undefined>(undefined);
  const [partner, setPartner] = useState<string>("");
  const oppId = opp ?? opps[0]?.id;
  const opts = { div, opp: oppId, partner: partner || undefined };
  const read = readPitch(w, f, promo, ask, opts);
  const pct = Math.round(read.p * 100);
  const tape = tapeOf(w, f);
  const p = PROMOTIONS[promo];
  return (
    <Modal title={`Pitch ${fullName(f)} to ${the(p.id)}`} onClose={onClose}>
      <div className="pitch-head">
        <div className="pitch-who">
          <span className="pitch-meta"><PromoBadge p={promo} /> <span>{p.name}</span></span>
          <span className="small dim">{read.blocked ? read.blocked : `If they say yes: ${read.yes}`}</span>
        </div>
        {!read.blocked && (
          <div className={`pitch-chance ${pitchTone(read.p)}`}>
            <b>{pct}%</b>
            <span>Chance of a yes</span>
          </div>
        )}
      </div>
      <div className="pitch-asks" role="radiogroup" aria-label="What to ask for">
        {asks.map((a) => (
          <button key={a} type="button" role="radio" aria-checked={a === ask} className={`pa${a === ask ? " on" : ""}`} onClick={() => setAsk(a)}>
            {ASK_NAME[a]}
          </button>
        ))}
      </div>
      {ask === "weight" && (
        <label className="pitch-field">At <select className="input" value={div} onChange={(e) => setDiv(e.target.value as DivisionId)}>
          {weights.length ? weights.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>) : <option>No weight to move to</option>}
        </select></label>
      )}
      {ask === "opponent" && (
        <label className="pitch-field">Against <select className="input" value={oppId} onChange={(e) => setOpp(e.target.value)}>
          {opps.map((x) => <option key={x.id} value={x.id}>{fullName(x)} ({x.rec.w}-{x.rec.l})</option>)}
        </select></label>
      )}
      {partners.length > 0 && (ask === "deal" || ask === "onefight") && f.promo !== promo && (
        <label className="pitch-field">Package with <select className="input" value={partner} onChange={(e) => setPartner(e.target.value)}>
          <option value="">Nobody: this fighter alone</option>
          {partners.map((x) => <option key={x.id} value={x.id}>{fullName(x)} ({DIVISIONS[x.div].short}, {x.rec.w}-{x.rec.l})</option>)}
        </select></label>
      )}
      {read.why.length > 0 && (
        <ul className="pitch-why">
          {read.why.map((x, i) => <li key={i} className={x.tone}>{x.text}</li>)}
        </ul>
      )}
      {tape.length > 0 && (
        <div className="pitch-tape">
          <div className="label">The tape they'll see</div>
          <ul>{tape.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </div>
      )}
      <div className="row">
        <button
          className="btn primary"
          disabled={!!read.blocked}
          onClick={() => {
            toast(withRng(w, (rng) => sendPitch(w, rng, f, promo, ask, opts)));
            changed();
            onClose();
          }}
        >
          Make the pitch
        </button>
        <button className="btn" onClick={onClose}>Not now</button>
        <span className="tiny dim">{read.fightWeek ? "Fight Week: no wait before the next call." : "After a pitch, the next call about this fighter waits 75 days (90 after a no)."}</span>
      </div>
    </Modal>
  );
}

/** A bidding war: the same fighter pitched to several promotions at once. */
export function AuctionModal({ w, f, onClose }: { w: World; f: Fighter; onClose: () => void }) {
  const options = pitchTargets(w, f).filter((id) => id !== f.promo);
  // Only the ones that take a call now can be in it (one pitched a month ago waits its turn).
  const open = options.filter((id) => !readPitch(w, f, id, "deal").blocked);
  const [picked, setPicked] = useState<PromoId[]>(open.slice(0, 3));
  const toggle = (id: PromoId) => setPicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  return (
    <Modal title={`A bidding war for ${fullName(f)}`} onClose={onClose}>
      <p className="muted">Each promotion that bites makes its offer knowing the others are in, so each goes further. The ones left at the altar remember being used.</p>
      <div className="auction-list">
        {options.map((id) => {
          const r = readPitch(w, f, id, "deal");
          return (
            <label key={id} className={`auction-row${r.blocked ? " off" : ""}`}>
              <input type="checkbox" checked={picked.includes(id)} disabled={!!r.blocked} onChange={() => toggle(id)} />
              <PromoBadge p={id} />
              <b>{PROMOTIONS[id].name}</b>
              <span className="tiny dim">{r.blocked ?? `${Math.round(r.p * 100)}%, ${r.yes.toLowerCase()}`}</span>
            </label>
          );
        })}
      </div>
      <div className="row">
        <button className="btn primary" disabled={picked.length < 2} onClick={() => { toast(withRng(w, (rng) => sendAuction(w, rng, f, picked))); changed(); onClose(); }}>Start the bidding war</button>
        <button className="btn" onClick={onClose}>Not now</button>
        {picked.length < 2 && <span className="tiny dim">{open.length < 2 ? "It takes two promotions that can be called now." : "Pick two promotions or more."}</span>}
      </div>
    </Modal>
  );
}

const NEED_KIND: Record<PromoNeed["kind"], string> = { depth: "Depth", local: "Local name", finisher: "Finishers", prospect: "Prospects" };

/** What the promotions are looking for, with the clients who fit and a pitch one click away. */
/** A client fits at the need's weight, or one step away (pitched at the other weight). */
function near(f: Fighter, d: DivisionId): boolean {
  if (f.div === d) return true;
  const nb = neighbourDivisions(f.div);
  return nb.up === d || nb.down === d;
}

/** What the promotions have posted, with the fighters of yours each one would take, those first. */
export function postedNeeds(w: World): { n: PromoNeed; fits: Fighter[] }[] {
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && f.status === "active");
  return visibleNeeds(w)
    .map((n) => ({ n, fits: mine.filter((f) => near(f, n.div) && needsFor(w, f, n.promo, n.div).some((x) => x.id === n.id)) }))
    .sort((a, b) => b.fits.length - a.fits.length || a.n.until - b.n.until);
}

export function NeedsBoard({ w, limit = 12, title = "What the promotions need" }: { w: World; limit?: number; title?: string }) {
  const [open, setOpen] = useState<{ f: string; promo: PromoId; ask: PitchAskKind } | null>(null);
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && f.status === "active");
  const liaison = (w.career.agency?.roles?.liaison ?? 0) > 0;
  const needs = postedNeeds(w).slice(0, limit);
  // Why a fighter's own career doesn't fit a need, in a line.
  const whyNot = (n: PromoNeed): string => {
    const f = mine[0];
    if (!f) return "";
    if (!near(f, n.div)) return `${DIVISIONS[n.div].name}: not your weight.`;
    if (n.kind === "local") return `It wants a fighter from ${n.country ? landOf(n.country) : "the city"}.`;
    if (n.kind === "finisher") return "It wants a finisher: four wins or more, six in ten inside the distance.";
    if (n.kind === "prospect") return "It wants a prospect: 26 or under, four wins, a loss at most and 60 overall.";
    return "Not a fit right now.";
  };
  return (
    <Panel title={title} hint={liaison ? "Your liaison hears them first" : "Public a couple of weeks after the matchmakers start asking"}>
      {needs.length === 0 ? (
        <Empty title="Nothing posted right now">The promotions post what they need month to month: a division short, a card that wants a local name.</Empty>
      ) : (
        <div className="needs">
          {needs.map(({ n, fits }) => (
            <div key={n.id} className={`need${fits.length ? " fits" : ""}`}>
              <PromoBadge p={n.promo} />
              <p>{n.why}</p>
              <span className="need-until">{NEED_KIND[n.kind]}, until {fmtDate(n.until, { year: false })}{(n.early ?? n.made) > w.day && <b> Heard early</b>}</span>
              {fits.length > 0 ? (
                <div className="need-fits">
                  {fits.slice(0, 3).map((f) => (
                    <button key={f.id} className="btn sm" onClick={() => setOpen({ f: f.id, promo: n.promo, ask: f.promo === n.promo ? (f.div === n.div ? "home" : "weight") : f.div === n.div ? "deal" : "weight" })}>
                      Pitch {f.surname}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="need-no">{w.career.mode === "manager" ? <>None of your clients fits. <Link to="/scouting" className="textlink">Find one</Link></> : whyNot(n)}</span>
              )}
            </div>
          ))}
        </div>
      )}
      {open && w.fighters[open.f] && <PitchModal w={w} f={w.fighters[open.f]} promo={open.promo} initial={open.ask} onClose={() => setOpen(null)} />}
    </Panel>
  );
}
