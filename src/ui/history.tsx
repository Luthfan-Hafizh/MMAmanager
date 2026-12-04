// The sport's history: the era, the rules in force, the leagues' standing, the classes of
// prospects, and the timeline of everything that mattered since the world began.

import { useState } from "react";
import { fmtDate } from "../core/time";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { World } from "../model/types";
import { ERA_NAMES, RULE_NAMES, type RuleId } from "../world/history";
import { Empty, FighterLink, Panel, Seg } from "./components";

const KINDS = [
  { v: "all", label: "Everything" },
  { v: "title", label: "Belts" },
  { v: "world", label: "The sport" },
  { v: "class", label: "Prospects" },
] as const;
type K = (typeof KINDS)[number]["v"];

export function History({ w }: { w: World }) {
  const h = w.hist ?? {};
  const [k, setK] = useState<K>("all");
  const list = (h.timeline ?? []).filter((x) => k === "all" || (k === "title" ? x.kind === "title" || x.kind === "gp" : k === "class" ? x.kind === "class" : !["title", "gp", "class"].includes(x.kind)));
  const rules = Object.entries(h.rules ?? {}) as [RuleId, number][];
  const leagues: PromoId[] = ["pfl", "one"];
  const classes = Object.entries(h.classes ?? {}).sort((a, b) => Number(b[0]) - Number(a[0]));
  return (
    <div className="grid">
      <div className="c8">
        <Panel title="Timeline" acts={<Seg value={k} onChange={setK} options={KINDS.map((x) => ({ v: x.v, label: x.label }))} />}>
          {list.length === 0 ? (
            <Empty title="Nothing yet">Title changes, eras, rule changes, Grand Prix winners and the classes of prospects are written here as they happen.</Empty>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {list.slice(0, 200).map((x, i) => (
                <div key={i} className="small">
                  <span className="tiny dim" style={{ display: "inline-block", width: 96 }}>{fmtDate(x.day, { year: true })}</span> {x.text}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
      <div className="c4 stack">
        <Panel title="The era">
          <div className="dx" style={{ fontSize: 20 }}>{h.era ? ERA_NAMES[h.era.id].replace(/^the /, "The ") : "The era of the complete fighter"}</div>
          <p className="tiny dim" style={{ marginTop: 4 }}>{h.era ? `Since ${fmtDate(h.era.since, { year: true })}. ` : ""}Read each January from what the UFC's champions do best; the judges' taste follows it.</p>
        </Panel>
        <Panel title="Rules in force">
          {rules.length === 0 ? <p className="small muted">The unified rules as the world began.</p> : rules.map(([r, d]) => <div key={r} className="small">{RULE_NAMES[r]} <span className="tiny dim">since {fmtDate(d, { year: true })}</span></div>)}
          <p className="tiny dim" style={{ marginTop: 6 }}>ONE Championship has always weighed in on the day with hydration tests: less of a cut, less of a drain.</p>
        </Panel>
        <Panel title="The leagues">
          {leagues.map((id) => {
            const r = h.rise?.[id] ?? 0;
            return (
              <div key={id} className="small">
                <b>{PROMOTIONS[id].short}</b> · prestige {PROMOTIONS[id].prestige} <span className={r > 0 ? "good" : r < 0 ? "bad" : "dim"}>{r > 0 ? `+${r}` : r < 0 ? r : "±0"}</span> since the start
              </div>
            );
          })}
        </Panel>
        {classes.length > 0 && (
          <Panel title="Classes of prospects">
            {classes.slice(0, 6).map(([y, ids]) => (
              <div key={y} className="small" style={{ marginBottom: 6 }}>
                <b>{y}</b>: {ids.map((id, i) => <span key={id}>{i ? ", " : ""}<FighterLink w={w} id={id} short /></span>)}
              </div>
            ))}
          </Panel>
        )}
      </div>
    </div>
  );
}
