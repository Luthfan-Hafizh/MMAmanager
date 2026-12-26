// Fight week: what comes next and the question that waits, answered on the stage; under it the week as
// one line of days, each step keeping what came of it: the quote, the two weights either side of the
// limit, the stare-down. Beside it, how to walk out and who judges.

import type { ReactNode } from "react";
import type { Bout, Fighter, Message, World } from "../../model/types";
import { DOW, fmtDate, fmtShort, MONTHS, ymd } from "../../core/time";
import { capital, lowerStart, plural } from "../../core/util";
import { DIVISIONS } from "../../data/divisions";
import { PROMOTIONS } from "../../data/promotions";
import { answer } from "../../career/actions";
import { crowdFor, setWalkout, walkoutOf, WALKOUTS } from "../../career/broadcast";
import { wordsFor } from "../../career/clientwords";
import { TONES, type Tone } from "../../career/fightweek";
import { markOf } from "../../career/guide";
import { openSession } from "../../career/media";
import { awayText, boutLimit, limitText, noCut } from "../../career/shortnotice";
import { openAir, weatherFor, weatherWords } from "../../career/weather";
import { judgeLetter, namedOfficials, refHabit } from "../../world/officials";
import { billNo } from "../../world/stories";
import { changed, toast } from "../../state/store";
import { Fig } from "../art";
import { Replies, TooDear } from "../choices";
import { Panel } from "../components";
import { GuideMark } from "../guide";
import { JUDGE_LEAN } from "../report";
import { go, Link } from "../router";
import { NextUp, Stage, type StageText } from "../stage";
import { opening, voiceOf } from "../voice";
import type { FightTabProps } from "./opponent";

type State = "done" | "now" | "later";

/** What each did on the stage: yours, then the other's answer to it. */
const FACEOFF: Record<string, [string, string]> = {
  stare: ["Stared them down", "stared back"],
  respect: ["Shook hands", "offered a hand"],
  talk: ["Talked in their ear", "had something to say"],
  shove: ["Shoved them", "came with a shove"],
};
/** How the other one took media day. */
const TOLD: Record<Tone, string> = { respect: "was respectful", confident: "called the win", trash: "talked trash", skip: "stayed away" };

const CROWD = { home: "A home crowd", warm: "A warm crowd", cold: "Nobody's crowd", hostile: "A crowd against you" } as const;

/** Fight week's messages about this fight, the ones still open among them. */
const mail = (w: World, f: Fighter, b: Bout) => w.inbox.filter((m) => m.ref === b.id && m.fighter === f.id && !m.past);
const open = (m?: Message) => !!m && !!m.needs && !m.done;

/** The question of fight week that waits on you, if one does: media day, the scale, the face-off, the forecast. */
export function weekWaits(w: World, f: Fighter, b: Bout): Message | undefined {
  return mail(w, f, b).find((m) => open(m) && (m.kind === "media" || m.kind === "weighin" || (m.kind === "camp" && !!m.data?.sky)));
}

/** An answer given on the stage: the press room opens, the rest is said and done. */
export function pick(w: World, m: Message, a: string): void {
  if (a === "press:go") {
    const s = openSession(w, m);
    changed();
    if (s) go(`/media/session/${s.id}`);
    return;
  }
  const text = answer(w, m.id, a);
  if (text) toast(text, a.endsWith(":skip") || a.endsWith(":shove") ? "info" : "good");
  changed();
}

/** The waiting question, on the other tabs' stages: what it's about, and the way to it. */
export function WeekAsks({ m, onOpen }: { m: Message; onOpen: () => void }) {
  return (
    <NextUp k="Fight week" title={m.subject} acts={<button className="btn primary" onClick={onOpen}>Answer it</button>}>
      <p>{opening(m.body, 150)}</p>
    </NextUp>
  );
}

/** On fight week's own page the one who asks has the stage, and the answers stand beside the words. */
function Answers({ w, m }: { w: World; m: Message }) {
  const at = markOf(w, m);
  const answers = <Replies w={w} m={m} onPick={(a) => pick(w, m, a.id)} />;
  return (
    <aside className="wt-ask">
      {at ? <GuideMark at={at}>{answers}</GuideMark> : answers}
      <TooDear w={w} m={m} />
    </aside>
  );
}

/** The press room's best line from media day: the answer the room heard. */
function quoteOf(w: World, f: Fighter, b: Bout): string | null {
  const s = w.career.media?.find((x) => x.bout === b.id && x.fighter === f.id && x.kind === "mediaday" && x.done && !x.skipped);
  if (!s) return null;
  const picked = s.questions.filter((q) => q.picked !== undefined && !q.answers[q.picked].act);
  const q = picked.find((x) => x.answers[x.picked!].callout) ?? picked[picked.length - 1];
  return q ? q.answers[q.picked!].text : null;
}

/** Who runs the fight: the referee and what they're known for, and what each judge scores. */
export function Officials({ w, b }: { w: World; b: Bout }) {
  const off = namedOfficials(w, b);
  if (!off) return null;
  return (
    <dl className="wt-off">
      <div><dt>Referee</dt><dd><b>{off.ref.name}</b>{capital(refHabit(off.ref))}.</dd></div>
      {off.judges.map((j, i) => {
        const k = judgeLetter(w, j);
        return <div key={j.id}><dt>Judge {i + 1}</dt><dd><b>{j.name}</b>{JUDGE_LEAN[k][0]}: {lowerStart(JUDGE_LEAN[k][1])}.</dd></div>;
      })}
    </dl>
  );
}

// ---------- the week ----------

type Key = "sky" | "media" | "scale" | "faceoff" | "night";
interface Step { key: Key; title: string; day: number; state: State }

/** The steps of this fight's week in order, and how far each one is. */
function stepsOf(w: World, f: Fighter, b: Bout): Step[] {
  const side = b.a === f.id ? "a" : "b";
  const msgs = mail(w, f, b);
  const am = PROMOTIONS[b.promo].tier === "amateur";
  const days = b.day - w.day;
  const ready = b.wx?.[side];
  const has = (p: (m: Message) => boolean) => msgs.some((m) => open(m) && p(m));
  const step = (key: Key, title: string, day: number, state: State): Step => ({ key, title, day, state });
  const over = b.status === "done";
  return [
    ...(openAir(w.events[b.ev]) ? [step("sky", "The forecast", b.day - 6, has((m) => m.kind === "camp" && !!m.data?.sky) ? "now" : (ready !== undefined && ready >= 0) || days <= 6 ? "done" : "later")] : []),
    ...(am ? [] : [step("media", "Media day", b.day - 3, b.media?.[side] ? "done" : has((m) => m.kind === "media" && m.data?.kind === "mediaday") ? "now" : days < 3 ? "done" : "later")]),
    step("scale", "The scale", b.day - 1, has((m) => m.kind === "weighin" && m.data?.step !== "faceoff") ? "now" : b.weighIn ? "done" : "later"),
    step("faceoff", "The face-off", b.day - 1, b.faceoff?.[side] ? "done" : has((m) => m.kind === "weighin" && m.data?.step === "faceoff") ? "now" : over ? "done" : "later"),
    step("night", "Fight night", b.day, over ? "done" : days <= 0 ? "now" : "later"),
  ];
}

const when = (w: World, day: number) => {
  const d = day - w.day;
  return d <= 0 ? "today" : d === 1 ? "tomorrow" : d <= 6 ? `on ${DAY_NAMES[ymd(day).dow]}` : `on ${fmtDate(day, { year: false })}`;
};
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function weekStage({ w, f, opp, b, lead, open: go_ }: FightTabProps, steps: Step[], waits?: Message): StageText {
  const say = wordsFor(w, f);
  const days = b.day - w.day;
  const next = steps.find((s) => s.state === "now") ?? steps.find((s) => s.state === "later");
  const limit = boutLimit(b);
  const cut = ((f.walk - limit) / f.walk) * 100;
  const bare = noCut(f, limit);
  const side = b.a === f.id ? "a" : "b";
  const crowd = crowdFor(w, b, f);
  const him = opp.sex === "F" ? "her" : "him";
  const words: Record<Key, string> = {
    sky: "There's no roof over this one. Once we know what's coming, we prepare for it.",
    media: `They'll want a headline. Give them one, or give them nothing: ${opp.surname} hears it either way.`,
    scale: bare ? "You're inside the limit already. Eat, sleep, step on, step off." : `${cut.toFixed(1)}% of you has to be gone by then, and back by the night after.`,
    faceoff: `A few seconds, nose to nose. You can take something from ${him} there, or give something away.`,
    night: "The work's done. Nothing you do now makes you better, plenty makes you worse. Sleep.",
  };
  const title = !next ? "Fought" : next.key === "night" ? (days <= 0 ? "Tonight" : `Fight night ${when(w, b.day)}`) : next.key === "sky" ? `The forecast ${when(w, next.day)}` : `${next.title} ${when(w, next.day)}`;
  return {
    eyebrow: <>{lead}<span>Fight week</span>{days > 7 && <span>Starts {fmtDate(b.day - 7, { year: false })}</span>}</>,
    title,
    who: waits ? voiceOf(w, waits.from, waits).name : next ? (w.career.mode === "manager" ? "The head coach" : voiceOf(w, "Head coach").name) : undefined,
    say: waits ? (waits.body.length <= 330 ? waits.body : <>{opening(waits.body, 300)} <Link to={`/inbox/${waits.id}`} className="textlink">Read it all</Link></>) : next ? say(words[next.key]) : undefined,
    figs: (
      <>
        {days > 0 && <Fig n={days} k={days === 1 ? "Day to go" : "Days to go"} />}
        {b.weighIn ? <Fig n={b.weighIn[side].toFixed(1)} k={`On the scale, for ${limit} lb`} tone={(side === "a" ? b.weighIn.missA : b.weighIn.missB) ? "bad" : "good"} /> : <Fig n={bare ? "None" : `${cut.toFixed(1)}%`} k={`To cut for ${limit} lb`} />}
        <Fig n={say(CROWD[crowd.mood])} k={`In ${w.events[b.ev]?.city ?? "the arena"}`} />
      </>
    ),
    right: waits ? (
      <Answers w={w} m={waits} />
    ) : days <= 0 && b.status !== "done" ? (
      <NextUp k="Fight night" title="It's time" acts={<Link to="/fightnight" className="btn primary">To fight night</Link>}>
        <p>{crowd.text}</p>
      </NextUp>
    ) : (
      <NextUp k="Nothing to answer yet" title={days > 7 ? "Until then, the camp" : "The rest is the plan"} acts={<button className="btn primary" onClick={() => go_(days > 7 ? "camp" : "plan")}>{days > 7 ? "To the camp" : "To the game plan"}</button>}>
        <p>{days > 7 ? "What's done before this week starts decides most of what happens in it." : `One more look at how to beat ${him}: a small change still sticks, a big one doesn't.`}</p>
      </NextUp>
    ),
  };
}

export function WeekTab(p: FightTabProps) {
  const { w, f, opp, b } = p;
  const side = b.a === f.id ? "a" : "b";
  const other = side === "a" ? "b" : "a";
  const ev = w.events[b.ev];
  const days = b.day - w.day;
  const limit = boutLimit(b);
  // The weight this one is at, and whether it's the fighter's own.
  const cls = b.limit ? "Catchweight" : DIVISIONS[b.div].name;
  const away = b.limit ? "" : awayText(f, b.div);
  const steps = stepsOf(w, f, b);
  const waits = weekWaits(w, f, b);
  const msgs = mail(w, f, b);
  const doneText = (q: (m: Message) => boolean) => msgs.find((m) => q(m) && m.done)?.done;
  const walk = walkoutOf(b, f) ?? "calm";
  const wx = openAir(ev) && (days <= 6 || b.status === "done") ? weatherFor(w, ev) : null;
  const named = days <= 7 || b.status === "done";
  const off = namedOfficials(w, b);
  const wi = b.weighIn;
  const scale = (x: Fighter, s: "a" | "b") => {
    const miss = s === "a" ? wi!.missA : wi!.missB;
    return (
      <div className={miss ? "miss" : "made"}>
        <span>{x.surname}</span>
        <b>{wi![s].toFixed(1)}</b>
        <small>{miss ? `${(wi![s] - limit).toFixed(1)} lb over` : "Made weight"}</small>
      </div>
    );
  };
  const text = (s: Step): ReactNode => {
    if (s.key === "sky")
      return wx ? (
        <>
          <p><b>{capital(weatherWords(wx))}.</b> {ev?.venue} has no roof.</p>
          {doneText((m) => !!m.data?.sky) && <p>{doneText((m) => !!m.data?.sky)}</p>}
        </>
      ) : <p>{days <= 6 ? `A dry, mild night at ${ev?.venue}: no roof needed.` : `${ev?.venue} has no roof: the forecast comes six days out.`}</p>;
    if (s.key === "media") {
      const mine = b.media?.[side] as Tone | undefined;
      const theirs = b.media?.[other] as Tone | undefined;
      const quote = quoteOf(w, f, b);
      const note = doneText((m) => m.kind === "media" && m.data?.kind === "mediaday");
      if (!mine) return <p>Three days out: the questions, the cameras, {opp.surname} across the room. Take them one by one or set the tone.</p>;
      return (
        <>
          {quote ? <blockquote>{quote}</blockquote> : <p><b>{TONES[mine].label}.</b> {mine === "skip" ? "You stayed away from the microphones." : ""}</p>}
          {theirs && <p>{opp.surname} {TOLD[theirs]}.</p>}
          {note && note.length < 220 && <p>{note}</p>}
        </>
      );
    }
    if (s.key === "scale")
      return wi ? (
        <div className="wt-scale">
          {scale(f, side)}
          <div className="lim"><span>The limit</span><b>{limit}</b><small className={away ? "away" : undefined}>{cls}{away ? `, ${away}` : ""}</small></div>
          {scale(opp, other)}
        </div>
      ) : (
        <p>{b.limit ? `A ${limit} lb catchweight` : `${cls}, ${limitText(b.div, limit)}`}{away ? ` (${away})` : ""}. {noCut(f, limit) ? `${f.surname} walks at ${f.walk} lb, so there's nothing to cut.` : "The camp's cut decides how it goes."}</p>
      );
    if (s.key === "faceoff") {
      const mine = b.faceoff?.[side];
      const note = doneText((m) => m.kind === "weighin" && m.data?.step === "faceoff");
      if (!mine) return <p>After the scale: both on stage, nose to nose. A stare, a handshake, a word in the ear or a shove.</p>;
      return (
        <>
          <p><b>{FACEOFF[mine]?.[0] ?? "Faced off"}.</b> {b.faceoff![other] && FACEOFF[b.faceoff![other]!] ? `${opp.surname} ${FACEOFF[b.faceoff![other]!][1]}.` : ""}</p>
          {note && <p>{note}</p>}
        </>
      );
    }
    return <p>{ev ? <><b>{ev.name}</b> · {ev.venue}, {ev.city}</> : "The night"}{billNo(w, b)}{wx ? ` · ${weatherWords(wx)}` : ""}</p>;
  };
  return (
    <>
      <Stage {...weekStage(p, steps, waits)} />
      <div className="wrap page-body wt">
        <ol className="wt-line" aria-label="Fight week, day by day">
          {steps.map((s) => {
            const t = ymd(s.day);
            return (
              <li key={s.key} className={s.state}>
                <time dateTime={`${t.y}-${String(t.m + 1).padStart(2, "0")}-${String(t.d).padStart(2, "0")}`}><b>{t.d}</b><span>{DOW[t.dow]}<br />{MONTHS[t.m].slice(0, 3)}</span></time>
                <i aria-hidden="true" />
                <div>
                  <h3>{s.title}{s.state === "now" && s.key !== "night" && <em>Waits on you</em>}</h3>
                  {text(s)}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="stack">
          <Panel title="The walkout" hint={crowdFor(w, b, f).text}>
            <div className="wt-walk" role="radiogroup" aria-label="How to walk out">
              {WALKOUTS.map((x) => (
                <button key={x.v} type="button" role="radio" aria-checked={walk === x.v} className={walk === x.v ? "on" : undefined} disabled={b.status === "done"} onClick={() => { setWalkout(w, b, f, x.v); changed(); }}>
                  <b>{x.label}</b>
                  <span>{x.what}</span>
                </button>
              ))}
            </div>
            {b.status !== "done" && <p className="tiny dim">Pick it now or on the night.</p>}
          </Panel>
          {off && (
            <Panel title="The officials" hint={named ? "Named for this fight" : `Named in fight week, from ${fmtShort(b.day - 7)}`}>
              {named ? (
                <Officials w={w} b={b} />
              ) : (
                <p>The commission names the referee and the three judges in fight week: who stops fights early, who stands them up, and what each judge scores. {plural(days - 7, "day")} from now.</p>
              )}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
