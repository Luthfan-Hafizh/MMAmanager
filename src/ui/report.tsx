// The fight report: round by round, the way a broadcast stats page shows it.
// Used after a live fight and on every finished bout.

import { useState } from "react";
import { clock } from "../core/time";
import type { Bout, FightLogLine, Fighter, RoundStat, World } from "../model/types";
import { roundsOf, roundSummary, roundVerdict, totals } from "../world/report";
import { methodText } from "../engine/sim";
import { namedOfficials, surnameOf } from "../world/officials";

export interface ReportData {
  a: Fighter;
  b: Fighter;
  rounds: [RoundStat, RoundStat][];
  rcards?: string[][];
  /** A tournament bout that went to an extra round: the last round is that one. */
  ot?: boolean;
  log?: FightLogLine[];
  winner?: "a" | "b" | null;
  method?: string;
  detail?: string;
  endRound?: number;
  endTime?: number;
  /** Round length: key moments are timed on the broadcast clock (time left) when it's known. */
  roundSec?: number;
  /** Each judge's leaning: d damage, v volume, g grappling. */
  jt?: string;
  /** The judges' names, in the same order (world/officials.ts), and the referee's. */
  jn?: string[];
  rf?: string;
}

/** A judge's leaning, in a word and in a line. */
export const JUDGE_LEAN: Record<string, [string, string]> = {
  d: ["Damage", "Scores the harder, cleaner shots"],
  v: ["Volume", "Counts the strikes landed"],
  g: ["Grappling", "Rewards takedowns and control"],
};

export function reportOf(w: World, b: Bout): ReportData | null {
  const r = b.res;
  const rounds = roundsOf(r);
  const A = w.fighters[b.a];
  const B = w.fighters[b.b];
  if (!r || !rounds || !A || !B) return null;
  const off = namedOfficials(w, b);
  return { a: A, b: B, rounds, rcards: r.rcards, log: r.log, winner: r.winner, method: r.method, detail: r.detail, endRound: r.round, endTime: r.time, roundSec: b.roundSec, ot: r.ot, jt: r.jt, jn: off?.judges.map((j) => surnameOf(j.name)), rf: off?.ref.name };
}

const pct = (l: number, a: number) => (a ? `${Math.round((l / a) * 100)}%` : "–");

function Row({ k, a, b, fa, fb, sub }: { k: string; a: number; b: number; fa?: string; fb?: string; sub?: boolean }) {
  const t = a + b || 1;
  return (
    <div className={`fr-row${sub ? " sub" : ""}`}>
      <div className="v a">{fa ?? a}</div>
      <div className="k">{k}</div>
      <div className="v b">{fb ?? b}</div>
      <div className="bars"><i className="a" style={{ width: `${(a / t) * 100}%` }} /><i className="b" style={{ width: `${(b / t) * 100}%` }} /></div>
    </div>
  );
}

export function StatTable({ A, B }: { A: RoundStat; B: RoundStat }) {
  return (
    <div className="fr-stats">
      <Row k="Significant strikes" a={A.sigL} b={B.sigL} fa={`${A.sigL}/${A.sigA}`} fb={`${B.sigL}/${B.sigA}`} />
      <Row k="Accuracy" a={A.sigA ? A.sigL / A.sigA : 0} b={B.sigA ? B.sigL / B.sigA : 0} fa={pct(A.sigL, A.sigA)} fb={pct(B.sigL, B.sigA)} sub />
      <Row k="Head" a={A.head} b={B.head} fa={`${A.head}/${A.headA}`} fb={`${B.head}/${B.headA}`} sub />
      <Row k="Body" a={A.body} b={B.body} fa={`${A.body}/${A.bodyA}`} fb={`${B.body}/${B.bodyA}`} sub />
      <Row k="Legs" a={A.leg} b={B.leg} fa={`${A.leg}/${A.legA}`} fb={`${B.leg}/${B.legA}`} sub />
      <Row k="At distance" a={A.dist} b={B.dist} sub />
      <Row k="In the clinch" a={A.clinch} b={B.clinch} sub />
      <Row k="On the ground" a={A.ground} b={B.ground} sub />
      <Row k="Total strikes" a={A.totL} b={B.totL} fa={`${A.totL}/${A.totA}`} fb={`${B.totL}/${B.totA}`} />
      <Row k="Knockdowns" a={A.kd} b={B.kd} />
      <Row k="Takedowns" a={A.tdL} b={B.tdL} fa={`${A.tdL}/${A.tdA}`} fb={`${B.tdL}/${B.tdA}`} />
      <Row k="Submission attempts" a={A.subA} b={B.subA} />
      <Row k="Reversals" a={A.rev} b={B.rev} />
      <Row k="Control time" a={A.ctrl} b={B.ctrl} fa={clock(A.ctrl)} fb={clock(B.ctrl)} />
    </div>
  );
}

function Condition({ r, name, side }: { r: RoundStat; name: string; side: "a" | "b" }) {
  const m = (label: string, n: number | undefined, title?: string) => {
    // A great gas tank is a little deeper than full: the meter ends at 100.
    const v = n === undefined ? undefined : Math.min(100, n);
    return v === undefined ? null : (
      <div className={`fr-meter${title ? "" : v < 35 ? " bad" : v < 60 ? " warn" : ""}`} title={title}>
        <span>{label}</span>
        <b>{v}</b>
        <i aria-hidden="true"><i style={{ width: `${v}%` }} /></i>
      </div>
    );
  };
  return (
    <div className={`fr-cond ${side}`}>
      <b>{name}</b>
      {m("Head", r.hd)}
      {m("Body", r.bd)}
      {m("Legs", r.lg)}
      {m("Gas tank", r.st)}
      {m("Reads", r.rd, "Fight IQ in the fight: how far the fighter had the opponent worked out by the end of the round. More reads, more counters and cleaner shots.")}
      {r.gd && <p className="fr-guard" title="Where the fighter was defending at the end of the round">Guarding: head {r.gd[0]}%, body {r.gd[1]}%, legs {r.gd[2]}%</p>}
    </div>
  );
}

/** The introductions before the first exchange (the referee, the stances) aren't moments of the fight. */
const isMoment = (l: FightLogLine) => !(l.kind === "round" && l.t < 10) && (!!l.big || ["kd", "rock", "finish", "call"].includes(l.kind ?? "") || (l.kind === "read" && (l.r > 1 || l.t > 5)));

export function FightReport({ data, title = "The report", moments: told = true }: { data: ReportData; title?: string; /** Off where the play by play stands on the same page. */ moments?: boolean }) {
  const { a: A, b: B, rounds } = data;
  // One round is the whole fight: nothing to pick between.
  const one = rounds.length === 1;
  const [sel, setSel] = useState<number>(one ? 0 : -1);
  const last = rounds[rounds.length - 1];
  // Read from the stool too, with rounds still to come.
  const over = !!data.method;
  const cur = sel < 0 ? totals(rounds) : rounds[sel];
  const cards = sel >= 0 ? data.rcards?.[sel] : undefined;
  const ended = (i: number) => data.method && data.method !== "DEC" && data.method !== "DRAW" && data.endRound === i + 1;
  // A tournament bout's extra round is the last one.
  const name = (i: number) => (data.ot && i === rounds.length - 1 ? "Extra round" : `Round ${i + 1}`);
  /** Whose round a card says it was, and in whose colour. */
  const whose = (x: number, y: number): [string, string | undefined] => (x > y ? [A.surname, "a"] : y > x ? [B.surname, "b"] : ["Even", undefined]);
  const moments = told ? (data.log ?? []).filter(isMoment) : [];
  // The judges' totals, from the rounds they scored.
  const judges = (data.rcards?.[0] ?? []).map((_, j) => (data.rcards ?? []).reduce((t, r) => {
    const [x, y] = (r[j] ?? "0-0").split("-").map(Number);
    return [t[0] + x, t[1] + y] as [number, number];
  }, [0, 0] as [number, number]));
  const judge = (j: number, x: number, y: number) => {
    const [who, side] = whose(x, y);
    const lean = data.jt?.[j] ? JUDGE_LEAN[data.jt[j]] : undefined;
    return (
      <li key={j} title={lean?.[1]}>
        <b>{x}–{y}</b>
        <span className={side}>{who}</span>
        <small>{[data.jn?.[j], lean?.[0]].filter(Boolean).join(", ")}</small>
      </li>
    );
  };
  return (
    <section className="fr" aria-label={title}>
      <h3>{title}</h3>
      {!one && <div className="fr-rds" role="tablist" aria-label="Rounds">
        <button type="button" role="tab" aria-selected={sel < 0} className={sel < 0 ? "on" : undefined} onClick={() => setSel(-1)}>
          <span>All rounds</span>
          <b>{data.ot ? `${rounds.length - 1} and an extra one` : `${rounds.length} rounds`}</b>
        </button>
        {rounds.map((r, i) => {
          const v = roundVerdict(data.rcards?.[i]);
          const [who, side] = ended(i) ? ["The finish", data.winner ?? undefined] : data.rcards?.[i] ? whose(v.a, v.b) : ["Not scored", undefined];
          return (
            <button key={i} type="button" role="tab" aria-selected={sel === i} className={sel === i ? "on" : undefined} onClick={() => setSel(i)}>
              <span>{name(i)}</span>
              <b className={side}>{who}</b>
              <span>{r[0].sigL}–{r[1].sigL} landed{r[0].kd + r[1].kd ? `, ${r[0].kd + r[1].kd} down` : ""}</span>
            </button>
          );
        })}
      </div>}
      <div className={`fr-grid${one ? " one" : ""}`}>
        <div>
          <div className="fr-names">
            <span className="a">{A.surname}</span>
            <span className="m">{sel < 0 || (one && over) ? (over ? "The whole fight" : "So far") : name(sel)}</span>
            <span className="b">{B.surname}</span>
          </div>
          <StatTable A={cur[0]} B={cur[1]} />
        </div>
        <div className="fr-side">
          {sel < 0 ? (
            <>
              {judges.length > 0 && (
                <div>
                  <h4>{data.method === "DEC" || data.method === "DRAW" ? "The judges" : "The judges' cards so far"}</h4>
                  <ol className="fr-cards">{judges.map(([x, y], j) => judge(j, x, y))}</ol>
                </div>
              )}
              {last?.[0].hd !== undefined && (
                <div>
                  <h4>{over ? "How they finished it" : "How they are now"}</h4>
                  <div className="fr-conds">
                    <Condition r={last[0]} name={A.surname} side="a" />
                    <Condition r={last[1]} name={B.surname} side="b" />
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <p>{roundSummary(A, B, rounds[sel], cards, ended(sel) ? { method: methodText(data.method as never, data.detail ?? ""), time: data.endTime ?? 0 } : undefined)}</p>
              <div>
                <h4>The judges</h4>
                {cards?.length ? (
                  <ol className="fr-cards">{cards.map((c, j) => judge(j, Number(c.split("-")[0]), Number(c.split("-")[1])))}</ol>
                ) : (
                  <p className="small dim">{ended(sel) ? "Not scored: the fight ended in this round." : "No scores kept for this round."}</p>
                )}
              </div>
              <div>
                <h4>{one && over ? "How they finished it" : "At the end of the round"}</h4>
                {rounds[sel][0].hd === undefined ? (
                  <p className="small dim">Condition is kept for fights from this version on.</p>
                ) : (
                  <div className="fr-conds">
                    <Condition r={rounds[sel][0]} name={A.surname} side="a" />
                    <Condition r={rounds[sel][1]} name={B.surname} side="b" />
                  </div>
                )}
              </div>
            </>
          )}
          {sel < 0 && (
            <p className="small dim">{data.rf ? `The referee was ${data.rf}. ` : ""}Pick a round for its scores, a summary, and the state both were in after it.</p>
          )}
        </div>
      </div>
      {moments.length > 0 && (
        <div className="fr-moments">
          <h4>Key moments</h4>
          <div>
            {rounds.map((_, i) => {
              const lines = moments.filter((l) => l.r === i + 1 && (sel < 0 || sel === i));
              if (!lines.length) return null;
              return (
                <div key={i} className="fr-mround">
                  <h5>{name(i)}</h5>
                  {lines.map((l, k) => (
                    <div key={k} className={`fr-moment${l.side !== undefined ? ` s${l.side}` : ""}${l.kind === "finish" ? " finish" : ""}`}>
                      <time>{data.roundSec ? clock(Math.max(0, data.roundSec - l.t)) : clock(l.t)}</time>
                      <span>{l.text}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
