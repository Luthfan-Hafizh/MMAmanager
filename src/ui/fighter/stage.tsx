// The top of a fighter's page. The name and the standing stay; under them, each tab opens with its
// own answer: what the scouts say, how the fights have gone, what will be remembered.

import { fogWidth } from "../../career/intel";
import { compact, followers } from "../../career/rivals";
import { follows, followable, toggleFollow, FOLLOW_MAX } from "../../career/follow";
import { ageYears, fmtDate, yearOf } from "../../core/time";
import { countWord } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { FIGHT_STYLES, slotOf } from "../../data/fightstyles";
import { PROMOTIONS } from "../../data/promotions";
import { GROUP_NAMES, PILLARS, ovr, pillarRating } from "../../model/attributes";
import type { Fighter, World } from "../../model/types";
import { changed, toast } from "../../state/store";
import { useHistory, type FighterHistory } from "../../state/history";
import { amChampion, amRankLabel, bestMedal, medalTitle } from "../../world/amateur";
import { heldBelt, reignLine } from "../../world/belts";
import { isChampion, isDoubleChamp, nameLines, nickLine, otherRanks, p4pRank, rankLabel } from "../../world/core";
import { fightStyle } from "../../world/fightstyle";
import { goatRank, legacyText } from "../../world/legacy";
import { landOf } from "../../data/countries";
import { Fig, Mark } from "../art";
import { Flag } from "../components";
import { focusPanel } from "../findable";
import { go, Link } from "../router";
import { shortStyle } from "../stylematch";
import { emOf } from "../screen";
import { Stage } from "../stage";
import { LegacyFigs } from "./legacy";
import { everyFight, runOf } from "./record";
import { mainStyle, PILLAR_KIND, scoutLine, styleLine } from "./words";

export type FighterTab = "overview" | "story" | "fights" | "stats" | "legacy" | "techniques";

/** What a tab opens with: who says it, what they say, and the figures under it. */
function answer(w: World, f: Fighter, tab: FighterTab, hist: FighterHistory | null | undefined): { who: string; say: string; figs: React.ReactNode } {
  const r = f.amateur ? f.am : f.rec;
  const record = <Fig n={`${r.w}-${r.l}${r.d ? `-${r.d}` : ""}`} k={f.amateur ? "Amateur record" : "Pro record"} />;
  const finished = r.w ? `${Math.round(((r.koW + r.subW) / r.w) * 100)}%` : "–";
  if (tab === "stats") {
    const s = f.stats;
    const o = f.official;
    const m = s.secs / 60;
    const has = s.fights > 0 && m > 0;
    const [land, take, acc, td, tdd] = has
      ? [s.sigL / m, s.sigAbs / m, s.sigA ? (s.sigL / s.sigA) * 100 : 0, (s.tdL / m) * 15, s.tdAbsA ? ((s.tdAbsA - s.tdAbs) / s.tdAbsA) * 100 : null]
      : [o?.slpm ?? 0, o?.sapm ?? 0, o?.acc ?? 0, o?.td ?? 0, o?.tdDef ?? null];
    if (!has && !o) return { who: "By the numbers", say: "No fights in this world to count yet. The numbers start with the first one.", figs: <>{record}<Fig n={finished} k="Wins inside the distance" /></> };
    const more = land - take;
    return {
      who: has ? `In this world, over ${countWord(s.fights).toLowerCase()} ${s.fights === 1 ? "fight" : "fights"}` : "By the official numbers",
      say: `Lands ${land.toFixed(1)} significant strikes a minute and takes ${take.toFixed(1)}${more >= 0.75 ? ": more given than taken" : more <= -0.75 ? ": more taken than given" : ""}.${tdd === null ? "" : ` Stops ${tdd >= 99.5 ? "every takedown" : `${Math.round(tdd)}% of the takedowns`}.`}`,
      figs: <><Fig n={land.toFixed(2)} k="Strikes landed a minute" /><Fig n={`${Math.round(acc)}%`} k="Striking accuracy" /><Fig n={td.toFixed(2)} k="Takedowns in 15 minutes" /><Fig n={finished} k="Wins inside the distance" /></>,
    };
  }
  if (tab === "fights") {
    const all = everyFight(w, f, hist);
    const run = runOf(all);
    const last = all[0];
    const belts = all.filter((x) => x.belt).length;
    const said = !last ? "No fights yet." : last.r === "W" ? `Beat ${last.opp}${last.fin ? "" : " on the judges' cards"}` : last.r === "L" ? `Lost to ${last.opp}${last.fin ? "" : " on the judges' cards"}` : `${last.r === "D" ? "A draw" : "A no contest"} with ${last.opp}`;
    return {
      who: last ? "The last fight" : "The record",
      say: last ? `${said}${last.fin && last.round ? ` in round ${last.round}` : ""}${last.undated ? "" : `, ${fmtDate(last.day)}`}.${run && run.n > 1 ? ` ${countWord(run.n)} ${run.r === "W" ? "wins" : "losses"} in a row.` : ""}` : said,
      figs: <>{record}<Fig n={finished} k="Wins inside the distance" />{run && <Fig n={run.n} k={`${run.r === "W" ? (run.n === 1 ? "Win" : "Wins") : run.n === 1 ? "Loss" : "Losses"} in a row`} tone={run.r === "W" ? "good" : "bad"} />}{belts > 0 && <Fig n={belts} k={`Title ${belts === 1 ? "fight" : "fights"}`} />}</>,
    };
  }
  if (tab === "legacy") {
    const g = goatRank(w, f);
    const n = Math.round(f.legacy ?? 0);
    return {
      who: "What will be remembered",
      say: `${legacyText(f.legacy ?? 0)}.${g ? ` Number ${g} on the all-time list.` : n < 50 ? " Belts, defences and wins over the best are what gets remembered." : ""}`,
      figs: <><Fig n={n} k="Legacy" tone={n >= 90 ? "gold" : undefined} /><LegacyFigs w={w} f={f} hist={hist ?? null}>{record}</LegacyFigs></>,
    };
  }
  if (tab === "techniques") {
    const st = fightStyle(f);
    const rows = PILLARS.map((p) => ({ p, v: pillarRating(f.attrs, p), id: slotOf(st, PILLAR_KIND[p]).id }));
    const top = Math.max(...rows.map((x) => x.v));
    return { who: shortStyle(mainStyle(f)), say: styleLine(f), figs: rows.map(({ p, v, id }) => <Fig key={p} n={v} k={<>{GROUP_NAMES[p]}: {FIGHT_STYLES[id].name}</>} tone={v === top ? "red" : undefined} />) };
  }
  if (tab === "story") {
    const first = [...everyFight(w, f, hist)].reverse().find((x) => !x.undated && !x.amateur);
    const age = ageYears(f.birth, f.status === "retired" && f.retired ? f.retired : w.day);
    const from = f.hometown ? `From ${f.hometown}` : `From ${landOf(f.country)}`;
    return {
      who: f.status === "retired" ? "The whole story" : "The story so far",
      say: `${from}. ${first ? `A professional since ${yearOf(first.day)}${f.status === "retired" && f.retired ? `, retired in ${yearOf(f.retired)}` : ""}.` : f.amateur ? "Still an amateur: the professional debut is to come." : "The professional story starts here."}`,
      figs: <><Fig n={age} k={f.status === "retired" ? "Years old at the end" : "Years old"} />{record}{first && <Fig n={Math.max(1, yearOf(f.retired ?? w.day) - yearOf(first.day))} k="Years a professional" />}<Fig n={compact(followers(f.pop))} k="Followers" /></>,
    };
  }
  return {
    who: f.ctrl ? (w.career.mode === "manager" ? "The head coach" : "Your head coach") : "The scouts",
    say: scoutLine(w, f),
    figs: <>{record}<Fig n={r.koW} k={r.koW === 1 ? "Knockout" : "Knockouts"} /><Fig n={r.subW} k={r.subW === 1 ? "Submission" : "Submissions"} /><Fig n={finished} k="Wins inside the distance" /></>,
  };
}

/** What can be done from here: the comparisons, following, and calling them out. */
function Acts({ w, f, tab }: { w: World; f: Fighter; tab: FighterTab }) {
  const me = w.career.fighters.map((id) => w.fighters[id]).find((x) => x && x.status === "active" && x.id !== f.id);
  const b = f.ctrl && f.booked && w.bouts[f.booked]?.status === "booked" ? w.bouts[f.booked] : undefined;
  const opp = b && w.fighters[b.a === f.id ? b.b : b.a];
  const rival = !f.ctrl && f.status === "active" && w.career.fighters.some((id) => w.fighters[id]?.status === "active");
  return (
    <>
      {me && <Link to={`/compare/${me.id}/${f.id}`} className="btn sm">Compare with {me.surname}</Link>}
      {opp && <Link to={`/compare/${f.id}/${opp.id}`} className="btn sm">Compare with {opp.surname}</Link>}
      {!me && !opp && <Link to={`/compare/${f.id}/-`} className="btn sm">Compare</Link>}
      {rival && <button type="button" className="btn sm" onClick={() => { if (tab !== "overview") go(`/fighter/${f.id}`, { keepScroll: true }); focusPanel([`Call out ${f.surname}`]); }}>Call out</button>}
      <FollowButton w={w} f={f} />
    </>
  );
}

/** A star for the fighter: a followed fighter's fights show on Today, in the News and after a skip (career/follow.ts). */
function FollowButton({ w, f }: { w: World; f: Fighter }) {
  if (!followable(w, f)) return null;
  const on = follows(w, f.id);
  const press = () => {
    if (!toggleFollow(w, f.id)) return toast(`You follow ${FOLLOW_MAX} fighters already: unfollow one first.`, "bad");
    toast(on ? `No longer following ${f.surname}` : `Following ${f.surname}: ${f.sex === "F" ? "her" : "his"} fights show on Today and in the News`, "good");
    changed();
  };
  return (
    <button type="button" className={`btn sm follow-btn${on ? " on" : ""}`} aria-pressed={on} onClick={press} title={on ? "Stop following" : "Follow: fights on Today, in the News and after a skip"}>
      {on ? "★ Following" : "☆ Follow"}
    </button>
  );
}

export function FighterStage({ w, f, tab, tabs }: { w: World; f: Fighter; tab: FighterTab; tabs: React.ReactNode }) {
  const hist = useHistory(f.id, f.real, w.start);
  // Very hard: an unstudied fighter's overall is only an estimate.
  const o = `${fogWidth(w, f) ? "~" : ""}${ovr(f.attrs)}`;
  const rank = rankLabel(w, f);
  const div = DIVISIONS[f.div];
  const champ = isChampion(w, f);
  const twice = isDoubleChamp(w, f);
  // Ranked at another weight too, after a win there; the big number shows it when there's no rank at home.
  const others = otherRanks(w, f);
  const alt = !rank ? others[0] : undefined;
  const p4p = p4pRank(w, f);
  const belt = heldBelt(w, f);
  const medal = bestMedal(f);
  const where = f.status === "retired" ? "Retired" : f.promo ? PROMOTIONS[f.promo].short : "Free agent";
  const legacy = `Legacy ${Math.round(f.legacy ?? 0)}${goatRank(w, f) ? `, #${goatRank(w, f)} all-time` : ""}`;
  const a = answer(w, f, tab, hist);
  const lines = nameLines(f);
  return (
    <Stage
      className="fp"
      eyebrow={
        // The standing first (the belt, the rank, pound for pound), then the division and the promotion.
        <>
          {rank === "C" ? <span className="tag gold">{twice ? "Double champion" : "Champion"}</span> : rank === "IC" ? <span className="tag gold">Interim champion</span> : rank ? <span className="tag red">{rank}</span> : null}
          {rank !== "C" && twice && <span className="tag gold">Former double champion</span>}
          {p4p && <span className="tag" title={`Number ${p4p} on the ${f.promo ? PROMOTIONS[f.promo].short : "UFC"} pound-for-pound list`}>#{p4p} pound for pound</span>}
          {w.promos.ufc?.bmf?.holder === f.id && <span className="tag bmf">BMF</span>}
          {amRankLabel(w, f) && !amChampion(w, f) && <Link to={`/amateur/rankings/${f.promo}`} className="tag">{amRankLabel(w, f)}</Link>}
          {medal && medal.kind !== "other" && <span className={`tag${medal.color === "gold" ? " gold" : ""}`} title={(f.medals ?? []).map(medalTitle).join(", ")}>{medalTitle(medal)}</span>}
          <span>{div.name} · {where}</span>
          {others.map((x) => (
            <span key={x.div} title="After a win at that weight">{rank ? "Also" : "Ranked"} #{x.rank} at {DIVISIONS[x.div].name.toLowerCase()}</span>
          ))}
          {(f.standing ?? []).filter((s) => s.promo === f.promo && s.div !== f.div && w.day - s.day <= 548).map((s) => (
            <span key={`was-${s.div}`} title={`Kept eighteen months after the move, until ${fmtDate(s.day + 548)}: a move back is matched by it`}>
              {s.champ ? "Former champion" : `#${s.rank}`} at {DIVISIONS[s.div].name.toLowerCase()} until {fmtDate(s.day + 548)}
            </span>
          ))}
          {f.moved && !rank && f.moved.promo === f.promo && <span title="Out of the rankings at the new weight until a win there">Unranked until a win at {div.name.toLowerCase()}</span>}
          {f.ctrl && <span className="mine">{w.career.mode === "manager" ? "Your client" : "Your fighter"}</span>}
        </>
      }
      first={<><Flag code={f.country} /> {f.nick ? nickLine(f.fam ? "" : f.first, f.nick, f.nickAt) : lines.first}</>}
      title={<span className="fp-name" style={{ "--n": Math.max(2.4, emOf(lines.last) + 0.03).toFixed(2) } as React.CSSProperties}>{lines.last}</span>}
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
      {...a}
      acts={<Acts w={w} f={f} tab={tab} />}
      tabs={tabs}
    />
  );
}
