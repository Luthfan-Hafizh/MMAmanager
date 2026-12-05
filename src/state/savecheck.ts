// A save file from outside the game (Import a save, or a file dropped on the title screen) is
// checked before it's trusted: a size it can't be, a file that unpacks into gigabytes, names
// JavaScript treats specially, values out of range and links to things that aren't in the save.
// What can be put right is, and the player is told what; what can't, refuses the file with the
// reason. A save the game wrote itself is never touched by this.

import { ATTRS } from "../model/attributes";
import { DIVISIONS } from "../data/divisions";
import type { Bout, Fighter, World } from "../model/types";

/** The biggest save file accepted (a long career is a few megabytes). */
export const MAX_FILE = 64 * 1024 * 1024;
/** The most a save may unpack to. */
export const MAX_TEXT = 400 * 1024 * 1024;

export class SaveError extends Error {}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;

/** Read a file as text, unpacking a .gz, and stop once it's bigger than any save can be. */
export async function readSaveText(file: File): Promise<string> {
  if (file.size > MAX_FILE) throw new SaveError(`This file is too big to be a save (${mb(file.size)}; a save is a few MB).`);
  const gz = file.name.endsWith(".gz");
  if (!gz) return await file.text();
  if (typeof DecompressionStream === "undefined") throw new SaveError("This browser can't open a .gz save: export it again as .json.");
  const reader = file.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const dec = new TextDecoder();
  let out = "";
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.byteLength;
      if (n > MAX_TEXT) {
        await reader.cancel();
        throw new SaveError("This file unpacks into far more than a save ever does: it isn't one, and it wasn't opened.");
      }
      out += dec.decode(value, { stream: true });
    }
  } catch (e) {
    if (e instanceof SaveError) throw e;
    throw new SaveError("This .gz file is damaged: it can't be unpacked.");
  }
  return out + dec.decode();
}

/** JSON without the names JavaScript treats specially (a crafted file could use them to confuse the code). */
export function parseSave(text: string): unknown {
  try {
    return JSON.parse(text, (k, v) => (k === "__proto__" || k === "constructor" || k === "prototype" ? undefined : v));
  } catch {
    throw new SaveError("That file is not an MMA Manager save.");
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Check an imported save and put right what can be. Throws SaveError when the file can't be a
 * career; returns what it repaired, in words, otherwise.
 */
export function checkSave(w: World): string[] {
  const fixes = new Map<string, number>();
  const fix = (what: string, n = 1) => fixes.set(what, (fixes.get(what) ?? 0) + n);
  const bad = (why: string): never => {
    throw new SaveError(`That file is not a usable MMA Manager save: ${why}.`);
  };

  if (!isObj(w)) bad("it holds no career");
  if (typeof w.id !== "string" || !w.id) bad("it has no career id");
  if (!num(w.day) || !num(w.v)) bad("the date or the version is missing");
  for (const k of ["fighters", "bouts", "events", "gyms", "promos"] as const) if (!isObj(w[k])) bad(`the ${k} are missing`);
  if (!isObj(w.career) || !Array.isArray(w.career.fighters)) bad("the career is missing");
  for (const k of ["news", "inbox", "hof", "awards", "p4p"] as const) {
    // An older save may simply not have the list yet: put back quietly.
    if (!Array.isArray(w[k])) (w as unknown as Record<string, unknown[]>)[k] = [];
  }
  if (!isObj(w.ids)) {
    w.ids = {};
    fix("the id counters reset");
  }
  if (typeof w.name !== "string") w.name = "Imported career";
  if (w.name.length > 120) w.name = w.name.slice(0, 120);

  // The fighters: an id, attributes in range, a record that counts.
  const gymIds = Object.keys(w.gyms);
  for (const [id, f] of Object.entries(w.fighters) as [string, Fighter][]) {
    if (!isObj(f) || !isObj(f.attrs) || typeof f.first !== "string" || typeof f.surname !== "string") {
      delete w.fighters[id];
      fix("broken fighters left out");
      continue;
    }
    if (f.id !== id) {
      f.id = id;
      fix("fighter ids put right");
    }
    for (const k of ATTRS) {
      const v = f.attrs[k];
      if (!num(v)) {
        f.attrs[k] = 10;
        fix("missing attributes set to an average 10");
      } else if (v < 1 || v > 20) {
        f.attrs[k] = Math.min(20, Math.max(1, v));
        fix("attributes out of range (1 to 20) brought back in");
      }
    }
    if (!isObj(f.rec)) {
      f.rec = { w: 0, l: 0, d: 0, nc: 0, koW: 0, koL: 0, subW: 0, subL: 0, decW: 0, decL: 0 } as Fighter["rec"];
      fix("missing fight records started again");
    } else {
      for (const [k, v] of Object.entries(f.rec)) {
        if (!num(v) || v < 0) {
          (f.rec as unknown as Record<string, number>)[k] = 0;
          fix("impossible numbers in fight records set to 0");
        }
      }
    }
    if (!Array.isArray(f.bouts)) {
      f.bouts = [];
      fix("missing fight lists started again");
    }
    if (!num(f.birth)) {
      f.birth = w.day - 27 * 365;
      fix("missing birthdays set");
    }
    if (!(f.div in DIVISIONS)) {
      f.div = "LW";
      fix("unknown weight classes set to lightweight");
    }
    if (typeof f.gym !== "string" || (f.gym && !(f.gym in w.gyms) && gymIds.length)) {
      f.gym = gymIds[0];
      fix("fighters at a gym that isn't in the save moved");
    }
    for (const k of ["pop", "fatigue", "sharp", "morale"] as const) {
      const v = (f as unknown as Record<string, unknown>)[k];
      if (v !== undefined && (!num(v) || v < 0 || v > 100)) {
        (f as unknown as Record<string, number>)[k] = num(v) ? Math.min(100, Math.max(0, v)) : 50;
        fix("condition values out of range brought back in");
      }
    }
  }

  // The bouts: both fighters there, in an event that's there.
  for (const [id, b] of Object.entries(w.bouts) as [string, Bout][]) {
    if (!isObj(b) || !(b.a in w.fighters) || !(b.b in w.fighters) || typeof b.ev !== "string") {
      delete w.bouts[id];
      fix("fights with a fighter who isn't in the save left out");
    }
  }
  for (const f of Object.values(w.fighters)) {
    const keep = f.bouts.filter((id) => id in w.bouts);
    if (keep.length !== f.bouts.length) {
      f.bouts = keep;
      fix("fight lists tidied");
    }
  }
  for (const ev of Object.values(w.events)) {
    if (!isObj(ev) || !Array.isArray(ev.bouts)) continue;
    const keep = ev.bouts.filter((id) => id in w.bouts);
    if (keep.length !== ev.bouts.length) {
      ev.bouts = keep;
      fix("event cards tidied");
    }
  }

  // The career: its fighters are in the save, the money is a number.
  const mine = w.career.fighters.filter((id) => typeof id === "string" && id in w.fighters);
  if (mine.length !== w.career.fighters.length) {
    w.career.fighters = mine;
    fix("career fighters who aren't in the save left out");
  }
  if (!mine.length && w.career.mode !== "manager") bad("the career's fighter isn't in it");
  const c = w.career as unknown as Record<string, unknown>;
  if ("money" in c && !num(c.money)) {
    c.money = 0;
    fix("the bank balance, which wasn't a number, set to 0");
  }
  if (!isObj(w.career.fc)) {
    w.career.fc = {};
    fix("the career notes started again");
  }

  return [...fixes].map(([what, n]) => (n > 1 ? `${what} (${n})` : what));
}
