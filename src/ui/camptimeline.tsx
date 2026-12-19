// The camp tab (roadmap item 12, team-and-camp.md stage 4): the weeks from the signing to the fight,
// readiness part by part, now and on the night, and the team's warnings with their fixes. The sums
// are in career/campline.ts; this is how they read.

import type { Bout, Camp, Fighter, World } from "../model/types";
import { fmtShort } from "../core/time";
import { changed, toast } from "../state/store";
import { go, Link } from "./router";
import { Panel } from "./components";
import { campWarnings, readiness, PHASE_HELP, PHASE_NAMES, type CampLine, type FixAct } from "../career/campline";
import { CUT_NAMES, prepText } from "../career/camp";
import { INTENSITY_NAMES, templatePlan } from "../career/training";
import { sharpOf, sharpWord } from "../career/intel";
import { boutLimit, cutWord, noCut } from "../career/shortnotice";
import { cornerOf, STAFF_ROLES } from "../career/staff";
import { staffName } from "../career/people";
import { trustOf, trustWord } from "../career/trust";
import { bestFly, chooseFly, tripOf } from "../career/trip";

/** A part of readiness in points (the fight's -1..1 as -100..100). */
const pts = (v: number) => {
  const n = Math.round(v * 100);
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
};
const toneOf = (v: number) => (v > 0.02 ? "good" : v < -0.02 ? "bad" : "");
const trainingPath = (w: World, f: Fighter) => (w.career.fighters.length > 1 ? `/training/${f.id}` : "/training");

/** The weeks written by hand, from a set week: the camp's, or the taper. */
function setWeeks(w: World, f: Fighter, t: "camp" | "taper") {
  const fc = w.career.fc[f.id];
  const p = templatePlan(t);
  fc.plan = { ...fc.plan, week: p.week, intensity: p.intensity, template: "custom", custom: true };
  changed();
}

function toCoach(w: World, f: Fighter) {
  const fc = w.career.fc[f.id];
  fc.plan = { ...fc.plan, custom: false };
  changed();
}

/** A warning's fix, made on the spot, or the page that makes it; `tape` is the opponent's, by the one who asks. */
export function fixWarning(w: World, f: Fighter, act: FixAct, onTape: () => void) {
  const camp = w.career.fc[f.id]?.camp;
  if (act === "early") {
    if (camp) camp.cut = "early";
    changed();
  } else if (act === "coach") toCoach(w, f);
  else if (act === "fly") {
    // The early flight the warning names (career/trip.ts).
    const b = camp ? w.bouts[camp.bout] : undefined;
    const t = b ? tripOf(w, f, b) : null;
    if (b && t) toast(chooseFly(w, f, b, bestFly(t, b.day - w.day)), "good");
    changed();
  } else if (act === "campweek") setWeeks(w, f, "camp");
  else if (act === "train") go(trainingPath(w, f));
  else if (act === "team") go("/team");
  else onTape();
}

/** One cell a week: the phase, the sparring, how it went or would go, what arrives. */
export function CampTimeline({ w, f, b, line }: { w: World; f: Fighter; b: Bout; line: CampLine }) {
  const custom = !!w.career.fc[f.id].plan.custom;
  const days = b.day - w.day;
  const total = line.weeks.length;
  return (
    <Panel
      title="The camp, week by week"
      hint={`${total} ${total === 1 ? "week" : "weeks"} · ${days <= 0 ? "fight night" : `${days} ${days === 1 ? "day" : "days"} to go`} · ${custom ? "weeks written by hand" : "the coach runs the weeks"}`}
      acts={
        custom ? (
          <span className="row tight">
            <button className="btn sm" onClick={() => setWeeks(w, f, "camp")}>Use the camp week</button>
            <button className="btn sm" onClick={() => setWeeks(w, f, "taper")}>Taper</button>
            <button className="btn sm" onClick={() => toCoach(w, f)}>Hand them to the coach</button>
          </span>
        ) : (
          <Link to={trainingPath(w, f)} className="btn sm">The week in Training</Link>
        )
      }
    >
      <div className="cl-row" role="list">
        {line.weeks.map((c) => (
          <div key={c.n} role="listitem" className={`cl-wk ${c.phase} ${c.state}`} title={PHASE_HELP[c.phase]}>
            {c.state === "now" && <span className="cl-now">This week</span>}
            <div className="cl-wk-h">
              <b>Week {c.n}</b>
              <span>{fmtShort(c.day)}</span>
            </div>
            <div className="cl-wk-ph">{PHASE_NAMES[c.phase]}</div>
            <div className="cl-wk-load">
              {c.spar === null ? (
                <span className="dim">Not logged</span>
              ) : (
                <>
                  <span className="cl-dots" aria-hidden="true">{c.spar ? "●".repeat(Math.min(c.spar, 6)) : "○"}</span>
                  <span>
                    {c.spar ? `${c.spar} sparring` : "No sparring"}
                    {c.intensity !== null ? ` · ${INTENSITY_NAMES[c.intensity].toLowerCase()}` : ""}
                  </span>
                </>
              )}
            </div>
            <div className="cl-wk-n">
              {c.fatigue === null ? (
                <span className="dim">—</span>
              ) : (
                <>
                  <span>Fatigue</span>
                  <b className={c.fatigue > 60 ? "bad" : c.fatigue > 45 ? "warn" : ""} title={c.fatigue > 60 ? "Too tired" : c.fatigue > 45 ? "Tired" : undefined}>{c.fatigue > 45 && <i className="hi-mark">!</i>}{c.fatigue}</b>
                  <span>Sharp</span>
                  <b>{c.sharp}</b>
                </>
              )}
            </div>
            {c.arrives.length > 0 && (
              <div className="cl-wk-tags">
                {c.arrives.map((a) => (
                  <span key={a} className={a.startsWith("Hurt") ? "hurt" : undefined}>{a}</span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="tiny dim" style={{ marginBottom: 0 }}>
        Weeks done as they went; the coming weeks as {custom ? "the weeks you've written" : "the coach will run them"} would leave the fatigue and sharpness after each. Short notice squeezes it to fight week and a quick read.
      </p>
    </Panel>
  );
}

/** Where the gauge sits: -0.75..0.75 across the track, the five words in five equal bands. */
const at = (v: number) => `${((Math.max(-0.75, Math.min(0.75, v)) + 0.75) / 1.5) * 100}%`;

/** Readiness on the night, part by part: the numbers the fight reads, now and as they'd stand. */
export function ReadinessPanel({ w, f, b, camp, line }: { w: World; f: Fighter; b: Bout; camp: Camp; line: CampLine }) {
  const r = readiness(w, f, b, line);
  const limit = boutLimit(b);
  const cut = ((f.walk - limit) / f.walk) * 100;
  const bare = noCut(f, limit);
  return (
    <Panel title="Readiness" hint={`On the night: ${prepText(r.night).toLowerCase()}`}>
      <div className="rd-gauge" role="img" aria-label={`Readiness now: ${prepText(r.now)}. On the night: ${prepText(r.night)}.`}>
        <div className="rd-track">
          <i className="z0" />
          <i className="z1" />
          <i className="z2" />
          <i className="z3" />
          <i className="z4" />
        </div>
        <span className="rd-mark now" style={{ left: at(r.now) }} title={`Now: ${prepText(r.now)}`} />
        <span className="rd-mark night" style={{ left: at(r.night) }} title={`On the night: ${prepText(r.night)}`} />
      </div>
      <div className="rd-legend tiny">
        <span>Badly underprepared</span>
        <span>Ready</span>
        <span>Peaking</span>
      </div>
      <div className="rd-sum">
        <span><i className="rd-key now" /> Now <b>{prepText(r.now)}</b></span>
        <span><i className="rd-key night" /> On the night <b className={toneOf(r.night)}>{prepText(r.night)}</b></span>
      </div>
      <table className="tbl compact rd-tbl">
        <thead>
          <tr>
            <th>Part</th>
            <th className="r">Now</th>
            <th className="r">Night</th>
          </tr>
        </thead>
        <tbody>
          {r.parts.map((p) => (
            <tr key={p.k}>
              <td>
                <b>{p.name}</b>
                <div className="tiny dim">{p.note}</div>
              </td>
              <td className="r">{pts(p.now)}</td>
              <td className="r"><b className={toneOf(p.night)}>{pts(p.night)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="rd-more">
        <div>
          <span className="dim">Plan drilled</span> <b>{sharpWord(sharpOf(camp))}</b>
          <div className="tiny dim">Sparring and film rehearse it; a big change costs it, most in fight week.</div>
        </div>
        <div>
          <span className="dim">The cut</span> <b className={cutWord(cut).tone}>{bare ? "None" : `${cut.toFixed(1)}%, ${cutWord(cut).text}`}</b>
          <div className="tiny dim">{bare ? `${f.walk} lb, inside the ${limit} lb limit` : `${f.walk} lb to ${limit} lb · ${CUT_NAMES[camp.cut].toLowerCase()}`}</div>
        </div>
      </div>
      <p className="tiny dim" style={{ marginBottom: 0 }}>
        The numbers the fight reads, in points. The report counts at the scout's own odds: a wrong line only shows on the night.
      </p>
    </Panel>
  );
}

/** The team's warnings, each from the person whose job it is, with the fix. */
export function TeamWarnings({ w, f, b, line, onTape }: { w: World; f: Fighter; b: Bout; line: CampLine; onTape: () => void }) {
  const list = campWarnings(w, f, b, line);
  return (
    <Panel title="From the team" hint={list.length ? `${list.length} to look at` : "On track"}>
      {list.length === 0 ? (
        <p className="small" style={{ margin: 0 }}>Nothing to flag: the camp is on track.</p>
      ) : (
        <div className="cw-list">
          {list.map((x) => (
            <div key={x.from + x.text} className={`cw ${x.tone}`}>
              <div>
                <b>{x.from}</b>
                <p>{x.text}</p>
              </div>
              {x.fix && <button className="btn sm" onClick={() => fixWarning(w, f, x.fix!.act, onTape)}>{x.fix.label}</button>}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

/** What each seat in the corner does on the night. */
const SEAT: Record<string, string> = {
  sc: "The minute's breathing and the ice",
  striking: "A second eye on the stand-up",
  wrestling: "A second eye on the wrestling",
  grappling: "A second eye on the ground",
};

/**
 * The corner on fight night (team-and-camp.md 1.1): the chief, the seats the promotion gives and
 * who from the team takes them, and the promotion's cutman.
 */
export function CornerPanel({ w, f, b }: { w: World; f: Fighter; b: Bout }) {
  const c = cornerOf(w, f, b);
  const fc = w.career.fc[f.id];
  const head = fc?.team?.head ? fc.staff?.head : undefined;
  const t = head ? trustOf(head) : null;
  const free = c.seats - c.crew.length;
  return (
    <Panel title="Your corner" hint={`${c.seats + 1} in the corner, and the cutman`} acts={<Link to="/team" className="textlink">Team</Link>}>
      <div className="cn-list">
        <div className="cn-seat chief">
          <span>Chief</span>
          <b>{c.chief}</b>
          <em>The calls between rounds{t !== null ? `, and the mind: trust ${trustWord(t).toLowerCase()}` : ""}</em>
        </div>
        {c.crew.map((p) => (
          <div key={p.id} className="cn-seat">
            <span>{STAFF_ROLES.find((r) => r.id === p.role)!.name.replace("Strength and conditioning coach", "S&C coach")}</span>
            <b>{staffName(p)}</b>
            <em>{SEAT[p.role]}</em>
          </div>
        ))}
        {free > 0 && (
          <div className="cn-seat empty">
            <span>{free === 1 ? "A seat" : `${free} seats`}</span>
            <b>Empty</b>
            <em>An S&C coach or a striking, wrestling or grappling coach of your own would sit here</em>
          </div>
        )}
        <div className="cn-seat">
          <span>Cutman</span>
          <b>The promotion's</b>
          <em>Cuts and swelling</em>
        </div>
      </div>
    </Panel>
  );
}
