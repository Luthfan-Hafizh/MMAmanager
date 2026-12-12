import { useState } from "react";
import { DIVISIONS, DIVISION_IDS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, PROMO_IDS, type PromoId } from "../../data/promotions";
import type { AwardKind, Fighter, Medal, World } from "../../model/types";
import { countryOf } from "../../data/countries";
import { medalTable } from "../../world/championships";
import { AWARD_NAME } from "../../world/awards";
import { go } from "../router";
import { goatCase, goatList, HOF_LEGACY, hofCase, hofEligibleYear, hofWatch, legacyText, realBook, records, type RecordScope } from "../../world/legacy";
import { RECORDS_SOURCE } from "../../data/realrecords";
import { careerRecap } from "../../career/retire";
import { recordText, fullName } from "../../world/core";
import { useWorld } from "../../state/store";
import { Link } from "../router";
import { Empty, Flag, ScrollRow, Seg, Tabs } from "../components";
import { LEADER_MIN, statLeaders, type LeaderScope, type LeaderSide } from "../../world/statleaders";
import { Band } from "../art";
import { Icons } from "../icons";
import { History } from "../history";
import { fmtLong } from "../../core/time";
import { WhyLine, WhyList } from "../legacywhy";

type Tab = "goat" | "hof" | "awards" | "records" | "stats" | "amateur" | "history";
const TABS: Tab[] = ["goat", "hof", "awards", "records", "stats", "amateur", "history"];

export function Legacy({ tab, promo }: { tab?: string; promo?: string }) {
  const w = useWorld();
  const [t, setT] = useState<Tab>(TABS.includes(tab as Tab) ? (tab as Tab) : "goat");
  return (
    <>
      <Band
        word="Legacy"
        eyebrow="All-time"
        title="Legacy"
        sub="Belts and defences at the top count most, then wins over the best, finishes, and time at the top of the pound-for-pound list. The Hall of Fame inducts a class every July at International Fight Week."
        tabs={<Tabs<Tab> value={t} onChange={setT} tabs={[{ id: "goat", label: "Greatest of all time" }, { id: "hof", label: "Hall of Fame" }, { id: "awards", label: "Awards" }, { id: "records", label: "Records" }, { id: "stats", label: "Stats leaders" }, { id: "amateur", label: "Amateur honours" }, { id: "history", label: "History" }]} />}
      />
      <div className="wrap page-body">
        {t === "goat" && <Goat w={w} />}
        {t === "hof" && <Hof w={w} />}
        {t === "awards" && <Awards w={w} />}
        {t === "records" && <Records w={w} promo={promo} />}
        {t === "stats" && <StatLeaders w={w} promo={promo} />}
        {t === "amateur" && <AmateurHonours w={w} />}
        {t === "history" && <History w={w} />}
      </div>
    </>
  );
}

function Goat({ w }: { w: World }) {
  const list = goatList(w, 30);
  const retired = w.career.retiredFighter ? w.fighters[w.career.retiredFighter] : null;
  return (
    <div className="grid">
      <div className={retired ? "c8" : "c12"}>
        <GoatCard w={w} />
        <div className="panel">
          <table className="tbl">
            <thead><tr><th className="c">#</th><th>Fighter</th><th className="sm-hide">Division</th><th className="r sm-hide">Record</th><th className="sm-hide">Status</th><th className="r">Legacy</th></tr></thead>
            <tbody>
              {list.map((f, i) => (
                <tr key={f.id} className={f.ctrl || f.id === w.career.retiredFighter ? "me" : ""}>
                  <td className="c"><span className={`rank${i === 0 ? " c" : ""}`}>{i + 1}</span></td>
                  <td>
                    <Link to={`/fighter/${f.id}`} className="flink"><Flag code={f.country} /><span className="nm">{fullName(f)}</span></Link>
                    <WhyLine w={w} f={f} />
                  </td>
                  <td className="sm-hide">{DIVISIONS[f.div].name}</td>
                  <td className="r sm-hide">{recordText(f)}</td>
                  <td className="small sm-hide">{f.status === "retired" ? "Retired" : f.promo ? PROMOTIONS[f.promo].short : "Free agent"}{w.hof.some((h) => h.fighter === f.id) ? " · Hall of Fame" : ""}</td>
                  <td className="r"><b className="num" style={{ fontSize: 20 }}>{Math.round(f.legacy ?? 0)}</b> <span className={`tiny sm-hide ${i === 0 ? "goat-tag" : "dim"}`}>{i === 0 ? "Greatest of all time" : legacyText(f.legacy ?? 0)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {retired && (
        <div className="c4">
          <div className="stories">
            <h3>{retired.first} {retired.surname}</h3>
            {careerRecap(w, retired).lines.map((l, i) => (
              <div key={i} className="story" style={{ gridTemplateColumns: "1fr" }}><div className="t">{l}</div></div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Number one on the all-time list: the case for it, the lead, and since when. */
function GoatCard({ w }: { w: World }) {
  const g = goatCase(w);
  if (!g) return null;
  const { f, next, lead, since, c } = g;
  const mine = !!w.career.fc[f.id];
  const finishRate = f.rec.w ? Math.round((c.finishes / f.rec.w) * 100) : 0;
  const hof = w.hof.find((h) => h.fighter === f.id);
  return (
    <article className={`panel plaque goat-card${mine ? " mine" : ""}`}>
      <div className="panel-b goat-body">
        <div>
        <div className="plaque-top">
          <span className="label">The greatest of all time</span>
          {mine && <span className="plaque-you">Yours</span>}
        </div>
        <Link to={`/fighter/${f.id}`} className="dx plaque-name"><Flag code={f.country} /> {fullName(f)}</Link>
        <div className="plaque-meta small">
          <span>{DIVISIONS[f.div].name}</span>·<span>{recordText(f)}</span>{c.years && <>·<span>{c.years}</span></>}{hof && <>·<span>Hall of Fame, class of {hof.year}</span></>}
        </div>
        <div className="goat-nums">
          <div><b className="num">{Math.round(f.legacy ?? 0)}</b><span>legacy</span></div>
          <div><b className="num">+{lead}</b><span>{next ? `ahead of ${next.surname}` : "ahead"}</span></div>
          {c.defenses > 0 && <div><b className="num">{c.defenses}</b><span>title defence{c.defenses === 1 ? "" : "s"}</span></div>}
          {f.rec.w > 0 && <div><b className="num">{finishRate}%</b><span>wins finished</span></div>}
          {since !== undefined && <div><b className="num">{fmtLong(since)}</b><span>number one since</span></div>}
        </div>
        {c.titles.length > 0 && <div className="plaque-belts">{c.titles.map((t) => <span key={t} className="plaque-belt">{t}</span>)}</div>}
        <p className="plaque-cite small">{c.citation}</p>
        {c.wins.length > 0 && (
          <div className="small dim">Best wins: {c.wins.map((x, i) => <span key={x.f.id}>{i ? ", " : ""}<Link to={`/fighter/${x.f.id}`}>{fullName(x.f)}</Link> ({x.how}, {x.year})</span>)}</div>
        )}
        </div>
        <div className="goat-why">
          <div className="label">Where the {Math.round(f.legacy ?? 0)} points come from</div>
          <WhyList w={w} f={f} />
        </div>
      </div>
    </article>
  );
}

/** A Hall of Famer's plaque: the name, the belts, the best wins and the years. */
function Plaque({ w, f, year }: { w: World; f: Fighter; year: number }) {
  const c = hofCase(w, f);
  const mine = !!w.career.fc[f.id];
  return (
    <article className={`c4 panel plaque${mine ? " mine" : ""}`}>
      <div className="panel-b">
        <div className="plaque-top">
          <span className="label">Class of {year}</span>
          {mine && <span className="plaque-you">Yours</span>}
        </div>
        <Link to={`/fighter/${f.id}`} className="dx plaque-name">{fullName(f)}</Link>
        {f.nick && <div className="small dim plaque-nick">"{f.nick}"</div>}
        <div className="plaque-meta small">
          <Flag code={f.country} /> {DIVISIONS[f.div].name} · {recordText(f)}{c.years ? ` · ${c.years}` : ""}
        </div>
        <p className="plaque-cite small">{c.citation}</p>
        {c.titles.length > 0 && <div className="plaque-belts">{c.titles.map((t) => <span key={t} className="plaque-belt">{t}</span>)}</div>}
        {c.wins.length > 0 && (
          <div className="tiny dim" style={{ marginTop: 8 }}>
            Best wins: {c.wins.map((x, i) => <span key={x.f.id}>{i ? ", " : ""}<Link to={`/fighter/${x.f.id}`}>{x.f.surname}</Link> ({x.how}, {x.year})</span>)}
          </div>
        )}
        <div className="plaque-legacy tiny dim up">Legacy {Math.round(f.legacy ?? 0)} · {legacyText(f.legacy ?? 0)}</div>
      </div>
    </article>
  );
}

/** Who's next: retired and waiting for July, still fighting on a Hall of Fame career, and yours. */
function HofWatch({ w }: { w: World }) {
  const { waiting, bound } = hofWatch(w);
  const done = new Set(w.hof.map((h) => h.fighter));
  const mine = w.career.fighters.map((id) => w.fighters[id]).filter((f): f is Fighter => !!f && !done.has(f.id));
  if (!waiting.length && !bound.length && !mine.length) return null;
  const line = (f: Fighter, note: string) => (
    <li key={f.id} className="hofw-row">
      <Link to={`/fighter/${f.id}`}>{fullName(f)}</Link>
      <span className="tiny dim">{recordText(f)} · {note}</span>
      <b>{Math.round(f.legacy ?? 0)}</b>
    </li>
  );
  return (
    <section className="sec">
      <div className="sec-h"><h2>Who's next</h2></div>
      <div className="grid">
        {mine.length > 0 && (
          <div className="c4 panel">
            <div className="panel-b">
              <div className="label">Your fighters</div>
              {mine.map((f) => {
                const l = f.legacy ?? 0;
                return (
                  <div key={f.id} style={{ marginTop: 8 }}>
                    <div className="spread small"><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link><b>{Math.round(l)} / {HOF_LEGACY}</b></div>
                    <div className="heat"><i style={{ width: `${Math.min(100, (l / HOF_LEGACY) * 100)}%` }} /></div>
                    <div className="tiny dim">{l >= HOF_LEGACY ? (f.status === "retired" ? `In line for July ${hofEligibleYear(w, f)}` : "A Hall of Fame career already: retire, and wait for the call") : "Belts, defences and wins over the best build it"}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {waiting.length > 0 && (
          <div className="c4 panel">
            <div className="panel-b">
              <div className="label">Retired, waiting for the call</div>
              <ul className="hofw">{waiting.map((f) => line(f, `eligible July ${hofEligibleYear(w, f)}`))}</ul>
            </div>
          </div>
        )}
        {bound.length > 0 && (
          <div className="c4 panel">
            <div className="panel-b">
              <div className="label">Still fighting, already in line</div>
              <ul className="hofw">{bound.map((f) => line(f, DIVISIONS[f.div].name))}</ul>
            </div>
          </div>
        )}
      </div>
      <p className="tiny dim" style={{ marginTop: 8 }}>Three a year at most are inducted, every July at International Fight Week: the best retired careers with a legacy of {HOF_LEGACY} or more, out of the cage for at least ten months.</p>
    </section>
  );
}

function Hof({ w }: { w: World }) {
  const years = [...new Set(w.hof.map((h) => h.year))].sort((a, b) => b - a);
  return (
    <div className="stack">
      <HofWatch w={w} />
      {!years.length && <div className="panel"><Empty title="No inductions yet">The first class is inducted at International Fight Week in July: retired fighters with a legacy of {HOF_LEGACY} or more.</Empty></div>}
      {years.map((y) => (
        <section key={y} className="sec">
          <div className="sec-h"><h2>Class of {y}</h2></div>
          <div className="grid">
            {w.hof.filter((h) => h.year === y).map((h) => {
              const f = w.fighters[h.fighter];
              return f ? <Plaque key={h.fighter} w={w} f={f} year={y} /> : null;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

const AWARD_ORDER: AwardKind[] = ["fighter", "fight", "ko", "sub", "upset", "newcomer"];

/** Year-end awards: the UFC's six, and a Fighter of the Year in every other ranked promotion. */
function Awards({ w }: { w: World }) {
  const years = [...new Set((w.awards ?? []).map((a) => a.year))].sort((a, b) => b - a);
  // Yours: a fighter of this career (still yours, or retired from it).
  const yours = (a: { fighters: string[] }) => a.fighters.some((id) => w.fighters[id]?.ctrl || !!w.career.fc[id]);
  if (!years.length) return <div className="panel"><Empty title="No awards yet">Every January the year just gone gets its awards: the UFC's Fighter, Fight, Knockout, Submission, Upset and Newcomer of the Year, and a Fighter of the Year in every other ranked promotion.</Empty></div>;
  return (
    <div className="stack">
      {years.map((y) => {
        const list = (w.awards ?? []).filter((a) => a.year === y);
        const ufc = list.filter((a) => a.promo === "ufc").sort((a, b) => AWARD_ORDER.indexOf(a.kind) - AWARD_ORDER.indexOf(b.kind));
        const rest = list.filter((a) => a.promo !== "ufc");
        const won = list.filter(yours).length;
        return (
          <section key={y} className="sec">
            <div className="sec-h">
              <h2>{y} awards</h2>
              {won > 0 && <span className="award-won">{Icons.trophy()} {won === 1 ? "Your fighter won one" : `Your fighters won ${won}`}</span>}
              <span className="hint">Handed out in January {y + 1}</span>
            </div>
            <div className="grid">
              {ufc.map((a) => (
                <div key={`${a.kind}`} className={`c4 panel award${yours(a) ? " me" : ""}`}>
                  <div className="panel-b">
                    {yours(a) && <span className="award-badge">{Icons.trophy()} Your fighter</span>}
                    <div className="label">UFC · {AWARD_NAME[a.kind]}</div>
                    <div className="award-who">
                      {a.fighters.map((id, i) => (
                        <span key={id}>{i > 0 && <span className="dim"> and </span>}<Link to={`/fighter/${id}`} className={w.fighters[id]?.ctrl || w.career.fc[id] ? "mine" : undefined}>{w.fighters[id]?.first} {w.fighters[id]?.surname}</Link></span>
                      ))}
                    </div>
                    <div className="small dim">{a.why}</div>
                  </div>
                </div>
              ))}
            </div>
            {rest.length > 0 && (
              <div className="panel" style={{ marginTop: 18 }}>
                <div className="panel-h"><h3>Fighter of the Year, promotion by promotion</h3></div>
                <table className="tbl compact">
                  <tbody>
                    {rest.map((a) => (
                      <tr key={`${a.promo}-${a.kind}`} className={yours(a) ? "award-row-me" : ""}>
                        <td style={{ width: 160 }}><b>{PROMOTIONS[a.promo].short}</b>{yours(a) && <span className="award-badge sm">{Icons.trophy()} Yours</span>}</td>
                        <td><Link to={`/fighter/${a.fighters[0]}`} className="flink"><Flag code={w.fighters[a.fighters[0]]?.country ?? "US"} /><span className="nm">{w.fighters[a.fighters[0]]?.first} {w.fighters[a.fighters[0]]?.surname}</span></Link></td>
                        <td className="small dim">{a.why}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Records({ w, promo }: { w: World; promo?: string }) {
  const ranked = PROMO_IDS.filter((p) => PROMOTIONS[p].rankSize > 0);
  const pick: PromoId | "all" = promo === "all" ? "all" : ranked.includes(promo as PromoId) ? (promo as PromoId) : "ufc";
  const real = pick !== "all" && Object.keys(realBook(pick)).length > 0;
  const [scope, setScope] = useState<RecordScope>("all");
  const sc: RecordScope = real ? scope : "world";
  const rec = records(w, pick, sc);
  return (
    <>
      <ScrollRow className="rk-divs" active={pick} label="Records at">
        {ranked.map((p) => (
          <button key={p} type="button" className={`btn sm${pick === p ? " on" : ""}`} onClick={() => go(`/legacy/records/${p}`)}>{PROMOTIONS[p].short}</button>
        ))}
        <button type="button" className={`btn sm${pick === "all" ? " on" : ""}`} onClick={() => go("/legacy/records/all")}>Whole careers</button>
      </ScrollRow>
      {real && (
        <div className="row wrap" style={{ margin: "0 0 10px", gap: 10 }}>
          <Seg value={scope} onChange={setScope} options={[{ v: "all", label: "All time" }, { v: "world", label: "Since the world began" }]} />
        </div>
      )}
      <p className="small dim" style={{ margin: "0 0 14px" }}>
        {pick === "all"
          ? "Over whole careers, every promotion counted."
          : sc === "all"
            ? `The real ${PROMOTIONS[pick].short} record book (${pick === "ufc" ? RECORDS_SOURCE : "title defences, with the WSOF before it"}) with every fight in this world on top. Legends who left before ${fmtLong(w.start)} keep their places until someone passes them; a number marked “before” is how much of it is real history.`
            : `In the ${PROMOTIONS[pick].short} since the world began.`}
      </p>
      {/* The record lists flow in two columns, each as long as its names: a list of three beside
          a list of ten no longer leaves a hole under the short one. */}
      <div className="flow-2">
        {rec.map((r) => (
          <div key={r.label} className="panel">
            <div className="panel-h"><h3>{r.label}</h3></div>
            {r.rows.length === 0 ? (
              <Empty title="Nothing yet">Records fill in as the years go by.</Empty>
            ) : (
              <table className="tbl compact">
                <tbody>
                  {r.rows.map((x, i) => (
                    <tr key={`${x.f?.id ?? x.name}-${i}`} className={x.f?.ctrl ? "me" : ""}>
                      <td className="c" style={{ width: 40 }}><span className={`rank${i === 0 ? " c" : ""}`}>{i + 1}</span></td>
                      <td>
                        {x.f ? (
                          <Link to={`/fighter/${x.f.id}`} className="flink"><Flag code={x.f.country} /><span className="nm">{x.name}</span></Link>
                        ) : (
                          <span className="flink"><Flag code={x.country} /><span className="nm" title="Not in this world: the real record stands">{x.name}</span></span>
                        )}
                        {x.note && <div className="small dim">{x.note}</div>}
                      </td>
                      <td className="r"><b>{x.text.split(" · ")[0]}</b>{x.text.includes(" · ") && <div className="small dim">{x.text.split(" · ")[1]}</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Statistics leaders, UFC.com style: the totals, the rates and the percentages, with
 * the minimum each needs. In this world (every fight since day one), or the official
 * UFC career numbers the real fighters brought into it.
 */
function StatLeaders({ w, promo }: { w: World; promo?: string }) {
  const ranked = PROMO_IDS.filter((p) => PROMOTIONS[p].rankSize > 0);
  const pick: PromoId | "all" = promo === "all" ? "all" : ranked.includes(promo as PromoId) ? (promo as PromoId) : "ufc";
  const [scope, setScope] = useState<LeaderScope>("world");
  const [div, setDiv] = useState<DivisionId | "all">("all");
  const [side, setSide] = useState<LeaderSide>("striking");
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  // Every qualifier, in order: the board shows the top five (ten when opened) and where the player stands.
  const lists = statLeaders(w, { promo: pick, div, scope, n: 1000 }).filter((l) => l.side === side);
  const divs = DIVISION_IDS.filter((d) => pick === "all" || Object.values(w.fighters).some((f) => f.promo === pick && f.div === d && f.status === "active"));
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const row = (x: { f: Fighter; text: string; sub: string }, i: number) => (
    <tr key={x.f.id} className={x.f.ctrl ? "me" : ""}>
      <td className="c" style={{ width: 40 }}><span className={`rank${i === 0 ? " c" : ""}`}>{i + 1}</span></td>
      <td>
        <Link to={`/fighter/${x.f.id}`} className="flink"><Flag code={x.f.country} /><span className="nm">{fullName(x.f)}</span></Link>
        <div className="small dim wide-only">{x.sub}</div>
      </td>
      <td className="r num-cell"><b>{x.text}</b></td>
    </tr>
  );
  return (
    <>
      <ScrollRow className="rk-divs" active={pick} label="Leaders at">
        {ranked.map((p) => (
          <button key={p} type="button" className={`btn sm${pick === p ? " on" : ""}`} onClick={() => go(`/legacy/stats/${p}`)}>{PROMOTIONS[p].short}</button>
        ))}
        <button type="button" className={`btn sm${pick === "all" ? " on" : ""}`} onClick={() => go("/legacy/stats/all")}>Everyone</button>
      </ScrollRow>
      <div className="row wrap" style={{ margin: "0 0 12px", gap: 10 }}>
        <Seg value={side} onChange={setSide} options={[{ v: "striking", label: "Striking" }, { v: "wrestling", label: "Wrestling" }, { v: "grappling", label: "Grappling" }]} />
        <Seg value={scope} onChange={setScope} options={[{ v: "world", label: "In this world" }, { v: "official", label: "Official UFC career" }]} />
        <select className="input" value={div} onChange={(e) => setDiv(e.target.value as DivisionId | "all")} aria-label="Division">
          <option value="all">Every division</option>
          {divs.map((d) => <option key={d} value={d}>{DIVISIONS[d].name}</option>)}
        </select>
      </div>
      <p className="small dim" style={{ margin: "0 0 14px" }}>
        {scope === "world"
          ? `Active fighters ${pick === "all" ? "anywhere" : `on the ${PROMOTIONS[pick].short} roster`}, with every fight they've had since the world began. Rates need ${LEADER_MIN.fights} fights and ${LEADER_MIN.minutes} minutes.`
          : `The UFC's official career statistics at the start of the world (${fmtLong(w.start)}), for fighters with ${LEADER_MIN.officialFights} UFC fights or more${pick !== "all" && pick !== "ufc" ? `, now on the ${PROMOTIONS[pick].short} roster` : ""}.`}
      </p>
      {lists.length === 0 ? (
        <Empty title="Nothing to list yet">{scope === "official" ? "No fighter here has official UFC numbers." : "The lists fill as the fights go by."}</Empty>
      ) : (
        <div className="flow-3">
          {lists.map((l) => {
            const shown = open.has(l.id) ? 10 : 5;
            const mine = l.rows.findIndex((x) => x.f.ctrl);
            return (
              <div key={l.id} className="panel ldr-board">
                <div className="panel-h"><h3>{l.label}</h3><span className="hint">{l.hint}</span></div>
                <table className="tbl compact">
                  <tbody>
                    {l.rows.slice(0, shown).map((x, i) => row(x, i))}
                    {mine >= shown && (
                      <>
                        <tr className="ldr-gap" aria-hidden="true"><td colSpan={3} /></tr>
                        {row(l.rows[mine], mine)}
                      </>
                    )}
                  </tbody>
                </table>
                {l.rows.length > 5 && (
                  <button type="button" className="ldr-more" onClick={() => toggle(l.id)} aria-expanded={open.has(l.id)}>
                    {open.has(l.id) ? "Top 5" : `Top ${Math.min(10, l.rows.length)}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/**
 * The amateur honours: the medal table by country (the world's own medals, the real ones
 * before it marked), the world champions of each year, and the ones who went on to win
 * a professional title: the medal table's best record.
 */
function AmateurHonours({ w }: { w: World }) {
  const table = medalTable(w, { real: true });
  const champs: { f: Fighter; m: Medal }[] = [];
  for (const f of Object.values(w.fighters)) for (const m of f.medals ?? []) if (m.color === "gold" && (m.kind === "worlds" || m.kind === "gamma")) champs.push({ f, m });
  champs.sort((a, b) => b.m.year - a.m.year || a.m.comp.localeCompare(b.m.comp));
  const onToTitles = champs.filter(({ f }) => f.reigns > 0);
  const first = [...onToTitles].sort((a, b) => a.m.year - b.m.year)[0];
  return (
    <div className="grid">
      <div className="c12">
        <div className="line-facts">
          <div><div className="n">{champs.length}</div><div className="k">World champions</div><div className="s">IMMAF and GAMMA, seniors and juniors</div></div>
          <div><div className="n">{onToTitles.length}</div><div className="k">Went on to a pro title</div><div className="s">{first ? `First: ${fullName(first.f)}` : "Not one yet"}</div></div>
          <div><div className="n">{table[0] ? table[0].g : 0}</div><div className="k">Golds, the top country</div><div className="s">{table[0] ? countryOf(table[0].country).name : "-"}</div></div>
          <div><div className="n">{Object.values(w.fighters).filter((f) => (f.medals ?? []).some((m) => m.real)).length}</div><div className="k">Real medallists</div><div className="s">from before this world</div></div>
        </div>
      </div>
      <div className="c6">
        <section className="sec">
          <div className="sec-h"><h2>Medal table</h2><span className="hint">Every championship, the real medals before this world included</span></div>
          <div className="panel">
            {table.length === 0 ? <Empty title="No medals yet" /> : (
              <table className="tbl compact">
                <thead><tr><th>#</th><th>Country</th><th className="c">Gold</th><th className="c">Silver</th><th className="c">Bronze</th></tr></thead>
                <tbody>
                  {table.slice(0, 20).map((r, i) => (
                    <tr key={r.country}><td className="dim">{i + 1}</td><td><Flag code={r.country} /> {countryOf(r.country).name}</td><td className="c"><b>{r.g}</b></td><td className="c">{r.s}</td><td className="c">{r.b}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
      <div className="c6">
        <section className="sec">
          <div className="sec-h"><h2>World champions</h2><span className="hint">The latest first; a belt since in gold</span></div>
          <div className="panel">
            {champs.length === 0 ? <Empty title="No world champions yet">GAMMA's world championships are in October, IMMAF's in November.</Empty> : (
              <table className="tbl compact">
                <thead><tr><th>Year</th><th>Champion</th><th>Championship</th><th>Now</th></tr></thead>
                <tbody>
                  {champs.slice(0, 30).map(({ f, m }, i) => (
                    <tr key={i} className={f.reigns > 0 ? "hl" : undefined}>
                      <td className="num">{m.year}</td>
                      <td><Flag code={f.country} /> <Link to={`/fighter/${f.id}`}><b>{fullName(f)}</b></Link></td>
                      <td className="small">{m.comp}{m.age && m.age !== "senior" ? ` (${m.age}s)` : ""}{m.div ? `, ${DIVISIONS[m.div].name.toLowerCase()}` : m.cls ? `, ${m.cls}` : ""}{m.real ? <span className="dim"> · real</span> : null}</td>
                      <td className="small dim">{f.status !== "active" ? "Retired" : f.amateur ? "Amateur" : f.promo ? PROMOTIONS[f.promo].short : "Free agent"}{f.reigns > 0 ? " · champion" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
