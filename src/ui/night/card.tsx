// The night before the bell: the two names with what's on the fight, how to walk out, what the
// dressing room and the booth say, and the rest of the card as it comes in.

import { useState } from "react";
import { clock, fmtDate } from "../../core/time";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { roundShort } from "../../engine/sim";
import type { Bout, Fighter, MMAEvent, World } from "../../model/types";
import { boothIntro } from "../../career/broadcast";
import { campVoice } from "../voice";
import { lockerChoices, lockerLine, lockerNews } from "../../career/lockerroom";
import { boutLimit } from "../../career/shortnotice";
import { weatherFor, weatherWords } from "../../career/weather";
import { cardStanding } from "../../world/amateur";
import { stakeFor } from "../../world/belts";
import { cardSection } from "../../world/calendar";
import { nameLines } from "../../world/core";
import { namedOfficials } from "../../world/officials";
import { billNo, seriesLine, storyLabel } from "../../world/stories";
import { underWay } from "../../state/live";
import { changed } from "../../state/store";
import { Beat } from "../beat";
import { Bill } from "../bill";
import { FighterLink, Panel, Seg } from "../components";
import { PlanShort } from "../fight/plan";
import { fightPage } from "../fighttab";
import { Officials } from "../fight/week";
import { GuideMark } from "../guide";
import { Link } from "../router";
import { Walkout } from "../walkout";

/** The player's fighter in a bout. */
export const mineIn = (w: World, b: Bout): Fighter => (w.fighters[b.a].ctrl || !w.fighters[b.b].ctrl ? w.fighters[b.a] : w.fighters[b.b]);

/** What a fight is for, as its title: the belt, the farewell, or its place on the card. */
export function fightTitle(w: World, ev: MMAEvent, b: Bout): string {
  const stake = stakeFor(w, b, mineIn(w, b).id, true);
  if (b.farewell) return stake ? `${stake}, and the farewell` : "The farewell fight";
  return stake ?? (b.order === 0 ? "The main event" : b.order === 1 ? "The co-main event" : cardSection(ev, b.order) === "Main card" ? "On the main card" : cardSection(ev, b.order) === "Prelims" ? "On the prelims" : "On the early prelims");
}

const MIC = "var(--p-reporter)";

/** A mark on the fighter's own corner: the bill keeps the corners as the commission set them. */
const who = (w: World) => (w.career.mode === "manager" ? "your client" : "you");

/** The card as a sheet: the winners in ink, the losers greyed, the fights to come under their names. */
export function CardSheet({ w, ev, title = "The card tonight", wide }: { w: World; ev: MMAEvent; title?: string; /** The whole page's width: the parts of the card beside each other. */ wide?: boolean }) {
  const all = ev.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status !== "cancelled");
  const done = all.filter((b) => b.status === "done").length;
  return (
    <Panel title={title} hint={done === all.length ? `All ${done} fights are in the books` : done ? `${done} of ${all.length} fights in the books` : "The first fight is about to start"}>
      <div className={wide ? "nt-cols" : undefined}>{(["Main card", "Prelims", "Early prelims"] as const).map((part) => {
        const list = all.filter((b) => cardSection(ev, b.order) === part);
        if (!list.length) return null;
        return (
          <section key={part} className="nt-sheet">
            <h4>{part}</h4>
            <ol>
              {list.map((b) => {
                const r = b.status === "done" ? b.res : undefined;
                const own = !!(w.fighters[b.a]?.ctrl || w.fighters[b.b]?.ctrl);
                const [first, second] = r?.winner === "b" ? [b.b, b.a] : [b.a, b.b];
                return (
                  <li key={b.id} className={own ? "me" : undefined}>
                    <div>
                      <span className={r ? (r.winner ? "win" : undefined) : "next"}><FighterLink w={w} id={first} /></span>
                      <span className={r ? (r.winner ? "loss" : undefined) : "next"}><FighterLink w={w} id={second} /></span>
                    </div>
                    {r ? (
                      <p><b>{r.method === "DEC" ? "Decision" : r.method === "SUB" ? "Submission" : r.method === "DRAW" ? "Draw" : r.method === "NC" ? "No contest" : r.method === "DQ" ? "Disqualified" : r.method}</b>{r.method !== "DEC" && r.method !== "DRAW" && <span>{roundShort(r)} {clock(r.time)}</span>}{r.verdict && r.verdict !== "unanimous" && <span>{r.verdict}</span>}</p>
                    ) : (
                      <p>{own ? <b className="now">{w.career.mode === "manager" ? "Your client" : "You"}</b> : <span>To come</span>}</p>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}</div>
      <p className="nt-more"><Link to={`/event/${ev.id}`} className="textlink">The whole event</Link></p>
    </Panel>
  );
}

export function TonightsCard({ w, ev, awaiting, onWatch, onSimulate }: { w: World; ev: MMAEvent; awaiting: Bout[]; onWatch: (b: Bout) => void; onSimulate: (b: Bout) => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const b = awaiting.find((x) => x.id === sel) ?? awaiting.find((x) => underWay(w, x)) ?? awaiting[0];
  const wx = weatherFor(w, ev);
  if (!b) return null;
  const me = mineIn(w, b);
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  const going = underWay(w, b);
  // The night goes in its order: a fight further up the card waits for the one before it.
  const first = awaiting.find((x) => underWay(w, x)) ?? awaiting[0];
  const after = b.id === first.id ? null : first;
  const amateur = PROMOTIONS[b.promo].tier === "amateur";
  const stake = stakeFor(w, b, me.id, true);
  const corner = (f: Fighter, side: "a" | "b") => {
    const s = cardStanding(w, f, ev.promo);
    const miss = side === "a" ? b.weighIn?.missA : b.weighIn?.missB;
    return (
      <>
        {[s.rank, `${s.rec}${s.am ? " amateur" : ""}`, f.id === me.id ? who(w) : ""].filter(Boolean).join(" · ")}
        {b.weighIn && <span className={miss ? "miss" : undefined}>{b.weighIn[side].toFixed(1)} lb{miss ? `, ${(b.weighIn[side] - boutLimit(b)).toFixed(1)} over` : ""}</span>}
      </>
    );
  };
  const series = seriesLine(w, b);
  const news = lockerNews(w, b, me);
  const take = b.lock?.[b.a === me.id ? "a" : "b"];
  const picks = news && !going ? lockerChoices(news) : [];
  const booth = boothIntro(w, b);
  const camp = w.career.fc[me.id]?.camp;
  const plan = camp?.bout === b.id ? camp.plan : undefined;
  return (
    <>
      <section className="band corners nt" aria-label="Fight night">
        <div className="wrap">
          <div className="nt-top">
            <div className="eyebrow">
              <span className="tag red">Live</span>
              <Link to={`/event/${ev.id}`} className="link">{ev.name}</Link>
              <span>{fmtDate(ev.day, { dow: true })}</span>
              <span>{ev.venue}, {ev.city}</span>
            </div>
            {awaiting.length > 1 && <Seg value={b.id} onChange={setSel} options={awaiting.map((x) => ({ v: x.id, label: mineIn(w, x).surname }))} />}
          </div>
          <h1 className={`nt-h${stake ? " gold" : ""}`}>{fightTitle(w, ev, b)}</h1>
          <Bill
            max={64}
            a={{ first: nameLines(A).first, last: nameLines(A).last, line: corner(A, "a") }}
            b={{ first: nameLines(B).first, last: `${nameLines(B).last}${billNo(w, b)}`, line: corner(B, "b") }}
            mid={<><span>vs</span><small>{b.rounds} rounds of {Math.round(b.roundSec / 60)} min</small><small>{b.limit ? `${b.limit} lb catchweight` : DIVISIONS[b.div].name}</small></>}
          />
          {after ? (
            <div className="nt-go">
              <div className="row"><button className="btn primary lg" onClick={() => setSel(after.id)}>To {mineIn(w, after).surname}'s fight</button></div>
              <p><b>Later tonight.</b> {w.fighters[after.a].surname} vs {w.fighters[after.b].surname} comes first.</p>
            </div>
          ) : <div className="nt-go">
            <GuideMark at="fight">
              <div className="row">
                <button className="btn primary lg" onClick={() => onWatch(b)}>{going ? "Back to the fight" : "Watch live"}</button>
                <button className="btn lg" onClick={() => onSimulate(b)} title={going ? "Play out the rest of this fight at once, on instinct" : "Play the whole fight at once"}>{going ? "Simulate the rest" : "Simulate"}</button>
              </div>
            </GuideMark>
            <p>
              {going
                ? going.over ? <><b>Over.</b> The fight has ended: open it to see the result go in the books.</> : <><b>Under way.</b> Round {going.round}, {clock(Math.max(0, b.roundSec - going.t))} left. It picks up exactly where you left it.</>
                : series ? <><b>{storyLabel(b, w)}.</b> {series}</>
                : amateur ? "Amateur rules: shin guards on, and no elbows to the head."
                : null}
              {wx && <> <b>Open air:</b> {weatherWords(wx)}.</>}
            </p>
          </div>}
          <Walkout w={w} b={b} started={!!going} />
        </div>
      </section>
      <div className="wrap page-body nt-body">
        <div className="stack">
          {news && (
            <Panel title="In the locker room">
              <Beat {...voiceIn(w, me)} say={lockerLine(news)}>
                {picks.length > 0 && (
                  <div className="rps nt-lock" role="group" aria-label="How to take it">
                    {picks.map((c, i) => (
                      <button key={c.v} type="button" className={`rp${take === c.v ? " on" : ""}`} aria-pressed={take === c.v} onClick={() => { (b.lock ??= {})[b.a === me.id ? "a" : "b"] = c.v; changed(); }}>
                        <kbd>{i + 1}</kbd>
                        <span className="rp-t"><b>{c.label}</b><small>{c.what}</small></span>
                      </button>
                    ))}
                  </div>
                )}
              </Beat>
            </Panel>
          )}
          <Panel title="From the booth">
            {booth.map((l) => <Beat key={l.who} v={{ name: l.who, initials: l.who.split(" ").map((x) => x[0]).join(""), color: MIC }} say={l.text} />)}
          </Panel>
          {plan && !going && (
            <Panel title="The plan you walk out with" acts={<Link to={`${fightPage(w, me)}?tab=plan`} className="textlink">Change it</Link>}>
              <PlanShort plan={plan} />
            </Panel>
          )}
          {namedOfficials(w, b) && <Panel title="In charge tonight"><Officials w={w} b={b} /></Panel>}
        </div>
        <CardSheet w={w} ev={ev} />
      </div>
    </>
  );
}

const voiceIn = (w: World, f: Fighter) => {
  const { v } = campVoice(w, f, "Head coach");
  return { v, about: "before the walk" };
};
