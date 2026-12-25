// The editor as its own screen, outside any career, as in FIFA: from the title screen's Editor
// (your database: the official world with your changes, never saved as a career) or from a
// career's menu (its world, without playing it). Done goes back to the title screen.

import { useEffect, useRef } from "react";
import { createWorld } from "../../world/create";
import { loadPack } from "../../world/editor";
import { closeEditor, getState, loadRoster, openEditor, setBusy, toast, useStore } from "../../state/store";
import { databasePack } from "../../state/database";
import { go, useRoute } from "../router";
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
    // Gone back while it was being made: opening now would put the editor over the title screen, at an
    // address it can't be left from.
    if (/^#\/?editor(\/|$)/.test(window.location.hash)) openEditor(w, "database");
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
  const route = useRoute();
  const db = editing === "database";
  // Leaving the address leaves the editor: Done and the browser's Back alike. Back to a page of the career
  // it was opened from goes on there; anything else is the title screen.
  const inside = useRef(false);
  useEffect(() => {
    if (route.parts[0] === "editor") inside.current = true;
    else if (inside.current) void closeEditor({ play: !!window.location.hash.replace(/^#\/?/, "") });
  }, [route.parts[0]]);
  return (
    <div className="eds">
      <Editor tab={route.parts[1]} id={route.parts[2]} scope={db ? "database" : "career"} />
    </div>
  );
}
