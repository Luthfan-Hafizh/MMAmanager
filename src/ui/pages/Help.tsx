// How to play. It opens on what fits where the career stands now, the eight things to do first and
// the parts of the guide; each part is a page of its own, short answers under their names; a search
// finds the answer by its name or any word in it. Read inside a career, where the answers lead to the
// pages they're about, and from the title screen before there is one (`outside`). The words are in
// ui/help/book.ts.

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { plural } from "../../core/util";
import { getState } from "../../state/store";
import { ESSENTIALS, HELP, named, searchHelp, type HelpHit, type HelpLine, type HelpPart } from "../help/book";
import { Icons, Logo } from "../icons";
import { go, Link, useRoute, useVisit } from "../router";

const Now = lazy(() => import("../help/nowlist").then((m) => ({ default: m.NowList })));

const partPath = (id: string, line?: string) => `/help?part=${id}${line ? `&at=${line}` : ""}`;

/** What people look for first. */
const TRY = ["title shot", "weight cut", "judges", "below zero"];

const GROUPS = [...new Set(HELP.map((p) => p.group))];

/** The words looked for, marked where they stand. */
function mark(text: string, words: string[]): ReactNode {
  if (!words.length) return text;
  const rx = new RegExp(`(?<![\\p{L}\\p{N}])(${words.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "giu");
  return text.split(rx).map((x, i) => (i % 2 ? <mark key={i}>{x}</mark> : x));
}

/** One answer: its name on the left, the words on the right, and the way to the page it's about. */
function Answer({ part, line, words = [], outside, from }: { part: HelpPart; line: HelpLine; words?: string[]; outside: boolean; /** Named after its part, among answers from everywhere. */ from?: boolean }) {
  const mode = getState().world?.career.mode;
  const to = !outside && line.to && (!line.only || line.only === mode) ? line.to : null;
  return (
    <section className="hb-a" id={`hb-${part.id}-${line.id}`}>
      <div className="hb-a-h">
        <h3>{mark(line.h, words)}</h3>
        {from && <Link to={partPath(part.id, line.id)}>{part.title}</Link>}
      </div>
      <p>{mark(named(line.t), words)}</p>
      {to && <Link to={to[1]} className="textlink">{to[0]}</Link>}
    </section>
  );
}

/** Everything the search found, the best first. */
function Found({ q, hits, outside, clear }: { q: string; hits: HelpHit[]; outside: boolean; clear: () => void }) {
  const [all, setAll] = useState(false);
  useEffect(() => setAll(false), [q]);
  const words = q.trim().split(/\s+/).filter((x) => x.length > 1);
  if (!hits.length)
    return (
      <div className="hb-none">
        <p>Try one word instead of a sentence, or open a part of the guide.</p>
        <button className="btn" onClick={clear}>Clear the search</button>
      </div>
    );
  const cut = all ? hits : hits.slice(0, 8);
  return (
    <>
      {cut.map((x) => <Answer key={`${x.part.id}-${x.line.id}`} part={x.part} line={x.line} words={words} outside={outside} from />)}
      {hits.length > cut.length && <button className="btn hb-more" onClick={() => setAll(true)}>{hits.length - cut.length} more</button>}
    </>
  );
}

function PartPage({ part, outside }: { part: HelpPart; outside: boolean }) {
  const next = HELP[HELP.indexOf(part) + 1];
  return (
    <>
      {part.lines.map((l) => <Answer key={l.id} part={part} line={l} outside={outside} />)}
      <Link to={next ? partPath(next.id) : "/help"} className="hb-next">
        <span>{next ? "Read on" : "Back to the start"}</span>
        <b>{next ? next.title : "How to play"}</b>
        {Icons.arrow()}
      </Link>
    </>
  );
}

function Start({ outside }: { outside: boolean }) {
  return (
    <>
      {!outside && (
        <Suspense fallback={<div className="hb-now-wait" />}>
          <Now path={partPath} />
        </Suspense>
      )}
      <section>
        <header className="hb-h">
          <h2>The first week</h2>
          <p>Eight things to know. The rest can wait until it comes up.</p>
        </header>
        <ol className="hb-first">
          {ESSENTIALS.map((x) => (
            <li key={x.h}>
              <Link to={partPath(...x.at)}>
                <b>{x.h}{x.key && <kbd>{x.key}</kbd>}</b>
                <span>{x.t}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <header className="hb-h"><h2>Every part of it</h2></header>
        <ul className="hb-parts">
          {HELP.map((p) => (
            <li key={p.id}>
              <Link to={partPath(p.id)}>
                <b>{p.title}</b>
                <span>{p.lede}</span>
                <small>{plural(p.lines.length, "answer")}</small>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function Help({ outside = false }: { outside?: boolean }) {
  const { query } = useRoute();
  const [q, setQ] = useVisit("help.q", "");
  const asked = query.get("part");
  const line = query.get("at");
  const part = HELP.find((p) => p.id === asked);
  const looking = q.trim().length > 1;
  const hits = useMemo(() => (looking ? searchHelp(q) : []), [q, looking]);
  const input = useRef<HTMLInputElement>(null);
  const clear = () => { setQ(""); input.current?.focus(); };

  // Another part is another thing to read: the search has done its work, and an answer asked for by
  // name comes into view, marked for a moment.
  const was = useRef(`${asked}/${line}`);
  useEffect(() => {
    if (was.current !== `${asked}/${line}`) {
      was.current = `${asked}/${line}`;
      setQ("");
    }
    if (!asked || !line) return;
    const wait = window.setTimeout(() => {
      const el = document.getElementById(`hb-${asked}-${line}`);
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
      el.classList.add("found");
    }, 60);
    return () => window.clearTimeout(wait);
  }, [asked, line, setQ]);

  return (
    <div className={`hb${outside ? " out" : ""}`}>
      <section className="band hb-stage">
        <div className="wrap">
          {outside && (
            <div className="mk-bar">
              <a href="#/" className="mk-logo" aria-label="The title screen"><Logo size={26} /></a>
              <a href="#/" className="hb-out">{Icons.arrow()}Title screen</a>
              <button type="button" className="go sm" onClick={() => go("/new")}>Start a career</button>
            </div>
          )}
          <div className="hb-in">
            <div className="hb-what">
              {(part || looking) && <Link to="/help" className="hb-all" onClick={() => setQ("")}>{Icons.arrow()}How to play</Link>}
              <h1>{looking ? (hits.length ? plural(hits.length, "answer") : "No answer") : part ? part.title : "How to play"}</h1>
              <p className="st-say" aria-live="polite">
                {looking ? (hits.length ? `About “${q.trim()}”, the best first.` : `Nothing in the guide mentions “${q.trim()}”.`) : part ? part.lede : "Continue moves time, and stops when somebody needs you. What you do between two stops is the game."}
              </p>
            </div>
            <div className="hb-ask">
              <label className="hb-find">
                {Icons.search()}
                <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the guide" aria-label="Search the guide" />
              </label>
              <p className="hb-try">{TRY.map((x) => <button key={x} type="button" className={q === x ? "on" : undefined} onClick={() => setQ(x)}>{x}</button>)}</p>
            </div>
          </div>
        </div>
      </section>
      <div className="wrap page-body hb-body">
        <nav className="hb-nav" aria-label="Parts of the guide">
          <Link to="/help" className={!part && !looking ? "on" : undefined} aria-current={!part && !looking ? "page" : undefined} onClick={() => setQ("")}>Start here</Link>
          {GROUPS.map((g) => (
            <div key={g}>
              <h2>{g}</h2>
              {HELP.filter((p) => p.group === g).map((p) => (
                <Link key={p.id} to={partPath(p.id)} className={p === part && !looking ? "on" : undefined} aria-current={p === part && !looking ? "page" : undefined} onClick={() => setQ("")}>{p.title}</Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="hb-main" key={looking ? "?" : part?.id ?? "start"}>
          {looking ? <Found q={q} hits={hits} outside={outside} clear={clear} /> : part ? <PartPage part={part} outside={outside} /> : <Start outside={outside} />}
        </div>
      </div>
    </div>
  );
}
