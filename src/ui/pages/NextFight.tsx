import { isBeltFight, stakeFor } from "../../world/belts";
import { traitsOf, fightStyle, gameTag } from "../../world/fightstyle";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, slotOf } from "../../data/fightstyles";
import { useEffect, useState } from "react";
import { ageAt, fmtDate, durationText } from "../../core/time";
import { frameFit } from "../../data/body";
import { heightText, money, noticeText, pct, plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { ATTR_INFO, GROUP_NAMES, PILLARS, ovr, pillarRating, type AttrKey } from "../../model/attributes";
import type { Bout, Camp, Fighter, World, CampSite, Drill } from "../../model/types";
import {
  BOTTOM_TEXT, DEF_TEXT, PRESETS, SCALE_TEXT, STYLE_BOTTOM, STYLE_DESC, STYLE_NAMES, STYLE_TD, STYLE_TOP, TAKEDOWN_TEXT, TARGET_DESC, TARGET_TEXT, TOP_TEXT, preset, styleGround, suggestPlan,
  type BottomMode, type DefMode, type FightPlan, type PlanStyle, type Target, type TopMode,
} from "../../engine/plan";
import { winChance } from "../../engine/sim";
import { CUT_NAMES, NUTRITION_NAMES, SPARRING_NAMES, campScale, changeCamp, pickText, startCamp, swapCost, drillFor, DRILL_NAMES, DRILL_WEEK, type CampPick } from "../../career/camp";
import { weeksToCome } from "../../career/campmix";
import { bestFly, canFly, chooseFly, FLIES, FLY_DAYS, FLY_NAMES, flightDay, flyCost, nightText, theirTrip, tripOf, tripText } from "../../career/trip";
import { fightInputFor, ringRust } from "../../world/results";
import { cardStanding } from "../../world/amateur";
import { withRng } from "../../world/core";
import { finishLine, finishTally } from "../../world/finishes";
import { billNo, seriesLine, storyLabel } from "../../world/stories";
import { changed, toast, useWorld } from "../../state/store";
import { pushBack } from "../../career/coachread";
import { Link, useRoute } from "../router";
import { AttrValue, Empty, FighterLink, Flag, OptRow, Panel, Seg, Tabs, TraitsVersus, ReachVersus, Versus } from "../components";
import { QuickTape } from "../tape";
import { Icons } from "../icons";
import { FighterSwitch } from "./Training";
import { NextFightCard } from "./Home";
import { Band } from "../art";
import { BoutPreview } from "./Events";
import { moneyline, oddsOf } from "../../world/odds";
import { topGymFor, SITE_NAMES } from "../../career/staff";
import { RangeBattle } from "../range";
import { GroundBattle, GROUND_FIGHTS } from "../ground";
import { bestRange, craftWords, edgesFor, planRange, rangeEdges, rangeSide, RANGE_NAMES } from "../../engine/range";
import { scoutReport, type MethodSplit } from "../../world/scouting";
import { useHistory } from "../../state/history";
import { clock } from "../../core/time";
import { MatchupPanel, StylePlan } from "../stylematch";
import { CoachReadBox, FilmRoom, PlanRead, ScoutReport } from "../filmroom";
import { assists } from "../../career/difficulty";
import { attrRange, fogWidth, setCampPlan } from "../../career/intel";
import { awayText, boutLimit, cutWord, noCut, onNight, sizeGap } from "../../career/shortnotice";
import { campLine } from "../../career/campline";
import { unreadReport } from "../../career/waiting";
import { CampTimeline, CornerPanel, ReadinessPanel, TeamWarnings } from "../camptimeline";
import { GuideMark } from "../guide";
import { FightWeekBoard } from "../fightweek";

/** The page's parts (team-and-camp.md 2.5): the camp, the opponent, the game plan, and fight week on one screen. */
type NfTab = "camp" | "opponent" | "plan" | "week";
const NF_TABS: { id: NfTab; label: string }[] = [
  { id: "camp", label: "Camp" },
  { id: "opponent", label: "Opponent" },
  { id: "plan", label: "Game plan" },
  { id: "week", label: "Fight week" },
];

function savedTab(): NfTab {
  try {
    const t = sessionStorage.getItem("mmam:nf-tab") as NfTab | null;
    return t && NF_TABS.some((x) => x.id === t) ? t : "camp";
  } catch {
    return "camp";
  }
}

export function NextFight({ id }: { id?: string }) {
  const w = useWorld();
  const route = useRoute();
  const [tab, setTabState] = useState<NfTab>(savedTab);
  const setTab = (t: NfTab) => {
    setTabState(t);
    try {
      sessionStorage.setItem("mmam:nf-tab", t);
    } catch {
      /* private mode */
    }
  };
  // A link can open a tab of its own (Home's "Read it" opens the report): #/fight?tab=opponent.
  const asked = route.query.get("tab");
  useEffect(() => {
    if (asked && NF_TABS.some((x) => x.id === asked)) setTab(asked as NfTab);
  }, [route.path, asked]);
  const fid = id && w.career.fc[id] ? id : w.career.fighters[0];
  const f = w.fighters[fid];
  const fc = w.career.fc[fid];
  // Home asks for what hasn't been seen: the camp's set-up once its page has been open, the report
  // once the opponent's has (career/waiting.ts).
  const bid = f?.booked;
  useEffect(() => {
    const bout = bid ? w.bouts[bid] : undefined;
    if (!f || !bout || bout.status !== "booked" || bout.pending) return;
    const c = w.career.fc[fid]?.camp;
    if (tab === "camp" && c && !c.looked) {
      c.looked = true;
      changed();
    } else if (tab === "opponent") {
      const m = unreadReport(w, f, bout);
      if (m) {
        m.read = true;
        changed();
      }
    }
  }, [tab, bid, fid]);
  if (!f || !fc) return <div className="wrap page-body"><Empty title="No fighter" /></div>;
  const b = f.booked ? w.bouts[f.booked] : null;
  if (!b || b.status !== "booked" || b.pending) {
    return (
      <>
        <Band eyebrow="Fight camp" title="Next fight" sub="When a fight is signed, the camp starts here: the opponent, the cut, the partners and the game plan." />
        <div className="wrap page-body">
          <div className="row" style={{ marginBottom: 16 }}><FighterSwitch w={w} id={fid} base="/fight" /></div>
          <div className="grid"><div className="c8"><NextFightCard w={w} f={f} /></div></div>
        </div>
      </>
    );
  }
  if (!fc.camp || fc.camp.bout !== b.id) startCamp(w, f, b);
  const camp = fc.camp!;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const onPlan = (p: FightPlan) => {
    // A coach of your own with an ego says so when the plan turns against his read (career/coachread.ts).
    const word = pushBack(w, f, camp, camp.plan, p);
    setCampPlan(w, camp, p);
    if (word) toast(word, "info");
    changed();
  };
  const am = PROMOTIONS[b.promo].tier === "amateur";
  // The weeks played forward: only on the camp tab, where they show.
  const line = tab === "camp" ? campLine(w, f, b) : null;
  return (
    <>
      <FightHeader w={w} b={b} f={f} opp={opp} tabs={<Tabs<NfTab> tabs={NF_TABS} value={tab} onChange={setTab} />} />
      <div className="wrap page-body">
        {w.career.fighters.length > 1 && <div className="row" style={{ marginBottom: 16 }}><FighterSwitch w={w} id={fid} base="/fight" /></div>}
        {tab !== "week" && b.day - w.day <= 3 && b.status === "booked" && <FightWeekStrip w={w} f={f} b={b} onOpen={() => setTab("week")} />}
        {tab === "week" && <FightWeekBoard w={w} f={f} b={b} />}
        {tab === "camp" && (
          <div className="grid">
            {line && <div className="c12"><CampTimeline w={w} f={f} b={b} line={line} /></div>}
            <div className="c7 stack">
              {line && <TeamWarnings w={w} f={f} b={b} line={line} onTape={() => setTab("opponent")} />}
              <CampPanel w={w} f={f} b={b} camp={camp} />
            </div>
            <div className="c5 stack">
              {line && <ReadinessPanel w={w} f={f} b={b} camp={camp} line={line} />}
              <CornerPanel w={w} f={f} b={b} />
              {assists(w).odds && <Odds w={w} b={b} f={f} />}
            </div>
          </div>
        )}
        {tab === "opponent" && (
          <div className="grid">
            <div className="c6 stack">
              <GuideMark at="report"><ScoutReport w={w} f={f} opp={opp} b={b} plan={camp.plan} /></GuideMark>
              <FilmRoom w={w} opp={opp} />
              <Scouting w={w} opp={opp} me={f} />
            </div>
            <div className="c6 stack">
              <Panel title="Side by side" hint="The better number on each row in colour" acts={<span className="row tight"><Link to={`/compare/${f.id}/${opp.id}`} className="btn sm">Compare in full</Link><Link to={`/fighter/${opp.id}`} className="btn sm">{opp.surname}'s profile</Link></span>}>
                <QuickTape w={w} me={f} opp={opp} promo={b.promo} day={b.day} />
              </Panel>
              <TaleOfTheTape w={w} f={f} opp={opp} b={b} />
              <MatchupPanel me={f} opp={opp} />
              <div className="panel"><BoutPreview w={w} b={b} tape={false} /></div>
            </div>
          </div>
        )}
        {tab === "plan" && (
          <div className="grid">
            <div className="c7 stack">
              <GuideMark at="plan" value={camp.plan}><CoachReadBox w={w} f={f} camp={camp} onPlan={onPlan} /></GuideMark>
              <PlanRead w={w} f={f} opp={opp} camp={camp} />
              <StylePlan me={f} opp={opp} plan={camp.plan} onPlan={onPlan} pick={camp.pick} onPick={(id) => { camp.pick = id; changed(); }} />
              <PlanEditor plan={camp.plan} onChange={onPlan} suggest={!assists(w).suggest ? undefined : () => suggestPlan(f.attrs, opp.attrs, f.reach - opp.reach, edgesFor(f, opp, am), { me: fightStyle(f), opp: fightStyle(opp) })} me={f} opp={opp} hideAdvice={!assists(w).suggest} />
            </div>
            <div className="c5 stack">
              <Panel title="The range battle" hint="Where each one is at their best, and the edge there">
                <RangeBattle me={f} opp={opp} plan={camp.plan} onPlan={onPlan} am={am} />
              </Panel>
              {/* The plan's ground game, in numbers: change "on top" or "on the bottom" and they follow. */}
              <Panel title="The ground battle" hint={`Takedowns, top time and submissions in ${GROUND_FIGHTS} simulated fights with this plan`}>
                <GroundBattle w={w} b={b} me={f} opp={opp} plan={camp.plan} />
              </Panel>
              {assists(w).odds && <Odds w={w} b={b} f={f} />}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/** Fight week under way: a line over the other tabs, to the one where it's all in one place. */
function FightWeekStrip({ w, f, b, onOpen }: { w: World; f: Fighter; b: Bout; onOpen: () => void }) {
  const wait = w.inbox.find((m) => m.ref === b.id && m.fighter === f.id && m.needs && !m.done && !m.past && (m.kind === "media" || m.kind === "weighin"));
  const days = b.day - w.day;
  return (
    <div className="sn-strip calm fw-strip">
      <b>Fight week</b>
      <span className="sn-why">{wait ? `${wait.subject}: it waits on you.` : days <= 0 ? "Fight night is today." : `${days} ${days === 1 ? "day" : "days"} to go: media day, the scale, the face-off and the walkout in one place.`}</span>
      <button type="button" className="btn sm primary" onClick={onOpen}>{wait ? "Answer it" : "Open fight week"}</button>
    </div>
  );
}

function FightHeader({ w, b, f, opp, tabs }: { w: World; b: Bout; f: Fighter; opp: Fighter; tabs?: React.ReactNode }) {
  const ev = w.events[b.ev];
  const title = isBeltFight(b);
  const days = b.day - w.day;
  const odds = oddsOf(b);
  const mine = b.a === f.id ? "a" : "b";
  const myP = b.odds === undefined ? 0.5 : mine === "a" ? b.odds : 1 - b.odds;
  const me = cardStanding(w, f, ev?.promo);
  const them = cardStanding(w, opp, ev?.promo);
  const away = awayText(f, b.div);
  return (
    <Band
      eyebrow={<>{title && <span className={`tag ${b.kind === "bmf" ? "bmf" : "gold"}`}>{stakeFor(w, b, f.id, true)}</span>}{b.farewell === f.id && <span className="tag gold">Farewell fight</span>}{storyLabel(b, w) && !b.farewell && <span className="tag">{storyLabel(b, w)}</span>}<span>{ev?.name}</span><span className="dim">·</span><span>{fmtDate(b.day, { dow: true })}</span></>}
      first={`${f.surname} vs`}
      title={`${opp.surname}${billNo(w, b)}`}
      sub={`${ev?.venue}, ${ev?.city} · ${b.rounds} × ${b.roundSec / 60} min · ${b.limit ? `${b.limit} lb catchweight` : `${DIVISIONS[b.div].name} (${boutLimit(b)} lb)${away ? `, ${away}` : ""}`}${b.shortNotice && b.sub === f.id ? ` · stepped in on ${b.notice !== undefined ? noticeText(b.notice) : "short notice"}` : b.shortNotice ? " · new opponent on short notice" : ""}`}
      word={opp.surname}
      size="sm"
      tabs={tabs}
      right={
        odds ? (
          <div className="nf-odds">
            <div className="duo">
              <div><div className={`odds ${myP >= 0.5 ? "fav" : "dog"}`}>{mine === "a" ? odds.a : odds.b}</div><div className="k">{f.surname}{b.open !== undefined && b.odds !== undefined && Math.abs(b.open - b.odds) >= 0.01 ? ` · opened ${moneyline(mine === "a" ? b.open : 1 - b.open)}` : ""}</div></div>
              <div className="vs">VS</div>
              <div><div className={`odds ${myP < 0.5 ? "fav" : "dog"}`}>{mine === "a" ? odds.b : odds.a}</div><div className="k">{opp.surname}</div></div>
            </div>
            <div className="nf-chance" title="What the bookmakers' line says, as a chance to win">
              <span>{Math.round(myP * 100)}%</span>
              <i aria-hidden="true"><em style={{ width: `${Math.round(myP * 100)}%` }} /></i>
              <span>{Math.round((1 - myP) * 100)}%</span>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="bignums">
        <div><div className="n">{days <= 0 ? "Tonight" : days}</div><div className="k">{days <= 0 ? "Fight night" : days === 1 ? "Day to go" : "Days to go"}</div></div>
        <div><div className="n">{me.rec}</div><div className="k"><span className="nf-corner a">{f.surname}</span> {me.am ? "Amateur · " : ""}{me.rank}</div></div>
        <div><div className="n">{them.rec}</div><div className="k"><Link to={`/fighter/${opp.id}`} className="nf-corner b">{opp.surname}</Link> {them.am ? "Amateur · " : ""}{them.rank}</div></div>
      </div>
      {seriesLine(w, b) && <p className="series-line band-series">{seriesLine(w, b)}</p>}
    </Band>
  );
}

/** The size gap, when one is there to tell: the pounds, and the height and reach of whoever is up at a weight on a short frame. */
function SizeNote({ f, opp, b }: { f: Fighter; opp: Fighter; b: Bout }) {
  const gap = sizeGap(f, opp, b.div, boutLimit(b));
  if (gap === undefined || (Math.abs(gap) < 0.25 && Math.abs(f.walk - opp.walk) < 6)) return null;
  const small = gap < 0 ? f : opp;
  const big = gap < 0 ? opp : f;
  const lb = Math.round(big.walk - small.walk);
  const short = frameFit(small, b.div) < -0.7 && big.height - small.height >= 2;
  // One fight above the weight, on a frame short for it: the tape shows the fighter as they'll be on the night.
  const slower = small.attrs.speed - onNight(small, b).attrs.speed;
  const carrying = slower >= 0.3 ? ` Carrying ${boutLimit(b)} lb on a ${heightText(small.height)} frame costs ${small.surname} about ${slower.toFixed(1)} of speed too: the numbers above are for this weight.` : "";
  const parts = [lb >= 3 ? `about ${lb} lb` : "", short ? `${Math.round(big.height - small.height)}" of height${big.reach - small.reach >= 2 ? ` and ${Math.round(big.reach - small.reach)}" of reach` : ""}` : ""].filter(Boolean).join(", ");
  if (!parts) return null;
  return (
    <p className={`small ${gap < 0 ? "warn" : "good"}`} style={{ marginTop: 8 }}>
      {gap < 0 ? `Giving away ${parts}: ${opp.surname} is the bigger, stronger fighter, and it tells on the fence and on the ground.` : `${opp.surname} gives away ${parts}: the strength and the power are ${f.surname}'s.`}{carrying}
    </p>
  );
}

function TaleOfTheTape({ w, f, opp, b }: { w: World; f: Fighter; opp: Fighter; b: Bout }) {
  const age = (x: Fighter) => ageAt(x.birth, w.day);
  const layoff = (x: Fighter) => (x.lastFight === null ? 0 : b.day - x.lastFight);
  // One fight above the weight costs a short frame: both as they'll be on the night.
  const me = onNight(f, b).attrs;
  const them = onNight(opp, b).attrs;
  // Very hard: his numbers are ranges until he is studied.
  const fog = fogWidth(w, opp);
  const est = fog ? (v: number) => `~${Math.round(v)}` : undefined;
  const rng = (k: AttrKey) => { const [lo, hi] = attrRange(w, { ...opp, attrs: them }, k, fog); return { b: fog ? (lo + hi) / 2 : them[k], fmtB: fog ? () => `${lo}–${hi}` : undefined }; };
  return (
    <Panel title="Tale of the tape">
      <div className="versus" style={{ marginBottom: 6 }}>
        <div className="l row tight" style={{ justifyContent: "flex-end" }}><Flag code={f.country} /> {f.surname}</div>
        <div className="m" />
        <div className="r row tight"><Flag code={opp.country} /> {opp.surname}</div>
      </div>
      <Versus label="Overall" a={ovr(me)} b={ovr(them)} fmtB={est} />
      <Versus label="Age" a={age(f)} b={age(opp)} fmt={(v) => v.toFixed(0)} higher="bad" />
      <Versus label="Height" a={f.height} b={opp.height} fmt={heightText} higher="none" />
      <ReachVersus a={f} b={opp} />
      <Versus label="Walks at (lb)" a={f.walk} b={opp.walk} fmt={(v) => v.toFixed(0)} higher="none" />
      <div className="versus"><div className="l">{cap(f.stance)}</div><div className="m">Stance</div><div className="r">{cap(opp.stance)}</div></div>
      <Versus label="Wins" a={f.rec.w} b={opp.rec.w} />
      <Versus label="Losses" a={f.rec.l} b={opp.rec.l} higher="bad" />
      <Versus label="Finish rate" a={f.rec.w ? (f.rec.koW + f.rec.subW) / f.rec.w : 0} b={opp.rec.w ? (opp.rec.koW + opp.rec.subW) / opp.rec.w : 0} fmt={(v) => pct(v)} />
      {PILLARS.map((p) => <Versus key={p} label={GROUP_NAMES[p]} a={pillarRating(me, p)} b={pillarRating(them, p)} fmtB={est} />)}
      <Versus label="Power" a={me.power} {...rng("power")} fmt={(v) => v.toFixed(0)} />
      <Versus label="Chin" a={me.chin} {...rng("chin")} fmt={(v) => v.toFixed(0)} />
      <Versus label="Cardio" a={me.cardio} {...rng("cardio")} fmt={(v) => v.toFixed(0)} />
      <Versus label="Takedown defence" a={me.tdd} {...rng("tdd")} fmt={(v) => v.toFixed(0)} />
      <Versus label="Since last fight" a={layoff(f)} b={layoff(opp)} fmt={(v) => (v ? durationText(v) : "debut")} higher="none" />
      <TraitsVersus a={f} b={opp} />
      {(f.stance !== opp.stance || f.stance === "switch") && <p className="small dim" style={{ marginTop: 8 }}>{f.stance === "switch" || opp.stance === "switch" ? "A switch hitter takes open stance when it suits" : "Southpaw against orthodox: an open-stance fight"}: the rear straight and the body kick to the open side land more for both, the jab less. In real fights neither stance wins more.</p>}
      <SizeNote f={f} opp={opp} b={b} />
      {(ringRust(layoff(f)) > 0 || ringRust(layoff(opp)) > 0) && <p className="small warn" style={{ marginTop: 8 }}>Ring rust: a fighter back after nine months or more has the timing off early, worst in round one.</p>}
    </Panel>
  );
}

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

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Scouting({ w, opp, me }: { w: World; opp: Fighter; me: Fighter }) {
  const fog = fogWidth(w, opp);
  const mid = (k: AttrKey) => { const [lo, hi] = attrRange(w, opp, k, fog); return (lo + hi) / 2; };
  const sorted = (Object.entries(opp.attrs) as [AttrKey, number][]).map(([k, v]) => [k, fog ? mid(k) : v] as [AttrKey, number]).sort((a, b) => b[1] - a[1]);
  const likely = !assists(w).likely ? null : suggestPlan(opp.attrs, me.attrs, opp.reach - me.reach, edgesFor(opp, me), { me: fightStyle(opp), opp: fightStyle(me) });
  const hist = useHistory(opp.id, opp.real, w.start);
  const rep = scoutReport(w, opp, me, hist ?? null);
  const fins = finishTally(w, opp).all;
  const n = rep.numbers;
  const r = opp.rec;
  const fin = r.w ? Math.round(((r.koW + r.subW) / r.w) * 100) : 0;
  const rounds = (xs: number[]) => xs.map((v, i) => (v > 0 ? `R${i + 1} ${v}` : null)).filter(Boolean).join(" · ");
  const share = (v?: number) => (v === undefined ? "–" : `${Math.round(v * 100)}%`);
  return (
    <Panel title={opp.sex === "F" ? "Her numbers" : "His numbers"} hint={n ? n.source : "no fight numbers yet"} acts={<Link to={`/fighter/${opp.id}`} className="btn sm">Profile</Link>}>
      <p>
        <b>{gameTag(opp).tag}</b> out of {w.gyms[opp.gym]?.name ?? "an unknown gym"}. Finishes {fin}% of wins.
      </p>
      <div className="sc-styles" aria-label={`How ${opp.surname} strikes, wrestles and grapples`}>
        {STYLE_KINDS.map((k) => {
          const s = FIGHT_STYLES[slotOf(fightStyle(opp), k).id];
          return (
            <div key={k} title={s.desc}>
              <span>{KIND_NAMES[k]}</span>
              <b>{s.name.replace(/\s*\(.*\)$/, "")}</b>
              <em>{s.how[0]}</em>
            </div>
          );
        })}
      </div>
      <MethodBar label="Wins" s={rep.wins} />
      <MethodBar label="Losses" s={rep.losses} />
      {fins.length > 0 && <p className="small" style={{ marginTop: 6 }}><span className="dim">Finishes with:</span> {finishLine(fins)}</p>}
      {rep.finishedIn.some((v) => v > 0) && <p className="small" style={{ marginTop: 6 }}><span className="dim">Finishes by round:</span> {rounds(rep.finishedIn)}{rep.stoppedIn.some((v) => v > 0) ? <><span className="dim"> · stopped:</span> {rounds(rep.stoppedIn)}</> : null}</p>}
      {n && (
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
      )}
      {n && n.head !== undefined && (
        <p className="small" style={{ marginTop: 6 }}>
          <span className="dim">Lands to the</span> head {share(n.head)}, body {share(n.body)}, legs {share(n.leg)}{n.dist !== undefined ? <><span className="dim">; at distance</span> {share(n.dist)}, <span className="dim">clinch</span> {share(n.clinch)}, <span className="dim">ground</span> {share(n.ground)}</> : null}.
        </p>
      )}
      {rep.byRound && <p className="small"><span className="dim">Significant strikes by round, last {rep.byRound.fights} fights:</span> {rep.byRound.r.map((v, i) => `R${i + 1} ${v}`).join(" · ")}</p>}
      {rep.notes.length > 0 && (
        <div className="stack" style={{ margin: "10px 0", gap: 4 }}>
          {rep.notes.map((x) => <div key={x.t} className={`small sc-note ${x.good ? "good" : "warn"}`}><span className="note-i">{x.good ? <Icons.check /> : <Icons.alert />}</span><span>{x.t}</span></div>)}
        </div>
      )}
      {rep.recentLosses.length > 0 && <p className="tiny dim">Last beaten by: {rep.recentLosses.map((x) => `${x.opp} (${x.how}${x.year ? `, ${x.year}` : ""})`).join("; ")}.</p>}
      <div className="sc-dh">
        <div>
          <div className="sc-dh-h good">Dangerous</div>
          {sorted.slice(0, 4).map(([k, v]) => (
            <div key={k} className="sc-dh-row"><span>{ATTR_INFO[k].name}</span>{fog ? <b className="small">{attrRange(w, opp, k, fog).join("–")}</b> : <AttrValue v={v} />}</div>
          ))}
        </div>
        <div>
          <div className="sc-dh-h bad">Holes</div>
          {sorted.slice(-4).reverse().map(([k, v]) => (
            <div key={k} className="sc-dh-row"><span>{ATTR_INFO[k].name}</span>{fog ? <b className="small">{attrRange(w, opp, k, fog).join("–")}</b> : <AttrValue v={v} />}</div>
          ))}
        </div>
      </div>
      {likely && <p className="small muted" style={{ marginTop: 10 }}>
        Expected game plan: <b>{STYLE_NAMES[likely.style]}</b>, takedowns {TAKEDOWN_TEXT[likely.takedowns].toLowerCase()}, {TARGET_TEXT[likely.target].toLowerCase()}{likely.top !== "balanced" ? `, ${TOP_TEXT[likely.top].toLowerCase()} on top` : ""}{likely.bottom === "getup" ? ", straight back up from underneath" : likely.bottom === "guard" ? ", attacks off the back" : ""}.
      </p>}
    </Panel>
  );
}

/**
 * The camp's choices: who helps, where, and the cut. They can be changed any time before the fight.
 * Until the camp is paid for a change is free; after that it costs the difference for the weeks
 * left, and the row asks before it's paid. A change counts for the weeks left (career/campmix.ts).
 */
function CampPanel({ w, f, b, camp }: { w: World; f: Fighter; b: Bout; camp: Camp }) {
  const [pend, setPend] = useState<CampPick | null>(null);
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const left = weeksToCome(w.day, b.day);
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
  /** What a row shows as chosen: the change waiting to be paid for, else what's set. */
  const at = <K extends CampPick["k"]>(k: K) => (pend?.k === k ? pend.v : k === "site" ? (camp.site ?? "home") : camp[k as "sparring"]) as Extract<CampPick, { k: K }>["v"];
  // The last Monday behind it, only the cut is left to settle.
  const over = camp.paid && left === 0;
  const pay = (k: CampPick["k"]) => {
    if (pend?.k !== k) return null;
    const cost = swapCost(w, f, b, camp, pend);
    const word = pickText(w, f, opp, pend);
    const short = cost > w.career.money;
    return (
      <div className="camp-pay" role="status">
        <span>
          <b>{word.charAt(0).toUpperCase() + word.slice(1)}{k === "nutrition" ? "" : ` for the ${plural(left, "week")} left`}:</b> {money(cost)} more.
          {short ? ` The bank holds ${money(Math.max(0, w.career.money))}.` : " Nothing comes back for what's already paid."}
        </span>
        <button type="button" className="btn sm primary" disabled={short} onClick={() => make(pend)}>Pay {money(cost)}</button>
        <button type="button" className="btn sm" onClick={() => setPend(null)}>Keep it as it is</button>
      </div>
    );
  };
  const limit = boutLimit(b);
  const cut = ((f.walk - limit) / f.walk) * 100;
  // Walking inside the limit (a heavyweight, a spot a division up): no cut to pay for or to plan.
  const bare = noCut(f, limit);
  const away = b.limit ? "" : awayText(f, b.div);
  return (
    <Panel title="Fight camp" hint={over ? "The camp's weeks are done: only the cut is left to settle" : camp.paid ? `Change it any time: the difference for the ${plural(left, "week")} left` : `${money(camp.cost)}, paid when the camp week starts`}>
      <div className="opt-list roomy">
        <OptRow label="Sparring partners" help="Partners who move like the opponent: sharper on the night, better film work.">
          <Seg value={at("sparring")} disabled={over} onChange={(v) => set({ k: "sparring", v })} options={SPARRING_NAMES.map((n, i) => ({ v: i as 0 | 1 | 2, label: n }))} />
        </OptRow>
        {pay("sparring")}
        <OptRow label="Where" help={camp.site === "altitude" ? "Weeks at altitude build the gas tank: better prepared on the night." : camp.site === "topgym" ? `The camp at ${w.gyms[camp.guest ?? ""]?.name ?? "a top gym"}: its coaches count where they're better than yours, and the room sharpens you.` : "The usual room, the usual coaches, no travel."}>
          <Seg value={at("site")} disabled={over} onChange={(v) => set({ k: "site", v })} options={(["home", "altitude", "topgym"] as CampSite[]).map((k) => ({ v: k, label: k === "topgym" ? `${topGymFor(w, f)?.name ?? "A top gym"}` : SITE_NAMES[k] }))} />
        </OptRow>
        {pay("site")}
        <DrillPick w={w} f={f} b={b} camp={camp} value={at("drill")} disabled={over} set={(v) => set({ k: "drill", v })} />
        {pay("drill")}
        <TravelRow w={w} f={f} b={b} camp={camp} />
        <GuideMark at="team" value={camp.nutrition}>
          <OptRow label="Weight cut support" help={bare ? "There's no weight to cut for this one: doing it yourself is enough." : "A nutritionist makes the cut safer; a full team makes a big cut possible."}>
            <Seg value={at("nutrition")} onChange={(v) => set({ k: "nutrition", v })} options={NUTRITION_NAMES.map((n, i) => ({ v: i as 0 | 1 | 2, label: n }))} />
          </OptRow>
        </GuideMark>
        {pay("nutrition")}
        {bare ? (
        <OptRow label="The cut" help={`${f.walk} lb walking, inside the ${limit} lb limit${away ? ` at ${DIVISIONS[b.div].name.toLowerCase()}, ${away}` : ""}.`}>
          <b className="good">Nothing to cut</b>
        </OptRow>
        ) : (
        <OptRow label="The cut" help={<>{f.walk} lb walking, {limit} lb limit{b.kind === "title" || b.kind === "vacant" || b.kind === "interim" ? " (no allowance)" : " (+1 lb allowed)"}: <b className={cutWord(cut).tone}>{cut.toFixed(1)}% of body weight</b>, {cut > 9 ? "a" : "an"} {cutWord(cut).text} cut.</>}>
          <Seg value={camp.cut} onChange={(v) => set({ k: "cut", v })} options={(Object.keys(CUT_NAMES) as Camp["cut"][]).map((k) => ({ v: k, label: CUT_NAMES[k] }))} />
        </OptRow>
        )}
      </div>
      <p className="tiny dim" style={{ marginTop: 10 }}>
        Readiness on the night shows part by part beside this.{bare ? "" : " Weight is checked the day before; a miss costs 20-30% of the purse."}
      </p>
    </Panel>
  );
}

function scaleRow(label: string, key: "tempo" | "risk" | "range" | "kicks" | "counter" | "clinch", plan: FightPlan, set: (p: FightPlan) => void) {
  const text = SCALE_TEXT[key];
  return (
    <div className="c6" key={key}>
      <div className="spread small"><span className="dim">{label}</span><b>{text[plan[key] + 2]}</b></div>
      <input type="range" min={-2} max={2} step={1} value={plan[key]} onChange={(e) => set({ ...plan, [key]: Number(e.target.value) })} aria-label={label} />
    </div>
  );
}

/** What a style does on top and underneath, for the game plan's notes. */
const TOP_DOES: Record<TopMode, string> = { gnp: "grounds and pounds", balanced: "mixes it up", control: "holds position", subs: "hunts submissions" };
const BOTTOM_DOES: Record<BottomMode, string> = { getup: "gets straight up", balanced: "mixes it up", guard: "works the guard" };

/**
 * The fighter's own way on the mat: the takedowns the wrestling style looks for, and what
 * the grappling style does on top and underneath (a rider holds, a ground-and-pounder hits,
 * a submission hunter with raw submissions mixes it up until they're sharper). Each comes
 * with the style that decides it.
 */
function styleWay(me: Fighter) {
  const st = fightStyle(me);
  const g = styleGround(st, me.attrs);
  const topBy = (g.top === "gnp" && st.w === "pounder") || (g.top === "control" && st.w === "rider" && STYLE_TOP[st.g] !== "control") ? st.w : st.g;
  const raw = STYLE_TOP[st.g] === "subs" && g.top !== "subs" && topBy === st.g;
  return {
    td: Math.floor(STYLE_TD[st.w]),
    tdBy: FIGHT_STYLES[st.w].name,
    top: g.top,
    topText: `${FIGHT_STYLES[topBy].name} ${TOP_DOES[g.top]}${raw ? " until the submissions are sharper" : ""}`,
    bottom: g.bottom,
    bottomText: `${FIGHT_STYLES[g.bottom !== STYLE_BOTTOM[st.g] ? st.w : st.g].name} ${BOTTOM_DOES[g.bottom]}`,
  };
}

/** A line under a plan control: the style's choice, quiet when the plan follows it or only leans another way, a warning when it goes the opposite way. */
function WayNote({ text, ok }: { text: string; ok: boolean }) {
  return (
    <div className={`tiny plan-way${ok ? "" : " off"}`} title={ok ? "What the fighter's style would choose" : "The plan's call still goes, but the style's habits pull the other way"}>
      <i aria-hidden="true" />
      {text}{ok ? "" : ": against the style"}
    </div>
  );
}

export function PlanEditor({ plan, onChange, suggest, me, opp, compact, hideAdvice }: { plan: FightPlan; onChange: (p: FightPlan) => void; suggest?: () => FightPlan; me?: Fighter; opp?: Fighter; compact?: boolean; hideAdvice?: boolean }) {
  const set = (p: FightPlan) => onChange(p);
  const way = me ? styleWay(me) : null;
  return (
    <Panel
      title="Game plan"
      hint={STYLE_DESC[plan.style]}
      acts={suggest && <button className="btn sm" onClick={() => set(suggest())}>Coach's suggestion</button>}
    >
      <div className="row" style={{ marginBottom: 12 }}>
        <select className="input" value={plan.style} onChange={(e) => set(preset(e.target.value as PlanStyle))}>
          {(Object.keys(PRESETS) as PlanStyle[]).map((s) => <option key={s} value={s}>{STYLE_NAMES[s]}</option>)}
        </select>
        <span className="small dim">Pick a style, then fine-tune the instructions.</span>
      </div>
      <div className="grid" style={{ gap: "10px 18px" }}>
        {scaleRow("Tempo", "tempo", plan, set)}
        {scaleRow("Risk", "risk", plan, set)}
        {scaleRow("Range", "range", plan, set)}
        {scaleRow("Kicks", "kicks", plan, set)}
        {scaleRow("Lead or counter", "counter", plan, set)}
        {scaleRow("Clinch", "clinch", plan, set)}
        <div className="c6">
          <div className="spread small"><span className="dim">Takedowns</span><b>{TAKEDOWN_TEXT[plan.takedowns]}</b></div>
          <input type="range" min={0} max={4} step={1} value={plan.takedowns} onChange={(e) => set({ ...plan, takedowns: Number(e.target.value) })} aria-label="Takedowns" />
          {way && <WayNote text={`${way.tdBy}: ${TAKEDOWN_TEXT[way.td].toLowerCase()}`} ok={Math.abs(plan.takedowns - way.td) <= 1} />}
          {plan.takedowns === 0 && <div className="tiny dim" style={{ marginTop: 4 }}>Never means never: no shots, throws or sweeps off a caught kick, whatever the corner or instinct says. Only your own call to take it down changes that.</div>}
        </div>
        <div className="c6">
          <div className="small dim" style={{ marginBottom: 4 }}>Target</div>
          <Seg<Target> value={plan.target} onChange={(v) => set({ ...plan, target: v })} options={(Object.keys(TARGET_TEXT) as Target[]).map((k) => ({ v: k, label: TARGET_TEXT[k] }))} />
          <div className="tiny dim" style={{ marginTop: 4 }}>{TARGET_DESC[plan.target]}</div>
        </div>
        <div className="c6">
          <div className="small dim" style={{ marginBottom: 4 }}>On top</div>
          <Seg<TopMode> value={plan.top} onChange={(v) => set({ ...plan, top: v })} options={(Object.keys(TOP_TEXT) as TopMode[]).map((k) => ({ v: k, label: TOP_TEXT[k] }))} mark={way?.top} markTitle={way?.topText} />
          {way && <WayNote text={way.topText} ok={plan.top === way.top || plan.top === "balanced" || way.top === "balanced"} />}
        </div>
        <div className="c6">
          <div className="small dim" style={{ marginBottom: 4 }}>On the bottom</div>
          <Seg<BottomMode> value={plan.bottom} onChange={(v) => set({ ...plan, bottom: v })} options={(Object.keys(BOTTOM_TEXT) as BottomMode[]).map((k) => ({ v: k, label: BOTTOM_TEXT[k] }))} mark={way?.bottom} markTitle={way?.bottomText} />
          {way && <WayNote text={way.bottomText} ok={plan.bottom === way.bottom || plan.bottom === "balanced" || way.bottom === "balanced"} />}
        </div>
        <div className="c6">
          <div className="small dim" style={{ marginBottom: 4 }}>Defence</div>
          <Seg<DefMode> value={plan.defense} onChange={(v) => set({ ...plan, defense: v })} options={(Object.keys(DEF_TEXT) as DefMode[]).map((k) => ({ v: k, label: DEF_TEXT[k] }))} />
        </div>
        <div className="c6 row">
          <label className="row small"><input type="checkbox" checked={plan.cage} onChange={(e) => set({ ...plan, cage: e.target.checked })} /> Press them against the fence</label>
          <label className="row small"><input type="checkbox" checked={plan.finish} onChange={(e) => set({ ...plan, finish: e.target.checked })} /> Go for the finish when they're hurt</label>
        </div>
      </div>
      {!compact && me && opp && !hideAdvice && <PlanAdvice plan={plan} me={me} opp={opp} />}
    </Panel>
  );
}

function PlanAdvice({ plan, me, opp }: { plan: FightPlan; me: Fighter; opp: Fighter }) {
  const notes: { t: string; good: boolean }[] = [];
  const wrestleEdge = (me.attrs.takedowns + me.attrs.clinchControl) / 2 - opp.attrs.tdd;
  if (plan.takedowns >= 3 && wrestleEdge < -2) notes.push({ t: `${opp.surname}'s takedown defence (${Math.round(opp.attrs.tdd)}) will stuff a lot of shots.`, good: false });
  if (plan.takedowns >= 3 && wrestleEdge > 2) notes.push({ t: `Your wrestling is well ahead of ${opp.surname}'s defence: the shot is there.`, good: true });
  if (plan.range >= 1 && opp.attrs.power > 15 && opp.attrs.boxing > 13) notes.push({ t: `In the pocket with a puncher like ${opp.surname} is dangerous.`, good: false });
  // The range battle: where the plan takes the fight, against where the edge is.
  const edge = rangeEdges(rangeSide(me), rangeSide(opp));
  const best = bestRange(edge);
  const at = planRange(plan.range, me.reach - opp.reach, !!plan.inside);
  const where = (r: "long" | "mid" | "inside") => (r === "inside" ? "inside" : r === "mid" ? "at boxing range" : "at long range");
  if (at === best && edge[at] >= 0.05) {
    const tools = craftWords(me, at);
    notes.push({ t: `The plan fights ${where(at)}, where the edge is yours: +${Math.round(edge[at] * 100)}%${tools.length ? ` (${tools.join(" and ")})` : me.reach - opp.reach >= 2 && at === "long" ? ` (${me.reach - opp.reach}" more reach)` : ""}.`, good: true });
  } else if (at !== best && edge[at] <= -0.03) {
    notes.push({ t: `${where(at).replace(/^./, (c) => c.toUpperCase())} is ${opp.surname}'s range (${Math.round(-edge[at] * 100)}% less accurate there): ${RANGE_NAMES[best].toLowerCase()} suits you better.`, good: false });
  }
  if (plan.tempo >= 1 && me.attrs.cardio < 11) notes.push({ t: "A high pace with your cardio could empty the tank by round three.", good: false });
  if (plan.tempo >= 1 && opp.attrs.cardio < 10 && me.attrs.cardio > 13) notes.push({ t: `${opp.surname} fades: pace will break them late.`, good: true });
  if (plan.target === "legs" && opp.tech.checkKicks) notes.push({ t: `${opp.surname} checks kicks: the legs are a hard target.`, good: false });
  // How the opponent defends: a fighter who reads patterns punishes a one-target plan.
  const ot = traitsOf(opp);
  const reads = opp.attrs.fightIQ >= 15 || ot.read > 0.3;
  if (reads && (plan.target === "legs" || plan.target === "body" || plan.target === "head")) notes.push({ t: `${opp.surname} reads patterns quickly (${FIGHT_STYLES[fightStyle(opp).s].name.toLowerCase()}, fight IQ ${Math.round(opp.attrs.fightIQ)}): one target all night will get covered. Mix it up or find the opening.`, good: false });
  if ((plan.target === "mix" || plan.target === "opening") && reads) notes.push({ t: `Good against ${opp.surname}: a defence that adapts has to keep guessing.`, good: true });
  if (plan.target === "legs" && opp.attrs.toughness < 11 && !opp.tech.checkKicks) notes.push({ t: `${opp.surname} doesn't check kicks and the legs aren't durable: chop them early, before the guard comes down to them.`, good: true });
  if (plan.target === "body" && opp.attrs.cardio < 11) notes.push({ t: `${opp.surname}'s gas tank is the weak point: body shots will empty it.`, good: true });
  if (plan.top === "subs" && me.attrs.subs < 11) notes.push({ t: "Hunting submissions without the skills gives up position.", good: false });
  if (plan.bottom === "guard" && opp.attrs.groundStrikes > 15) notes.push({ t: `On your back under ${opp.surname}'s ground and pound is a bad place to be.`, good: false });
  if (plan.risk >= 1 && opp.attrs.counters > 15) notes.push({ t: `${opp.surname} counters well: big swings get punished.`, good: false });
  if (plan.risk >= 1 && opp.attrs.chin < 10) notes.push({ t: `${opp.surname}'s chin has cracked before: power shots could end it.`, good: true });
  if (!notes.length) return <p className="small dim" style={{ marginTop: 10 }}>The coaches have no big concerns with this plan.</p>;
  return (
    <div style={{ marginTop: 12 }} className="stack">
      {notes.map((n, i) => (
        <div key={i} className={`small ${n.good ? "good" : "warn"}`}>{n.good ? "✔" : "!"} {n.t}</div>
      ))}
    </div>
  );
}

function Odds({ w, b, f }: { w: World; b: Bout; f: Fighter }) {
  const [p, setP] = useState<number | null>(null);
  const run = () => {
    const input = withRng(w, (rng) => fightInputFor(w, b, rng, rng.int(1, 1e9), false));
    const raw = winChance(input, 60);
    setP(b.a === f.id ? raw : 1 - raw);
  };
  return (
    <Panel title="The odds" hint="from 60 simulated fights with this plan">
      {p === null ? (
        <button className="btn" onClick={run}>Simulate the matchup</button>
      ) : (
        <div className="row">
          <div className="big">{Math.round(p * 100)}%</div>
          <div className="small muted">chance to win for {f.surname}, with the camp as it stands today. Bookmakers would price it around {p > 0.5 ? `-${Math.round((p / (1 - p)) * 100)}` : `+${Math.round(((1 - p) / Math.max(0.01, p)) * 100)}`}.</div>
          <button className="btn sm ghost" onClick={run}>Again</button>
        </div>
      )}
    </Panel>
  );
}

export { FighterLink };

/** Partners who fight like the opponent, copying the part of his game the camp expects to see. */
/**
 * A fight abroad, or up in thin air: fly in for fight week like most do, or go early and settle in
 * (career/trip.ts). Free to change until the plane leaves; an early trip is paid for that day.
 */
function TravelRow({ w, f, b, camp }: { w: World; f: Fighter; b: Bout; camp: Camp }) {
  const t = tripOf(w, f, b);
  if (!t) return null;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  const theirs = opp ? theirTrip(w, opp, b) : null;
  const left = b.day - w.day;
  const fly = camp.fly ?? "week";
  const there = camp.flew !== undefined;
  const days = b.day - flightDay(b, camp);
  const best = bestFly(t, left);
  const cost = flyCost(w, b, fly);
  const say = (k: typeof fly) => `${FLY_NAMES[k].toLowerCase()} (${money(flyCost(w, b, k))})`;
  return (
    <OptRow
      label={`The trip to ${t.to.city}`}
      help={
        <>
          {tripText(t)}. {there ? `The team has been there since ${fmtDate(camp.flew!, { year: false })}` : fly === "week" ? "Flying in for fight week" : `Flying on ${fmtDate(flightDay(b, camp), { year: false })}`}: <b className={nightText(t, days).startsWith("settled") ? "good" : "warn"}>{nightText(t, days)}</b>.
          {!there && fly !== "week" ? ` ${money(cost)}, paid the day you fly.` : ""}
          {!there && fly === "week" ? (best === "week" ? " Fight week is enough for this one, and the promotion pays." : ` Settle in first: ${FLIES.filter((k) => k !== "week" && canFly(k, left)).map(say).join(" or ")}.`) : ""}
          {opp && theirs && (theirs.trip.hours || theirs.trip.high) ? ` ${opp.surname} has a trip to make too.` : opp && !theirs ? ` ${opp.surname} lives on local time.` : ""}
        </>
      }
    >
      <Seg
        value={fly}
        disabled={there}
        onChange={(v) => {
          toast(chooseFly(w, f, b, v), "good");
          changed();
        }}
        options={FLIES.map((k) => ({ v: k, label: k !== "week" && left <= FLY_DAYS[k] && canFly(k, left) && !there ? "Fly now" : FLY_NAMES[k], off: canFly(k, left) ? undefined : "Too late to go that early" })).filter((o, i, all) => o.label !== "Fly now" || all.findIndex((x) => x.label === "Fly now") === i)}
      />
    </OptRow>
  );
}

function DrillPick({ w, f, b, camp, value, disabled, set }: { w: World; f: Fighter; b: Bout; camp: Camp; value: Drill | undefined; disabled?: boolean; set: (v: Drill | undefined) => void }) {
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  if (!opp) return null;
  const rec = drillFor(f, opp);
  const his = opp.sex === "F" ? "her" : "his";
  const His = opp.sex === "F" ? "Her" : "His";
  const week = money(Math.round(DRILL_WEEK * campScale(PROMOTIONS[b.promo].tier)));
  return (
    <OptRow
      label={`Partners who fight like ${opp.surname}`}
      help={camp.drill
        ? `Partners who copy ${opp.surname}'s ${DRILL_NAMES[camp.drill]}: that part of the fight comes as no surprise on the night, and the film work goes faster. ${week} a week.${camp.drill !== rec.k ? ` The coaches expect ${opp.surname}'s ${rec.plan}, and would copy ${his} ${DRILL_NAMES[rec.k]}.` : ""}`
        : `The coaches expect ${opp.surname}'s ${rec.plan}: partners who copy ${his} ${DRILL_NAMES[rec.k]} cost ${week} a week.`}
    >
      <Seg
        value={value ?? "none"}
        disabled={disabled}
        onChange={(v) => set(v === "none" ? undefined : (v as Drill))}
        options={[{ v: "none", label: "None" }, { v: "strike", label: `${His} striking` }, { v: "grapple", label: `${His} wrestling and grappling` }]}
      />
    </OptRow>
  );
}
