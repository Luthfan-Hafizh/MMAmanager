// The study side of a fight camp: the film room, the scout's report and how the plan reads
// against him. How much of it the coaches do for you depends on the difficulty.
import { useState } from "react";
import type { Bout, Camp, Fighter, World } from "../model/types";
import { fmtDate } from "../core/time";
import { changed } from "../state/store";
import { Panel } from "./components";
import { Link } from "./router";
import { fullName } from "../world/core";
import { assists, difficultyOf, studyGame } from "../career/difficulty";
import { habitWords, peekIntel, predictability, sharpOf, sharpWord, tapesLeft, tapesOf, watchReel, watchTape } from "../career/intel";
import { believedTells, LINE_NAMES, reportNow, scoutOf, SURE_NAMES } from "../career/scout";
import { TELLS, fitScore, fitWord, planFactors, tellFactors, tellsOf, type PlanFactor, type TellId } from "../engine/planfit";
import type { FightPlan } from "../engine/plan";
import { WhyCard } from "./why";
import { coachRead, goesAgainst, planOnRead, SURE_SAY } from "../career/coachread";
import { headCoachOf } from "../career/staff";

const he = (f: Fighter) => (f.sex === "F" ? "she" : "he");
/** Tell and factor texts are written about "him": turn them round for a woman. */
export function forSex(t: string, f: Fighter): string {
  if (f.sex !== "F") return t;
  return t.replace(/\bHe\b/g, "She").replace(/\bhe\b/g, "she").replace(/\bhis\b/g, "her").replace(/\bHis\b/g, "Her").replace(/\bhim\b/g, "her").replace(/\bhimself\b/g, "herself");
}

function resultWord(b: Bout, id: string): string {
  const r = b.res!;
  if (r.winner === null) return r.method === "NC" ? "NC" : "Draw";
  const won = (r.winner === "a" ? b.a : b.b) === id;
  return `${won ? "W" : "L"} · ${r.method} R${r.round}`;
}

/** The opponent's fights on tape and the habits found in them. */
export function FilmRoom({ w, opp }: { w: World; opp: Fighter }) {
  const [msg, setMsg] = useState<string | null>(null);
  const left = tapesLeft(w);
  const study = studyGame(w);
  const it = peekIntel(w, opp.id);
  const tapes = tapesOf(w, opp).slice(0, 6);
  const say = (found: TellId[], ok: boolean, why?: string) => {
    if (!ok) return setMsg(why ?? "Not now.");
    setMsg(found.length ? `Found: ${forSex(`he ${found.map((t) => TELLS[t].text).join(", and he ")}`, opp)}.` : `Nothing new in that one${study ? "" : ", but the camp knows " + (opp.sex === "F" ? "her" : "him") + " a little better"}.`);
    changed();
  };
  return (
    <Panel title="Film room" hint={`${left} ${left === 1 ? "tape" : "tapes"} left this week`}>
      <p className="small dim" style={{ marginTop: 0 }}>
        {study
          ? `Each fight watched is your own read of ${opp.surname}: the habits you find go into the report, sure, and a smart fighter can check the report's lines.`
          : `Watch ${opp.surname}'s fights yourself: the habits you find go into the report, sure, and a smart fighter can check the scout's lines. Every fight watched adds to the camp's study.`}
        {" "}Each habit shows in about half of the fights.
      </p>
      {tapes.length > 0 ? (
        <div className="tape-list">
          {tapes.map((b) => {
            const other = w.fighters[b.a === opp.id ? b.b : b.a];
            const seen = !!it?.tapes.includes(b.id);
            return (
              <div key={b.id} className="tape-row">
                <span className="tiny dim">{fmtDate(b.day)}</span>
                <span className="small">vs {other ? <Link to={`/fighter/${other.id}`} className="link">{fullName(other)}</Link> : "unknown"}</span>
                <span className="tiny">{resultWord(b, opp.id)}</span>
                {seen ? <span className="tiny dim">Watched</span> : <button className="btn sm" disabled={left <= 0} onClick={() => { const r = watchTape(w, b); say(r.found.filter((x) => x.id === opp.id).map((x) => x.tell), r.ok, r.why); }}>Watch</button>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="row">
          <span className="small dim">No fights of {opp.surname}'s on file here: only the highlight reel.</span>
          <button className="btn sm" disabled={left <= 0 || !!it?.reel} onClick={() => { const r = watchReel(w, opp); say(r.found, r.ok, r.why); }}>{it?.reel ? "Watched" : "Watch the reel"}</button>
        </div>
      )}
      {msg && <p className="small" style={{ marginBottom: 0 }}>{msg}</p>}
    </Panel>
  );
}

const STAGE_NAMES = ["First read", "Mid-camp update", "Final report"];

/** The scout's report: each line with how sure it is, the habits on tape, and your own read where you have one. */
export function ScoutReport({ w, f, opp, b, plan }: { w: World; f: Fighter; opp: Fighter; b: Bout; plan: FightPlan }) {
  const rep = reportNow(w, f, b);
  if (!rep) return null;
  const s = scoutOf(w, f);
  const empty = !rep.lines.length && !rep.habits.length;
  return (
    <Panel title="The scout's report" hint={empty ? "Nothing yet" : `${rep.by} · ${STAGE_NAMES[rep.stage].toLowerCase()}`} acts={<Link to="/team" className="btn sm">{s.own ? "Your scout" : "Hire a scout"}</Link>}>
      {empty ? (
        <p className="small" style={{ marginTop: 0 }}>Nobody reads {opp.surname} for you on this difficulty. Watch {he(opp) === "she" ? "her" : "his"} fights in the film room and your read fills in here; or hire a scout on the Team page.</p>
      ) : (
        <>
          {rep.footage < 0.35 && !rep.you && <p className="small warn" style={{ marginTop: 0 }}>Little tape on {opp.surname}: most of this is hunches. A scout with a network finds more.</p>}
          {rep.lines.length > 0 && (
            <table className="tbl compact rep-tbl">
              <tbody>
                {rep.lines.map((l) => (
                  <tr key={l.k}>
                    <td className="dim">{forSex(LINE_NAMES[l.k], opp)}</td>
                    <td><b>{l.says}</b></td>
                    <td><span className={`sure-tag ${l.sure}`}>{SURE_NAMES[l.sure]}</span></td>
                    <td className="small">{l.mine ? (l.mine.agrees ? <span className="good">Your tape agrees</span> : <span className="warn">Your tape: {l.mine.says.toLowerCase()}</span>) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rep.habits.length > 0 && (
            <div className="stack" style={{ gap: 6, marginTop: 10 }}>
              {rep.habits.map((h) => {
                const hit = TELLS[h.tell].beats(plan);
                return (
                  <div key={h.tell} className={`tell-row${hit ? " hit" : ""}`}>
                    <b>{forSex(`${opp.surname} ${TELLS[h.tell].text}`, opp)} <span className={`sure-tag ${h.mine ? "sure" : h.sure}`}>{h.mine ? "You saw it" : SURE_NAMES[h.sure]}</span></b>
                    <span className="tiny">{hit ? "✔ The plan is built for it" : `Beat it: ${TELLS[h.tell].plan}`}</span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
      <p className="tiny dim" style={{ marginBottom: 0 }}>
        The camp prepares for what the report says: a right line sharpens it, a wrong one sends it the wrong way, and the partners copy the kind of fighter it names. A wrong line sounds as sure as a right one; watching {he(opp) === "she" ? "her" : "his"} fights yourself can check it. A first read in the camp's first week, an update mid-camp, the final report in fight week.
      </p>
    </Panel>
  );
}

/** How the plan reads against him, how well the camp has drilled it, and on Very hard how readable you are. */
/**
 * The head coach's read of the fight (career/coachread.ts): the key to it, how sure he is, his
 * record, and the plan built on it. It can be wrong; nothing here says whether it is.
 */
export function CoachReadBox({ w, f, camp, onPlan }: { w: World; f: Fighter; camp: Camp; onPlan: (p: FightPlan) => void }) {
  const b = w.bouts[camp.bout];
  const r = b ? coachRead(w, f, b) : null;
  if (!r) return null;
  const hc = headCoachOf(w, f);
  const fc = w.career.fc[f.id];
  const rec = hc.own ? hc.own.reads : fc?.gymReads && fc.gymReads.gym === f.gym ? fc.gymReads : undefined;
  const against = goesAgainst(camp.plan, r.key);
  // Already built on it: planning around it again would change nothing.
  const built = JSON.stringify(planOnRead(camp.plan, r.key)) === JSON.stringify(camp.plan);
  return (
    <Panel title="The head coach's read" hint={rec && rec.right + rec.wrong > 0 ? `${r.by}: ${rec.right} right, ${rec.wrong} wrong so far` : r.by}>
      <p className="coach-read">
        <b>{SURE_SAY[r.sure]}:</b> {r.says}
      </p>
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn sm" disabled={built} onClick={() => onPlan(planOnRead(camp.plan, r.key))}>Plan around it</button>
        <span className={`tiny ${against ? "warn" : "dim"}`}>{against ? `Your plan goes against it: ${r.short}.` : "Coaches misread fights too: the better his Tactics, the less often."}</span>
      </div>
    </Panel>
  );
}

export function PlanRead({ w, f, opp, camp }: { w: World; f: Fighter; opp: Fighter; camp: Camp }) {
  const d = difficultyOf(w);
  // The habits as the camp believes them (the report's, true or not): the fit on screen is the camp's read, the fight the truth.
  const b = w.bouts[camp.bout];
  const fs: PlanFactor[] = [...tellFactors(camp.plan, b ? believedTells(w, f, opp, b) : []), ...planFactors(camp.plan, f.attrs, opp.attrs)];
  const s = fitScore(fs);
  const exact = d === "easy" || d === "normal";
  const list = d !== "veryhard";
  const sharp = sharpOf(camp);
  const fc = w.career.fc[f.id];
  const pred = predictability(fc?.planLog);
  const good = fs.filter((x) => x.good).slice(0, 4);
  const bad = fs.filter((x) => !x.good).slice(0, 4);
  return (
    <Panel title="The plan against him" hint={exact ? "the coaches' read, with all they know" : d === "hard" ? "the coaches' read, from what you've found" : "a feeling: on Very hard the numbers are yours to read"}>
      <div className="fit-head">
        <div>
          <div className="k">Fit</div>
          <div className={`v ${s >= 0.25 ? "good" : s <= -0.1 ? "bad" : ""}`}>{fitWord(s)}</div>
          {exact && <div className="fit-bar" aria-hidden="true"><i style={{ left: `${50 + s * 50}%` }} /></div>}
        </div>
        <div>
          <div className="k">Drilled</div>
          <div className="v">{sharpWord(sharp)}</div>
          <div className="fit-meter"><i style={{ width: `${Math.round(sharp * 100)}%` }} /></div>
        </div>
      </div>
      {list && (good.length > 0 || bad.length > 0) && (
        <div className="stack" style={{ gap: 4, marginTop: 10 }}>
          {good.map((x) => <div key={x.id} className="small good">✔ {forSex(x.text, opp)}</div>)}
          {bad.map((x) => <div key={x.id} className="small warn">! {forSex(x.text, opp)}</div>)}
        </div>
      )}
      <p className="tiny dim" style={{ marginBottom: 0 }}>
        A plan built for the opponent wins fights a style alone won't. The camp drills the plan week by week; a big change (another style, the wrestling turned round, a new target) costs much of that, most of all in fight week.
      </p>
      {assists(w).aiPrep && (
        <div className="plan-tape">
          <div className="spread small"><span className="dim">Your tape</span><b className={pred >= 0.6 ? "bad" : pred >= 0.4 ? "warn" : ""}>{fc?.planLog?.length ? `${Math.round(pred * 100)}% predictable` : "No fights on tape"}</b></div>
          <div className="tiny dim">{habitWords(fc?.planLog)}{pred >= 0.45 ? ` ${opp.surname}'s camp has watched it and is preparing for it: change things up.` : ""}</div>
          {tellsOf(f).length > 0 && <div className="tiny dim" style={{ marginTop: 4 }}>What they can find on {f.surname}: {forSex(tellsOf(f).map((t) => TELLS[t].text).join("; "), f)}.</div>}
        </div>
      )}
    </Panel>
  );
}

/** Under a finished bout: your plan's grade, if it was yours, and the tape to study either fighter. */
export function BoutStudy({ w, b }: { w: World; b: Bout }) {
  const [msg, setMsg] = useState<string | null>(null);
  const g = w.career.grades?.[b.id];
  const others = [b.a, b.b].map((id) => w.fighters[id]).filter((x): x is Fighter => !!x && !w.career.fighters.includes(x.id));
  const watched = others.every((x) => peekIntel(w, x.id)?.tapes.includes(b.id));
  const left = tapesLeft(w);
  const mine = w.career.fighters.find((id) => id === b.a || id === b.b);
  const opp = mine ? w.fighters[mine === b.a ? b.b : b.a] : undefined;
  const why = !!w.career.whys?.[b.id]?.length;
  if (!g && !others.length && !why) return null;
  return (
    <div className="bout-study">
      {g && (
        <div className="grade-card">
          <div className={`grade g-${g.grade}`}>{g.grade}</div>
          <div>
            <div className="k">The game plan · {fitWord(g.fit).toLowerCase()}{g.sheet ? ` · the report ${g.sheet.right} of ${g.sheet.of} right` : ""}</div>
            {g.worked.slice(0, 2).map((t) => <div key={t} className="small good">✔ {opp ? forSex(t, opp) : t}</div>)}
            {g.hurt.slice(0, 2).map((t) => <div key={t} className="small warn">! {opp ? forSex(t, opp) : t}</div>)}
            {g.missed.length > 0 && opp && <div className="small dim">Missed: {forSex(`he ${g.missed.map((t) => TELLS[t].text).join("; he ")}`, opp)}.</div>}
          </div>
        </div>
      )}
      <WhyCard w={w} b={b} />
      {others.length > 0 && (
        <div className="row">
          <button className="btn sm" disabled={watched || left <= 0} onClick={(e) => { e.stopPropagation(); const r = watchTape(w, b); if (!r.ok) setMsg(r.why ?? "Not now."); else { setMsg(r.found.length ? `Found: ${r.found.map((x) => `${w.fighters[x.id]?.surname} ${forSex(TELLS[x.tell].text, w.fighters[x.id])}`).join("; ")}.` : "Nothing new on this one."); changed(); } }}>{watched ? "Studied" : "Study this fight"}</button>
          <span className="tiny dim">{msg ?? `The film room: habits of ${others.map((x) => x.surname).join(" and ")} show on tape. ${left} ${left === 1 ? "tape" : "tapes"} left this week.`}</span>
        </div>
      )}
    </div>
  );
}
