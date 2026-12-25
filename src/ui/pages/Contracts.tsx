// Contracts: the deal in hand or the offer on the table as the page's answer, with the one thing worth
// doing about it; then the offers themselves, every promotion's view of the fighter in one table, the deal
// fight by fight, the place on the roster, the manager and the orders that answer for you. An offer is
// talked over at a table of its own (pages/Table.tsx).

import { useState } from "react";
import { adviseContract, adviserOf } from "../../career/advisor";
import { wordsFor } from "../../career/clientwords";
import { canAskHome, homeOutlook, homePlace, mayHeadline } from "../../career/homenight";
import { exclusiveDeal, signContract, valueOf } from "../../career/offers";
import { pitchTargets } from "../../career/pitching";
import { marketPay, perFight } from "../../career/standing";
import { fmtDate, fmtMonth } from "../../core/time";
import { countWord, money } from "../../core/util";
import { PROMOTIONS, The, TIER_RANK, type PromoId } from "../../data/promotions";
import type { ContractOffer, Fighter, World } from "../../model/types";
import { changed, useWorld } from "../../state/store";
import { isChampion, withRng } from "../../world/core";
import { jobSecurity } from "../../world/jobsecurity";
import { Band, Fig } from "../art";
import { DealPanel, JobPanel } from "../business/deal";
import { kindOf, OnTheTable } from "../business/offers";
import { HomeNight, PromosPanel, UfcRoad } from "../business/promos";
import { SignDialog } from "../contractpaper";
import { focusPanel } from "../findable";
import { Flow } from "../flow";
import { firstRead } from "../pitch";
import { Link } from "../router";
import { NextUp, Stage, type StageText } from "../stage";
import { AskPanel, ManagerPanel, OrdersPanel } from "../team";
import { voiceOf } from "../voice";
import { FighterSwitch } from "./Training";

/** How long they'll listen, as a sentence. */
function patienceLine(o: ContractOffer): string {
  return o.patience >= 3 ? "They've time to listen." : o.patience === 2 ? "They'll listen for a while." : o.patience === 1 ? "Their patience is running out." : "That was their last word.";
}

/** What's worth doing about the contract now, when nothing is on the table. */
function nextUp(w: World, f: Fighter): JSX.Element | undefined {
  const fc = w.career.fc[f.id];
  if (!fc) return undefined;
  const say = wordsFor(w, f);
  const c = f.contract;
  const tryout = fc.tryout?.yes && !fc.tryout.done && fc.tryout.ev ? w.events[fc.tryout.ev] : undefined;
  if (tryout)
    return (
      <NextUp k="Contender Series" title={fmtDate(tryout.day, { year: false, dow: true })} acts={<Link to={`/event/${tryout.id}`} className="btn">{tryout.name}</Link>}>
        <p>In Las Vegas, with a UFC contract on the table. The opponent comes when the card is made.</p>
      </NextUp>
    );
  const job = jobSecurity(w, f);
  if (job && job.level !== "safe" && c && !f.booked)
    return (
      <NextUp k={say("Your place here")} title={job.level === "last" ? "The last chance" : "They want a win"} acts={<button className="btn" onClick={() => focusPanel(["Job security"])}>Why</button>}>
        <p>{job.level === "last" ? "One more loss and the deal can end, whatever the paper says." : "Another loss could make the next one a last chance."}</p>
      </NextUp>
    );
  if (w.career.mode === "fighter" && !fc.manager && !f.amateur && (!f.promo || TIER_RANK[PROMOTIONS[f.promo].tier] >= 1))
    return (
      <NextUp k="Worth doing now" title="Hire a manager" acts={<button className="btn primary" onClick={() => focusPanel(["Your manager"])}>Three to choose from</button>}>
        <p>Offers open 9 to 14% higher, somebody pitches you to other promotions, and every offer comes with a straight opinion. It costs 10 to 20% of each purse.</p>
      </NextUp>
    );
  if (f.promo && mayHeadline(w, f) && canAskHome(w, f).ok) {
    const place = homePlace(f, f.promo);
    const look = homeOutlook(w, f);
    if (place && look.tone === "good")
      return (
        <NextUp k={place.near ? "A main event near home" : "A main event at home"} title={place.city} acts={<button className="btn primary" onClick={() => focusPanel(["A main event at home", "A main event near home"])}>Look at it</button>}>
          <p>It looks {look.word.toLowerCase()}{look.c.reasons[0] ? `: ${look.c.reasons[0].text.replace(/^./, (x) => (/^(The |[A-Z]{2})/.test(look.c.reasons[0].text) ? x : x.toLowerCase()))}` : ""}.</p>
        </NextUp>
      );
  }
  if (w.career.mode === "manager" || fc.manager) {
    const best = pitchTargets(w, f)
      .filter((p) => p !== f.promo && (!f.promo || TIER_RANK[PROMOTIONS[p].tier] >= TIER_RANK[PROMOTIONS[f.promo].tier]))
      .map((p) => ({ p, read: firstRead(w, f, p).read }))
      .filter((x) => !x.read.blocked && x.read.p >= 0.3)
      .sort((a, b) => TIER_RANK[PROMOTIONS[b.p].tier] * b.read.p - TIER_RANK[PROMOTIONS[a.p].tier] * a.read.p)[0];
    if (best)
      return (
        <NextUp k="Worth a call" title={PROMOTIONS[best.p].short} acts={<button className="btn primary" onClick={() => focusPanel(["The promotions"])}>Who'd take a call</button>}>
          <p>{Math.round(best.read.p * 100)}% that they say yes. {best.read.yes}.</p>
        </NextUp>
      );
  }
  if (c && f.promo && PROMOTIONS[f.promo].tier !== "amateur") {
    const top = (["ufc", "pfl"] as PromoId[]).filter((p) => p !== f.promo && PROMOTIONS[p].divisions.includes(f.div)).map((p) => ({ p, v: valueOf(w, f, p) })).sort((a, b) => b.v - a.v)[0];
    if (top)
      return (
        <NextUp k="Nothing to do here" title={c.left <= 1 ? "The last fight decides" : "Until the last fight"} acts={<button className="btn" onClick={() => focusPanel(["The promotions"])}>Who pays what</button>}>
          <p>{say(`${The(top.p)} would pay about ${money(top.v)} to show, against your ${money(c.show)}.`)} {exclusiveDeal(f.promo) ? "They can only say so when this deal runs out." : ""}</p>
        </NextUp>
      );
  }
  return undefined;
}

/** What the deal in hand comes down to, as the manager or the coach would put it. */
function word(w: World, f: Fighter): string {
  const c = f.contract!;
  const say = wordsFor(w, f);
  if (w.career.fc[f.id]?.next) return "The next one is signed already. These are the last fights on this paper.";
  if (c.trial) return "One fight to prove it. Win it, and the full deal follows.";
  if (c.left <= 0) return isChampion(w, f) && c.champClause ? say("The deal is done, but you're the champion: it runs on, a fight at a time.") : `This one is done. ${The(f.promo!)} makes the first offer, and if it isn't good enough, the others can talk.`;
  if (c.left === 1) return "One fight left. The next contract is written from what happens in it.";
  if (isChampion(w, f) && c.champClause) return say("While you hold the belt this doesn't end: it runs on a fight at a time.");
  if (c.left === 2) return say(f.streak >= 2 ? "Two left, and you're winning. That's the right time to have two left." : "Two left. Win them both and somebody else pays for the pens.");
  return say(f.streak < 0 ? `A win puts ${money(c.escal)} on every purse after it. First the win.` : `Every win puts ${money(c.escal)} on the purse. The real raise is the next contract, and it's written from these fights.`);
}

function stageFor(w: World, f: Fighter, offers: ContractOffer[], onSign: (o: ContractOffer) => void): StageText {
  const say = wordsFor(w, f);
  const adv = adviserOf(w, f);
  const v = voiceOf(w, adv.role === "coach" ? "Head coach" : adv.name);
  const paid = marketPay(w, f);
  if (offers.length) {
    const sorted = [...offers].sort((a, b) => perFight(b.show, b.win) - perFight(a.show, a.win));
    const o = sorted[0];
    const read = adviseContract(w, f, o);
    const soon = [...offers].sort((a, b) => a.expires - b.expires)[0];
    // The table you've already sat down at, else the best of them.
    const at = sorted.find((x) => x.table) ?? o;
    const right = (
      <NextUp
        k={`${PROMOTIONS[at.promo].short}, answer by ${fmtDate(at.expires, { year: false, dow: true })}`}
        title={at.table ? "They're still sitting there" : offers.length > 1 ? "Start with the best one" : "Talk it over"}
        acts={
          <>
            <Link to={`/contracts/table/${at.id}`} className="btn primary">{at.table ? "Back to the table" : "Sit down with them"}</Link>
            <button className="btn" onClick={() => onSign(at)}>Sign…</button>
          </>
        }
      >
        <p>{offers.length > 1 ? `One yes, and the others are gone.${soon.expires < at.expires ? ` ${The(soon.promo)} runs out first, on ${fmtDate(soon.expires, { year: false, dow: true })}.` : ""}` : `${patienceLine(at)} Name a number, give a reason, or stand up.`}</p>
      </NextUp>
    );
    const more = paid ? Math.round((perFight(o.show, o.win) / Math.max(1, perFight(paid.show, paid.win)) - 1) * 100) : null;
    if (offers.length > 1)
      return {
        eyebrow: "Contracts",
        first: "On the table",
        title: `${countWord(offers.length)} offers`,
        who: v.name,
        say: read.headline,
        figs: <>{sorted.slice(0, 4).map((x) => <Fig key={x.id} n={money(perFight(x.show, x.win))} k={`${PROMOTIONS[x.promo].short}, a fight`} tone={x === o ? "good" : undefined} />)}</>,
        right,
      };
    return {
      eyebrow: <><span>Contracts</span><span>{kindOf(o)}</span></>,
      first: `${The(o.promo)} offers`,
      title: o.win ? `${money(o.show)} + ${money(o.win)}` : money(o.show),
      who: v.name,
      say: read.headline,
      figs: (
        <>
          <Fig n={o.fights} k={o.fights === 1 ? "Fight" : "Fights"} />
          <Fig n={money(perFight(o.show, o.win))} k="A fight, all in" />
          {o.signBonus > 0 && <Fig n={money(o.signBonus)} k="To sign" />}
          {more !== null && <Fig n={`${more > 0 ? "+" : more < 0 ? "−" : ""}${Math.abs(more)}%`} k={paid!.current ? "On what's paid now" : "On the last deal"} tone={more > 0 ? "good" : more < 0 ? "bad" : undefined} />}
        </>
      ),
      right,
    };
  }
  const c = f.contract;
  if (f.promo && PROMOTIONS[f.promo].tier === "amateur") {
    const near = pitchTargets(w, f).filter((p) => PROMOTIONS[p].tier !== "amateur").map((p) => ({ p, v: valueOf(w, f, p) }));
    return {
      eyebrow: "Contracts",
      first: PROMOTIONS[f.promo].name,
      title: "No purse yet",
      who: v.name,
      say: say("Nobody pays amateurs, and nobody owns you either. Four wins, twice as many as the losses, and the local show calls."),
      figs: <><Fig n={`${f.am.w}-${f.am.l}`} k="As an amateur" />{near.map((x) => <Fig key={x.p} n={money(x.v)} k={`${PROMOTIONS[x.p].short} would pay to show`} />)}</>,
      right: (
        <NextUp k="To turn professional" title={f.am.w >= 4 && f.am.w >= f.am.l * 2 ? "They can call now" : `${Math.max(1, Math.max(4, f.am.l * 2) - f.am.w)} more to win`} acts={<Link to="/amateur" className="btn">The amateur scene</Link>}>
          <p>Medals bring the call sooner, and a better first contract.</p>
        </NextUp>
      ),
    };
  }
  if (!c || !f.promo)
    return {
      eyebrow: "Contracts",
      first: say("Nobody owns you"),
      title: "Free agent",
      who: v.name,
      say: "Offers come at the start of each month, and they come sooner to somebody who rings first.",
      figs: (
        <>
          {paid && <Fig n={`${money(paid.show)}${paid.win ? ` + ${money(paid.win)}` : ""}`} k={`Last deal, ${PROMOTIONS[paid.promo].short}`} />}
          {(["ufc", "pfl"] as PromoId[]).filter((p) => PROMOTIONS[p].divisions.includes(f.div)).map((p) => <Fig key={p} n={money(valueOf(w, f, p))} k={`${PROMOTIONS[p].short} would pay to show`} />)}
        </>
      ),
      right: nextUp(w, f),
    };
  return {
    eyebrow: "Contracts",
    first: The(f.promo),
    title: c.left <= 0 ? "The deal is done" : `${countWord(c.left)} ${c.left === 1 ? "fight" : "fights"} left`,
    who: v.name,
    say: word(w, f),
    figs: (
      <>
        <Fig n={money(c.show)} k={c.win ? "To show" : "A fight, win or lose"} />
        {c.win > 0 && <Fig n={money(c.win)} k="More to win" />}
        <Fig n={`+${money(c.escal)}`} k="After each win" />
        <Fig n={fmtMonth(c.end)} k="Runs until" />
      </>
    ),
    right: nextUp(w, f),
  };
}

export function Contracts({ id }: { id?: string }) {
  const w = useWorld();
  // The offer being signed: kept here, so the paper stays up once the offer is no longer open.
  const [signing, setSigning] = useState<ContractOffer | null>(null);
  const fid = id && w.career.fc[id] ? id : w.career.fighters[0];
  const f = w.fighters[fid];
  if (!f)
    return (
      <Band eyebrow="Contracts" title={w.career.mode === "manager" ? "Nobody signed" : "Nothing to sign"} sub={w.career.mode === "manager" ? "Sign clients from Scouting and their deals appear here." : "There is no active fighter in this career."}>
        {w.career.mode === "manager" && <Link to="/scouting" className="btn primary" style={{ marginTop: 22 }}>Scouting</Link>}
      </Band>
    );
  const offers = w.career.contractOffers.filter((o) => o.fighter === fid && o.status === "open");
  const fc = w.career.fc[fid];
  const s = stageFor(w, f, offers, setSigning);
  return (
    <>
      <Stage {...s} size="md" eyebrow={<><FighterSwitch w={w} id={fid} base="/contracts" />{s.eyebrow}</>} />
      <div className="wrap page-body stack">
        {offers.length > 0 && <OnTheTable w={w} f={f} offers={offers} onSign={setSigning} />}
        {fc && <PromosPanel w={w} f={f} />}
        <Flow min={430} max={2}>
          <DealPanel w={w} f={f} />
          {fc && <ManagerPanel w={w} f={f} />}
          {fc && <JobPanel w={w} f={f} />}
          {fc && <OrdersPanel w={w} f={f} />}
          {fc && <AskPanel w={w} f={f} />}
          {fc && <HomeNight w={w} f={f} />}
          {fc && <UfcRoad w={w} f={f} />}
        </Flow>
      </div>
      {signing && (
        <SignDialog
          w={w}
          f={w.fighters[signing.fighter] ?? f}
          offer={signing}
          sign={() => withRng(w, (rng) => signContract(w, rng, signing.id))}
          onClose={() => {
            setSigning(null);
            changed();
          }}
        />
      )}
    </>
  );
}
