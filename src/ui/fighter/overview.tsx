// The overview: the next fight, what the fighter can do, how the fights end, what the scouts see,
// the facts, and what lies between them and you.

import { useState, type CSSProperties } from "react";
import { attrRange, fogWidth } from "../../career/intel";
import { fansByPlace, fansWord } from "../../career/fans";
import { compact, followers, heatOf } from "../../career/rivals";
import { awayText, classLimit, noCut, weightText } from "../../career/shortnotice";
import { amateurBout } from "../../career/weighin";
import { challengeOnMats, matsVenue, xsummary } from "../../career/xsport";
import { ageAt, ageYears, clock, fmtDate, yearOf } from "../../core/time";
import { cmOf, heightText } from "../../core/util";
import { BUILDS } from "../../data/body";
import { countryOf } from "../../data/countries";
import { DIVISIONS } from "../../data/divisions";
import { WEAK_WORD } from "../../data/matchups";
import { PROMOTIONS } from "../../data/promotions";
import { ARTS } from "../../data/styles";
import { XSPORTS } from "../../data/xsports";
import { weakness } from "../../engine/plan";
import { ATTRS, ATTR_INFO, ATTR_WEIGHT, ovr, ovrBand, type AttrKey } from "../../model/attributes";
import type { Fighter, World } from "../../model/types";
import { changed, useWorld } from "../../state/store";
import { useHistory } from "../../state/history";
import { agencyById } from "../../world/agencies";
import { medalTitle } from "../../world/amateur";
import { stakeFor } from "../../world/belts";
import { amRecordText, boutsOf, fullName, rankLabel, recordText, signedFight } from "../../world/core";
import { earlyDeveloper, potentialText } from "../../world/development";
import { gameTag } from "../../world/fightstyle";
import { defenceGap } from "../../world/matchmaking";
import { pedigreeText } from "../../world/pedigree";
import { SIGNATURES, signaturesOf } from "../../world/traits";
import { AttrPanel, shownBand } from "../attrs";
import { ChapterPanel } from "../chapter";
import { FighterLink, Flag, Panel, Stars } from "../components";
import { Flow } from "../flow";
import { CallOutPanel } from "../media/names";
import { PrimeChart } from "../primechart";
import { Link } from "../router";
import { emOf } from "../screen";
import { huntersText } from "../stylematch";
import { ReignPick } from "../team";
import { everyFight, type PastFight } from "./record";

/** The next fight, corner to corner across the page. */
function NextUp({ w, f }: { w: World; f: Fighter }) {
  const b = signedFight(w, f);
  const opp = b && w.fighters[b.a === f.id ? b.b : b.a];
  if (!b || !opp) return null;
  const ev = w.events[b.ev];
  const am = amateurBout(b);
  const days = b.day - w.day;
  // The weight it's at, marked when it isn't the fighter's own: a short-notice spot can be a division up.
  const away = b.limit ? "" : awayText(f, b.div);
  // Both names in one size: the largest at which their longest words fit a side.
  const em = Math.max(...[f, opp].flatMap((x) => x.surname.split(/\s+|(?<=-)/).map(emOf))) + 0.04;
  const side = (x: Fighter, c: "a" | "b") => {
    const rank = rankLabel(w, x);
    const body = <><b>{x.surname}</b><span><Flag code={x.country} /> {am ? `${amRecordText(x)} amateur` : recordText(x)}{rank ? ` · ${rank === "C" ? "Champion" : rank}` : ""}</span></>;
    return x.id === f.id ? <div className={c}>{body}</div> : <Link to={`/fighter/${x.id}`} className={c}>{body}</Link>;
  };
  return (
    <section className="fp-next" aria-label="Next fight" style={{ "--em": em.toFixed(2) } as CSSProperties}>
      {side(f, "a")}
      <div className="fp-next-m">
        <b>{days <= 0 ? "Tonight" : days}</b>
        <span>{days <= 0 ? "" : days === 1 ? "day to " : "days to "}{ev ? <Link to={`/event/${b.ev}`}>{ev.name}</Link> : "the fight"}</span>
        <span>{fmtDate(b.day)} · {stakeFor(w, b, f.id) ?? `${b.rounds} rounds`}</span>
        <span className={away ? "bad" : undefined}>{weightText(b)}{away ? `, ${away}: ${f.surname} walks at ${Math.round(f.walk)} lb, ${opp.surname} at ${Math.round(opp.walk)} lb` : ""}</span>
      </div>
      {side(opp, "b")}
    </section>
  );
}

/** A champion's plan for the reign (career/reign.ts): how often the belt is defended. The manager asks it the day the belt is won. */
function ReignPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  if (!fc || !f.promo) return null;
  const from = f.lastFight === null ? null : f.lastFight + defenceGap(w, f, PROMOTIONS[f.promo].tier) - 20;
  return (
    <Panel title="Champion's plan" hint={signedFight(w, f) ? "next fight booked" : f.booked ? "a fight on offer" : from !== null ? `next defence from ${fmtDate(Math.max(from, w.day))}` : undefined}>
      <ReignPick w={w} f={f} />
    </Panel>
  );
}

/** How the wins came and how the losses did: a bar each, cut by how the fights ended. */
function Ends({ f }: { f: Fighter }) {
  const r = f.amateur ? f.am : f.rec;
  const rows = [
    { k: "Won", n: r.w, m: [["ko", "Knockout", r.koW], ["sub", "Submission", r.subW], ["dec", "Decision", r.decW]] },
    { k: "Lost", n: r.l, m: [["ko", "Knockout", r.koL], ["sub", "Submission", r.subL], ["dec", "Decision", r.decL]] },
  ] as { k: string; n: number; m: [string, string, number][] }[];
  const most = Math.max(1, r.w, r.l);
  if (!r.w && !r.l) return <p className="small dim">No fights yet.</p>;
  return (
    <div className="fp-ends">
      {rows.map(({ k, n, m }) => {
        const other = n - m.reduce((s, x) => s + x[2], 0);
        const parts = other > 0 ? [...m, ["other", "Other", other] as [string, string, number]] : m;
        return (
          <div key={k} className="fp-end">
            <div className="fp-end-n"><b>{n}</b><span>{k}</span></div>
            <div className="fp-end-bar" style={{ width: n ? `${Math.max(34, (n / most) * 100)}%` : undefined }}>
              {n === 0 ? <span className="dim">None</span> : parts.filter((x) => x[2] > 0).map(([c, label, v]) => (
                <div key={c} className={c} style={{ flexGrow: v }}><i /><b>{v}</b><span>{label}</span></div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** One past fight on two lines: the letter, who and how, and where. `full` adds what it was for and any note, for the list of all of them on a phone. */
export function FightRow({ w, x, full }: { w: World; x: PastFight; full?: boolean }) {
  return (
    <div className="list-row fp-row">
      <span className="form"><i className={x.r}>{x.r === "NC" ? "N" : x.r}</i></span>
      <div>
        {x.oid && w.fighters[x.oid] ? <FighterLink w={w} id={x.oid} rank={!x.real} /> : <b>{x.opp}</b>}
        <small>{x.how}{x.fin && x.round ? `, round ${x.round}${x.time !== undefined ? `, ${typeof x.time === "number" ? clock(x.time) : x.time}` : ""}` : ""}</small>
        {full && (x.stake || x.note) && <small>{x.stake && <span className={`badge${x.b?.kind === "bmf" ? " bmf" : x.belt ? " gold" : ""}`}>{x.stake}</span>} {x.note}</small>}
      </div>
      <small className="fp-row-ev">{x.to ? <Link to={x.to}>{x.ev}</Link> : x.ev}{x.undated ? "" : <span>{fmtDate(x.day)}</span>}</small>
    </div>
  );
}

/** What the scouts see: the best and the weakest, who hunts it, the traits, and where the career is. */
function Scouting({ w, f, heat }: { w: World; f: Fighter; heat: { who: string; v: number } | null }) {
  const fog = fogWidth(w, f);
  const by = (up: boolean) => [...ATTRS].sort((a, b) => (up ? f.attrs[b] - f.attrs[a] : f.attrs[a] - f.attrs[b]) || ATTR_WEIGHT[b] - ATTR_WEIGHT[a]).slice(0, 3);
  const row = (k: AttrKey) => {
    const [lo, hi] = attrRange(w, f, k, fog);
    return <li key={k} title={ATTR_INFO[k].desc}><span>{ATTR_INFO[k].name}</span><b className={`a-${shownBand(f.attrs[k])}`}>{fog ? `${lo}–${hi}` : Math.round(f.attrs[k])}</b></li>;
  };
  const weak = by(false);
  const hunted = weak.filter((k) => weakness(f.attrs[k]) > 0 && huntersText(k, 2));
  const traits = signaturesOf(f).map((id) => SIGNATURES[id]);
  return (
    <Panel title={f.ctrl ? "What the team sees" : "What the scouts see"} jump="Scouting" hint={gameTag(f).tag}>
      <div className="fp-best">
        <div><h4>Best at</h4><ul>{by(true).map(row)}</ul></div>
        <div><h4>Weak spots</h4><ul>{weak.map(row)}</ul></div>
      </div>
      {!fog && hunted.map((k) => <p key={k} className="fp-hunt"><b>{WEAK_WORD[k] ? WEAK_WORD[k]!.replace(/^./, (c) => c.toUpperCase()) : ATTR_INFO[k].name}</b>, hunted by {huntersText(k, 2)}</p>)}
      {traits.length > 0 && <ul className="fp-traits">{traits.map((t) => <li key={t.id} className={t.good ? undefined : "weak"}><b>{t.name}</b><span>{t.effect ?? t.desc}</span></li>)}</ul>}
      <dl className="kv">
        <dt>Rating</dt><dd className="row tight"><Stars v={ovr(f.attrs)} /> {ovrBand(ovr(f.attrs))}</dd>
        <dt>Outlook</dt><dd>{potentialText(f, w.day, f.ctrl ? 1 : 0.5)}</dd>
        <dt>Development</dt><dd>{f.hid.prodigy ? "Prodigy: most of the growing done by 23" : earlyDeveloper(f) ? "Early developer: most of the growing done by 25" : f.hid.lasting ? "Built to last: the prime runs long" : "Steady: grows into the prime"}</dd>
        <dt>Popularity</dt><dd>{Math.round(f.pop)}/100, {compact(followers(f.pop))} followers</dd>
        {heat && <><dt>Bad blood with {heat.who}</dt><dd>{heat.v}/100</dd></>}
      </dl>
      {f.status === "active" && <PrimeChart f={f} age={ageAt(f.birth, w.day)} />}
    </Panel>
  );
}

/** How the fighter reached the big show (the Contender Series, Road to UFC). */
function cameThrough(w: World, f: Fighter): string | null {
  const year = (promo: string) => {
    const b = boutsOf(w, f).find((x) => x.promo === promo && x.status === "done");
    return b ? `, ${yearOf(b.day)}` : "";
  };
  if (f.tags?.includes("rtu")) return `Road to UFC winner${year("rtu")}`;
  if (f.tags?.includes("dwcs")) return `Dana White's Contender Series${year("dwcs")}`;
  return null;
}

/** Who they are, in facts: a cell each, across the page. */
function Facts({ w, f }: { w: World; f: Fighter }) {
  const ape = Math.round((f.reach - f.height) * 2) / 2;
  const agency = agencyById(w, f.agent);
  const am = f.am.w + f.am.l + f.am.d;
  const medals = f.medals ?? [];
  const medalText = (["gold", "silver", "bronze"] as const).map((c) => [c, medals.filter((m) => m.color === c).length] as const).filter(([, n]) => n).map(([c, n]) => `${n} ${c}`).join(", ");
  const rows: [string, React.ReactNode, string?][] = [
    ["From", <><Flag code={f.country} /> {f.hometown ? (f.hometown.includes(countryOf(f.country).name) ? f.hometown : `${f.hometown}, ${countryOf(f.country).name}`) : countryOf(f.country).name}</>],
    ["Age", `${ageYears(f.birth, w.day)}`],
    ["Height", `${heightText(f.height)} (${cmOf(f.height)} cm)`],
    f.reachGuess
      ? ["Reach", <>About {f.reach}" <span className="dim">no published figure</span></>, `No source gives a figure for ${fullName(f)}: the game uses the usual reach for the height at ${DIVISIONS[f.div].name.toLowerCase()}`]
      : ["Reach", `${f.reach}" (${Math.round(f.reach * 2.54)} cm), ${ape === 0 ? "same as the height" : `${Math.abs(ape)}" ${ape > 0 ? "over" : "under"} the height`}`],
    ["Stance", `${f.stance.replace(/^./, (c) => c.toUpperCase())}`, f.stance === "switch" ? "Picks the stance for each opponent, and changes it mid-fight" : undefined],
    ["Walks around at", f.div === "HW" && noCut(f, classLimit(f.promo, f.div)) ? `${Math.round(f.walk)} lb, and fights at it` : `${Math.round(f.walk)} lb, fights at ${classLimit(f.promo, f.div)}`],
  ];
  if (f.build) rows.push(["Build", `${BUILDS[f.build].name}: ${BUILDS[f.build].sub.toLowerCase()}`]);
  rows.push(["Background", <>{ARTS[f.base].name}{f.pedigree ? <span className="dim"> {pedigreeText(f.pedigree)}</span> : null}</>]);
  rows.push(["Team", w.gyms[f.gym]?.name ?? "–"]);
  if (agency) rows.push(["Managed by", agency.name]);
  if (!f.amateur && (am > 0 || medals.length > 0)) rows.push(["Amateur", [am > 0 ? amRecordText(f) : "", medalText].filter(Boolean).join(", "), medals.map(medalTitle).join(", ") || undefined]);
  const came = cameThrough(w, f);
  if (came) rows.push(["Came through", came]);
  return (
    <Panel title="The facts" jump="Facts">
      <dl className="fp-facts">
        {rows.map(([k, v, t]) => <div key={k} title={t}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </Panel>
  );
}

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
      {cities.length > 0 && <p className="small dim fans-cities">Cities: {cities.map((c) => `${c.city} ${c.score}`).join(", ")}</p>}
    </Panel>
  );
}

/** Grappling, sambo, boxing and the rest: the record outside MMA, the medals and the latest matches. */
function OtherSports({ w, f }: { w: World; f: Fighter }) {
  const sum = xsummary(f);
  if (!sum.length) return null;
  const recent = [...(f.xrec ?? [])].reverse().slice(0, 6);
  const mine = !!f.ctrl || !!w.career.fc[f.id];
  return (
    <Panel title="Other sports" hint="Outside MMA">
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
function MatsPanel({ w, me, x }: { w: World; me: Fighter; x: Fighter }) {
  const [res, setRes] = useState<string | null>(null);
  const v = matsVenue(me, x);
  return (
    <Panel title="On the mats" hint="A grappling match, outside MMA">
      <p className="small">{v.why}</p>
      <button className="btn sm" style={{ marginTop: 12 }} disabled={!v.comp || !!res} onClick={() => { setRes(challengeOnMats(w, me, x)); changed(); }}>
        Challenge {x.surname}
      </button>
      {res && <div className="callout-res">{res}</div>}
    </Panel>
  );
}

export function Overview({ f }: { f: Fighter }) {
  const w = useWorld();
  const hist = useHistory(f.id, f.real, w.start);
  const last = everyFight(w, f, hist).slice(0, 5);
  // Who would do the calling out: the player's fighter (or the client in the same division).
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((x) => x && x.status === "active");
  const caller = f.ctrl || f.status !== "active" ? null : mine.find((x) => x.div === f.div && x.promo === f.promo) ?? (w.career.mode === "fighter" ? mine[0] ?? null : null);
  const heat = caller ? heatOf(w, caller.id, f.id) : 0;
  const rank = rankLabel(w, f);
  return (
    <div className="stack">
      <NextUp w={w} f={f} />
      {f.ctrl && w.career.mode === "manager" && <ChapterPanel w={w} f={f} />}
      {f.ctrl && f.status === "active" && !f.amateur && (rank === "C" || rank === "IC") && <ReignPanel w={w} f={f} />}
      <AttrPanel w={w} f={f} />
      <Flow min={360} max={3}>
        <Panel title="How the fights end" jump="Record" acts={<Link to={`/fighter/${f.id}/fights`} className="textlink">Every fight</Link>}>
          <Ends f={f} />
        </Panel>
        <Scouting w={w} f={f} heat={caller && heat > 0 ? { who: caller.surname, v: heat } : null} />
        <Panel title="The last five" jump="Last fights" hint={f.real && hist === undefined ? "Loading the real record…" : f.real && !hist ? "No itemised real record found" : undefined}>
          {last.length ? last.map((x) => <FightRow key={x.key} w={w} x={x} />) : <p className="small dim">No fights in this world yet.</p>}
        </Panel>
        <Facts w={w} f={f} />
        {caller && <CallOutPanel w={w} f={caller} target={f} />}
        {caller && <MatsPanel w={w} me={caller} x={f} />}
        <FansPanel w={w} f={f} />
        <OtherSports w={w} f={f} />
      </Flow>
    </div>
  );
}
