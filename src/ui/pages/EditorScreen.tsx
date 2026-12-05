// The editor as its own screen, outside any career, as in FIFA: from the title screen's Editor
// (your database: the official world with your changes, never saved as a career) or from a
// career's menu (its world, without playing it). Done goes back to the title screen.

import { useEffect } from "react";
import { createWorld } from "../../world/create";
import { loadPack } from "../../world/editor";
import { closeEditor, getState, loadRoster, openEditor, setBusy, toast, useStore } from "../../state/store";
import { databasePack } from "../../state/database";
import { go, useRoute } from "../router";
import { Logo } from "../icons";
import { Loading } from "../components";
import { Editor } from "./Editor";

/** Builds your database's world: the official one, the same every time, with your changes put in. */
export async function openDatabase(): Promise<void> {
  setBusy("Opening the editor…");
  await new Promise((r) => setTimeout(r, 30));
  try {
    const w = createWorld(await loadRoster(), { name: "My database", seed: 20260101, mode: "manager", difficulty: "normal", agency: "Editor", managerName: "Editor" });
    const pack = databasePack();
    if (pack.edits.length) loadPack(w, pack);
    openEditor(w, "database");
  } catch (e) {
    toast(String((e as Error).message), "bad");
    go("/");
  } finally {
    setBusy(null);
  }
}

/** #/editor with nothing open (a reload, the title screen's Editor): your database. */
export function EditorLaunch() {
  useEffect(() => {
    if (!getState().world && !getState().busy) void openDatabase();
  }, []);
  return <Loading />;
}

export function EditorScreen() {
  const editing = useStore((s) => s.editing);
  const name = useStore((s) => s.world?.career.agency?.name);
  const who = useStore((s) => {
    const w = s.world;
    const me = w?.career.fighters[0] ? w.fighters[w.career.fighters[0]] : undefined;
    return me ? `${me.first} ${me.surname}`.trim() : null;
  });
  const route = useRoute();
  const db = editing === "database";
  // The address goes first: closed while still at #/editor, the launcher would open the database again.
  const done = async () => {
    go("/");
    await closeEditor();
  };
  return (
    <div className="eds">
      <header className="band ng-band">
        <div className="wrap">
          <div className="ng-top">
            <Logo size={30} />
            <div className="eds-h">
              <h1>Editor</h1>
              <span className="eds-what">{db ? "My database · the real fighters and gyms, for new careers" : `${who ?? name ?? "This career"} · this career's world, without playing it`}</span>
            </div>
            <button className="btn sm" onClick={() => void done()}>Done</button>
          </div>
        </div>
      </header>
      <div className="wrap page-body">
        <Editor tab={route.parts[1]} id={route.parts[2]} scope={db ? "database" : "career"} />
      </div>
    </div>
  );
}
