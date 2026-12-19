import { useState } from "react";
import { AWARD_NAME, awardsOf } from "../../world/awards";
import { fogWidth } from "../../career/intel";
import { ageAt, ageYears, fmtDate, fmtLong, fmtMonth, clock, yearOf } from "../../core/time";
import { cmOf, heightText, plural } from "../../core/util";
import { countryOf } from "../../data/countries";
import { DIVISIONS } from "../../data/divisions";
import { BUILDS } from "../../data/body";
import { PROMOTIONS, PROMO_IDS } from "../../data/promotions";
import { ARTS } from "../../data/styles";
import { MASTERY_NAMES, TECHNIQUES, TECH_IDS, type TechId } from "../../data/techniques";
import { ATTRS, ATTR_GROUPS, ATTR_INFO, ATTR_WEIGHT, GROUP_NAMES, PILLARS, ovr, ovrBand, pillarRating, type AttrKey, type Pillar } from "../../model/attributes";
import type { Bout, Fighter, ReignPlan, World } from "../../model/types";
import { JumpPage, useJumpProps } from "../jump";
import { amateurBout } from "../../career/weighin";
import { methodText, roundShort } from "../../engine/sim";
import { beltNote, heldBelt, isBeltFight, reignLine, stakeLabel } from "../../world/belts";
import { isDoubleChamp, boutsOf, isChampion, otherRanks, p4pRank, rankLabel, recordText, resultFor, amRecordText, fullName, nameLines, nickLine } from "../../world/core";
import { earlyDeveloper, potentialText, primeText, primeWindow } from "../../world/development";
import { PrimeChart } from "../primechart";
import { clockRead } from "../../world/bodyclock";
import { SIGNATURES, signaturesOf, topSignatures } from "../../world/traits";
import { changed, toast, useWorld } from "../../state/store";
import { retirePlayer } from "../../career/retire";
import { defenceGap } from "../../world/matchmaking";
import { REIGN_PLANS, planLabel, planNote, setReignPlan } from "../../career/reign";
import { askFarewell, callOffFarewell, farewellBout, farewellCase, farewellChoice, farewellOf } from "../../career/farewell";
import { go, Link } from "../router";
import { Empty, FighterLink, Flag, Form, Panel, Seg, Stars, Tabs, confirmBox } from "../components";
import { stakeFor } from "../../world/belts";
import { AttrPanel, shownBand } from "../attrs";
import { Band, BodyTarget, Donut, Mark } from "../art";
import { goatRank, legacyText, recordStanding } from "../../world/legacy";
import { WhyList } from "../legacywhy";
import { ChapterPanel } from "../chapter";
import { StoryPanel } from "../story";
import { CareerCard } from "../careercard";
import { CareerNumbers, LifeTimeline } from "../lifestory";
import { hasStory } from "../../career/lifestory";
import { FIGHT_STYLES, KIND_NAMES, STYLE_KINDS, masteryName, slotOf, styleFit, styleTraits, TRAIT_NAMES, type StyleId, type StyleKind, type TraitKey, combosOf } from "../../data/fightstyles";
import { StyleEdges, huntersText } from "../stylematch";
import { WEAK_WORD } from "../../data/matchups";
import { weakness } from "../../engine/plan";
import { fightStyle, gameTag, iqSentence, thinkingFighter } from "../../world/fightstyle";
import { FighterRange } from "../range";
import { LineChart } from "../charts";
import { arcOf } from "../../world/arc";
import { finishLine, finishTally } from "../../world/finishes";
import { provenOf } from "../../engine/ways";
import { useHistory, realTitleWin, farewellPast, type FighterHistory } from "../../state/history";
import { pastDate, pastReignsOf, useLineage } from "../../state/lineage";
import { amRankLabel, bestMedal, medalTitle } from "../../world/amateur";
import { pedigreeText } from "../../world/pedigree";
import { agencyById } from "../../world/agencies";
import { dayOf } from "../../core/time";
import { CallOutPanel } from "./Media";
import { compact, followers, heatOf } from "../../career/rivals";
import { challengeOnMats, matsVenue, xsummary } from "../../career/xsport";
import { XSPORTS } from "../../data/xsports";
import type { Fighter as XF, World as XW } from "../../model/types";
import { awayText, classLimit, weightText } from "../../career/shortnotice";
import { followable, follows, toggleFollow, FOLLOW_MAX } from "../../career/follow";
import { RankOverTime, rankArc } from "../rankchart";
import { fansByPlace, fansWord } from "../../career/fans";

type Tab = "overview" | "story" | "fights" | "stats" | "techniques";
const TABS: Tab[] = ["overview", "story", "fights", "stats", "techniques"];

export function FighterPage({ id, tab }: { id: string; tab?: string }) {
  const w = useWorld();
  const f = w.fighters[id];
  // The tab is part of the address (#/fighter/<id>/stats): a link to a tab opens it, and
  // another fighter's page opens on the overview.
  // A story tab for anyone with a few fights: the life story year by year, and for your own fighter
  // (or the one you retired) the brand and the career card too.
  const storied = !!f && hasStory(w, f);
  const mine = !!f && (f.ctrl || f.id === w.career.retiredFighter);
  const t: Tab = TABS.includes(tab as Tab) && (tab !== "story" || storied) ? (tab as Tab) : "overview";
  const setT = (x: Tab) => go(`/fighter/${id}${x === "overview" ? "" : `/${x}`}`, { keepScroll: true });
  if (!f) return <div className="wrap page-body"><Empty title="Fighter not found" /></div>;
  return (
    <>
      <Hero w={w} f={f} tabs={<Tabs<Tab> value={t} onChange={setT} tabs={[{ id: "overview", label: "Overview" }, ...(storied ? [{ id: "story" as Tab, label: "Story" }] : []), { id: "stats", label: "Stats & records" }, { id: "fights", label: "Fight history" }, { id: "techniques", label: "Style & techniques" }]} />} />
      {t === "stats" ? (
        <Stats w={w} f={f} />
      ) : (
        <div className="wrap page-body">
          {t === "overview" && (
            <JumpPage page="fighter">
              <Overview w={w} f={f} />
            </JumpPage>
          )}
          {t === "story" && (
            <div className="grid">
              <div className="c8">
                <LifeTimeline w={w} f={f} />
              </div>
              <div className="c4 stack">
                {f.ctrl && <StoryPanel w={w} f={f} />}
                <CareerNumbers w={w} f={f} />
                {mine && <CareerCard w={w} f={f} />}
              </div>
            </div>
          )}
          {t === "fights" && <History w={w} f={f} />}
          {t === "techniques" && (
            <>
              <StyleSection f={f} />
              <Techniques f={f} />
            </>
          )}
        </div>
      )}
    </>
  );
}

function Hero({ w, f, tabs }: { w: World; f: Fighter; tabs: React.ReactNode }) {
  // Very hard: an unstudied fighter's overall is only an estimate.
  const o = `${fogWidth(w, f) ? "~" : ""}${ovr(f.attrs)}`;
  const rank = rankLabel(w, f);
  const div = DIVISIONS[f.div];
  const r = f.amateur ? f.am : f.rec;
  const champ = isChampion(w, f);
  const finishRate = r.w ? Math.round(((r.koW + r.subW) / r.w) * 100) : null;
  const amFights = f.am.w + f.am.l + f.am.d;
  // Ranked at another weight too, after a win there; the big number shows it when there's no rank at home.
  const others = otherRanks(w, f);
  const alt = !rank ? others[0] : undefined;
  const p4p = p4pRank(w, f);
  const belt = heldBelt(w, f);
  const where = f.status === "retired" ? "Retired" : f.promo ? PROMOTIONS[f.promo].short : "Free agent";
  const legacy = `Legacy ${Math.round(f.legacy ?? 0)}${goatRank(w, f) ? ` · #${goatRank(w, f)} all-time` : ""}`;
  return (
    <Band
      eyebrow={
        // As UFC.com lays it out: the standing first (the belt, the rank, pound for pound),
        // then the division and the promotion in plain type, and the player's own marked apart.
        <>
          {rank === "C" ? <span className="tag gold">{isDoubleChamp(w, f) ? "Double champion" : "Champion"}</span> : rank === "IC" ? <span className="tag gold">Interim champion</span> : rank ? <span className="tag red">{rank}</span> : null}
          {rank !== "C" && isDoubleChamp(w, f) && <span className="tag gold">Former double champion</span>}
          {p4p && <span className="tag" title={`Number ${p4p} on the ${f.promo === "pfl" ? "PFL" : f.promo === "one" ? "ONE" : "UFC"} pound-for-pound list`}>#{p4p} P4P</span>}
          {w.promos.ufc?.bmf?.holder === f.id && <span className="tag bmf">BMF</span>}
          <span>{div.name} division · {where}</span>
          {others.map((x) => (
            <span key={x.div} className="also" title="After a win at that weight">
              {rank ? "Also" : "Ranked"} #{x.rank} at {DIVISIONS[x.div].name.toLowerCase()}
            </span>
          ))}
          {(f.standing ?? []).filter((s) => s.promo === f.promo && s.div !== f.div && w.day - s.day <= 548).map((s) => (
            <span key={`was-${s.div}`} className="also" title={`Kept eighteen months after the move, until ${fmtDate(s.day + 548)}: a move back is matched by it`}>
              {s.champ ? "Former champion" : `#${s.rank}`} at {DIVISIONS[s.div].name.toLowerCase()} (former)
            </span>
          ))}
          {f.moved && !rank && f.moved.promo === f.promo && <span className="also" title="Out of the rankings at the new weight until a win there">Unranked until a win at {div.name.toLowerCase()}</span>}
          {f.ctrl && <span className="mine">Your fighter</span>}
        </>
      }
      first={f.nick ? nickLine(f.fam ? "" : f.first, f.nick, f.nickAt) : nameLines(f).first}
      title={f.nick || f.fam ? fullName(f) : f.surname}
      word={f.surname}
      size="sm"
      right={
        <Mark
          gold={champ}
          label={rank === "C" ? `${PROMOTIONS[f.promo!].short} ${div.name.toLowerCase()} champion` : rank === "IC" ? "Interim champion" : rank ? `${div.name} rank` : alt ? `${DIVISIONS[alt.div].name} rank` : "Overall rating"}
          sub={
            belt ? (
              <>
                <div>{reignLine(belt.reign, belt.interim)}</div>
                <div>Overall {o} · {legacy}</div>
              </>
            ) : (
              `${rank || alt ? `Overall ${o} · ` : ""}${legacy}`
            )
          }
        >
          {rank === "C" ? "C" : rank || (alt ? `#${alt.rank}` : o)}
        </Mark>
      }
      tabs={tabs}
    >
      <ul className="bio" aria-label="Bio">
        <li><Flag code={f.country} /> {f.hometown ? `${f.hometown}, ` : ""}{countryOf(f.country).name}</li>
        <li>{ageYears(f.birth, w.day)} years old</li>
        <li>{heightText(f.height)} · {f.reachGuess ? "about " : ""}{f.reach}" reach</li>
        <li>{f.stance.replace(/^./, (c) => c.toUpperCase())}</li>
      </ul>
      <div className="bio-styles" aria-label="Traits and honours">
        {topSignatures(f).map((t) => (
          <span key={t.id} className={`tag sig${t.good ? "" : " weak"}`} title={`${t.desc}${t.effect ? ` ${t.effect}` : ""}`}>{t.name}</span>
        ))}
        {thinkingFighter(f) && <span className="tag sig iq" title={iqSentence(f)}>{thinkingFighter(f) === "style" ? "Thinking style" : "Fight IQ twist"}</span>}
        {amRankLabel(w, f) && <Link to={`/amateur/rankings/${f.promo}`} className="tag am">{amRankLabel(w, f)}</Link>}
        {bestMedal(f) && bestMedal(f)!.kind !== "other" && <span className={`tag medal ${bestMedal(f)!.color}`} title={(f.medals ?? []).map(medalTitle).join(", ")}>{medalTitle(bestMedal(f)!)}</span>}
      </div>
      <div className="hero-stats">
      <div className="bignums">
        <div>
          <div className="n">{r.w}-{r.l}{r.d ? `-${r.d}` : ""}</div>
          <div className="k">{f.amateur ? "Amateur record" : "Pro record"}, W-L-D</div>
          {!f.amateur && amFights > 0 && <div className="k-sub">Amateur {f.am.w}-{f.am.l}{f.am.d ? `-${f.am.d}` : ""}</div>}
        </div>
        <div><div className="n">{r.koW}</div><div className="k">Wins by KO/TKO</div></div>
        <div><div className="n">{r.subW}</div><div className="k">Wins by submission</div></div>
        <div><div className="n">{finishRate === null ? "–" : `${finishRate}%`}</div><div className="k">Finish rate</div></div>
      </div>
      <Pillars f={f} />
      </div>
      <HeroActs w={w} f={f} />
    </Band>
  );
}

/** Compare, from the header: against your own fighter, or anyone. */
function HeroActs({ w, f }: { w: World; f: Fighter }) {
  const me = w.career.fighters.map((id) => w.fighters[id]).find((x) => x && x.status === "active" && x.id !== f.id);
  const opp = f.ctrl && f.booked && w.bouts[f.booked]?.status === "booked" ? w.fighters[w.bouts[f.booked].a === f.id ? w.bouts[f.booked].b : w.bouts[f.booked].a] : undefined;
  return (
    <div className="hero-acts">
      {me && <Link to={`/compare/${me.id}/${f.id}`} className="btn primary sm">Compare with {me.surname}</Link>}
      {opp && <Link to={`/compare/${f.id}/${opp.id}`} className="btn primary sm">Compare with {opp.surname}</Link>}
      <Link to={`/compare/${f.id}/-`} className="btn sm">Compare with…</Link>
      <FollowButton w={w} f={f} />
    </div>
  );
}

/** A star for the fighter: a followed fighter's fights show on Home, in the News and after a skip (career/follow.ts). */
function FollowButton({ w, f }: { w: World; f: Fighter }) {
  if (!followable(w, f)) return null;
  const on = follows(w, f.id);
  const press = () => {
    if (!toggleFollow(w, f.id)) return toast(`You follow ${FOLLOW_MAX} fighters already: unfollow one first.`, "bad");
    toast(on ? `No longer following ${f.surname}` : `Following ${f.surname}: ${f.sex === "F" ? "her" : "his"} fights show on Home and in the News`, "good");
    changed();
  };
  return (
    <button type="button" className={`btn sm follow-btn${on ? " on" : ""}`} aria-pressed={on} onClick={press} title={on ? "Stop following" : "Follow: fights on Home, in the News and after a skip"}>
      {on ? "★ Following" : "☆ Follow"}
    </button>
  );
}

/** Rank month by month, title reigns marked (ui/rankchart.tsx); the rankings list itself stays clean. */
/** Fans by place (career/fans.ts): the countries and cities that follow this fighter. */
function FansPanel({ w, f }: { w: World; f: Fighter }) {
  const fans = fansByPlace(w, f);
  const top = fans.countries.slice(0, 5);
  if (!top.length) return null;
  const cities = fans.cities.slice(0, 4);
  return (
    <Panel title="Fans by place" hint={fansWord(top[0].score)}>
      <ul className="fans">
        {top.map((c) => (
          <li key={c.code}>
            <span className="fans-name"><Flag code={c.code} /> {c.name}</span>
            <span className="fans-bar" aria-hidden="true"><i style={{ width: `${c.score}%` }} /></span>
            <b>{c.score}</b>
            <span className="fans-sub">{c.code === f.country ? "Home" : ""}{c.code === f.country && c.fights ? " · " : ""}{c.fights ? `${c.fights} fight${c.fights === 1 ? "" : "s"}, ${c.wins} won` : c.code === f.country ? "" : "Fame travels"}</span>
          </li>
        ))}
      </ul>
      {cities.length > 0 && <p className="tiny dim" style={{ margin: "8px 0 0" }}>Cities: {cities.map((c) => `${c.city} ${c.score}`).join(" · ")}</p>}
    </Panel>
  );
}

function RankPanel({ w, f }: { w: World; f: Fighter }) {
  const arc = rankArc(w, f);
  const ranked = arc.filter((p) => p.rank !== null);
  if (arc.length < 3 || !ranked.length) return null;
  const best = Math.min(...ranked.map((p) => p.rank!));
  const now = arc[arc.length - 1].rank;
  const word = (r: number | null) => (r === null ? "unranked" : r === 0 ? "belt" : `#${r}`);
  const hint = best === now ? `Now ${word(now)}, the best so far` : `Best ${word(best)} · now ${word(now)}`;
  return (
    <Panel title="Rank over time" hint={hint}>
      <RankOverTime w={w} f={f} />
    </Panel>
  );
}

/**
 * The fight that matters most on the page, as ESPN puts it at the top: the next one if booked,
 * else the last. The two face to face, the records, the stakes or the result, and how.
 */
/** The top box: the next fight, and only that (the last ones are under Last fights). An amateur bout shows the amateur records. */
function FightFaceOff({ w, f }: { w: World; f: Fighter }) {
  const jump = useJumpProps("Next fight");
  const b = f.booked && w.bouts[f.booked]?.status === "booked" && !w.bouts[f.booked].pending ? w.bouts[f.booked] : null;
  if (!b) return null;
  const opp = w.fighters[b.a === f.id ? b.b : b.a];
  if (!opp) return null;
  const ev = w.events[b.ev];
  const am = amateurBout(b);
  const side = (x: Fighter, c: "a" | "b") => (
    <div className={`ff-side ${c}`}>
      <Flag code={x.country} />
      <div className="ff-who">
        {x.id === f.id ? <b className="ff-name">{x.surname}</b> : <Link to={`/fighter/${x.id}`} className="ff-name">{x.surname}</Link>}
        <span className="ff-rec">{am ? `${amRecordText(x)} amateur` : recordText(x)}{rankLabel(w, x) ? ` · ${rankLabel(w, x) === "C" ? "Champion" : rankLabel(w, x)}` : ""}</span>
      </div>
    </div>
  );
  const days = b.day - w.day;
  const stake = stakeFor(w, b, f.id) ?? `${b.rounds} rounds`;
  // The weight it's at, marked when it isn't the fighter's own: a short-notice spot can be a division up.
  const away = b.limit ? "" : awayText(f, b.div);
  return (
    <section {...jump} className="ff" aria-label="Next fight">
      <div className="ff-h">
        <span className="ff-k">Next fight</span>
        <span className="ff-ev">{ev ? <Link to={`/event/${b.ev}`}>{ev.name}</Link> : null} · {fmtDate(b.day)}</span>
      </div>
      <div className="ff-row">
        {side(f, "a")}
        <div className="ff-mid">
          <b>{days <= 0 ? "Tonight" : days}</b>
          <span>{days <= 0 ? stake : `${days === 1 ? "day" : "days"} · ${stake}`}</span>
        </div>
        {side(opp, "b")}
      </div>
      <div className="ff-acts">
        <span className={`ff-wt${away ? " away" : ""}`}><b>{weightText(b)}{away ? `, ${away}` : ""}</b>{away ? `: ${f.surname} walks at ${Math.round(f.walk)} lb, ${opp.surname} at ${Math.round(opp.walk)} lb` : ""}</span>
        <Link to={`/compare/${f.id}/${opp.id}`} className="textlink">Compare the two</Link>
      </div>
    </section>
  );
}
/**
 * The style at a glance on the overview: the three styles and how far each is mastered, the
 * combos they make together, what the main one hunts and what beats it. The full cards are on
 * the Style tab.
 */
function StyleGlance({ f }: { f: Fighter }) {
  const st = fightStyle(f);
  const combos = combosOf(st);
  // The main style: the side of the game rated highest.
  const top = PILLARS.map((p) => ({ p, v: pillarRating(f.attrs, p) })).sort((a, b) => b.v - a.v)[0].p;
  const main = slotOf(st, PILLAR_KIND[top]).id;
  return (
    <Panel title="Style" acts={<Link to={`/fighter/${f.id}/techniques`} className="textlink">Style & techniques</Link>}>
      <ul className="sg-list">
        {STYLE_KINDS.map((k) => {
          const sl = slotOf(st, k);
          return (
            <li key={k} className={sl.id === main ? "main" : undefined}>
              <span className="sg-k">{KIND_NAMES[k]}</span>
              <b>{FIGHT_STYLES[sl.id].name}</b>
              <span className="sg-m" title={`Mastery ${Math.round(sl.m)} of 100`}><i style={{ width: `${Math.min(100, sl.m)}%` }} /></span>
            </li>
          );
        })}
      </ul>
      {combos.length > 0 && (
        <div className="sg-combos">
          {combos.map((c) => <div key={c.name} className="sg-combo"><b>{c.name}</b><span>{c.desc}</span></div>)}
        </div>
      )}
      <div className="sg-edges">
        <div className="label">{shortStyleName(main)}</div>
        <StyleEdges id={main} compact />
      </div>
    </Panel>
  );
}

function shortStyleName(id: StyleId): string {
  return FIGHT_STYLES[id].name.replace(/\s*\(.*\)$/, "");
}

/** Each pillar's style slot. */
const PILLAR_KIND: Record<Pillar, StyleKind> = { striking: "strike", wrestling: "wrestle", grappling: "grapple" };

/**
 * The three sides of the game in the hero, rated 1-99 like the overall, each over the
 * style the fighter does it in: Belal Muhammad reads 88 wrestling over 77 grappling.
 * The strongest is the fighter's game, in red.
 */
function Pillars({ f }: { f: Fighter }) {
  const st = fightStyle(f);
  const rows = PILLARS.map((p) => ({ p, v: pillarRating(f.attrs, p), slot: slotOf(st, PILLAR_KIND[p]) }));
  const top = Math.max(...rows.map((x) => x.v));
  return (
    <div className="pillars" aria-label="Striking, wrestling and grappling">
      {rows.map(({ p, v, slot }) => (
        <div key={p} className={v === top ? "top" : undefined} title={`${GROUP_NAMES[p]} ${v} of 99: ${(ATTR_GROUPS[p] as readonly string[]).map((k) => ATTR_INFO[k as keyof typeof ATTR_INFO].name.toLowerCase()).join(", ")}. ${KIND_NAMES[PILLAR_KIND[p]]} style: ${FIGHT_STYLES[slot.id].name}, mastery ${Math.round(slot.m)}.`}>
          <div className="n">{v}</div>
          <div className="k">{GROUP_NAMES[p]}</div>
          <div className="s">{FIGHT_STYLES[slot.id].name}</div>
        </div>
      ))}
    </div>
  );
}

/** How the fighter reached the big show (the Contender Series, Road to UFC), for the bio rather than the hero. */
function cameThrough(w: World, f: Fighter): string | null {
  const year = (promo: string) => {
    const b = boutsOf(w, f).find((x) => x.promo === promo && x.status === "done");
    return b ? `, ${yearOf(b.day)}` : "";
  };
  if (f.tags?.includes("rtu")) return `Road to UFC winner${year("rtu")}`;
  if (f.tags?.includes("dwcs")) return `Dana White's Contender Series${year("dwcs")}`;
  return null;
}

function Overview({ w, f }: { w: World; f: Fighter }) {
  const bouts = boutsOf(w, f).filter((b) => b.status === "done").slice(-5).reverse();
  const hist = useHistory(f.id, f.real, w.start);
  const before = hist ? hist.rows.slice(0, Math.max(0, 5 - bouts.length)) : [];
  const r = f.rec;
  const wins = Math.max(1, r.w);
  // Who would do the calling out: the player's fighter (or the client in the same division).
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((x) => x && x.status === "active");
  const caller = f.ctrl || f.status !== "active" ? null : mine.find((x) => x.div === f.div && x.promo === f.promo) ?? (w.career.mode === "fighter" ? mine[0] ?? null : null);
  const lastJump = useJumpProps("Last fights");
  return (
    <div className="grid">
      <div className="c8 stack">
        {f.ctrl && w.career.mode === "manager" && <ChapterPanel w={w} f={f} />}
        {f.ctrl && f.status === "active" && (rankLabel(w, f) === "C" || rankLabel(w, f) === "IC") && <ReignPanel w={w} f={f} />}
        <FightFaceOff w={w} f={f} />
        <AttrPanel w={w} f={f} />
        <Panel title="Record" acts={<span className="row tight"><Link to={`/compare/${w.career.fighters[0] && w.career.fighters[0] !== f.id && w.fighters[w.career.fighters[0]] ? `${w.career.fighters[0]}/${f.id}` : `${f.id}/-`}`} className="btn sm">Compare</Link></span>}>
          <div className="recbox" style={{ borderColor: "var(--line)", background: "var(--sheet-2)" }}>
            <div style={{ borderColor: "var(--line)" }}><div className="label">W-L-D</div><div className="num" style={{ fontSize: 26 }}>{recordText(f)}</div></div>
            <div style={{ borderColor: "var(--line)" }}><div className="label">(T)KO</div><div className="num" style={{ fontSize: 26 }}>{r.koW}-{r.koL}</div></div>
            <div style={{ borderColor: "var(--line)" }}><div className="label">Sub</div><div className="num" style={{ fontSize: 26 }}>{r.subW}-{r.subL}</div></div>
            <div style={{ borderColor: "var(--line)" }}><div className="label">Dec</div><div className="num" style={{ fontSize: 26 }}>{r.decW}-{r.decL}</div></div>
          </div>
          <div className="stack" style={{ gap: 4, marginTop: 14 }}>
            <MethodRow label="KO/TKO" n={r.koW} total={wins} />
            <MethodRow label="Sub" n={r.subW} total={wins} />
            <MethodRow label="Dec" n={r.decW} total={wins} />
          </div>
          {(f.am.w + f.am.l) > 0 && <p className="small dim" style={{ marginTop: 10 }}>Amateur record {amRecordText(f)}</p>}
          <div className="row" style={{ marginTop: 8 }}><Form w={w} f={f} n={8} /></div>
        </Panel>
        <section className="sec" {...lastJump}>
          <div className="sec-h"><h2>Last fights</h2><span className="hint">{!f.real ? "" : hist === undefined ? "Loading the real record…" : !hist ? "No itemised real record found" : !before.length ? "" : bouts.length ? `This world's fights, then the real ones before ${fmtDate(w.start)} (Wikipedia)` : `Real fights before ${fmtDate(w.start)}, from Wikipedia`}</span></div>
          <div className="panel">
            {bouts.map((b) => <MiniBout key={b.id} w={w} b={b} f={f} />)}
            {before.map((r, i) => <RealMini key={`h${i}`} w={w} r={r} />)}
            {!bouts.length && !before.length && <Empty title="No fights in this world yet" />}
          </div>
        </section>
        <RankPanel w={w} f={f} />
      </div>
      <div className="c4 stack">
        <Panel title="Bio">
          <dl className="kv bio-kv">
            <dt>Country</dt><dd className="row tight"><Flag code={f.country} /> {countryOf(f.country).name}</dd>
            <dt>Hometown</dt><dd>{f.hometown}</dd>
            <dt>Age</dt><dd>{ageYears(f.birth, w.day)}</dd>
            <dt>Height</dt><dd>{heightText(f.height)} ({cmOf(f.height)} cm)</dd>
            <dt>Reach</dt>
            {f.reachGuess
              ? <dd title={`No source gives a figure for ${fullName(f)}: the game uses the usual reach for the height at ${DIVISIONS[f.div].name.toLowerCase()}`}>About {f.reach}" ({Math.round(f.reach * 2.54)} cm)<span className="dim"> · no published figure</span></dd>
              : <dd>{f.reach}" ({Math.round(f.reach * 2.54)} cm) · ape index {f.reach - f.height > 0 ? "+" : ""}{Math.round((f.reach - f.height) * 2) / 2}"</dd>}
            {f.build && <><dt>Build</dt><dd>{BUILDS[f.build].name}: {BUILDS[f.build].sub.toLowerCase()}</dd></>}
            <dt>Stance</dt><dd>{f.stance.replace(/^./, (c) => c.toUpperCase())}{f.stance === "switch" ? <span className="dim"> · picks the stance for each opponent, and changes it mid-fight</span> : null}</dd>
            <dt>Background</dt><dd>{ARTS[f.base].name}{f.pedigree ? <span className="dim"> · {pedigreeText(f.pedigree)}</span> : null}</dd>
            <dt>Team</dt><dd>{w.gyms[f.gym]?.name ?? "–"}</dd>
            {agencyById(w, f.agent) && <><dt>Managed by</dt><dd>{agencyById(w, f.agent)!.name}</dd></>}
            {(f.am.w + f.am.l + f.am.d > 0 || (f.medals?.length ?? 0) > 0) && <><dt>Amateur</dt><dd>{f.am.w + f.am.l + f.am.d > 0 ? amRecordText(f) : ""}{(f.medals?.length ?? 0) > 0 ? <>{f.am.w + f.am.l + f.am.d > 0 ? " · " : ""}<MedalLine f={f} /></> : null}</dd></>}
            {signaturesOf(f).length > 0 && <><dt>Traits</dt><dd>{signaturesOf(f).map((id) => SIGNATURES[id]).map((t, i) => <span key={t.id} title={`${t.desc}${t.effect ? ` ${t.effect}` : ""}`} className={t.good ? undefined : "bad"}>{i ? ", " : ""}{t.name}</span>)}</dd></>}
            <dt>Fight IQ</dt><dd>{iqSentence(f)}</dd>
            <dt>Body clock</dt><dd title={clockRead(w, f).clock.desc}>{clockRead(w, f).clock.name}{clockRead(w, f).sure ? "" : <span className="dim"> (scout's read)</span>}</dd>
            <dt>Prime</dt><dd>About {primeWindow(f)[0]} to {primeWindow(f)[1]}</dd>
            {cameThrough(w, f) && <><dt>Came through</dt><dd>{cameThrough(w, f)}</dd></>}
            <dt>Walks around</dt><dd>{Math.round(f.walk)} lb · fights at {classLimit(f.promo, f.div)} lb</dd>
          </dl>
        </Panel>
        <StyleGlance f={f} />
        <OtherSports w={w} f={f} />
        {caller && caller.id !== f.id && f.status === "active" && <MatsPanel w={w} me={caller} x={f} />}
        {awardsOf(w, f.id).length > 0 && (
          <Panel title="Honours">
            <ul className={`honours${f.ctrl || w.career.fc[f.id] ? " mine" : ""}`}>
              {awardsOf(w, f.id).map((a) => (
                <li key={`${a.year}-${a.promo}-${a.kind}`}>
                  <b>{AWARD_NAME[a.kind]} {a.year}</b> <span className="dim">· {PROMOTIONS[a.promo].short}</span>
                  <div className="tiny dim">{a.why}</div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <FansPanel w={w} f={f} />
        {caller && <CallOutPanel w={w} f={caller} target={f} />}
        <Panel title="Scouting">
          <Profile f={f} />
          <hr className="sep" />
          <div className="small">
            <div className="spread"><span className="label">Rating</span><span className="row tight"><Stars v={ovr(f.attrs)} /> {ovrBand(ovr(f.attrs))}</span></div>
            <div className="spread" style={{ marginTop: 6 }}><span className="label">Outlook</span><span>{potentialText(f, w.day, f.ctrl ? 1 : 0.5)}</span></div>
            <div className="spread" style={{ marginTop: 6 }}><span className="label">Career stage</span><span>{primeText(f, w.day)}</span></div>
            <div className="spread" style={{ marginTop: 6 }}><span className="label">Development</span><span>{f.hid.prodigy ? "Prodigy: most of the growing done by 23" : earlyDeveloper(f) ? "Early developer: most of the growing done by 25" : f.hid.lasting ? "Built to last: grows into a late prime, and holds" : "Steady: grows into the prime"}</span></div>
            <div className="spread" style={{ marginTop: 6 }}><span className="label">Expected prime</span><span>About {primeWindow(f)[0]} to {primeWindow(f)[1]}</span></div>
            <div className="spread" style={{ marginTop: 6 }}><span className="label">Popularity</span><span>{Math.round(f.pop)}/100 · {compact(followers(f.pop))} followers</span></div>
            {caller && heatOf(w, caller.id, f.id) > 0 && <div className="spread" style={{ marginTop: 6 }}><span className="label">Heat with {caller.surname}</span><span>{heatOf(w, caller.id, f.id)}/100</span></div>}
          </div>
          {f.status === "active" && <PrimeChart f={f} age={ageAt(f.birth, w.day)} />}
        </Panel>
        <Rivals w={w} f={f} />
        <EventLog w={w} f={f} />
        {f.ctrl && w.career.mode === "fighter" && f.status === "active" && <TheEnd w={w} f={f} />}
      </div>
    </div>
  );
}

/** The career's story: every unexpected event, the choice made and what came of it (career/eventstory.ts). */
function EventLog({ w, f }: { w: World; f: Fighter }) {
  const [all, setAll] = useState(false);
  const list = w.career.fc[f.id]?.story ?? [];
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, 6);
  return (
    <Panel title="Choices that shaped the career" hint={`${list.length} moment${list.length === 1 ? "" : "s"}`}>
      <ol className="story-log">
        {shown.map((x, i) => (
          <li key={i}>
            <span className="dim tiny">{fmtDate(x.day, { year: true })}</span>
            <b>{x.title}</b>
            {x.pick && <span className="small">Chose: {x.pick}</span>}
            <span className="small muted">{x.text}</span>
          </li>
        ))}
      </ol>
      {list.length > 6 && <button type="button" className="btn sm ghost" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</button>}
    </Panel>
  );
}

/**
 * A champion's plan for the reign (career/reign.ts): how often the belt is defended, and who says
 * yes. At the top of the page, where a champion looks; the manager asks it the day the belt is won.
 */
function ReignPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  if (!fc || !f.promo) return null;
  const plan = fc.reign;
  const from = f.lastFight === null ? null : f.lastFight + defenceGap(w, f, PROMOTIONS[f.promo].tier) - 20;
  // A pace asked for before the plans: shown until a plan is picked.
  const old = !plan && fc.defPace ? fc.defPace : 0;
  return (
    <Panel title="Champion's plan" hint={f.booked && w.bouts[f.booked]?.status === "booked" ? "next fight booked" : from !== null ? `next defence from ${fmtDate(Math.max(from, w.day))}` : undefined}>
      <Seg<ReignPlan | "">
        value={plan ?? (old ? "" : "usual")}
        options={REIGN_PLANS.map((x) => ({ v: x, label: planLabel(f, x) }))}
        onChange={(v) => {
          if (!v) return;
          toast(setReignPlan(w, f, v));
          changed();
        }}
      />
      <p className="small pace-note">{old ? `${old === 1 ? "One defence" : `${old} defences`} a year, asked for before the plans: pick a plan to change it.` : planNote(w, f, plan ?? "usual")}</p>
    </Panel>
  );
}

/** The end of a career: retire whenever, or ask the promotion for a farewell fight first (career/farewell.ts). */
function TheEnd({ w, f }: { w: World; f: Fighter }) {
  const hist = useHistory(f.id, f.real, w.start);
  const lin = useLineage();
  // A real fighter's record before the world counts too: it loads with the page.
  const loading = !!f.real && (hist === undefined || lin === undefined);
  const past = f.promo && f.real ? farewellPast(hist, lin, f.id, f.promo) : undefined;
  const c = farewellCase(w, f, past);
  const st = farewellOf(w, f);
  const fb = farewellBout(w, f);
  const choice = farewellChoice(w, f);
  const short = f.promo ? PROMOTIONS[f.promo].short : "";
  const live = !!st && w.day < st.until;
  const ask = () => {
    const r = askFarewell(w, f, past);
    toast(r.text);
    changed();
    if (r.msg) go(`/inbox/${r.msg}`);
  };
  const callOff = () => {
    void confirmBox({ title: "Call off the farewell?", body: `${fb ? "The fight goes on as a normal one, at the usual purse. " : ""}The ${short} won't bill another farewell for six months.`, ok: "Keep fighting", danger: true }).then((yes) => {
      if (yes) {
        toast(callOffFarewell(w, f));
        changed();
      }
    });
  };
  const opp = fb ? w.fighters[fb.a === f.id ? fb.b : fb.a] : null;
  const fev = fb ? w.events[fb.ev] : null;
  return (
    <Panel title="The end">
      <p className="small muted">Retire whenever you choose. The team will say when they think it's time; nobody makes you stop.</p>
      {c && (
        <div className="farewell">
          <div className="fw-h">Farewell fight</div>
          <p className="small">The {short} bills a last fight for its legends: high on a big card, half as much again, against an opponent you pick. You retire after it, win or lose.</p>
          <div className="fw-cap">What the {short} looks for · any one is enough</div>
          <ul className="fw-bars">
            {c.bars.map((x) => (
              <li key={x.k} className={x.met ? "met" : undefined} title={x.need}>
                <span className="fw-k">{x.k}</span>
                <span className="fw-v">{x.v}</span>
              </li>
            ))}
          </ul>
          {fb && opp ? (
            <>
              <p className="fw-state good">Booked: the farewell against <FighterLink w={w} id={opp.id} /> at {fev ? <Link to={`/event/${fev.id}`}>{fev.name}</Link> : "the next card"}, {fmtDate(fb.day)}.</p>
              <button className="btn sm" onClick={callOff}>Keep fighting after all</button>
            </>
          ) : choice ? (
            <p className="fw-state good">The {short} said yes. <Link to={`/inbox/${choice.id}`} className="textlink">{choice.data?.bout ? "Make the booked fight the farewell?" : choice.data?.event ? "Pick the opponent" : "See the answer"}</Link></p>
          ) : live && st!.ok ? (
            <>
              <p className="fw-state good">The {short} said yes on {fmtDate(st!.day)}; it holds until {fmtDate(st!.until)}.</p>
              <button className="btn primary sm" onClick={ask}>Book the farewell</button>
            </>
          ) : live ? (
            <p className="fw-state">{st!.called ? `You called the farewell off on ${fmtDate(st!.day)}. The ${short} won't bill another before ${fmtDate(st!.until)}.` : `The ${short} said no on ${fmtDate(st!.day)}. Ask again from ${fmtDate(st!.until)}.`}</p>
          ) : (
            <button className="btn primary sm" disabled={loading} onClick={ask}>{loading ? "Checking the record…" : "Ask for a farewell fight"}</button>
          )}
        </div>
      )}
      <button className="btn danger sm" onClick={() => { void confirmBox({ title: "Retire from MMA?", body: `This ends ${fullName(f)}'s fighting career now${fb ? ", before the farewell" : ""}. It can't be undone.`, ok: "Retire", danger: true }).then((yes) => { if (yes) { toast(retirePlayer(w, f)); changed(); go("/home"); } }); }}>Retire from MMA</button>
    </Panel>
  );
}

function Rivals({ w, f }: { w: World; f: Fighter }) {
  const met = new Map<string, { w: number; l: number; d: number }>();
  for (const id of f.bouts) {
    const b = w.bouts[id];
    if (!b || b.status !== "done") continue;
    const opp = b.a === f.id ? b.b : b.a;
    const r = resultFor(b, f.id);
    const cur = met.get(opp) ?? { w: 0, l: 0, d: 0 };
    if (r === "W") cur.w++;
    else if (r === "L") cur.l++;
    else cur.d++;
    met.set(opp, cur);
  }
  const rows = [...met.entries()].filter(([, v]) => v.w + v.l + v.d > 1 || v.l > 0).slice(-6).reverse();
  if (!rows.length) return null;
  return (
    <Panel title="Rivals" hint="head to head" flush>
      {rows.map(([id, v]) => (
        <div key={id} className="list-row">
          <div style={{ flex: 1, minWidth: 0 }}><FighterLink w={w} id={id} rank /></div>
          <b className="num" style={{ fontSize: 18 }}>{v.w}-{v.l}{v.d ? `-${v.d}` : ""}</b>
        </div>
      ))}
    </Panel>
  );
}

function MethodRow({ label, n, total }: { label: string; n: number; total: number }) {
  return (
    <div className="methodrow">
      <b>{label}</b>
      <div className="bar"><i style={{ width: `${(n / total) * 100}%`, background: "var(--red)" }} /></div>
      <span className="right small">{n} ({Math.round((n / total) * 100)}%)</span>
    </div>
  );
}

/**
 * The scouting report's first lines: the game in a word, then the three best attributes
 * and the three weakest (the styles are in the hero and the group numbers in Attributes).
 */
function Profile({ f }: { f: Fighter }) {
  const ranked = [...ATTRS].sort((a, b) => f.attrs[b] - f.attrs[a] || ATTR_WEIGHT[b] - ATTR_WEIGHT[a]);
  const best = ranked.slice(0, 3);
  const worst = [...ATTRS].sort((a, b) => f.attrs[a] - f.attrs[b] || ATTR_WEIGHT[b] - ATTR_WEIGHT[a]).slice(0, 3);
  const row = (k: AttrKey) => (
    <div key={k} className="spread scout-row" title={ATTR_INFO[k].desc}>
      <span>{ATTR_INFO[k].name}</span>
      <b className={`num a-${shownBand(f.attrs[k])}`}>{Math.round(f.attrs[k])}</b>
    </div>
  );
  const hunted = (k: AttrKey) => {
    const who = weakness(f.attrs[k]) > 0 ? huntersText(k, 2) : "";
    return who ? <div key={`${k}-h`} className="scout-hunt">{WEAK_WORD[k] ? `${WEAK_WORD[k]!.charAt(0).toUpperCase()}${WEAK_WORD[k]!.slice(1)}: ` : ""}hunted by {who}</div> : null;
  };
  return (
    <div className="scout-prof">
      <div className="spread small"><span className="label">Game</span><b>{gameTag(f).tag}</b></div>
      <div className="scout-cols">
        <div>
          <div className="label">Strengths</div>
          {best.map(row)}
        </div>
        <div>
          <div className="label">Weak spots</div>
          {worst.map((k) => [row(k), hunted(k)])}
        </div>
      </div>
    </div>
  );
}

function MiniBout({ w, b, f }: { w: World; b: Bout; f: Fighter }) {
  const r = resultFor(b, f.id);
  const opp = b.a === f.id ? b.b : b.a;
  return (
    <div className="list-row mini">
      <span className="form"><i className={r ?? "D"}>{r === "NC" ? "N" : r}</i></span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <FighterLink w={w} id={opp} rank />
        <div className="tiny dim">{b.res ? `${methodText(b.res.method, b.res.detail)}${b.res.method !== "DEC" ? `, ${roundShort(b.res)} ${clock(b.res.time)}` : ""}` : ""}</div>
      </div>
      <Link to={`/event/${b.ev}`} className="tiny dim nowrap">{w.events[b.ev]?.name} · {fmtDate(b.day)}</Link>
    </div>
  );
}

/** Every belt a fighter has held in this world (and the real ones before it), with the BMF. */
function Belts({ w, f, hist }: { w: World; f: Fighter; hist: FighterHistory | null }) {
  const lin = useLineage();
  const rows: { belt: string; interim: boolean; bmf?: boolean; won: number; lost?: number; how: string; ended?: string; defenses: number; to: string; real?: boolean; past?: { won: string; until: string; why?: string } }[] = [];
  // The reigns before the world began, from the champions lists.
  if (f.real && lin) {
    for (const { promo, div, r } of pastReignsOf(lin, f.id)) {
      rows.push({
        belt: `${PROMOTIONS[promo].short} ${DIVISIONS[div].name}`, interim: !!r.i, won: dayFrom(r.w), how: r.how, ended: r.e, defenses: r.d, to: `/titles/${promo}/${div}`,
        past: { won: pastDate(r.w), until: r.u ? pastDate(r.u) : "—", why: r.why },
      });
    }
  }
  for (const id of PROMO_IDS) {
    for (const r of w.promos[id].reigns) {
      if (r.fighter !== f.id) continue;
      // A reign the world began with: if the record shows a different date, the reign data is from an estimate.
      const real = r.won < w.start && hist ? realTitleWin(hist, PROMOTIONS[id].short) : null;
      rows.push({
        belt: `${PROMOTIONS[id].short} ${DIVISIONS[r.div].name}`, interim: !!r.interim, won: r.won, lost: r.lost, how: r.how, ended: r.ended,
        defenses: r.defenses, to: `/titles/${id}/${r.div}`, real: !!real && real.date !== undefined && dayFrom(real.date) === r.won,
      });
    }
  }
  for (const r of w.promos.ufc?.bmf?.reigns ?? []) {
    if (r.fighter === f.id) rows.push({ belt: "UFC BMF", interim: false, bmf: true, won: r.won, lost: r.lost, how: "won", ended: r.ended, defenses: r.defenses, to: "/titles/ufc/bmf" });
  }
  if (!rows.length) return null;
  rows.sort((a, b) => b.won - a.won);
  const ENDED: Record<string, string> = { lost: "Lost it", vacated: "Vacated", stripped: "Stripped", retired: "Retired", moved: "Left", unified: "Unified", injury: "Vacated (injury)" };
  return (
    <section className="sec">
      <div className="sec-h"><h2>Belts</h2><span className="hint">{rows.length} reign{rows.length === 1 ? "" : "s"}</span></div>
      <div className="panel">
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Belt</th><th>Won</th><th>Until</th><th>How it ended</th><th className="c">Defences</th></tr></thead>
            <tbody>
              {rows.map((r, i) =>
                r.past ? (
                  <tr key={i} className="past">
                    <td><Link to={r.to}><b>{r.belt}</b></Link> {r.interim ? <span className="badge">Interim</span> : <span className="badge gold">Champion</span>}</td>
                    <td className="nowrap">{r.past.won}<span className="tiny dim"> (before this world)</span></td>
                    <td className="nowrap">{r.past.until}</td>
                    <td className={`small${r.ended === "stripped" ? " bad" : ""}`} title={r.past.why}>{ENDED[r.ended ?? ""] ?? r.ended ?? ""}</td>
                    <td className="c"><b className="num">{r.defenses}</b></td>
                  </tr>
                ) : (
                  <tr key={i} className={r.lost === undefined ? "hl" : ""}>
                    <td><Link to={r.to}><b>{r.belt}</b></Link> {r.bmf ? <span className="badge bmf">BMF</span> : r.interim ? <span className="badge">Interim</span> : <span className="badge gold">Champion</span>}</td>
                    <td className="nowrap">{fmtDate(r.won)}{r.real ? <span className="tiny dim"> (real)</span> : null}</td>
                    <td className="nowrap">{r.lost === undefined ? <b>Current</b> : fmtDate(r.lost)}</td>
                    <td className={`small${r.ended === "stripped" ? " bad" : ""}`}>{r.lost === undefined ? "" : ENDED[r.ended ?? ""] ?? r.ended ?? ""}</td>
                    <td className="c"><b className="num">{r.defenses}</b></td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/** A fighter's medals, in a line: three dots for gold, silver, bronze, and the count. */
function MedalLine({ f }: { f: Fighter }) {
  const ms = f.medals ?? [];
  const n = (c: string) => ms.filter((m) => m.color === c).length;
  return (
    <span className="medal-line" title={ms.map(medalTitle).join(", ")}>
      {(["gold", "silver", "bronze"] as const).filter((c) => n(c)).map((c) => <span key={c}><span className={`medal-dot ${c}`} /> {n(c)} {c}</span>)}
    </span>
  );
}

/** Every amateur medal, the latest first: this world's and the real ones before it. */
function Medals({ f }: { f: Fighter }) {
  const ms = [...(f.medals ?? [])].sort((a, b) => b.year - a.year);
  if (!ms.length) return null;
  return (
    <section className="sec">
      <div className="sec-h"><h2>Amateur medals</h2><span className="hint">{ms.length} medal{ms.length === 1 ? "" : "s"}</span></div>
      <div className="panel">
        <div className="tbl-wrap">
          <table className="tbl compact">
            <thead><tr><th></th><th>Championship</th><th>Year</th><th>Weight</th><th>Where</th></tr></thead>
            <tbody>
              {ms.map((m, i) => (
                <tr key={i}>
                  <td><span className={`medal-dot ${m.color}`} /> <span className="small">{m.color[0].toUpperCase() + m.color.slice(1)}</span></td>
                  <td><b>{m.comp}</b>{m.age && m.age !== "senior" ? <span className="tiny dim"> ({m.age}s)</span> : null}{m.real ? <span className="tiny dim"> (before this world)</span> : null}</td>
                  <td>{m.year}</td>
                  <td className="small">{m.div ? DIVISIONS[m.div].name : m.cls ?? ""}</td>
                  <td className="small dim">{m.place ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/** Where the legacy comes from, by reason: belts, defences, wins over the best, time pound for pound. */
function LegacyBook({ w, f }: { w: World; f: Fighter }) {
  const total = Math.round(f.legacy ?? 0);
  if (total < 5) return null;
  const g = goatRank(w, f);
  return (
    <section className="sec">
      <div className="sec-h"><h2>Legacy</h2><span className="hint">{total} points · {legacyText(f.legacy ?? 0)}{g ? ` · #${g} all-time` : ""}</span><div className="acts"><Link to="/legacy" className="btn sm">All-time list</Link></div></div>
      <div className="panel"><div className="panel-b"><WhyList w={w} f={f} /></div></div>
    </section>
  );
}

/** Where the fighter stands in the promotion's all-time record book, real history included. */
function RecordBook({ w, f }: { w: World; f: Fighter }) {
  const lines = recordStanding(w, f);
  if (!lines.length || !f.promo) return null;
  return (
    <section className="sec">
      <div className="sec-h"><h2>In the record book</h2><div className="acts"><Link to={`/legacy/records/${f.promo}`} className="btn sm">All-time records</Link></div></div>
      <div className="panel">
        <table className="tbl compact">
          <tbody>{lines.map((t) => <tr key={t}><td className={t.startsWith("Holds") || t.startsWith("Shares") ? "good" : ""}>{t.startsWith("Holds") || t.startsWith("Shares") ? <b>{t}</b> : t}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

type HistShow = "all" | "W" | "L" | "fin" | "belt";

function History({ w, f }: { w: World; f: Fighter }) {
  const all = boutsOf(w, f).filter((b) => b.status === "done").reverse();
  const hist = useHistory(f.id, f.real, w.start);
  const [show, setShow] = useState<HistShow>("all");
  const bouts = all.filter((b) => {
    if (show === "all") return true;
    const r = resultFor(b, f.id);
    if (show === "W" || show === "L") return r === show;
    if (show === "fin") return !!b.res && b.res.method !== "DEC" && b.res.method !== "DRAW" && b.res.method !== "NC";
    return !!stakeLabel(b);
  });
  const count = (x: HistShow) => (x === "all" ? all.length : all.filter((b) => (x === "W" || x === "L" ? resultFor(b, f.id) === x : x === "fin" ? !!b.res && b.res.method !== "DEC" && b.res.method !== "DRAW" && b.res.method !== "NC" : !!stakeLabel(b))).length);
  return (
    <>
    <LegacyBook w={w} f={f} />
    <RecordBook w={w} f={f} />
    <Belts w={w} f={f} hist={hist ?? null} />
    <Medals f={f} />
    <section className="sec">
      <div className="sec-h"><h2>Fight history</h2><span className="hint">{plural(all.length, "fight")} in this world</span>
        {all.length > 2 && (
          <div className="acts">
            <Seg<HistShow> value={show} onChange={setShow} options={([["all", "All"], ["W", "Wins"], ["L", "Losses"], ["fin", "Finishes"], ["belt", "Big fights"]] as [HistShow, string][]).map(([v, l]) => ({ v, label: `${l} ${count(v)}` }))} />
          </div>
        )}
      </div>
      <div className="panel">
        {bouts.length === 0 ? (
          <Empty title={all.length ? "None of those" : f.rec.w + f.rec.l + f.rec.d + f.am.w + f.am.l + f.am.d > 0 ? "No fights in this world yet" : "No fights yet"} />
        ) : (
          <div className="tbl-wrap stick">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Opponent</th><th>Res.</th><th>Decision</th><th className="c">Rnd</th><th className="c">Time</th><th>Stakes</th><th>Event</th></tr></thead>
              <tbody>
                {bouts.map((b) => {
                  const r = resultFor(b, f.id);
                  const opp = b.a === f.id ? b.b : b.a;
                  return (
                    <tr key={b.id}>
                      <td className="nowrap">{fmtDate(b.day)}</td>
                      <td><FighterLink w={w} id={opp} />{b.shortNotice && b.sub === f.id ? <span className="tiny dim"> · short notice</span> : null}</td>
                      <td><span className="form"><i className={r ?? "D"}>{r === "NC" ? "N" : r}</i></span></td>
                      <td>{b.res ? methodText(b.res.method, b.res.detail) : ""}</td>
                      <td className="c">{b.res?.round}</td>
                      <td className="c">{b.res ? clock(b.res.time) : ""}</td>
                      <td>
                        {stakeLabel(b) ? <span className={`badge ${b.kind === "bmf" ? "bmf" : isBeltFight(b) ? "gold" : ""}`}>{stakeLabel(b)}</span> : <span className="dim">-</span>}
                        {beltNote(b, f.id) ? <div className="tiny" style={{ marginTop: 3 }}>{beltNote(b, f.id)}</div> : null}
                      </td>
                      <td><Link to={`/event/${b.ev}`}>{w.events[b.ev]?.name}</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
    {f.real && <RealHistory w={w} f={f} hist={hist} />}
    </>
  );
}

function RealMini({ w, r }: { w: World; r: FighterHistory["rows"][number] }) {
  return (
    <div className="list-row mini">
      <span className="form"><i className={r.r === "NC" ? "D" : r.r}>{r.r === "NC" ? "N" : r.r}</i></span>
      <div style={{ minWidth: 0, flex: 1 }}>
        {r.oid && w.fighters[r.oid] ? <FighterLink w={w} id={r.oid} /> : <b>{r.opp}</b>}
        <div className="tiny dim">{r.method}{r.round ? `, R${r.round}${r.time && r.time !== "N/A" ? ` ${r.time}` : ""}` : ""}</div>
      </div>
      <span className="tiny dim nowrap">{r.event}{r.date ? ` · ${fmtDate(dayFrom(r.date))}` : ""}</span>
    </div>
  );
}

/** Day number of an ISO date, for the game's date format. */
function dayFrom(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return dayOf(y, (m || 1) - 1, d || 1);
}

/** The real fights before the world began. */
function RealHistory({ w, f, hist }: { w: World; f: Fighter; hist: FighterHistory | null | undefined }) {
  if (hist === undefined) return <section className="sec"><div className="sec-h"><h2>Before this world</h2><span className="hint">Loading the real record…</span></div></section>;
  if (!hist) {
    return (
      <section className="sec">
        <div className="sec-h"><h2>Before this world</h2><span className="hint">Real record {f.rec.w + f.rec.l + f.rec.d > 0 ? `${recordBefore(w, f)}` : ""}</span></div>
        <div className="panel"><div className="panel-b small muted">The fight-by-fight record isn't available for {fullName(f)}. The totals above are the real ones as of {fmtLong(w.start)}.</div></div>
      </section>
    );
  }
  const n = { w: 0, l: 0, d: 0, nc: 0 };
  for (const r of hist.rows) if (r.r === "W") n.w++; else if (r.r === "L") n.l++; else if (r.r === "D") n.d++; else n.nc++;
  return (
    <section className="sec">
      <div className="sec-h">
        <h2>Before this world</h2>
        <span className="hint">{n.w}-{n.l}{n.d ? `-${n.d}` : ""}{n.nc ? ` (${n.nc} NC)` : ""} in {hist.rows.length} real fights{hist.ev ? <> in the {hist.ev.split(",").map((p) => (p === "ufc" ? "UFC" : p === "pfl" ? "PFL" : "Bellator")).join(" and ")} · from Wikipedia's event pages (CC BY-SA 4.0) · fights elsewhere aren't listed</> : <> · from <a href={`https://${hist.pl ? "pl" : "en"}.wikipedia.org/wiki/${encodeURIComponent((hist.pl ?? hist.title).replace(/ /g, "_"))}`} target="_blank" rel="noreferrer">{hist.pl ? "the Polish Wikipedia" : "Wikipedia"}</a> (CC BY-SA 4.0){hist.off ? " · a few fights may be missing" : ""}</>}</span>
      </div>
      <div className="panel">
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Opponent</th><th>Res.</th><th>Method</th><th className="c">Rnd</th><th className="c">Time</th><th>Event</th><th>Notes</th></tr></thead>
            <tbody>
              {hist.rows.map((r, i) => (
                <tr key={i}>
                  <td className="nowrap">{r.date ? fmtDate(dayFrom(r.date)) : ""}</td>
                  <td>{r.oid && w.fighters[r.oid] ? <FighterLink w={w} id={r.oid} /> : r.opp}</td>
                  <td><span className="form"><i className={r.r === "NC" ? "D" : r.r}>{r.r === "NC" ? "N" : r.r}</i></span></td>
                  <td>{r.method}</td>
                  <td className="c">{r.round || ""}</td>
                  <td className="c">{r.time && r.time !== "N/A" ? r.time : ""}</td>
                  <td className="small">{r.event}</td>
                  <td className="small muted">{r.notes ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/** The real record as it stood when the world began: today's, less the world's own fights. */
function recordBefore(w: World, f: Fighter): string {
  const r = { ...f.rec };
  for (const b of boutsOf(w, f)) {
    if (b.status !== "done" || !b.res || PROMOTIONS[b.promo]?.tier === "amateur") continue;
    const x = resultFor(b, f.id);
    if (x === "W") r.w--;
    else if (x === "L") r.l--;
    else if (x === "D") r.d--;
  }
  return `${r.w}-${r.l}${r.d ? `-${r.d}` : ""}`;
}

function Stats({ w, f }: { w: World; f: Fighter }) {
  const s = f.stats;
  const o = f.official;
  const mins = s.secs / 60;
  const has = s.fights > 0;
  const per15 = (v: number) => (s.secs ? ((v / s.secs) * 900).toFixed(2) : "0.00");
  const strAcc = has && s.sigA ? s.sigL / s.sigA : o ? o.acc / 100 : 0;
  const tdAcc = has && s.tdA ? s.tdL / s.tdA : 0;
  const useOfficial = !has && !!o && o.stand !== undefined;
  const P = useOfficial ? { dist: o!.stand ?? 0, clinch: o!.clinch ?? 0, ground: o!.ground ?? 0 } : { dist: s.dist, clinch: s.clinch, ground: s.ground };
  const Tg = useOfficial ? { head: o!.head ?? 0, body: o!.body ?? 0, leg: o!.leg ?? 0 } : { head: s.head, body: s.body, leg: s.leg };
  const pos = P.dist + P.clinch + P.ground || 1;
  const r = f.rec;
  const wins = Math.max(1, r.w);
  return (
    <>
      <div className="statsband">
        <div className="wrap">
          <div className="sec-h"><h2>Stats &amp; records</h2><span className="hint" style={{ color: "var(--band-ink-3)" }}>{has ? `${plural(s.fights, "fight")} and ${plural(Math.round(mins), "minute")} in this world` : o ? `Official UFC numbers before ${fmtMonth(w.start)}` : "No fights recorded yet"}</span></div>
          <div className="grid">
            <div className="c6 statcard">
              <h4>Striking accuracy</h4>
              <div className="donut-wrap">
                <Donut value={strAcc} />
                <div><div className="big">{Math.round(strAcc * 100)}%</div><div className="small dim">{has ? `${s.sigL} landed of ${s.sigA}` : "official"}</div></div>
              </div>
            </div>
            <div className="c6 statcard">
              <h4>Takedown accuracy</h4>
              <div className="donut-wrap">
                <Donut value={tdAcc} />
                <div><div className="big">{has ? `${Math.round(tdAcc * 100)}%` : "-"}</div><div className="small dim">{has ? `${s.tdL} landed of ${s.tdA}` : "no data yet"}</div></div>
              </div>
            </div>
            <div className="c6 statcard">
              <div className="pairs">
                <div><div className="v">{has ? (s.sigL / mins).toFixed(2) : o?.slpm ?? "-"}</div><div className="k">Sig. str. landed per min</div></div>
                <div><div className="v">{has ? (s.sigAbs / mins).toFixed(2) : o?.sapm ?? "-"}</div><div className="k">Sig. str. absorbed per min</div></div>
                <div><div className="v">{has ? per15(s.tdL) : o?.td ?? "-"}</div><div className="k">Takedowns per 15 min</div></div>
                <div><div className="v">{has ? per15(s.subA) : o?.sub ?? "-"}</div><div className="k">Submissions per 15 min</div></div>
              </div>
            </div>
            <div className="c6 statcard">
              <div className="pairs">
                <div><div className="v">{has && s.sigAbsA ? `${Math.round(((s.sigAbsA - s.sigAbs) / s.sigAbsA) * 100)}%` : o ? `${o.def}%` : "-"}</div><div className="k">Striking defence</div></div>
                <div><div className="v">{has && s.tdAbsA ? `${Math.round(((s.tdAbsA - s.tdAbs) / s.tdAbsA) * 100)}%` : o ? `${o.tdDef}%` : "-"}</div><div className="k">Takedown defence</div></div>
                <div><div className="v">{has ? s.kd : o?.kd ?? "-"}</div><div className="k">{has ? "Knockdowns" : "Knockdowns per 15"}</div></div>
                <div><div className="v">{has ? clock(s.secs / Math.max(1, s.fights)) : "-"}</div><div className="k">Average fight time</div></div>
              </div>
            </div>
            <div className="c4 statcard">
              <h4>Sig. str. by position</h4>
              {[["Standing", P.dist], ["Clinch", P.clinch], ["Ground", P.ground]].map(([k, v]) => (
                <div key={k as string} className="methodrow"><b>{k}</b><div className="bar"><i style={{ width: `${((v as number) / pos) * 100}%`, background: "var(--red)" }} /></div><span className="right small">{useOfficial ? `${v}%` : `${v} (${Math.round(((v as number) / pos) * 100)}%)`}</span></div>
              ))}
            </div>
            <div className="c4 statcard">
              <h4>Sig. str. by target</h4>
              <BodyTarget head={Tg.head} body={Tg.body} leg={Tg.leg} />
              {useOfficial && <p className="tiny dim" style={{ marginTop: 8 }}>Official UFC shares, in percent</p>}
            </div>
            <div className="c4 statcard">
              <h4>Win by method</h4>
              <MethodRow label="KO/TKO" n={r.koW} total={wins} />
              <MethodRow label="Dec" n={r.decW} total={wins} />
              <MethodRow label="Sub" n={r.subW} total={wins} />
            </div>
            <RealCheck w={w} f={f} />
            <CareerArc f={f} />
          </div>
        </div>
      </div>
      <div className="wrap" style={{ paddingBottom: 48 }} />
    </>
  );
}

/**
 * A real fighter's official UFC numbers against the ones made in this world, one row each: the
 * engine fights them by their own habits (engine/ways.ts), and this is where it shows.
 */
function RealCheck({ w, f }: { w: World; f: Fighter }) {
  const o = f.official;
  if (!f.real || !o) return null;
  const s = f.stats;
  const mins = s.secs / 60;
  const has = s.fights > 0 && mins > 0;
  const here = { w: 0, ko: 0, sub: 0, dec: 0 };
  for (const b of boutsOf(w, f)) {
    if (b.status !== "done" || !b.res || resultFor(b, f.id) !== "W" || PROMOTIONS[b.promo]?.tier === "amateur") continue;
    here.w++;
    if (b.res.method === "KO" || b.res.method === "TKO") here.ko++;
    else if (b.res.method === "SUB") here.sub++;
    else here.dec++;
  }
  const real = { ko: f.rec.koW - here.ko, sub: f.rec.subW - here.sub, dec: f.rec.decW - here.dec };
  const realWins = real.ko + real.sub + real.dec;
  const of = (n: number, d: number) => (d > 0 ? (n / d) * 100 : null);
  const per15 = (n: number) => (has ? (n / mins) * 15 : null);
  // [what, the real number, this world's, the scale's ends, how it's written]
  const num = (v: number) => v.toFixed(2);
  const pct = (v: number) => `${Math.round(v)}%`;
  const rows: [string, number | null, number | null, number, number, (v: number) => string][] = [
    ["Strikes landed a minute", o.slpm, has ? s.sigL / mins : null, 0, 9, num],
    ["Strikes absorbed a minute", o.sapm, has ? s.sigAbs / mins : null, 0, 9, num],
    ["Striking accuracy", o.acc, has ? of(s.sigL, s.sigA) : null, 20, 75, pct],
    ["Striking defence", o.def, has ? of(s.sigAbsA - s.sigAbs, s.sigAbsA) : null, 25, 80, pct],
    ["Takedowns per 15 minutes", o.td, per15(s.tdL), 0, 7, num],
    ["Takedown defence", o.tdDef, has ? of(s.tdAbsA - s.tdAbs, s.tdAbsA) : null, 0, 100, pct],
    ["Submission tries per 15 minutes", o.sub, per15(s.subA), 0, 4, num],
    ["Knockdowns per 15 minutes", o.kd, per15(s.kd), 0, 2.5, num],
    ["Wins by knockout", of(real.ko, realWins), of(here.ko, here.w), 0, 100, pct],
    ["Wins by submission", of(real.sub, realWins), of(here.sub, here.w), 0, 100, pct],
    ["Wins by decision", of(real.dec, realWins), of(here.dec, here.w), 0, 100, pct],
  ];
  const n = f.prior?.n ?? 0;
  const fin = finishTally(w, f);
  const at = (v: number, lo: number, hi: number) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`;
  return (
    <div className="c12 statcard rc">
      <h4>Real and this world</h4>
      <div className="rc-legend">
        <span><i className="rc-dot real" /> Real: {n ? `${plural(n, "UFC fight")} before ${fmtMonth(w.start)}${realWins ? `, with all ${plural(realWins, "win")} of the career` : ""}` : `${plural(realWins, "win")} before ${fmtMonth(w.start)}`}</span>
        <span><i className="rc-dot" /> This world: {has ? `${plural(s.fights, "fight")}, ${plural(here.w, "win")}` : "no fights yet"}</span>
      </div>
      <div className="rc-rows" role="table" aria-label="Real numbers and this world's">
        {rows.map(([k, a, b, lo, hi, say]) => (
          <div key={k} className="rc-row" role="row" title={`${k}. Real: ${a === null ? "-" : say(a)}. This world: ${b === null ? "-" : say(b)}.`}>
            <span className="rc-k" role="rowheader">{k}</span>
            <b className="rc-v" role="cell">{a === null ? "-" : say(a)}</b>
            <span className="rc-line" aria-hidden="true">
              {a !== null && b !== null && <em style={{ left: `min(${at(a, lo, hi)}, ${at(b, lo, hi)})`, right: `calc(100% - max(${at(a, lo, hi)}, ${at(b, lo, hi)}))` }} />}
              {a !== null && <i className="rc-dot real" style={{ left: at(a, lo, hi) }} />}
              {b !== null && <i className="rc-dot" style={{ left: at(b, lo, hi) }} />}
            </span>
            <b className="rc-v" role="cell">{b === null ? "-" : say(b)}</b>
          </div>
        ))}
      </div>
      {(fin.real.length > 0 || fin.here.length > 0) && (
        <div className="rc-fin small">
          <b className="rc-fin-h">Finishes</b>
          {fin.real.length > 0 && <span><i className="rc-dot real" /> {finishLine(fin.real, 5)}</span>}
          {fin.here.length > 0 && <span><i className="rc-dot" /> {finishLine(fin.here, 5)}</span>}
        </div>
      )}
      {has && s.fights < 4 && <p className="small dim rc-few">{plural(s.fights, "fight")} say little yet: the two come together over a career.</p>}
    </div>
  );
}

/** The overall and the place in the rankings, month by month, since the world began (UFC, PFL and your own fighters). */
function CareerArc({ f }: { f: Fighter }) {
  const arc = arcOf(f);
  if (arc.length < 3) return null;
  const size = f.promo ? PROMOTIONS[f.promo].rankSize || 15 : 15;
  const ranked = arc.some((p) => p.rank !== null);
  const years = [...new Set(arc.map((p) => yearOf(p.day)))];
  const xl = years.map((y) => [0, String(y)] as [number, string]);
  const place = (v: number) => (v <= 0.01 ? "Belt" : v > size + 0.5 ? "Unranked" : `#${Math.round(v)}`);
  return (
    <div className="c12 statcard arc-card">
      <h4>Career arc</h4>
      <div className="pair-grid arc-grid">
        <div>
          <div className="k-lbl">Overall</div>
          <LineChart label="Overall" points={arc.map((p) => [p.day, p.ovr] as [number, number])} format={(v) => v.toFixed(1)} xLabels={xl} height={110} />
        </div>
        {ranked ? (
          <div>
            <div className="k-lbl">Ranking</div>
            <LineChart label="Ranking" points={arc.map((p) => [p.day, p.rank === null ? size + 1 : p.rank] as [number, number])} min={0} max={size + 1} invert format={place} xLabels={xl} height={110} />
          </div>
        ) : (
          <p className="small dim" style={{ alignSelf: "center" }}>Not ranked in this world yet.</p>
        )}
      </div>
    </div>
  );
}

function Techniques({ f }: { f: Fighter }) {
  const known = TECH_IDS.filter((t) => (f.tech[t] ?? 0) > 0);
  // Wins by it on the real record: where a real fighter's techniques come from.
  const proven = f.real ? provenOf(f.id) : {};
  return (
    <section className="sec">
      <div className="sec-h"><h2>Signature techniques</h2><span className="hint">{known.length} known</span></div>
      <div className="panel">
        {known.length === 0 ? (
          <Empty title="No signature techniques yet">Drill them on the Training page.</Empty>
        ) : (
          <table className="tbl">
            <thead><tr><th>Technique</th><th>Group</th><th>Level</th><th>What it does</th></tr></thead>
            <tbody>
              {known.map((t: TechId) => (
                <tr key={t}>
                  <td><b>{TECHNIQUES[t].name}</b> {TECHNIQUES[t].exclusive && <span className="badge info">Signature</span>}{proven[t] ? <div className="tiny dim">{plural(proven[t]!, "win")} by it on the real record</div> : null}</td>
                  <td>{TECHNIQUES[t].group}</td>
                  <td><span className="stars">{"★".repeat(f.tech[t] ?? 0)}<span className="off" aria-hidden>{"★".repeat(3 - (f.tech[t] ?? 0))}</span></span> <span className="small dim">{MASTERY_NAMES[f.tech[t] ?? 0]}</span></td>
                  <td className="small muted">{TECHNIQUES[t].desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

function StyleCard({ f, id, m, kind }: { f: Fighter; id: StyleId; m: number; kind: string }) {
  const sd = FIGHT_STYLES[id];
  const fit = styleFit(f.attrs, id);
  return (
    <div className="panel style-card">
      <div className="panel-b">
        <div className="label">{kind} style · from {sd.from}</div>
        <div className="style-name">{sd.name}</div>
        <div className="style-m">
          <div className="bar"><i style={{ width: `${m}%`, background: "var(--ink)" }} /></div>
          <span><b className="num">{Math.round(m)}</b> {masteryName(m)}</span>
        </div>
        <p className="small" style={{ marginTop: 10 }}>{sd.desc}</p>
        <ul className="style-how">{sd.how.map((h) => <li key={h}>{h}</li>)}</ul>
        <div className="label" style={{ marginTop: 10 }}>In the cage, at this mastery</div>
        <div className="sp-traits">
          {(Object.entries(styleTraits(id)) as [TraitKey, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => (
            <div key={k} className="sp-trait">
              <span>{TRAIT_NAMES[k]}</span>
              <i title={`${Math.round(v * Math.pow(m / 100, 0.9) * 100)} of ${Math.round(v * 100)} at full mastery`}><em style={{ width: `${Math.min(100, Math.round(v * Math.pow(m / 100, 0.9) * 100))}%` }} /></i>
            </div>
          ))}
        </div>
        <div className="small dim" style={{ marginTop: 8 }}>
          Built on {sd.keys.map((k) => ATTR_INFO[k].name.toLowerCase()).join(", ")}: {fit >= 70 ? "a natural fit" : fit >= 45 ? "a good fit" : "not where the strengths are"} ({fit}%).
        </div>
        <div className="row tight" style={{ marginTop: 10 }}>
          {sd.tech.map((t) => (
            <span key={t} className={`badge${(f.tech[t] ?? 0) > 0 ? " info" : ""}`} title={TECHNIQUES[t].desc}>{TECHNIQUES[t].name}{(f.tech[t] ?? 0) > 0 ? ` ${"★".repeat(f.tech[t] ?? 0)}` : ""}</span>
          ))}
        </div>
        <StyleEdges id={id} />
      </div>
    </div>
  );
}

function StyleSection({ f }: { f: Fighter }) {
  const st = fightStyle(f);
  const known = Object.entries(st.known ?? {}) as [StyleId, number][];
  return (
    <section className="sec">
      <div className="sec-h"><h2>Fighting style</h2><span className="hint">How {fullName(f)} strikes, wrestles and grapples. Mastery grows with fights, years in the gym and style coaching.</span></div>
      <div className="grid">
        {STYLE_KINDS.map((k) => (
          <div key={k} className="c4"><StyleCard f={f} id={slotOf(st, k).id} m={slotOf(st, k).m} kind={KIND_NAMES[k]} /></div>
        ))}
        <div className="c12"><FighterRange f={f} /></div>
      </div>
      {known.length > 0 && (
        <p className="small dim" style={{ marginTop: 10 }}>Also knows: {known.map(([id, m]) => `${FIGHT_STYLES[id].name} (${Math.round(m)})`).join(", ")}.</p>
      )}
    </section>
  );
}

/** Grappling, sambo, boxing and the rest: the record outside MMA, the medals and the latest matches. */
function OtherSports({ w, f }: { w: XW; f: XF }) {
  const sum = xsummary(f);
  if (!sum.length) return null;
  const recent = [...(f.xrec ?? [])].reverse().slice(0, 6);
  const mine = !!f.ctrl || !!w.career.fc[f.id];
  return (
    <Panel title="Other sports" hint="Grappling, sambo, the ring">
      <div className="xs-sum">
        {sum.map((s) => (
          <div key={s.sport} className="xs-sport">
            <span className="label">{XSPORTS[s.sport].name}</span>
            <b>{s.w}-{s.l}{s.d ? `-${s.d}` : ""}</b>
            {s.medals.length > 0 && (
              <span className="xs-medals">
                {s.medals.map((m, i) => <i key={i} className={`xs-medal ${m.medal}`} title={`${m.medal} · ${m.comp}, ${fmtDate(m.day)}`} />)}
              </span>
            )}
          </div>
        ))}
      </div>
      <ul className={`xs-list${mine ? " mine" : ""}`}>
        {recent.map((m, i) => (
          <li key={i} className={m.won === true ? "w" : m.won === false ? "l" : "d"}>
            <span className="xs-res">{m.won === true ? "W" : m.won === false ? "L" : "D"}</span>
            <span>
              {m.oppId && w.fighters[m.oppId] ? <Link to={`/fighter/${m.oppId}`}>{m.opp}</Link> : <b>{m.opp}</b>} <span className="dim">{m.how}</span>
              <span className="tiny dim" style={{ display: "block" }}>{m.stage ? `${m.stage} · ` : ""}{m.comp} · {fmtDate(m.day)}{m.medal ? ` · ${m.medal} medal` : ""}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Challenge this fighter to a grappling match: where it could happen, and the answer. */
function MatsPanel({ w, me, x }: { w: XW; me: XF; x: XF }) {
  const [res, setRes] = useState<string | null>(null);
  const v = matsVenue(me, x);
  return (
    <Panel title="On the mats" hint="A grappling match, outside MMA">
      <p className="small" style={{ marginTop: 0 }}>{v.why}</p>
      <button className="btn" disabled={!v.comp || !!res} onClick={() => { setRes(challengeOnMats(w, me, x)); changed(); }}>
        Challenge {x.surname} to a grappling match
      </button>
      {res && <div className="callout-res">{res}</div>}
    </Panel>
  );
}
