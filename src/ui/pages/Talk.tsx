// The people of a career (docs/plans/version-5-ui.md, "The story"): who wants a word, who there is to
// talk to and how they stand with you, the stories under way, what you said you would do. And a
// conversation itself, one line and one answer at a time. What they say and what it does is
// story/engine.ts; how it looks is ui/scene.tsx.

import { useEffect, useRef, useState } from "react";
import type { Fact, Fighter, World } from "../../model/types";
import { fmtDate } from "../../core/time";
import { adviserOf, ask, QUESTIONS, questionOf } from "../../career/advisor";
import { deadlineText } from "../../career/waiting";
import { fullName, recordText } from "../../world/core";
import { aboutOf, begin, chapterOf, openScenes, openVows, peopleOf, personOf, reply, sceneById, sit, taleOf, talkers, teaser, topicsFor } from "../../story/engine";
import { standingLine } from "../../story/standing";
import type { Person, Scene, SceneLine } from "../../story/types";
import { changed, useWorld, toast } from "../../state/store";
import { go, Link, useRoute } from "../router";
import { Empty, Panel } from "../components";
import { Band } from "../art";
import { forPage, MoodBar, Oct, SceneName, SceneStage, SoFar, Transcript, type Choice } from "../scene";

/** Sit down with somebody who came to you; or hear that what they came about has settled itself since. */
function sitDown(w: World, id: string): void {
  const there = sit(w, id);
  changed();
  if (there) go(`/talk/${id}`);
  else toast("That's settled itself since: there's nothing left to talk about.");
}

const MOOD_NAME: Record<Person["who"], string> = { coach: "Trust", staff: "Trust", manager: "Trust", partner: "Trust", kid: "Trust", client: "Trust in you", matchmaker: "Terms", family: "Between you", reporter: "How they write you", rival: "Between you", agent: "Between you" };

const day = (d: number) => fmtDate(d, { year: false });
const talkTo = (f: Fighter, p: Person, many: boolean) => `/talk/${encodeURIComponent(p.key)}${many ? `?f=${encodeURIComponent(f.id)}` : ""}`;
const waitingOf = (w: World) => openScenes(w).filter((s) => s.until !== undefined && !s.done);
const partyTo = (w: World, s: Scene): Person | null => (w.fighters[s.fighter] ? personOf(w, w.fighters[s.fighter], s.who) : null);

export function Talk({ who }: { who?: string }) {
  const w = useWorld();
  const { query } = useRoute();
  const mine = talkers(w);
  const s = who ? sceneById(w, who) : undefined;
  if (s) return <SceneView key={s.id} w={w} s={s} />;
  const f = mine.find((x) => x.id === query.get("f")) ?? mine[0];
  const p = who && f ? (peopleOf(w, f).find((x) => x.key === who) ?? personOf(w, f, who)) : null;
  if (p) return <PersonView key={`${f.id}/${p.key}`} w={w} f={f} p={p} many={mine.length > 1} />;
  return <People w={w} mine={mine} />;
}

// ---------- everybody ----------

/** Somebody who wants a word: who, the first thing they'd say, and a chair. */
export function TalkBeat({ w, s, quiet }: { w: World; s: Scene; /** Not the first thing on the page: its button leaves that to the one that is. */ quiet?: boolean }) {
  const p = partyTo(w, s);
  if (!p) return null;
  const first = teaser(w, s);
  const ch = chapterOf(s);
  return (
    <article className="beat">
      <Oct initials={p.initials} color={p.color} />
      <div>
        <p className="beat-who"><b>{p.name}</b> {ch ? `${ch.title}, part ${ch.n}` : aboutOf(w, s)}</p>
        {first && <p className="beat-say">{first}</p>}
        {s.until !== undefined && <p className="beat-facts">They'll wait {s.until <= w.day ? "until tonight" : s.until === w.day + 1 ? "until tomorrow" : `until ${fmtDate(s.until, { year: false, dow: true })}`}</p>}
      </div>
      <div className="row beat-acts">
        <button className={`btn${quiet ? "" : " primary"}`} onClick={() => sitDown(w, s.id)}>Sit down</button>
      </div>
    </article>
  );
}

/** A person's name or role inside a sentence: "your head coach", "the matchmaker", "Rama Anggara". */
const inside = (name: string) => name.replace(/^(The|Your) /, (x) => x.toLowerCase());

function titleOf(list: Person[]): string {
  if (!list.length) return "Nobody is waiting";
  const names = [...new Set(list.map((p) => p.call))];
  if (names.length === 1) return `${names[0]} wants a word`;
  if (names.length === 2) return `${names[0]} and ${inside(names[1])} want a word`;
  return `${names.length} people want a word`;
}

function People({ w, mine }: { w: World; mine: Fighter[] }) {
  const agency = w.career.mode === "manager";
  const waiting = waitingOf(w);
  const under = openScenes(w).filter((s) => s.until === undefined && !s.done);
  const who = waiting.map((s) => partyTo(w, s)).filter((p): p is Person => !!p);
  const many = mine.length > 1;
  // An agency's people: its clients first, then the matchmakers, once each.
  const seen = new Set<string>();
  const all = mine
    .flatMap((f) => peopleOf(w, f).map((p) => ({ f, p })))
    .filter(({ p }) => (p.who === "matchmaker" && agency ? !seen.has(p.key) && !!seen.add(p.key) : true))
    .sort((a, b) => (agency ? Number(a.p.who !== "client") - Number(b.p.who !== "client") : 0));
  const ids = new Set(mine.map((f) => f.id));
  const tales = (w.career.talks?.arcs ?? []).filter((a) => a.log.length && (ids.has(a.fighter) || !mine.length)).sort((a, b) => Number(!!a.end) - Number(!!b.end) || (b.day ?? b.start) - (a.day ?? a.start));
  const vows = mine.flatMap((f) => openVows(w, f)).sort((a, b) => a.due - b.due);
  const past = (w.career.talks?.past ?? []).slice(0, 14);
  return (
    <>
      <Band
        eyebrow={agency ? "Your clients and the people who book them" : "The people in your career"}
        title={titleOf(who)}
        right={who.length ? <div className="stage-octs">{[...new Map(who.map((p) => [p.key, p])).values()].slice(0, 4).map((p) => <Oct key={p.key} initials={p.initials} color={p.color} size="lg" />)}</div> : undefined}
        sub={waiting.length ? "They have their own reasons, and they remember what you say. Nothing waits on it: the days go on either way." : mine.length ? "Go to somebody yourself. They answer, they remember it, and how they stand with you is worth something every week." : "There's nobody here until you have a fighter."}
      />
      <div className="wrap page-body">
        <div className="grid">
          <div className="c8 stack">
            {(under.length > 0 || waiting.length > 0) && (
              <Panel title="They want a word" hint={waiting.length > 1 ? `${waiting.length} waiting` : undefined} className="accent">
                {under.map((s) => {
                  const p = partyTo(w, s);
                  return p ? (
                    <article className="beat" key={s.id}>
                      <Oct initials={p.initials} color={p.color} />
                      <div>
                        <p className="beat-who"><b>{p.name}</b> You were in the middle of it</p>
                        <p className="beat-say">{[...s.log].reverse().find((l) => l.by === "them")?.text ?? aboutOf(w, s)}</p>
                        <Link className="btn primary" to={`/talk/${s.id}`}>Go on</Link>
                      </div>
                    </article>
                  ) : null;
                })}
                {waiting.map((s) => <TalkBeat key={s.id} w={w} s={s} />)}
              </Panel>
            )}
            <Panel title={agency ? "Clients and matchmakers" : "Your people"} hint={all.length ? "Press one to talk" : undefined}>
              {!all.length && <Empty title="Nobody yet">{agency ? "Sign a client and they're here, with the matchmaker who books them." : "Start a career with a fighter and the people come with it."}</Empty>}
              <div className="folks">
                {all.map(({ f, p }) => <Folk key={`${f.id}/${p.key}`} w={w} f={f} p={p} to={talkTo(f, p, many)} wants={waiting.some((s) => s.who === p.key && s.fighter === f.id)} />)}
              </div>
            </Panel>
          </div>
          <div className="c4 stack">
            {vows.length > 0 && (
              <Panel title="You said you would">
                <ul className="vows">
                  {vows.map((v) => {
                    const p = personOf(w, w.fighters[v.fighter], v.who);
                    return (
                      <li key={`${v.fighter}${v.id}`}>
                        <b>{v.text.charAt(0).toUpperCase() + v.text.slice(1)}</b>
                        <span>To {p ? inside(p.call) : "somebody"}{many ? `, about ${w.fighters[v.fighter].surname}` : ""}, {deadlineText(w, v.due)}</span>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            )}
            <Panel title="Stories" hint={tales.length ? undefined : "None yet"}>
              {!tales.length && <Empty title="Something always starts">{agency ? "A lunch with another agent, two of your own at the same weight. It comes on its own, over months." : "A kid who trains at the back, a shop with your name on it, a knee. They come on their own, a chapter at a time, over months."}</Empty>}
              {tales.map((a) => (
                <article className="tale" key={`${a.fighter}${a.id}`}>
                  <h4>{taleOf(a.id)}</h4>
                  <p className="small dim">{many ? `${w.fighters[a.fighter]?.surname ?? ""} · ` : ""}{a.end ? `Ended ${fmtDate(a.day ?? a.start)}` : "Still going"}</p>
                  <ol>
                    {a.log.map((l, i) => <li key={i}><span>{day(l.day)}</span>{l.text}</li>)}
                  </ol>
                </article>
              ))}
            </Panel>
            {past.length > 0 && (
              <Panel title="Lately">
                {past.map((s) => {
                  const p = partyTo(w, s);
                  const moved = s.sum ?? s.facts.slice(0, 2).map((x) => `${x.k} ${x.v}`).join(" · ");
                  return (
                    <Link key={s.id} to={`/talk/${s.id}`} className="list-row talk-past">
                      <span className="small dim">{day(s.done ?? s.day)}</span>
                      <span><b>{p?.name ?? "Someone you knew"}</b><small>{moved || (chapterOf(s)?.title ?? aboutOf(w, s))}</small></span>
                    </Link>
                  );
                })}
              </Panel>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function Folk({ w, f, p, to, wants }: { w: World; f: Fighter; p: Person; to: string; wants: boolean }) {
  const cool = p.who === "rival";
  const stand = standingLine(w, f, p);
  return (
    <Link to={to} className={`folk${wants ? " wants" : ""}`} aria-label={`Talk to ${inside(p.name)}`}>
      <Oct initials={p.initials} color={p.color} />
      <span className="folk-b">
        <b>{p.name}</b>
        <small>{p.who === "client" ? `${recordText(f)}${f.promo ? "" : ", no promotion"}` : p.role}</small>
        <span className={`tk-bar${cool ? " cool" : p.mood >= 60 ? " good" : p.mood < 38 ? " bad" : ""}`}><i style={{ width: `${Math.max(3, cool ? 100 - p.mood : p.mood)}%` }} /></span>
        <span className="folk-w">{wants ? <em>Wants a word</em> : p.word}</span>
        {(p.note || stand) && <span className="folk-n">{p.note || stand}</span>}
      </span>
    </Link>
  );
}

// ---------- somebody ----------

/** The left of the stage: who it is, how they stand with you, what they remember. */
function WhoSide({ w, f, p, about }: { w: World; f: Fighter; p: Person; about?: string }) {
  const stand = standingLine(w, f, p);
  return (
    <>
      <Oct initials={p.initials} color={p.color} size="lg" />
      <p className="tk-role">{p.role}{about ? ` · ${about}` : ""}</p>
      <SceneName name={p.name} />
      <MoodBar label={MOOD_NAME[p.who]} word={p.word} v={p.who === "rival" ? 100 - p.mood : p.mood} cool={p.who === "rival"} />
      {stand && <p className="tk-stand">{stand}</p>}
      {p.mem.length > 0 && (
        <div className="tk-mem">
          <div className="label">{p.who === "matchmaker" || p.who === "rival" ? "What's been said" : `${p.call} remembers`}</div>
          {p.mem.slice(0, 3).map((m, i) => <p key={i}>{m.text}<span>{fmtDate(m.day)}</span></p>)}
        </div>
      )}
    </>
  );
}

function PersonView({ w, f, p, many }: { w: World; f: Fighter; p: Person; many: boolean }) {
  const wants = waitingOf(w).find((s) => s.who === p.key && s.fighter === f.id);
  const { topics, wait } = topicsFor(w, f, p);
  const adv = adviserOf(w, f);
  const advises = (p.who === "manager" && adv.role === "manager") || (p.who === "coach" && adv.role === "coach") || (p.who === "client" && adv.role === "analyst");
  // The quick questions are answered on the spot: no wait, and nothing moves.
  const [said, setSaid] = useState<SceneLine[]>([]);
  const past = (w.career.talks?.past ?? []).filter((s) => s.who === p.key && s.fighter === f.id);
  const vows = openVows(w, f).filter((v) => v.who === p.key);
  const list: Choice[] = topics.map((t) => ({ key: t.id, text: t.about }));
  const start = (c: Choice) => {
    const s = begin(w, f, p.key, String(c.key));
    changed();
    if (s) go(`/talk/${s.id}`);
  };
  const facts: Fact[] = [...vows.map((v): Fact => ({ k: `You said you would, ${deadlineText(w, v.due)}`, v: v.text })), ...(p.last !== undefined ? [{ k: "You last spoke", v: p.last === w.day ? "Today" : fmtDate(p.last) }] : [])];
  useEscape("/talk");
  return (
    <>
      <SceneStage who={<WhoSide w={w} f={f} p={p} about={many && p.who !== "client" ? fullName(f) : undefined} />} far={<SoFar facts={facts} title="Between you" />}>
        <Transcript
          id={`ask:${f.id}/${p.key}`}
          lines={said}
          live={said.length > 0}
          call={p.call}
          replies={wants ? [] : list}
          onReply={start}
          top={
            wants ? (
              <div className="tk-open">
                <p className="tk-set">{p.call} wants a word{chapterOf(wants) ? `: ${chapterOf(wants)!.title}, part ${chapterOf(wants)!.n}` : ""}.</p>
                <p className="tk-say">{teaser(w, wants)}</p>
                <button className="btn primary lg" onClick={() => sitDown(w, wants.id)}>Sit down</button>
              </div>
            ) : !said.length ? (
              <p className="tk-ask">{list.length ? "What do you want to talk about?" : wait}</p>
            ) : undefined
          }
          foot={
            <>
              {advises && (
                <div className="tk-quick">
                  <div className="label">{p.who === "client" ? "Ask the office about them" : "Quick questions, answered on the spot"}</div>
                  <div className="pills">
                    {QUESTIONS.map((q) => (
                      <button key={q.id} className="pill" onClick={() => { const a = ask(w, f, q.id); setSaid((x) => [...x.filter((l) => l.text !== a.q && l.text !== a.a), { by: "you", text: a.q }, p.who === "client" ? { by: "other", who: "Your analyst", text: a.a } : { by: "them", text: a.a }]); }}>{questionOf(w, f, q.id)}</button>
                    ))}
                  </div>
                </div>
              )}
              <div className="tk-links">
                <Link to="/talk" className="textlink">Your people</Link>
                {p.fighter && <Link to={`/fighter/${p.fighter.id}`} className="textlink">{p.who === "client" ? "Their profile" : `${p.fighter.surname}'s profile`}</Link>}
                {p.who === "rival" && <Link to={`/media/${f.id}`} className="textlink">The rivalry so far</Link>}
                {(p.who === "manager" || p.who === "matchmaker" || p.who === "client") && <Link to={`/contracts/${f.id}`} className="textlink">Contracts and offers</Link>}
                {(p.who === "coach" || p.who === "staff" || p.who === "partner") && (w.career.mode === "manager" ? <Link to={`/training/${f.id}?tab=gym`} className="textlink">The gym</Link> : <Link to={`/team/${f.id}`} className="textlink">The team</Link>)}
                {p.who === "reporter" && <Link to={`/media/${f.id}`} className="textlink">In the press</Link>}
              </div>
            </>
          }
        />
      </SceneStage>
      {(past.length > 0 || p.mem.length > 3) && (
        <div className="wrap page-body">
          <div className="grid">
            {past.length > 0 && (
              <div className={p.mem.length > 3 ? "c6" : "c12"}>
                <Panel title="You've talked about">
                  {past.slice(0, 10).map((s) => (
                    <Link key={s.id} to={`/talk/${s.id}`} className="list-row talk-past">
                      <span className="small dim">{day(s.done ?? s.day)}</span>
                      <span><b>{chapterOf(s) ? `${chapterOf(s)!.title}, part ${chapterOf(s)!.n}` : aboutOf(w, s)}</b><small>{s.sum ?? s.facts.map((x) => `${x.k} ${x.v}`).join(" · ")}</small></span>
                    </Link>
                  ))}
                </Panel>
              </div>
            )}
            {p.mem.length > 3 && (
              <div className={past.length ? "c6" : "c12"}>
                <Panel title={`What ${inside(p.call)} remembers`}>
                  <ul className="mems">{p.mem.map((m, i) => <li key={i} className={m.s === 1 ? "good" : m.s === -1 ? "bad" : ""}>{m.text}<span>{fmtDate(m.day)}</span></li>)}</ul>
                </Panel>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function useEscape(to: string): void {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && forPage(e)) go(to);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [to]);
}

// ---------- a conversation ----------

function SceneView({ w, s }: { w: World; s: Scene }) {
  const f = w.fighters[s.fighter];
  const p = f ? personOf(w, f, s.who) : null;
  // One that was over before it was opened is there to read again, all of it at once.
  const live = useRef(!s.done);
  useEffect(() => {
    if (s.until === undefined || s.done) return;
    sit(w, s.id);
    changed();
  }, [w, s]);
  useEscape("/talk");
  if (!f || !p) return <div className="wrap page-body"><Empty title="They've gone">Whoever this was with isn't in your career any more. <Link to="/talk" className="textlink">Your people</Link></Empty></div>;
  const many = w.career.fighters.length > 1;
  const ch = chapterOf(s);
  const next = waitingOf(w).find((x) => x.id !== s.id);
  const np = next ? partyTo(w, next) : null;
  return (
    <SceneStage who={<WhoSide w={w} f={f} p={p} about={many && p.who !== "client" ? fullName(f) : undefined} />} far={<SoFar facts={s.facts} title={s.done ? "What it changed" : "So far"} none={s.done ? "Nothing that shows. They'll remember it anyway." : undefined} />}>
      <Transcript
        id={s.id}
        lines={s.log}
        live={live.current}
        call={p.call}
        replies={s.replies.map((r) => ({ key: r.i, text: r.text, hint: r.hint }))}
        onReply={(c) => {
          reply(w, s.id, Number(c.key));
          changed();
        }}
        top={
          <p className="tk-top">
            {ch ? <><b>{ch.title}</b> Part {ch.n}</> : <b>{aboutOf(w, s)}</b>}
            <span>{fmtDate(s.day, { year: s.done !== undefined })}</span>
          </p>
        }
        foot={
          s.done ? (
            <div className="tk-end">
              {next && np && <button className="btn primary lg" onClick={() => sitDown(w, next.id)}>{np.call} wants a word too</button>}
              <Link to="/talk" className={`btn lg${next ? "" : " primary"}`}>{live.current ? "Leave it there" : "Your people"}</Link>
              <Link to="/home" className="textlink">Today</Link>
            </div>
          ) : undefined
        }
      />
    </SceneStage>
  );
}
