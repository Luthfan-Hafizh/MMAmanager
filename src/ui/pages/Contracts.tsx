import { useState } from "react";
import { fmtDate } from "../../core/time";
import { money, plural } from "../../core/util";
import { PROMOTIONS } from "../../data/promotions";
import type { ContractOffer, Fighter, World } from "../../model/types";
import { counterOffer, exclusiveDeal, headlineStep, rejectContract, signContract, walksAsChampion, clauseLeverage, ufcRoad } from "../../career/offers";
import { marketPay, perFight } from "../../career/standing";
import { adviseContract, managerNegotiate } from "../../career/advisor";
import { AdviceCard } from "../advice";
import { TeamPanel } from "../team";
import { fullName, withRng, isChampion, isInterim } from "../../world/core";
import { changed, toast, useWorld } from "../../state/store";
import { Bar, Empty, Panel, PromoBadge, confirmBox } from "../components";
import { rapport, rapportLabel, rapportTone } from "../../career/promoter";
import type { PromoId } from "../../data/promotions";
import { FighterSwitch } from "./Training";
import { buyoutCost, buyOut, cantBuyOut } from "../../career/business";
import { PitchPanel } from "../pitch";
import { Fragment } from "react";
import { JOB_NAMES, jobSecurity } from "../../world/jobsecurity";
import { PaperDialog, SignDialog } from "../contractpaper";
import { FavourChip } from "../decline";
import { askHome, canAskHome, homeOutlook, homePlace, mayHeadline } from "../../career/homenight";
import { countryOf } from "../../data/countries";

/** How safe the place on the roster is, and why (world/jobsecurity.ts). */
function JobPanel({ w, f }: { w: World; f: Fighter }) {
  const js = jobSecurity(w, f);
  if (!js || !f.promo) return null;
  const short = PROMOTIONS[f.promo].short;
  const kind = js.level === "safe" ? undefined : js.level === "warned" ? ("warn" as const) : ("red" as const);
  const test = w.career.fc[f.id]?.job?.test;
  return (
    <Panel title="Job security" acts={<b className={js.level === "safe" ? "good" : js.level === "warned" ? "warn" : "bad"}>{JOB_NAMES[js.level]}</b>}>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}><span className="small dim">How safe your place at the {short} is</span><b>{js.score} of 100</b></div>
      <Bar v={js.score} kind={kind} />
      <p className="small dim" style={{ margin: "8px 0" }}>{js.level === "safe" ? "No talk of a release." : js.level === "warned" ? "The promotion wants a win: another loss could make it a last chance." : "One more loss and the deal ends: kept on, less money, not renewed or released, as the score after it says."}{test ? (test === "way" ? " The matchmaker gave you a fight you should win." : " The matchmaker gave you a step up: a test.") : ""}</p>
      {js.reasons.length > 0 && (
        <dl className="kv">
          {js.reasons.slice(0, 7).map((r) => (
            <Fragment key={r.text}>
              <dt>{r.text}</dt>
              <dd className={r.d > 0 ? "good" : r.d < 0 ? "bad" : ""}>{r.d > 0 ? `+${r.d}` : r.d || ""}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </Panel>
  );
}

export function Contracts({ id }: { id?: string }) {
  const w = useWorld();
  const [reading, setReading] = useState(false);
  // The offer being signed: kept here, so the paper stays up once the offer is no longer open.
  const [signing, setSigning] = useState<ContractOffer | null>(null);
  const fid = id && w.career.fc[id] ? id : w.career.fighters[0];
  const f = w.fighters[fid];
  if (!f) return <Empty title="No fighters under contract">{w.career.mode === "manager" ? "Sign clients from Scouting and their deals appear here." : "There is no active fighter in this career."}</Empty>;
  const offers = w.career.contractOffers.filter((o) => o.fighter === fid && o.status === "open");
  const fc = w.career.fc[fid];
  const c = f.contract;
  const next = fc?.next;
  const tryout = fc?.tryout?.yes && !fc.tryout.done && fc.tryout.ev ? w.events[fc.tryout.ev] : undefined;
  const last = fc?.lastDeal;
  return (
    <div className="grid">
      <div className="c12"><FighterSwitch w={w} id={fid} base="/contracts" /></div>
      <div className="c5 stack co-side">
        <Panel title="Current deal">
          {c && f.promo ? (
            <dl className="kv">
              <dt>Promotion</dt><dd><PromoBadge p={f.promo} /> {PROMOTIONS[f.promo].name}</dd>
              {PROMOTIONS[f.promo].tier === "amateur" ? (
                <><dt>Terms</dt><dd>Amateur: no purses</dd></>
              ) : (
                <>
                  <dt>Fights</dt><dd>{c.left} left of {c.fights}</dd>
                  <dt>Show money</dt><dd>{money(c.show)}</dd>
                  <dt>Win money</dt><dd>{c.win ? money(c.win) : "Flat purse"}</dd>
                  <dt>Raise with each win</dt><dd>{money(c.escal)}</dd>
                  <dt>Runs until</dt><dd>{fmtDate(c.end)}</dd>
                  <dt>Champion's clause</dt><dd>{c.champClause ? "Yes: while you hold a belt, a finished deal runs on a fight at a time" : "No"}</dd>
                  {c.matchRight && <><dt>Right to match</dt><dd>The {PROMOTIONS[f.promo].short} can match any other promotion's offer and keep {w.career.mode === "manager" ? "the fighter" : "you"}</dd></>}
                  {c.trial && <><dt>One-fight deal</dt><dd>{c.stepIn ? "Taken on short notice: the contract is talked over after the fight. Win and the full deal follows; lose, and it depends on how it went" : "Win it and the full deal follows; lose it and it's over"}</dd></>}
                  {(c.rematch || !!c.headline) && <><dt>Clauses</dt><dd>{[c.rematch ? "Rematch" : "", c.headline ? `Headliner bonus ${money(c.headline)} a main event` : ""].filter(Boolean).join(", ")}</dd></>}
                  <dt>Exclusive</dt><dd>{f.promo === "ufc" ? "Binding until it is done" : exclusiveDeal(f.promo) ? (c.outClause ? "Binding, but with a UFC out clause: the UFC can sign you at any time" : "Binding; the UFC can talk to you in the last fight or the last four months") : "The UFC, the PFL and the Contender Series can call"}</dd>
                </>
              )}
            </dl>
          ) : (
            <Empty title="Free agent">
              Offers arrive in the inbox at the start of each month.
              {last ? ` Your last deal (${PROMOTIONS[last.promo].short}, ${money(last.show)}${last.win ? ` + ${money(last.win)}` : " flat"}) is what promotions price you from for two years.` : ""}
            </Empty>
          )}
          {c && f.promo && PROMOTIONS[f.promo].tier !== "amateur" && (
            <button className="btn sm paper-open" onClick={() => setReading(true)}>Read the contract</button>
          )}
          {reading && c && <PaperDialog w={w} f={f} c={c} onClose={() => setReading(false)} />}
          {w.career.mode === "fighter" && <BuyoutRow w={w} f={f} />}
          {next && (
            <div className="co-next">
              <span className="label">Signed next</span>
              <b><PromoBadge p={next.promo} /> {plural(next.fights, "fight")} at {money(next.show)}{next.win ? ` + ${money(next.win)}` : " flat"}</b>
              <span className="small dim">Starts when this deal is done{c && c.promo !== next.promo ? ` (${c.left} fight${c.left === 1 ? "" : "s"} left)` : ""}{next.signBonus ? `, with a ${money(next.signBonus)} signing bonus` : ""}.</span>
            </div>
          )}
          {tryout && (
            <div className="co-next">
              <span className="label">Contender Series</span>
              <b>{tryout.name}</b>
              <span className="small dim">{fmtDate(tryout.day, { dow: true })} in Las Vegas. The opponent comes when the card is made.</span>
            </div>
          )}
        </Panel>
        {fc && <JobPanel w={w} f={f} />}
        {fc && <UfcRoad w={w} f={f} />}
        {fc && <MatchmakerPanel w={w} f={f} />}
        {fc && <PitchPanel w={w} f={f} />}
      </div>
      {/* The two columns run about as long: the matchmakers and the pitch on one side, the offers and the team on the other. */}
      <div className="c7 stack">
        {offers.length === 0 && <Panel title="Offers"><Empty title="No contract offers">They come when a deal ends, when a bigger promotion is interested, or when you're a free agent. Or pitch {w.career.mode === "manager" ? "the fighter" : "yourself"} to a promotion.</Empty></Panel>}
        {offers.map((o) => <OfferCard key={o.id} w={w} o={o} f={f} onSign={() => setSigning(o)} />)}
        {signing && <SignDialog w={w} f={w.fighters[signing.fighter] ?? f} offer={signing} sign={() => withRng(w, (rng) => signContract(w, rng, signing.id))} onClose={() => { setSigning(null); changed(); }} />}
        {fc && <TeamPanel w={w} f={f} />}
      </div>
    </div>
  );
}

/** What the UFC looks for and where the fighter stands: nothing hidden about how to get there. */
function UfcRoad({ w, f }: { w: World; f: Fighter }) {
  const road = ufcRoad(w, f);
  if (!road) return null;
  return (
    <Panel title="Road to the UFC" hint="What it looks for">
      {road.map((line, i) => (
        <p key={i} className={i === road.length - 1 ? "small" : "small dim"} style={{ margin: i === road.length - 1 ? 0 : "0 0 8px" }}>{line}</p>
      ))}
    </Panel>
  );
}

function OfferCard({ w, o, f, onSign }: { w: World; o: ContractOffer; f: Fighter; onSign: () => void }) {
  const [show, setShow] = useState(o.show);
  const [win, setWin] = useState(o.win);
  const [fights, setFights] = useState(o.fights);
  const [rematch, setRematch] = useState(!!o.rematch);
  const [headline, setHeadline] = useState(o.headline ?? 0);
  const step = headlineStep(o.show);
  const [noChamp, setNoChamp] = useState(false);
  const [out, setOut] = useState(!!o.outClause);
  const [log, setLog] = useState<string[]>([]);
  const p = PROMOTIONS[o.promo];
  const leverage = clauseLeverage(w, f, o.promo);
  const counter = () => {
    const r = withRng(w, (rng) => counterOffer(w, rng, o.id, { show, win: o.win ? win : 0, fights, rematch, headline, noChamp: noChamp && o.champClause, out: out && !o.outClause }));
    setLog((l) => [...l, r.text]);
    setShow(o.show);
    setWin(o.win);
    setFights(o.fights);
    changed();
  };
  // Signing opens the paper (on the page, ui/contractpaper.tsx): the name goes on in ink, then the deal is done.
  const sign = onSign;
  const advice = adviseContract(w, f, o);
  const negotiate = () => {
    const lines = withRng(w, (rng) => managerNegotiate(w, rng, o.id));
    setLog((l) => [...l, ...lines]);
    setShow(o.show);
    setWin(o.win);
    setFights(o.fights);
    changed();
  };
  // What kind of offer this is: the UFC's approach, a match, a promotion coming back.
  const kind = o.approach ? "approach" : o.matches ? `matches the ${PROMOTIONS[o.matches].short}` : o.renewal ? "new deal" : o.last ? "back again" : null;
  const walks = walksAsChampion(w, f, o);
  const paid = marketPay(w, f);
  const notes: { text: string; tone?: "good" | "warn" }[] = [];
  if (o.approach && f.promo && f.promo !== o.promo && f.contract && f.contract.left > 0) notes.push({ text: o.promo === "ufc" && f.contract.outClause ? `The out clause in your ${PROMOTIONS[f.promo].short} deal: sign and the move is done now.` : `Starts after your last ${PROMOTIONS[f.promo].short} fight (${f.contract.left} left). Sign now and the move is done; the ${PROMOTIONS[f.promo].short} can't stop it.` });
  if (o.matches) notes.push({ text: `Matches the ${PROMOTIONS[o.matches].short}'s money to keep you. Same money: the stage decides.`, tone: "good" });
  if (o.last) notes.push({ text: `Last time ${p.short} offered ${money(o.last.show)}${o.last.win ? ` + ${money(o.last.win)}` : " flat"} (${o.last.how === "rejected" ? "turned down" : o.last.how === "expired" ? "left to lapse" : "withdrawn"} ${fmtDate(o.last.day, { year: false })}): it comes back at that level, moved by the results since.` });
  if (paid && paid.promo !== o.promo) notes.push({ text: `${paid.current ? "Paid now" : "Last deal"}: ${PROMOTIONS[paid.promo].short}, ${money(paid.show)}${paid.win ? ` + ${money(paid.win)}` : " flat"}.` });
  if (walks) notes.push({ text: `Turn this down and you're a free agent: the ${p.short} title is vacated.`, tone: "warn" });
  return (
    <Panel title={`${p.short}${kind ? ` · ${kind}` : ""}`} hint={`expires ${fmtDate(o.expires)}`} className={o.promo === "ufc" ? "accent" : ""}>
      {o.note && <p className="muted">{o.note}</p>}
      <div className="grid co-tiles" style={{ gap: 12 }}>
        <div className="c3"><div className="tile"><div className="k">Fights</div><div className="v">{o.fights}</div></div></div>
        <div className="c3"><div className="tile"><div className="k">To show</div><div className="v">{money(o.show)}</div></div></div>
        <div className="c3"><div className="tile"><div className="k">To win</div><div className="v">{o.win ? money(o.win) : "Flat"}</div></div></div>
        <div className="c3"><div className="tile co-all"><div className="k">A fight, all in</div><div className="v">{money(perFight(o.show, o.win))}</div></div></div>
      </div>
      <p className="small dim" style={{ marginTop: 8 }}>
        +{money(o.escal)} after each win{o.signBonus ? ` · ${money(o.signBonus)} to sign` : ""} · {Math.round(o.termDays / 365)} years{o.champClause ? " · champion's clause" : ""}{o.rematch ? " · rematch clause" : ""}{o.outClause ? " · UFC out clause" : ""}{o.headline ? ` · headliner bonus ${money(o.headline)} a main event` : ""}
      </p>
      {notes.length > 0 && (
        <ul className="co-notes">
          {notes.map((n, i) => <li key={i} className={n.tone ?? ""}>{n.text}</li>)}
        </ul>
      )}
      <div style={{ marginTop: 12 }}><AdviceCard a={advice} /></div>
      <hr className="sep" />
      <div className="spread" style={{ marginBottom: 6 }}>
        <span className="small dim">Counter offer ({o.rounds} so far)</span>
        <span className="row tight">
          {advice.counter && <button className="btn sm ghost" onClick={() => { setShow(advice.counter!.show); setWin(advice.counter!.win); setFights(advice.counter!.fights); }}>Use the suggestion</button>}
          {advice.role !== "coach" && advice.verdict !== "sign" && <button className="btn sm" onClick={negotiate}>Let {advice.who.split(/[ ,]/)[0]} negotiate</button>}
        </span>
      </div>
      <div className="grid" style={{ gap: 10 }}>
        <label className="field c4">Show money<input className="input" type="number" step={500} value={show} onChange={(e) => setShow(Number(e.target.value))} /></label>
        {o.win > 0 && <label className="field c4">Win money<input className="input" type="number" step={500} value={win} onChange={(e) => setWin(Number(e.target.value))} /></label>}
        <label className="field c4">Fights<input className="input" type="number" min={1} max={8} value={fights} onChange={(e) => setFights(Number(e.target.value))} /></label>
      </div>
      {(o.promo === "ufc" || o.promo === "pfl" || o.promo === "one") && (
        <div className="co-clauses">
          <label className="row tight small"><input type="checkbox" checked={rematch} disabled={!leverage || !!o.rematch} onChange={(e) => setRematch(e.target.checked)} /> Rematch clause: lose the belt, get the next title fight</label>
          {o.promo === "ufc" && (
            <label className="row tight small">
              Headliner bonus
              <select className="input" value={headline} disabled={!leverage} onChange={(e) => setHeadline(Number(e.target.value))} aria-label="Headliner bonus, a main event">
                {[...new Set([0, step, step * 2, step * 3, o.headline ?? 0])].sort((a, b) => a - b).filter((v) => v >= (o.headline ?? 0)).map((v) => <option key={v} value={v}>{v === 0 ? "None" : `${money(v)} a main event`}</option>)}
              </select>
            </label>
          )}
          {o.champClause && (
            <label className="row tight small"><input type="checkbox" checked={noChamp} disabled={!leverage} onChange={(e) => setNoChamp(e.target.checked)} /> No champion's clause: a champion can walk when the deal is done</label>
          )}
          {o.promo === "pfl" && (
            <label className="row tight small"><input type="checkbox" checked={out} disabled={!leverage || !!o.outClause} onChange={(e) => setOut(e.target.checked)} /> UFC out clause: the UFC can sign you at any time</label>
          )}
          <span className="tiny dim">{leverage ? `Clauses cost money at the table: the promotion counts a rematch clause as about 8% of the deal${o.promo === "ufc" ? ", each step of the headliner bonus about 6%" : ""}${o.champClause ? ", dropping the champion's clause about 6%" : ""}${o.promo === "pfl" ? ", a UFC out clause about 12%" : ""}.` : "Clauses are for champions, top-five contenders and the names that sell."}</span>
        </div>
      )}
      {log.length > 0 && (
        <div className="stack small" style={{ marginTop: 10, gap: 4 }}>
          {log.map((l, i) => <div key={i} className="muted">› {l}</div>)}
        </div>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" onClick={sign}>Sign…</button>
        <button className="btn" onClick={counter} disabled={show === o.show && win === o.win && fights === o.fights && rematch === !!o.rematch && headline === (o.headline ?? 0) && !(noChamp && o.champClause) && out === !!o.outClause}>Send counter</button>
        <button className="btn danger" onClick={() => { toast(rejectContract(w, o.id)); changed(); }}>{walks ? "Walk away" : "Reject"}</button>
        <div style={{ flex: 1 }} />
        <span className="tiny dim">{fullName(f)}</span>
      </div>
    </Panel>
  );
}

/** How each promotion's matchmaker sees the fighter, what that changes, and what moved it lately. */
function MatchmakerPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  const promos = [...new Set([f.promo, ...(Object.keys(fc?.rapport ?? {}) as PromoId[])])].filter((p): p is PromoId => !!p && PROMOTIONS[p].tier !== "amateur");
  if (!promos.length) return null;
  const here = f.promo && promos.includes(f.promo) ? rapport(w, f.id, f.promo) : null;
  const what =
    here === null ? null
    : here >= 65 ? "Good terms: the next offer comes sooner after a no, short-notice calls come to you first, and a new deal opens up to 6% higher."
    : here >= 45 ? "Fair terms: nothing for or against you yet. Taking fights, stepping in on short notice and winning build it; weak excuses, missed weight and unanswered offers wear it down."
    : here >= 30 ? "Strained: a longer wait after a no, fewer short-notice calls, and a new deal opens lower."
    : "Poor terms: you're left off some cards, the phone rarely rings, and a new deal opens up to 8% lower.";
  const log = (fc?.rapportLog ?? []).slice(0, 6);
  return (
    <Panel title="Matchmakers" hint="How the promotions see you">
      <div className="rp-rows">
        {promos.map((p) => {
          const r = rapport(w, f.id, p);
          const tone = rapportTone(r);
          return (
            <div key={p} className="rp-row">
              <span className="rp-name"><PromoBadge p={p} /></span>
              <Bar v={r} kind={tone === "good" ? "info" : tone === "bad" ? "red" : tone === "warn" ? "warn" : "gold"} title={`${Math.round(r)} of 100`} />
              <b className={tone === "good" ? "good" : tone === "bad" ? "bad" : tone === "warn" ? "gold-t" : ""}>{rapportLabel(r)}</b>
              <FavourChip w={w} fighter={f.id} promo={p} block />
            </div>
          );
        })}
      </div>
      {what && <p className="small muted" style={{ marginTop: 10 }}>{what}</p>}
      {log.length > 0 && (
        <ul className="rp-log">
          {log.map((e, i) => (
            <li key={i}>
              <b className={e.d < 0 ? "bad" : "good"}>{e.d > 0 ? `+${Math.max(1, Math.round(e.d))}` : Math.min(-1, Math.round(e.d))}</b>
              <span>{e.why}</span>
              <span className="dim">{PROMOTIONS[e.promo].short} · {fmtDate(e.day, { year: false })}</span>
            </li>
          ))}
        </ul>
      )}
      <HomeNight w={w} f={f} />
    </Panel>
  );
}

/** A main event at home (career/homenight.ts): where it would be, how the promotion would take it, and the ask. */
function HomeNight({ w, f }: { w: World; f: Fighter }) {
  if (!f.promo || !mayHeadline(w, f)) return null;
  const place = homePlace(f, f.promo);
  if (!place) return null;
  const short = PROMOTIONS[f.promo].short;
  const chk = canAskHome(w, f);
  const h = w.career.fc[f.id]?.homeNight;
  const agreed = h?.outcome === "yes" && h.ev && w.events[h.ev]?.status !== "done" && w.events[h.ev]?.day >= w.day;
  const look = chk.ok ? homeOutlook(w, f) : null;
  return (
    <div className="rp-home">
      <div className="rp-home-h">
        <div>
          <span className="label">A main event {place.near ? "near home" : "at home"}</span>
          <b className="dx">{place.city}{place.near ? "" : `, ${countryOf(place.country).name}`}</b>
        </div>
        {look && <span className="rp-home-odds"><span className="dim">How it looks</span> <b className={look.tone}>{look.word}</b></span>}
      </div>
      {place.near && <p className="tiny dim">The {short} isn't taking cards to {countryOf(f.country).name}: {place.city} is as close as it goes.</p>}
      {look && (
        <ul className="why-lines rp-why">
          {look.c.reasons.slice(0, 4).map((r) => (
            <li key={r.text} className={r.d > 0 ? "why-good" : "why-bad"}><span className="why-mark" aria-hidden="true">{r.d > 0 ? "+" : "−"}</span><span>{r.text}</span></li>
          ))}
        </ul>
      )}
      {chk.ok ? (
        <button type="button" className="btn sm primary" onClick={() => { toast(askHome(w, f), "good"); changed(); }}>Ask the {short} to headline there</button>
      ) : (
        <p className={`small ${agreed ? "good" : "dim"}`}>{chk.why}</p>
      )}
    </div>
  );
}

/** Paying to leave the deal now: a free agent, or straight into the deal signed for later. */
function BuyoutRow({ w, f }: { w: World; f: Fighter }) {
  const cost = buyoutCost(f);
  if (cost === null || !f.promo) return null;
  const next = w.career.fc[f.id]?.next;
  const short = PROMOTIONS[f.promo].short;
  const no = cantBuyOut(w, f);
  const belt = isChampion(w, f) || isInterim(w, f);
  const go = () =>
    void confirmBox({
      title: `Buy out the ${short} contract?`,
      body: `${money(cost)} to leave now${next ? ` and start the ${PROMOTIONS[next.promo].short} deal today` : " and sign anywhere"}.${belt ? " The title is vacated." : ""} The ${short} won't forget it.`,
      ok: `Buy out for ${money(cost)}`,
      danger: true,
    }).then((yes) => {
      if (yes) {
        toast(buyOut(w, f));
        changed();
      }
    });
  return (
    <div className="co-buyout">
      <button className="btn sm danger" onClick={go} disabled={!!no}>Buy out the contract ({money(cost)})</button>
      <span className="tiny dim">{no ?? (next ? `Starts the ${PROMOTIONS[next.promo].short} deal now.` : "Most of what the fights left would pay.")}</span>
    </div>
  );
}
