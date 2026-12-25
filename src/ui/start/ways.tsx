// New career's first screen: the four ways in on the stage, and the rules of the career under it.

import { useState } from "react";
import { DIFFICULTY_DESC, DIFFICULTY_NAMES, type Difficulty } from "../../career/difficulty";
import { CHALLENGES, type ChallengeId } from "../../career/modes";
import { plural } from "../../core/util";
import { Modal, Panel, Seg, radioKeys, rovingTab } from "../components";
import { DifficultyTable } from "../settings/difficulty";
import { MakeBar, MakeFoot, Picks, type Crumb } from "./frame";

export type Way = "door" | "hand" | "real" | "agency";

const WAYS: { v: Way; t: string; d: string }[] = [
  { v: "door", t: "Walk into a gym", d: "A coach asks, you answer, and the fighter comes out of the talk. A dozen questions, and nothing you can't change afterwards." },
  { v: "hand", t: "Build a fighter", d: "Every choice by hand: name, home town, body, background, styles, talent. Start as an amateur, on a pro debut or as a regional prospect." },
  { v: "real", t: "Take over a pro", d: "Anybody on the UFC or PFL roster of late 2026 (the PFL becomes MVP on 1 January 2027), or KSW's best: their record, ranking, contract and rivals." },
  { v: "agency", t: "Run an agency", d: "Sign clients for a share of their purses, negotiate their deals, plan their camps, and build a stable of champions." },
];
export const WAY_ORDER = WAYS.map((x) => x.v);
const NEXT: Record<Way, string> = { door: "Open the door", hand: "Who", real: "Whose career", agency: "Your agency" };

/** What a new career starts with on each difficulty, besides the help and the levers (world/create.ts). */
const START_ROWS: { k: string; v: Record<Difficulty, string> }[] = [
  { k: "Money at the start", v: { easy: "+80%", normal: "-", hard: "-40%", veryhard: "-55%" } },
  { k: "A made fighter's potential", v: { easy: "+3", normal: "-", hard: "-3", veryhard: "-5" } },
  { k: "Moving points between attributes", v: { easy: "Yes, before the start", normal: "No", hard: "No", veryhard: "No" } },
];
const LEVELS = Object.keys(DIFFICULTY_NAMES) as Difficulty[];

export function Ways({ way, setWay, difficulty, setDifficulty, challenge, setChallenge, guide, setGuide, db, crumbs, out, onNext, busy }: {
  way: Way;
  setWay: (w: Way) => void;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  challenge: ChallengeId;
  setChallenge: (c: ChallengeId) => void;
  guide: boolean;
  setGuide: (g: boolean) => void;
  /** Your own database, when the editor has made one. */
  db?: { use: "official" | "mine"; set: (v: "official" | "mine") => void; fighters: number; gyms: number };
  crumbs: Crumb[];
  out: { label: string; go: () => void };
  onNext: () => void;
  busy?: boolean;
}) {
  const [table, setTable] = useState(false);
  const made = way === "door" || way === "hand";
  const ch = CHALLENGES.find((c) => c.v === challenge) ?? CHALLENGES[0];
  const cur = WAYS.find((x) => x.v === way)!;
  return (
    <div className="mk">
      <section className="band mk-stage">
        <div className="wrap">
          <MakeBar crumbs={crumbs} out={out} logo />
          <h1 className="mk-q">How does it start?</h1>
          <div className="mk-ways" role="radiogroup" aria-label="How does it start?" onKeyDown={(e) => radioKeys(e, WAY_ORDER, setWay)}>
            {WAYS.map((x) => (
              <button key={x.v} type="button" role="radio" aria-checked={x.v === way} tabIndex={rovingTab(WAY_ORDER, way, x.v)} className={x.v === way ? "on" : ""} onClick={() => setWay(x.v)} onDoubleClick={onNext}>
                <b>{x.t}</b>
                <span>{x.d}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="wrap page-body mk-body">
        <div className={`mk-rules${made ? "" : " solo"}`}>
          <Panel title="How hard" hint={DIFFICULTY_DESC[difficulty]}>
            <Picks label="Difficulty" cols={4} value={difficulty} onChange={setDifficulty} options={LEVELS.map((d) => ({ v: d, label: DIFFICULTY_NAMES[d] }))} />
            <p className="mk-note">Change it later in Settings; it counts from the next camp. <button type="button" className="textlink" onClick={() => setTable(true)}>Compare all four, line by line</button></p>
            <label className="switch">
              <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} />
              {way === "agency" ? (
                <span><b>Guided first weeks.</b> Your assistant walks you through it on the pages themselves: signing a prospect, a client's first offer, the fight plan and the night.</span>
              ) : (
                <span><b>Guided first camp.</b> A first fight is offered on day one, and your coach walks you through it on the pages themselves: the offer, the camp, the night, the purse.</span>
              )}
            </label>
            {db && (
              <div className="mk-db">
                <Seg value={db.use} onChange={db.set} options={[{ v: "official", label: "Official database" }, { v: "mine", label: "My database" }]} />
                <span>{db.use === "mine" ? `With your changes from the Editor: ${plural(db.fighters, "fighter")}, ${plural(db.gyms, "gym")}.` : "The real fighters and gyms, without your changes."}</span>
              </div>
            )}
          </Panel>
          {made && (
            <Panel title="A challenge" hint={ch.what}>
              <Picks label="Challenge" cols={4} value={challenge} onChange={setChallenge} options={CHALLENGES.map((c) => ({ v: c.v, label: c.label }))} />
              <dl className="mk-ch" key={ch.v}>
                <div><dt>Goal</dt><dd>{ch.goal}</dd></div>
                <div><dt>Rules</dt><dd>{ch.rules.map((r) => <p key={r}>{r}</p>)}</dd></div>
                <div><dt>Start</dt><dd>{ch.start}</dd></div>
                <div><dt>Tip</dt><dd>{ch.tip}</dd></div>
              </dl>
            </Panel>
          )}
        </div>
      </div>
      <MakeFoot who={cur.t} say={`${DIFFICULTY_NAMES[difficulty]}${made && challenge !== "none" ? `, ${ch.label.toLowerCase()}` : ""}${guide ? ", with the guide" : ""}`} next={{ label: "Next", to: NEXT[way], go: onNext }} busy={busy} />
      {table && <Modal title="What each difficulty changes" wide onClose={() => setTable(false)}><DifficultyTable now={difficulty} start={START_ROWS} /><p className="mk-note">Close decisions are judged fairly on every difficulty.</p></Modal>}
    </div>
  );
}
