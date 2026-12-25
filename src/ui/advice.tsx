// The team's advice on screen: a verdict card, the fight-offer sheet with the
// numbers a fighter weighs, and the desk where you talk to your manager.

import { fmtDate } from "../core/time";
import { money } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { FightOffer, Fighter, World } from "../model/types";
import { adviseFight, boutOfOffer, type Advice } from "../career/advisor";
import { awayText, boutLimit, CUT_TEXT, cutCheck } from "../career/shortnotice";
import { moneyline } from "../world/odds";
import { rankIn, rankLabel, fullName } from "../world/core";
import { cardStanding } from "../world/amateur";
import { defOf, SEVERITY_TEXT } from "../data/injuries";
import { Link } from "./router";
import { RapportLine } from "./decline";
import { QuickTape } from "./tape";
import { piOffer, PI_FASTER, rehabAtPI } from "../career/rehab";
import { changed, toast } from "../state/store";
import { cantPay } from "../career/bank";
import { wordsFor } from "../career/clientwords";
import { faceOf } from "./voice";

/** The adviser's verdict, the headline and the reasons for and against. */
const ASKED: Record<NonNullable<FightOffer["asked"]>, string> = { money: "more money", catch: "a catchweight", next: "a ranked fight next", spot: "a main-card spot", bonus: "a guaranteed bonus", travel: "travel paid", later: "a later card" };

export function AdviceCard({ a, compact }: { a: Advice; compact?: boolean }) {
  const face = faceOf(a.who, a.role);
  return (
    <div className={`advice v-${a.verdict}${compact ? " compact" : ""}`}>
      <div className="advice-h">
        <span className="advice-av" style={{ background: face.color }} aria-hidden="true">{face.initials}</span>
        <span className="advice-who">
          <span className="label">{a.role === "manager" ? "Manager's advice" : a.role === "coach" ? "Coach's view" : "Analyst's view"}</span>
          <span className="small">{a.who}</span>
        </span>
        <span className={`advice-verdict v-${a.verdict}`}>{a.label}</span>
      </div>
      <p className="advice-head">{a.headline}</p>
      {!compact && a.reasons.length > 1 && (
        <ul className="advice-list">
          {a.reasons.map((r, i) => (
            <li key={i} className={r.good === true ? "pro" : r.good === false ? "con" : "info"}>{r.text}</li>
          ))}
        </ul>
      )}
      {!compact && a.counter && (
        <div className="small" style={{ marginTop: 8 }}>
          Suggested counter: <b>{money(a.counter.show)}</b>{a.counter.win ? <> + <b>{money(a.counter.win)}</b></> : " flat"} over <b>{a.counter.fights}</b> fights.
        </div>
      )}
    </div>
  );
}

function campText(days: number): string {
  if (days >= 56) return "A full camp";
  if (days >= 28) return "A short camp";
  if (days >= 8) return "No real camp";
  return days <= 1 ? "No camp: it's tomorrow" : "No camp at all";
}

/** A fight offer laid out the way a fighter weighs it, with the team's advice. */
export function FightOfferView({ w, o, f, compact }: { w: World; o: FightOffer; f: Fighter; compact?: boolean }) {
  const opp = w.fighters[o.opp];
  const ev = w.events[o.ev];
  const b = boutOfOffer(w, o);
  if (!opp || !ev) return null;
  const days = Math.max(0, o.day - w.day);
  const limit = boutLimit(b ?? o);
  const cut = cutCheck(f, limit, Math.max(1, days));
  const p = b && b.odds !== undefined ? (b.a === f.id ? b.odds : 1 - b.odds) : null;
  const weight = o.limit ? `${limit} lb catchweight` : `${DIVISIONS[o.div].name} · ${limit} lb`;
  // Away from the fighter's own division: how much bigger the opponent is, beside the weight.
  const gap = !o.limit && awayText(f, o.div) ? Math.round(opp.walk - f.walk) : 0;
  const advice = adviseFight(w, f, o);
  const say = wordsFor(w, f);
  const answer = o.expires <= w.day ? "Answer today" : `Answer by ${fmtDate(o.expires, { year: false })}`;
  return (
    <div className="offer-view">
      {o.shortNotice && (
        <div className={`sn-strip${days <= 3 ? " hot" : ""}`}>
          <b>{o.stay ? "New opponent" : o.rescue ? "Save the card" : "Short notice"}</b>
          <span>{days <= 1 ? "Fight tomorrow" : `${days} days out`}</span>
          {o.debut && <span>{PROMOTIONS[o.debut].short} debut</span>}
          {f.div !== o.div && <span>Up a division</span>}
          {o.limit && <span>Catchweight</span>}
          {o.asked && <span>Asked: {ASKED[o.asked]}</span>}
          <span className="sn-ans">{answer}</span>
        </div>
      )}
      {!o.shortNotice && (o.yes || o.asked) && (
        <div className="sn-strip calm">
          {o.yes && <b>{o.yes === "reign" ? "A busy champion: the answer is yes" : "Standing order: the answer is yes"}</b>}
          {o.yes && !o.asked && <span>Nothing is signed yet</span>}
          {o.asked && <span>Asked: {ASKED[o.asked]}</span>}
        </div>
      )}
      {!o.shortNotice && (o.rankedDebut || o.div !== f.div) && (() => {
        // A first fight here against the ranked, or a fight at the other weight where the fighter is ranked too.
        const up = DIVISIONS[o.div].limit > DIVISIONS[f.div].limit;
        const there = o.div !== f.div ? rankIn(w, f, o.promo, o.div) : null;
        return (
          <div className="sn-strip calm">
            {o.rankedDebut && (
              <>
                <b>Ranked debut</b>
                <span>{rankLabel(w, opp) || "Ranked"} at {DIVISIONS[o.div].name.toLowerCase()}</span>
                <span className="sn-why">Earned by: {o.rankedDebut}</span>
              </>
            )}
            {o.div !== f.div && (
              <>
                <b>{up ? "A division up" : "A division down"}</b>
                <span>{DIVISIONS[o.div].name}</span>
                {there ? <span>{say(`You're #${there} there`)}</span> : null}
              </>
            )}
          </div>
        );
      })()}
      <div className="offer-grid">
        <div>
          <div className="label">Opponent</div>
          <div className="dx" style={{ fontSize: 24 }}><Link to={`/fighter/${opp.id}`}>{fullName(opp)}</Link></div>
          <div className="small dim">{(() => { const s = cardStanding(w, opp, ev?.promo); return `${s.rec}${s.am ? " as an amateur" : ""} · ${s.rank}`; })()}{p !== null ? <> · {say("you're")} <b>{moneyline(p)}</b></> : null}</div>
        </div>
        <div>
          <div className="label">When</div>
          <div><b>{ev.name}</b></div>
          <div className="small dim">{fmtDate(o.day, { dow: true })} · {ev.city}</div>
        </div>
        <div>
          <div className="label">Weight</div>
          <div><b>{weight}</b></div>
          <div className={`small ${cut.risk === "hard" || cut.risk === "too much" || gap >= 10 ? "warn" : "dim"}`}>{cut.lb > 0 ? `${cut.lb} lb to lose: ${CUT_TEXT[cut.risk]}` : "No cut"}{gap >= 10 ? `, but ${opp.surname} walks ${gap} lb heavier` : ""}</div>
        </div>
        <div>
          <div className="label">Camp</div>
          <div><b>{o.stay ? "The camp goes on" : campText(days)}</b></div>
          <div className="small dim">{o.rounds} rounds{o.kind === "title" || o.kind === "interim" || o.kind === "vacant" ? " · title fight" : o.kind === "eliminator" ? " · eliminator" : ""}</div>
        </div>
        <div>
          <div className="label">Purse</div>
          <div><b>{o.show ? money(o.show) : "No purse"}</b>{o.win ? <span className="small dim"> + {money(o.win)} to win</span> : null}</div>
          <div className="small dim">{o.raised ? "Their better number" : o.asked === "money" ? "After you asked" : o.thanks ? "With a thank-you for the save" : o.shortNotice && !o.stay ? "Short-notice money" : PROMOTIONS[o.promo].short} · <RapportLine w={w} fighter={f.id} promo={o.promo} /></div>
        </div>
      </div>
      <AdviceCard a={advice} compact={compact} />
      {!compact && (
        <div className="offer-tape">
          <div className="spread" style={{ marginBottom: 8 }}>
            <div className="label">Side by side · {f.surname} vs {opp.surname}</div>
            <span className="row tight">
              <Link to={`/compare/${f.id}/${opp.id}`} className="btn sm">Compare in full</Link>
              <Link to={`/fighter/${opp.id}`} className="btn sm">Full profile</Link>
            </span>
          </div>
          <QuickTape w={w} me={f} opp={opp} promo={o.promo} day={o.day} title={false} />
        </div>
      )}
    </div>
  );
}

/** An injury as the doctor explains it: how bad, the treatment, the road back, what can be trained. */
export function InjuryCard({ w, f }: { w: World; f: Fighter }) {
  const inj = f.injury;
  if (!inj || inj.until <= w.day) return null;
  const d = defOf(inj);
  const start = inj.start ?? inj.until - 28;
  const total = Math.max(1, inj.until - start);
  const done = Math.min(1, Math.max(0, (w.day - start) / total));
  const left = inj.until - w.day;
  const decision = w.inbox.find((m) => m.fighter === f.id && m.kind === "injury" && m.needs && !m.done);
  return (
    <div className={`injury sev${d.sev}`}>
      <div className="spread">
        <div>
          <div className="label">{SEVERITY_TEXT[d.sev]} injury{inj.surgery ? " · surgery" : ""}{inj.aggravated ? " · made worse" : ""}</div>
          <div className="dx" style={{ fontSize: 24 }}>{inj.name}</div>
        </div>
        <div className="injury-left">
          <b>{left >= 63 ? `${Math.round(left / 30.4)} mo` : `${Math.max(1, Math.round(left / 7))} wk`}</b>
          <span>to fight-ready</span>
        </div>
      </div>
      <div className="injury-bar" aria-label={`${Math.round(done * 100)}% of the way back`}><i style={{ width: `${Math.round(done * 100)}%` }} /></div>
      <div className="spread tiny dim"><span>{fmtDate(start, { year: false })}</span><span>Fight-ready {fmtDate(inj.until)}</span></div>
      <p className="small" style={{ marginTop: 8 }}>{d.treat}</p>
      <p className="small dim" style={{ marginTop: 4 }}>Training: {d.limits} About {Math.round(d.train * 100)}% of a normal week counts.</p>
      {decision && <p className="small" style={{ marginTop: 8 }}><Link to={`/inbox/${decision.id}`} className="textlink">Decision waiting: {decision.subject}</Link></p>}
      <PiRehab w={w} f={f} />
    </div>
  );
}

/** Rehab at the UFC Performance Institute: open to a fighter under UFC contract (career/rehab.ts). */
function PiRehab({ w, f }: { w: World; f: Fighter }) {
  const inj = f.injury;
  const at = inj?.pi ? w.gyms[inj.pi] : undefined;
  if (at) return <p className="pi-rehab on small"><b>At the UFC Performance Institute</b> {at.city}: the physios, the strength coaches and the recovery, every day until fight-ready.</p>;
  const o = piOffer(w, f);
  if (!o) return null;
  return (
    <div className="pi-rehab">
      <div>
        <b>Rehab at the UFC Performance Institute, {o.city}</b>
        <p className="small dim">
          Free to the UFC's athletes: physical therapy, strength and conditioning, recovery. About {Math.round(PI_FASTER * 100)}% sooner back: fight-ready {fmtDate(o.until, { year: false })}, {o.sooner} day{o.sooner === 1 ? "" : "s"} sooner.{" "}
          {o.local ? "It's in your gym's city: no travel." : `Travel and housing: ${money(o.cost)} for ${o.weeks} week${o.weeks === 1 ? "" : "s"}.`}
        </p>
      </div>
      <button className="btn sm" disabled={!!cantPay(w, o.cost)} title={cantPay(w, o.cost) ?? undefined} onClick={() => { toast(rehabAtPI(w, f), "good"); changed(); }}>Rehab at the PI</button>
    </div>
  );
}
