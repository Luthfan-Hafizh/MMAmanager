// A bracket drawn as one: a column a round, a line from each fight to the next, and at the end who
// won it (or the medals). The amateur championships, Road to UFC and the Grand Prix share it. On a
// phone the rounds stand under each other.

import type { ReactNode } from "react";
import { fmtDate } from "../../core/time";
import type { Bout, World } from "../../model/types";
import { fullName } from "../../world/core";
import { Flag, ScrollRow } from "../components";
import { Link } from "../router";

export interface BracketRound {
  name: string;
  /** The day it's fought, when it's known. */
  day?: number;
}

export interface BracketData {
  /** Round by round in bracket order: 0-1, 2-3... meet; the last list holds who is still in. */
  slots: (string | null)[][];
  rounds: BracketRound[];
  /** The fight of a pair, for how it ended. */
  boutOf?: (round: number, pair: number) => Bout | undefined;
  /** A place nobody could fill once the round is made. */
  bye?: (round: number) => boolean;
}

/** "Dec", "Sub R2", "KO R1", "Dec, extra round". */
function howOf(b: Bout | undefined): string {
  const r = b?.res;
  if (!r) return "";
  const rd = r.ot ? "extra round" : `R${r.round}`;
  if (r.method === "DEC") return r.ot ? "Dec, extra round" : "Dec";
  return `${r.method === "SUB" ? "Sub" : r.method === "KO" || r.method === "TKO" ? "KO" : r.method} ${rd}`;
}

export interface BracketPick {
  key: string;
  /** Over the name: a date, a year. */
  top?: string;
  name: string;
  /** Under it: where the bracket stands, or who won. */
  note: string;
  title?: string;
}

/** The brackets to choose from, side by side: a date over the name, how it stands under it. */
export function BracketRow({ value, items, onPick, label }: { value: string; items: BracketPick[]; onPick: (key: string) => void; label: string }) {
  return (
    <ScrollRow className="bx-row" active={value} label={label}>
      {items.map((x) => (
        <button key={x.key} type="button" className={x.key === value ? "on" : undefined} aria-pressed={x.key === value} title={x.title} onClick={() => onPick(x.key)}>
          {x.top && <span>{x.top}</span>}
          <strong>{x.name}</strong>
          <span>{x.note}</span>
        </button>
      ))}
    </ScrollRow>
  );
}

/** Where a professional bracket stands: who won it, or what is next. */
export function bracketNote(w: World, slots: (string | null)[][], evs: (string | null)[], rounds: string[], winner?: string): string {
  if (winner && w.fighters[winner]) return `${fullName(w.fighters[winner])} won it`;
  const r = Math.min(slots.length - 1, rounds.length - 1);
  const day = evs[r] ? w.events[evs[r]!]?.day : undefined;
  return `${rounds[r]}${day !== undefined ? `, ${fmtDate(day, { year: false })}` : " next"}`;
}

export function BracketName({ w, id, cls = "" }: { w: World; id: string | null | undefined; cls?: string }) {
  const f = id ? w.fighters[id] : undefined;
  if (!id || !f) return <span className={`bx-f tba ${cls}`}>TBA</span>;
  return <span className={`bx-f ${cls}${f.ctrl ? " me" : ""}`}><Flag code={f.country} /><Link to={`/fighter/${id}`}>{fullName(f)}</Link></span>;
}

export function Bracket({ w, data, endName, end }: { w: World; data: BracketData; endName: string; end: ReactNode }) {
  const n = data.rounds.length;
  return (
    <div className="bx" style={{ "--bx": n } as React.CSSProperties}>
      {data.rounds.map((r, i) => {
        const slots = data.slots[i];
        const next = data.slots[i + 1];
        const pairs = slots ? slots.length / 2 : Math.pow(2, n - i - 1);
        return (
          <section key={r.name} className="bx-r">
            <h4>{r.name}{r.day !== undefined && <span>{fmtDate(r.day, { year: false })}</span>}</h4>
            <div className="bx-col">
              {Array.from({ length: pairs }, (_, p) => {
                const won = next?.[p];
                const how = howOf(data.boutOf?.(i, p));
                const side = (id: string | null | undefined) =>
                  !id && data.bye?.(i) ? <span className="bx-f tba">Bye</span> : <BracketName w={w} id={id} cls={won && id ? (won === id ? "won" : "out") : ""} />;
                return <div key={p} className="bx-slot"><div className="bx-m">{side(slots?.[2 * p])}{side(slots?.[2 * p + 1])}{how && <small>{how}</small>}</div></div>;
              })}
            </div>
          </section>
        );
      })}
      <section className="bx-r bx-end">
        <h4>{endName}</h4>
        <div className="bx-col"><div className="bx-slot"><div className="bx-m">{end}</div></div></div>
      </section>
    </div>
  );
}
