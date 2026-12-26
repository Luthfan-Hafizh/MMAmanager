// A fight on a card, wherever a card is shown whole (pages/Event.tsx): the two corners on two lines,
// what's on it and how it stands or ended, and, opened in place, the tale of the tape or the report.

import { clock, fmtDate } from "../../core/time";
import { lowerStart, plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, slotOf } from "../../data/fightstyles";
import { PROMOTIONS } from "../../data/promotions";
import { methodPhrase, methodText, roundShort } from "../../engine/sim";
import { GROUP_NAMES, PILLARS, pillarRating } from "../../model/attributes";
import type { Bout, BoutResult, FightRecord, Fighter, World } from "../../model/types";
import { beltNote, isBeltFight, stakeLabel } from "../../world/belts";
import { fullName, rankLabel, resultFor } from "../../world/core";
import { fightStyle } from "../../world/fightstyle";
import { headToHead, moneyline, oddsOf, preview } from "../../world/odds";
import { namedOfficials, surnameOf } from "../../world/officials";
import { recordAfter } from "../../world/report";
import { seriesLine, storyLabel } from "../../world/stories";
import { Flag, ReachVersus, TraitsVersus, Versus } from "../components";
import { BoutStudy } from "../filmroom";
import { FightReport, reportOf } from "../report";
import { Link, useVisit } from "../router";

const recText = (r: FightRecord) => `${r.w}-${r.l}${r.d ? `-${r.d}` : ""}${r.nc ? ` (${r.nc} NC)` : ""}`;

/** The record that belongs next to a bout: amateur for amateur fights, and as it stood after the fight once it is over. */
export function boutRecord(w: World, f: Fighter, b: Bout): string {
  const am = PROMOTIONS[b.promo]?.tier === "amateur";
  const r = b.status === "done" ? recordAfter(w, f, b) : am ? f.am : f.rec;
  return `${recText(r)}${am ? " amateur" : ""}`;
}

/** The rank a fighter took into a finished fight ("C", "IC", "#n" or "" unranked), or null when it wasn't recorded. */
export function rankThen(b: Bout, side: "a" | "b"): string | null {
  const r = side === "a" ? b.rankA : b.rankB;
  if (r === undefined) return null;
  if (r === null) return "";
  if (r === 0) return "C";
  const note = b.res?.belt?.[side];
  if (b.stake === "unify" || note === "Defended the interim title" || (b.kind === "interim" && note === "Lost the interim title")) return "IC";
  return `#${r}`;
}

/** The rank beside a name on a card: as it was going into a finished fight, as it is before one. */
export const rankOn = (w: World, b: Bout, side: "a" | "b"): string => (b.status === "done" ? rankThen(b, side) : null) ?? rankLabel(w, w.fighters[side === "a" ? b.a : b.b]);

/** The judges under a decision: their totals, or after a tournament bout's extra round, that round's cards. */
export function judgesLine(r: BoutResult): string {
  const fmt = (x: number, y: number) => `${Math.max(x, y)}-${Math.min(x, y)}`;
  const extra = r.ot && r.method === "DEC" ? r.rcards?.[r.rcards.length - 1] : undefined;
  if (extra?.length) return `Extra round ${extra.map((c) => fmt(...(c.split("-").map(Number) as [number, number]))).join(", ")}`;
  return r.cards ? r.cards.map(([x, y]) => fmt(x, y)).join(", ") : "";
}

/** When it ended: "R4, 3:21", or the judges' cards. */
export const whenLine = (r: BoutResult): string => (r.method !== "DEC" && r.method !== "DRAW" ? `${roundShort(r)}, ${clock(r.time)}` : judgesLine(r));

/** How it ended, for the middle of a bill. */
export const howLine = (r: BoutResult): string => methodText(r.method, r.detail);

const WORD: Record<string, string> = { W: "Won", L: "Lost", D: "Draw", NC: "NC" };

function Side({ w, b, side }: { w: World; b: Bout; side: "a" | "b" }) {
  const f = w.fighters[side === "a" ? b.a : b.b];
  const r = b.res;
  const odds = oddsOf(b);
  const res = r ? resultFor(b, f.id) : null;
  const fav = b.odds !== undefined && (side === "a" ? b.odds >= 0.5 : b.odds < 0.5);
  const rank = rankOn(w, b, side);
  const potn = r?.bonus?.includes(side === "a" ? "potn-a" : "potn-b");
  return (
    <div className={`ec-s ${side}${res === "W" ? " won" : res === "L" ? " lost" : ""}`}>
      <b className={rank === "C" || rank === "IC" ? "gold" : undefined}>{rank}</b>
      <Flag code={f.country} />
      <span className="ec-n"><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link><small>{boutRecord(w, f, b)}</small>{potn && <em>Performance of the Night</em>}</span>
      {odds && <span className={`ec-o${fav ? " fav" : ""}`} title={r ? "Closing odds" : b.open !== undefined ? `Opened at ${moneyline(side === "a" ? b.open : 1 - b.open)}` : undefined}>{odds[side]}</span>}
      {res && <span className={`ec-r ${res}`}>{WORD[res]}</span>}
    </div>
  );
}

export function BoutItem({ w, b, opened }: { w: World; b: Bout; /** Open from the start. */ opened?: boolean }) {
  const [open, setOpen] = useVisit(`event.open:${b.id}`, !!opened);
  if (!w.fighters[b.a] || !w.fighters[b.b]) return null;
  const r = b.status === "done" ? b.res : undefined;
  const mine = w.fighters[b.a].ctrl || w.fighters[b.b].ctrl;
  const belt = isBeltFight(b);
  const story = storyLabel(b, w);
  const won = r?.winner ? beltNote(b, r.winner === "a" ? b.a : b.b) : null;
  const flip = () => setOpen((o) => !o);
  return (
    <li className={`ec-b${mine ? " mine" : ""}${belt ? " belt" : ""}${open ? " open" : ""}`}>
      <div
        className="ec-c"
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest("a, button")) flip();
        }}
      >
        <div className="ec-k">
          <button type="button" aria-expanded={open} onClick={flip}>{stakeLabel(b, true) ?? DIVISIONS[b.div].name}</button>
          <span>{b.limit ? `${b.limit} lb catchweight, ` : b.div === "HW" && b.weighIn ? `${Math.round(b.weighIn.a)} v ${Math.round(b.weighIn.b)} lb, ` : ""}{b.rounds} rounds{b.roundSec !== 300 ? ` of ${b.roundSec / 60} min` : ""}{b.shortNotice && !r ? ", short notice" : ""}{b.pending ? ", offered" : ""}</span>
          {story && <span className="story-tag" title={seriesLine(w, b) ?? undefined}>{story}</span>}
          {mine && <span className="mini-tag red">{w.career.mode === "manager" ? "Your client" : "You"}</span>}
        </div>
        <Side w={w} b={b} side="a" />
        <Side w={w} b={b} side="b" />
        {r && (
          <p className="ec-how">
            <b>{methodText(r.method, r.detail)}</b> {whenLine(r)}
            {won && <span className="gold-t"> {w.fighters[r.winner === "a" ? b.a : b.b]?.surname} {lowerStart(won)}.</span>}
            {r.bonus?.includes("fotn") && <span className="gold-t"> Fight of the Night.</span>}
          </p>
        )}
      </div>
      {open && <BoutPreview w={w} b={b} />}
    </li>
  );
}

/** The judges after a fight: by name and leaning once officials are named, else the leanings alone. */
function officialsLine(w: World, b: Bout, jt: string): string {
  const word = (k: string) => (k === "v" ? "volume" : k === "g" ? "grappling" : "damage");
  const off = namedOfficials(w, b);
  if (!off) return `The judges leaned to ${jt.split("").map(word).join(", ")}.`;
  return `Referee ${off.ref.name}. Judges ${off.judges.map((j, i) => `${surnameOf(j.name)} (${word(jt[i] ?? "d")})`).join(", ")}.`;
}

/** What opens under a fight: the tale of the tape, the preview and the keys before it, the report after. */
export function BoutPreview({ w, b, tape = true }: { w: World; b: Bout; tape?: boolean }) {
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  const h2h = headToHead(w, b.a, b.b).filter((x) => x.id !== b.id);
  if (b.status === "done") {
    const report = reportOf(w, b);
    return (
      <div className="ec-x">
        {report ? (
          <FightReport data={report} />
        ) : (
          <p className="small muted">
            {b.res?.rcards?.length ? <>Scorecards: {b.res.rcards.map((r, i) => `R${i + 1} ${r.join(", ")}`).join(" · ")}. </> : null}
            {b.res?.jt ? <>{officialsLine(w, b, b.res.jt)} </> : null}
            Round-by-round numbers are kept for six months for small shows, a year on the big stages, and for good for their main events, in title fights and in your own fights.
          </p>
        )}
        <BoutStudy w={w} b={b} />
      </div>
    );
  }
  const pv = preview(w, b);
  const pa = b.odds === undefined ? null : Math.round(b.odds * 100);
  const moved = b.odds !== undefined && b.open !== undefined && Math.abs(b.open - b.odds) >= 0.01;
  return (
    <div className={`ec-x${tape ? " two" : ""}`}>
      {tape && (
        <div>
          <h4>Tale of the tape</h4>
          <div className="versus"><div className="l">{boutRecord(w, A, b)}</div><div className="m">Record</div><div className="r">{boutRecord(w, B, b)}</div></div>
          {/* One row a style: three names in one line broke mid-word on a phone. */}
          {STYLE_KINDS.map((k) => (
            <div key={k} className="versus vs-words"><div className="l small">{FIGHT_STYLES[slotOf(fightStyle(A), k).id].name}</div><div className="m">{KIND_NAMES[k]} style</div><div className="r small">{FIGHT_STYLES[slotOf(fightStyle(B), k).id].name}</div></div>
          ))}
          <Versus label="Height (in)" a={A.height} b={B.height} higher="none" />
          <ReachVersus a={A} b={B} />
          <div className="versus"><div className="l small">{A.stance.charAt(0).toUpperCase() + A.stance.slice(1)}</div><div className="m">Stance</div><div className="r small">{B.stance.charAt(0).toUpperCase() + B.stance.slice(1)}</div></div>
          {PILLARS.map((p) => <Versus key={p} label={GROUP_NAMES[p]} a={pillarRating(A.attrs, p)} b={pillarRating(B.attrs, p)} />)}
          <Versus label="Win streak" a={Math.max(0, A.streak)} b={Math.max(0, B.streak)} />
          <TraitsVersus a={A} b={B} />
        </div>
      )}
      <div>
        <h4>The fight</h4>
        <p className="ec-sum">{pv.summary}</p>
        {pa !== null && (
          <div className="ec-odds">
            <b>{pa}%</b>
            <span className="ec-bar" aria-hidden="true"><i style={{ width: `${pa}%` }} /></span>
            <b>{100 - pa}%</b>
            <small>{A.surname}</small>
            <small>{moved ? `The line opened at ${moneyline(b.open!)} for ${A.surname} and is now at ${moneyline(b.odds!)}` : "What the odds say"}</small>
            <small>{B.surname}</small>
          </div>
        )}
        <div className="ec-keys">
          <div className="a"><h5>Keys for {A.surname}</h5><ul>{pv.keys[0].map((k, i) => <li key={i}>{k}</li>)}</ul></div>
          <div className="b"><h5>Keys for {B.surname}</h5><ul>{pv.keys[1].map((k, i) => <li key={i}>{k}</li>)}</ul></div>
        </div>
        {h2h.length > 0 && (
          <p className="small">
            <b>{h2h.length === 1 ? "They have met before" : `They have met ${plural(h2h.length, "time")} before`}:</b> {h2h.map((x) => `${w.fighters[x.res?.winner === "a" ? x.a : x.b]?.surname ?? ""} won by ${x.res ? methodPhrase(x.res.method, x.res.detail) : ""} (${fmtDate(x.day)})`).join("; ")}.
          </p>
        )}
        <p className="ec-links"><Link to={`/compare/${A.id}/${B.id}`} className="btn sm">Compare in full</Link></p>
      </div>
    </div>
  );
}
