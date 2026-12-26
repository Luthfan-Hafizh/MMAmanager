// The ladder: every promotion in the world on its rung, from the IMMAF circuits up to the UFC, with
// yours marked and the stage saying where you stand and what the next rung is. And one promotion's
// page: its next card, its champions, what's coming and what has been, its brackets.

import { fmtDate, MONTHS, ymd } from "../../core/time";
import { listText, money, plural } from "../../core/util";
import { REGIONS } from "../../data/countries";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, TIER_NAME, rankSizeOf, the, type PromoDef, type PromoId, type Tier } from "../../data/promotions";
import { ovr } from "../../model/attributes";
import type { Bout, Fighter, MMAEvent, World } from "../../model/types";
import { upcomingOf } from "../../world/calendar";
import { fullName, promoRoster, rankOf, recordText } from "../../world/core";
import { latestBrackets, rtuSeason } from "../../world/roadtoufc";
import { billing } from "../../world/stories";
import { useWorld } from "../../state/store";
import { Fig } from "../art";
import { Empty, Flag, Ovr, Panel } from "../components";
import { GpBrackets } from "../grandprix";
import { Bracket, BracketName, bracketNote, BracketRow } from "../world/bracket";
import { NeedsBoard, postedNeeds } from "../pitch";
import { Link, useVisit } from "../router";
import { NextUp, Stage } from "../stage";
import { ONE_SERIES, SERIES_ORDER } from "../../data/series";
import { onSeries, seriesAYear } from "../../world/oneseries";
import { wayUp } from "../../career/onepath";

const TIERS: Tier[] = ["major", "league", "tryout", "regional", "local", "amateur"];

/** What each rung is, and how it's left upwards. */
const WHAT: Record<Tier, string> = {
  major: "The top. It signs champions with a run of defences and the winners of its two tryouts.",
  league: "World stages outside the UFC, with rankings, belts and the money to match.",
  tryout: "One night, or one bracket, for a UFC contract. By invitation only.",
  regional: "One for each part of the world, with rankings and a belt. The scouts look here.",
  local: "The first professional fights, close to home.",
  amateur: "IMMAF's circuits, ranked to ten: national places, championships and medals, and no purses.",
};

const regionName = (d: PromoDef) => (d.region === "global" ? "Worldwide" : REGIONS[d.region].name);
const purses = (d: PromoDef) => (!d.showLow ? "" : d.showLow === d.showHigh ? money(d.showLow) : `${money(d.showLow)} to ${money(d.showHigh)}`);
const cardOf = (w: World, e: MMAEvent): Bout[] => e.bouts.map((id) => w.bouts[id]).filter((b): b is Bout => !!b && b.status !== "cancelled");
const shortEvent = (e: MMAEvent) => e.name.replace(/:\s*[^:]+ vs\.? [^:]+$/i, "");

/** What's above a rung, for the stage. */
function nextRung(w: World, f: Fighter): string {
  if (!f.promo) return "No promotion at the moment: any rung that wants you is open.";
  const d = PROMOTIONS[f.promo];
  if (d.tier === "amateur") return "The next rung is a local show, and a professional debut.";
  if (d.tier === "local") {
    const up = PROMO_IDS.map((p) => PROMOTIONS[p]).find((p) => p.tier === "regional" && p.region === d.region);
    return `The next rung is ${up ? up.name : "a regional promotion"}, with rankings and a belt.`;
  }
  if (d.tier === "regional") return `Three doors lead up from here: the Contender Series, ${the("pfl")}, and a direct UFC signing for a champion with a run of defences.`;
  if (d.tier === "league") return "Only the UFC is a rung above.";
  const r = rankOf(w, f);
  return `No rung above this one. What's left to climb is the ${DIVISIONS[f.div].name.toLowerCase()} division${r === 0 ? ", and that belt is yours" : r ? `, from #${r}` : ""}.`;
}

export function Promotions() {
  const w = useWorld();
  const own = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && f.status === "active");
  const manager = w.career.mode === "manager";
  const me = own.length === 1 && !manager ? own[0] : undefined;
  const on = new Map<string, Fighter[]>();
  for (const f of own) if (f.promo) (on.get(f.promo) ?? on.set(f.promo, []).get(f.promo)!).push(f);
  const spread = TIERS.map((t) => ({ t, n: own.filter((f) => f.promo && PROMOTIONS[f.promo].tier === t).length })).filter((x) => x.n);
  const want = postedNeeds(w).find((x) => x.fits.length);
  return (
    <>
      <Stage
        className="pm-stage"
        eyebrow={<><span className="tag">The ladder</span>{me && <span>{me.promo ? TIER_NAME[PROMOTIONS[me.promo].tier] : "Free agent"}</span>}</>}
        first={me ? fullName(me) : manager ? "Your clients" : undefined}
        title={me ? (me.promo ? `In ${the(me.promo)}` : "A free agent") : manager && own.length ? `${plural(own.length, "fighter")} on it` : "Every promotion"}
        say={me ? nextRung(w, me) : spread.length ? `${listText(spread.map((x) => `${x.n} ${x.t === "major" ? "in the UFC" : x.t === "league" ? "in a world league" : x.t === "tryout" ? "in a tryout" : x.t === "regional" ? "at a regional promotion" : x.t === "local" ? "on a local show" : "still an amateur"}`))}.` : "From the amateur circuits to the UFC, every fighter climbs the same six rungs."}
        right={want && (
          <NextUp k={`Somebody is looking, until ${fmtDate(want.n.until, { year: false })}`} title={want.n.why} acts={<a href="#promotions-need" className="btn primary" onClick={(e) => { e.preventDefault(); document.querySelector(".pm-needs")?.scrollIntoView({ block: "start" }); }}>Pitch {manager ? listText(want.fits.slice(0, 2).map((f) => f.surname)) : "for it"}</a>}>
            <p>{manager ? `${listText(want.fits.slice(0, 3).map((f) => f.surname))} would fit.` : "It fits you."}</p>
          </NextUp>
        )}
      />
      <div className="wrap page-body">
        <ol className="pm-rungs">
          {TIERS.map((t) => {
            const here = own.some((f) => f.promo && PROMOTIONS[f.promo].tier === t);
            const list = PROMO_IDS.filter((p) => PROMOTIONS[p].tier === t);
            return (
              <li key={t} className={here ? "here" : undefined}>
                <header>
                  <h2>{TIER_NAME[t]}</h2>
                  {here && <span className="mini-tag red">{manager ? "Clients here" : "You're here"}</span>}
                  <p>{WHAT[t]}</p>
                </header>
                <div className={`pm-tiles n${Math.min(4, list.length)}`}>
                  {list.map((p) => <PromoTile key={p} w={w} d={PROMOTIONS[p]} mine={on.get(p)} manager={manager} />)}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="pm-needs"><NeedsBoard w={w} limit={6} /></div>
      </div>
    </>
  );
}

function PromoTile({ w, d, mine, manager }: { w: World; d: PromoDef; mine?: Fighter[]; manager: boolean }) {
  const next = upcomingOf(w, d.id, 1)[0];
  return (
    <Link to={`/promotions/${d.id}`} className={`pm-t${mine ? " mine" : ""}`} style={{ "--c": d.color } as React.CSSProperties}>
      <h3>{d.name}</h3>
      <p className="pm-n">{d.eventsPerYear ? <>{d.tier === "tryout" ? "By invitation" : `${promoRoster(w, d.id).length.toLocaleString("en-US")} fighters`}, {cardsAYear(d.id)} events a year</> : "Each country's best amateur at every weight"}</p>
      <p>{purses(d) ? `${purses(d)} to show` : d.eventsPerYear ? regionName(d) : "Once a year, over a few days"}{purses(d) && d.region !== "global" ? <span>{regionName(d)}</span> : null}</p>
      <p className="pm-next">{next ? <>{shortEvent(next)}, {fmtDate(next.day, { year: false })}</> : d.tier === "tryout" ? "Back next summer" : "Nothing on the calendar"}</p>
      {mine && <em>{manager ? listText(mine.slice(0, 3).map((f) => f.surname)) + (mine.length > 3 ? ` and ${mine.length - 3} more` : "") : "Your promotion"}</em>}
    </Link>
  );
}

/* ---------- one promotion ---------- */

export function PromotionPage({ id }: { id: string }) {
  const w = useWorld();
  const p = PROMOTIONS[id as PromoId];
  if (!p) return <div className="wrap page-body"><Empty title="Promotion not found" /></div>;
  const ps = w.promos[p.id];
  const coming = upcomingOf(w, p.id, 8);
  const next = coming.find((e) => cardOf(w, e).length) ?? coming[0];
  const main = next && cardOf(w, next)[0];
  const past = Object.values(w.events).filter((e) => e.promo === p.id && e.status === "done").sort((a, b) => b.day - a.day).slice(0, 7);
  // The two lists side by side, about as long as each other: a young world has few results yet.
  const events = coming.slice(0, Math.max(4, past.length));
  const roster = promoRoster(w, p.id);
  const small = p.divisions.length ? Math.min(...p.divisions.map((d) => rankSizeOf(p.id, d))) : 0;
  return (
    <>
      <Stage
        className="pm-stage"
        eyebrow={<><span className="tag">{TIER_NAME[p.tier]}</span><span>{regionName(p)}</span></>}
        first={p.name.startsWith(p.short) ? undefined : p.short}
        title={p.name}
        say={WHAT[p.tier]}
        figs={
          <>
            {p.tier !== "tryout" && <Fig n={roster.length} k="Fighters" />}
            <Fig n={cardsAYear(p.id)} k="Events a year" />
            {p.showLow > 0 && <Fig n={money(p.showHigh)} k={p.showLow === p.showHigh ? "To show, and to win" : `Top show money, from ${money(p.showLow)}`} />}
            <Fig n={p.roundSec === 180 ? "3 × 3" : "3 × 5"} k={p.roundSec !== 180 && p.tier !== "tryout" ? "Rounds, titles 5\u00a0×\u00a05" : "Rounds"} />
            {p.rankSize > 0 && <Fig n={`Top ${p.rankSize}`} k={small < p.rankSize ? `Ranked, ${small} at some weights` : "Ranked at every weight"} />}
          </>
        }
        right={next && (
          <NextUp k={`Next card, ${fmtDate(next.day, { dow: true })}`} title={main ? billing(w, main, "vs") : shortEvent(next)} acts={<Link to={`/event/${next.id}`} className="btn primary">See the card</Link>}>
            <p>{main ? `${shortEvent(next)}, ` : ""}{next.venue}, {next.city}</p>
          </NextUp>
        )}
        acts={
          <>
            {p.rankSize > 0 && <Link to={`/rankings/${p.id}`} className="btn sm">Rankings</Link>}
            {p.rankSize > 0 && <Link to={`/titles/${p.id}`} className="btn sm">Title history</Link>}
            {p.rankSize > 0 && <Link to={`/legacy/records/${p.id}`} className="btn sm">Records</Link>}
            <Link to={`/events/${p.id}`} className="btn sm">Every event</Link>
          </>
        }
      />
      <div className="wrap page-body stack">
        {p.id === "rtu" ? <RtuBrackets w={w} /> : p.tier !== "tryout" && (
          <Panel title="Champions" hint={`${p.divisions.filter((d) => ps.champs[d]).length} of ${p.divisions.length} belts held`}>
            <ul className="pm-champs">
              {p.divisions.map((d) => {
                const f = ps.champs[d] ? w.fighters[ps.champs[d]!] : null;
                const ic = ps.interim[d] ? w.fighters[ps.interim[d]!] : null;
                const reign = f ? [...ps.reigns].reverse().find((r) => r.fighter === f.id && r.div === d && r.lost === undefined) : undefined;
                return (
                  <li key={d}>
                    <p className="rn-k">{p.rankSize > 0 ? <Link to={`/rankings/${p.id}/${d}`}>{DIVISIONS[d].name}</Link> : DIVISIONS[d].name}<span>{plural(roster.filter((x) => x.div === d).length, "fighter")}</span></p>
                    <h3 className={f ? undefined : "vacant"}>{f ? <Link to={`/fighter/${f.id}`}>{fullName(f)}</Link> : "Vacant"}</h3>
                    <p className="rn-c">{f ? <><Flag code={f.country} /> {recordText(f)}{reign ? `, since ${fmtDate(reign.won)}${reign.defenses ? `, ${plural(reign.defenses, "defence")}` : ""}` : ""}<Ovr v={ovr(f.attrs)} sm /></> : "The belt is waiting for its next fight"}</p>
                    {ic && <p className="rn-int"><b>Interim</b> <Link to={`/fighter/${ic.id}`}>{fullName(ic)}</Link></p>}
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
        {p.id === "one" && <FiveSeries w={w} />}
        <GpBrackets w={w} promo={p.id} />
        <div className="pm-two">
          <Panel title="Coming up" flush>
            {events.length ? <ol className="pm-evs">{events.map((e) => <EventLine key={e.id} w={w} e={e} />)}</ol> : <Empty title="Nothing on the calendar">{p.tier === "tryout" ? "The next season is in the summer." : "The next cards are named a few weeks ahead."}</Empty>}
          </Panel>
          <Panel title="Latest results" flush>
            {past.length ? <ol className="pm-evs">{past.map((e) => <EventLine key={e.id} w={w} e={e} />)}</ol> : <Empty title="No cards in this world yet" />}
          </Panel>
        </div>
      </div>
    </>
  );
}

/** ONE's five series from the top down: what each is for, how often, the next one, and which of them is the player's. */
function FiveSeries({ w }: { w: World }) {
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f) => f?.promo === "one" && f.status === "active");
  return (
    <Panel title="Five series" hint="From the numbered nights down to every Friday. A newcomer starts at the bottom, and wins the way up">
      <ol className="pm-series">
        {SERIES_ORDER.map((id) => {
          const s = ONE_SERIES[id];
          const next = upcomingOf(w, "one").find((e) => e.series === id);
          const here = mine.filter((f) => (id === "friday") === !!f.contract?.friday && onSeries(w, f, { series: id }));
          return (
            <li key={id} className={here.length ? "mine" : undefined}>
              <div><b>{s.tier}</b><h3>{id === "numbered" ? (next?.name ?? s.name) : s.name}</h3></div>
              <p>{s.what}{here.length > 0 && <em> {w.career.mode === "manager" ? `${listText(here.slice(0, 3).map((f) => f.surname))} ${here.length === 1 ? "is" : "are"} on these.` : "These are your cards."}</em>}{here.length === 1 && wayUp(w, here[0]) ? ` ${wayUp(w, here[0])}` : ""}</p>
              <p className="pm-sr">{s.often}<span>{next ? <Link to={`/event/${next.id}`}>{next.name}, {fmtDate(next.day, { year: false })}</Link> : "None on the calendar"}</span></p>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/** The cards a promotion runs in a year: ONE's are its five series together. */
const cardsAYear = (id: PromoId): number => (id === "one" ? SERIES_ORDER.reduce((n, s) => n + seriesAYear(s), 0) : PROMOTIONS[id].eventsPerYear);

function EventLine({ w, e }: { w: World; e: MMAEvent }) {
  const t = ymd(e.day);
  const b = cardOf(w, e)[0];
  const r = b?.res;
  const s = (id: string) => w.fighters[id]?.surname ?? "?";
  return (
    <li>
      <Link to={`/event/${e.id}`}>
        <span className="ex-d"><b>{t.d}</b>{MONTHS[t.m]}</span>
        <span><small>{shortEvent(e)}, {e.city}</small><strong>{!b ? "Card to be announced" : r?.winner ? <>{s(r.winner === "a" ? b.a : b.b)} <i>beat {s(r.winner === "a" ? b.b : b.a)}</i></> : billing(w, b, "vs")}</strong></span>
      </Link>
    </li>
  );
}

const RTU_ROUNDS = ["Opening round", "Semifinals", "Final"];

/** Road to UFC's brackets this season, one weight at a time. */
function RtuBrackets({ w }: { w: World }) {
  const list = latestBrackets(w);
  const own = list.find((t) => t.slots[0]?.some((id) => id && w.fighters[id]?.ctrl));
  const [pick, setPick] = useVisit("rtu.div", "");
  if (!list.length) {
    return (
      <Panel title="The brackets">
        <Empty title="No brackets yet">The field is named about three months before the opening round in May: four brackets of eight from Asia and Oceania.</Empty>
      </Panel>
    );
  }
  const t = list.find((x) => x.id === pick) ?? own ?? list[0];
  return (
    <Panel title={`Season ${rtuSeason(list[0].year)}`} hint={list.every((x) => x.done) ? "The winners have UFC contracts" : "Three wins to a UFC contract"}>
      <BracketRow label="The brackets" value={t.id} onPick={setPick} items={list.map((x) => ({ key: x.id, name: DIVISIONS[x.div].name, note: bracketNote(w, x.slots, x.evs, RTU_ROUNDS, x.winner) }))} />
      <Bracket
        w={w}
        data={{
          slots: t.slots,
          rounds: RTU_ROUNDS.map((name, r) => ({ name, day: t.evs[r] ? w.events[t.evs[r]!]?.day : undefined })),
          boutOf: (r, p) => (t.evs[r] ? w.events[t.evs[r]!]?.bouts.map((id) => w.bouts[id]).find((x) => x?.rtu?.id === t.id && x.rtu.round === r && x.rtu.slot === p) : undefined),
        }}
        endName="UFC contract"
        end={<BracketName w={w} id={t.winner} cls="won" />}
      />
    </Panel>
  );
}
