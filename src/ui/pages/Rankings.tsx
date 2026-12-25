// The rankings. The stage answers "where do I stand": your place with who is above and below you, or
// the best of a promotion you're not in, or a division's champion on that division's page. Under it
// every division with its champion's name large, or one division with what each ranked fighter does next.

import { durationText, fmtDate } from "../../core/time";
import { countWord, plural } from "../../core/util";
import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, rankSizeOf, type PromoId, the } from "../../data/promotions";
import { methodText, roundShort } from "../../engine/sim";
import type { Bout, Fighter, World } from "../../model/types";
import { arcOf, movers, type Mover } from "../../world/arc";
import { beltNote, isTitleKind, stakeLabel } from "../../world/belts";
import { fightsInPromo, fullName, lastBout, nameLines, rankNumber, rankOf, recordText, resultFor, signedFight } from "../../world/core";
import { gameTag } from "../../world/fightstyle";
import { rankMove } from "../../world/rankings";
import { useWorld } from "../../state/store";
import { Fig } from "../art";
import { Empty, Flag, Panel } from "../components";
import { Icons } from "../icons";
import { go, Link } from "../router";
import { NextUp, Stage } from "../stage";
import { DivRow, PromoTabs, divPicks } from "../world/divs";

const RANKED = PROMO_IDS.filter((p) => PROMOTIONS[p].rankSize > 0);

const p4pList = (w: World, promo: PromoId): Fighter[] => (promo === "ufc" ? w.p4p : w.promos[promo]?.p4p ?? []).slice(0, 15).map((id) => w.fighters[id]).filter(Boolean);

export function Rankings({ promo, div }: { promo?: string; div?: string }) {
  const w = useWorld();
  const own = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f);
  const pid = (promo && RANKED.includes(promo as PromoId) ? promo : "ufc") as PromoId;
  const p = PROMOTIONS[pid];
  const best = p4pList(w, pid);
  const view = div && p.divisions.includes(div as DivisionId) ? (div as DivisionId) : div === "p4p" && best.length ? "p4p" : "all";
  const only = view === "all" || view === "p4p" ? null : view;
  const me = own.filter((f) => f.promo === pid && (!only || f.div === only)).sort((a, b) => (rankOf(w, a) ?? 99) - (rankOf(w, b) ?? 99))[0];
  const tabs = <PromoTabs list={RANKED} value={pid} to={(x) => `/rankings/${x}`} />;
  return (
    <>
      {only ? <DivisionStage w={w} promo={pid} d={only} me={me} tabs={tabs} />
        : view === "all" && me ? <MyPlace w={w} f={me} promo={pid} tabs={tabs} />
        : <BestStage w={w} promo={pid} best={best} tabs={tabs} />}
      <div className="wrap page-body rn">
        <DivRow value={view} onPick={(id) => go(`/rankings/${pid}${id === "all" ? "" : `/${id}`}`)} picks={[{ id: "all", label: "All" }, ...(best.length ? [{ id: "p4p", label: "Pound for pound" }] : []), ...divPicks(p.divisions)]} />
        {view === "p4p" ? <PoundForPound w={w} promo={pid} list={best} />
          : only ? (
            <div className="rn-solo">
              <Contenders w={w} promo={pid} d={only} />
              <TitlePicture w={w} promo={pid} d={only} />
            </div>
          ) : (
            <div className="rn-grid">
              {p.divisions.map((d) => <DivisionColumn key={d} w={w} promo={pid} d={d} />)}
              {best.length > 0 && <BestColumn w={w} promo={pid} best={best} />}
            </div>
          )}
        <p className="rn-how">How the places are worked out: who you beat counts most, a finish adds a little, activity helps, and after eighteen months out the score decays. A winner always moves above the fighter beaten.</p>
      </div>
    </>
  );
}

/* ---------- the stages ---------- */

const placeWord = (w: World, f: Fighter): string => {
  const r = rankOf(w, f);
  return r === null ? "Unranked" : r === 0 ? (w.promos[f.promo!]?.interim[f.div] === f.id ? "Interim champion" : "Champion") : `#${r}`;
};

/** Your own place: the number, what's between you and the belt, and the names around you. */
function MyPlace({ w, f, promo, tabs }: { w: World; f: Fighter; promo: PromoId; tabs: React.ReactNode }) {
  const r = rankOf(w, f);
  const d = DIVISIONS[f.div].name.toLowerCase();
  const ps = w.promos[promo];
  const champ = ps.champs[f.div] ? w.fighters[ps.champs[f.div]!] : undefined;
  const list = ps.ranks[f.div] ?? [];
  const at = list.indexOf(f.id);
  const above = at > 0 ? w.fighters[list[at - 1]] : undefined;
  const you = w.career.mode === "manager" ? f.surname : "you";
  const places = arcOf(f).map((x) => x.rank).filter((x): x is number => x !== null);
  const peak = Math.min(...places, r ?? 99);
  const say = r === 0
    ? list[0] && w.fighters[list[0]] ? `${fullName(w.fighters[list[0] === f.id ? list[1] ?? list[0] : list[0]])} leads the line behind the belt.` : "Nobody is lined up for the belt yet."
    : r === null
      ? list.length ? `${fullName(w.fighters[list[list.length - 1]])} holds the last place on the list. A win over somebody on it is the way in.` : "The list is still to be filled: every win counts."
      : r === 1
        ? champ ? `Only ${fullName(champ)} is above ${you}.` : `The belt is vacant, and nobody is closer to it.`
        : `${countWord(r - 1)} ${r === 2 ? "contender stands" : "contenders stand"} between ${you} and ${champ ? fullName(champ) : "a vacant belt"}${above ? `, the nearest of them ${fullName(above)}` : ""}.`;
  return (
    <Stage
      className="rn-stage"
      tabs={tabs}
      eyebrow={<><span className="tag red">{w.career.mode === "manager" ? "Your client" : "Your place"}</span><span>{PROMOTIONS[promo].name}</span></>}
      first={fullName(f)}
      title={r === null ? `Unranked at ${d}` : r === 0 ? `${placeWord(w, f)} at ${d}` : `#${r} at ${d}`}
      say={say}
      figs={
        <>
          {peak < 99 && <Fig n={peak === 0 ? "Belt" : `#${peak}`} k="The best place so far" tone={peak === 0 ? "gold" : undefined} />}
          <Fig n={recordText(f)} k="Record" />
          {f.streak !== 0 && <Fig n={Math.abs(f.streak)} k={f.streak > 0 ? (f.streak === 1 ? "Win in a row" : "Wins in a row") : f.streak === -1 ? "Loss in a row" : "Losses in a row"} tone={f.streak >= 3 ? "good" : undefined} />}
        </>
      }
      right={<Ladder w={w} promo={promo} d={f.div} me={f} />}
    />
  );
}

/** Five places of a list with yours in the middle of them. */
function Ladder({ w, promo, d, me }: { w: World; promo: PromoId; d: DivisionId; me?: Fighter }) {
  const ps = w.promos[promo];
  const list = (ps.ranks[d] ?? []).filter((id) => w.fighters[id]);
  const rows: { id: string; n: string }[] = [];
  if (ps.champs[d] && w.fighters[ps.champs[d]!]) rows.push({ id: ps.champs[d]!, n: "C" });
  list.forEach((id, i) => rows.push({ id, n: ps.interim[d] === id ? "IC" : String(rankNumber(list, ps.interim[d] ?? null, i)) }));
  let at = me ? rows.findIndex((r) => r.id === me.id) : 0;
  const out = me && at < 0;
  if (at < 0) at = rows.length;
  const from = Math.max(0, Math.min(at - 2, rows.length - (out ? 4 : 5)));
  const shown = rows.slice(from, from + (out ? 4 : 5));
  if (!shown.length) return null;
  return (
    <ol className="rn-ladder" aria-label={`The places around ${me ? me.surname : "the belt"}`}>
      {shown.map((r) => {
        const f = w.fighters[r.id];
        return <li key={r.id} className={r.id === me?.id ? "me" : undefined}><Link to={`/fighter/${r.id}`}><b>{r.n}</b><span>{fullName(f)}</span><Move w={w} promo={promo} d={d} id={r.id} /></Link></li>;
      })}
      {out && me && <li className="me"><Link to={`/fighter/${me.id}`}><b>–</b><span>{fullName(me)}</span></Link></li>}
    </ol>
  );
}

/** A promotion you're not in, or its pound-for-pound list: the best one it has. */
function BestStage({ w, promo, best, tabs }: { w: World; promo: PromoId; best: Fighter[]; tabs: React.ReactNode }) {
  const f = best[0];
  const p = PROMOTIONS[promo];
  const belts = p.divisions.map((d) => ({ d, b: nextBeltFight(w, promo, d) })).filter((x): x is { d: DivisionId; b: Bout } => !!x.b).sort((a, b) => a.b.day - b.b.day);
  const next = belts[0];
  const champs = p.divisions.filter((d) => w.promos[promo].champs[d]).length;
  const b = f && signedFight(w, f);
  return (
    <Stage
      className="rn-stage"
      tabs={tabs}
      eyebrow={<><span className="tag">{f ? "Pound for pound" : "Rankings"}</span><span>{p.name}</span></>}
      first={f ? nameLines(f).first ?? " " : undefined}
      title={f ? <Link to={`/fighter/${f.id}`}>{nameLines(f).last}</Link> : `${p.short} rankings`}
      say={f
        ? `The best in ${the(promo)} whatever the weight: ${placeWord(w, f).toLowerCase()} at ${DIVISIONS[f.div].name.toLowerCase()}, ${recordText(f)}${f.streak >= 3 ? `, ${f.streak} wins in a row` : ""}.${b ? ` Next up ${w.fighters[b.a === f.id ? b.b : b.a]?.surname}, ${fmtDate(b.day)}.` : ""}`
        : `${plural(champs, "champion")} in ${plural(p.divisions.length, "weight class", "weight classes")}.`}
      right={next && w.fighters[next.b.a] && w.fighters[next.b.b] ? (
        <NextUp k={`The next belt on the line, ${fmtDate(next.b.day, { dow: true })}`} title={`${w.fighters[next.b.a].surname} vs ${w.fighters[next.b.b].surname}`} acts={<Link to={`/event/${next.b.ev}`} className="btn primary">See the card</Link>}>
          <p>{stakeLabel(next.b, true)} at {w.events[next.b.ev]?.name}.{belts.length > 1 ? ` ${countWord(belts.length - 1)} more ${belts.length === 2 ? "is" : "are"} booked after it.` : ""}</p>
        </NextUp>
      ) : undefined}
    />
  );
}

/** One division: who holds the belt, for how long, and who comes for it. */
function DivisionStage({ w, promo, d, me, tabs }: { w: World; promo: PromoId; d: DivisionId; me?: Fighter; tabs: React.ReactNode }) {
  const ps = w.promos[promo];
  const champ = ps.champs[d] ? w.fighters[ps.champs[d]!] : undefined;
  const reign = champ ? [...ps.reigns].reverse().find((r) => r.fighter === champ.id && r.div === d && r.lost === undefined) : undefined;
  const next = nextBeltFight(w, promo, d);
  const nextLine = next && w.fighters[next.a] && w.fighters[next.b] ? `${w.fighters[next.a].surname} vs ${w.fighters[next.b].surname}` : null;
  const named = ps.contender[d] ? w.fighters[ps.contender[d]!] : undefined;
  return (
    <Stage
      className="rn-stage"
      tabs={tabs}
      eyebrow={<><span className={`tag${champ ? " gold" : ""}`}>{champ ? "Champion" : "Vacant belt"}</span><span>{PROMOTIONS[promo].short} {DIVISIONS[d].name}</span></>}
      first={champ ? nameLines(champ).first ?? " " : DIVISIONS[d].name}
      title={champ ? <Link to={`/fighter/${champ.id}`}>{nameLines(champ).last}</Link> : "No champion"}
      say={nextLine && next
        ? `${next.kind === "title" ? "The next defence" : stakeLabel(next, true)}: ${nextLine}, ${fmtDate(next.day)}, ${w.events[next.ev]?.name.replace(/:.*$/, "")}.`
        : champ ? `No title fight is booked${named ? `. ${fullName(named)} is next in line` : ""}.` : "The top two available will fight for it."}
      figs={
        champ && (
          <>
            {reign && <Fig n={durationText(w.day - reign.won) || "Today"} k={`With the belt, since ${fmtDate(reign.won)}`} />}
            {reign && <Fig n={reign.defenses} k={reign.defenses === 1 ? "Defence" : "Defences"} tone={reign.defenses ? "gold" : undefined} />}
            <Fig n={recordText(champ)} k="Record" />
          </>
        )
      }
      right={<Ladder w={w} promo={promo} d={d} me={me} />}
    />
  );
}

/* ---------- every division ---------- */

/** The next fight for this division's belt, if one is booked. */
function nextBeltFight(w: World, promo: PromoId, d: DivisionId): Bout | null {
  for (const id of w.upcoming) {
    const ev = w.events[id];
    if (!ev || ev.promo !== promo || ev.status === "done") continue;
    for (const bid of ev.bouts) {
      const b = w.bouts[bid];
      if (b && b.div === d && b.status === "booked" && !b.pending && (b.kind === "title" || b.kind === "vacant" || b.kind === "interim")) return b;
    }
  }
  return null;
}

/** Up or down since the list was last made. */
function Move({ w, promo, d, id }: { w: World; promo: PromoId; d: DivisionId; id: string }) {
  const m = rankMove(w, promo, d, id);
  if (m === "new") return <em className="rn-mv new">New</em>;
  if (!m) return null;
  return <em className={`rn-mv ${m > 0 ? "is-up" : "is-down"}`} aria-label={`${m > 0 ? "Up" : "Down"} ${Math.abs(m)}`}>{Math.abs(m)}</em>;
}

/** What needs saying beside a name: ranked from another weight, or signed and yet to fight here. */
function Notes({ w, promo, d, f }: { w: World; promo: PromoId; d: DivisionId; f: Fighter }) {
  if (f.div !== d) return <i title={`Fights at ${DIVISIONS[f.div].name.toLowerCase()}; ranked here too after a win at ${DIVISIONS[d].name.toLowerCase()}`}>{DIVISIONS[f.div].short}</i>;
  if (f.joined > w.start && fightsInPromo(w, f, promo) === 0) return <i title={`Signed, yet to fight in ${the(promo)}: ranked on record and rating in an open place, below everyone who has fought here`}>Debut</i>;
  return null;
}

function BmfCard({ w }: { w: World }) {
  const bmf = w.promos.ufc.bmf;
  if (!bmf) return null;
  return (
    <Link to="/titles/ufc/bmf" className="rn-bmf"><b>BMF</b><span>{bmf.holder && w.fighters[bmf.holder] ? fullName(w.fighters[bmf.holder]) : "Vacant"}</span></Link>
  );
}

function InterimLine({ w, promo, d }: { w: World; promo: PromoId; d: DivisionId }) {
  const ps = w.promos[promo];
  const f = ps.interim[d] ? w.fighters[ps.interim[d]!] : undefined;
  const champ = ps.champs[d] ? w.fighters[ps.champs[d]!] : undefined;
  if (!f) return null;
  return <p className="rn-int"><b>Interim</b> <Link to={`/fighter/${f.id}`}>{fullName(f)}</Link>{champ?.injury && champ.injury.until > w.day ? <span>the champion is out to {fmtDate(champ.injury.until)}</span> : null}</p>;
}

function DivisionColumn({ w, promo, d }: { w: World; promo: PromoId; d: DivisionId }) {
  const ps = w.promos[promo];
  const champ = ps.champs[d] ? w.fighters[ps.champs[d]!] : undefined;
  const ids = ps.ranks[d] ?? [];
  const reign = champ ? [...ps.reigns].reverse().find((r) => r.fighter === champ.id && r.div === d && r.lost === undefined) : undefined;
  const size = rankSizeOf(promo, d);
  const next = nextBeltFight(w, promo, d);
  return (
    <article className="rn-col">
      <p className="rn-k"><Link to={`/rankings/${promo}/${d}`}>{DIVISIONS[d].name}</Link>{size < PROMOTIONS[promo].rankSize && <span title={`A smaller division: ranked to ${size}`}>Top {size}</span>}<Link to={`/titles/${promo}/${d}`} className="rn-hist">Title history</Link></p>
      <h2 className={champ ? undefined : "vacant"}>{champ ? <Link to={`/fighter/${champ.id}`}>{fullName(champ)}</Link> : "Vacant"}</h2>
      <p className="rn-c">
        {champ ? <><Flag code={champ.country} /> {recordText(champ)}{reign ? `, since ${fmtDate(reign.won)}${reign.defenses ? `, ${plural(reign.defenses, "defence")}` : ""}` : ""}</> : next ? "Booked for the belt" : "The top two available will fight for it"}
      </p>
      {next && w.fighters[next.a] && w.fighters[next.b] && (
        <Link to={`/event/${next.ev}`} className="rn-next" title={w.events[next.ev]?.name}><b>{next.kind === "title" ? "Next" : stakeLabel(next)}</b> {w.fighters[next.a].surname} vs {w.fighters[next.b].surname}, {fmtDate(next.day, { year: false })}</Link>
      )}
      <InterimLine w={w} promo={promo} d={d} />
      {promo === "ufc" && d === "LW" && <BmfCard w={w} />}
      {ids.length === 0 ? <Empty title="No rankings yet" /> : (
        <ol className="rn-list">
          {ids.map((id, i) => {
            const f = w.fighters[id];
            if (!f) return null;
            return (
              <li key={id} className={f.ctrl ? "me" : undefined}>
                <Link to={`/fighter/${id}`}><b>{ps.interim[d] === id ? "IC" : rankNumber(ids, ps.interim[d] ?? null, i)}</b><span>{fullName(f)}</span><Notes w={w} promo={promo} d={d} f={f} /><Move w={w} promo={promo} d={d} id={id} /></Link>
              </li>
            );
          })}
        </ol>
      )}
      <Link to={`/rankings/${promo}/${d}`} className="rn-all">The whole list</Link>
    </article>
  );
}

/** Pound for pound, as a column of its own beside the divisions. */
function BestColumn({ w, promo, best }: { w: World; promo: PromoId; best: Fighter[] }) {
  const f = best[0];
  return (
    <article className="rn-col">
      <p className="rn-k"><Link to={`/rankings/${promo}/p4p`}>Pound for pound</Link></p>
      <h2><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link></h2>
      <p className="rn-c"><Flag code={f.country} /> {recordText(f)}, {placeWord(w, f).toLowerCase()} at {DIVISIONS[f.div].name.toLowerCase()}</p>
      <ol className="rn-list">
        {best.slice(1).map((x, i) => <li key={x.id} className={x.ctrl ? "me" : undefined}><Link to={`/fighter/${x.id}`}><b>{i + 2}</b><span>{fullName(x)}</span><i>{DIVISIONS[x.div].short}</i></Link></li>)}
      </ol>
      <Link to={`/rankings/${promo}/p4p`} className="rn-all">The whole list</Link>
    </article>
  );
}

/* ---------- one division ---------- */

/** What a ranked fighter does next: the fight signed, what keeps them out, or how the last one went. */
function doing(w: World, f: Fighter): { text: string; to?: string; out?: boolean } {
  const b = signedFight(w, f);
  if (b) return { text: `Fights ${w.fighters[b.a === f.id ? b.b : b.a]?.surname ?? "?"}, ${fmtDate(b.day, { year: false })}`, to: `/event/${b.ev}` };
  if (f.injury && f.injury.until > w.day) return { text: `Hurt, back around ${fmtDate(f.injury.until, { year: false })}`, out: true };
  if (f.susp && f.susp > w.day) return { text: `Out until ${fmtDate(f.susp, { year: false })}`, out: true };
  const last = lastBout(w, f);
  if (!last?.res) return { text: "Nothing booked" };
  const r = resultFor(last, f.id);
  const opp = w.fighters[last.a === f.id ? last.b : last.a]?.surname ?? "?";
  return { text: `${r === "W" ? "Beat" : r === "L" ? "Lost to" : "Drew with"} ${opp}, ${fmtDate(last.day)}`, to: `/event/${last.ev}` };
}

function Contenders({ w, promo, d }: { w: World; promo: PromoId; d: DivisionId }) {
  const ps = w.promos[promo];
  const ids = ps.ranks[d] ?? [];
  const size = rankSizeOf(promo, d);
  return (
    <section className="rn-cont" aria-label="The contenders">
      <h2>The contenders{size < PROMOTIONS[promo].rankSize && <span>A smaller division, ranked to {size}</span>}</h2>
      <InterimLine w={w} promo={promo} d={d} />
      {promo === "ufc" && d === "LW" && <BmfCard w={w} />}
      {ids.length === 0 ? <Empty title="No rankings yet" /> : (
        <ol className="rn-list rn-long">
          {ids.map((id, i) => {
            const f = w.fighters[id];
            if (!f) return null;
            const now = doing(w, f);
            return (
              <li key={id} className={f.ctrl ? "me" : undefined}>
                <Link to={`/fighter/${id}`}><b>{ps.interim[d] === id ? "IC" : rankNumber(ids, ps.interim[d] ?? null, i)}</b><Flag code={f.country} /><span>{fullName(f)}<small>{gameTag(f).tag}</small></span><Notes w={w} promo={promo} d={d} f={f} /><Move w={w} promo={promo} d={d} id={id} /></Link>
                <span className={`rn-do${now.out ? " out" : ""}`}>{now.to ? <Link to={now.to}>{now.text}</Link> : now.text}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** The belt fights a division has had lately: found through the people who held its belts, not a sweep of every bout. */
function recentTitleFights(w: World, promo: PromoId, d: DivisionId, n: number): Bout[] {
  const ps = w.promos[promo];
  const who = new Set<string>();
  for (let k = ps.reigns.length - 1, seen = 0; k >= 0 && seen < 8; k--) {
    const r = ps.reigns[k];
    if (r.div !== d) continue;
    who.add(r.fighter);
    seen++;
  }
  for (const id of [ps.champs[d], ps.interim[d]]) if (id) who.add(id);
  const out = new Map<string, Bout>();
  for (const id of who) {
    const f = w.fighters[id];
    if (!f) continue;
    for (const bid of f.bouts) {
      const b = w.bouts[bid];
      if (b && b.promo === promo && b.div === d && b.status === "done" && b.res && isTitleKind(b.kind)) out.set(b.id, b);
    }
  }
  return [...out.values()].sort((a, b) => b.day - a.day).slice(0, n);
}

/** Who rose and who fell over the last six months (world/arc.ts): up or down three places or more, new to the list or out of it. */
function Movers({ w, promo, d }: { w: World; promo: PromoId; d: DivisionId }) {
  const m = movers(w, promo, d);
  if (!m.up.length && !m.down.length) return null;
  const at = (v: number | null) => (v === null ? "Unranked" : v === 0 ? "Champion" : `#${v}`);
  const row = (x: Mover, dir: "up" | "down") => (
    <Link key={x.f.id} to={`/fighter/${x.f.id}`} className="list-row mv-row">
      <span className={`mv-dir ${dir}`} aria-label={dir === "up" ? "Up" : "Down"}>{dir === "up" ? <Icons.up /> : <Icons.down />}</span>
      <span className="ellip mv-name">{fullName(x.f)}</span>
      <span className="mv-path"><span className="dim">{at(x.from)}</span><span className="mv-to">{at(x.to)}</span></span>
    </Link>
  );
  return (
    <Panel title="Movers" hint="The last six months" flush>
      {m.up.map((x) => row(x, "up"))}
      {m.down.map((x) => row(x, "down"))}
    </Panel>
  );
}

/** Beside one division's list: the next title fight, who is next in line, the last belt fights, the division's best pound for pound. */
function TitlePicture({ w, promo, d }: { w: World; promo: PromoId; d: DivisionId }) {
  const ps = w.promos[promo];
  const champ = ps.champs[d] ? w.fighters[ps.champs[d]!] : null;
  const next = nextBeltFight(w, promo, d);
  const named = ps.contender[d] && w.fighters[ps.contender[d]!] ? w.fighters[ps.contender[d]!] : null;
  const recent = recentTitleFights(w, promo, d, 5);
  const p4p = p4pList(w, promo).map((f, i) => ({ f, i })).filter((x) => x.f.div === d);
  const rankText = (id: string) => {
    if (ps.champs[d] === id) return "champion";
    if (ps.interim[d] === id) return "interim champion";
    const ids = ps.ranks[d] ?? [];
    const i = ids.indexOf(id);
    return i >= 0 ? `#${rankNumber(ids, ps.interim[d] ?? null, i)}` : "";
  };
  const name = (id: string) => (w.fighters[id] ? fullName(w.fighters[id]) : "");
  const how = (b: Bout) => (b.res ? `${methodText(b.res.method, b.res.detail)}${b.res.method === "DEC" || b.res.method === "DRAW" ? "" : `, ${roundShort(b.res)}`}` : "");
  return (
    <div className="stack">
      <Panel title="The title picture">
        <dl className="kv">
          <dt>Next title fight</dt>
          <dd>{next && w.fighters[next.a] && w.fighters[next.b] ? <Link to={`/event/${next.ev}`}>{w.fighters[next.a].surname} vs {w.fighters[next.b].surname}, {fmtDate(next.day)}</Link> : <span className="dim">Not booked yet</span>}</dd>
          {next && <><dt>For</dt><dd>{stakeLabel(next, true)}{w.events[next.ev] ? ` · ${w.events[next.ev].name}` : ""}</dd></>}
          <dt>Next in line</dt>
          <dd>{named ? <Link to={`/fighter/${named.id}`}>{fullName(named)}{rankText(named.id) ? ` (${rankText(named.id)})` : ""}</Link> : <span className="dim">{next ? "Booked" : "Named after the next card"}</span>}</dd>
          {champ && <><dt>Champion's last fight</dt><dd>{champ.lastFight !== null ? `${fmtDate(champ.lastFight)}${w.day - champ.lastFight > 0 ? ` (${durationText(w.day - champ.lastFight)} ago)` : ""}` : "None yet"}</dd></>}
        </dl>
      </Panel>
      <Panel title="Recent title fights" acts={<Link to={`/titles/${promo}/${d}`} className="textlink">Title history</Link>} flush>
        {recent.length === 0 && <Empty title="No title fights in this world yet" />}
        {recent.map((b) => {
          const r = b.res!;
          const win = r.winner ? (r.winner === "a" ? b.a : b.b) : null;
          const lose = r.winner ? (r.winner === "a" ? b.b : b.a) : null;
          return (
            <Link key={b.id} to={`/event/${b.ev}`} className="list-row rn-tf">
              <span>{fmtDate(b.day, { year: true })}</span>
              <span>
                <b>{win && lose ? <>{name(win)} <em>def. {name(lose)}</em></> : <>{name(b.a)} and {name(b.b)}: {r.method === "NC" ? "no contest" : "draw"}</>}</b>
                <small>{how(b)} · {(win && beltNote(b, win)) || stakeLabel(b) || "Title fight"}{w.events[b.ev] ? ` · ${w.events[b.ev].name}` : ""}</small>
              </span>
            </Link>
          );
        })}
      </Panel>
      <Movers w={w} promo={promo} d={d} />
      {p4p.length > 0 && (
        <Panel title="Pound for pound" hint={`From the ${DIVISIONS[d].name.toLowerCase()} division`} flush>
          {p4p.map(({ f, i }) => <Link key={f.id} to={`/fighter/${f.id}`} className="list-row rn-tf"><span>#{i + 1}</span><span><b>{fullName(f)}{rankText(f.id) ? <em> {rankText(f.id)}</em> : null}</b></span></Link>)}
        </Panel>
      )}
    </div>
  );
}

/* ---------- pound for pound ---------- */

function PoundForPound({ w, promo, list }: { w: World; promo: PromoId; list: Fighter[] }) {
  return (
    <section aria-label="Pound for pound">
      <h2 className="rn-h">The best {list.length} fighters in {the(promo)}, regardless of weight</h2>
      <ol className="rn-p4p">
        {list.map((f, i) => {
          const now = doing(w, f);
          return (
            <li key={f.id} className={f.ctrl ? "me" : undefined}>
              <b>{i + 1}</b>
              <span><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link><small>{placeWord(w, f)}, {DIVISIONS[f.div].name.toLowerCase()}</small></span>
              <span className={`rn-do${now.out ? " out" : ""}`}>{now.to ? <Link to={now.to}>{now.text}</Link> : now.text}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
