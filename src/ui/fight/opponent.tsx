// The opponent: what the scout makes of them as the answer, the film room to check it, the two side by
// side once (body, record, game, the edges either way), and how they fight, win and lose in numbers.

import { useState, type ReactNode } from "react";
import type { Bout, Camp, Fighter, World } from "../../model/types";
import { ageYears, clock, durationText, fmtDate } from "../../core/time";
import { capital, heightText, pct, plural, reachText } from "../../core/util";
import { frameFit } from "../../data/body";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, slotOf } from "../../data/fightstyles";
import { ATTR_INFO, GROUP_NAMES, ovr, PILLARS, pillarRating, type AttrKey } from "../../model/attributes";
import { STYLE_NAMES, suggestPlan, TAKEDOWN_TEXT, TARGET_TEXT, TOP_TEXT, type FightPlan } from "../../engine/plan";
import { TELLS, type TellId } from "../../engine/planfit";
import { methodPhrase } from "../../engine/sim";
import { edgesFor } from "../../engine/range";
import { assists, studyGame } from "../../career/difficulty";
import { APPROACH_NAMES, attrRange, fogWidth, peekIntel, tapesLeft, tapesOf, TYPE_NAMES, watchReel, watchTape, WEAK_NAMES } from "../../career/intel";
import { LINE_NAMES, planFromReport, reportNow, scoutOf, SURE_NAMES, type CampReport, type ReportLine } from "../../career/scout";
import { boutLimit, onNight, sizeGap } from "../../career/shortnotice";
import { wordsFor } from "../../career/clientwords";
import { fightStyle, gameTag } from "../../world/fightstyle";
import { finishLine, finishTally } from "../../world/finishes";
import { fullName, ringRust } from "../../world/core";
import { headToHead, preview } from "../../world/odds";
import { topSignatures } from "../../world/traits";
import { scoutReport, type MethodSplit, type ScoutReport as Numbers } from "../../world/scouting";
import { useHistory } from "../../state/history";
import { changed, toast } from "../../state/store";
import { Fig } from "../art";
import { AttrValue, Panel, TapeRow } from "../components";
import type { FightTab } from "../fighttab";
import { aboutThem, forSex } from "../filmroom";
import { Flow } from "../flow";
import { GuideMark } from "../guide";
import { Icons } from "../icons";
import { Link } from "../router";
import { NextUp, Stage, type StageText } from "../stage";
import { MatchupLine, MatchupPanel } from "../stylematch";

const STAGE_NAMES = ["The first read", "The mid-camp update", "The final report"];

// ---------- the answer ----------

/** What the camp works from on a line: your own read where it says otherwise, the scout's if not. */
const said = (l: ReportLine | undefined) => (l ? (l.mine && !l.mine.agrees ? l.mine.says : l.says) : undefined);

const KIND: Record<string, string> = {
  [TYPE_NAMES.striker]: "A striker",
  [TYPE_NAMES.wrestler]: "A wrestler",
  [TYPE_NAMES.grappler]: "A grappler",
  [TYPE_NAMES.allround]: "An all-rounder",
};
const WAY: Record<string, string> = {
  [APPROACH_NAMES.pressure]: "who comes forward",
  [APPROACH_NAMES.counter]: "who waits to counter",
  [APPROACH_NAMES.outfight]: "who stays long",
  [APPROACH_NAMES.balanced]: "who mixes it up",
};
/** The weak spot in a sentence, about "him". */
const SPOT: Record<string, string> = {
  [WEAK_NAMES.chin]: "the chin is the way in",
  [WEAK_NAMES.cardio]: "the gas tank is the way in",
  [WEAK_NAMES.tdd]: "he can be taken down",
  [WEAK_NAMES.legs]: "the legs are there to be kicked",
  [WEAK_NAMES.subDef]: "he can be submitted",
  [WEAK_NAMES.bottom]: "he's lost on his back",
  [WEAK_NAMES.none]: "there's no clear weakness in him",
};
const HOW_SURE = { sure: "", likely: "I'd say ", hunch: "My feeling is " } as const;

/** The report as the scout would say it: the weak spot, then the late rounds, each as sure as it is. */
function scoutSays(rep: CampReport): string {
  const out: string[] = [];
  const line = (k: ReportLine["k"], t: (s: string) => string | undefined) => {
    const l = rep.lines.find((x) => x.k === k);
    const text = l && t(l.says);
    if (!l || !text) return;
    const sure = HOW_SURE[l.mine?.agrees ? "sure" : l.sure];
    out.push(`${sure ? sure + text : capital(text)}.`);
    const own = l.mine && !l.mine.agrees ? t(l.mine.says) : undefined;
    if (own) out.push(`Your own tape says no: ${own}.`);
  };
  line("weak", (s) => SPOT[s]);
  line("fades", (s) => (s === "Fades" ? "he fades late" : "he keeps his pace to the end"));
  return out.join(" ");
}

/** Watch a tape and say what it showed. */
function watch(w: World, b: Bout, opp: Fighter): string {
  const r = watchTape(w, b);
  changed();
  return foundText(w, opp, r.found.filter((x) => x.id === opp.id).map((x) => x.tell), r.ok, studyGame(w), r.why);
}
function watchTheReel(w: World, opp: Fighter): string {
  const r = watchReel(w, opp);
  changed();
  return foundText(w, opp, r.found, r.ok, studyGame(w), r.why);
}
function foundText(w: World, opp: Fighter, found: TellId[], ok: boolean, study: boolean, why?: string): string {
  if (!ok) return why ?? "Not now.";
  // The player's fighter they were watched for: the camp's.
  const f = w.fighters[w.career.fighters.find((id) => w.bouts[w.fighters[id]?.booked ?? ""]?.a === opp.id || w.bouts[w.fighters[id]?.booked ?? ""]?.b === opp.id) ?? ""];
  if (found.length) return `Found: ${aboutThem(w, f, opp, `he ${found.map((t) => TELLS[t].text).join(", and he ")}`)}.`;
  return `Nothing new in that one${study ? "" : `, but the camp knows ${opp.sex === "F" ? "her" : "him"} a little better`}.`;
}

/** The next fight of theirs worth watching: the newest one not watched yet. */
function nextTape(w: World, opp: Fighter): Bout | undefined {
  const seen = peekIntel(w, opp.id)?.tapes ?? [];
  return tapesOf(w, opp).slice(0, 6).find((b) => !seen.includes(b.id));
}

export interface FightTabProps {
  w: World;
  f: Fighter;
  opp: Fighter;
  b: Bout;
  camp: Camp;
  onPlan: (p: FightPlan) => void;
  /** Fight week's question, when one waits: it comes before anything else (fight/week.tsx). */
  first?: StageText["right"];
  /** In an agency: the switch to the next client's fight. */
  lead?: ReactNode;
  open: (t: FightTab) => void;
}

function opponentStage({ w, f, opp, b, camp, onPlan, first, lead, open, sheet, num }: FightTabProps & { sheet: CampReport | null; num: Numbers }): StageText {
  const say = wordsFor(w, f);
  const him = opp.sex === "F" ? "her" : "him";
  const his = opp.sex === "F" ? "her" : "his";
  const left = tapesLeft(w);
  const kind = said(sheet?.lines.find((l) => l.k === "type"));
  const way = said(sheet?.lines.find((l) => l.k === "approach"));
  const tape = left > 0 ? nextTape(w, opp) : undefined;
  const other = tape && w.fighters[tape.a === opp.id ? tape.b : tape.a];
  const canWrestle = (f.attrs.takedowns + f.attrs.topControl) / 2 >= 10;
  const aimed = sheet && sheet.lines.length ? planFromReport(camp.plan, sheet, canWrestle) : camp.plan;
  const weak = sheet?.lines.find((l) => l.k === "weak");
  const spot = said(weak);
  const aim = !!spot && spot !== WEAK_NAMES.none && JSON.stringify(aimed) !== JSON.stringify(camp.plan);
  const n = num.numbers;
  const r = opp.rec;
  const scout = scoutOf(w, f);
  const text = scoutSays(sheet ?? { stage: 0, by: "", you: false, lines: [], habits: [], footage: 0 });
  const right =
    first ??
    (tape ? (
      <NextUp
        k={`${plural(left, "tape")} left this week`}
        title={`Watch ${him} against ${other?.surname ?? "somebody"}`}
        acts={<button className="btn primary" onClick={() => toast(watch(w, tape, opp), "info")}>Watch the tape</button>}
      >
        <p>{say(`${resultWord(tape, opp.id, true)}, ${fmtDate(tape.day)}. What you see for yourself goes into the report as certain.`)}</p>
      </NextUp>
    ) : left > 0 && !tapesOf(w, opp).length && !peekIntel(w, opp.id)?.reel ? (
      <NextUp k={`${plural(left, "tape")} left this week`} title={`Watch ${his} highlight reel`} acts={<button className="btn primary" onClick={() => toast(watchTheReel(w, opp), "info")}>Watch the reel</button>}>
        <p>{say(`No fight of ${his} is on file here. The reel shows the best of ${him}, and now and then a habit.`)}</p>
      </NextUp>
    ) : aim ? (
      <NextUp k="The report and your plan" title={capital(forSex(SPOT[spot!], opp))} acts={<button className="btn primary" onClick={() => { onPlan(aimed); toast("The plan goes after it now.", "good"); }}>Aim the plan at it</button>}>
        <p>{say(`Your plan doesn't go after it yet.${weak?.sure === "hunch" && !weak.mine ? " It's a hunch, mind." : ""}`)}</p>
      </NextUp>
    ) : !scout.own ? (
      <NextUp k={scout.you ? "Nobody scouts for you" : `Written by ${scout.name}`} title="A scout of your own" acts={<Link to="/team?find=scout" className="btn primary">Look at scouts</Link>}>
        <p>A better scout is right more often, and finds more tape on fighters nobody has seen.</p>
      </NextUp>
    ) : (
      <NextUp k="Nothing left to watch" title={forSex("Everything he does is known", opp)} acts={<button className="btn primary" onClick={() => open("plan")}>To the game plan</button>}>
        <p>{left > 0 ? `Every fight of ${his} on file is watched.` : "The tapes for this week are watched. The next ones come on Monday."}</p>
      </NextUp>
    ));
  return {
    eyebrow: (
      <>
        {lead}
        {sheet && sheet.lines.length > 0 && <span>{sheet.you ? "Your own read" : STAGE_NAMES[sheet.stage]}</span>}
        <span>{w.gyms[opp.gym]?.name ?? "No gym on record"}</span>
        {sheet && sheet.footage < 0.35 && !sheet.you && <span>Little tape</span>}
      </>
    ),
    title: kind ? `${KIND[kind]}${way ? ` ${WAY[way]}` : ""}` : way ? `Somebody ${WAY[way]}` : forSex("Nobody has read him yet", opp),
    who: text ? (sheet!.you ? say("You") : scout.own ? scout.name : "The gym's analyst") : undefined,
    say: text ? forSex(text, opp) : sheet?.habits.length ? undefined : `On this difficulty nobody reads ${opp.surname} for you: watch ${his} fights, or hire a scout.`,
    figs: (
      <>
        <Fig n={ageYears(opp.birth, b.day)} k="Years old" />
        <Fig n={r.w ? pct((r.koW + r.subW) / r.w) : "–"} k={r.w ? `Of ${plural(r.w, "win")} by finish` : "No wins yet"} />
        {n && <Fig n={n.slpm.toFixed(1)} k="Strikes landed a minute" />}
        {n && <Fig n={n.td15.toFixed(1)} k="Takedowns in 15 minutes" />}
      </>
    ),
    right,
  };
}

// ---------- the report ----------

function resultWord(b: Bout, id: string, long = false): string {
  const r = b.res!;
  if (r.winner === null) return r.method === "NC" ? "No contest" : "A draw";
  const won = (r.winner === "a" ? b.a : b.b) === id;
  return long ? `${won ? "Won" : "Lost"} by ${r.method === "DEC" ? "decision" : `${r.method === "SUB" ? "submission" : r.method} in round ${r.round}`}` : `${won ? "W" : "L"} · ${r.method} R${r.round}`;
}

/** The scout's report: each line with how sure it is, the habits on tape, and your own read where you have one. */
function Report({ w, f, opp, b, plan, rep }: { w: World; f: Fighter; opp: Fighter; b: Bout; plan: FightPlan; rep: CampReport }) {
  const s = scoutOf(w, f);
  const empty = !rep.lines.length && !rep.habits.length;
  const his = opp.sex === "F" ? "her" : "his";
  return (
    <Panel title="The scout's report" hint={empty ? "Nothing yet" : `${rep.by} · ${STAGE_NAMES[rep.stage].replace("The ", "")}`} acts={<Link to={s.own ? "/team" : "/team?find=scout"} className="btn sm">{s.own ? "Your scout" : "Hire a scout"}</Link>}>
      {empty ? (
        <p>Nobody reads {opp.surname} for you on this difficulty. Watch {his} fights in the film room and your read fills in here; or hire a scout.</p>
      ) : (
        <>
          <dl className="op-rep">
            {rep.lines.map((l) => (
              <div key={l.k}>
                <dt>{forSex(LINE_NAMES[l.k], opp)}</dt>
                <dd>
                  <b>{forSex(l.says, opp)}</b>
                  <span className={`sure-tag ${l.sure}`}>{SURE_NAMES[l.sure]}</span>
                  {l.mine && (l.mine.agrees ? <span className="op-own good">Your tape agrees</span> : <span className="op-own warn">Your tape: {forSex(l.mine.says, opp).toLowerCase()}</span>)}
                </dd>
              </div>
            ))}
          </dl>
          {rep.habits.length > 0 && (
            <ul className="op-habits">
              {rep.habits.map((h) => {
                const hit = TELLS[h.tell].beats(plan);
                return (
                  <li key={h.tell} className={hit ? "hit" : undefined}>
                    <p><b>{capital(aboutThem(w, f, opp, `he ${TELLS[h.tell].text}`))}</b> <span className={`sure-tag ${h.mine ? "sure" : h.sure}`}>{h.mine ? "You saw it" : SURE_NAMES[h.sure]}</span></p>
                    <p>{hit ? <><Icons.check /> The plan is built for it</> : <>Beat it: {forSex(TELLS[h.tell].plan, opp)}</>}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <p className="tiny dim">
        The camp prepares for what the report says: a right line sharpens it, a wrong one sends it the wrong way, and the partners copy the kind of fighter it names. A wrong line sounds as sure as a right one; watching {his} fights yourself can check it. A first read in the camp's first week, an update mid-camp, the final report in fight week.
      </p>
    </Panel>
  );
}

/** The opponent's fights on tape and the habits found in them. */
function FilmRoom({ w, opp }: { w: World; opp: Fighter }) {
  const [msg, setMsg] = useState<string | null>(null);
  const left = tapesLeft(w);
  const it = peekIntel(w, opp.id);
  const tapes = tapesOf(w, opp).slice(0, 6);
  return (
    <Panel title="Film room" hint={`${left} ${left === 1 ? "tape" : "tapes"} left this week`}>
      {tapes.length > 0 ? (
        <ul className="op-tapes">
          {tapes.map((b) => {
            const other = w.fighters[b.a === opp.id ? b.b : b.a];
            const won = b.res?.winner ? (b.res.winner === "a" ? b.a : b.b) === opp.id : null;
            return (
              <li key={b.id}>
                <span className={`op-res${won === null ? "" : won ? " w" : " l"}`}>{won === null ? "–" : won ? "W" : "L"}</span>
                <p><b>{other ? <Link to={`/fighter/${other.id}`} className="link">{fullName(other)}</Link> : "Unknown"}</b>{resultWord(b, opp.id, true)}, {fmtDate(b.day)}</p>
                {it?.tapes.includes(b.id) ? <span className="op-seen"><Icons.check /> Watched</span> : <button className="btn sm" disabled={left <= 0} onClick={() => setMsg(watch(w, b, opp))}>Watch</button>}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="op-reel">
          <span>No fights of {opp.surname}'s on file here: only the highlight reel.</span>
          <button className="btn sm" disabled={left <= 0 || !!it?.reel} onClick={() => setMsg(watchTheReel(w, opp))}>{it?.reel ? "Watched" : "Watch the reel"}</button>
        </div>
      )}
      {msg && <p className="op-found" role="status">{msg}</p>}
      <p className="tiny dim">
        {studyGame(w)
          ? "Each fight watched is your own read: the habits you find go into the report, sure, and a smart fighter can check the report's lines."
          : "A habit seen on tape goes into the report as sure, and a smart fighter can check the scout's lines. Every fight watched adds to the camp's study."}
        {" "}Each habit shows in about half of the fights.
      </p>
    </Panel>
  );
}

// ---------- the two side by side ----------

/** The numbers that decide fights, for the edges: the gap counts from 1.5 points. */
const EDGE_KEYS: AttrKey[] = ["boxing", "kicks", "power", "chin", "speed", "cardio", "takedowns", "tdd", "subs", "subDef", "topControl", "bottomGame", "clinchControl", "strikeDef", "footwork", "fightIQ"];

/** The size gap, when there's one to tell: the pounds, and the height and reach of whoever is up at a weight on a short frame. */
function sizeText(f: Fighter, opp: Fighter, b: Bout): { text: string; bad: boolean } | null {
  const gap = sizeGap(f, opp, b.div, boutLimit(b));
  // Two heavyweights can be fifty pounds apart: what it's worth is in both men's numbers already.
  const over = Math.round(f.walk - opp.walk);
  if (gap === undefined && b.div === "HW" && !b.limit && Math.abs(over) >= 12) {
    const [big, light] = over > 0 ? [f.surname, opp.surname] : [opp.surname, f.surname];
    return { bad: false, text: `${big} is about ${Math.abs(over)} lb heavier: stronger on the fence and on top, with the harder hands. ${light} is the quicker one, with more left in the late rounds.` };
  }
  if (gap === undefined || (Math.abs(gap) < 0.25 && Math.abs(f.walk - opp.walk) < 6)) return null;
  const small = gap < 0 ? f : opp;
  const big = gap < 0 ? opp : f;
  const lb = Math.round(big.walk - small.walk);
  const short = frameFit(small, b.div) < -0.7 && big.height - small.height >= 2;
  // One fight above the weight, on a frame short for it: the tape shows the fighter as they'll be on the night.
  const slower = small.attrs.speed - onNight(small, b).attrs.speed;
  const carrying = slower >= 0.3 ? ` Carrying ${boutLimit(b)} lb on a ${heightText(small.height)} frame costs ${small.surname} about ${slower.toFixed(1)} of speed too: the numbers here are for this weight.` : "";
  const parts = [lb >= 3 ? `about ${lb} lb` : "", short ? `${Math.round(big.height - small.height)}" of height${big.reach - small.reach >= 2 ? ` and ${Math.round(big.reach - small.reach)}" of reach` : ""}` : ""].filter(Boolean).join(", ");
  if (!parts) return null;
  return { bad: gap < 0, text: `${gap < 0 ? `Giving away ${parts}: ${opp.surname} is the bigger, stronger fighter, and it tells on the fence and on the ground.` : `${opp.surname} gives away ${parts}: the strength and the power are ${f.surname}'s.`}${carrying}` };
}

interface Row { k: string; a: number; b: number; fa?: string; fb?: string; better?: "more" | "less" | "none"; min?: number; gap?: (n: number) => string }

/** Both fighters once: the body, the record, the game and the numbers that matter, the edges either way, and what's worth a word. */
function Tape({ w, f, opp, b }: { w: World; f: Fighter; opp: Fighter; b: Bout }) {
  // One fight above the weight costs a short frame: both as they'll be on the night.
  const me = onNight(f, b).attrs;
  const them = onNight(opp, b).attrs;
  // Very hard: the other one's numbers are ranges until they're studied.
  const fog = fogWidth(w, opp);
  const their = (k: AttrKey) => {
    if (!fog) return { v: them[k], t: undefined };
    const [lo, hi] = attrRange(w, { ...opp, attrs: them }, k, fog);
    return { v: (lo + hi) / 2, t: `${lo}–${hi}` };
  };
  const fin = (x: Fighter) => (x.rec.w ? (x.rec.koW + x.rec.subW) / x.rec.w : 0);
  const layoff = (x: Fighter) => (x.lastFight === null ? 0 : b.day - x.lastFight);
  const num = (n: number) => String(Math.round(n));
  const est = (v: number) => (fog ? `~${Math.round(v)}` : undefined);
  const groups: { g: string; rows: Row[] }[] = [
    {
      g: "The body",
      rows: [
        { k: "Age", a: ageYears(f.birth, b.day), b: ageYears(opp.birth, b.day), better: "none" },
        { k: "Height", a: f.height, b: opp.height, fa: heightText(f.height), fb: heightText(opp.height), better: "none" },
        { k: "Reach", a: f.reach, b: opp.reach, fa: reachText(f), fb: reachText(opp), min: 2, gap: (n) => `${Math.round(n)}"` },
        { k: "Walks at", a: f.walk, b: opp.walk, fa: `${Math.round(f.walk)} lb`, fb: `${Math.round(opp.walk)} lb`, better: "none" },
        { k: "Stance", a: 0, b: 0, fa: capital(f.stance), fb: capital(opp.stance), better: "none" },
      ],
    },
    {
      g: "The record",
      rows: [
        { k: "Wins", a: f.rec.w, b: opp.rec.w, better: "none" },
        { k: "Losses", a: f.rec.l, b: opp.rec.l, better: "none" },
        { k: "Finish rate", a: fin(f), b: fin(opp), fa: f.rec.w ? pct(fin(f)) : "–", fb: opp.rec.w ? pct(fin(opp)) : "–", better: f.rec.w && opp.rec.w ? "more" : "none", min: 0.15, gap: (n) => `${Math.round(n * 100)}%` },
        { k: "Last fight", a: 0, b: 0, fa: f.lastFight === null ? "Debut" : durationText(layoff(f)), fb: opp.lastFight === null ? "Debut" : durationText(layoff(opp)), better: "none" },
      ],
    },
    {
      g: "The game",
      rows: [
        { k: "Overall", a: ovr(me), b: ovr(them), fb: est(ovr(them)), min: 2, gap: num },
        ...PILLARS.map((p) => ({ k: GROUP_NAMES[p], a: pillarRating(me, p), b: pillarRating(them, p), fb: est(pillarRating(them, p)), min: 3, gap: num })),
      ],
    },
    {
      g: "What decides fights",
      rows: (["power", "chin", "cardio", "tdd"] as AttrKey[]).map((k) => {
        const t = their(k);
        return { k: ATTR_INFO[k].name, a: me[k], b: t.v, fa: num(me[k]), fb: t.t ?? num(t.v), min: 1.5, gap: fog ? undefined : num };
      }),
    },
  ];
  const gaps = EDGE_KEYS.map((k) => ({ k, d: me[k] - their(k).v })).filter((x) => Math.abs(x.d) >= (fog ? 2.5 : 1.5));
  const mine = gaps.filter((x) => x.d > 0).sort((x, y) => y.d - x.d).slice(0, 4);
  const theirs = gaps.filter((x) => x.d < 0).sort((x, y) => x.d - y.d).slice(0, 4);
  const size = sizeText(f, opp, b);
  const traits = (x: Fighter) => {
    const list = topSignatures(x, 4);
    return list.length > 0 && <ul className="op-traits">{list.map((t) => <li key={t.id} className={t.good ? undefined : "weak"} title={`${t.desc}${t.effect ? ` ${t.effect}` : ""}`}>{t.name}</li>)}</ul>;
  };
  const edge = (x: { k: AttrKey; d: number }) => <li key={x.k} title={`${Math.round(me[x.k])} against ${Math.round(their(x.k).v)}`}>{ATTR_INFO[x.k].name} <b>+{Math.round(Math.abs(x.d))}</b></li>;
  return (
    <Panel
      title="Side by side"
      hint="The better number on each row in colour"
      acts={<><Link to={`/compare/${f.id}/${opp.id}`} className="btn sm">Compare in full</Link><Link to={`/fighter/${opp.id}`} className="btn sm">{opp.surname}'s profile</Link></>}
    >
      <div className="op-tape">
        {groups.map(({ g, rows }) => (
          <div key={g} className="tt">
            <h4>{g}</h4>
            {rows.map((r) => {
              const better = r.better ?? "more";
              const d = better === "none" ? 0 : better === "more" ? r.a - r.b : r.b - r.a;
              return <TapeRow key={r.k} label={r.k} a={r.fa ?? Math.round(r.a)} b={r.fb ?? Math.round(r.b)} d={Math.abs(d) >= (r.min ?? 1) ? d : 0} gap={r.gap} />;
            })}
          </div>
        ))}
      </div>
      <div className="op-edges">
        <div className="a">
          <h4>{f.surname}'s edges</h4>
          <ul>{mine.length ? mine.map(edge) : <li className="none">None worth the name</li>}</ul>
          {traits(f)}
        </div>
        <div className="b">
          <h4>{opp.surname}'s edges</h4>
          <ul>{theirs.length ? theirs.map(edge) : <li className="none">None worth the name</li>}</ul>
          {traits(opp)}
        </div>
      </div>
      <div className="op-notes">
        {size && <p className={size.bad ? "warn" : "good"}>{size.text}</p>}
        {(f.stance !== opp.stance || f.stance === "switch") && <p>{f.stance === "switch" || opp.stance === "switch" ? "A switch hitter takes open stance when it suits" : "Southpaw against orthodox: an open-stance fight"}: the rear straight and the body kick to the open side land more for both, the jab less. In real fights neither stance wins more.</p>}
        {(ringRust(layoff(f)) > 0 || ringRust(layoff(opp)) > 0) && <p className="warn">Ring rust: a fighter back after nine months or more has the timing off early, worst in round one.</p>}
        <MatchupLine w={w} me={f} opp={opp} />
        {fog > 0 && <p>{opp.surname}'s numbers are estimates until the camp studies them.</p>}
      </div>
    </Panel>
  );
}

// ---------- how they fight ----------

/** A record's methods as one bar: KO/TKO, submissions, decisions. */
function MethodBar({ label, s }: { label: string; s: MethodSplit }) {
  const total = s.ko + s.sub + s.dec;
  return (
    <div className="sc-split">
      <span className="k">{label}</span>
      <div className="sc-bar" role="img" aria-label={`${label}: ${s.ko} by KO or TKO, ${s.sub} by submission, ${s.dec} by decision`}>
        {total === 0 ? <i className="none" style={{ flexGrow: 1 }} /> : (["ko", "sub", "dec"] as const).map((k) => (s[k] > 0 ? <i key={k} className={k} style={{ flexGrow: s[k] }} /> : null))}
      </div>
      <span className="v">{total === 0 ? "none" : (["ko", "sub", "dec"] as const).map((k) => <span key={k} className="sc-key"><i className={k} />{s[k]} {k === "ko" ? "KO" : k === "sub" ? "SUB" : "DEC"}</span>)}</span>
    </div>
  );
}

const rounds = (xs: number[]) => xs.map((v, i) => (v > 0 ? `R${i + 1} ${v}` : null)).filter(Boolean).join(" · ");
const share = (v?: number) => (v === undefined ? "–" : `${Math.round(v * 100)}%`);

/** The styles, what to expect, and what the numbers say about beating them. */
function HowFights({ w, me, opp, rep }: { w: World; me: Fighter; opp: Fighter; rep: Numbers }) {
  const likely = !assists(w).likely ? null : suggestPlan(opp.attrs, me.attrs, opp.reach - me.reach, edgesFor(opp, me), { me: fightStyle(opp), opp: fightStyle(me) });
  return (
    <Panel title={forSex("How he fights", opp)} hint={gameTag(opp).tag}>
      <dl className="op-styles">
        {STYLE_KINDS.map((k) => {
          const s = FIGHT_STYLES[slotOf(fightStyle(opp), k).id];
          return (
            <div key={k} title={s.desc}>
              <dt>{KIND_NAMES[k]}</dt>
              <dd><b>{s.name.replace(/\s*\(.*\)$/, "")}</b>{s.how[0]}</dd>
            </div>
          );
        })}
      </dl>
      {likely && (
        <p className="op-likely">
          <span className="label">Expect</span> A <b>{STYLE_NAMES[likely.style].toLowerCase()}</b> plan: takedowns {TAKEDOWN_TEXT[likely.takedowns].toLowerCase()}, {TARGET_TEXT[likely.target].toLowerCase()}{likely.top !== "balanced" ? `, ${TOP_TEXT[likely.top].toLowerCase()} on top` : ""}{likely.bottom === "getup" ? ", straight back up from underneath" : likely.bottom === "guard" ? ", attacks off the back" : ""}.
        </p>
      )}
      {rep.notes.length > 0 && (
        <ul className="op-say">
          {rep.notes.map((x) => <li key={x.t} className={x.good ? "good" : "warn"}>{x.good ? <Icons.check /> : <Icons.alert />}<span>{x.t}</span></li>)}
        </ul>
      )}
    </Panel>
  );
}

/** How the wins and the losses came: the methods, the moves, the rounds, and who has done it. */
function HowEnds({ w, opp, rep }: { w: World; opp: Fighter; rep: Numbers }) {
  const fins = finishTally(w, opp).all;
  return (
    <Panel title="How it ends" hint={forSex("In his fights so far", opp)}>
      <MethodBar label="Wins" s={rep.wins} />
      <MethodBar label="Losses" s={rep.losses} />
      <dl className="op-facts">
        {fins.length > 0 && <div><dt>Finishes with</dt><dd>{finishLine(fins)}</dd></div>}
        {rep.finishedIn.some((v) => v > 0) && <div><dt>Finishes by round</dt><dd>{rounds(rep.finishedIn)}</dd></div>}
        {rep.stoppedIn.some((v) => v > 0) && <div><dt>Stopped by round</dt><dd>{rounds(rep.stoppedIn)}</dd></div>}
        {rep.recentLosses.length > 0 && <div><dt>Last beaten by</dt><dd>{rep.recentLosses.map((x) => `${x.opp} (${x.how}${x.year ? `, ${x.year}` : ""})`).join("; ")}</dd></div>}
      </dl>
    </Panel>
  );
}

/** The fight numbers: the eight every sheet has, where the strikes go, and how the output holds. */
function FightNumbers({ opp, rep }: { opp: Fighter; rep: Numbers }) {
  const n = rep.numbers;
  if (!n) return null;
  return (
    <Panel title={opp.sex === "F" ? "Her numbers" : "His numbers"} hint={n.source}>
      <div className="sc-nums">
        <div><b>{n.slpm.toFixed(2)}</b><span>Lands a minute</span></div>
        <div><b>{n.sapm.toFixed(2)}</b><span>Absorbs a minute</span></div>
        <div><b>{share(n.acc)}</b><span>Accuracy</span></div>
        <div><b>{share(n.def)}</b><span>Defence</span></div>
        <div><b>{n.td15.toFixed(2)}</b><span>Takedowns /15 min</span></div>
        <div><b>{share(n.tdDef)}</b><span>Takedown defence</span></div>
        <div><b>{n.sub15.toFixed(2)}</b><span>Sub attempts /15</span></div>
        <div><b>{n.ctrl !== undefined ? clock(n.ctrl) : n.tdAcc !== undefined ? share(n.tdAcc) : "–"}</b><span>{n.ctrl !== undefined ? "Control a fight" : "Takedown accuracy"}</span></div>
      </div>
      <dl className="op-facts">
        {n.head !== undefined && <div><dt>Lands to the</dt><dd>head {share(n.head)}, body {share(n.body)}, legs {share(n.leg)}</dd></div>}
        {n.head !== undefined && n.dist !== undefined && <div><dt>Lands from</dt><dd>distance {share(n.dist)}, clinch {share(n.clinch)}, ground {share(n.ground)}</dd></div>}
        {rep.byRound && <div><dt>Strikes by round</dt><dd>{rep.byRound.r.map((v, i) => `R${i + 1} ${v}`).join(" · ")} (last {rep.byRound.fights} fights)</dd></div>}
      </dl>
    </Panel>
  );
}

/** The best and the worst of the attributes: what to respect, and what to go after. */
function Peaks({ w, opp }: { w: World; opp: Fighter }) {
  const fog = fogWidth(w, opp);
  const mid = (k: AttrKey) => { const [lo, hi] = attrRange(w, opp, k, fog); return (lo + hi) / 2; };
  const sorted = (Object.entries(opp.attrs) as [AttrKey, number][]).map(([k, v]) => [k, fog ? mid(k) : v] as [AttrKey, number]).sort((x, y) => y[1] - x[1]);
  const col = (title: string, cls: string, list: [AttrKey, number][]) => (
    <div>
      <h4 className={cls}>{title}</h4>
      <ul>{list.map(([k, v]) => <li key={k}><span>{ATTR_INFO[k].name}</span>{fog ? <b>{attrRange(w, opp, k, fog).join("–")}</b> : <AttrValue v={v} />}</li>)}</ul>
    </div>
  );
  return (
    <Panel title="Strong and weak" hint={fog ? "Estimates, until the camp studies them" : "The top and the bottom of the attributes"}>
      <div className="op-peaks">
        {col("Dangerous", "bad", sorted.slice(0, 5))}
        {col("Holes", "good", sorted.slice(-5).reverse())}
      </div>
    </Panel>
  );
}

/** What the fight comes down to for each side, and what happened the last times. */
function Story({ w, b, f, opp }: { w: World; b: Bout; f: Fighter; opp: Fighter }) {
  const pv = preview(w, b);
  const mine = b.a === f.id ? 0 : 1;
  const past = headToHead(w, b.a, b.b).filter((x) => x.id !== b.id);
  const keys = (i: 0 | 1, x: Fighter, cls: string) => (
    <div className={cls}>
      <h4>{x.surname} wins it like this</h4>
      <ol>{pv.keys[i].map((k) => <li key={k}>{k}</li>)}</ol>
    </div>
  );
  return (
    <Panel title="What it comes down to" hint={pv.summary}>
      <div className="op-keys">
        {keys(mine as 0 | 1, f, "a")}
        {keys((1 - mine) as 0 | 1, opp, "b")}
      </div>
      {past.length > 0 && (
        <p className="op-past"><b>They've met before:</b> {past.map((x) => `${w.fighters[x.res?.winner === "a" ? x.a : x.b]?.surname ?? ""} won by ${x.res ? methodPhrase(x.res.method, x.res.detail) : ""} (${fmtDate(x.day)})`).join("; ")}.</p>
      )}
    </Panel>
  );
}

export function OpponentTab(p: FightTabProps) {
  const { w, f, opp, b, camp } = p;
  const hist = useHistory(opp.id, opp.real, w.start);
  const num = scoutReport(w, opp, f, hist ?? null);
  const sheet = reportNow(w, f, b);
  return (
    <>
      <Stage {...opponentStage({ ...p, sheet, num })} />
      <div className="wrap page-body stack">
        <Flow min={420} max={2}>
          {sheet && <GuideMark at="report"><Report w={w} f={f} opp={opp} b={b} plan={camp.plan} rep={sheet} /></GuideMark>}
          <FilmRoom w={w} opp={opp} />
          <Peaks w={w} opp={opp} />
        </Flow>
        <Tape w={w} f={f} opp={opp} b={b} />
        <Flow min={370}>
          <HowFights w={w} me={f} opp={opp} rep={num} />
          <HowEnds w={w} opp={opp} rep={num} />
          <FightNumbers opp={opp} rep={num} />
          <MatchupPanel w={w} me={f} opp={opp} />
          <Story w={w} b={b} f={f} opp={opp} />
        </Flow>
      </div>
    </>
  );
}
