// A fighter at a glance: rest the pointer on a name anywhere in the game (or press and hold
// it on a phone) and a small card shows the record, the rank, the age, the style, the last
// five results and the next fight. One listener for the whole page: any link to a fighter's
// page has it, wherever it is drawn.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fmtDate } from "../core/time";
import { lowerStart } from "../core/util";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS } from "../data/promotions";
import type { Fighter, World } from "../model/types";
import { followable, follows, FOLLOW_MAX, toggleFollow } from "../career/follow";
import { changed, toast } from "../state/store";
import { ageOf, amRecordText, fullName, isInterim, rankOf, recordText } from "../world/core";
import { gameTag } from "../world/fightstyle";
import { Flag, Form } from "./components";
import { Link } from "./router";

/** How long the pointer rests on a name before the card opens, and how long a press is held on a phone. */
const HOVER_WAIT = 420;
const HOLD_WAIT = 480;
/** Leaving the name: a moment to reach the card before it closes. */
const LEAVE_WAIT = 180;

const LINK = 'a[href^="#/fighter/"]';

function idFrom(a: Element): string | null {
  const m = /^#\/fighter\/([^/?#]+)/.exec(a.getAttribute("href") ?? "");
  return m ? decodeURIComponent(m[1]) : null;
}

const linkOf = (t: EventTarget | null): Element | null => (t instanceof Element ? t.closest(LINK) : null);

export function Peek({ w }: { w: World }) {
  const [at, setAt] = useState<{ id: string; r: DOMRect } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const showT = useRef<number>();
  const hideT = useRef<number>();
  // When a press-and-hold last opened the card: the tap that ends it isn't a click on the name.
  const held = useRef(0);

  useEffect(() => {
    const clear = (t: { current?: number }) => {
      if (t.current) window.clearTimeout(t.current);
      t.current = undefined;
    };
    const inCard = (t: EventTarget | null) => !!card.current && t instanceof Node && card.current.contains(t);
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (inCard(e.target)) return clear(hideT);
      const a = linkOf(e.target);
      const id = a && idFrom(a);
      if (!a || !id) return;
      clear(hideT);
      clear(showT);
      showT.current = window.setTimeout(() => setAt({ id, r: a.getBoundingClientRect() }), HOVER_WAIT);
    };
    const out = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const a = linkOf(e.target);
      if (!a && !inCard(e.target)) return;
      const to = e.relatedTarget;
      if (to instanceof Node && ((a && a.contains(to)) || inCard(to))) return;
      clear(showT);
      clear(hideT);
      hideT.current = window.setTimeout(() => setAt(null), LEAVE_WAIT);
    };
    // A phone: press and hold a name.
    let holdT: number | undefined;
    let x0 = 0;
    let y0 = 0;
    const touchStart = (e: TouchEvent) => {
      const a = linkOf(e.target);
      const id = a && idFrom(a);
      if (inCard(e.target)) return;
      if (!a || !id) return setAt(null);
      x0 = e.touches[0]?.clientX ?? 0;
      y0 = e.touches[0]?.clientY ?? 0;
      window.clearTimeout(holdT);
      holdT = window.setTimeout(() => {
        held.current = Date.now();
        setAt({ id, r: a.getBoundingClientRect() });
      }, HOLD_WAIT);
    };
    const touchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t && Math.hypot(t.clientX - x0, t.clientY - y0) > 10) window.clearTimeout(holdT);
    };
    const touchEnd = () => window.clearTimeout(holdT);
    // The tap that ends a hold, and the phone's own menu for a held link, don't open the page.
    const click = (e: MouseEvent) => {
      if (Date.now() - held.current < 900 && linkOf(e.target) && !inCard(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const menu = (e: MouseEvent) => {
      if (Date.now() - held.current < 900 && linkOf(e.target)) e.preventDefault();
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !inCard(e.target)) {
        clear(showT);
        setAt(null);
      }
    };
    const close = () => {
      clear(showT);
      setAt(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", out);
    document.addEventListener("pointerdown", down);
    document.addEventListener("touchstart", touchStart, { passive: true });
    document.addEventListener("touchmove", touchMove, { passive: true });
    document.addEventListener("touchend", touchEnd);
    document.addEventListener("touchcancel", touchEnd);
    window.addEventListener("click", click, true);
    window.addEventListener("contextmenu", menu, true);
    window.addEventListener("scroll", close, { passive: true, capture: true });
    window.addEventListener("hashchange", close);
    window.addEventListener("keydown", key);
    return () => {
      clear(showT);
      clear(hideT);
      window.clearTimeout(holdT);
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerout", out);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("touchstart", touchStart);
      document.removeEventListener("touchmove", touchMove);
      document.removeEventListener("touchend", touchEnd);
      document.removeEventListener("touchcancel", touchEnd);
      window.removeEventListener("click", click, true);
      window.removeEventListener("contextmenu", menu, true);
      window.removeEventListener("scroll", close, { capture: true } as EventListenerOptions);
      window.removeEventListener("hashchange", close);
      window.removeEventListener("keydown", key);
    };
  }, []);

  // Beside the name: under it, or over it when there's no room below; never off the screen.
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!at || !card.current) return setPos(null);
    const r = at.r;
    const cw = card.current.offsetWidth;
    const ch = card.current.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(8, Math.min(r.left, vw - cw - 8));
    const below = r.bottom + 8;
    const top = below + ch <= vh - 8 || r.top - 8 - ch < 8 ? Math.min(below, Math.max(8, vh - ch - 8)) : r.top - 8 - ch;
    setPos({ left, top });
  }, [at]);

  const f = at ? w.fighters[at.id] : undefined;
  if (!at || !f) return null;
  return createPortal(
    <div ref={card} className="peek" role="dialog" aria-label={`${fullName(f)} at a glance`} style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}>
      <PeekCard w={w} f={f} />
    </div>,
    document.body,
  );
}

function rankWords(w: World, f: Fighter): string | null {
  if (f.status !== "active" || !f.promo) return null;
  const r = rankOf(w, f);
  const div = DIVISIONS[f.div].name.toLowerCase();
  const promo = PROMOTIONS[f.promo].short;
  if (r === 0) return `${promo} ${div} champion`;
  if (isInterim(w, f)) return `${promo} interim ${div} champion`;
  return r ? `#${r} ${promo} ${div}` : null;
}

function PeekCard({ w, f }: { w: World; f: Fighter }) {
  const rank = rankWords(w, f);
  const pro = f.rec.w + f.rec.l + f.rec.d > 0;
  const next = f.booked ? w.bouts[f.booked] : undefined;
  const opp = next && next.status === "booked" && !next.pending ? w.fighters[next.a === f.id ? next.b : next.a] : undefined;
  const ev = next ? w.events[next.ev] : undefined;
  const can = followable(w, f);
  const on = follows(w, f.id);
  const star = () => {
    if (!toggleFollow(w, f.id)) return toast(`You follow ${FOLLOW_MAX} fighters already: unfollow one first.`, "bad");
    toast(on ? `No longer following ${f.surname}` : `Following ${f.surname}: ${f.sex === "F" ? "her" : "his"} fights show on Home and in the News`, "good");
    changed();
  };
  const where = f.status === "retired" ? "Retired" : f.promo ? `${PROMOTIONS[f.promo].short} · ${DIVISIONS[f.div].name}` : `Free agent · ${DIVISIONS[f.div].name}`;
  return (
    <>
      <div className="peek-h">
        <Flag code={f.country} />
        <div className="peek-who">
          <b>{fullName(f)}</b>
          <span>{rank ?? where}</span>
        </div>
      </div>
      <dl className="peek-facts">
        <div><dt>Record</dt><dd>{pro || !(f.am.w + f.am.l + f.am.d) ? recordText(f) : `Am ${amRecordText(f)}`}</dd></div>
        <div><dt>Age</dt><dd>{Math.floor(ageOf(w, f))}</dd></div>
        <div className="wide"><dt>Style</dt><dd>{gameTag(f).tag}</dd></div>
      </dl>
      <div className="peek-form">
        <span className="label">Last five</span>
        <Form w={w} f={f} n={5} brief />
      </div>
      <div className="peek-next">
        {opp && next ? (
          <>
            <span className="label">{next.kind === "title" || next.kind === "vacant" || next.kind === "interim" ? "Title fight" : "Next fight"}</span>
            <span>vs <b>{fullName(opp)}</b> · {fmtDate(next.day, { year: false })}{ev ? ` · ${ev.name}` : ""}</span>
          </>
        ) : (
          <span className="dim">{f.status === "retired" ? "Retired" : f.injury && f.injury.until > w.day ? `Injured: ${lowerStart(f.injury.name)}` : "No fight booked"}</span>
        )}
      </div>
      <div className="peek-acts">
        {can && (
          <button type="button" className={`btn sm${on ? " on" : ""}`} onClick={star} aria-pressed={on}>
            {on ? "★ Following" : "☆ Follow"}
          </button>
        )}
        <Link to={`/fighter/${f.id}`} className="btn sm primary">Profile</Link>
      </div>
    </>
  );
}
