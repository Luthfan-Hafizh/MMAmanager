// What a change in the Editor is called, and how its value reads: "Reach 72" to 74.5"".

import { ageYears } from "../../core/time";
import { countWord, heightText } from "../../core/util";
import { countryOf } from "../../data/countries";
import { FIGHT_STYLES, type StyleId } from "../../data/fightstyles";
import { ATTR_INFO, type AttrKey } from "../../model/attributes";
import type { Edit, World } from "../../model/types";
import type { EditValue } from "../../world/editor";

const NAMES: Record<string, string> = {
  first: "First name",
  surname: "Surname",
  nick: "Nickname",
  nickAt: "Nickname goes",
  country: "Nationality",
  hometown: "Home town",
  birth: "Age",
  height: "Height",
  reach: "Reach",
  stance: "Stance",
  gym: "Gym",
  pot: "Potential",
  pop: "Popularity",
  strike: "Striking style",
  strikeM: "Striking mastery",
  wrestle: "Wrestling style",
  wrestleM: "Wrestling mastery",
  grapple: "Grappling style",
  grappleM: "Grappling mastery",
  name: "Name",
  city: "City",
  headCoach: "Head coach",
  rep: "Reputation",
  facilities: "Facilities",
  "coaches.head": "Head coach's level",
  "coaches.striking": "Striking coach",
  "coaches.grappling": "Grappling coach",
  "coaches.wrestling": "Wrestling coach",
  "coaches.sc": "Strength coach",
};

export const fieldName = (key: string): string => (key in ATTR_INFO ? ATTR_INFO[key as AttrKey].name : NAMES[key] ?? key);

/** A value as a person reads it: a height in feet, a gym by its name, nothing as "none". */
export function sayValue(w: World, key: string, v: EditValue): string {
  if (key === "birth") return String(ageYears(Number(v), w.day));
  if (key === "height") return heightText(Number(v));
  if (key === "reach") return `${Math.round(Number(v) * 2) / 2}"`;
  if (key === "country") return countryOf(String(v)).name;
  if (key === "gym") return w.gyms[String(v)]?.name ?? "a gym that has closed";
  if (key === "nickAt") return v === "front" ? "in front" : "in the middle";
  if (key === "strike" || key === "wrestle" || key === "grapple") return FIGHT_STYLES[v as StyleId]?.name ?? String(v);
  if (typeof v === "number") return String(Math.round(v));
  return v === "" ? "none" : v;
}

export interface Change {
  key: string;
  name: string;
  /** What stood there before, when that's known. */
  from: string | null;
  to: string;
}

export function changesIn(w: World, e: Edit | undefined): Change[] {
  return Object.entries(e?.set ?? {}).map(([key, v]) => ({ key, name: fieldName(key), from: e?.was && key in e.was ? sayValue(w, key, e.was[key]) : null, to: sayValue(w, key, v) }));
}

/** "Boxing 12 to 14, reach 72" to 74", and three more." */
export function changeLine(list: Change[], most = 4): string {
  const part = (c: Change, n: number) => `${n ? c.name.replace(/^./, (x) => x.toLowerCase()) : c.name} ${c.from !== null ? `${c.from} to ` : ""}${c.to}`;
  const shown = list.slice(0, most).map(part).join(", ");
  const rest = list.length - most;
  return rest > 0 ? `${shown}, and ${countWord(rest).toLowerCase()} more` : shown;
}
