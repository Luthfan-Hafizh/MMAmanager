// The press room: the questions one after another, on the same stage as every other conversation
// (ui/scene.tsx). An answer can bring a second question, or the other corner to the microphone, and
// a press conference ends nose to nose (story/press.ts). The left says how the room is with you, the
// right what the evening has moved so far; afterwards there are the headlines.

import { useRef, type ReactNode } from "react";
import type { AnswerTone, Fact, MediaQuestion } from "../../model/types";
import { fmtDate } from "../../core/time";
import { answerQuestion, finishSession, KIND_NAME, sessionById, sessionComplete, TONE_NAME, walkOut } from "../../career/media";
import { fightHype, heatOf, hypeLabel } from "../../career/rivals";
import { roomWord } from "../../story/press";
import type { SceneLine } from "../../story/types";
import { changed, useWorld } from "../../state/store";
import { Link } from "../router";
import { confirmBox, Empty } from "../components";
import { MoodBar, SceneStage, SideBox, SoFar, Transcript, type Choice } from "../scene";
import type { Tone } from "../../story/types";

/** The tones of a press room, in the colours of a talk's. */
const TONE_AS: Record<AnswerTone, Tone> = { respect: "warm", confident: "honest", trash: "firm", funny: "joke", deflect: "quiet" };

export const TONE_FX: Record<AnswerTone, string> = {
  respect: "Calm and classy: a little popularity, less heat, a focused week.",
  confident: "Sells the fight: popularity, a little heat.",
  trash: "The most hype and heat. It fires them up, and it can boil over.",
  funny: "The fans love a laugh: popularity, no heat. Not the same joke all evening.",
  deflect: "Gives nothing away: a quiet, focused week. The room likes it least.",
};

/** One question as it's said in the room: who's asking, what you answered, what it did. */
function linesOf(q: MediaQuestion): SceneLine[] {
  const asked: SceneLine = q.follow === "face" ? { by: "scene", text: q.q } : { by: "other", who: q.follow === "opp" ? q.who : `${q.who}, ${q.outlet}`, text: q.q };
  // An opponent who is told about, not quoted, is part of the scene.
  if (q.follow === "opp" && !/^["“]/.test(q.q)) Object.assign(asked, { by: "scene", who: undefined });
  if (q.picked === undefined) return [asked];
  return [asked, { by: "you", text: q.answers[q.picked].text }, ...(q.reply ? [{ by: "scene" as const, text: q.reply }] : [])];
}

export function PressRoom({ sid }: { sid: string }) {
  const w = useWorld();
  const s = sessionById(w, sid);
  const live = useRef(!!s && !s.done);
  if (!s) return <div className="wrap page-body"><Empty title="Press conference not found">It may have been a while ago. <Link to="/media" className="textlink">Press and rivals</Link></Empty></div>;
  const f = w.fighters[s.fighter];
  const opp = w.fighters[s.opp];
  const b = w.bouts[s.bout];
  const ev = b ? w.events[b.ev] : undefined;
  const hype = b ? fightHype(w, b) : 0;
  const cur = s.questions.findIndex((q) => q.picked === undefined);
  const q = cur >= 0 ? s.questions[cur] : undefined;
  const complete = sessionComplete(s);
  const answered = s.questions.filter((x) => x.picked !== undefined).length;
  const heatNow = heatOf(w, f.id, opp.id);
  const heatAfter = Math.max(0, Math.min(100, Math.round(heatNow + s.heat)));
  // What the answers will actually add: gains come slower near the top.
  const pop = s.done ? s.pop : s.pop > 0 ? s.pop * (1 - f.pop / 140) : s.pop;
  const trash = s.questions.filter((x) => x.picked !== undefined && x.answers[x.picked].tone === "trash").length;
  const before = s.kind !== "postfight";

  const lines: SceneLine[] = [
    { by: "scene", text: s.kind === "presser" ? `${ev ? `${ev.city}. ` : ""}A long table, two microphones, more cameras than chairs.` : s.kind === "mediaday" ? "Fight week. One chair, one backdrop with too many logos, and somebody holding a list." : "The room under the arena. Your hands are still wrapped." },
    ...s.oppLines.map((l): SceneLine => ({ by: "other", who: opp.surname, text: l })),
    ...s.questions.slice(0, cur < 0 ? undefined : cur + 1).flatMap(linesOf),
  ];
  const replies: Choice[] = q && !s.done ? q.answers.map((a, i) => ({ key: i, text: a.text, tone: TONE_AS[a.tone], sound: TONE_NAME[a.tone], hint: TONE_FX[a.tone] })) : [];
  const facts: Fact[] = [];
  if (answered || s.done) {
    if (Math.abs(pop) >= 0.05) facts.push({ k: "Popularity", v: `${pop > 0 ? "+" : "−"}${Math.abs(pop).toFixed(1)}`, tone: pop > 0 ? "good" : "bad" });
    if (!s.done && heatAfter !== heatNow) facts.push({ k: `Heat with ${opp.surname}`, v: `${heatNow} to ${heatAfter}`, tone: heatAfter > heatNow ? "warn" : undefined });
    if (before) facts.push({ k: "On fight night", v: s.prep > 0.008 ? "Focused" : s.prep < -0.004 ? "Wound up" : "Settled", tone: s.prep > 0.008 ? "good" : s.prep < -0.004 ? "warn" : undefined });
    if (s.fine) facts.push({ k: "Fined", v: `$${s.fine.toLocaleString("en-US")}`, tone: "bad" });
  }

  const leave = () => {
    finishSession(w, s);
    changed();
  };
  const out = async () => {
    const yes = await confirmBox({
      title: "Walk out?",
      body: `The questions left go unanswered. ${f.pers.controversy >= 12 ? "A fighter like this one can make a clip out of it." : "Most fans won't like it."}${before ? " The promotion fines walkouts before a fight." : ""} More heat with ${opp.surname}.`,
      ok: "Walk out",
      danger: true,
    });
    if (!yes) return;
    walkOut(w, s);
    changed();
  };
  const ordinary = s.questions.filter((x) => !x.follow).length;
  const at = q && !q.follow ? s.questions.slice(0, cur + 1).filter((x) => !x.follow).length : 0;
  // How it ended: under the last word on the evening itself, above the first when it's read again later.
  const over: ReactNode = s.done && !s.skipped && (
    <div className="tk-over">
      {(s.heads?.length ?? 0) > 0 && (
        <div className="heads">
          <div className="label">The next morning</div>
          {s.heads!.map((h, i) => <p key={i}><b>{h.text}</b><span>{h.outlet}</span></p>)}
        </div>
      )}
      <p className="tk-sum">{s.summary}</p>
    </div>
  );
  const top: ReactNode = (
    <>
      <p className="tk-top">
        <b>{KIND_NAME[s.kind]}</b> {ev?.name}
        <span>{s.done ? fmtDate(s.day) : at ? `Question ${at} of ${ordinary}` : fmtDate(s.day, { year: false })}</span>
      </p>
      {!live.current && over}
    </>
  );

  return (
    <>
      <SceneStage
        corners
        plain
        light="press"
        who={
          <>
            <p className="tk-role">{before && ev ? `${ev.city}, ${fmtDate(b.day, { year: false, dow: true })}` : before ? "" : "After the fight"}</p>
            <h1 className="tk-vs">{f.surname} <span>vs</span> {opp.surname}</h1>
            {!s.skipped && <MoodBar label="The room" word={s.room === undefined ? "Listening" : roomWord(s.room)} v={s.room ?? 50} />}
            <MoodBar label={`Heat with ${opp.surname}`} word={String(s.done ? heatNow : heatAfter)} v={s.done ? heatNow : heatAfter} cool />
          </>
        }
        side={
          before ? (
            <SideBox title="The fight" hint={`Hype ${hype}`}>
              <p className="tk-stand">{hypeLabel(hype)}.</p>
              {!s.done && trash > 0 && <p className="tk-stand warn">{trash > 1 ? "It's getting heated. The face-off could boil over." : "The trash talk has the room's attention."}</p>}
            </SideBox>
          ) : undefined
        }
        far={<SoFar facts={facts} title={s.done ? "What it did" : "So far"} none={!answered && !s.done ? "Nothing yet. How you say it moves the hype, the heat and your week." : undefined} />}
      >
        {s.skipped ? (
          <div className="tk-mid">
            {top}
            <p className="tk-ask">You didn't go. {s.summary}</p>
            <div className="tk-end"><Link to="/media" className="btn primary lg">Press and rivals</Link></div>
          </div>
        ) : (
          <Transcript
            id={s.id}
            lines={lines}
            live={live.current}
            call={opp.surname}
            replies={replies}
            onReply={(c) => {
              answerQuestion(w, s, cur, Number(c.key));
              changed();
            }}
            top={top}
            foot={
              s.done ? (
                <>
                  {live.current && over}
                  <div className="tk-end">
                    <Link to="/home" className="btn primary lg">Today</Link>
                    <Link to="/inbox" className="btn lg">Messages</Link>
                    <Link to="/media" className="textlink">Press and rivals</Link>
                  </div>
                </>
              ) : complete ? (
                <div className="tk-end"><button className="btn primary lg" onClick={leave}>Leave the stage</button></div>
              ) : answered > 0 ? (
                <div className="tk-links">
                  <button className="textlink" onClick={() => void out()}>Walk out</button>
                  <span className="small">A clip, more heat{before ? ", a fine" : ""}. The questions left go unanswered.</span>
                </div>
              ) : undefined
            }
          />
        )}
      </SceneStage>
    </>
  );
}
