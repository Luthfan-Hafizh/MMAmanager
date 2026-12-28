// Who speaks for the fighter, on the Contracts page: the manager (or the three who would take the job),
// the questions the manager or the head coach answers straight, and the standing orders that answer for
// you when you'd rather not be asked.

import { useState } from "react";
import { adviserOf, ask, questionOf, QUESTIONS } from "../career/advisor";
import { wordsFor } from "../career/clientwords";
import { fireManager, hireManager } from "../career/offers";
import { asksTerms, OFFER_ORDERS, orderLabel, orderNote, orderOf, setOfferOrder, setTerms } from "../career/orders";
import { noPlanNote, planLabel, planNote, planOf, REIGN_PLANS, setReignPlan } from "../career/reign";
import type { Fighter, OfferOrder, ReignPlan, World } from "../model/types";
import { initialsOf } from "../story/people";
import { changed, toast } from "../state/store";
import { isChampion, isInterim } from "../world/core";
import { confirmBox, Panel, Seg } from "./components";
import { Link } from "./router";
import { Oct } from "./scene";
import { voiceOf } from "./voice";

const STYLE_TEXT = { bold: "Likes a gamble", careful: "Protects the record", steady: "Plays it straight" } as const;

const HIRE = [
  { q: 30, name: "Local manager", cut: 10, does: "Gets you on local and regional cards and sorts the paperwork." },
  { q: 55, name: "Established agency", cut: 15, does: "Sponsors that call back, advice on every offer, and a voice at the table." },
  { q: 80, name: "Elite agency", cut: 20, does: "The big doors open. Only takes names with a following." },
];
/** What a manager does to an offer's opening number, and how closely they read the promotion's limit (offers.ts, advisor.ts). */
const opens = (q: number) => Math.round(6 + q / 10);
const reads = (q: number) => Math.round((1 - q / 100) * 15);

/** The first sentence carries the verdict; the rest is the reasoning. */
function split(a: string): [string, string] {
  const m = a.match(/^(.+?[.!?])(\s+[\s\S]*)?$/);
  return m ? [m[1], (m[2] ?? "").trim()] : [a, ""];
}

/** How active a champion wants to be (career/reign.ts): four plans, and what the one chosen means. */
export function ReignPick({ w, f }: { w: World; f: Fighter }) {
  const plan = planOf(w, f);
  return (
    <>
      <Seg<ReignPlan | "">
        value={plan ?? ""}
        options={REIGN_PLANS.map((x) => ({ v: x, label: planLabel(x) }))}
        onChange={(v) => {
          if (!v) return;
          toast(setReignPlan(w, f, v));
          changed();
        }}
      />
      <p className="small pace-note">{plan ? planNote(w, f, plan) : noPlanNote(w, f)}</p>
    </>
  );
}

/** The manager, or the three kinds there are to hire. */
export function ManagerPanel({ w, f }: { w: World; f: Fighter }) {
  const m = w.career.fc[f.id]?.manager;
  if (w.career.mode !== "fighter") return null;
  if (!m)
    return (
      <Panel title="Your manager" hint="Nobody yet">
        <p className="bd-lead">Without one you keep the commission, but promotions open lower, sponsors call less, nobody pitches you anywhere, and only your head coach has a view, on the fights and not the money.</p>
        <div className="bd-hires">
          {HIRE.map((h) => {
            const locked = h.q >= 80 && f.pop < 30;
            return (
              <button key={h.q} className="bd-hire" disabled={locked} onClick={() => { toast(hireManager(w, f, h.q), "good"); changed(); }}>
                <b>{h.cut}%<small>of every purse</small></b>
                <span>
                  <strong>{h.name}</strong>
                  {locked ? `Needs a following first: popularity 30, and it's ${Math.round(f.pop)}.` : h.does}
                  <em>Offers open about {opens(h.q)}% higher. Knows their limit to within {reads(h.q)}%.</em>
                </span>
              </button>
            );
          })}
        </div>
      </Panel>
    );
  const name = m.person ?? m.name;
  const part = () =>
    void confirmBox({ title: `Part ways with ${name}?`, body: "You keep the commission, but lose the negotiating, the pitches and most of the sponsors' calls.", ok: "Part ways", danger: true }).then((yes) => {
      if (!yes) return;
      fireManager(w, f);
      changed();
    });
  return (
    <Panel title="Your manager" hint={`${m.cut}% of purses and sponsorship`} acts={<Link to="/talk/manager" className="textlink">Talk</Link>}>
      <div className="bd-m">
        <Oct initials={initialsOf(name)} color="var(--p-manager)" />
        <div>
          <h4>{name}</h4>
          <p>{m.person ? `${m.name}. ` : ""}{STYLE_TEXT[m.style ?? "steady"]}.</p>
        </div>
      </div>
      <dl className="kv">
        <dt>At the table</dt><dd>{m.quality} of 100</dd>
        <dt>Offers open</dt><dd>About {opens(m.quality)}% higher</dd>
        <dt>Knows a promotion's limit</dt><dd>To within {reads(m.quality)}%</dd>
      </dl>
      <button className="textlink" onClick={part}>Part ways</button>
    </Panel>
  );
}

/** Five questions, and a straight answer to each from where things stand today. */
export function AskPanel({ w, f }: { w: World; f: Fighter }) {
  const [qid, setQid] = useState<string | null>(null);
  const adv = adviserOf(w, f);
  const v = voiceOf(w, adv.role === "coach" ? "Head coach" : adv.name);
  const answer = qid ? ask(w, f, qid) : null;
  const [lead, rest] = answer ? split(answer.a) : ["", ""];
  // A person by first name ("Ask Javier"); a role in full ("Ask your head coach", not "Ask Your").
  const first = /^your\b/i.test(v.name) ? v.name.replace(/^Your/, "your") : v.name.split(/[ ,]/)[0];
  return (
    <Panel title={`Ask ${first}`} hint={adv.role === "coach" ? "About the fights; a manager would know the money" : "A straight answer, from where things stand today"}>
      <div className="pills" role="group" aria-label="Questions">
        {QUESTIONS.map((q) => (
          <button key={q.id} className={`pill${qid === q.id ? " on" : ""}`} aria-pressed={qid === q.id} onClick={() => setQid(qid === q.id ? null : q.id)}>{questionOf(w, f, q.id)}</button>
        ))}
      </div>
      {answer && (
        <div className="bd-says" aria-live="polite" key={qid}>
          <Oct initials={v.initials} color={v.color} />
          <div>
            <span>{v.name}</span>
            <p>{lead}</p>
            {rest && <p className="more">{rest}</p>}
          </div>
        </div>
      )}
    </Panel>
  );
}

function Toggle({ on, onChange, title, children }: { on: boolean; onChange: (v: boolean) => void; title: string; children: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-ui" aria-hidden="true" />
      <span className="toggle-t"><b>{title}</b><span>{children}</span></span>
    </label>
  );
}

/** What gets answered without asking: fight offers (or a champion's pace), the terms first, short notice. */
export function OrdersPanel({ w, f }: { w: World; f: Fighter }) {
  const fc = w.career.fc[f.id];
  if (!fc) return null;
  const belt = isChampion(w, f) || isInterim(w, f);
  const who = w.career.mode === "manager" ? "the agency" : "you";
  return (
    <Panel title="Standing orders" hint={wordsFor(w, f)("What gets answered without asking you")}>
      <div className="bd-order">
        <span className="label">{belt ? "How active a champion" : "When a fight is offered"}</span>
        {belt ? (
          <ReignPick w={w} f={f} />
        ) : (
          <>
            <Seg<OfferOrder>
              value={orderOf(w, f)}
              options={OFFER_ORDERS.map((o) => ({ v: o, label: orderLabel(w, f, o) }))}
              onChange={(o) => { toast(setOfferOrder(w, f, o)); changed(); }}
            />
            <p className="small pace-note">{orderNote(w, f, orderOf(w, f))} Short-notice calls, other weights and teammates always come to {who}.</p>
          </>
        )}
      </div>
      <Toggle on={asksTerms(w, f)} onChange={(v) => { toast(setTerms(w, f, v)); changed(); }} title="Ask about the terms first">
        {`A fight that gets an automatic yes still comes to ${who} before it's signed: more money, a bonus, a later card. Off, it's signed the day it's offered.`}
      </Toggle>
      <Toggle on={!!fc.shortNotice} onChange={(v) => { fc.shortNotice = v; changed(); }} title="Short-notice calls">
        The matchmakers can ring when someone pulls out, from three weeks to the day before, at the weight or a division up.
      </Toggle>
    </Panel>
  );
}
