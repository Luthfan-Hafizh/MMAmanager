// The Editor's changes: every one, what it was and what it is, each to be put back; the file that carries
// them to another career; and for your database the way back to the official data.

import { useRef } from "react";
import { plural } from "../../core/util";
import { clearDatabase, databasePack } from "../../state/database";
import { changed, closeEditor, toast, useWorld } from "../../state/store";
import { fullName } from "../../world/core";
import { loadPack, packOf, undoEdit } from "../../world/editor";
import { Fig } from "../art";
import { confirmBox, Panel } from "../components";
import { downloadText } from "../download";
import { go, Link } from "../router";
import { EditFrame, type Scope } from "./frame";
import { changesIn } from "./words";

const MOST = 80;

export function Changes({ scope }: { scope: Scope }) {
  const w = useWorld();
  const db = scope === "database";
  const file = useRef<HTMLInputElement>(null);
  const edits = w.edits ?? [];
  const fighters = edits.filter((e) => e.k === "fighter").length;
  const gyms = edits.length - fighters;
  const can = edits.filter((e) => e.was).length;
  const load = async (fl: File) => {
    try {
      const r = loadPack(w, JSON.parse(await fl.text()));
      changed();
      const got = `${plural(r.fields, "change")} to ${plural(r.applied, db ? "real fighter or gym" : "fighter or gym", db ? "real fighters and gyms" : "fighters and gyms")}`;
      toast(db ? `Added to your database: ${got}${r.missing ? `; ${r.missing} left out (not real ones)` : ""}.` : `Data pack loaded: ${got}${r.missing ? `; ${r.missing} not in this world` : ""}.`, "good");
    } catch (e) {
      toast(e instanceof SyntaxError ? "That file isn't a data pack." : (e as Error).message, "bad");
    }
  };
  const all = async () => {
    if (db) {
      if (!(await confirmBox({ title: "Back to the official data?", body: "Every change in your database is removed. Careers already started keep theirs. Export it first to keep a copy.", ok: "Remove my changes", danger: true }))) return;
      clearDatabase();
      await closeEditor({ keep: false });
      go("/editor");
      toast("Your database is the official data again.", "good");
    } else {
      if (!(await confirmBox({ title: "Put every change back?", body: `${plural(can, "fighter or gym goes", "fighters and gyms go")} back to what they were before you changed them. Save the data pack first to keep a copy.`, ok: "Put them back", danger: true }))) return;
      for (const e of [...edits]) undoEdit(w, e.k, e.id);
      changed();
      toast("Everything is back as it was.", "good");
    }
  };
  return (
    <EditFrame
      w={w}
      tab="pack"
      scope={scope}
      title={edits.length ? (db ? "What you changed" : "Changed in this career") : "Nothing changed yet"}
      blank={!edits.length}
      say={edits.length
        ? db
          ? "A new career takes these in when you start it with your database. The careers you have keep the data they began with."
          : "They live in this career only. As a data pack they can go into another one, or to a friend."
        : db
          ? "The official data, as every new career starts. Edit a real fighter or gym and it's listed here."
          : "Edit a fighter or a gym and it's listed here, with what it was before."}
      figs={edits.length ? <><Fig n={fighters} k={fighters === 1 ? "Fighter" : "Fighters"} /><Fig n={gyms} k={gyms === 1 ? "Gym" : "Gyms"} /></> : undefined}
    >
      <div className="ed-pack">
        <section>
          {edits.length > 0 ? (
            <ul className="ed-list">
              {edits.slice(-MOST).reverse().map((e) => {
                const f = e.k === "fighter" ? w.fighters[e.id] : undefined;
                const name = e.k === "fighter" ? (f ? fullName(f) : e.id) : w.gyms[e.id]?.name ?? e.id;
                return (
                  <li key={`${e.k}:${e.id}`}>
                    <Link to={`/editor/${e.k === "fighter" ? "fighters" : "gyms"}/${e.id}`}>{name}</Link>
                    <span>{changesIn(w, e).map((c) => <i key={c.key}>{c.name} {c.from !== null && <s>{c.from}</s>} <b>{c.to}</b></i>)}</span>
                    {e.was && <button type="button" className="btn sm" onClick={() => { const n = undoEdit(w, e.k, e.id); if (n) { changed(); toast(`${name}: ${plural(n, "change")} put back.`); } }}>Put back</button>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="ed-none">
              <button type="button" className="btn primary" onClick={() => go("/editor/fighters")}>Pick a fighter</button>
              <button type="button" className="btn" onClick={() => go("/editor/gyms")}>Pick a gym</button>
            </div>
          )}
          {edits.length > MOST && <p className="ed-more">The last {MOST} of {edits.length}.</p>}
        </section>
        <div className="stack">
          <Panel title={db ? "My database" : "Data pack"} hint={db ? "To keep, or to share" : "Changes in a file"}>
            <p className="muted">{db ? "Export it to keep a copy or give it to somebody; a file made by anybody else can be added to yours." : "Changes name fighters and gyms by id: the real ones are the same in every career, the world's own made-up ones only in the career they came from."}</p>
            <div className="row">
              {db
                ? <button type="button" className="btn" disabled={!edits.length} onClick={() => { downloadText("mma-manager-database.json", JSON.stringify(databasePack({ edits, at: 0 }), null, 1), "application/json"); toast("Database saved as a file.", "good"); }}>Export as a file</button>
                : <button type="button" className="btn" disabled={!edits.length} onClick={() => { downloadText(`mma-manager-data-pack-day${w.day}.json`, JSON.stringify(packOf(w), null, 1), "application/json"); toast("Data pack saved.", "good"); }}>Save data pack</button>}
              <button type="button" className="btn" onClick={() => file.current?.click()}>{db ? "Add a file" : "Load a data pack"}</button>
              <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const fl = e.target.files?.[0]; if (fl) void load(fl); e.target.value = ""; }} />
            </div>
          </Panel>
          {(db ? edits.length > 0 : can > 0) && (
            <Panel title={db ? "The official data" : "As it was"}>
              <p className="muted">{db ? "Removes every change at once. Careers already started keep theirs." : can < edits.length ? `${plural(can, "of these changes knows", "of these changes know")} what stood there before; the rest were made before the Editor kept it.` : "Puts every fighter and gym on this list back to what they were."}</p>
              <button type="button" className="btn danger" onClick={() => void all()}>{db ? "Back to the official data" : "Put everything back"}</button>
            </Panel>
          )}
        </div>
      </div>
    </EditFrame>
  );
}
