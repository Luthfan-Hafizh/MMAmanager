// Messages (docs/plans/version-6.md): what it's about in its topic's colour, who writes, what they say,
// and what you can answer. What wants an answer stays on top of the list until it has one; every answer
// shows what it costs and what your team makes of it, on the answer itself; and once it's given, the
// message says what comes of it.

import { habitFor, habitOf, setHabit, type HabitId } from "../../career/habits";
import { useEffect, useState, type ReactNode } from "react";
import type { ContractOffer, Message, World } from "../../model/types";
import { fmtDate } from "../../core/time";
import { countWord } from "../../core/util";
import { answer } from "../../career/actions";
import { adviseContract, adviseInjury } from "../../career/advisor";
import { cantChoose } from "../../career/bank";
import { situation, teamView } from "../../career/eventstory";
import { markOf } from "../../career/guide";
import { openSession, sessionById } from "../../career/media";
import { canAsk } from "../../career/snasks";
import { deadlineOf, deadlineText, decisions, invitations } from "../../career/waiting";
import { agenda, topicOf, TOPIC_NAMES, TOPICS, type Topic } from "../../career/agenda";
import { fullName } from "../../world/core";
import { changed, toast, useWorld } from "../../state/store";
import { AdviceCard, FightOfferView } from "../advice";
import { Choices, Replies, TooDear } from "../choices";
import { Empty, Facts, Seg } from "../components";
import { SignDialog } from "../contractpaper";
import { AskPicker, DeclinePicker } from "../decline";
import { GuideMark } from "../guide";
import { MSG_KIND } from "../messages";
import { go, Link, useVisit } from "../router";
import { Oct } from "../scene";
import { paragraphs, voiceOf } from "../voice";
import { TopicDot, TopicMark, topicVar } from "../topics";
import { useMedia } from "../screen";

/** A big moment gets the stage: belts, results, the turns a life takes, injuries. */
const big = (m: Message) => m.kind === "title" || (m.kind === "result" && !!m.ref) || m.kind === "injury" || (m.kind === "life" && !!m.needs);

/** Messages drawn in the list at a time. */
const LIST_PAGE = 50;

const NONE: string[] = [];

/** Within a day, the fight comes first: the result, then the belt, then the rest as they came. */
function inOrder(list: Message[]): Message[] {
  const at = new Map(list.map((m, i) => [m, i]));
  const rank = (m: Message) => (m.kind === "result" && m.ref ? 0 : m.kind === "title" ? 1 : 2);
  return [...list].sort((a, b) => b.day - a.day || rank(a) - rank(b) || at.get(a)! - at.get(b)!);
}

/** On a phone the list and the message are two pages: the list, and what was opened from it. */
const NARROW = "(max-width: 860px)";

/** What stands open on a message besides its answers: the reasons for a no, or what could be asked for. */
type Open = { id: string; what: "no" | "ask" } | null;

export function Inbox({ id }: { id?: string }) {
  const w = useWorld();
  const narrow = useMedia(NARROW);
  const [filter, setFilter] = useVisit<"all" | "unread" | "past">("inbox.filter", "all");
  const [topic, setTopic] = useVisit<Topic | null>("inbox.topic", null);
  // Earlier careers in this world: filed apart, under their own tab.
  const past = w.inbox.filter((m) => m.past).length;
  const [open, setOpen] = useState<Open>(null);
  // A contract being signed on paper: the offer and the message it came in.
  const [signing, setSigning] = useState<{ o: ContractOffer; msg: string } | null>(null);
  // The message open while the address names none, and what was read since "Unread" was chosen. Both stay
  // until something else is chosen: gone the moment it's read or answered, the next would open in its
  // place, be read in turn, and so on to the end of the list.
  const [held, hold] = useVisit<string | undefined>("inbox.held", undefined, true);
  const [seen, see] = useVisit<string[]>("inbox.seen", NONE);
  // What needs you stays on top until it's answered, the one that runs out soonest first, whatever
  // the filter; the rest is for your information.
  const waiting = decisions(w);
  const wait = filter === "past" ? [] : topic ? waiting.filter((m) => topicOf(m) === topic) : waiting;
  const rest = inOrder(w.inbox.filter((m) => (filter === "past" ? !!m.past : !m.past && !waiting.includes(m) && (filter === "unread" ? !m.read || m.id === (id ?? held) || seen.includes(m.id) : true)) && (!topic || topicOf(m) === topic)));
  // On a phone nothing is open, and so nothing read, until it's chosen.
  const cur = w.inbox.find((m) => m.id === id) ?? (narrow ? undefined : w.inbox.find((m) => m.id === held) ?? wait[0] ?? rest[0]);
  useEffect(() => {
    if (cur && held !== cur.id) hold(cur.id);
  });
  // The newest 50 drawn, 50 more at a time: years of messages made the page slow to open. The
  // one open is always in the list.
  const [pages, setPages] = useVisit("inbox.pages", 1);
  const choose = (v: typeof filter) => {
    hold(undefined);
    see(NONE);
    setPages(1);
    setFilter(v);
  };
  const shownTo = Math.max(pages * LIST_PAGE, (cur ? rest.indexOf(cur) : -1) + 1);
  const older = rest.length - shownTo;
  useEffect(() => {
    if (cur && !cur.read) {
      cur.read = true;
      see((was) => [...was, cur.id]);
      changed();
    }
  }, [cur?.id]);
  // "The same from now on", ticked for this message (career/habits.ts).
  const [keep, setKeep] = useState<string | null>(null);
  const act = (a: string) => {
    if (!cur) return;
    if (cur.kind === "contract" && a === "negotiate") {
      go(cur.ref ? `/contracts/table/${cur.ref}` : `/contracts/${cur.fighter ?? ""}`);
      return;
    }
    if (cur.kind === "contract" && a === "sign" && cur.ref) {
      const o = w.career.contractOffers.find((x) => x.id === cur.ref && x.status === "open");
      if (o) {
        setSigning({ o, msg: cur.id });
        return;
      }
    }
    if (a === "press:go") {
      // The questions are answered in the press room, one at a time.
      const s = openSession(w, cur);
      changed();
      if (s) go(`/media/session/${s.id}`);
      return;
    }
    const chosen = cur.actions?.find((x) => x.id === a);
    const no = chosen ? cantChoose(w, cur, chosen) : null;
    if (no) return toast(no, "bad");
    const habit = keep === cur.id ? habitFor(cur) : undefined;
    const text = answer(w, cur.id, a);
    if (habit?.can.some((x) => x.v === a)) {
      setHabit(w, habit.id, a);
      toast(`${habit.name}: ${habit.can.find((x) => x.v === a)!.label.toLowerCase()}, from now on. Settings has the list.`, "good");
      changed();
      return;
    }
    if (a.startsWith("ask:")) {
      // The matchmaker's reply is the offer now.
      const next = w.inbox.find((m) => m.ref === cur.ref && m.needs && !m.done && m.id !== cur.id);
      toast(text, "info");
      changed();
      if (next) go(`/inbox/${next.id}`);
      return;
    }
    if (text) toast(text, a.startsWith("decline") || a === "reject" || a === "pull-out" ? "info" : "good");
    changed();
  };
  // The decision answered, the next one waiting: one button away.
  const nextUp = waiting.filter((m) => m.id !== cur?.id);
  const pick = (a: { id: string }) => (cur?.kind === "offer" && a.id === "decline" ? setOpen({ id: cur.id, what: "no" }) : act(a.id));
  // Keys 1 to 9 answer the open decision (not while typing, not with a modifier).
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && t.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      if (!cur || !cur.actions || cur.done || (open?.id === cur.id && open.what === "no")) {
        if ((e.key === "n" || e.key === "N") && nextUp.length) go(`/inbox/${nextUp[0].id}`);
        return;
      }
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > cur.actions.length) return;
      e.preventDefault();
      pick(cur.actions[n - 1]);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const markAll = () => {
    for (const m of w.inbox) m.read = true;
    see(NONE);
    changed();
  };
  const row = (m: Message) => {
    const by = deadlineOf(w, m);
    const v = voiceOf(w, m.from, m);
    return (
      <Link key={m.id} to={`/inbox/${m.id}`} className={`mi${cur?.id === m.id ? " on" : ""}${m.read ? "" : " unread"}${m.needs && !m.done ? " asks" : ""}`} aria-current={cur?.id === m.id ? "true" : undefined}>
        <TopicMark topic={topicOf(m)} size="sm" />
        <span className="mi-b">
          <b>{m.subject}</b>
          <small>{v.name}</small>
        </span>
        {by !== undefined ? <span className={`mi-d by${by - w.day <= 1 ? " soon" : ""}`}>{by <= w.day ? "Today" : by === w.day + 1 ? "Tomorrow" : `By ${fmtDate(by, { year: false })}`}</span> : <span className="mi-d">{fmtDate(m.day, { year: false })}</span>}
      </Link>
    );
  };
  const unread = w.inbox.filter((m) => !m.read && !m.past && !waiting.includes(m)).length;
  const first = waiting[0];
  const firstBy = first ? deadlineOf(w, first) : undefined;
  const still = first ? undefined : invitations(w)[0];
  return (
    <>
      {signing && w.fighters[signing.o.fighter] && (
        <SignDialog w={w} f={w.fighters[signing.o.fighter]} offer={signing.o} sign={() => answer(w, signing.msg, "sign") ?? ""} onClose={() => { setSigning(null); changed(); }} />
      )}
      <div className="wrap msgs">
        {!(narrow && cur) && (
          <nav className="msgs-list" data-keep="inbox" aria-label="Messages">
            <header className="msgs-h">
              <h1>{waiting.length ? `${countWord(waiting.length)} ${waiting.length === 1 ? "answer" : "answers"} wanted` : unread ? `${unread} to read` : "All read"}</h1>
              <p>{first ? <>{firstBy !== undefined ? `The first runs out ${deadlineText(w, firstBy).replace(/^by /, "on ")}` : "The days wait for it"}: <Link to={`/inbox/${first.id}`} className="link">{first.subject}</Link></> : still ? <>Nothing has to be answered. Open until {deadlineText(w, still.by!).replace(/^by /, "").replace("today", "tonight")}: <Link to={still.to!} className="link">{still.title}</Link></> : "Nobody waits for an answer."}</p>
              <div className="msgs-tools">
                <Seg value={filter} onChange={choose} options={[{ v: "all", label: "All" }, { v: "unread", label: "Unread" }, ...(past ? [{ v: "past" as const, label: `Earlier careers (${past})` }] : [])]} />
                {unread > 0 && <button className="btn sm ghost" onClick={markAll}>Mark all read</button>}
              </div>
              <div className="msgs-t" role="group" aria-label="Only one topic">
                {TOPICS.map((t) => <button key={t} aria-pressed={topic === t} className={topic === t ? "on" : undefined} style={topicVar(t)} title={topic === t ? "Every topic" : `Only ${TOPIC_NAMES[t].toLowerCase()}`} aria-label={TOPIC_NAMES[t]} onClick={() => { hold(undefined); setTopic(topic === t ? null : t); }}><TopicMark topic={t} size="sm" /></button>)}
              </div>
            </header>
            {wait.length > 0 && <h2>Wants an answer <b>{wait.length}</b></h2>}
            {wait.map(row)}
            {wait.length > 0 && rest.length > 0 && <h2>To read</h2>}
            {rest.length === 0 && !wait.length && <Empty title={filter === "unread" ? "Nothing unread" : topic ? `Nothing on ${TOPIC_NAMES[topic].toLowerCase()}` : "Nothing here"} />}
            {rest.slice(0, shownTo).map(row)}
            {older > 0 && (
              <button className="btn sm msgs-more" onClick={() => setPages(Math.ceil(shownTo / LIST_PAGE) + 1)}>
                {older > LIST_PAGE ? `Show ${LIST_PAGE} more of ${older} older` : `Show ${older} older message${older === 1 ? "" : "s"}`}
              </button>
            )}
          </nav>
        )}
        {(!narrow || cur) && (
          <article className="mr" key={cur?.id ?? "none"} style={cur ? topicVar(topicOf(cur)) : undefined}>
            {narrow && <Link to="/inbox" className="textlink mr-back">All messages</Link>}
            {cur ? <Reading w={w} m={cur} open={open?.id === cur.id ? open.what : null} setOpen={(what) => setOpen(what ? { id: cur.id, what } : null)} act={act} pick={pick} nextUp={nextUp} keep={keep === cur.id} setKeep={(on) => setKeep(on ? cur.id : null)} /> : <Empty title="No messages">What people write to you is read here.</Empty>}
          </article>
        )}
      </div>
    </>
  );
}

/** The answers to a decision, with the guide's ring when it's the step under way. */
const Ringed = ({ at, children }: { at: ReturnType<typeof markOf>; children: ReactNode }) => (at ? <GuideMark at={at}>{children}</GuideMark> : <>{children}</>);

/** A fight just signed: the days that come of it, and the first thing to do about it. */
function Ahead({ w, id }: { w: World; id: string }) {
  const f = w.fighters[id];
  const b = w.bouts[f.booked!];
  const days = agenda(w, w.day + 1, b.day - w.day).filter((x) => !x.small && ["fight", "camp", "press", "body"].includes(x.topic)).slice(0, 6);
  const page = w.career.fighters.length > 1 ? `/fight/${id}` : "/fight";
  return (
    <section className="mr-ahead" aria-label="What comes of it">
      <h3>From here to the night</h3>
      <ol>
        {days.map((x, i) => <li key={i}><TopicDot topic={x.topic} /><b>{fmtDate(x.day, { dow: true, year: false })}</b><span>{x.title}{x.line && !x.big ? `: ${x.line.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : ""}</span></li>)}
      </ol>
      <div className="row">
        <Link to={`${page}?tab=camp`} className="btn primary">Set up the camp</Link>
        <Link to={`${page}?tab=opponent`} className="btn">What we know of {w.fighters[b.a === id ? b.b : b.a]?.surname}</Link>
      </div>
    </section>
  );
}

/** What an open offer's own sheet says already: said once is enough. */
const ON_SHEET = new Set(["Weight", "Your rank there", "Purse", "Answer by", "The cut", "Rounds"]);

/** One message: who and what on top, their words, the facts, and the answers. */
function Reading({ w, m, open, setOpen, act, pick, nextUp, keep, setKeep }: { keep: boolean; setKeep: (on: boolean) => void; w: World; m: Message; open: "no" | "ask" | null; setOpen: (o: "no" | "ask" | null) => void; act: (a: string) => void; pick: (a: { id: string }) => void; nextUp: Message[] }) {
  // The guided first camp marks the message it's at (career/guide.ts).
  const mark = markOf(w, m);
  const v = voiceOf(w, m.from, m);
  const f = m.fighter ? w.fighters[m.fighter] : undefined;
  const wants = !!m.actions && !m.done;
  const habit = wants ? habitFor(m) : undefined;
  const by = deadlineOf(w, m);
  const agency = w.career.mode === "manager";
  const offer = m.kind === "offer" && m.ref ? w.career.fightOffers.find((x) => x.id === m.ref) : undefined;
  const live = offer && offer.status === "open" && !m.done ? offer : undefined;
  const deal = m.kind === "contract" && m.ref && !m.done ? w.career.contractOffers.find((x) => x.id === m.ref && x.status === "open") : undefined;
  const session = m.data?.session ? sessionById(w, String(m.data.session)) : undefined;
  const injury = m.kind === "injury" && f && m.needs && wants ? adviseInjury(w, f, m.actions!.map((x) => x.id), m.ref) : null;
  const tv = wants ? teamView(w, m) : null;
  // Every answer with its price and the team's word on it, or a plain row of buttons.
  const told = wants && (m.actions!.some((a) => a.hint) || m.kind === "life");
  // A fight a standing order said yes to is a question about the terms: they're open from the start.
  const asking = !!live && (open === "ask" || (!!live.yes && open !== "no")) && canAsk(w, live);
  const stage = big(m);
  const facts = live ? m.facts?.filter((x) => !ON_SHEET.has(x.k)) : m.facts;
  // The answers come straight after the words: what led to it and where you stand are read under them.
  const why = m.data?.why && <p className="mr-why"><b>Why now</b> {String(m.data.why)}</p>;
  return (
    <>
      <header className={`mr-h${stage && m.kind === "title" ? " gold" : ""}`}>
        <Oct initials={v.initials} color={v.color} />
        <div>
          <p className="mr-who">
            <b>{v.name}</b>
            <span>{fmtDate(m.day, { dow: true })}</span>
            {f && <Link to={`/fighter/${f.id}`} className="link">{fullName(f)}</Link>}
            {m.past && <span className="badge">{m.past}</span>}
          </p>
          <h2>{m.subject}</h2>
          {by !== undefined && <p className={`mr-by${m.needs && by - w.day <= 1 ? " soon" : ""}`}>Answer {deadlineText(w, by)}{wants && m.actions!.length > 1 && <span className="mr-keys"> · keys 1 to {Math.min(9, m.actions!.length)} answer</span>}</p>}
        </div>
        <span className="mr-topic"><TopicDot topic={topicOf(m)} />{m.needs && !m.done ? "Wants an answer" : MSG_KIND[m.kind]}</span>
      </header>
      <div className="mr-say">{paragraphs(m.body).map((p, i) => <p key={i}>{p}</p>)}</div>
      {!told && why}
      {facts && facts.length > 0 && <Ringed at={mark === "purse" ? "purse" : null}><Facts facts={facts} /></Ringed>}
      {session && (
        <p className="notice">
          {session.done ? (session.skipped ? "Skipped." : session.summary) : `${session.questions.filter((q) => q.picked !== undefined).length} of ${session.questions.length} questions answered.`}{" "}
          <Link to={`/media/session/${session.id}`} className="textlink">{session.done ? "See it" : "Back to the press room"}</Link>
        </p>
      )}
      {live && w.fighters[live.fighter] && <FightOfferView w={w} o={live} f={w.fighters[live.fighter]} />}
      {injury && <AdviceCard a={injury} />}
      {deal && w.fighters[deal.fighter] && <AdviceCard a={adviseContract(w, w.fighters[deal.fighter], deal)} />}
      {live && wants && open === "no" && <DeclinePicker w={w} o={live} onCancel={() => setOpen(null)} onPick={(r) => { setOpen(null); act(`decline:${r}`); }} />}
      {live && wants && asking && <AskPicker w={w} o={live} onCancel={live.yes ? undefined : () => setOpen(null)} onPick={(k) => { setOpen(null); act(`ask:${k}`); }} />}
      {wants && open !== "no" && (
        <Ringed at={mark === "purse" ? null : mark}>
          {told ? (
            <Replies w={w} m={m} onPick={pick} view={tv} />
          ) : (
            <div className="mr-bar">
              <Choices w={w} m={m} onPick={pick} keys />
              {live && !live.yes && open !== "ask" && canAsk(w, live) && <button className="btn" onClick={() => setOpen("ask")}>Ask for…</button>}
              {offer && <Link to={`/fighter/${offer.opp}`} className="textlink">Scout the opponent</Link>}
              {m.kind === "contract" && m.data?.first && w.fighters[String(m.data.first)] && <Link to={`/fighter/${m.data.first}`} className="textlink">Scout {w.fighters[String(m.data.first)].surname}</Link>}
            </div>
          )}
          <TooDear w={w} m={m} />
          {habit && (
            <label className="mr-keep">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
              <span>The same answer from now on <i>{habit.id === "media" ? "Any but the questions one by one: those are yours each time." : "It won't be asked again. Settings has the list."}</i></span>
            </label>
          )}
        </Ringed>
      )}
      {told && why}
      {m.kind === "life" && m.needs && !m.done && f && (
        <dl className="mr-sit" aria-label={agency ? `Where ${f.surname} stands` : "Where you stand"}>
          <dt>{agency ? `Where ${f.surname} stands` : "Where you stand"}</dt>
          {situation(w, f).map((x) => <dd key={x.k} className={x.tone}><i>{x.k}</i> {x.v}</dd>)}
        </dl>
      )}
      {m.outcome && (
        <div className="mr-out">
          {m.outcome.pick && <p className="tk-you">{m.outcome.pick}</p>}
          {m.outcome.facts.length > 0 ? <Facts facts={m.outcome.facts} /> : <p className="small dim">Nothing in the numbers moved.</p>}
        </div>
      )}
      {m.done && <p className="mr-done">{m.done}</p>}
      {m.habit && (
        <p className="mr-always">
          Answered the way you always answer it.{" "}
          {habitOf(w, m.habit as HabitId) && <button className="textlink" onClick={() => { setHabit(w, m.habit as HabitId, null); toast("You'll be asked next time.", "good"); changed(); }}>Ask me next time</button>}
        </p>
      )}
      {m.done && offer?.status === "accepted" && f?.booked && w.bouts[f.booked]?.status === "booked" && <Ahead w={w} id={f.id} />}
      <div className="row mr-more">
        {m.data?.away && <Link to={`/away/${m.id}`} className="btn primary">See the summary</Link>}
        {m.kind === "camp" && m.ref && m.fighter && w.bouts[m.ref]?.status === "booked" && w.career.fighters.includes(m.fighter) && <Link to={`/fight/${m.fighter}?tab=camp`} className={`btn${m.stop ? " primary" : ""}`}>Open the fight camp</Link>}
        {m.kind === "result" && m.ref && w.bouts[m.ref] && <Link to={`/event/${w.bouts[m.ref].ev}`} className="btn">See the card</Link>}
        {(m.done || !m.needs) && nextUp.length > 0 && (
          <button className="btn primary" onClick={() => go(`/inbox/${nextUp[0].id}`)}>{nextUp.length === 1 ? "One more wants an answer" : `${nextUp.length} more want an answer`} <kbd className="key-hint tail">N</kbd></button>
        )}
      </div>
    </>
  );
}
