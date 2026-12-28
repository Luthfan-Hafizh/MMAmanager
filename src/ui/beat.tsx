// Somebody who needs something from you: who they are, the first thing they say, and what you can say
// back. Today is made of these. A simple yes or no is answered on the spot; what has numbers to weigh
// (an offer, a contract, an injury, the press) opens on its own page.

import { type ReactNode } from "react";
import type { Message, World } from "../model/types";
import { answer } from "../career/actions";
import { cantChoose } from "../career/bank";
import { deadlineText, type Need } from "../career/waiting";
import { guideNow } from "../career/guide";
import { changed, toast } from "../state/store";
import { fixWarning } from "./fight/fix";
import { showGuide, skipGuide } from "./guide";
import { fightPage } from "./fighttab";
import { go, Link } from "./router";
import { Oct } from "./scene";
import { campVoice, opening, voiceOf, type Voice } from "./voice";

export function Beat({ v, about, by, soon, say, facts, tone, children }: { v: Voice; about?: ReactNode; by?: string; soon?: boolean; say?: ReactNode; facts?: ReactNode; tone?: "bad" | "warn" | "fight"; children?: ReactNode }) {
  return (
    <article className={`beat${tone ? ` is-${tone}` : ""}`}>
      <Oct initials={v.initials} color={v.color} />
      <div>
        <p className="beat-who"><b>{v.name}</b> {about}{by && <i className={soon ? "soon" : undefined}>{by}</i>}</p>
        {say && <p className="beat-say">{say}</p>}
        {facts && <p className="beat-facts">{facts}</p>}
      </div>
      {children && <div className="row beat-acts">{children}</div>}
    </article>
  );
}

/** A decision that can be made from the first words alone: two or three short answers, nothing to weigh first. */
const simple = (m: Message): boolean =>
  !!m.actions && m.actions.length >= 2 && m.actions.length <= 3 && !["offer", "contract", "injury", "media"].includes(m.kind) && !m.actions.some((a) => a.id.startsWith("press:")) && m.actions.every((a) => a.label.length <= 34) && m.body.length <= 330;

/** One of the things that wait (career/waiting.ts), in the voice of whoever brought it. */
export function NeedBeat({ w, n, first }: { w: World; n: Need; first: boolean }) {
  const f = n.fighter ? w.fighters[n.fighter] : undefined;
  const m = n.msg;
  const days = n.by === undefined ? null : n.by - w.day;
  const by = n.by === undefined ? undefined : n.open ? `Open until ${deadlineText(w, n.by).replace(/^by /, "").replace("today", "tonight")}` : `Answer ${deadlineText(w, n.by)}`;
  const cls = `btn${first ? " primary" : ""}`;
  if (n.kind === "guide")
    return (
      <Beat v={{ name: n.from, initials: "?", color: "var(--p-matchmaker)" }} about="" by={by} soon={days !== null && days <= 1} say={n.title} facts={n.line}>
        <button className={cls} onClick={() => showGuide(guideNow(w))}>{n.label}</button>
        <button className="textlink" onClick={() => skipGuide(w)}>Skip the guide</button>
      </Beat>
    );
  if (n.kind === "fight")
    return (
      <Beat v={{ name: "Fight night", initials: "!", color: "var(--go)" }} about={n.line} say={n.title} tone="fight">
        <Link to={n.to ?? "/fightnight"} className="btn primary">{n.label}</Link>
      </Beat>
    );
  const v = voiceOf(w, m?.from ?? n.from, m);
  if (n.kind === "decision" && m) {
    const inPlace = simple(m);
    return (
      <Beat v={v} about={m.subject} by={by} soon={days !== null && days <= 1} say={opening(m.body, inPlace || n.open ? 330 : 210)} facts={n.line}>
        {inPlace ? (
          <>
            {m.actions!.map((a, i) => {
              const no = cantChoose(w, m, a);
              return (
                <button
                  key={a.id}
                  className={`btn${first && (a.primary || (!m.actions!.some((x) => x.primary) && i === 0)) ? " primary" : a.danger ? " danger" : ""}`}
                  disabled={!!no}
                  title={no ?? a.hint}
                  onClick={() => {
                    const text = answer(w, m.id, a.id);
                    m.read = true;
                    if (text) toast(text, a.danger ? "info" : "good");
                    changed();
                  }}
                >
                  {a.label}
                </button>
              );
            })}
            {m.actions!.some((a) => a.hint) && <Link to={`/inbox/${m.id}`} className="textlink">What each one does</Link>}
          </>
        ) : (
          <Link to={n.to ?? "/inbox"} className={cls}>{m.kind === "offer" ? "Look at the offer" : m.kind === "contract" && w.career.contractOffers.some((o) => o.id === m.ref && o.status === "open") ? "Read the contract" : m.kind === "media" ? "Take the questions" : n.open ? n.label : "Answer"}</Link>
        )}
      </Beat>
    );
  }
  const c = f && (n.kind === "team" || n.kind === "camp") ? campVoice(w, f, n.from) : { v };
  const title = f && n.title.startsWith(`${f.surname}: `) ? n.title.slice(f.surname.length + 2) : n.title;
  return (
    <Beat v={c.v} about={n.kind === "report" ? n.title : c.about} by={by} soon={days !== null && days <= 1} say={n.kind === "report" ? n.line : `${title}.${n.line ? ` ${n.line}` : ""}`.replace(/([?!])\./, "$1")} tone={n.tone}>
      {n.fix && f ? (
        <button className={cls} onClick={() => fixWarning(w, f, n.fix!, () => go(`${fightPage(w, f)}?tab=opponent`))}>{n.label}</button>
      ) : (
        <Link to={n.to ?? "/inbox"} className={cls}>{n.label}</Link>
      )}
    </Beat>
  );
}
