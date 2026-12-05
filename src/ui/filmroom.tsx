// The study side of a fight camp: the film room, the scouting sheet and how the plan reads
// against him. How much of it the coaches do for you depends on the difficulty.
import { useState } from "react";
import type { Bout, Camp, Fighter, World } from "../model/types";
import { fmtDate } from "../core/time";
import { changed } from "../state/store";
import { Panel, Seg } from "./components";
import { Link } from "./router";
import { fullName } from "../world/core";
import { assists, difficultyOf, studyGame } from "../career/difficulty";
import {
  APPROACH_NAMES, TYPE_NAMES, WEAK_NAMES, habitWords, knownTells, peekIntel, predictability, sharpOf, sharpWord, sheetFor, tapesLeft, tapesOf, watchReel, watchTape,
  type Approach, type FighterType, type WeakSpot,
} from "../career/intel";
import { TELLS, fitScore, fitWord, planFactors, tellFactors, tellsOf, type PlanFactor, type TellId } from "../engine/planfit";
import type { FightPlan } from "../engine/plan";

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
export function FilmRoom({ w, opp, plan }: { w: World; opp: Fighter; plan: FightPlan }) {
  const [msg, setMsg] = useState<string | null>(null);
  const left = tapesLeft(w);
  const study = studyGame(w);
  const known = knownTells(w, opp);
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
          ? `Nobody hands you ${opp.surname}'s habits on this difficulty: watch the fights to find them. Each habit shows in about half of them.`
          : `The coaches have ${opp.surname}'s habits on file. Tape still helps: every fight watched adds to the camp's study.`}
        {" "}A habit counts for more with a smart fighter: high fight IQ makes the most of it on the night.
      </p>
      <div className="stack" style={{ gap: 6, margin: "8px 0 12px" }}>
        {known.length === 0 && <div className="small dim">{study ? "No habits found yet." : `No habits worth noting: ${he(opp)} is a hard fighter to read.`}</div>}
        {known.map((t) => {
          const hit = TELLS[t].beats(plan);
          return (
            <div key={t} className={`tell-row${hit ? " hit" : ""}`}>
              <b>{forSex(`${opp.surname} ${TELLS[t].text}`, opp)}</b>
              <span className="tiny">{hit ? "✔ The plan is built for it" : `Beat it: ${TELLS[t].plan}`}</span>
            </div>
          );
        })}
      </div>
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

/** Hard and Very hard: read him yourself. The camp prepares for what's written here. */
export function ScoutSheet({ w, opp, b }: { w: World; opp: Fighter; b: Bout }) {
  if (!studyGame(w)) return null;
  const sh = sheetFor(w, opp, b);
  const set = <K extends "type" | "approach" | "weak" | "fades">(k: K, v: (typeof sh)[K]) => { sh[k] = v; changed(); };
  const vh = difficultyOf(w) === "veryhard";
  return (
    <Panel title="Scouting sheet" hint="Your read: the camp prepares for it">
      <p className="small dim" style={{ marginTop: 0 }}>Fill it in from the tape and the numbers. Right answers sharpen the camp, wrong ones send it the wrong way{vh ? ", twice as hard on Very hard" : ""}. A wrong kind of fighter also wastes the partners who copy {opp.surname}.</p>
      <div className="stack" style={{ gap: 10 }}>
        <div><div className="small dim" style={{ marginBottom: 4 }}>What kind of fighter</div><Seg<FighterType | "">  value={sh.type ?? ""} onChange={(v) => set("type", v || undefined)} options={(Object.keys(TYPE_NAMES) as FighterType[]).map((k) => ({ v: k, label: TYPE_NAMES[k] }))} /></div>
        <div><div className="small dim" style={{ marginBottom: 4 }}>How {he(opp)} fights</div><Seg<Approach | ""> value={sh.approach ?? ""} onChange={(v) => set("approach", v || undefined)} options={(Object.keys(APPROACH_NAMES) as Approach[]).map((k) => ({ v: k, label: APPROACH_NAMES[k].split(",")[0] }))} /></div>
        <div><div className="small dim" style={{ marginBottom: 4 }}>The weak spot</div><Seg<WeakSpot | ""> value={sh.weak ?? ""} onChange={(v) => set("weak", v || undefined)} options={(Object.keys(WEAK_NAMES) as WeakSpot[]).map((k) => ({ v: k, label: forSex(WEAK_NAMES[k], opp) }))} /></div>
        <div><div className="small dim" style={{ marginBottom: 4 }}>Does {he(opp)} fade late?</div><Seg<"y" | "n" | ""> value={sh.fades === undefined ? "" : sh.fades ? "y" : "n"} onChange={(v) => set("fades", v === "" ? undefined : v === "y")} options={[{ v: "y", label: "Yes" }, { v: "n", label: "No" }]} /></div>
      </div>
    </Panel>
  );
}

/** How the plan reads against him, how well the camp has drilled it, and on Very hard how readable you are. */
export function PlanRead({ w, f, opp, camp }: { w: World; f: Fighter; opp: Fighter; camp: Camp }) {
  const d = difficultyOf(w);
  const fs: PlanFactor[] = [...tellFactors(camp.plan, knownTells(w, opp)), ...planFactors(camp.plan, f.attrs, opp.attrs)];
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
  if (!g && !others.length) return null;
  return (
    <div className="bout-study">
      {g && (
        <div className="grade-card">
          <div className={`grade g-${g.grade}`}>{g.grade}</div>
          <div>
            <div className="k">The game plan · {fitWord(g.fit).toLowerCase()}{g.sheet ? ` · scouting sheet ${g.sheet.right} of ${g.sheet.of}` : ""}</div>
            {g.worked.slice(0, 2).map((t) => <div key={t} className="small good">✔ {opp ? forSex(t, opp) : t}</div>)}
            {g.hurt.slice(0, 2).map((t) => <div key={t} className="small warn">! {opp ? forSex(t, opp) : t}</div>)}
            {g.missed.length > 0 && opp && <div className="small dim">Missed: {forSex(`he ${g.missed.map((t) => TELLS[t].text).join("; he ")}`, opp)}.</div>}
          </div>
        </div>
      )}
      {others.length > 0 && (
        <div className="row">
          <button className="btn sm" disabled={watched || left <= 0} onClick={(e) => { e.stopPropagation(); const r = watchTape(w, b); if (!r.ok) setMsg(r.why ?? "Not now."); else { setMsg(r.found.length ? `Found: ${r.found.map((x) => `${w.fighters[x.id]?.surname} ${forSex(TELLS[x.tell].text, w.fighters[x.id])}`).join("; ")}.` : "Nothing new on this one."); changed(); } }}>{watched ? "Studied" : "Study this fight"}</button>
          <span className="tiny dim">{msg ?? `The film room: habits of ${others.map((x) => x.surname).join(" and ")} show on tape. ${left} ${left === 1 ? "tape" : "tapes"} left this week.`}</span>
        </div>
      )}
    </div>
  );
}
