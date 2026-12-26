// The camp: where it leaves you on the night, said by the head coach; the weeks on one board, with the
// fatigue and the sharpness drawn across them; what can still be changed, each choice with its price
// and what it's worth on the night; the team's word; what readiness is made of; and who's in the corner.

import { useMemo, useState, type ReactNode } from "react";
import type { Bout, Camp, CampSite, Drill, Fighter, World } from "../../model/types";
import { fmtDate, fmtShort } from "../../core/time";
import { aAn, capital, lowerStart, money, pct, plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { DRILL_BLUNT } from "../../engine/sim";
import { cantPay } from "../../career/bank";
import { campCost, changeCamp, CUT_NAMES, cutRead, DRILL_NAMES, drillFor, NUTRITION_NAMES, pickText, prepText, SPARRING_NAMES, swapCost, type CampPick } from "../../career/camp";
import { drillOver, weeksToCome } from "../../career/campmix";
import { campLine, campWarnings, nightWith, PHASE_HELP, PHASE_NAMES, readiness, type CampLine, type CampWarning, type Phase, type WeekCell } from "../../career/campline";
import { wordsFor } from "../../career/clientwords";
import { assists } from "../../career/difficulty";
import { campMul } from "../../career/grind";
import { peekIntel, sharpOf, sharpWord, tapesLeft, tapesOf } from "../../career/intel";
import { staffName } from "../../career/people";
import { awayText, boutLimit, cutWord, noCut } from "../../career/shortnotice";
import { cornerOf, SITE_NAMES, STAFF_ROLES, topGymFor } from "../../career/staff";
import { INTENSITY_NAMES } from "../../career/training";
import { bestFly, canFly, chooseFly, FLIES, FLY_DAYS, FLY_NAMES, flightDay, flyCost, nightText, theirTrip, tripOf, tripText } from "../../career/trip";
import { trustOf, trustWord } from "../../career/trust";
import { cutFactor } from "../../world/history";
import { changed, toast } from "../../state/store";
import { Fig } from "../art";
import { Beat } from "../beat";
import { Panel } from "../components";
import { GuideMark } from "../guide";
import { Link } from "../router";
import { useMedia } from "../screen";
import { NextUp, Stage, type StageText } from "../stage";
import { campVoice, voiceOf } from "../voice";
import { fixWarning, setWeeks, toCoach, trainingPath } from "./fix";
import type { FightTabProps } from "./opponent";
import { FIGHTS, useFightRead } from "./read";

type Ready = ReturnType<typeof readiness>;

/** A part of readiness in points (the fight's -1..1 as -100..100). */
const pts = (v: number) => {
  const n = Math.round(v * 100);
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
};
const toneOf = (v: number) => (v > 0.02 ? "good" : v < -0.02 ? "bad" : undefined);

// ---------- the stage ----------

const course = (v: number) => (v > 0.45 ? "On course to peak" : v > 0.15 ? "Coming along well" : v > -0.15 ? "Ready, no more than that" : v > -0.45 ? "Not ready yet" : "A long way from ready");

/** What carries the camp and what it lacks, in the coach's words (about "him": the page turns it). */
const CARRIES: Record<string, string> = {
  length: "We've got the weeks, and that's half of it.",
  sharp: "The timing is there: the sparring is paying off.",
  fresh: "The legs will be fresh on the night.",
  partners: "The partners are the right ones.",
  read: "We know who we're fighting.",
  site: "The weeks away are doing their work.",
  trip: "The body clock will be settled.",
};
const LACKS: Record<string, string> = {
  length: "There aren't the weeks for a full camp: everything else has to be right.",
  sharp: "The timing isn't there yet, and only sparring brings it.",
  fresh: "There's too much fatigue in it: the weeks have to ease off before the night.",
  partners: "We need better partners.",
  read: "We don't know enough about who's coming.",
  site: "The weeks away didn't suit us.",
  trip: "The trip will cost us on the night.",
};

/** `hurt`: an injury that won't be healed by the night. */
function coachSays(r: Ready, hurt?: string): string {
  const by = [...r.parts].sort((x, y) => y.night - x.night);
  const best = by[0];
  const worst = by[by.length - 1];
  const none = r.parts.find((p) => p.k === "partners" && p.night < 0.02);
  return [
    best && best.night > 0.03 ? CARRIES[best.k] : "Nothing carries this one yet.",
    hurt ? `It's the ${lowerStart(hurt)} I can't train away.` : worst && worst.night < -0.03 ? LACKS[worst.k] : none ? "Better partners would still add to it." : "Nothing's missing from this camp.",
  ].join(" ");
}

function campStage({ w, f, b, camp, first, lead, line, r, warnings, onTape, win }: FightTabProps & { line: CampLine; r: Ready; warnings: CampWarning[]; onTape: () => void; win: ReactNode }): StageText {
  const say = wordsFor(w, f);
  const now = line.weeks.find((c) => c.state === "now");
  const cut = ((f.walk - boutLimit(b)) / f.walk) * 100;
  const bare = noCut(f, boutLimit(b));
  const top = warnings[0];
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const his = opp?.sex === "F" ? "her" : "his";
  const left = tapesLeft(w);
  // What's still to see: fights not watched yet, or the reel when none is on file.
  const seen = opp ? peekIntel(w, opp.id) : null;
  const fights = opp ? tapesOf(w, opp).slice(0, 6) : [];
  const reel = !fights.length && !seen?.reel;
  const film = left > 0 && !!opp && (reel || fights.some((t) => !seen?.tapes.includes(t.id)));
  const v = top ? campVoice(w, f, top.from) : null;
  const inj = f.injury && f.injury.until > w.day ? f.injury : null;
  const short = !!inj && inj.until > b.day;
  return {
    eyebrow: (
      <>
        {lead}
        {now ? <span>Week {now.n} of {line.weeks.length}</span> : <span>Fight week</span>}
        {now && <span>{PHASE_NAMES[now.phase]}</span>}
        <span>{w.career.fc[f.id].plan.custom ? say("You write the weeks") : "The coach runs the weeks"}</span>
        {inj && !short && <span>{inj.name}: healed by {fmtDate(inj.until, { year: false })}</span>}
      </>
    ),
    title: short ? "Fighting hurt" : course(r.night),
    who: w.career.mode === "manager" ? "The head coach" : voiceOf(w, "Head coach").name,
    say: say(coachSays(r, short ? inj.name : undefined)),
    figs: (
      <>
        <Fig n={pts(r.night)} k={`Ready on the night (${pts(r.now)} now)`} tone={r.night > 0.15 ? "good" : r.night < -0.15 ? "bad" : undefined} />
        {win}
        <Fig n={bare ? "None" : `${cut.toFixed(1)}%`} k={bare ? `To cut: ${f.walk} lb is inside the limit` : `To cut: ${aAn(cutWord(cut).text)} ${cutWord(cut).text} one`} tone={!bare && cutWord(cut).tone === "bad" ? "bad" : undefined} />
        <Fig n={pct(sharpOf(camp))} k={`Of the plan drilled: ${sharpWord(sharpOf(camp)).toLowerCase()}`} />
      </>
    ),
    right: first ?? (top && v ? (
      <NextUp
        k={<><b>{v.v.name}</b>{v.about ? ` · ${v.about}` : ""}</>}
        acts={top.fix && <button className="btn primary" onClick={() => fixWarning(w, f, top.fix!.act, onTape)}>{top.fix.label}</button>}
      >
        <p className="cp-say">{top.text}</p>
      </NextUp>
    ) : (
      <NextUp
        k="Nothing to put right"
        title={film ? (reel ? `Watch ${his} highlight reel` : `Watch ${his} fights`) : "The camp runs itself"}
        acts={film ? <button className="btn primary" onClick={onTape}>To the film room</button> : undefined}
      >
        <p>{film ? say(`${plural(left, "tape")} left this week. What you see for yourself goes into the report as certain.`) : left > 0 ? `Everything on file about ${opp?.sex === "F" ? "her" : "him"} is watched. The next weeks are the coach's.` : "The tapes for this week are watched. The next ones come on Monday."}</p>
      </NextUp>
    )),
  };
}

// ---------- the weeks ----------

/** The camp's weeks in their phases, one after another. */
function phasesOf(weeks: WeekCell[]): { phase: Phase; n: number }[] {
  const out: { phase: Phase; n: number }[] = [];
  for (const c of weeks) {
    const last = out[out.length - 1];
    if (last && last.phase === c.phase) last.n++;
    else out.push({ phase: c.phase, n: 1 });
  }
  return out;
}

const spar = (c: WeekCell) => (c.spar === null ? "Not logged" : `${c.spar ? `${c.spar} sparring` : "No sparring"}${c.intensity !== null ? `, ${INTENSITY_NAMES[c.intensity].toLowerCase()}` : ""}`);

/** Fatigue and sharpness after each week, drawn across the board's columns; the weeks to come dashed. */
function Curves({ weeks }: { weeks: WeekCell[] }) {
  const n = weeks.length;
  const x = (i: number) => (i + 0.5) * 100;
  const lines = (["fatigue", "sharp"] as const).map((k) => {
    const pt = weeks.map((c, i) => (c[k] === null ? null : { i, v: c[k] as number, next: c.state === "next" }));
    const seg = (from: number, to: number) => pt.slice(from, to).filter((p) => p).map((p) => `${x(p!.i)},${100 - p!.v}`).join(" ");
    const cut = weeks.findIndex((c) => c.state === "next");
    const done = cut < 0 ? n : cut;
    return { k, done: seg(0, done), next: cut < 0 ? "" : seg(Math.max(0, done - 1), n), pt };
  });
  return (
    <div className="cp-curve" role="img" aria-label={`Fatigue and sharpness after each week: ${weeks.map((c) => `week ${c.n}, ${c.fatigue ?? "?"} and ${c.sharp ?? "?"}`).join("; ")}`}>
      <svg viewBox={`0 0 ${n * 100} 100`} preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2={n * 100} y1="55" y2="55" className="lim" />
        {lines.map((l) => (
          <g key={l.k} className={l.k}>
            {l.done && <polyline points={l.done} />}
            {l.next && <polyline points={l.next} className="next" />}
          </g>
        ))}
      </svg>
      {lines.map((l) => l.pt.map((p) => p && <i key={`${l.k}${p.i}`} className={`${l.k}${p.next ? " next" : ""}`} style={{ left: `${((p.i + 0.5) / n) * 100}%`, top: `${100 - p.v}%` }} title={`${l.k === "fatigue" ? "Fatigue" : "Sharpness"} after week ${weeks[p.i].n}: ${p.v}`} />))}
    </div>
  );
}

/** The weeks from the signing to the fight: what each is for, the sparring, what it leaves, what arrives. */
function CampBoard({ w, f, line }: { w: World; f: Fighter; line: CampLine }) {
  const custom = !!w.career.fc[f.id].plan.custom;
  const narrow = useMedia("(max-width: 760px)");
  const weeks = line.weeks;
  const tone = (v: number | null) => (v === null ? undefined : v > 60 ? "bad" : v > 45 ? "warn" : undefined);
  const key = (
    <span className="cp-key"><span className="fatigue">Fatigue</span><span className="sharp">Sharpness</span><span className="lim" title="Fatigue over this line slows the growth and brings injuries">Too tired</span></span>
  );
  return (
    <Panel
      title="The weeks"
      hint={custom ? "The weeks done as they went; the ones to come as you've written them" : "The weeks done as they went; the ones to come as the coach will run them"}
      acts={
        custom ? (
          <>
            <button className="btn sm" onClick={() => setWeeks(w, f, "camp")}>Use the camp week</button>
            <button className="btn sm" onClick={() => setWeeks(w, f, "taper")}>Taper</button>
            <button className="btn sm" onClick={() => toCoach(w, f)}>Hand them to the coach</button>
          </>
        ) : (
          <Link to={trainingPath(w, f)} className="btn sm">This week in Training</Link>
        )
      }
    >
      {narrow ? (
        <ol className="cp-list">
          {weeks.map((c) => (
            <li key={c.n} className={c.state}>
              <p><b>Week {c.n}</b> {fmtShort(c.day)}{c.state !== "done" && ` · ${PHASE_NAMES[c.phase]}`}{c.state === "now" && <em>This week</em>}</p>
              {c.state !== "done" && <p>{spar(c)}{c.arrives.length ? ` · ${c.arrives.join(", ")}` : ""}</p>}
              {c.fatigue !== null && <span className="cp-key"><span className={`fatigue ${tone(c.fatigue) ?? ""}`}>Fatigue <b>{c.fatigue}</b></span><span className="sharp">Sharpness <b>{c.sharp}</b></span></span>}
            </li>
          ))}
        </ol>
      ) : (
        <div className="cp-roll"><table className="cp-board" style={{ minWidth: 96 + weeks.length * 56 }}>
          <thead>
            <tr className="ph">
              <td />
              {phasesOf(weeks).map((p, i) => <th key={i} colSpan={p.n} className={p.phase} title={PHASE_HELP[p.phase]}><span>{PHASE_NAMES[p.phase]}</span></th>)}
            </tr>
            <tr>
              <td />
              {weeks.map((c) => <th key={c.n} scope="col" className={c.state}><b>Week {c.n}</b><span>{c.state === "now" ? "This week" : fmtShort(c.day)}</span></th>)}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{key}</th>
              <td colSpan={weeks.length} className="cv"><Curves weeks={weeks} /></td>
            </tr>
            <tr><th scope="row">Fatigue</th>{weeks.map((c) => <td key={c.n} className={c.state}><b className={tone(c.fatigue)}>{c.fatigue ?? "–"}</b></td>)}</tr>
            <tr><th scope="row">Sharpness</th>{weeks.map((c) => <td key={c.n} className={c.state}><b>{c.sharp ?? "–"}</b></td>)}</tr>
            <tr><th scope="row">Sparring</th>{weeks.map((c) => <td key={c.n} className={c.state}><span className="cp-dots" aria-hidden="true">{Array.from({ length: Math.min(c.spar ?? 0, 6) }, (_, i) => <i key={i} />)}</span>{spar(c)}</td>)}</tr>
            <tr><th scope="row">What comes</th>{weeks.map((c) => <td key={c.n} className={c.state}>{c.arrives.map((a) => <span key={a} className={a.startsWith("Hurt") ? "ow" : "ev"}>{a}</span>)}</td>)}</tr>
          </tbody>
        </table></div>
      )}
    </Panel>
  );
}

// ---------- the choices ----------

interface Cell { on: boolean; name: string; price: string; does: ReactNode; tone?: "good" | "bad"; tag?: string; off?: string; pick: () => void }

function Row({ title, note, cells, children }: { title: ReactNode; note: ReactNode; cells: Cell[]; children?: ReactNode }) {
  return (
    <div className="cp-row">
      <p className="cp-q"><b>{title}</b> {note}</p>
      <div className="cp-cells" role="radiogroup">
        {cells.map((c) => (
          <button key={c.name} type="button" role="radio" aria-checked={c.on} className={c.on ? "on" : undefined} disabled={!!c.off} title={c.off} onClick={c.pick}>
            <b>{c.name}{c.tag && <em>{c.tag}</em>}</b>
            <span className={`p${(c.off ?? c.price).length <= 12 ? " short" : ""}`}>{c.off ?? c.price}</span>
            {!c.off && <span className={c.tone}>{c.does}</span>}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

const oneIn = (p: number) => (p <= 0.0005 ? "never misses" : p >= 0.4 ? `misses ${pct(p)} of the time` : `misses 1 in ${Math.round(1 / p)}`);

/**
 * The camp's choices: who helps, where, when to fly, and the cut. They can be changed any time before
 * the fight. Until the camp is paid for a change is free; after that it costs the difference for the
 * weeks left, and the row asks before it's paid. A change counts for the weeks left (career/campmix.ts).
 */
function CampChoices({ w, f, b, camp, r }: { w: World; f: Fighter; b: Bout; camp: Camp; r: Ready }) {
  const [pend, setPend] = useState<CampPick | null>(null);
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const left = weeksToCome(w.day, b.day);
  const share = w.career.mode === "fighter" ? 1 : 0.35;
  const say = wordsFor(w, f);
  const make = (p: CampPick) => {
    const word = changeCamp(w, f, b, camp, p);
    setPend(null);
    if (word) toast(word, "good");
    changed();
  };
  const set = (p: CampPick) => {
    if ((p.k === "site" ? (camp.site ?? "home") : camp[p.k]) === p.v) return setPend(null);
    if (swapCost(w, f, b, camp, p) > 0) setPend(p);
    else make(p);
  };
  // The last Monday behind it, only the cut is left to settle.
  const over = camp.paid && left === 0;
  const weighed = !!b.weighIn;

  // What each choice would leave on the night, and what it costs: the same sums the camp runs on.
  const tier = PROMOTIONS[b.promo].tier;
  const sig = JSON.stringify([w.day, camp.sparring, camp.site, camp.drill, camp.nutrition, camp.cut, camp.fly, camp.flew, camp.paid, camp.study, camp.mix, f.fatigue, f.sharp, w.career.fc[f.id].plan, w.career.money]);
  const sums = useMemo(() => {
    const night = (c: Partial<Camp>) => nightWith(w, f, b, c);
    const whole = (c: Partial<Camp>, free: Partial<Camp>) => {
      const cost = (x: Partial<Camp>) => campCost({ ...camp, ...x }, tier, campMul(w, f, { ...camp, ...x }.site));
      return Math.max(0, cost(c) - cost(free));
    };
    return {
      sparring: ([0, 1, 2] as const).map((v) => ({ v, night: night({ sparring: v }), cost: whole({ sparring: v }, { sparring: 0 }) })),
      site: (["home", "altitude", "topgym"] as CampSite[]).map((v) => ({ v, night: night({ site: v, guest: v === "topgym" ? topGymFor(w, f)?.id : undefined }), cost: whole({ site: v }, { site: "home" }) })),
      drill: ([undefined, "strike", "grapple"] as (Drill | undefined)[]).map((v) => ({ v, night: night({ drill: v }), cost: whole({ drill: v }, { drill: undefined }), over: drillOver({ ...camp, drill: v }, left) })),
      fly: FLIES.map((v) => ({ v, night: night({ fly: v }) })),
      nutrition: ([0, 1, 2] as const).map((v) => ({ v, cut: cutRead(w, f, b, left, { nutrition: v }), cost: whole({ nutrition: v }, { nutrition: 0 }) })),
      cut: (["early", "standard", "late"] as Camp["cut"][]).map((v) => ({ v, cut: cutRead(w, f, b, left, { cut: v }) })),
    };
  }, [sig]);

  const price = (p: CampPick, whole: number, on: boolean) => {
    if (!camp.paid) return whole ? `${money(Math.round(whole * share))} for the camp` : "Free";
    if (on) return whole ? "Paid" : "Free";
    const more = swapCost(w, f, b, camp, p);
    return more ? `${money(more)} more` : "Nothing more to pay";
  };
  const worth = (v: number, on: boolean): { does: ReactNode; tone?: "good" | "bad" } => {
    const d = Math.round(v * 100) - Math.round(r.night * 100);
    return on ? { does: "As the camp stands" } : d === 0 ? { does: "No different on the night" } : { does: `${d > 0 ? "+" : "−"}${Math.abs(d)} on the night`, tone: d > 0 ? "good" : "bad" };
  };
  const chosen = (k: CampPick["k"], v: unknown) => (pend?.k === k ? pend.v === v : (k === "site" ? (camp.site ?? "home") : camp[k as "sparring"]) === v);

  /** Under a row whose change costs money: what it is, what it costs, and the two answers. */
  const pay = (k: CampPick["k"]) => {
    if (pend?.k !== k) return null;
    const cost = swapCost(w, f, b, camp, pend);
    const word = pickText(w, f, opp, pend);
    const no = cantPay(w, cost);
    return (
      <div className="camp-pay" role="status">
        <span>
          <b>{word.charAt(0).toUpperCase() + word.slice(1)}{k === "nutrition" ? "" : ` for the ${plural(left, "week")} left`}:</b> {money(cost)} more.
          {no ? ` ${no}` : " Nothing comes back for what's already paid."}
        </span>
        <button type="button" className="btn sm primary" disabled={!!no} onClick={() => make(pend)}>Pay {money(cost)}</button>
        <button type="button" className="btn sm" onClick={() => setPend(null)}>Keep it as it is</button>
      </div>
    );
  };

  const limit = boutLimit(b);
  const cut = ((f.walk - limit) / f.walk) * 100;
  // Walking inside the limit (a heavyweight, a spot a division up): no cut to pay for or to plan.
  const bare = noCut(f, limit);
  const away = b.limit ? "" : awayText(f, b.div);
  const his = opp?.sex === "F" ? "her" : "his";
  const His = opp?.sex === "F" ? "Her" : "His";
  const rec = opp ? drillFor(f, opp) : null;
  const factor = cutFactor(w, b.promo);
  const cutDoes = (c: ReturnType<typeof cutRead>) => {
    const d = c.drain * factor;
    const lost = [["cardio", d * 25], ["chin", d * 18]].filter(([, v]) => (v as number) >= 0.5).map(([k, v]) => `${k} −${Math.round(v as number)}%`);
    // The size a late cut brings back overnight, against the strength the drain takes.
    const strong = Math.round(c.size * 10 - d * 8);
    return (
      <>
        {capital(oneIn(c.miss))}{c.hyd ? `, fails the water test 1 in ${Math.max(2, Math.round(1 / c.hyd))}` : ""}.{" "}
        {lost.length ? `On the night: ${lost.join(", ")}` : "Nothing lost on the night"}{Math.abs(c.size) >= 0.02 && strong ? `, ${c.size > 0 ? "bigger" : "smaller"} (strength ${strong > 0 ? "+" : "−"}${Math.abs(strong)}%)` : ""}.
      </>
    );
  };
  return (
    <Panel title="Fight camp" hint={`${money(Math.round(camp.cost * share))}${camp.paid ? " paid" : ", due on Monday"}. ${over ? (weighed ? "The camp is done, and so is the scale." : "The camp's weeks are done: only the cut is left to settle.") : camp.paid ? `A change counts for the ${plural(left, "week")} left.` : "Every change is free until then."}`}>
      {over ? (
        <dl className="cp-was">
          <div><dt>Sparring partners</dt><dd>{SPARRING_NAMES[camp.sparring]}</dd></div>
          <div><dt>Where</dt><dd>{camp.site === "topgym" ? w.gyms[camp.guest ?? ""]?.name ?? "A top gym" : SITE_NAMES[camp.site ?? "home"]}</dd></div>
          {opp && <div><dt>Partners who fight like {opp.surname}</dt><dd>{camp.drill ? (camp.drill === "strike" ? `${His} striking` : `${His} wrestling and grappling`) : "Nobody"}</dd></div>}
          {weighed && !bare && <div><dt>The cut</dt><dd>{CUT_NAMES[camp.cut]}, {NUTRITION_NAMES[camp.nutrition].toLowerCase()}</dd></div>}
        </dl>
      ) : (
        <>
          <Row
            title="Sparring partners"
            note={say("Better ones sharpen you for the night, and the film work goes faster.")}
            cells={sums.sparring.map((x) => ({ on: chosen("sparring", x.v), name: SPARRING_NAMES[x.v], price: price({ k: "sparring", v: x.v }, x.cost, camp.sparring === x.v), ...worth(x.night, camp.sparring === x.v), pick: () => set({ k: "sparring", v: x.v }) }))}
          >
            {pay("sparring")}
          </Row>
          <Row
            title="Where"
            note={camp.site === "topgym" ? say(`At ${w.gyms[camp.guest ?? ""]?.name ?? "a top gym"} its coaches count where they're better than yours.`) : "Altitude builds the gas tank; at a top gym its coaches count where they're better."}
            cells={sums.site.map((x) => ({ on: chosen("site", x.v), name: x.v === "topgym" ? topGymFor(w, f)?.name ?? "A top gym" : SITE_NAMES[x.v], price: price({ k: "site", v: x.v }, x.cost, (camp.site ?? "home") === x.v), ...worth(x.night, (camp.site ?? "home") === x.v), pick: () => set({ k: "site", v: x.v }) }))}
          >
            {pay("site")}
          </Row>
          {opp && rec && (
            <Row
              title={`Partners who fight like ${opp.surname}`}
              note={`The coaches expect ${withStyle(rec.plan)}.`}
              cells={sums.drill.map((x) => {
                const off = x.over && x.v ? Math.round((1 - DRILL_BLUNT[x.v]) * x.over.share * 100) : 0;
                const w1 = worth(x.night, camp.drill === x.v);
                return {
                  on: chosen("drill", x.v),
                  name: !x.v ? "Nobody" : x.v === "strike" ? `${His} striking` : `${His} wrestling and grappling`,
                  price: price({ k: "drill", v: x.v }, x.cost, camp.drill === x.v),
                  does: x.v ? <>{off ? `Takes ${off}% off ${his} ${DRILL_NAMES[x.v]}` : "Comes as no surprise"}</> : w1.does,
                  tone: x.v && off ? ("good" as const) : w1.tone,
                  tag: x.v === rec.k ? "Coaches' pick" : undefined,
                  pick: () => set({ k: "drill", v: x.v }),
                };
              })}
            >
              {pay("drill")}
            </Row>
          )}
        </>
      )}
      <Trip w={w} f={f} b={b} camp={camp} night={sums.fly} worth={worth} />
      {weighed ? null : (
        <>
          <GuideMark at="team" value={camp.nutrition}>
            <Row
              title="Help with the cut"
              note={bare ? "There's no weight to cut for this one: doing it yourself is enough." : "The scale is the day before. A miss costs 20 to 30% of the purse."}
              cells={sums.nutrition.map((x) => ({ on: chosen("nutrition", x.v), name: NUTRITION_NAMES[x.v], price: price({ k: "nutrition", v: x.v }, x.cost, camp.nutrition === x.v), does: bare ? "Nothing to cut" : cutDoes(x.cut), pick: () => set({ k: "nutrition", v: x.v }) }))}
            >
              {pay("nutrition")}
            </Row>
          </GuideMark>
          {bare ? (
            <p className="cp-q"><b>The cut</b> {f.walk} lb walking, inside the {limit} lb limit{away ? ` at ${DIVISIONS[b.div].name.toLowerCase()}, ${away}` : ""}: nothing to take off.</p>
          ) : (
            <Row
              title="The cut"
              note={<>{f.walk} lb walking, {limit} lb on the scale{b.kind === "title" || b.kind === "vacant" || b.kind === "interim" ? ", no allowance" : ", a pound allowed"}: {aAn(cut.toFixed(1))} <b className={cutWord(cut).tone}>{cut.toFixed(1)}%</b> cut.</>}
              cells={sums.cut.map((x) => ({ on: camp.cut === x.v, name: CUT_NAMES[x.v], price: x.v === "early" ? "The weight comes off through the camp" : x.v === "late" ? "The weight stays on until fight week" : "Some by diet, the rest in water", does: cutDoes(x.cut), pick: () => set({ k: "cut", v: x.v }) }))}
            />
          )}
        </>
      )}
    </Panel>
  );
}

/** "Grinder game plan, takedowns relentless" → "a grinder game plan, takedowns relentless". */
const withStyle = (plan: string) => `${aAn(plan)} ${lowerStart(plan)}`;

/**
 * A fight abroad, or up in thin air: fly in for fight week like most do, or go early and settle in
 * (career/trip.ts). Free to change until the plane leaves; an early trip is paid for that day.
 */
function Trip({ w, f, b, camp, night, worth }: { w: World; f: Fighter; b: Bout; camp: Camp; night: { v: (typeof FLIES)[number]; night: number }[]; worth: (v: number, on: boolean) => { does: ReactNode; tone?: "good" | "bad" } }) {
  const t = tripOf(w, f, b);
  if (!t) return null;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const theirs = opp ? theirTrip(w, opp, b) : null;
  const left = b.day - w.day;
  const fly = camp.fly ?? "week";
  const there = camp.flew !== undefined;
  const best = bestFly(t, left);
  const cells = night
    .map((x) => {
      const nowOnly = x.v !== "week" && left <= FLY_DAYS[x.v] && canFly(x.v, left) && !there;
      const cost = flyCost(w, b, x.v);
      const poor = x.v !== "week" && !there && fly !== x.v ? cantPay(w, cost) : null;
      return {
        on: fly === x.v,
        name: nowOnly ? "Fly now" : FLY_NAMES[x.v],
        price: x.v === "week" ? "The promotion pays" : there && fly === x.v ? "Paid" : `${money(cost)}, paid on the day`,
        ...worth(x.night, fly === x.v),
        tag: !there && x.v === best && x.v !== "week" ? "Settles it" : undefined,
        off: there && fly !== x.v ? "Already there" : !canFly(x.v, left) && !there ? "Too late to go that early" : poor ?? undefined,
        pick: () => {
          if (there || fly === x.v) return;
          toast(chooseFly(w, f, b, x.v), "good");
          changed();
        },
      };
    })
    .filter((o, i, all) => o.name !== "Fly now" || all.findIndex((x) => x.name === "Fly now") === i);
  const days = b.day - flightDay(b, camp);
  const left2 = nightText(t, days);
  return (
    <Row
      title={`The trip to ${t.to.city}`}
      note={
        <>
          {tripText(t)}. {there ? `The team has been there since ${fmtDate(camp.flew!, { year: false })}` : fly === "week" ? "Flying in for fight week" : `Flying on ${fmtDate(flightDay(b, camp), { year: false })}`}: <b className={left2.startsWith("settled") ? "good" : "warn"}>{left2}</b>.
          {opp && theirs && (theirs.trip.hours || theirs.trip.high) ? ` ${opp.surname} has a trip to make too.` : opp && !theirs ? ` ${opp.surname} lives on local time.` : ""}
        </>
      }
      cells={cells}
    />
  );
}

// ---------- the team ----------

/** What the rest of the team has to say, each with the fix as the answer. (The first one is on the stage.) */
function TeamVoices({ w, f, list, onTape }: { w: World; f: Fighter; list: CampWarning[]; onTape: () => void }) {
  if (!list.length) return null;
  return (
    <Panel title="From the team" hint={`${list.length} more to look at`}>
      <div className="cp-voices">
        {list.map((x) => {
          const c = campVoice(w, f, x.from);
          return (
            <Beat key={x.from + x.text} v={c.v} about={c.about} say={x.text}>
              {x.fix && <button className="btn sm" onClick={() => fixWarning(w, f, x.fix!.act, onTape)}>{x.fix.label}</button>}
            </Beat>
          );
        })}
      </div>
    </Panel>
  );
}

const warningsOf = (w: World, f: Fighter, b: Bout, line: CampLine): CampWarning[] =>
  campWarnings(w, f, b, line).sort((x, y) => Number(y.tone === "bad") - Number(x.tone === "bad"));

// ---------- readiness ----------

/** Where the gauge sits: -0.75..0.75 across the track, the five words in five equal bands. */
const at = (v: number) => `${((Math.max(-0.75, Math.min(0.75, v)) + 0.75) / 1.5) * 100}%`;
/** A part's bar: as long as its share of the most one part can bring. */
const SPAN = 0.4;
const wide = (v: number) => `${Math.max(2, (Math.min(SPAN, Math.abs(v)) / SPAN) * 100)}%`;

/** What readiness is made of: the numbers the fight reads, today and as they'd stand on the night. */
function ReadyPanel({ r, hurt }: { r: Ready; hurt?: string }) {
  return (
    <Panel title="Readiness" hint={`${prepText(r.night)} on the night, ${prepText(r.now).toLowerCase()} today${hurt ? `. The ${lowerStart(hurt)} comes off on top of it` : ". These are the points the fight reads"}.`}>
      <div className="cp-gauge" role="img" aria-label={`Readiness now: ${prepText(r.now)}. On the night: ${prepText(r.night)}.`}>
        <i className="now" style={{ left: at(r.now) }} title={`Today: ${prepText(r.now)}`} />
        <i className="night" style={{ left: at(r.night) }} title={`On the night: ${prepText(r.night)}`} />
      </div>
      <p className="cp-words"><span>Badly underprepared</span><span className="cp-marks"><i className="now" /> Today, {pts(r.now)} <i className="night" /> On the night, {pts(r.night)}</span><span>Peaking</span></p>
      <ul className="cp-parts">
        {r.parts.map((p) => (
          <li key={p.k}>
            <h4>{p.name}</h4>
            <span className="cp-bar" aria-hidden="true"><i className={p.night < 0 ? "neg" : "pos"} style={{ width: wide(p.night) }} /></span>
            <p className="cp-n"><b className={toneOf(p.night)}>{pts(p.night)}</b></p>
            <p className="cp-why">{Math.round(p.now * 100) !== Math.round(p.night * 100) ? `${pts(p.now)} today. ` : ""}{capital(p.note)}</p>
          </li>
        ))}
      </ul>
      <p className="tiny dim">The report counts at the scout's own odds: a wrong line only shows on the night.</p>
    </Panel>
  );
}

// ---------- the corner ----------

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
function CornerPanel({ w, f, b }: { w: World; f: Fighter; b: Bout }) {
  const c = cornerOf(w, f, b);
  const fc = w.career.fc[f.id];
  const head = fc?.team?.head ? fc.staff?.head : undefined;
  const t = head ? trustOf(head) : null;
  const free = c.seats - c.crew.length;
  const say = wordsFor(w, f);
  // An agency's client brings the gym's people: there's no team of their own to send the agency to.
  const client = w.career.mode === "manager";
  return (
    <Panel title={say("Your corner")} hint={`${c.seats + 1} in the corner, and the cutman`} acts={client ? undefined : <Link to="/team" className="btn sm">The team</Link>}>
      <ul className="cp-seats">
        <li>
          <span>Chief</span>
          <b>{say(c.chief)}</b>
          <p>The calls between rounds{t !== null ? `, and the mind: trust ${trustWord(t).toLowerCase()}` : ""}</p>
        </li>
        {c.crew.map((p) => (
          <li key={p.id}>
            <span>{STAFF_ROLES.find((r) => r.id === p.role)!.name.replace("Strength and conditioning coach", "S&C coach")}</span>
            <b>{staffName(p)}</b>
            <p>{SEAT[p.role]}</p>
          </li>
        ))}
        {free > 0 && (
          <li className="none">
            <span>{free === 1 ? "A seat" : `${free} seats`}</span>
            <b>Empty</b>
            <p>{client ? "Nobody else from the gym travels" : "An S&C coach or a striking, wrestling or grappling coach of your own would sit here"}</p>
          </li>
        )}
        <li>
          <span>Cutman</span>
          <b>The promotion's</b>
          <p>Cuts and swelling</p>
        </li>
      </ul>
    </Panel>
  );
}

// ---------- the page ----------

export function CampTab(p: FightTabProps) {
  const { w, f, b, camp, open } = p;
  const line = campLine(w, f, b);
  const odds = assists(w).odds;
  const { read, busy } = useFightRead(w, b, f, odds);
  if (!line) return null;
  const r = readiness(w, f, b, line);
  const warnings = warningsOf(w, f, b, line);
  const onTape = () => open("opponent");
  const win = odds ? <Fig n={read ? `${Math.round((read.me.win / read.n) * 100)}%` : "…"} k={busy ? "To win: playing it…" : `To win, over ${read?.n ?? FIGHTS} fights`} /> : null;
  // The first of the team's warnings is on the stage, unless fight week's question stands there.
  const rest = p.first ? warnings : warnings.slice(1);
  return (
    <>
      <Stage {...campStage({ ...p, line, r, warnings, onTape, win })} />
      <div className="wrap page-body cp-page">
        <div className="stack">
          <CampBoard w={w} f={f} line={line} />
          <CampChoices w={w} f={f} b={b} camp={camp} r={r} />
        </div>
        <aside className="stack">
          <ReadyPanel r={r} hurt={f.injury && f.injury.until > b.day ? f.injury.name : undefined} />
          <TeamVoices w={w} f={f} list={rest} onTape={onTape} />
          <CornerPanel w={w} f={f} b={b} />
        </aside>
      </div>
    </>
  );
}
