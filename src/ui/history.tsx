// The sport's history: the era on the stage with the rules in force and how the leagues stand, then
// the timeline of everything that mattered since the world began, and the classes of prospects.

import { whole } from "../core/util";
import { fmtDate, MONTHS, ymd, yearOf } from "../core/time";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { World } from "../model/types";
import { ERA_NAMES, RULE_NAMES, type RuleId } from "../world/history";
import { Fig } from "./art";
import { Empty, FighterLink, Panel, Seg } from "./components";
import { useVisit } from "./router";
import { Stage } from "./stage";

const KINDS = [
  { v: "all", label: "Everything" },
  { v: "title", label: "Belts" },
  { v: "world", label: "The sport" },
  { v: "class", label: "Prospects" },
] as const;
type K = (typeof KINDS)[number]["v"];
const PAGE = 60;

export function History({ w, tabs }: { w: World; tabs: React.ReactNode }) {
  const h = w.hist ?? {};
  const [k, setK] = useVisit<K>("legacy.timeline", "all");
  const [n, setN] = useVisit("legacy.timeline.n", PAGE);
  const list = (h.timeline ?? []).filter((x) => k === "all" || (k === "title" ? x.kind === "title" || x.kind === "gp" : k === "class" ? x.kind === "class" : !["title", "gp", "class"].includes(x.kind)));
  const rules = Object.entries(h.rules ?? {}) as [RuleId, number][];
  const leagues: PromoId[] = ["pfl", "one"];
  const classes = Object.entries(h.classes ?? {}).sort((a, b) => Number(b[0]) - Number(a[0]));
  const shown = list.slice(0, n);
  const years = [...new Set(shown.map((x) => yearOf(x.day)))];
  return (
    <>
      <Stage
        className="lg-stage"
        tabs={tabs}
        eyebrow={<><span className="tag">The sport's history</span>{h.era && <span>Since {fmtDate(h.era.since, { year: true })}</span>}</>}
        title={h.era ? ERA_NAMES[h.era.id].replace(/^the /, "The ") : "The era of the complete fighter"}
        say="Read each January from what the UFC's champions do best; the judges' taste follows it."
        figs={
          <>
            {leagues.map((id) => {
              const r = h.rise?.[id] ?? 0;
              return <Fig key={id} n={PROMOTIONS[id].prestige} k={`${PROMOTIONS[id].short}'s prestige, ${r > 0 ? `${r} more than` : r < 0 ? `${-r} less than` : "the same as"} at the start`} tone={r > 0 ? "good" : r < 0 ? "bad" : undefined} />;
            })}
          </>
        }
        right={
          <div className="ab-side">
            <h2>Rules in force</h2>
            {rules.length === 0 ? <p>The unified rules, as when the world began.</p> : rules.map(([r, d]) => <p key={r}>{RULE_NAMES[r]}, since {fmtDate(d, { year: true })}</p>)}
            <p>ONE Championship has always weighed in on the day with hydration tests: less of a cut, less of a drain.</p>
          </div>
        }
      />
      <div className="wrap page-body stack">
        {classes.length > 0 && (
          <Panel title="Classes of prospects" hint="Each January's five best under 25, and where they are ranked today">
            <dl className="lg-classes">
              {classes.slice(0, 8).map(([y, ids]) => <div key={y}><dt>{y}</dt><dd>{ids.map((id) => <FighterLink key={id} w={w} id={id} rank />)}</dd></div>)}
            </dl>
          </Panel>
        )}
        <Panel title="Timeline" acts={<Seg value={k} onChange={(v) => { setK(v); setN(PAGE); }} options={KINDS.map((x) => ({ v: x.v, label: x.label }))} />}>
          {list.length === 0 ? (
            <Empty title="Nothing yet">Title changes, eras, rule changes, Grand Prix winners and the classes of prospects are written here as they happen.</Empty>
          ) : (
            <>
              {years.map((y) => (
                <section key={y} className="lg-year">
                  <h3>{y}</h3>
                  <ol>
                    {shown.filter((x) => yearOf(x.day) === y).map((x, i) => {
                      const t = ymd(x.day);
                      const belt = /^NEW CHAMPION: /.test(x.text);
                      return <li key={i}><span>{t.d} {MONTHS[t.m]}</span><p>{belt && <span className="mini-tag gold">New champion</span>}{whole(x.text.replace(/^NEW CHAMPION: /, ""))}</p></li>;
                    })}
                  </ol>
                </section>
              ))}
              {list.length > n && <button type="button" className="btn" onClick={() => setN(n + PAGE)}>Show {Math.min(PAGE, list.length - n)} more</button>}
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
