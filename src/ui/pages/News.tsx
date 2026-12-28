// The news. The stage is the story of the moment with the next ones beside it; under it a day at a
// time, where every fighter named is a door to them and every card is a click away.

import type { ReactNode } from "react";
import { DOW, fmtDate, MONTHS, ymd } from "../../core/time";
import { plural, whole } from "../../core/util";
import { brandOn, PROMOTIONS } from "../../data/promotions";
import type { News as NewsItem, NewsKind, World } from "../../model/types";
import { aboutFollowed } from "../../career/follow";
import { cardStanding } from "../../world/amateur";
import { fullName } from "../../world/core";
import { useWorld } from "../../state/store";
import { Empty, NEWS_KIND, Seg } from "../components";
import { isHeadline } from "../headline";
import { Link, useRoute, useVisit } from "../router";

const KINDS: { v: NewsKind | "all"; label: string }[] = [
  { v: "all", label: "All" },
  { v: "title", label: "Titles" },
  { v: "result", label: "Results" },
  { v: "upset", label: "Upsets" },
  { v: "signing", label: "Signings" },
  { v: "release", label: "Releases" },
  { v: "booking", label: "Bookings" },
  { v: "retire", label: "Retirements" },
];

/** Stories shown at a time; "Show more" adds as many again. */
const PAGE = 40;

const WORTH: Partial<Record<NewsKind, number>> = { title: 5, upset: 4, retire: 3, signing: 2, other: 2, booking: 1 };

const ownStory = (w: World, n: NewsItem) => !!n.fighters?.some((id) => w.fighters[id]?.ctrl);

/** How much of a story it is today: whose it is, what happened, on which stage and how long ago. */
function worth(w: World, n: NewsItem): number {
  const tier = n.promo ? PROMOTIONS[n.promo].tier : "";
  return (ownStory(w, n) ? 6 : 0) + (WORTH[n.kind] ?? 0) + (n.big ? 3 : 0) + (tier === "major" ? 3 : tier === "league" ? 1 : 0) - (w.day - n.day) * 0.8;
}

const ago = (w: World, day: number) => (day === w.day ? "Today" : w.day - day === 1 ? "Yesterday" : w.day - day < 7 ? `${plural(w.day - day, "day")} ago` : fmtDate(day, { year: false }));

/** The headline and what follows it: a story's first sentence and the rest. */
function parts(text: string): [string, string] {
  for (let i = text.indexOf(". ", 40); i > 0; i = text.indexOf(". ", i + 1)) {
    // Not after "Jr." or "St.", and not before a small letter.
    if (!/\b(?:jr|st|vs|dr|sr)$/i.test(text.slice(0, i)) && /[A-Z0-9]/.test(text[i + 2] ?? "")) return [text.slice(0, i + 1), text.slice(i + 2)];
  }
  return [text, ""];
}

/** A story, or a part of it, with the fighters in it as links. */
function told(w: World, n: NewsItem, text = n.text): ReactNode[] {
  let rest = whole(text);
  const out: ReactNode[] = [];
  const names = (n.fighters ?? [])
    .map((id) => w.fighters[id])
    .filter(Boolean)
    .map((f) => {
      const name = [fullName(f), f.surname].find((x) => x.length > 2 && rest.includes(x));
      return name ? { id: f.id, name, at: rest.indexOf(name) } : null;
    })
    .filter((x): x is { id: string; name: string; at: number } => !!x)
    .sort((a, b) => a.at - b.at);
  for (const x of names) {
    const i = rest.indexOf(x.name);
    if (i < 0) continue;
    out.push(rest.slice(0, i), <Link key={x.id} to={`/fighter/${x.id}`}>{x.name}</Link>);
    rest = rest.slice(i + x.name.length);
  }
  return [...out, rest];
}

const Kick = ({ w, n, age }: { w: World; n: NewsItem; age?: boolean }) => (
  <p className="nw-k">
    <b className={n.kind === "title" ? "gold" : undefined}>{NEWS_KIND[n.kind]}</b>
    {n.promo && <span>{brandOn(n.promo, n.day).short}</span>}
    {age && <span>{ago(w, n.day)}</span>}
    {n.ev && w.events[n.ev] && <Link to={`/event/${n.ev}`} className="link">The card</Link>}
  </p>
);

export function News() {
  const w = useWorld();
  const [kind, setKind] = useVisit<NewsKind | "all">("news.kind", "all");
  const from = useRoute().query.get("show") === "follow" ? "follow" : "top";
  const [promo, setPromo] = useVisit<"all" | "top" | "follow">(`news.show:${from}`, from);
  const [shown, setShown] = useVisit("news.shown", PAGE);
  const items = w.news.filter((n) => (kind === "all" || n.kind === kind) && (promo === "all" || (promo === "follow" ? aboutFollowed(w, n) : isHeadline(w, n))));
  const top = w.news.filter((n) => w.day - n.day < 21 && isHeadline(w, n)).sort((a, b) => worth(w, b) - worth(w, a)).slice(0, 4);
  // The stories of a day stand together.
  const days: { day: number; list: NewsItem[] }[] = [];
  for (const n of items.slice(0, shown)) {
    const last = days[days.length - 1];
    if (last && last.day === n.day) last.list.push(n);
    else days.push({ day: n.day, list: [n] });
  }
  const follows = w.career.follow?.length ?? 0;
  return (
    <>
      <section className="band nw-stage" aria-label="The story of the moment">
        <div className="wrap">
          <h1 className="sr-only">News</h1>
          {top.length ? (
            <div className="ex-top">
              <div>
                <Kick w={w} n={top[0]} age />
                <h2>{told(w, top[0], parts(top[0].text)[0].replace(/\.$/, ""))}</h2>
                {parts(top[0].text)[1] && <p className="sub">{parts(top[0].text)[1]}</p>}
                <Named w={w} n={top[0]} />
              </div>
              {top.length > 1 && (
                <ol className="nw-then">
                  {top.slice(1).map((n) => <li key={n.id}><Kick w={w} n={n} age /><p>{told(w, n)}</p></li>)}
                </ol>
              )}
            </div>
          ) : (
            <><h2>Nothing has happened yet</h2><p className="sub">The first cards of this world make the first headlines.</p></>
          )}
        </div>
      </section>
      <div className="wrap page-body nw">
        <div className="ex-bar">
          <div className="big-tabs" role="tablist" aria-label="Which news">
            {([["top", "Headlines"], ["all", "Everything"], ["follow", follows ? `Followed ${follows}` : "Followed"]] as const).map(([v, label]) => (
              <button key={v} role="tab" aria-selected={promo === v} className={promo === v ? "on" : undefined} onClick={() => { setPromo(v); setShown(PAGE); }}>{label}</button>
            ))}
          </div>
          <Seg value={kind} onChange={(v) => { setKind(v); setShown(PAGE); }} options={KINDS} />
        </div>
        {items.length === 0 &&
          (promo === "follow" && !follows ? (
            <Empty title="No one followed yet">Press Follow on a fighter's page, or in the card that opens when you rest the pointer on a name, and the news about them gathers here.</Empty>
          ) : (
            <Empty title="No news of this kind" />
          ))}
        {days.map((g) => {
          const t = ymd(g.day);
          return (
            <section key={g.day} className="nw-day" aria-label={fmtDate(g.day, { dow: true })}>
              <h2 className="ex-d"><b>{t.d}</b>{DOW[t.dow]}, {MONTHS[t.m]}</h2>
              <ol>
                {g.list.map((n) => (
                  <li key={n.id} className={`${n.big ? "is-big" : ""}${ownStory(w, n) ? " mine" : ""}`}>
                    <Kick w={w} n={n} />
                    <p>{told(w, n)}</p>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
        {items.length > shown && (
          <div className="nw-more">
            <button type="button" className="btn" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, items.length - shown)} more</button>
            <span>{shown} of {items.length} stories</span>
          </div>
        )}
      </div>
    </>
  );
}

/** Who the lead story is about: name, standing and record. */
function Named({ w, n }: { w: World; n: NewsItem }) {
  const list = (n.fighters ?? []).map((id) => w.fighters[id]).filter(Boolean).slice(0, 2);
  if (!list.length) return null;
  return (
    <ul className="nw-who">
      {list.map((f) => {
        const st = cardStanding(w, f);
        return <li key={f.id}><Link to={`/fighter/${f.id}`}>{fullName(f)}</Link> <span>{f.retired ? "Retired" : st.rank === "C" ? "Champion" : st.rank}, {st.rec}</span></li>;
      })}
    </ul>
  );
}
