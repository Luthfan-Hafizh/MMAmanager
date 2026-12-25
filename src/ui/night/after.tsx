// After the last bell. A decision is read out card by card before anybody's name is; then the winner's
// name stands and the loser's fades, whoever has a question on the night asks it here (the interview
// in the cage, the press), and under it: what decided it, what the night did to the career, the
// report, and how the rest of the card went.

import { useEffect, useMemo, useState } from "react";
import { clock, fmtShort } from "../../core/time";
import { FIGHT_SHAPES, methodPhrase, type FightOutcome, type FightSim } from "../../engine/sim";
import type { Bout, BoutResult, Fact, Fighter, Message, MMAEvent, World } from "../../model/types";
import { plural } from "../../core/util";
import { boothCall } from "../../career/broadcast";
import { guideBout, markOf } from "../../career/guide";
import { stakeLabel } from "../../world/belts";
import { amRankOf, cardStanding } from "../../world/amateur";
import { fullName, isInterim, nameLines, rankOf, recordText } from "../../world/core";
import { judgeLetter, namedOfficials, surnameOf } from "../../world/officials";
import { billNo } from "../../world/stories";
import { Fig } from "../art";
import { Beat } from "../beat";
import { Bill } from "../bill";
import { Replies, TooDear } from "../choices";
import { Facts, Panel, Seg } from "../components";
import { pick } from "../fight/week";
import { GuideMark } from "../guide";
import { FightReport, JUDGE_LEAN, reportOf } from "../report";
import { go, Link } from "../router";
import { Oct, still } from "../scene";
import { opening, voiceOf } from "../voice";
import { WhyCard } from "../why";
import { FightWin, PlayByPlay, type Rounds } from "./broadcast";
import { CardSheet, mineIn } from "./card";

// ---------- the reading ----------

/** The order the cards are read in: a split decision gives each a card before the one that settles it. */
function readingOrder(cards: [number, number][], split: boolean): number[] {
  const all = cards.map((_, i) => i);
  if (!split) return all;
  const last = all[all.length - 1];
  const to = (i: number) => Math.sign(cards[i][0] - cards[i][1]);
  const settles = to(last) === Math.sign(all.reduce((a, i) => a + to(i), 0)) ? last : all.slice().reverse().find((i) => to(i) !== to(last))!;
  return [...all.filter((i) => i !== settles), settles];
}

/** How many cards are up, one after the other, and then the name. */
function useReading(n: number, read: boolean, onTold?: () => void) {
  const [at, setAt] = useState(() => (read && n > 0 && !still() ? 0 : n + 1));
  const told = at > n;
  useEffect(() => {
    // The bar knows the result already: it keeps quiet until the name is out.
    const bar = document.documentElement.dataset;
    if (told) {
      delete bar.hush;
      onTold?.();
      return;
    }
    bar.hush = "1";
    const id = window.setTimeout(() => setAt(at + 1), at === 0 ? 1300 : at === n ? 2100 : 1500);
    return () => {
      window.clearTimeout(id);
      delete bar.hush;
    };
  }, [at]);
  return { at, told, tell: () => setAt(n + 1) };
}

function Cards({ w, b, r, order, at, told }: { w: World; b: Bout; r: BoutResult; order: number[]; at: number; told: boolean }) {
  const off = namedOfficials(w, b);
  const split = r.verdict === "split";
  return (
    <ol className="nt-cards" aria-label="The judges' cards" aria-live="polite">
      {(r.cards ?? []).map(([x, y], i) => {
        const k = order.indexOf(i);
        const up = told || k < at;
        // Whose card it is stays open until the name is out, except in a split: there each gets one first.
        const named = told || (split && k < order.length - 1);
        const who = x === y ? "Even" : (x > y ? w.fighters[b.a] : w.fighters[b.b]).surname;
        const j = off?.judges[i];
        return (
          <li key={i} className={`${up ? "is-up" : ""}${up && named && x !== y ? (x > y ? " a" : " b") : ""}`}>
            {up ? <b>{Math.max(x, y)}–{Math.min(x, y)}</b> : <b aria-hidden="true">–</b>}
            <span>{up && named ? who : up ? "for…" : ""}</span>
            {j && <small>{surnameOf(j.name)}<i>{JUDGE_LEAN[judgeLetter(w, j)][0]}</i></small>}
          </li>
        );
      })}
    </ol>
  );
}

// ---------- the night's questions ----------

/** What's asked of you on the night itself, in its order: the interview in the cage, then the press. */
function asked(w: World, f: Fighter, b: Bout): Message[] {
  const mail = w.inbox.filter((m) => m.ref === b.id && m.fighter === f.id && m.day === w.day && m.kind === "media" && !m.past && m.actions?.length);
  return mail.sort((x, y) => Number(x.data?.kind === "postfight") - Number(y.data?.kind === "postfight"));
}

function Ask({ w, m }: { w: World; m: Message }) {
  const v = voiceOf(w, m.from, m);
  const at = markOf(w, m);
  const answers = <Replies w={w} m={m} onPick={(a) => pick(w, m, a.id)} />;
  return (
    <aside className={`nt-ask${(m.actions?.length ?? 0) > 2 ? " many" : ""}`}>
      <div className="nt-ask-w">
        <Oct initials={v.initials} color={v.color} />
        <div>
          <p><b>{v.name}</b> {m.subject}</p>
          <q>{opening(m.body, 220)}</q>
        </div>
      </div>
      {at ? <GuideMark at={at}>{answers}</GuideMark> : answers}
      <TooDear w={w} m={m} />
    </aside>
  );
}

// ---------- the page ----------

/** Weeks up to three months, then months. */
const span = (days: number) => (days <= 91 ? plural(Math.max(1, Math.round(days / 7)), "week") : plural(Math.round(days / 30.4), "month"));
const factOf = (m: Message | undefined, k: string): Fact | undefined => m?.facts?.find((x) => x.k === k);
/** Already on the stage, or told with bars in the report. */
const SAID = new Set(["Result", "Record now", "Ranking", "Strikes", "Takedowns", "Control", "Knockdowns"]);

function Result({ w, b, r, own, onOwn, watched, onTold, onDone, more }: {
  w: World;
  b: Bout;
  r: BoutResult;
  /** The player's fights tonight, when there's more than one to look back at. */
  own?: Bout[];
  onOwn?: (id: string) => void;
  /** Watched to the end just now: the cards are read out, and the whole fight is still here. */
  watched?: { sim: FightSim; rounds: Rounds };
  onTold?: () => void;
  onDone: () => void;
  /** Another of the player's fights still waits tonight. */
  more?: boolean;
}) {
  const ev = w.events[b.ev];
  const me = mineIn(w, b);
  const side = me.id === b.a ? "a" : "b";
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  const won = r.winner === side;
  const tie = r.winner === null;
  const dec = r.method === "DEC" || r.method === "DRAW";
  const order = useMemo(() => readingOrder(r.cards ?? [], r.verdict === "split"), [b.id]);
  const read = useReading(dec ? order.length : 0, !!watched, onTold);
  const { told } = read;
  const mail = w.inbox.filter((m) => m.ref === b.id && m.fighter === me.id && !m.past);
  const result = mail.find((m) => m.kind === "result" && m.facts);
  const purse = mail.find((m) => m.kind === "money");
  const learned = mail.filter((m) => m.kind === "training");
  const asks = asked(w, me, b);
  const now = asks.find((m) => !m.done);
  const said = asks.filter((m) => m.done);
  const call = boothCall(w, b, { winner: r.winner, method: r.method, detail: r.detail, round: r.round, verdict: r.verdict });
  const [caller, words] = [call.slice(0, call.indexOf(":")), call.slice(call.indexOf(":") + 1).trim().replace(/^"|"$/g, "")];
  const win = r.winner ? w.fighters[r.winner === "a" ? b.a : b.b] : null;
  const retired = !!b.farewell && w.fighters[b.farewell]?.status === "retired";
  const bonus = (r.bonus ?? []).includes("fotn") ? "Fight of the Night" : (r.bonus ?? []).includes(`potn-${side}`) ? "Performance of the Night" : null;
  const stake = stakeLabel(b);
  const line = (f: Fighter) => {
    const s = cardStanding(w, f, ev?.promo);
    return `${f.id === me.id ? (w.career.mode === "manager" ? "your client · " : "you · ") : ""}now ${s.rec}${s.am ? " amateur" : ""}`;
  };
  const record = factOf(result, "Record now");
  // The card's last fight moves the rankings: until then it's the number the fight was made on.
  const settled = ev?.status === "done";
  const went = (side === "a" ? b.rankA : b.rankB) ?? null;
  const place = rankOf(w, me);
  const am = place === null && went === null ? amRankOf(w, me) : null;
  const rank = place === 0 ? "Champion" : isInterim(w, me) ? "Interim champion" : place ? `#${place}` : am ? (am.champ ? "Champion" : `#${am.rank}`) : went === null ? null : "Unranked";
  const rankWord = am ? "Amateur ranking"
    : place === 0 ? (went === 0 ? "Still the champion" : went ? `Was #${went}` : "The belt")
    : went === 0 ? "Ranking, was the champion"
    : !settled ? "Ranking, before the update"
    : went === null ? "Ranking, new on the list"
    : went === place ? "Ranking, no change" : `Ranking, was #${went}`;
  const bank = factOf(purse, "In the bank");
  // How long the night keeps them out: the injury, or the commission's rest.
  const hurt = (me.injury?.until ?? 0) > Math.max(w.day, me.susp);
  const out = result ? (hurt ? me.injury!.until : me.susp > w.day + 8 ? me.susp : 0) : 0;
  const facts = [...(result?.facts ?? []).filter((x) => !SAID.has(x.k)), ...(purse?.facts ?? [])];
  const data = watched
    ? { a: A, b: B, rounds: watched.rounds, rcards: r.rcards, jt: watched.sim.judgeLeanings(), jn: namedOfficials(w, b)?.judges.map((j) => surnameOf(j.name)), log: watched.sim.log, winner: r.winner, method: r.method, detail: r.detail, endRound: r.round, endTime: r.time, roundSec: watched.sim.roundSec, ot: r.ot }
    : reportOf(w, b);
  const back = more ? "To the next fight" : retired ? "What's next" : "Back to work";
  const why = <WhyCard w={w} b={b} bare />;
  return (
    <>
      <section className={`band corners nt nt-end${told ? (tie ? " even" : won ? " won" : " lost") : " wait"}`} aria-label="Result">
        <div className="wrap">
          <div className="nt-top">
            <div className="eyebrow">
              {told ? <span className={`tag${tie ? "" : won ? " win" : " loss"}`}>{tie ? (r.method === "NC" ? "No contest" : "Draw") : won ? "Victory" : "Defeat"}</span> : <span className="tag">The scorecards</span>}
              {told && bonus && <span className="tag gold">{bonus}</span>}
              {ev && <Link to={`/event/${ev.id}`} className="link">{ev.name}</Link>}
              {stake && <span>{stake}</span>}
              {told && r.shape && <span title={FIGHT_SHAPES[r.shape].line}>{FIGHT_SHAPES[r.shape].name}</span>}
            </div>
            {own && own.length > 1 && onOwn && <Seg value={b.id} onChange={onOwn} options={own.map((x) => ({ v: x.id, label: mineIn(w, x).surname }))} />}
          </div>
          <h1 className="nt-h">
            {!told ? (read.at === order.length ? "And the winner is…" : "It goes to the judges")
              : win ? <>{win.surname} wins by {methodPhrase(r.method, r.detail)}</>
              : r.method === "NC" ? methodPhrase(r.method, r.detail).replace(/^./, (c) => c.toUpperCase())
              : `A draw: ${methodPhrase(r.method, r.detail)}`}
          </h1>
          <Bill
            max={112}
            lost={told && r.winner ? (r.winner === "a" ? "b" : "a") : undefined}
            a={{ first: nameLines(A).first, last: nameLines(A).last, line: told ? line(A) : " " }}
            b={{ first: nameLines(B).first, last: `${nameLines(B).last}${billNo(w, b)}`, line: told ? line(B) : " " }}
            mid={dec ? <span>{r.ot ? "Extra round" : `${r.round} rounds`}</span> : <><span>{r.ot ? "Extra round" : `Round ${r.round}`}</span><small>{clock(r.time)}</small></>}
          />
          {dec && r.cards && <Cards w={w} b={b} r={r} order={order} at={read.at} told={told} />}
          {!told ? (
            <p className="nt-skip"><button type="button" className="btn sm" onClick={read.tell}>Show the result</button></p>
          ) : (
            <div className={`nt-then${now ? " asks" : ""}`}>
              <div>
                <p className="st-say"><span>{caller}</span>{words}</p>
                {r.method !== "DEC" && r.method !== "DRAW" && r.cards && <p className="nt-note">The cards at the stoppage: {r.cards.map(([x, y]) => `${x}–${y}`).join(", ")}.</p>}
                {retired && <p className="nt-note">The last fight: {fullName(w.fighters[b.farewell!])} leaves the gloves in the middle of the cage and retires, {recordText(w.fighters[b.farewell!])}.</p>}
                <div className="figs">
                  {record && <Fig n={record.v} k="Record now" />}
                  {result && rank && <Fig n={rank} k={rankWord} tone={place === 0 || isInterim(w, me) || am?.champ ? "gold" : undefined} />}
                  {bank && <Fig n={bank.v} k="In the bank tonight" tone={bank.tone === "good" ? "good" : bank.tone === "bad" ? "bad" : undefined} />}
                  {out > w.day && <Fig n={span(out - w.day)} k={hurt ? `${me.injury!.name}, fight-ready ${fmtShort(out)}` : `Medical suspension, to ${fmtShort(out)}`} tone="bad" />}
                </div>
                {said.map((m) => <p key={m.id} className="nt-said"><b>{m.data?.kind === "postfight" ? "To the press" : "On the microphone"}</b> {m.done}</p>)}
              </div>
              {now ? (
                <div>
                  <Ask key={now.id} w={w} m={now} />
                  <p className="nt-skip"><button type="button" className="textlink" onClick={onDone}>{more ? "Leave it, to the next fight" : "Leave it for later, back to work"}</button></p>
                </div>
              ) : (
                <aside className="st-next">
                  <p className="st-next-k">{more ? "The night isn't over" : retired ? "The career is over" : "That's the night"}</p>
                  <h2>{more ? "Another of yours is up" : retired ? "What a run" : won ? "Sleep on it. Then the next one." : tie ? "Nobody's night" : "It hurts. Then it teaches."}</h2>
                  <p>{more ? "The card goes on, and the next walk is close." : retired ? "The gloves are in the cage. What comes after them is up to you." : won ? "What went right is below, and so is what the next opponent will see on the tape." : "What went wrong is below, the biggest thing first. This is where the next camp starts."}</p>
                  <div className="st-next-a"><button type="button" className="btn primary lg" onClick={onDone}>{back}</button></div>
                </aside>
              )}
            </div>
          )}
        </div>
      </section>
      {told && (
        <div className="wrap page-body">
          <div className="stack">
            <div className="nt-two">
              <div className="stack">
                <Panel title="Why it went that way" acts={result && <Link to={`/inbox/${result.id}`} className="textlink">The coach's report</Link>}>
                  {guideBout(w)?.id === b.id ? <GuideMark at="why">{why}</GuideMark> : why}
                </Panel>
                {learned.length > 0 && (
                  <Panel title="What it taught">
                    {learned.slice(0, 2).map((m) => <Beat key={m.id} v={voiceOf(w, m.from, m)} about={m.subject} say={opening(m.body, 200)} facts={m.facts?.map((x) => `${x.k}: ${x.v}`).join(" · ")} />)}
                  </Panel>
                )}
              </div>
              <Panel title="What the night did" acts={purse && <Link to={`/inbox/${purse.id}`} className="textlink">The accountant's note</Link>}>
                {facts.length ? <Facts facts={facts} /> : <p className="small dim">{more ? "The purse and the bonuses come once the card is over." : "The numbers are in the messages."}</p>}
              </Panel>
            </div>
            {data && <FightReport data={data} moments={!watched} />}
            {watched && (
              <div className="nt-two">
                <PlayByPlay log={watched.sim.log} live={false} roundSec={watched.sim.roundSec} />
                <div className="stack">
                  <Panel title="The chance to win" hint="Exchange by exchange, with the knockdowns marked"><FightWin sim={watched.sim} height={230} /></Panel>
                  {ev && <CardSheet w={w} ev={ev} title="The rest of the card" />}
                </div>
              </div>
            )}
            {ev && !watched && <CardSheet w={w} ev={ev} title="The rest of the card" wide />}
            <div className="row">
              <button type="button" className="btn primary" onClick={onDone}>{back}</button>
              {ev && <Link to={`/event/${ev.id}`} className="btn">See the whole event</Link>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** The fight just watched, from the last bell on. */
export function AfterBell({ w, b, sim, out, rounds, onTold, onDone }: { w: World; b: Bout; sim: FightSim; out: FightOutcome; rounds: Rounds; onTold: () => void; onDone: () => void }) {
  const ev = w.events[b.ev];
  const more = !!ev && ev.bouts.some((id) => id !== b.id && w.bouts[id]?.awaiting);
  // From the cage to the top of the page: the result starts there.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);
  return <Result w={w} b={b} r={b.res ?? out} watched={{ sim, rounds }} onTold={onTold} onDone={more ? onDone : () => go("/home")} more={more} />;
}

/** The night looked back on: the player's results, as they went in the books. */
export function InTheBooks({ w, ev }: { w: World; ev: MMAEvent }) {
  const own = ev.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status === "done" && !!b.res && !!(w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl || b.farewell));
  const [at, setAt] = useState<string | null>(null);
  const b = own.find((x) => x.id === at) ?? own[0];
  if (!b) return null;
  return <Result key={b.id} w={w} b={b} r={b.res!} own={own} onOwn={setAt} onDone={() => go("/home")} />;
}
