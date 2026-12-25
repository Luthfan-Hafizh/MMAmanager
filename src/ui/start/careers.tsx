// The careers on this computer: a row each with where it stands, opening in place to its saves
// (copies and monthly backups) and what else can be done with it.

import { useEffect, useState } from "react";
import { DIFFICULTY_NAMES, type Difficulty } from "../../career/difficulty";
import { fmtDate } from "../../core/time";
import { DIVISIONS, type DivisionId } from "../../data/divisions";
import { PROMOTIONS, brandOn, type PromoId } from "../../data/promotions";
import { compatible, deleteSave, exportWorld, listBackups, listCopies, loadPoint, loadWorld, type SaveMeta } from "../../state/persist";
import { SAVE_VERSION } from "../../world/saveversion";
import { forgetCareer, openEditor, save, setBusy, setWorld, toast } from "../../state/store";
import { confirmBox } from "../components";
import { go } from "../router";

export const ago = (t: number) => {
  const mins = Math.round((Date.now() - t) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 8 ? `${d} day${d === 1 ? "" : "s"} ago` : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export const promoOf = (s: SaveMeta) => (s.promo && s.promo in PROMOTIONS ? brandOn(s.promo as PromoId, s.day) : null);
export const divOf = (s: SaveMeta) => (s.div && s.div in DIVISIONS ? DIVISIONS[s.div as DivisionId] : null);
export const placeOf = (s: SaveMeta) => (s.rank === 0 ? "Champion" : s.rank ? `#${s.rank}` : null);
export const levelOf = (s: SaveMeta) => (s.diff && s.diff !== "normal" ? DIFFICULTY_NAMES[s.diff as Difficulty] ?? s.diff : null);

/** The name in two sizes; a save from before 5.0 has it in one piece. */
export function namesOf(s: SaveMeta): { first?: string; last: string } {
  if (s.last) return { first: s.first, last: s.last };
  if (s.mode === "manager") return { last: s.who };
  const i = s.who.lastIndexOf(" ");
  return i > 0 ? { first: s.who.slice(0, i), last: s.who.slice(i + 1) } : { last: s.who };
}

/** What a career is: "5-1, Cage Warriors #4 at bantamweight". */
export function factsOf(s: SaveMeta): string {
  if (s.mode === "manager") return s.clients === undefined ? "An agency" : `An agency, ${s.clients} ${s.clients === 1 ? "client" : "clients"}`;
  const p = promoOf(s);
  const d = divOf(s);
  const rk = placeOf(s);
  return [s.rec, p && `${p.short}${rk ? (rk === "Champion" ? " champion" : ` ${rk}`) : ""}${d ? ` at ${d.name.toLowerCase()}` : ""}`].filter(Boolean).join(", ") || "A career";
}

/** Runs something long with its words over the page; what goes wrong is said, not thrown. */
export async function during(words: string, job: () => Promise<void>): Promise<void> {
  setBusy(words);
  try {
    await job();
  } catch (e) {
    toast(String((e as Error).message), "bad");
  } finally {
    setBusy(null);
  }
}

function Open({ s, refresh }: { s: SaveMeta; refresh: () => void }) {
  const [points, setPoints] = useState<SaveMeta[] | null>(null);
  useEffect(() => {
    void Promise.all([listCopies(s.id), listBackups(s.id)]).then(([a, b]) => setPoints([...a, ...b]));
  }, [s.id]);
  const back = async (b: SaveMeta) => {
    if (!(await confirmBox({ title: b.label ? `Load "${b.label}"?` : "Restore this backup?", body: `The career goes back to ${fmtDate(b.day)} (game date). Everything since is lost, unless you save a copy or export the current save first.`, ok: b.label ? "Load it" : "Restore", danger: true }))) return;
    await during(b.label ? "Loading the copy…" : "Restoring the backup…", async () => {
      const w = await loadPoint(b);
      if (!w) throw new Error("That save isn't there any more.");
      setWorld(w);
      await save();
      go("/home");
      toast(`Restored to ${fmtDate(w.day)}.`, "good");
    });
  };
  const edit = () => during("Opening the editor…", async () => {
    const w = await loadWorld(s.id, (what) => toast(what, "info"));
    if (!w) throw new Error("Career not found.");
    openEditor(w, "career");
    go("/editor");
  });
  const file = () => during("Making the file…", async () => {
    const w = await loadWorld(s.id, (what) => toast(what, "info"));
    if (w) exportWorld(w);
  });
  const remove = async () => {
    if (!(await confirmBox({ title: "Delete this career?", body: `The career of ${s.who} is deleted for good. Export it first to keep a copy.`, ok: "Delete", danger: true }))) return;
    await deleteSave(s.id);
    forgetCareer(s.id);
    refresh();
  };
  return (
    <div className="ts-open">
      <div>
        <h4>Go back to an earlier day</h4>
        {points === null ? <p>Looking…</p> : points.length === 0 ? (
          <p>No backups yet. The game keeps one each month of game time, the last three; copies of your own are saved in Settings.</p>
        ) : (
          <ul className="ts-points">
            {points.map((b) => (
              <li key={b.key ?? `bak${b.slot}`}>
                <span><b>{b.label ?? "Monthly backup"}</b>{fmtDate(b.day)}{b.rec && s.mode !== "manager" ? `, ${b.rec}` : ""}. Saved {ago(b.savedAt)}</span>
                <button className="btn sm" onClick={() => void back(b)}>{b.label ? "Load" : "Restore"}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h4>This career</h4>
        <ul className="ts-points">
          <li><span><b>Edit its world</b>Fighters and gyms, without playing</span><button className="btn sm" onClick={() => void edit()}>Edit</button></li>
          <li><span><b>Export the save</b>A file to keep, or to move to another computer</span><button className="btn sm" onClick={() => void file()}>Export</button></li>
          <li><span><b>Delete it</b>For good, after a check</span><button className="btn sm danger" onClick={() => void remove()}>Delete</button></li>
        </ul>
      </div>
    </div>
  );
}

export function Careers({ list, load, refresh }: { list: SaveMeta[]; load: (id: string) => void; refresh: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const FIRST = 6;
  const shown = all || list.length <= FIRST + 1 ? list : list.slice(0, FIRST);
  return (
    <>
    <ul className="ts-list">
      {shown.map((s) => {
        const ok = compatible(s);
        const n = namesOf(s);
        return (
          <li key={s.id} className={open === s.id ? "is-open" : undefined}>
            <div className="ts-row">
              <button className="ts-who" onClick={() => load(s.id)} disabled={!ok} title={ok ? `Continue ${s.who}` : undefined}>
                <b>{n.first && <span>{n.first} </span>}{n.last}</b>
                <small>{ok ? factsOf(s) : s.version > SAVE_VERSION ? "Saved by a newer version of the game: reload the page" : "Saved by a version too old to load"}</small>
              </button>
              <p>{s.line}</p>
              <div className="ts-when"><b>{fmtDate(s.day)}</b><span>{levelOf(s) ? `${levelOf(s)}, ` : ""}{ago(s.savedAt)}</span></div>
              <button className="ts-more" aria-expanded={open === s.id} aria-label={`${open === s.id ? "Close" : "Saves and more for"} ${s.who}`} onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? "Close" : "Saves and more"}</button>
            </div>
            {open === s.id && <Open s={s} refresh={() => { setOpen(null); refresh(); }} />}
          </li>
        );
      })}
    </ul>
    {shown.length < list.length && <button className="btn sm" onClick={() => setAll(true)}>Show all {list.length}</button>}
    </>
  );
}
