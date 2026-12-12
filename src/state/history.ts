// Real fight histories (before the world began), from Wikipedia's MMA record
// tables. A separate file, fetched only when someone opens a real fighter.

import { useEffect, useState } from "react";
import { PROMOTIONS, type PromoId } from "../data/promotions";
import type { FarewellPast } from "../model/types";
import { pastReignsOf, type Lineage } from "./lineage";
import { isoOf } from "../core/time";

export interface HistoryRow {
  r: "W" | "L" | "D" | "NC";
  opp: string;
  method: string;
  event: string;
  /** YYYY-MM-DD */
  date: string;
  round: number;
  time: string;
  notes?: string;
  /** The opponent's id when they are in the game. */
  oid?: string;
}

export interface FighterHistory {
  /** The Wikipedia article it came from ("" when it was built from event pages, or from a Polish article). */
  title: string;
  /** The Polish article it came from, for a fighter the English Wikipedia has no record table for. */
  pl?: string;
  /** Built from Wikipedia's event pages, not an article: the promotions it covers ("bellator,ufc"); fights elsewhere aren't listed. */
  ev?: string;
  /** Wins, losses and draws that didn't match the official record (0 when it all matches). */
  off: number;
  rows: HistoryRow[];
}

export type RawHistory = { t: string; pl?: string; off?: number; ev?: string; h: (string | number | null)[][] };
type Raw = RawHistory;

/**
 * The histories come in small files, a thirty-second each (scripts/split-history.mjs, made
 * on every dev start and build): opening a fighter fetches one of them, not all the records.
 * The same hash as the script's.
 */
const HISTORY_SHARDS = 32;
export function shardOf(id: string): number {
  let h = 5381;
  for (let i = 0; i < id.length; i++) h = ((h * 33) ^ id.charCodeAt(i)) >>> 0;
  return h % HISTORY_SHARDS;
}

const read = (path: string): Promise<Record<string, Raw> | null> =>
  fetch(`${import.meta.env.BASE_URL}data/${path}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j?.f ?? null) as Record<string, Raw> | null)
    .catch(() => null);

let whole: Promise<Record<string, Raw>> | null = null;
const shards = new Map<number, Promise<Record<string, Raw>>>();

/** The shard a fighter's history is in (the whole file if the shards aren't there). */
export function loadHistory(id: string): Promise<Record<string, Raw>> {
  const k = shardOf(id);
  let p = shards.get(k);
  if (!p) {
    p = read(`history/${String(k).padStart(2, "0")}.json`).then((f) => f ?? (whole = whole ?? read("history.json").then((all) => all ?? {})));
    shards.set(k, p);
  }
  return p;
}

export function rowsOf(raw: Raw): FighterHistory {
  return {
    title: raw.t,
    pl: raw.pl,
    ev: raw.ev,
    off: raw.off ?? 0,
    rows: raw.h.map((h) => ({
      r: h[0] as HistoryRow["r"],
      opp: String(h[1] ?? ""),
      method: String(h[2] ?? ""),
      event: String(h[3] ?? ""),
      date: String(h[4] ?? ""),
      round: Number(h[5] ?? 0),
      time: String(h[6] ?? ""),
      notes: h[7] ? String(h[7]) : undefined,
      oid: h[8] ? String(h[8]) : undefined,
    })),
  };
}

/**
 * undefined while loading, null when there is none. `start`: the world's first day; a fight
 * on or after it isn't this world's past (a career begun before the data was brought up to
 * date had those weeks itself).
 */
export function useHistory(id: string, real: boolean | undefined, start?: number): FighterHistory | null | undefined {
  const [h, setH] = useState<FighterHistory | null | undefined>(real ? undefined : null);
  useEffect(() => {
    if (!real) {
      setH(null);
      return;
    }
    let live = true;
    setH(undefined);
    loadHistory(id).then((all) => {
      if (!live) return;
      const h = all[id] ? rowsOf(all[id]) : null;
      const cut = start === undefined ? null : isoOf(start);
      setH(h && cut ? { ...h, rows: h.rows.filter((r) => !r.date || r.date < cut) } : h);
    });
    return () => {
      live = false;
    };
  }, [id, real, start]);
  return h;
}

/** The latest title a real fighter won before the world began, from the notes. */
export function realTitleWin(h: FighterHistory, promo: string): { date: string; defenses: number; interim: boolean } | null {
  const rows = [...h.rows].reverse(); // oldest first
  let won: { date: string; defenses: number; interim: boolean } | null = null;
  for (const r of rows) {
    const n = (r.notes ?? "").toLowerCase();
    if (!n.includes(promo.toLowerCase())) continue;
    if (/\bwon the\b.*championship/.test(n) && r.r === "W") won = { date: r.date, defenses: 0, interim: n.includes("interim") };
    else if (/\b(defended|retained)\b.*championship/.test(n) && r.r === "W" && won) won.defenses++;
    else if (/\blost the\b.*championship/.test(n)) won = null;
    else if (/\bpromoted to undisputed\b/.test(n) && won) won.interim = false;
  }
  return won;
}

/** A fight on the promotion's cards, by the event's name (the UFC's include The Ultimate Fighter's finales). */
function atPromo(event: string, promo: PromoId): boolean {
  return promo === "ufc" ? /^(UFC|The Ultimate Fighter)\b/.test(event) : event.startsWith(PROMOTIONS[promo].short);
}

/**
 * What a real fighter did at a promotion before the world began, for a farewell fight
 * (career/farewell.ts): title fights and bonuses from the record table's notes, reigns
 * that had ended from the title lineage, and the opponents met who are in the game.
 */
export function farewellPast(h: FighterHistory | null | undefined, l: Lineage | null | undefined, id: string, promo: PromoId): FarewellPast | undefined {
  if (!h && !l) return undefined;
  const short = PROMOTIONS[promo].short;
  let fights = 0;
  let titleFights = 0;
  let bonuses = 0;
  const met: NonNullable<FarewellPast["met"]> = [];
  for (const r of h?.rows ?? []) {
    if (r.oid) met.push({ id: r.oid, r: r.r });
    if (!atPromo(r.event, promo)) continue;
    fights++;
    const n = r.notes ?? "";
    if (/championship/i.test(n) && n.includes(short) && !/eliminator|tournament/i.test(n)) titleFights++;
    bonuses += (n.match(/\b(fight|performance|knockout|submission) of the night\b/gi) ?? []).length;
  }
  const ended = l ? pastReignsOf(l, id).filter((x) => x.promo === promo && !!x.r.u) : [];
  return { fights: h ? fights : undefined, titleFights, bonuses, reigns: ended.length, interim: ended.filter((x) => x.r.i).length, met };
}
