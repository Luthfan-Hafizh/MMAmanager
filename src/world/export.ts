// The world's data as CSV files for a spreadsheet: the fighters (with every visible
// attribute), the rankings, every result, and the career statistics. Only what the
// game shows goes out: no hidden potential or personality numbers.

import { ageAt, EPOCH_UTC } from "../core/time";
import { DIVISIONS } from "../data/divisions";
import { PROMOTIONS, brandOn } from "../data/promotions";
import { FIGHT_STYLES } from "../data/fightstyles";
import { ATTR_INFO, ATTRS, PILLARS, ovrOf, pillarRating } from "../model/attributes";
import type { Fighter, World } from "../model/types";
import { fullName, rankLabel, rankNumber, recordText } from "./core";
import { fightStyle } from "./fightstyle";

/** A cell, quoted when it must be; text that a spreadsheet would read as a formula is defused. */
function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : "";
  let s = String(v);
  if (/^[=+@\t\r]/.test(s) || /^-[^\d.]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV text with a header row, CRLF line ends (what spreadsheets expect). */
export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const iso = (day: number) => new Date(EPOCH_UTC + day * 86400000).toISOString().slice(0, 10);

/** Every fighter in the world, active and retired. */
export function fightersCsv(w: World): string {
  const head = [
    "id", "name", "nickname", "sex", "country", "age", "status", "promotion", "division", "rank", "record", "wins", "losses", "draws",
    "ko_wins", "sub_wins", "dec_wins", "ko_losses", "sub_losses", "overall", "height_in", "reach_in", "stance", "gym", "striking_style", "wrestling_style", "grappling_style",
    "striking_rating", "wrestling_rating", "grappling_rating",
    "popularity", "elo", ...ATTRS.map((k) => ATTR_INFO[k].name.toLowerCase().replace(/[^a-z0-9]+/g, "_")),
  ];
  const rows = Object.values(w.fighters).map((f) => {
    const st = fightStyle(f);
    return [
      f.id, fullName(f), f.nick ?? "", f.sex, f.country, ageAt(f.birth, w.day), f.status, f.promo ? PROMOTIONS[f.promo].short : "", DIVISIONS[f.div].name,
      f.promo && f.status === "active" ? rankLabel(w, f) : "", recordText(f), f.rec.w, f.rec.l, f.rec.d, f.rec.koW, f.rec.subW, f.rec.decW, f.rec.koL, f.rec.subL,
      Math.round(ovrOf(f.attrs) * 10) / 10, f.height, f.reach, f.stance, w.gyms[f.gym]?.name ?? "", FIGHT_STYLES[st.s].name, FIGHT_STYLES[st.w].name, FIGHT_STYLES[st.g].name,
      ...PILLARS.map((p) => pillarRating(f.attrs, p)),
      Math.round(f.pop), Math.round(f.elo), ...ATTRS.map((k) => Math.round(f.attrs[k] * 10) / 10),
    ];
  });
  return toCsv(head, rows);
}

/** Every promotion's rankings as they stand: the champion, the interim champion, then the numbered list. */
export function rankingsCsv(w: World): string {
  const rows: unknown[][] = [];
  for (const [pid, ps] of Object.entries(w.promos)) {
    const promo = PROMOTIONS[pid as keyof typeof PROMOTIONS];
    if (!promo) continue;
    for (const [div, list] of Object.entries(ps.ranks)) {
      const champ = ps.champs[div as keyof typeof ps.champs] ?? null;
      const ic = ps.interim[div as keyof typeof ps.interim] ?? null;
      const line = (pos: string, id: string) => {
        const f = w.fighters[id];
        if (f) rows.push([promo.short, DIVISIONS[div as keyof typeof DIVISIONS].name, pos, f.id, fullName(f), recordText(f)]);
      };
      if (champ) line("C", champ);
      (list ?? []).forEach((id, i) => line(ic && id === ic ? "IC" : String(rankNumber(list ?? [], ic, i)), id));
    }
  }
  return toCsv(["promotion", "division", "position", "fighter_id", "fighter", "record"], rows);
}

/** Every finished fight, oldest first. */
export function resultsCsv(w: World): string {
  const rows = Object.values(w.bouts)
    .filter((b) => b.status === "done" && b.res)
    .sort((a, b) => a.day - b.day || a.order - b.order)
    .map((b) => {
      const A = w.fighters[b.a];
      const B = w.fighters[b.b];
      const r = b.res!;
      const winner = r.winner === "a" ? A : r.winner === "b" ? B : null;
      return [
        iso(b.day), w.events[b.ev]?.name ?? "", brandOn(b.promo, b.day).short, DIVISIONS[b.div].name, b.kind, A ? fullName(A) : b.a, B ? fullName(B) : b.b,
        winner ? fullName(winner) : r.method === "DRAW" ? "Draw" : r.method === "NC" ? "No contest" : "", r.method, r.detail, r.round, `${Math.floor(r.time / 60)}:${String(Math.round(r.time % 60)).padStart(2, "0")}`, b.rounds,
        b.odds === undefined ? "" : Math.round(b.odds * 1000) / 1000,
      ];
    });
  return toCsv(["date", "event", "promotion", "division", "kind", "fighter_a", "fighter_b", "winner", "method", "detail", "round", "time", "scheduled_rounds", "odds_a"], rows);
}

/** Career statistics in this world, for every fighter who has fought in it. */
export function statsCsv(w: World): string {
  const rows = Object.values(w.fighters)
    .filter((f) => f.stats.fights > 0)
    .map((f: Fighter) => {
      const s = f.stats;
      const min = s.secs / 60 || 1;
      return [
        f.id, fullName(f), f.promo ? PROMOTIONS[f.promo].short : "", DIVISIONS[f.div].name, s.fights, Math.round(min * 10) / 10,
        s.sigL, s.sigA, s.sigA ? s.sigL / s.sigA : "", s.sigL / min, s.sigAbs / min, s.sigAbsA ? 1 - s.sigAbs / s.sigAbsA : "",
        s.head, s.body, s.leg, s.dist, s.clinch, s.ground, s.kd, s.kdAbs, s.tdL, s.tdA, s.tdA ? s.tdL / s.tdA : "", s.tdL / (min / 15),
        s.tdAbsA ? 1 - s.tdAbs / s.tdAbsA : "", s.subA, s.ctrl,
      ];
    });
  return toCsv([
    "id", "name", "promotion", "division", "fights", "minutes", "sig_landed", "sig_thrown", "sig_accuracy", "sig_landed_per_min", "sig_absorbed_per_min", "striking_defence",
    "head", "body", "legs", "at_distance", "in_clinch", "on_ground", "knockdowns", "knocked_down", "takedowns", "takedown_attempts", "takedown_accuracy", "takedowns_per_15",
    "takedown_defence", "submission_attempts", "control_seconds",
  ], rows);
}

/** The four files and their names. */
export const EXPORTS: { id: string; label: string; file: string; make: (w: World) => string }[] = [
  { id: "fighters", label: "Fighters", file: "fighters", make: fightersCsv },
  { id: "rankings", label: "Rankings", file: "rankings", make: rankingsCsv },
  { id: "results", label: "Results", file: "results", make: resultsCsv },
  { id: "stats", label: "Career statistics", file: "career-stats", make: statsCsv },
];
