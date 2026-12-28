// The people of a career (docs/plans/version-6.md): who wants a word, who there is to talk to, how they
// stand with you and what they'd like of you, the stories under way, what you said you would do. And a
// conversation itself, one line and one answer at a time, with what each answer would do on it and
// time for more than one thing. What they say and what it does is story/engine.ts; how it looks is
// ui/scene.tsx.

import { useEffect, useMemo, useRef, useState } from "react";
import type { Fighter, World } from "../../model/types";
import { fmtDate } from "../../core/time";
import { adviserOf, ask, QUESTIONS, questionOf } from "../../career/advisor";
import { deadlineText } from "../../career/waiting";
import { fullName, recordText } from "../../world/core";
import { aboutOf, begin, chapterOf, hush, openScenes, openVows, peopleOf, personOf, reply, sceneById, sit, taleOf, talkers, teaser, topicsFor } from "../../story/engine";
import { lookAhead } from "../../story/look";
import { openWants, wantOf } from "../../story/wants";
import { hashString } from "../../core/rng";
import { plural } from "../../core/util";
import { standingLine } from "../../story/standing";
import type { Person, Scene, SceneLine } from "../../story/types";
import { changed, useWorld, toast } from "../../state/store";
import { go, Link, useRoute } from "../router";
import { Empty, Panel, Thirds } from "../components";
import { Icons } from "../icons";
import { forPage, lightOf, MoodBar, Oct, SceneName, SceneStage, SideBox, SoFar, talkFx, Transcript, type Choice } from "../scene";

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

const spoke = (w: World, d: number | undefined): string => (d === undefined ? "You haven't talked yet" : d >= w.day ? "You talked today" : w.day - d < 14 ? `You talked ${plural(w.day - d, "day")} ago` : w.day - d < 70 ? `You talked ${plural(Math.round((w.day - d) / 7), "week")} ago` : `Not since ${fmtDate(d, { year: w.day - d > 300 })}`);

function People({ w, mine }: { w: World; mine: Fighter[] }) {
  const agency = w.career.mode === "manager";
  const waiting = waitingOf(w);
  const under = openScenes(w).filter((s) => s.until === undefined && !s.done);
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
  const wants = openWants(w).sort((a, b) => a.due - b.due);
  const past = (w.career.talks?.past ?? []).slice(0, 10);
  const lately = past.length > 0 && (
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
  );
  const stories = (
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
  );
  return (
    <Thirds
      className="ppl"
      cols={[
        <>
          <Panel title="They want a word" hint={under.length + waiting.length ? `${under.length + waiting.length} waiting` : undefined} keep>
            {!under.length && !waiting.length && <Empty title="Nobody is waiting">{mine.length ? "They come when there's a reason to. Go to somebody yourself: they answer, they remember it, and how they stand with you is worth something every week." : "There's nobody here until you have a fighter."}</Empty>}
            {under.map((s) => {
              const p = partyTo(w, s);
              return p ? (
                <article className="beat" key={s.id}>
                  <Oct initials={p.initials} color={p.color} />
                  <div>
                    <p className="beat-who"><b>{p.name}</b> You were in the middle of it</p>
                    <p className="beat-say">{[...s.log].reverse().find((l) => l.by === "them")?.text ?? aboutOf(w, s)}</p>
                  </div>
                  <div className="row beat-acts"><Link className="btn primary" to={`/talk/${s.id}`}>Go on</Link></div>
                </article>
              ) : null;
            })}
            {waiting.map((s, i) => <TalkBeat key={s.id} w={w} s={s} quiet={i > 0 || under.length > 0} />)}
          </Panel>
          {lately}
        </>,
        <Panel key="folks" title={agency ? "Clients and matchmakers" : "Your people"} hint={all.length ? "Press one to talk" : undefined} keep>
          {!all.length && <Empty title="Nobody yet">{agency ? "Sign a client and they're here, with the matchmaker who books them." : "Start a career with a fighter and the people come with it."}</Empty>}
          <div className="folks">
            {all.map(({ f, p }) => <Folk key={`${f.id}/${p.key}`} w={w} f={f} p={p} to={talkTo(f, p, many)} wants={waiting.some((s) => s.who === p.key && s.fighter === f.id)} />)}
          </div>
        </Panel>,
        <>
          <Panel title="What they'd like of you" hint={wants.length ? undefined : "Nothing now"}>
            {!wants.length && <Empty title="Nobody has asked for anything">Now and then somebody does. Nothing waits on it; but it's seen when you do it, and when you don't.</Empty>}
            <ul className="vows">
              {wants.map((x) => {
                const p = personOf(w, w.fighters[x.fighter], x.who);
                return p ? (
                  <li key={`${x.fighter}${x.who}${x.id}`}>
                    <b>{x.text}</b>
                    <span>{p.name}{many ? `, about ${w.fighters[x.fighter].surname}` : ""}, {deadlineText(w, x.due)}</span>
                    <span>{x.to ? <Link to={x.to} className="textlink">{x.how}</Link> : x.how}</span>
                  </li>
                ) : null;
              })}
            </ul>
          </Panel>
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
          {stories}
        </>,
      ]}
      floats={[]}
    />
  );
}

/** Five marks, as beside a conversation. */
const Pips = ({ v, cool }: { v: number; cool?: boolean }) => <span className={`tk-pips${cool ? " cool" : v >= 60 ? " good" : v < 38 ? " bad" : ""}`} aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i}><u style={{ width: `${Math.max(0, Math.min(100, (Math.max(3, v) - i * 20) * 5))}%` }} /></i>)}</span>;

function Folk({ w, f, p, to, wants }: { w: World; f: Fighter; p: Person; to: string; wants: boolean }) {
  const cool = p.who === "rival";
  const stand = standingLine(w, f, p);
  const want = wantOf(w, f, p.key);
  return (
    <Link to={to} className={`folk${wants ? " wants" : ""}`} aria-label={`Talk to ${inside(p.name)}`}>
      <Oct initials={p.initials} color={p.color} />
      <span className="folk-b">
        <b>{p.name}</b>
        <small>{p.who === "client" ? `${recordText(f)}${f.promo ? "" : ", no promotion"}` : p.role}</small>
        <span className="folk-m"><Pips v={cool ? 100 - p.mood : p.mood} cool={cool} /><em>{p.word}</em></span>
        <span className="folk-n">{want ? <><i>Would like</i> {want.text}</> : stand || p.note || spoke(w, p.last)}</span>
      </span>
      {wants && <span className="folk-w" title="Wants a word"><Icons.chat /></span>}
    </Link>
  );
}

// ---------- somebody ----------

/** What the last answer did, in a word or two: the look on a face. */
const LOOKS: { [k in "up2" | "up" | "down" | "down2"]: string[] } = {
  up2: ["that landed", "didn't expect that", "smiles at that", "sits back, pleased"],
  up: ["likes that", "nods", "glad you said it"],
  down: ["a raised eyebrow", "doesn't like that", "looks away"],
  down2: ["that hurt", "goes quiet", "won't forget that"],
};
function reactOf(s: Scene): { up: boolean; text: string } | undefined {
  const d = s.moved?.d ?? 0;
  if (Math.abs(d) < 0.5) return undefined;
  const list = LOOKS[d >= 3.5 ? "up2" : d > 0 ? "up" : d <= -3.5 ? "down2" : "down"];
  return { up: d > 0, text: list[hashString(`${s.id}:${s.moved!.n}`) % list.length] };
}

/** The top of the stage: who it is and how they stand with you. */
function Who({ p, about, react }: { p: Person; about?: string; react?: { up: boolean; text: string } }) {
  return (
    <>
      <Oct initials={p.initials} color={p.color} size="lg" />
      <p className="tk-role">{p.role}{about ? ` · ${about}` : ""}</p>
      <SceneName name={p.name} />
      <MoodBar label={MOOD_NAME[p.who]} word={p.word} v={p.who === "rival" ? 100 - p.mood : p.mood} cool={p.who === "rival"} react={react} />
    </>
  );
}

/** Beside it: what they'd like, what they remember, what you said you'd do, what it's worth. */
function Beside({ w, f, p }: { w: World; f: Fighter; p: Person }) {
  const want = wantOf(w, f, p.key);
  const vows = openVows(w, f).filter((v) => v.who === p.key);
  const stand = standingLine(w, f, p);
  const [all, setAll] = useState(false);
  const mem = all ? p.mem : p.mem.slice(0, 4);
  return (
    <>
      {want && (
        <SideBox title={`What ${inside(p.call)} would like`}>
          <p className="tk-stand">{want.text}</p>
          <p className="tk-how">{want.to && !want.to.startsWith("/talk") ? <Link to={want.to} className="textlink">{want.how}</Link> : want.how}, {deadlineText(w, want.due)}</p>
        </SideBox>
      )}
      {p.mem.length > 0 && (
        <SideBox title={p.who === "matchmaker" || p.who === "rival" ? "What's been said" : `${p.call} remembers`}>
          <ul className="tk-mem">{mem.map((m, i) => <li key={i} className={m.s === 1 ? "good" : m.s === -1 ? "bad" : ""}><span>{m.text}</span><time>{fmtDate(m.day, { year: w.day - m.day > 300 })}</time></li>)}</ul>
          {p.mem.length > 4 && !all && <button className="textlink" onClick={() => setAll(true)}>{p.mem.length - 4} more</button>}
        </SideBox>
      )}
      {vows.length > 0 && (
        <SideBox title="Your word">
          <ul className="tk-mem">{vows.map((v) => <li key={v.id} className="vow"><span>{v.text.charAt(0).toUpperCase() + v.text.slice(1)}</span><time>{deadlineText(w, v.due)}</time></li>)}</ul>
        </SideBox>
      )}
      {stand && <SideBox title="What it's worth"><p className="tk-stand">{stand}</p></SideBox>}
    </>
  );
}

/** How much time is left for things to talk about, as marks. */
const Time = ({ left, of }: { left: number; of: number }) => (of > 1 ? <span className="tk-time" title={`Time for ${plural(left, "more thing")} today`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < left ? "on" : undefined} />)}</span> : null);

function PersonView({ w, f, p, many }: { w: World; f: Fighter; p: Person; many: boolean }) {
  const wants = waitingOf(w).find((s) => s.who === p.key && s.fighter === f.id);
  const { topics, wait, left, of } = topicsFor(w, f, p);
  const adv = adviserOf(w, f);
  const advises = (p.who === "manager" && adv.role === "manager") || (p.who === "coach" && adv.role === "coach") || (p.who === "client" && adv.role === "analyst");
  // The quick questions are answered on the spot: no wait, and nothing moves.
  const [said, setSaid] = useState<SceneLine[]>([]);
  const past = (w.career.talks?.past ?? []).filter((s) => s.who === p.key && s.fighter === f.id);
  const list: Choice[] = topics.map((t) => ({ key: t.id, text: t.about }));
  const start = (c: Choice) => {
    const s = begin(w, f, p.key, String(c.key));
    changed();
    if (s) go(`/talk/${s.id}`);
  };
  useEscape("/talk");
  return (
    <>
      <SceneStage light={lightOf(p.who === "family" || p.who === "matchmaker" || p.who === "manager" ? "phone" : p.who === "reporter" ? "press" : "")} who={<Who p={p} about={many && p.who !== "client" ? fullName(f) : undefined} />} side={<Beside w={w} f={f} p={p} />}>
        <Transcript
          id={`ask:${f.id}/${p.key}`}
          lines={said}
          live={said.length > 0}
          call={p.call}
          replies={wants ? [] : list}
          onReply={start}
          top={<p className="tk-top"><b>{wants ? "Wants a word" : "You go to them"}</b><span>{spoke(w, p.last)}{!wants && list.length > 0 && <Time left={left} of={of} />}</span></p>}
          lead={
            wants ? (
              <div className="tk-open">
                {chapterOf(wants) && <p className="tk-set">{chapterOf(wants)!.title}, part {chapterOf(wants)!.n}</p>}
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
                  <p>{p.who === "client" ? "Ask the office about them" : "Quick questions, answered on the spot"}</p>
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
      {past.length > 0 && (
        <div className="wrap page-body">
          <Panel title="You've talked about">
            <div className="cards-2">
              {past.slice(0, 10).map((s) => (
                <Link key={s.id} to={`/talk/${s.id}`} className="list-row talk-past">
                  <span className="small dim">{day(s.done ?? s.day)}</span>
                  <span><b>{chapterOf(s) ? `${chapterOf(s)!.title}, part ${chapterOf(s)!.n}` : aboutOf(w, s)}</b><small>{s.sum ?? s.facts.map((x) => `${x.k} ${x.v}`).join(" · ")}</small></span>
                </Link>
              ))}
            </div>
          </Panel>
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

/** The place a scene opens on is its first line, when nobody says it. */
const placeOf = (s: Scene): string | undefined => (s.log[0]?.by === "scene" ? s.log[0].text : undefined);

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
  // What each answer would do: worked out once for each thing said (story/look.ts).
  const shows = talkFx();
  const fx = useMemo(() => (s.done || !shows ? [] : s.replies.map((r) => lookAhead(w, s.id, r.i))), [w, s, s.log.length, s.done, shows]);
  useEscape("/talk");
  if (!f || !p) return <div className="wrap page-body"><Empty title="They've gone">Whoever this was with isn't in your career any more. <Link to="/talk" className="textlink">Your people</Link></Empty></div>;
  const many = w.career.fighters.length > 1;
  const ch = chapterOf(s);
  const next = waitingOf(w).find((x) => x.id !== s.id);
  const np = next ? partyTo(w, next) : null;
  const place = placeOf(s);
  // The place is on top of the stage: it isn't said again as the first line.
  const short = !!place && place.length <= 78;
  // Over: there may be time for something else, while you're here.
  const more = s.done !== undefined && live.current ? topicsFor(w, f, p) : null;
  const quiet = !s.done && s.replies.length > 1 && !s.replies.some((r) => r.tone === "quiet");
  return (
    <SceneStage
      light={lightOf(place)}
      who={<Who p={p} about={many && p.who !== "client" ? fullName(f) : undefined} react={reactOf(s)} />}
      far={s.facts.length > 0 || s.done !== undefined ? <SoFar facts={s.facts} title={s.done !== undefined ? "What it changed" : "So far"} none={s.done !== undefined ? "Nothing that shows. They'll remember it anyway." : undefined} /> : undefined}
      side={<Beside w={w} f={f} p={p} />}
    >
      <Transcript
        id={s.id}
        lines={short ? s.log.slice(1) : s.log}
        live={live.current}
        call={p.call}
        replies={more?.topics.length ? more.topics.map((t) => ({ key: t.id, text: t.about })) : s.replies.map((r, i) => ({ key: r.i, text: r.text, hint: r.hint, tone: r.tone, risk: r.risk, fx: fx[i] }))}
        onReply={(c) => {
          if (more) {
            const n = begin(w, f, p.key, String(c.key));
            changed();
            if (n) go(`/talk/${n.id}`);
            return;
          }
          reply(w, s.id, Number(c.key));
          changed();
        }}
        ask={more?.topics.length ? <>Anything else, while you're here?<Time left={more.left} of={more.of} /></> : undefined}
        top={
          <p className="tk-top">
            <b>{short ? place!.replace(/\.$/, "") : ch ? ch.title : aboutOf(w, s)}</b>
            <span>{short || ch ? `${ch ? `${ch.title}, part ${ch.n}` : aboutOf(w, s)} · ` : ""}{fmtDate(s.day, { year: s.done !== undefined && w.day - s.day > 300 })}</span>
          </p>
        }
        foot={
          s.done !== undefined ? (
            <div className="tk-end">
              {next && np && <button className="btn primary lg" onClick={() => sitDown(w, next.id)}>{np.call} wants a word too</button>}
              <Link to="/talk" className={`btn lg${next ? "" : " primary"}`}>{live.current ? "Leave it there" : "Your people"}</Link>
              <Link to="/home" className="textlink">Today</Link>
            </div>
          ) : quiet ? (
            <div className="tk-links">
              <button className="textlink" onClick={() => { hush(w, s.id); changed(); }}>Say nothing, and let the silence do it</button>
              <span className="small">Keys 1 to {s.replies.length}</span>
            </div>
          ) : undefined
        }
      />
    </SceneStage>
  );
}
