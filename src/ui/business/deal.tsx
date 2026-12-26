// The deal as it stands: its fights in a row (who has been fought on it, who is next, what's left), its
// terms with what each one means, the paper itself, and the way out of it. Beside it, how safe the place
// on the roster is, and why.

import { Fragment, useState } from "react";
import { buyoutCost, buyOut, cantBuyOut } from "../../career/business";
import { wordsFor } from "../../career/clientwords";
import { exclusiveDeal } from "../../career/offers";
import { perFight } from "../../career/standing";
import { fmtDate } from "../../core/time";
import { money, plural, withA } from "../../core/util";
import { PROMOTIONS, the, The } from "../../data/promotions";
import type { Bout, Fighter, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { isChampion, isInterim, resultFor, signedFight } from "../../world/core";
import { JOB_NAMES, jobSecurity } from "../../world/jobsecurity";
import { confirmBox, Panel } from "../components";
import { PaperDialog } from "../contractpaper";
import { fightPage } from "../fighttab";
import { Link } from "../router";
import { wayUp } from "../../career/onepath";

/** The deal's fights as boxes in a row: fought, booked, still to come. */
function Run({ w, f }: { w: World; f: Fighter }) {
  const c = f.contract!;
  const done = c.fights - c.left;
  const other = (b: Bout) => w.fighters[b.a === f.id ? b.b : b.a];
  const fought = f.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status === "done" && b.promo === c.promo && b.day >= c.start).slice(-Math.max(0, done) || undefined);
  const known = done > 0 ? fought : [];
  const next = signedFight(w, f);
  const boxes = Array.from({ length: Math.min(12, c.fights) }, (_, i) => {
    const b = known[i - (done - known.length)];
    if (i < done) return b ? { cls: { W: "won", L: "lost", D: "drew", NC: "drew" }[resultFor(b, f.id) ?? "D"], top: resultFor(b, f.id) ?? "", name: other(b)?.surname ?? "", b } : { cls: "past", top: "", name: "Fought", b: undefined };
    if (i === done && next && next.promo === c.promo) return { cls: "next", top: fmtDate(next.day, { year: false }), name: other(next)?.surname ?? "Booked", b: next };
    return { cls: "", top: String(i + 1), name: i === c.fights - 1 ? "The last one" : "Open", b: undefined };
  });
  return (
    <ol className="bd-run" aria-label={`${plural(c.left, "fight")} left of ${c.fights}`}>
      {boxes.map((x, i) => (
        <li key={i} className={x.cls}>
          <b>{x.top}</b>
          {x.b ? <Link to={x.cls === "next" ? fightPage(w, f) : `/event/${x.b.ev}`}>{x.name}</Link> : <span>{x.name}</span>}
        </li>
      ))}
    </ol>
  );
}

/** Paying to leave the deal now: a free agent, or straight into the deal signed for later. */
function Buyout({ w, f }: { w: World; f: Fighter }) {
  const cost = buyoutCost(f);
  if (cost === null || !f.promo || w.career.mode !== "fighter") return null;
  const next = w.career.fc[f.id]?.next;
  const promo = f.promo;
  const { short } = PROMOTIONS[promo];
  const no = cantBuyOut(w, f);
  const belt = isChampion(w, f) || isInterim(w, f);
  const goOut = () =>
    void confirmBox({
      title: `Buy out the ${short} contract?`,
      body: `${money(cost)} to leave now${next ? ` and start the ${PROMOTIONS[next.promo].short} deal today` : " and sign anywhere"}.${belt ? " The title is vacated." : ""} ${The(promo)} won't forget it.`,
      ok: `Buy out for ${money(cost)}`,
      danger: true,
    }).then((yes) => {
      if (!yes) return;
      toast(buyOut(w, f));
      changed();
    });
  return (
    <div className="bd-out">
      <button className="btn sm danger" onClick={goOut} disabled={!!no}>Buy it out for {money(cost)}</button>
      <span>{no ?? (next ? `The ${PROMOTIONS[next.promo].short} deal starts the same day.` : "Most of what the fights left would pay, and you're free to sign anywhere.")}</span>
    </div>
  );
}

export function DealPanel({ w, f }: { w: World; f: Fighter }) {
  const [reading, setReading] = useState(false);
  const c = f.contract;
  const say = wordsFor(w, f);
  if (!c || !f.promo || PROMOTIONS[f.promo].tier === "amateur") return null;
  const next = w.career.fc[f.id]?.next;
  const rows: [string, string][] = [
    ["A fight, all in", `About ${money(perFight(c.show, c.win))}`],
    ["After each win", `${money(c.escal)} more`],
    ["Champion's clause", c.champClause ? say("While you hold a belt, a finished deal runs on a fight at a time") : "None: a champion can leave when it's done"],
    ...(c.matchRight ? [["Right to match", say(`${The(f.promo)} can match any other promotion's offer and keep you`)] as [string, string]] : []),
    ...(c.friday ? [["Friday Fights", wayUp(w, f) ?? "Every week at Lumpinee: the main roster's contract is won there"] as [string, string]] : []),
    ...(c.trial ? [["One-fight deal", c.stepIn ? "Taken on short notice: the contract is talked over after the fight. Win and the full deal follows; lose, and it depends on how it went" : "Win it and the full deal follows; lose it and it's over"] as [string, string]] : []),
    ...(c.rematch ? [["Rematch clause", "A belt that's lost is fought for again in the next fight"] as [string, string]] : []),
    ...(c.headline ? [["Headliner bonus", `${money(c.headline)} for every main event`] as [string, string]] : []),
    ["Who else can call", f.promo === "ufc" ? "Nobody, until it's done" : exclusiveDeal(f.promo) ? say(c.outClause ? "The UFC, at any time: there's an out clause" : "The UFC, in the last fight or the last four months") : `The UFC, ${the("pfl")} and the Contender Series`],
  ];
  return (
    <Panel title="The deal" hint={`${PROMOTIONS[f.promo].name}, until ${fmtDate(c.end)}`} acts={<button className="btn sm" onClick={() => setReading(true)}>Read the contract</button>}>
      <Run w={w} f={f} />
      <dl className="kv bd-kv">
        {rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
      </dl>
      {next && (
        <p className="bd-next">
          <b>Signed next: {PROMOTIONS[next.promo].short}, {plural(next.fights, "fight")} at {money(next.show)}{next.win ? ` + ${money(next.win)}` : " flat"}</b>
          Starts when this deal is done{c.promo !== next.promo ? ` (${plural(c.left, "fight")} left)` : ""}{next.signBonus ? `, with ${withA(money(next.signBonus))} signing bonus` : ""}.
        </p>
      )}
      <Buyout w={w} f={f} />
      {reading && <PaperDialog w={w} f={f} c={c} onClose={() => setReading(false)} />}
    </Panel>
  );
}

/** How safe the place on the roster is, and why (world/jobsecurity.ts). */
export function JobPanel({ w, f }: { w: World; f: Fighter }) {
  const js = jobSecurity(w, f);
  if (!js || !f.promo) return null;
  const test = w.career.fc[f.id]?.job?.test;
  const say = wordsFor(w, f);
  const tone = js.level === "safe" ? "good" : js.level === "warned" ? "warn" : "bad";
  return (
    <Panel title="Job security" hint={say(`How safe your place at ${the(f.promo)} is`)}>
      <div className={`bd-job ${tone}`}>
        <b>{js.score}</b>
        <div>
          <h4>{JOB_NAMES[js.level]}</h4>
          <p>{js.level === "safe" ? "No talk of a release." : js.level === "warned" ? "The promotion wants a win: another loss could make it a last chance." : "One more loss and the deal ends: kept on, less money, not renewed or released, as the score after it says."}{test ? (test === "way" ? " The matchmaker gave you a fight you should win." : " The matchmaker gave you a step up: a test.") : ""}</p>
        </div>
        <i aria-hidden="true"><s style={{ width: `${js.score}%` }} /><u style={{ left: "35%" }} /><u style={{ left: "50%" }} /></i>
      </div>
      {js.reasons.length > 0 && (
        <ul className="bd-why">
          {js.reasons.slice(0, 7).map((r) => (
            <li key={r.text}><span>{r.text}</span><b className={r.d > 0 ? "good" : r.d < 0 ? "bad" : ""}>{r.d > 0 ? `+${r.d}` : r.d < 0 ? `−${-r.d}` : ""}</b></li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
