// The body: the walking weight against the limit and what the frame carries, a move of weight either
// way with what it gives up and who would be first, and how long the prime lasts.

import { wordsFor } from "../../career/clientwords";
import { askFirst, askMove, canAsk, canMove, frameRange, moveAfterFight, moveCase, moveDivision, moveOutlook, sizeAt, STAY_OFF, walkRange } from "../../career/moves";
import { awayText, boutLimit, cutWord, limitText, noCut, weightText } from "../../career/shortnotice";
import { ageAt, fmtDate } from "../../core/time";
import { lowerStart, plural, WithA } from "../../core/util";
import { heavyTrade } from "../../data/body";
import { DIVISIONS, neighbourDivisions, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, the, The } from "../../data/promotions";
import type { Fighter, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { CLOCKS, longevityFactors } from "../../world/bodyclock";
import { beltsOf } from "../../world/core";
import { primeWindow } from "../../world/development";
import { InjuryCard } from "../advice";
import { Fig } from "../art";
import { confirmBox, Panel, Range } from "../components";
import { PrimeChart } from "../primechart";
import type { StageText } from "../stage";
import type { Trained } from "./week";

const cutOf = (f: Fighter) => ((f.walk - DIVISIONS[f.div].limit) / f.walk) * 100;
const lb = (x: number) => Math.round(x * 10) / 10;

export function bodyStage({ w, f }: Trained): StageText {
  const d = DIVISIONS[f.div];
  const cut = cutOf(f);
  const [from, to] = primeWindow(f);
  const age = Math.floor(ageAt(f.birth, w.day));
  return {
    eyebrow: <><span>{d.name}, {limitText(f.div)}</span>{f.injury && f.injury.until > w.day && <span className="tag red">Out: {f.injury.name}</span>}</>,
    first: "Walking around at",
    title: <>{f.walk} lb</>,
    who: "The scale",
    say: `${cut > 0 ? `${WithA(`${cut.toFixed(1)}%`)} cut to ${d.limit}: ${cutWord(cut).text === "normal" ? "a normal one" : cutWord(cut).text === "easy" ? "an easy one" : "a hard one"}, with ${lb(f.walk - d.limit)} lb to lose for the scale.` : f.div === "HW" ? "Nothing to cut: a heavyweight fights at what the scale says." : "Nothing to cut: under the limit already."} ${age < from ? `The prime is ${plural(from - age, "year")} away.` : age <= to ? "The prime is now." : "The prime is behind."}`,
    figs: (
      <>
        <Fig n={f.fatigue} k="Fatigue" tone={f.fatigue > 70 ? "bad" : undefined} />
        <Fig n={f.sharp} k="Sharpness" />
        <Fig n={`${from}–${to}`} k={`The prime; ${age} now`} />
        <Fig n={`${f.pers.professionalism}/20`} k="Professionalism" />
      </>
    ),
    right: <WeightLine w={w} f={f} />,
  };
}

/** The scale from the lightest walking weight to the heaviest: the limit, the frame, where the weight is and where it's going. */
function WeightLine({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  const d = DIVISIONS[f.div];
  const [min, max] = walkRange(f.div);
  const frame = frameRange(f, ageAt(f.birth, w.day));
  const target = fc?.walkTarget ?? f.walk;
  const lo = Math.min(d.limit, min, f.walk) - 1;
  const hi = Math.max(max, f.walk, frame.hi) + 1;
  const at = (x: number) => `${((Math.max(lo, Math.min(hi, x)) - lo) / (hi - lo)) * 100}%`;
  const say = wordsFor(w, f);
  // A heavyweight can be anything in the class: what the weight does is what there is to choose.
  const heavy = f.div === "HW";
  const months = Math.max(1, Math.round(Math.abs(target - f.walk) / (target > f.walk ? 1.5 : 2.5)));
  const trade = heavy && target !== f.walk ? heavyTrade(target - f.walk) : "";
  return (
    <div className="wgt">
      <div className="wgt-line" aria-hidden="true">
        <u style={{ left: at(frame.lo), right: `calc(100% - ${at(frame.hi)})` }}><span>The frame carries {frame.lo} to {frame.hi}</span></u>
        <i className="limit" style={{ left: at(d.limit) }}><span>{d.limit} limit</span></i>
        <i className="now" style={{ left: at(f.walk) }}><span>{f.walk} now</span></i>
        {target !== f.walk && <i className="to" style={{ left: at(target) }} />}
      </div>
      <label className="wgt-set">
        <span>Walking weight target</span>
        <Range min={min} max={max} value={target} onChange={(v) => { if (fc) { fc.walkTarget = v; changed(); } }} label="Walking weight target" />
        <b>{target} lb</b>
      </label>
      <p>
        {heavy && target !== f.walk ? `${plural(months, "month")} to ${target} lb${target > d.limit ? `, with ${lb(target - d.limit)} lb to cut for the scale` : ""}.${trade ? ` It brings ${trade}.` : ""}` : heavy ? "Holding the weight. A heavyweight can be anything from 206 lb up: lighter is quicker feet and a deeper tank, heavier is strength, power and a better chin. Only past 265 is there a cut." : target > f.walk ? `${plural(Math.max(1, Math.round((target - f.walk) / 1.5)), "month")} of bulking, about 1.5 lb a month and a little strength with it.` : target < f.walk ? `${plural(Math.max(1, Math.round((f.walk - target) / 2.5)), "month")} of slimming down, about 2.5 lb a month: a lighter cut, and a move down comes closer.` : "Holding the weight. Bulking adds about 1.5 lb a month and a little strength; slimming down takes off about 2.5 lb a month and makes the cut easier."}{" "}
        {target > frame.hi ? <b className="warn">Past {frame.hi} lb the weight comes on slowly and costs speed and cardio.</b> : target < frame.lo ? <b className="warn">Under {frame.lo} lb the body is drying out: strength, chin and recovery pay.</b> : "Inside the frame, neither costs anything extra."}
        {sizeAt(f, f.div).kind === "small" && <b className="warn"> {say(`Small for ${d.name.toLowerCase()} at ${f.walk} lb: bigger opponents have the edge in strength and power.`)}</b>}
      </p>
    </div>
  );
}

function WeightPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  const nb = neighbourDivisions(f.div);
  // At the UFC or the PFL a move is the promotion's call: the fighter asks, the matchmaker answers.
  const ask = askFirst(f);
  const them = f.promo ? the(f.promo) : "";
  const Them = f.promo ? The(f.promo) : "";
  // A champion of two weights has nothing to ask: moving to the other belt keeps that one.
  const held = beltsOf(w, f);
  const say = wordsFor(w, f);
  const move = async (to: DivisionId) => {
    if (held.includes(to)) {
      const [keep, drop] = [DIVISIONS[to].name.toLowerCase(), DIVISIONS[f.div].name.toLowerCase()];
      const chk = canMove(w, f, to);
      if (!chk.ok) return toast(chk.why, "bad");
      if (!(await confirmBox({ title: `Keep the ${keep} belt?`, body: `${f.surname} fights at ${keep} from now on, with the belt held there. The ${drop} title is given up.`, ok: `Keep the ${keep} belt`, danger: true }))) return;
      toast(moveDivision(w, f, to), "good");
      return changed();
    }
    const chk = ask ? canAsk(w, f, to) : canMove(w, f, to);
    if (!chk.ok) return toast(chk.why, "bad");
    if (chk.vacates && !(await confirmBox({ title: "Give up the belt?", body: `Moving to ${DIVISIONS[to].name.toLowerCase()} vacates the ${DIVISIONS[f.div].name.toLowerCase()} title${ask ? `, if ${them} agrees` : ""}.`, ok: ask ? "Ask anyway" : "Move and vacate", danger: true }))) return;
    toast(ask ? askMove(w, f, to) : moveDivision(w, f, to), "good");
    changed();
  };
  const pending = fc?.weightAsk && fc.weightAsk.outcome === undefined ? fc.weightAsk : null;
  // The booked fight can be at another weight than this one (a spot a division up, a catchweight): said here too.
  const b = f.booked ? w.bouts[f.booked] : undefined;
  const next = b && b.status === "booked" && !b.pending && (b.limit || b.div !== f.div) ? b : null;
  const ranked = !!f.promo && PROMOTIONS[f.promo].rankSize > 0;
  const last = ask && !pending ? fc?.weightAsk : undefined;
  return (
    <Panel title="Weight class" hint={`${DIVISIONS[f.div].name}, and what a move would bring`}>
      {next && (
        <p className="notice warn">
          The next fight is {next.limit ? `at a ${weightText(next)}` : `at ${DIVISIONS[next.div].name.toLowerCase()} (${boutLimit(next)} lb), ${awayText(f, next.div)}`}:{" "}
          {noCut(f, boutLimit(next)) ? `nothing to cut from ${f.walk} lb.` : `${lb(f.walk - boutLimit(next))} lb to cut.`}
        </p>
      )}
      <div className="wgt-mv">
        {([["down", nb.down], ["up", nb.up]] as const).map(([way, to]) => {
          if (!to) return null;
          const can = canMove(w, f, to);
          const may = ask && !held.includes(to) ? canAsk(w, f, to) : can;
          // A booked fight only puts a move off: what it would bring still stands.
          const o = ranked && (can.ok || moveAfterFight(w, f, to)) ? moveOutlook(w, f, to) : null;
          const c = o && ask && !held.includes(to) ? moveCase(w, f, to) : null;
          const name = DIVISIONS[to].name.replace("Women's ", "");
          return (
            <div key={to}>
              <h4>{way === "down" ? "Down" : "Up"} to {name.toLowerCase()} <span>{DIVISIONS[to].limit} lb</span></h4>
              {!can.ok && <p className="warn">{can.why}</p>}
              {o && (
                <ul>
                  {o.gives.map((g) => <li key={g}>Gives up: {lowerStart(g)}</li>)}
                  {o.size && <li>{say(o.size)}</li>}
                  <li>{say(o.ranks)}</li>
                  <li>If it were today, the first fight: <b>{say(o.first)}</b></li>
                  {c && <li>{Them} is likely to say <b className={c.verdict === "yes" ? "good" : c.verdict === "prove" ? "warn" : "bad"}>{c.verdict === "yes" ? "yes" : c.verdict === "prove" ? "yes, after a test" : "no"}</b> ({c.score} of 100{c.reasons[0] ? `: ${c.reasons[0].text.toLowerCase()}` : ""})</li>}
                </ul>
              )}
              <button type="button" className="btn sm" disabled={!!pending || !may.ok} onClick={() => void move(to)}>{held.includes(to) ? `Keep the belt at ${name.toLowerCase()}` : ask ? `Ask ${them}` : `Move ${way}`}</button>
            </div>
          );
        })}
      </div>
      {pending && <p className="small">Asked {them} about {DIVISIONS[pending.to].name.toLowerCase()}: the answer comes by {fmtDate(pending.due)}.</p>}
      {last?.outcome === "no" && w.day < last.day + 90 && <p className="small warn">{Them} said no on {fmtDate(last.day)}: ask again from {fmtDate(last.day + 90)}.</p>}
      {last?.outcome === "stay" && w.day < last.day + STAY_OFF && <p className="small muted">Stayed here on {fmtDate(last.day)} when {them} named a first fight at {DIVISIONS[last.to].name.toLowerCase()}: the matchmaker talks about it again from {fmtDate(last.day + STAY_OFF)}.</p>}
    </Panel>
  );
}

/** The body clock and what the fighter's life is doing to the prime. */
function Longevity({ w, f }: { w: World; f: Fighter }) {
  const clock = CLOCKS[f.hid.aging] ?? CLOCKS.normal;
  const age = ageAt(f.birth, w.day);
  const factors = longevityFactors(w, f);
  const total = factors.reduce((a, x) => a + x.years, 0);
  const years = (x: number) => `${x > 0 ? "+" : "−"}${Math.abs(x).toFixed(1)}`;
  return (
    <Panel title="Longevity" hint={clock.name}>
      <div className="lgv-in">
      <div>
        <p>{clock.desc}</p>
        <PrimeChart f={f} age={age} />
      </div>
      <div>
      {factors.length > 0 ? (
        <ul className="lgv">
          {factors.map((x) => <li key={x.label}><span>{x.label}</span><b className={x.years < 0 ? "bad" : "good"}>{years(x.years)} years</b></li>)}
          <li className="sum"><span>Together, the prime moves</span><b className={total < 0 ? "bad" : total > 0 ? "good" : undefined}>{Math.abs(total) < 0.05 ? "Nowhere" : `${Math.abs(total).toFixed(1)} years ${total < 0 ? "earlier" : "later"}`}</b></li>
        </ul>
      ) : (
        <p className="small muted">Nothing is moving the prime yet.</p>
      )}
      <p className="small muted">Knockouts, brutal cuts and weeks overtrained bring the fade forward; a nutritionist, a strength coach and good habits push it back. Wars wear the body too: a hard career fades faster.</p>
      </div>
      </div>
    </Panel>
  );
}

export function BodyTab({ w, f }: Trained) {
  return (
    <div className="stack">
      {f.injury && f.injury.until > w.day && <InjuryCard w={w} f={f} />}
      <WeightPanel w={w} f={f} />
      <Longevity w={w} f={f} />
    </div>
  );
}
