// Fight week on one screen (the Fight page's Fight week tab): media day, the scale, the face-off,
// the walkout and the night as one countdown. A step that waits on you is answered here, as it is
// in the inbox (the same message, the same answers); a step that's done keeps what came of it:
// the quote, the weight on the scale, the stare-down.

import { DOW, fmtDate, ymd } from "../core/time";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { Bout, Fighter, Message, World } from "../model/types";
import { answer } from "../career/actions";
import { crowdFor, setWalkout, WALKOUTS, type Walkout } from "../career/broadcast";
import { TONES, type Tone } from "../career/fightweek";
import { markOf } from "../career/guide";
import { openSession } from "../career/media";
import { awayText, boutLimit, noCut } from "../career/shortnotice";
import { lockerChoices, lockerLine, lockerNews, type LockerTake } from "../career/lockerroom";
import { openAir, weatherFor, weatherWords } from "../career/weather";
import { judgeLetter, namedOfficials, refHabit } from "../world/officials";
import { JUDGE_LEAN } from "./report";
import { billNo } from "../world/stories";
import { changed, toast } from "../state/store";
import { Seg } from "./components";
import { GuideMark } from "./guide";
import { go, Link } from "./router";

type State = "done" | "now" | "later";

const FACEOFF: Record<string, string> = {
  stare: "Stared them down",
  respect: "Shook hands",
  talk: "Talked in their ear",
  shove: "Shoved them",
};

const GLYPH: Record<State, string> = { done: "✓", now: "!", later: "" };

/** The press room's best line from media day: the answer the room heard. */
function quoteOf(w: World, f: Fighter, b: Bout): string | null {
  const s = w.career.media?.find((x) => x.bout === b.id && x.fighter === f.id && x.kind === "mediaday" && x.done && !x.skipped);
  if (!s) return null;
  const picked = s.questions.filter((q) => q.picked !== undefined);
  const q = picked.find((x) => x.answers[x.picked!].callout) ?? picked[picked.length - 1];
  return q ? q.answers[q.picked!].text : null;
}

/** Fight night's locker room: a teammate earlier on the card, their result, and how it's taken. */
export function LockerRoom({ w, b, f }: { w: World; b: Bout; f: Fighter }) {
  const n = lockerNews(w, b, f);
  if (!n) return null;
  const side = b.a === f.id ? "a" : "b";
  const choices = lockerChoices(n);
  const take = b.lock?.[side];
  return (
    <div className="locker">
      <div className="locker-k">Locker room</div>
      <p className="small">{lockerLine(n)}</p>
      {choices.length > 0 && (
        <>
          <Seg<LockerTake | ""> value={take ?? ""} onChange={(v) => { if (v) { (b.lock ??= {})[side] = v; changed(); } }} options={choices.map((c) => ({ v: c.v, label: c.label }))} />
          <p className="tiny dim" style={{ marginTop: 4 }}>{choices.find((c) => c.v === take)?.what ?? "How do you take it? Pick before the walk."}</p>
        </>
      )}
    </div>
  );
}

export function FightWeekBoard({ w, f, b }: { w: World; f: Fighter; b: Bout }) {
  const side = b.a === f.id ? "a" : "b";
  const other = side === "a" ? "b" : "a";
  const opp = w.fighters[b[other]];
  const ev = w.events[b.ev];
  const msgs = w.inbox.filter((m) => m.ref === b.id && m.fighter === f.id && !m.past);
  const open = (m?: Message) => !!m && !!m.needs && !m.done;
  const media = msgs.find((m) => m.kind === "media" && m.data?.kind === "mediaday");
  const sky = msgs.find((m) => m.kind === "camp" && m.data?.sky);
  const scaleMsg = msgs.find((m) => m.kind === "weighin" && m.data?.step !== "faceoff" && open(m)) ?? msgs.find((m) => m.kind === "weighin" && m.data?.step !== "faceoff");
  const face = msgs.find((m) => m.kind === "weighin" && m.data?.step === "faceoff");
  const days = b.day - w.day;
  const am = PROMOTIONS[b.promo].tier === "amateur";
  const limit = boutLimit(b);
  // The weight this one is at, and whether it's the fighter's own.
  const cls = b.limit ? "Catchweight" : DIVISIONS[b.div].name;
  const away = b.limit ? "" : awayText(f, b.div);

  const mediaState: State = b.media?.[side] ? "done" : open(media) ? "now" : "later";
  const scaleState: State = open(scaleMsg) ? "now" : b.weighIn ? "done" : "later";
  const faceState: State = b.faceoff?.[side] ? "done" : open(face) ? "now" : "later";
  const walk = (b.walkout?.[side] ?? "calm") as Walkout;
  const nightState: State = b.status === "done" ? "done" : days <= 0 ? "now" : "later";
  // An open-air card: the forecast six days out, and the camp's answer to it.
  const outdoors = openAir(ev);
  const wx = outdoors && (days <= 6 || b.status === "done") ? weatherFor(w, ev) : null;
  const ready = b.wx?.[side];
  const skyState: State = open(sky) ? "now" : ready !== undefined && ready >= 0 ? "done" : "later";
  const off = namedOfficials(w, b);

  const act = (m: Message, a: string) => {
    if (a === "press:go") {
      const s = openSession(w, m);
      changed();
      if (s) go(`/media/session/${s.id}`);
      return;
    }
    const text = answer(w, m.id, a);
    if (text) toast(text, a.endsWith(":skip") || a.endsWith(":shove") ? "info" : "good");
    changed();
  };
  const buttons = (m: Message) => {
    const row = (
      <div className="fw-acts">
        {(m.actions ?? []).map((x) => (
          <button key={x.id} type="button" className={`btn sm${x.primary ? " primary" : ""}${x.danger ? " danger" : ""}`} title={x.hint} onClick={() => act(m, x.id)}>
            {x.label}
          </button>
        ))}
      </div>
    );
    const at = markOf(w, m);
    return at ? <GuideMark at={at}>{row}</GuideMark> : row;
  };

  const stages: { key: string; title: string; day: number; state: State }[] = [
    { key: "media", title: "Media day", day: b.day - 3, state: mediaState },
    { key: "scale", title: "The scale", day: b.day - 1, state: scaleState },
    { key: "faceoff", title: "The face-off", day: b.day - 1, state: faceState },
    { key: "walkout", title: "The walkout", day: b.day, state: b.status === "done" ? "done" : "now" },
    { key: "night", title: "Fight night", day: b.day, state: nightState },
  ];
  const quote = quoteOf(w, f, b);
  const myTone = b.media?.[side] as Tone | undefined;
  const theirTone = b.media?.[other] as Tone | undefined;
  const wi = b.weighIn;
  const missMe = wi && (side === "a" ? wi.missA : wi.missB);
  const missThem = wi && (side === "a" ? wi.missB : wi.missA);

  return (
    <div className="fw">
      <div className="fw-head">
        <div className="fw-count">
          <b>{days > 0 ? days : 0}</b>
          <span>{days > 1 ? "days to go" : days === 1 ? "day to go" : b.status === "done" ? "fought" : "tonight"}</span>
        </div>
        <ol className="fw-steps" aria-label="Fight week">
          {stages.map((s) => {
            const t = ymd(s.day);
            return (
              <li key={s.key} className={`fw-step ${s.state}`}>
                <span className="fw-dot" aria-hidden="true">{GLYPH[s.state]}</span>
                <b>{s.title}</b>
                <span>{DOW[t.dow]} {fmtDate(s.day, { year: false })}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {outdoors && (
        <section className={`fw-row ${skyState}`}>
          <div className="fw-k">The forecast <span>{fmtDate(b.day - 6, { dow: true, year: false })}</span></div>
          <div className="fw-v">
            {skyState === "now" && sky ? (
              <>
                <p>{sky.body}</p>
                {buttons(sky)}
              </>
            ) : wx ? (
              <>
                <p><b>{weatherWords(wx)[0].toUpperCase() + weatherWords(wx).slice(1)}.</b> {ev?.venue} has no roof.</p>
                {sky?.done && <p className="small dim">{sky.done}</p>}
              </>
            ) : (
              <p className="dim">{days <= 6 ? `A dry, mild night at ${ev?.venue}: no roof needed.` : `${ev?.venue} has no roof: the forecast comes six days out.`}</p>
            )}
          </div>
        </section>
      )}

      <section className={`fw-row ${mediaState}`}>
        <div className="fw-k">Media day <span>{fmtDate(b.day - 3, { dow: true, year: false })}</span></div>
        <div className="fw-v">
          {mediaState === "now" && media ? (
            <>
              <p>{media.body}</p>
              {buttons(media)}
            </>
          ) : myTone ? (
            <>
              {quote ? <blockquote className="fw-quote">“{quote}”</blockquote> : <p><b>{TONES[myTone].label}.</b> {myTone === "skip" ? "You stayed away from the microphones." : ""}</p>}
              {theirTone && <p className="small dim">{opp.surname}: {TONES[theirTone].label.toLowerCase()}.</p>}
              {media?.done && media.done.length < 220 && <p className="small dim">{media.done}</p>}
            </>
          ) : (
            <p className="dim">{am ? "Amateur nights have no media day." : `Three days out: the questions, the cameras, ${opp.surname} across the room. Take them one by one or set the tone.`}</p>
          )}
        </div>
      </section>

      <section className={`fw-row ${scaleState}`}>
        <div className="fw-k">The scale <span>{fmtDate(b.day - 1, { dow: true, year: false })}</span></div>
        <div className="fw-v">
          {scaleState === "now" && scaleMsg ? (
            <>
              <p>{scaleMsg.body}</p>
              {buttons(scaleMsg)}
            </>
          ) : wi ? (
            <div className="fw-scale">
              <div className={missMe ? "miss" : "made"}>
                <span>{f.surname}</span>
                <b>{wi[side].toFixed(1)}</b>
                <small>{missMe ? `${(wi[side] - limit).toFixed(1)} lb over` : "made weight"}</small>
              </div>
              <div className="fw-limit"><span>Limit</span><b>{limit}</b><small className={away ? "away" : undefined}>{cls}{away ? `, ${away}` : ""}</small></div>
              <div className={missThem ? "miss" : "made"}>
                <span>{opp.surname}</span>
                <b>{wi[other].toFixed(1)}</b>
                <small>{missThem ? `${(wi[other] - limit).toFixed(1)} lb over` : "made weight"}</small>
              </div>
            </div>
          ) : (
            <p className="dim">The day before: the official weigh-in at {b.limit ? `a ${limit} lb catchweight` : `${cls.toLowerCase()}, ${limit} lb`}{away ? ` (${away})` : ""}. {noCut(f, limit) ? `${f.surname} walks at ${f.walk} lb, so there's nothing to cut.` : "The camp's cut decides how it goes."}</p>
          )}
        </div>
      </section>

      <section className={`fw-row ${faceState}`}>
        <div className="fw-k">The face-off <span>{fmtDate(b.day - 1, { dow: true, year: false })}</span></div>
        <div className="fw-v">
          {faceState === "now" && face ? (
            <>
              <p>{face.body}</p>
              {buttons(face)}
            </>
          ) : b.faceoff?.[side] ? (
            <>
              <p><b>{FACEOFF[b.faceoff[side]!] ?? "Faced off"}.</b> {b.faceoff[other] ? `${opp.surname}: ${(FACEOFF[b.faceoff[other]!] ?? "").toLowerCase()}.` : ""}</p>
              {face?.done && <p className="small dim">{face.done}</p>}
            </>
          ) : (
            <p className="dim">After the scale: both on stage, nose to nose. A stare, a handshake, a word in the ear or a shove.</p>
          )}
        </div>
      </section>

      {off && (
        <section className={`fw-row ${b.status === "done" ? "done" : "later"}`}>
          <div className="fw-k">The officials <span>{days <= 7 || b.status === "done" ? "Named for this fight" : "Named in fight week"}</span></div>
          <div className="fw-v">
            {days <= 7 || b.status === "done" ? (
              <>
                <p><b>Referee {off.ref.name}</b>: {refHabit(off.ref)}.</p>
                <ul className="fw-judges">
                  {off.judges.map((j) => {
                    const k = judgeLetter(w, j);
                    return (
                      <li key={j.id}>
                        <b>{j.name}</b>
                        <span>{JUDGE_LEAN[k][0]}</span>
                        <small>{JUDGE_LEAN[k][1]}</small>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="dim">The commission names the referee and the three judges in fight week: who stops fights early, who stands them up, and what each judge scores.</p>
            )}
          </div>
        </section>
      )}

      <section className={`fw-row ${b.status === "done" ? "done" : "now"}`}>
        <div className="fw-k">The walkout <span>{fmtDate(b.day, { dow: true, year: false })}</span></div>
        <div className="fw-v">
          <p className="small">{crowdFor(w, b, f).text}</p>
          {b.status !== "done" && (
            <>
              <Seg value={walk} onChange={(v: Walkout) => { setWalkout(w, b, f, v); changed(); }} options={WALKOUTS.map((x) => ({ v: x.v, label: x.label }))} />
              <p className="tiny dim" style={{ marginTop: 4 }}>{WALKOUTS.find((x) => x.v === walk)?.what} Pick it now or on the night.</p>
            </>
          )}
        </div>
      </section>

      <section className={`fw-row ${nightState}`}>
        <div className="fw-k">Fight night <span>{fmtDate(b.day, { dow: true, year: false })}</span></div>
        <div className="fw-v fw-night">
          <p>{ev ? <><b>{ev.name}</b> · {ev.venue}, {ev.city}</> : "The night"}{billNo(w, b)}{wx ? ` · ${weatherWords(wx)}` : ""}</p>
          {nightState === "now" && <Link to="/fightnight" className="btn primary sm">To fight night</Link>}
        </div>
      </section>
    </div>
  );
}
