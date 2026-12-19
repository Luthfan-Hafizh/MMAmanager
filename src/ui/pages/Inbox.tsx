import { choiceOdds, situation, teamView } from "../../career/eventstory";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fmtDate } from "../../core/time";
import type { Message } from "../../model/types";
import { answer } from "../../career/actions";
import { deadlineOf, deadlineText, decisions } from "../../career/waiting";
import { openSession, sessionById } from "../../career/media";
import { adviseContract, adviseInjury } from "../../career/advisor";
import { AdviceCard, FightOfferView } from "../advice";
import { AskPicker, DeclinePicker } from "../decline";
import { canAsk } from "../../career/snasks";
import { changed, toast, useWorld } from "../../state/store";
import { fullName } from "../../world/core";
import { go, Link } from "../router";
import { Empty, Facts, Seg } from "../components";
import { Icons } from "../icons";
import { MSG_ICON, MSG_KIND, MSG_TONE } from "../messages";
import { SignDialog } from "../contractpaper";
import type { ContractOffer } from "../../model/types";
import { markOf } from "../../career/guide";
import { GuideMark } from "../guide";

/** The answers to a decision, with the guide's ring when it's the step under way. */
function MarkRow({ at, children }: { at: ReturnType<typeof markOf>; children: ReactNode }) {
  const row = <div className="row">{children}</div>;
  return <div style={{ marginTop: 18 }}>{at ? <GuideMark at={at}>{row}</GuideMark> : row}</div>;
}

/** A big moment gets the full banner: belts, results, life, injuries, and anything the game flagged with facts. */
const big = (m: Message) => m.kind === "title" || (m.kind === "result" && !!m.ref) || m.kind === "life" || m.kind === "injury" || (!!m.needs && !m.done && !!m.facts?.length);

/** Messages drawn in the list at a time. */
const LIST_PAGE = 50;

/** Within a day, the fight comes first: the result, then the belt, then the rest as they came. */
function inOrder(list: Message[]): Message[] {
  const at = new Map(list.map((m, i) => [m, i]));
  const rank = (m: Message) => (m.kind === "result" && m.ref ? 0 : m.kind === "title" ? 1 : 2);
  return [...list].sort((a, b) => b.day - a.day || rank(a) - rank(b) || at.get(a)! - at.get(b)!);
}

export function Inbox({ id }: { id?: string }) {
  const w = useWorld();
  const [filter, setFilter] = useState<"all" | "unread" | "past">("all");
  // Earlier careers in this world: filed apart, under their own tab.
  const past = w.inbox.filter((m) => m.past).length;
  // The reasons for turning a fight down, open for this message.
  const [picking, setPicking] = useState<string | null>(null);
  // The short-notice asks, open for this message.
  const [asking, setAsking] = useState<string | null>(null);
  // A contract being signed on paper: the offer and the message it came in.
  const [signing, setSigning] = useState<{ o: ContractOffer; msg: string } | null>(null);
  // On a phone the list and the message stack: opening one scrolls to it.
  const bodyRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (id && bodyRef.current && window.matchMedia("(max-width: 860px)").matches) bodyRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [id]);
  // What needs you stays on top until it's answered, the one that runs out soonest first, whatever
  // the filter; the rest is for your information. One just opened stays among the unread.
  const waiting = decisions(w);
  const wait = filter === "past" ? [] : waiting;
  const rest = inOrder(w.inbox.filter((m) => (filter === "past" ? !!m.past : !m.past && !waiting.includes(m) && (filter === "unread" ? !m.read || m.id === id : true))));
  const cur = w.inbox.find((m) => m.id === id) ?? wait[0] ?? rest[0];
  // The newest 50 drawn, 50 more at a time: years of messages made the page slow to open. The
  // one open is always in the list.
  const [pages, setPages] = useState(1);
  useEffect(() => setPages(1), [filter]);
  const shownTo = Math.max(pages * LIST_PAGE, (cur ? rest.indexOf(cur) : -1) + 1);
  const older = rest.length - shownTo;
  useEffect(() => {
    if (cur && !cur.read) {
      cur.read = true;
      changed();
    }
  }, [cur?.id]);
  const act = (a: string) => {
    if (!cur) return;
    if (cur.kind === "contract" && a === "negotiate") {
      go(`/contracts/${cur.fighter ?? ""}`);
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
    const text = answer(w, cur.id, a);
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
  // The guided first camp marks the message it's at (career/guide.ts).
  const mark = cur ? markOf(w, cur) : null;
  // The decision answered, the next one waiting: one button away.
  const nextUp = waiting.filter((m) => m.id !== cur?.id);
  // Keys 1 to 9 answer the open decision (not while typing, not with a modifier).
  const pick = (a: { id: string }) => (cur?.kind === "offer" && a.id === "decline" ? (setAsking(null), setPicking(cur.id)) : act(a.id));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && t.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      if (!cur || !cur.actions || cur.done || picking === cur.id) {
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
    changed();
  };
  const row = (m: Message) => {
    const Ic = MSG_ICON[m.kind] ?? Icons.inbox;
    const need = m.needs && !m.done;
    const by = deadlineOf(w, m);
    return (
      <div key={m.id} className={`msg tone-${MSG_TONE[m.kind] ?? "blue"}${cur?.id === m.id ? " on" : ""}${m.read ? "" : " unread"}${need ? " need" : ""}`} onClick={() => go(`/inbox/${m.id}`)}>
        <div className="k"><Ic /> {MSG_KIND[m.kind]}</div>
        <div style={{ minWidth: 0 }}>
          <div className="s">{m.subject}</div>
          <div className="f ellip">{m.from}</div>
        </div>
        {by !== undefined ? <div className={`d by${by - w.day <= 1 ? " soon" : ""}`}>Answer {deadlineText(w, by)}</div> : <div className="d">{fmtDate(m.day, { year: false })}</div>}
      </div>
    );
  };
  return (
    <div className="panel">
      {signing && w.fighters[signing.o.fighter] && (
        <SignDialog w={w} f={w.fighters[signing.o.fighter]} offer={signing.o} sign={() => answer(w, signing.msg, "sign") ?? ""} onClose={() => { setSigning(null); changed(); }} />
      )}
      <div className="panel-h">
        <Seg value={filter} onChange={setFilter} options={[{ v: "all", label: "All" }, { v: "unread", label: "Unread" }, ...(past ? [{ v: "past" as const, label: `Earlier careers (${past})` }] : [])]} />
        <div className="acts">
          <button className="btn sm ghost" onClick={markAll}>Mark all read</button>
        </div>
      </div>
      <div className="inbox">
        <div className="inbox-list">
          {wait.length > 0 && <div className="inbox-g wait">Needs you <b>{wait.length}</b></div>}
          {wait.map(row)}
          {wait.length > 0 && rest.length > 0 && <div className="inbox-g">For your information</div>}
          {rest.length === 0 && <Empty title={filter === "unread" ? "Nothing unread" : "Nothing here"} />}
          {rest.slice(0, shownTo).map(row)}
          {older > 0 && (
            <button className="btn sm ghost inbox-more" onClick={() => setPages(Math.ceil(shownTo / LIST_PAGE) + 1)}>
              {older > LIST_PAGE ? <>Show {LIST_PAGE} more <span className="muted">· {older} older</span></> : `Show ${older} older message${older === 1 ? "" : "s"}`}
            </button>
          )}
        </div>
        <div className="msg-body" ref={bodyRef}>
          {cur ? (
            <>
              {(() => {
                const Ic = MSG_ICON[cur.kind] ?? Icons.inbox;
                return (
                  <div key={cur.id} className={`msg-banner tone-${MSG_TONE[cur.kind] ?? "blue"}${big(cur) ? " big" : ""}`}>
                    <span className="msg-banner-i"><Ic /></span>
                    <span className="msg-banner-k">{cur.needs && !cur.done ? `Decision · ${MSG_KIND[cur.kind]}` : MSG_KIND[cur.kind]}</span>
                    {cur.needs && !cur.done && cur.actions && cur.actions.length > 1 && <span className="msg-banner-keys">Keys 1–{Math.min(9, cur.actions.length)} answer</span>}
                  </div>
                );
              })()}
              <h3>{cur.subject}</h3>
              <div className="from">
                {cur.past && <span className="badge" style={{ marginRight: 8 }}>{cur.past}</span>}
                {cur.from} · {fmtDate(cur.day, { dow: true })}
                {deadlineOf(w, cur) !== undefined && " "}
                {deadlineOf(w, cur) !== undefined && <b className="msg-by">Answer {deadlineText(w, deadlineOf(w, cur)!)}</b>}
                {cur.fighter && w.fighters[cur.fighter] && (
                  <>
                    {" · "}
                    <Link to={`/fighter/${cur.fighter}`}>{fullName(w.fighters[cur.fighter])}</Link>
                  </>
                )}
              </div>
              {cur.data?.why && <p className="msg-why"><b>Why now</b>{String(cur.data.why)}</p>}
              {cur.facts && cur.facts.length > 0 && (mark === "purse" ? <GuideMark at="purse"><Facts facts={cur.facts} /></GuideMark> : <Facts facts={cur.facts} />)}
              <div className="text">{cur.body}</div>
              {cur.kind === "life" && cur.needs && !cur.done && cur.fighter && w.fighters[cur.fighter] && (
                <div className="msg-sit" aria-label="Where you stand">
                  <span className="label">Where you stand</span>
                  {situation(w, w.fighters[cur.fighter]).map((x) => (
                    <span key={x.k} className={`sit ${x.tone ?? ""}`}><i>{x.k}</i>{x.v}</span>
                  ))}
                </div>
              )}
              {cur.data?.session && (() => {
                const s = sessionById(w, String(cur.data!.session));
                return s ? (
                  <div className="notice" style={{ marginTop: 14 }}>
                    {s.done ? (s.skipped ? "Skipped." : s.summary) : `${s.questions.filter((q) => q.picked !== undefined).length} of ${s.questions.length} questions answered.`}{" "}
                    <Link to={`/media/session/${s.id}`} className="textlink">{s.done ? "See it" : "Back to the press room"}</Link>
                  </div>
                ) : null;
              })()}
              {cur.kind === "offer" && cur.ref && !cur.done && (() => {
                const o = w.career.fightOffers.find((x) => x.id === cur.ref);
                const f = o ? w.fighters[o.fighter] : null;
                return o && f && o.status === "open" ? <div style={{ marginTop: 18 }}><FightOfferView w={w} o={o} f={f} /></div> : null;
              })()}
              {cur.kind === "injury" && cur.fighter && cur.needs && !cur.done && cur.actions && (() => {
                const f = w.fighters[cur.fighter!];
                const a = f ? adviseInjury(w, f, cur.actions!.map((x) => x.id), cur.ref) : null;
                return a ? <div style={{ marginTop: 18 }}><AdviceCard a={a} /></div> : null;
              })()}
              {cur.kind === "contract" && cur.ref && !cur.done && (() => {
                const o = w.career.contractOffers.find((x) => x.id === cur.ref);
                const f = o ? w.fighters[o.fighter] : null;
                return o && f && o.status === "open" ? <div style={{ marginTop: 18 }}><AdviceCard a={adviseContract(w, f, o)} /></div> : null;
              })()}
              {cur.actions && !cur.done && picking === cur.id && cur.kind === "offer" && (() => {
                const o = w.career.fightOffers.find((x) => x.id === cur.ref && x.status === "open");
                return o ? (
                  <div style={{ marginTop: 18 }}>
                    <DeclinePicker w={w} o={o} onCancel={() => setPicking(null)} onPick={(r) => { setPicking(null); act(`decline:${r}`); }} />
                  </div>
                ) : null;
              })()}
              {cur.actions && !cur.done && cur.kind === "offer" && (() => {
                const o = w.career.fightOffers.find((x) => x.id === cur.ref && x.status === "open");
                // A fight a standing order said yes to is a question about the terms: they're open from the start.
                const open = !!o && (asking === cur.id || (!!o.yes && picking !== cur.id));
                return o && open && canAsk(w, o) ? (
                  <div style={{ marginTop: 18 }}>
                    <AskPicker w={w} o={o} onCancel={o.yes ? undefined : () => setAsking(null)} onPick={(k) => { setAsking(null); act(`ask:${k}`); }} />
                  </div>
                ) : null;
              })()}
              {cur.actions && !cur.done && picking !== cur.id && (cur.actions.some((a) => a.hint) || cur.kind === "life") && (() => {
                const tv = teamView(w, cur);
                return (
                  <div className="msg-choices">
                    <div className="label">What each choice does{tv ? ` · ${tv.who}'s view` : ""}</div>
                    <ul>
                      {cur.actions.filter((a) => a.hint || tv).map((a) => {
                        const od = choiceOdds(a.hint);
                        return (
                          <li key={a.id} className={a.danger ? "danger" : a.primary ? "primary" : ""}>
                            <b>{a.label}</b>
                            <span>
                              {a.hint}
                              {(od.band || od.lasts) && (
                                <span className="odds">
                                  {od.band && <span className={`mini-tag ${od.band === "likely" ? "good" : od.band === "even" ? "gold" : ""}`}>{od.pct}% chance · {od.band}</span>}
                                  {od.lasts && <span className="mini-tag">Lasts {od.lasts}</span>}
                                </span>
                              )}
                              {tv?.lines[a.id] && <em className="tv">"{tv.lines[a.id]}"</em>}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })()}
              {cur.actions && !cur.done && picking !== cur.id && (
                <MarkRow at={mark}>
                  {cur.actions.map((a, i) => (
                    <button key={a.id} className={`btn${a.primary ? " primary" : a.danger ? " danger" : ""}`} onClick={() => pick(a)}>
                      {i < 9 && cur.actions!.length > 1 && <kbd className="key-hint">{i + 1}</kbd>}
                      {a.label}{cur.kind === "offer" && a.id === "decline" ? "…" : ""}
                    </button>
                  ))}
                  {cur.kind === "offer" && cur.ref && asking !== cur.id && (() => {
                    const o = w.career.fightOffers.find((x) => x.id === cur.ref);
                    return o && !o.yes && canAsk(w, o) ? <button className="btn" onClick={() => { setPicking(null); setAsking(cur.id); }}>Ask for…</button> : null;
                  })()}
                  {cur.kind === "offer" && cur.ref && (() => {
                    const o = w.career.fightOffers.find((x) => x.id === cur.ref);
                    return o ? <Link to={`/fighter/${o.opp}`} className="btn ghost">Scout the opponent</Link> : null;
                  })()}
                  {cur.kind === "contract" && cur.data?.first && w.fighters[String(cur.data.first)] && <Link to={`/fighter/${cur.data.first}`} className="btn ghost">Scout {w.fighters[String(cur.data.first)].surname}</Link>}
                </MarkRow>
              )}
              {cur.outcome && (
                <div className="msg-outcome">
                  {cur.outcome.pick && <div className="label">You chose: <b>{cur.outcome.pick}</b></div>}
                  {cur.outcome.facts.length > 0 ? <Facts facts={cur.outcome.facts} /> : <div className="tiny dim">Nothing in the numbers moved.</div>}
                </div>
              )}
              {cur.done && (cur.done.length > 28 ? <p className="msg-done">{cur.done}</p> : <div className="badge" style={{ marginTop: 16 }}>{cur.done}</div>)}
              {(cur.done || !cur.needs) && nextUp.length > 0 && (
                <div className="next-decision">
                  <span>{nextUp.length === 1 ? "One more decision waits" : `${nextUp.length} more decisions wait`}: <b>{nextUp[0].subject}</b></span>
                  <button className="btn primary sm" onClick={() => go(`/inbox/${nextUp[0].id}`)}>Next decision <kbd className="key-hint">N</kbd></button>
                </div>
              )}
              {cur.data?.away && (
                <div style={{ marginTop: 16 }}>
                  <Link to={`/away/${cur.id}`} className="btn primary">See the summary</Link>
                </div>
              )}
              {cur.kind === "camp" && cur.ref && cur.fighter && w.bouts[cur.ref]?.status === "booked" && w.career.fighters.includes(cur.fighter) && (
                <div style={{ marginTop: 16 }}>
                  <Link to={`/fight/${cur.fighter}?tab=camp`} className={`btn${cur.stop ? " primary" : ""}`}>Open the fight camp</Link>
                </div>
              )}
              {cur.kind === "result" && cur.ref && w.bouts[cur.ref] && (
                <div style={{ marginTop: 16 }}>
                  <Link to={`/event/${w.bouts[cur.ref].ev}`} className="btn">See the card</Link>
                </div>
              )}
            </>
          ) : (
            <Empty title="No messages" />
          )}
        </div>
      </div>
    </div>
  );
}
