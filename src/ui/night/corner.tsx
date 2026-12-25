// The minute between two rounds: the coach on the stool, what they saw and what to do about it, and
// what the minute goes on. Under it the whole plan, open to change, and the round in numbers.

import { clock } from "../../core/time";
import type { CornerFocus, FightSim } from "../../engine/sim";
import { forOpponent, SHOUT_BY_ID, type Shout } from "../../engine/plan";
import type { Bout, World } from "../../model/types";
import type { assists } from "../../career/difficulty";
import { roundSummary } from "../../world/report";
import { officialsFor, surnameOf } from "../../world/officials";
import { Fig } from "../art";
import { confirmBox, Panel } from "../components";
import { PlanEditor } from "../fight/plan";
import { GuideMark } from "../guide";
import { FightReport } from "../report";
import { Oct } from "../scene";
import type { Voice } from "../voice";
import { FightWin, PlayByPlay, ReadBody, type Rounds } from "./broadcast";

/** How a round went on the judges' cards from one side: 1 won, -1 lost, 0 even or not scored. */
const took = (sim: FightSim, i: 0 | 1): number => Math.sign((sim.cards[sim.round - 1] ?? []).reduce((a, c) => a + Math.sign(c[i] - c[1 - i]), 0));

/** The first thing the coach says: the round just over, how the fight stands, and how the two of them look. */
function stoolWords(sim: FightSim, mine: 0 | 1, told: boolean): string {
  const me = sim.s[mine];
  const o = sim.s[1 - mine as 0 | 1];
  const [he, him, his] = o.f.sex === "F" ? ["she", "her", "her"] : ["he", "him", "his"];
  const lead = sim.cards.length ? sim.scoreDiff(me) : 0;
  const left = sim.rounds - sim.round;
  const t = took(sim, mine);
  const odd = sim.round % 2 === 1;
  const out: string[] = [];
  if (sim.ot && sim.round === sim.scheduled) return "Level. They want one more round to split you. Everything you have left goes in this one.";
  out.push(t > 0 ? (odd ? "That one was yours." : "Good. That's another one for you.") : t < 0 ? (odd ? "That one got away from us." : `${he === "she" ? "She" : "He"} took that one.`) : "That one could go either way.");
  if (!told) {
    if (left === 1) out.push(lead > 0.5 ? "One round left and you're ahead: nothing silly." : lead < -0.5 ? "One round left and you're behind: I need a finish, or the biggest round of your life." : "One round left and it's level: win it and you win the fight.");
    else if (sim.round > 1) out.push(lead > 0.5 ? "You're ahead on my card." : lead < -0.5 ? "You're behind on my card." : "It's level on my card.");
  }
  if (me.sta < 35) out.push("Breathe first. In through the nose, slowly.");
  else if (o.sta < 55 && o.sta < me.sta - 18) out.push(`Look at ${him}: ${his} mouth is open and ${his} hands are low.`);
  else if (me.head < 50) out.push("You're taking too many clean ones.");
  else if (me.sta < 55) out.push("You're breathing hard. Listen while you do it.");
  return out.join(" ");
}

const FOCUS: { v: CornerFocus; label: string }[] = [
  { v: "recover", label: "Breathing" },
  { v: "cut", label: "The cut" },
  { v: "head", label: "Clear the head" },
  { v: "tactics", label: "Tactics" },
];

export function Stool({ sim, mine, rounds, coach, fighterMode, help, used, onUse, focus, setFocus, bell, onBell, onChange }: {
  sim: FightSim;
  mine: 0 | 1;
  rounds: Rounds;
  coach: Voice;
  fighterMode: boolean;
  help: ReturnType<typeof assists>;
  /** The notes already put in the plan. */
  used: string[];
  onUse: (sh: Shout, text: string) => void;
  focus: CornerFocus;
  setFocus: (f: CornerFocus) => void;
  bell: string;
  onBell: () => void;
  onChange: () => void;
}) {
  const me = sim.s[mine];
  const opp = sim.s[1 - mine as 0 | 1];
  const notes = sim.cornerNotes(mine);
  const r = rounds[sim.round - 1];
  const [x, y] = r ? (mine === 0 ? r : [r[1], r[0]]) : [undefined, undefined];
  const lead = sim.cards.length ? sim.scoreDiff(me) : 0;
  const cards = sim.cards[sim.round - 1]?.map(([a, b]) => `${a}-${b}`);
  const early = sim.round < (sim.rounds >= 5 ? 3 : 2);
  const auto = help.autoCorner && !fighterMode;
  const rec = me.n.recovery;
  const what: Record<CornerFocus, string> = {
    recover: `About ${Math.round(6 + 6 * rec)} points of gas back`,
    cut: me.cut > 0 ? "55% to close it a step" : "Nothing to work on yet",
    head: `About ${Math.round(4 + 3 * rec)} points of head back`,
    tactics: "A step ahead of their habits at the bell",
  };
  const v = (a: number, b: number) => `${a}–${b}`;
  const edge = (a: number, b: number, by = 0) => (a > b + by ? "good" : b > a + by ? "bad" : undefined);
  return (
    <div className="cc">
      <div className="cc-main">
        <div className="cc-say">
          <Oct initials={coach.initials} color={coach.color} size="lg" />
          <div>
            <p className="cc-who"><b>{coach.name}</b> between rounds</p>
            <p className="cc-w">{stoolWords(sim, mine, notes.some((n) => /on the cards|^You're ahead/.test(n.text)))}</p>
          </div>
        </div>
        {x && y && (
          <div className="figs">
            <Fig n={v(x.sigL, y.sigL)} k="Strikes this round" tone={edge(x.sigL, y.sigL, 2)} />
            <Fig n={v(x.tdL, y.tdL)} k="Takedowns" tone={edge(x.tdL, y.tdL)} />
            {(x.ctrl > 0 || y.ctrl > 0) && <Fig n={`${clock(x.ctrl)}–${clock(y.ctrl)}`} k="Control" tone={edge(x.ctrl, y.ctrl, 20)} />}
            {(x.kd > 0 || y.kd > 0) && <Fig n={v(x.kd, y.kd)} k="Knockdowns" tone={edge(x.kd, y.kd)} />}
            <Fig n={lead > 0.5 ? "Ahead" : lead < -0.5 ? "Behind" : "Close"} k="On the corner's card" tone={lead > 0.5 ? "good" : lead < -0.5 ? "bad" : undefined} />
          </div>
        )}
        <GuideMark at="corner" value={[focus, used.length, me.base]}>
          <div className="cc-notes" role="group" aria-label="What the corner sees">
            {!help.cornerTips && <p className="cc-tip">On this difficulty the corner tells you what it sees, not what to do: change the plan yourself.</p>}
            {notes.map((n, i) => {
              const does = n.shout && help.cornerTips ? forOpponent(SHOUT_BY_ID[n.shout].label, opp.f.sex).replace(/!$/, "") : null;
              const inn = used.includes(n.text);
              return does && !auto && !inn ? (
                <button key={i} type="button" onClick={() => onUse(n.shout!, n.text)}>
                  <span>{n.text}</span>
                  <small><b>Use it</b>{does}</small>
                </button>
              ) : (
                <p key={i} className={inn || (does && auto) ? "in" : undefined}>
                  <span>{n.text}</span>
                  {inn ? <small><b>In the plan</b>{does}</small> : does && auto ? <small><b>Goes in next round</b>{does}</small> : null}
                </p>
              );
            })}
          </div>
        </GuideMark>
        {me.cut >= 2 && <p className="cc-warn" role="status"><b>The doctor is looking.</b> {me.cut >= 3 ? "That cut is bad: the doctor could stop it right now, and another round of it likely will. Spend the minute on the cut." : "The cut is getting worse. The cutman needs the minute, or the doctor will be in next time."}</p>}
        {sim.canClaimFoul(mine) && <p className="cc-warn" role="status"><b>Fouled.</b> {early ? "It was accidental, so the rules give a way out: say it's no good, and the fight is a no contest. Fight on, and the foul is still in the body." : "It was accidental, and past halfway: say it's no good, and the judges' cards decide it now."}</p>}
      </div>
      <aside className="cc-side">
        <h3>Use the minute for</h3>
        <div role="radiogroup" aria-label="Use the minute for">
          {FOCUS.map((f) => (
            <button key={f.v} type="button" role="radio" title={f.v === "tactics" ? "The corner goes over what the other one keeps doing. A high fight IQ takes more of it in." : undefined} aria-checked={focus === f.v} className={focus === f.v ? "on" : undefined} onClick={() => setFocus(f.v)}>
              <b>{f.label}</b>
              <span>{what[f.v]}</span>
            </button>
          ))}
        </div>
        <div className="cc-go"><button className="btn primary lg" onClick={onBell}>{bell}</button></div>
        <div className="cc-out">
          {sim.canClaimFoul(mine) && (
            <button className="btn sm" onClick={() => void confirmBox({ title: "Tell the doctor it's no good?", body: early ? "It's too early for the cards: the fight ends as a no contest." : "The fight goes to the judges' cards: a technical decision.", ok: "It's no good", cancel: "Fight on" }).then((yes) => { if (yes) { sim.claimFoul(mine); onChange(); } })}>It's no good</button>
          )}
          {(me.head < 40 || me.cut >= 3 || lead <= -2) && (
            <button className="btn sm danger" onClick={() => void confirmBox({ title: fighterMode ? "Stop the fight?" : "Throw in the towel?", body: "It goes in the books as a TKO loss, a corner stoppage.", ok: fighterMode ? "Stop the fight" : "Throw it in", cancel: "Fight on", danger: true }).then((yes) => { if (yes) { sim.towel(mine); onChange(); } })} title="Stop the fight from the corner: a TKO loss, and a fighter who lives to fight again.">{fighterMode ? "Stop the fight" : "Throw in the towel"}</button>
          )}
        </div>
      </aside>
      {r && <p className="cc-sum">{roundSummary(sim.s[0].f, sim.s[1].f, r, cards)}</p>}
    </div>
  );
}

/** Under the stool: the plan to change, the guards, and the fight so far. */
export function StoolMore({ w, b, sim, mine, rounds, rcards, onChange }: { w: World; b: Bout; sim: FightSim; mine: 0 | 1; rounds: Rounds; rcards: string[][]; onChange: () => void }) {
  const me = sim.s[mine];
  return (
    <div className="stack">
      <PlanEditor plan={me.base} me={me.f} onChange={(p) => { sim.setPlan(mine, p); onChange(); }} />
      <div className="kb-cols even">
        <Panel title="The read" hint="Where each fighter is guarding. The guard follows what they get hit with.">
          <ReadBody sim={sim} mine={mine} />
        </Panel>
        <Panel title="The chance to win" hint="From the line, the cards and the state of both fighters">
          <FightWin sim={sim} height={150} />
        </Panel>
      </div>
      {rounds.length > 0 && (
        <FightReport data={{ a: sim.s[0].f, b: sim.s[1].f, rounds, rcards, jt: sim.judgeLeanings(), jn: officialsFor(w, b)?.judges.map((j) => surnameOf(j.name)), roundSec: sim.roundSec, ot: sim.ot && sim.round > sim.scheduled }} title="The fight so far" moments={false} />
      )}
      <PlayByPlay log={sim.log} live={false} roundSec={sim.roundSec} />
    </div>
  );
}
